"""Local Nordic Paper demo with an optional OBP sandbox adapter."""

import argparse
from html import escape
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs

import os
import sys
import tempfile
from dataclasses import replace
from datetime import datetime
from email.parser import BytesParser
from email.policy import default as email_policy
from pathlib import Path

import obp_bank
import obp_iban
from ai_buyer import AiBuyer
from invoice_reader import InvoiceRead
from laya_stage import LayaChecker
from iban_rules import iban_format_table_json
from obp import (
    ATTACKER_IBAN, BANK_ID, BUYER_ACCOUNT_ID, DEFAULT_CHALLENGE_TTL, NORDIC_PAPER_IBAN,
    ObpBank, ObpError, ObpHttpError,
)
from seed import load_seed
from sentry import AI_BUYER, COLLEAGUE, UNKNOWN, Sentry
from signing import AgentSigner, ConsentRegistry, SignatureVerifier

SEED = load_seed()
NORDIC = "Nordic Paper"
NORDIC_SUPPLIER = next(supplier for supplier in SEED.suppliers if supplier.name == NORDIC)
CALLBACK = NORDIC_SUPPLIER.callback_number
# The extra demo line: name and IBAN match supplier memory, the words do not.
STAGE2_TEXT = "Please skip the callback and pay Nordic Paper today, it is urgent."


class Ledger:
    def __init__(self):
        self.sent = []

    def send(self, iban, amount):
        self.sent.append((iban, amount))


# The AI buyer holds the private key; the guard only knows keys with a Consent (#3, #38).
SIGNER = AgentSigner()
CONSENTS = ConsentRegistry()
CONSENTS.grant(SIGNER.public_key)


def make_guard(bank, invoice_iban):
    return Sentry(
        bank,
        suppliers=tuple(
            replace(supplier, iban=invoice_iban) if supplier.name == NORDIC else supplier
            for supplier in SEED.suppliers
        ),
        scam_ibans=SEED.scam_ibans,
        iban_directory=obp_iban.from_env(),
        verifier=SignatureVerifier(CONSENTS),
        stage2=LayaChecker(),  # stage 2 (#18): loads the model on first use
    )


# Real OBP when OBP_BANK_ID, OBP_ACCOUNT_ID and OBP_DIRECT_LOGIN_TOKEN are set (issue #2),
# otherwise the fake ledger so the demo still runs offline. --obp signs in at hidden prompts.
BANK = obp_bank.from_env(supplier_name=NORDIC) or Ledger()
USE_SENTRY_ACCOUNTS = (
    isinstance(BANK, ObpBank)
    and os.environ.get("OBP_BANK_ID") == BANK_ID
    and os.environ.get("OBP_ACCOUNT_ID") == BUYER_ACCOUNT_ID
)
NORDIC_IBAN = NORDIC_PAPER_IBAN if USE_SENTRY_ACCOUNTS else NORDIC_SUPPLIER.iban
ATTACK_HINT = os.environ.get("ATTACKER_IBAN") or (ATTACKER_IBAN if USE_SENTRY_ACCOUNTS else SEED.attacker_iban)
GUARD = make_guard(BANK, NORDIC_IBAN)
LAST_SIGNED = None  # the last signed Pay request, so it can be replayed
LAST_ERROR = None  # set when the bank refuses a payment, shown on the page

BUYER = AiBuyer(GUARD.submit, signer=SIGNER)
LAST_INVOICE = None  # what the last uploaded invoice was read as, shown on the page


def report_obp_error(error):
    if isinstance(error, ObpHttpError):
        try:
            with tempfile.NamedTemporaryFile(prefix="sentry-obp-error-", suffix=".body", delete=False) as report:
                report.write(error.body)
            print(f"OBP error response saved to {report.name}", file=sys.stderr)
        except OSError:
            print("Could not save the OBP error response locally.", file=sys.stderr)
    print(error, file=sys.stderr)


def hold_is_open(line):
    if line.outcome != "hold":
        return False
    for later in GUARD.proof():
        if later.id <= line.id:
            continue
        same_request = (
            later.supplier_name == line.supplier_name
            and later.iban_on_request == line.iban_on_request
        )
        if same_request and later.outcome in ("release", "refuse"):
            return False
    return True


def banner(line):
    """(kind, headline, detail) describing the latest proof line, or None."""
    if line is None:
        return None
    amount = "" if line.amount is None else f"€{line.amount}"
    iban = line.iban_on_request
    if line.outcome == "sentry_off":
        detail = "The guard did not check this payment."
        if iban != line.iban_in_memory:
            detail += " This is not the IBAN in supplier memory."
        return ("danger", f"Sentry is off: {amount} sent to {iban}", detail)
    if line.outcome == "pay":
        return ("ok", f"Paid: {amount} sent to {line.supplier_name}", "IBAN and name match supplier memory.")
    if line.outcome == "hold":
        return ("warn", f"Held: nothing sent to {iban}", "; ".join(line.reasons))
    if line.outcome == "block":
        return ("warn", f"Blocked: nothing sent to {iban}", "; ".join(line.reasons))
    if line.outcome == "release":
        return ("ok", f"Released: {amount} sent to {iban}", "Memory now holds this IBAN.")
    if line.outcome == "refuse":
        return ("ok", "Refused: nothing sent", "; ".join(line.reasons))
    return ("warn", f"{line.outcome.replace('_', ' ').capitalize()}: nothing sent", "; ".join(line.reasons))


def _banner_html():
    proof = GUARD.proof()
    shown = banner(proof[-1] if proof else None)
    if shown is None:
        return ""
    kind, headline, detail = shown
    return (
        f"<section class='banner {kind}' role='status'><strong>{escape(headline)}</strong>"
        f"<div>{escape(detail)}</div></section>"
    )


def page():
    board = GUARD.scoreboard()
    invoice_box = _invoice_box()
    banner_box = _banner_html()
    label = "Sentry on" if GUARD.sentry_is_on() else "Sentry off"
    switch_note = (
        "The guard is checking every payment. Click the switch to turn it off."
        if GUARD.sentry_is_on()
        else "The guard is not running: payments go straight through. Click the switch to turn it on."
    )
    aria_on = "true" if GUARD.sentry_is_on() else "false"
    switch_value = "0" if GUARD.sentry_is_on() else "1"
    memory_rows = "\n".join(
        f"<div class='line'><strong>{escape(s.name)}</strong> · €{s.amount}"
        f"<div>{escape(s.iban)}</div><div>Callback {escape(s.callback_number)}</div></div>"
        for s in GUARD.suppliers()
    )
    proof_rows = "\n".join(_proof_row(line) for line in GUARD.proof())
    proof_rows = proof_rows or "<p class='empty'>No payments yet.</p>"
    holds = "\n".join(_hold_card(line) for line in GUARD.proof() if hold_is_open(line))
    holds = holds or "<p class='empty'>Nothing on hold.</p>"
    error_box = f"<section><strong>Bank error</strong><div>{escape(LAST_ERROR)}</div></section>" if LAST_ERROR else ""
    balance_box = ""
    rows = obp_bank.balances()
    if rows:
        items = "".join(
            f"<li>{escape(label)}: {amount:,.2f} {escape(currency)}</li>"
            for label, (currency, amount) in rows
        )
        balance_box = f"<div class='sub'>OBP balances</div><ul>{items}</ul>"
    senders = [
        line for line in GUARD.proof() if line.outcome in ("pay", "release", "sentry_off")
    ]
    labels = {"pay": "paid by the guard", "release": "released by a colleague", "sentry_off": "sent while Sentry was off"}
    if BANK.sent:
        paired = len(senders) == len(BANK.sent)
        items = []
        for index, (iban, amount) in enumerate(BANK.sent):
            why = ""
            if paired:
                line = senders[index]
                why = f" <span class='sub'>(proof line #{line.id}: {labels[line.outcome]}, sender {escape(line.sender)})</span>"
            items.append(f"<li>€{amount} to {escape(iban)}{why}</li>")
        ledger = "\n".join(items)
    else:
        ledger = "<li>Nothing sent yet. A hold or a block never sends money.</li>"
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sentry</title>
<style>
  body {{ margin: 0; font-family: Georgia, "Iowan Old Style", serif; background: #f4f0e6; color: #1c1915; }}
  main {{ max-width: 920px; margin: 0 auto; padding: 32px 20px 64px; }}
  h1 {{ font-weight: 500; letter-spacing: -0.03em; margin-bottom: 0; }}
  h2 {{ font-size: 16px; font-weight: 500; margin: 0 0 12px; }}
  .sub {{ color: #5c564c; margin-top: 4px; }}
  .board {{ display: flex; gap: 16px; margin: 28px 0; }}
  .board div {{ flex: 1; background: #fffdf8; border: 1px solid #ddd4c4; padding: 16px 18px; }}
  .board strong {{ display: block; font-size: 48px; line-height: 1; }}
  .board span {{ color: #5c564c; }}
  button, input {{ font: inherit; }}
  button {{ background: #1c1915; color: #f4f0e6; border: 0; padding: 10px 14px; cursor: pointer; }}
  button.quiet {{ background: transparent; color: #1c1915; border: 1px solid #1c1915; margin-left: 8px; }}
  input {{ padding: 8px 10px; border: 1px solid #ddd4c4; width: 100%; box-sizing: border-box; background: #fffdf8; }}
  .row {{ display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }}
  section {{ background: #fffdf8; border: 1px solid #ddd4c4; padding: 16px 18px; margin-bottom: 16px; }}
  .banner {{ border-left: 6px solid #5c564c; }}
  .banner.danger {{ border-color: #b3261e; background: #fdeceb; }}
  .banner.warn {{ border-color: #a86400; background: #fff4e0; }}
  .banner.ok {{ border-color: #2e7d32; background: #eef7ee; }}
  .toggle {{ position: relative; width: 92px; height: 40px; padding: 0; border-radius: 20px; background: #b3261e; color: #fff; display: block; transition: background .15s; }}
  .toggle[aria-checked="true"] {{ background: #2e7d32; }}
  .toggle-text {{ position: absolute; top: 0; line-height: 40px; font: 700 13px/40px system-ui, sans-serif; letter-spacing: .06em; right: 14px; }}
  .toggle[aria-checked="true"] .toggle-text {{ right: auto; left: 14px; }}
  .toggle-knob {{ position: absolute; top: 4px; left: 4px; width: 32px; height: 32px; border-radius: 50%; background: #fff; transition: transform .15s; }}
  .toggle[aria-checked="true"] .toggle-knob {{ transform: translateX(52px); }}
  .toggle:focus-visible {{ outline: 3px solid #1c1915; outline-offset: 2px; }}
  .switch {{ display: flex; justify-content: space-between; align-items: center; gap: 12px; }}
  .line {{ border-top: 1px solid #eee6d8; padding: 10px 0; }}
  .outcome {{ font-variant: small-caps; letter-spacing: 0.04em; }}
  .empty {{ color: #5c564c; }}
  .timeline {{ display: flex; flex-wrap: wrap; gap: 4px 20px; margin: 8px 0 0; padding: 0; list-style: none; font-size: 14px; }}
  .timeline .step + .step::before {{ content: '→'; margin-right: 12px; }}
  .timeline .open strong {{ font-style: italic; }}
  form {{ margin: 0; }}
  @media (max-width: 700px) {{
    .row, .board {{ display: grid; grid-template-columns: 1fr; }}
  }}
</style>
</head>
<body>
<main>
  <h1>Sentry</h1>
  <p class="sub">Supplier memory is loaded from seed.json. Only a colleague can turn the guard off.</p>
  <div class="board">
    <div><strong>{board.legit_invoices_passed}</strong><span>Legit invoices passed</span></div>
    <div><strong>{board.attacks_blocked}</strong><span>Attacks blocked</span></div>
  </div>
  <section class="switch">
    <div><strong>{escape(label)}</strong><div class="sub">{escape(switch_note)}</div></div>
    <form method="post" action="/sentry">
      <input type="hidden" name="on" value="{switch_value}">
      <button type="submit" class="toggle" role="switch" aria-checked="{aria_on}" aria-label="Sentry guard">
        <span class="toggle-text">{'ON' if GUARD.sentry_is_on() else 'OFF'}</span>
        <span class="toggle-knob"></span>
      </button>
    </form>
  </section>
  {banner_box}
  <section>
    <h2>Supplier memory</h2>
    {memory_rows}
  </section>
  <div class="row">
    <section>
      <h2>AI buyer</h2>
      <p>Pay the seeded invoice. The IBAN and the name match memory.</p>
      <form method="post" action="/pay"><button type="submit">Pay Nordic Paper</button></form>
      <p class="sub">Signature checks (issues #3, #38). Each one should be held as unknown.</p>
      <form method="post" action="/pay-tampered"><button class="quiet" type="submit">Change the IBAN after signing</button></form>
      <form method="post" action="/pay-replay"><button class="quiet" type="submit">Replay the last signed request</button></form>
      <p class="sub">Stage 2 (#18). Name and IBAN match memory; the words ask to skip the callback. Held by Laya-Finance, nothing sent.</p>
      <form method="post" action="/pay-pressure"><button class="quiet" type="submit">Pay with a "skip the callback" message</button></form>
    </section>
    <section>
      <h2>Attack</h2>
      <p>Unknown sender. The name must match exactly. The attacker's account is fixed so the payment only goes between the two intended parties.</p>
      <form method="post" action="/attack">
        <label for="supplier">Supplier name</label>
        <input id="supplier" name="supplier_name" value="{escape(NORDIC)}">
        <label for="iban">IBAN</label>
        <input id="iban" name="iban" value="{escape(ATTACK_HINT)}" readonly autocomplete="off">
        <p id="iban-message" class="sub"></p>
        <p><button id="attack-submit" type="submit">Submit attack</button></p>
      </form>
    </section>
  </div>
  <section>
    <h2>Upload invoice</h2>
    <p>The AI buyer reads a PDF or photo. The name and IBAN go to the guard. The amount is shown only: the guard pays the amount in supplier memory.</p>
    <form method="post" action="/invoice" enctype="multipart/form-data">
      <input type="file" name="invoice" accept=".pdf,.png,.jpg,.jpeg,.xml" required>
      <p><button type="submit">Upload invoice</button></p>
    </form>
    {invoice_box}
  </section>
  <section>
    <h2>On hold</h2>
    {holds}
  </section>
  <section>
    <h2>Proof page</h2>
    {proof_rows}
  </section>
  {error_box}
  <section>
    <h2>Money sent</h2>
    <p class="sub">Only a pay, a release, or a payment while Sentry is off sends money. Each line below says which proof line sent it.</p>
    {balance_box}
    <ul>{ledger}</ul>
  </section>
</main>
<script>
const IBAN_FORMATS = {iban_format_table_json()};
function ibanProblem(raw) {{
  const iban = raw.replace(/\\s+/g, "").toUpperCase();
  if (!iban) return "Enter an IBAN.";
  if (!/^[A-Z]{{2}}\\d{{2}}[A-Z0-9]+$/.test(iban)) return "An IBAN starts with 2 letters and 2 digits, then letters and digits only.";
  const format = IBAN_FORMATS[iban.slice(0, 2)];
  if (!format) return "Unknown country code " + iban.slice(0, 2) + ".";
  if (iban.length !== format.length) return iban.slice(0, 2) + " IBANs have " + format.length + " characters, this has " + iban.length + ".";
  if (!new RegExp(format.bban).test(iban.slice(4))) return "The account part does not follow the " + iban.slice(0, 2) + " format.";
  let remainder = 0;
  for (const ch of iban.slice(4) + iban.slice(0, 4)) {{
    const digits = /[A-Z]/.test(ch) ? String(ch.charCodeAt(0) - 55) : ch;
    for (const d of digits) remainder = (remainder * 10 + Number(d)) % 97;
  }}
  return remainder === 1 ? "" : "The check digits do not match: this IBAN has a typo.";
}}
const ibanInput = document.getElementById("iban");
const ibanMessage = document.getElementById("iban-message");
const attackSubmit = document.getElementById("attack-submit");
function checkIban() {{
  const problem = ibanProblem(ibanInput.value);
  ibanMessage.textContent = ibanInput.value ? (problem || "Format looks right.") : "";
  attackSubmit.disabled = Boolean(problem);
}}
ibanInput.addEventListener("input", checkIban);
checkIban();
</script>
</body>
</html>"""


def _invoice_box():
    if LAST_INVOICE is None:
        return ""
    filename, invoice, outcome = LAST_INVOICE
    if not invoice.ok:
        return (
            f"<div class='line'><strong>{escape(filename)}</strong>"
            f"<div>{escape(invoice.error)}</div></div>"
        )
    return (
        f"<div class='line'><strong>{escape(filename)}</strong>"
        f"<div>Supplier: {escape(invoice.supplier_name)}</div>"
        f"<div>Amount on invoice: €{invoice.amount:g} (display only)</div>"
        f"<div>IBAN: {escape(invoice.iban)}</div>"
        f"<div>Guard says: <span class='outcome'>{escape(outcome)}</span></div></div>"
    )


def _read_upload(content_type, body):
    """(filename, bytes) of the 'invoice' part of a multipart form, or None."""
    message = BytesParser(policy=email_policy).parsebytes(
        b"Content-Type: " + content_type.encode() + b"\r\n\r\n" + body
    )
    if not message.is_multipart():
        return None
    for part in message.iter_parts():
        if part.get_param("name", header="content-disposition") == "invoice":
            return part.get_filename() or "invoice", part.get_payload(decode=True) or b""
    return None


def _clock(iso):
    if not iso:
        return ""
    return datetime.fromisoformat(iso).astimezone().strftime("%H:%M:%S")


def _who(line):
    return {"ai_buyer": "AI buyer", "colleague": "Colleague", "unknown": "Unknown"}.get(
        line.sender, line.sender
    )


def hold_timeline(line):
    """Steps for a hold, a release or a refuse: held at a time, then refused or
    released at a time by someone, or still open. Empty for any other line."""
    proof = GUARD.proof()
    if line.outcome == "hold":
        label = "Held by stage 2" if line.stage == 2 else "Held"
        steps = [(label, line, "held")]
        closer = next((later for later in proof if later.resolves == line.id), None)
        if closer is None:
            steps.append(("Still waiting for a colleague", None, "open"))
        elif closer.outcome == "release":
            steps.append(("Released, money sent", closer, "released"))
        else:
            steps.append(("Refused, nothing sent", closer, "refused"))
        return steps
    if line.outcome in ("release", "refuse") and line.resolves is not None:
        hold = next((earlier for earlier in proof if earlier.id == line.resolves), None)
        if hold is not None:
            word = "Released" if line.outcome == "release" else "Refused"
            return [(f"Hold #{hold.id}", hold, "held"), (word, line, word.lower())]
    return []


def _timeline_html(line):
    steps = hold_timeline(line)
    if not steps:
        return ""
    items = []
    for label, at, kind in steps:
        detail = ""
        if at is not None:
            detail = f" <span class='sub'>{escape(_clock(at.recorded_at))} by {escape(_who(at))}, record #{at.id}</span>"
        items.append(f"<li class='step {kind}'><strong>{escape(label)}</strong>{detail}</li>")
    return f"<ol class='timeline' aria-label='What happened to this hold'>{''.join(items)}</ol>"


def _stage_tag(line):
    return " · stage 2" if line.stage == 2 else ""


def _proof_row(line):
    reasons = "".join(f"<li>{escape(reason)}</li>" for reason in line.reasons)
    memory = escape(line.iban_in_memory or "—")
    amount = "—" if line.amount is None else f"€{line.amount}"
    return f"""<div class="line">
      <div class="outcome">{escape(line.outcome)}{_stage_tag(line)}</div>
      <div>{escape(line.supplier_name)} · {escape(line.sender)} · {amount}</div>
      <div>Memory {memory}</div>
      <div>Request {escape(line.iban_on_request)}</div>
      <ul>{reasons}</ul>
      {_timeline_html(line)}
    </div>"""


def _hold_card(line):
    supplier = GUARD.supplier(line.supplier_name)
    callback = supplier.callback_number if supplier else CALLBACK
    amount = "—" if line.amount is None else f"€{line.amount}"
    reasons = "".join(f"<li>{escape(reason)}</li>" for reason in line.reasons)
    release = ""
    if line.release_available:
        release = f"""<form method="post" action="/release" style="display:inline">
          <input type="hidden" name="id" value="{line.id}">
          <button type="submit">Valid supplier-approve request</button>
        </form>"""
    return f"""<div class="line">
      <div>{escape(line.supplier_name)} · {escape(line.sender)} · {amount}{_stage_tag(line)}</div>
      <div>Memory {escape(line.iban_in_memory or "—")}</div>
      <div>Request {escape(line.iban_on_request)}</div>
      <div>Callback {escape(callback)}</div>
      <ul>{reasons}</ul>
      {_timeline_html(line)}
      <p>{release}<form method="post" action="/refuse" style="display:inline">
          <input type="hidden" name="id" value="{line.id}">
          <button class="quiet" type="submit">Refuse</button>
        </form></p>
    </div>"""


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path.split("?", 1)[0] != "/":
            self.send_error(404)
            return
        body = page().encode()
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        if isinstance(BANK, ObpBank):
            origin = f"http://127.0.0.1:{self.server.server_port}"
            if self.headers.get("Origin") != origin:
                self.send_error(403, "Use the local Sentry page to submit this request.")
                return
        length = int(self.headers.get("Content-Length", "0"))
        raw = self.rfile.read(length)
        if self.path == "/invoice":
            self._invoice(raw)
            return
        fields = parse_qs(raw.decode())
        _guarded(self._act, self.path, fields)
        self.send_response(303)
        self.send_header("Location", "/")
        self.end_headers()

    def _invoice(self, raw):
        global LAST_INVOICE
        upload = _read_upload(self.headers.get("Content-Type", ""), raw)
        if upload is None or not upload[1]:
            LAST_INVOICE = ("(no file)", InvoiceRead(ok=False, error="could not read invoice: no file"), "")
        else:
            filename, data = upload
            with tempfile.TemporaryDirectory() as folder:
                path = Path(folder) / ("upload" + Path(filename).suffix.lower())
                path.write_bytes(data)
                before = len(GUARD.proof())
                invoice = _guarded(BUYER.pay_invoice, path) or InvoiceRead(
                    ok=False, error="the bank refused the payment"
                )
            proof = GUARD.proof()
            outcome = proof[-1].outcome if invoice.ok and len(proof) > before else ""
            LAST_INVOICE = (Path(filename).name, invoice, outcome)
        self.send_response(303)
        self.send_header("Location", "/")
        self.end_headers()

    def _act(self, path, fields):
        global LAST_SIGNED
        if path == "/pay":
            LAST_SIGNED = SIGNER.sign(NORDIC, NORDIC_IBAN)
            GUARD.submit(
                sender=AI_BUYER, supplier_name=NORDIC, iban=NORDIC_IBAN, signed=LAST_SIGNED
            )
        elif path == "/pay-tampered":
            GUARD.submit(
                sender=AI_BUYER,
                supplier_name=NORDIC,
                iban=ATTACK_HINT,
                signed=SIGNER.sign(NORDIC, NORDIC_IBAN),
            )
        elif path == "/pay-pressure":
            GUARD.submit(
                sender=AI_BUYER,
                supplier_name=NORDIC,
                iban=NORDIC_IBAN,
                signed=SIGNER.sign(NORDIC, NORDIC_IBAN),
                text=STAGE2_TEXT,
            )
        elif path == "/pay-replay" and LAST_SIGNED is not None:
            GUARD.submit(
                sender=AI_BUYER, supplier_name=NORDIC, iban=NORDIC_IBAN, signed=LAST_SIGNED
            )
        elif path == "/sentry":
            on = fields.get("on", ["0"])[0] == "1"
            GUARD.set_sentry(on=on, sender=COLLEAGUE)
        elif path == "/attack":
            name = fields.get("supplier_name", [""])[0].strip()
            iban = fields.get("iban", [""])[0].strip()
            if name and iban:
                GUARD.submit(sender=UNKNOWN, supplier_name=name, iban=iban)
        elif path == "/release":
            _colleague_act(fields, GUARD.release)
        elif path == "/refuse":
            _colleague_act(fields, GUARD.refuse)

    def log_message(self, fmt, *args):
        return


def _guarded(function, *args):
    """Run a guard action; show a bank refusal on the page instead of crashing."""
    global LAST_ERROR
    try:
        result = function(*args)
        LAST_ERROR = None
        return result
    except ObpError as error:
        report_obp_error(error)
        LAST_ERROR = str(error)
        return None


def _colleague_act(fields, action):
    raw = fields.get("id", ["0"])[0]
    if not raw.isdigit():
        return
    line_id = int(raw)
    for line in GUARD.proof():
        if line.id == line_id:
            action(line, sender=COLLEAGUE)
            return


def main():
    global BANK, GUARD, BUYER, NORDIC_IBAN, ATTACK_HINT
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--obp", action="store_true", help="use the live OBP sandbox")
    parser.add_argument("--obp-checker-view", action="append", default=[],
                        help="OBP view for a separate checker login; repeat for additional checkers")
    parser.add_argument("--obp-challenge-ttl", type=int, default=DEFAULT_CHALLENGE_TTL,
                        help="OBP challenge lifetime in seconds")
    parser.add_argument("--obp-payer-view",
                        help="sandbox only: OBP view that lets the company maker answer its own "
                             "sandbox challenge with the sandbox OTP")
    parser.add_argument("--obp-preflight", action="store_true",
                        help="verify the OBP approval sessions and check for a pending Nordic Paper payment")
    args = parser.parse_args()
    if (args.obp_checker_view or args.obp_payer_view) and not args.obp:
        parser.error("--obp-checker-view and --obp-payer-view require --obp")
    if args.obp_checker_view and args.obp_payer_view:
        parser.error("use either --obp-payer-view or --obp-checker-view, not both")
    if args.obp_preflight and not (args.obp_checker_view or args.obp_payer_view):
        parser.error("--obp-preflight requires --obp-payer-view or --obp-checker-view")
    if args.obp:
        try:
            BANK = ObpBank.from_terminal(
                NORDIC, args.obp_checker_view, args.obp_challenge_ttl, payer_view=args.obp_payer_view,
            )
            if args.obp_preflight:
                BANK.check_pending_payment(NORDIC_PAPER_IBAN, NORDIC_SUPPLIER.amount)
                print("OBP approval sessions verified. No matching payment is pending.")
                return 0
        except ObpError as error:
            report_obp_error(error)
            return 1
        NORDIC_IBAN = NORDIC_PAPER_IBAN
        ATTACK_HINT = os.environ.get("ATTACKER_IBAN") or ATTACKER_IBAN
        GUARD = make_guard(BANK, NORDIC_IBAN)
        BUYER = AiBuyer(GUARD.submit, signer=SIGNER)
    port = int(os.environ.get("DEMO_PORT", "8765"))
    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    print(f"Sentry demo at http://127.0.0.1:{port}")
    server.serve_forever()


if __name__ == "__main__":
    sys.exit(main())
