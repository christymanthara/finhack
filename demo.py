"""Local Nordic Paper demo with an optional OBP sandbox adapter."""

import argparse
from html import escape
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs

import os
import sys
import tempfile
from email.parser import BytesParser
from email.policy import default as email_policy
from pathlib import Path

import obp_iban
from invoice_reader import InvoiceRead, submit_invoice
from iban_rules import iban_format_table_json
from obp import ATTACKER_IBAN, DEFAULT_CHALLENGE_TTL, NORDIC_PAPER_IBAN, ObpBank, ObpError, ObpHttpError
from sentry import AI_BUYER, COLLEAGUE, UNKNOWN, Sentry, Supplier

NORDIC = "Nordic Paper"
NORDIC_IBAN = "IT60X0542811101000000123456"
ATTACK_HINT = os.environ.get("ATTACKER_IBAN", ATTACKER_IBAN)
AMOUNT = 1000
CALLBACK = "+39 02 1234 567"


class Ledger:
    def __init__(self):
        self.sent = []

    def send(self, iban, amount):
        self.sent.append((iban, amount))


def make_guard(bank, invoice_iban):
    return Sentry(
        bank,
        suppliers=(
            Supplier(
                name=NORDIC,
                iban=invoice_iban,
                amount=AMOUNT,
                callback_number=CALLBACK,
            ),
        ),
        scam_ibans=("GB82WEST12345698765432",),
        iban_directory=obp_iban.from_env(),
    )


BANK = Ledger()
GUARD = make_guard(BANK, NORDIC_IBAN)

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


def page():
    board = GUARD.scoreboard()
    invoice_box = _invoice_box()
    label = "Sentry on" if GUARD.sentry_is_on() else "Sentry off"
    switch = "Turn Sentry off" if GUARD.sentry_is_on() else "Turn Sentry on"
    switch_value = "0" if GUARD.sentry_is_on() else "1"
    memory = GUARD.supplier(NORDIC)
    proof_rows = "\n".join(_proof_row(line) for line in GUARD.proof())
    proof_rows = proof_rows or "<p class='empty'>No payments yet.</p>"
    holds = "\n".join(_hold_card(line) for line in GUARD.proof() if hold_is_open(line))
    holds = holds or "<p class='empty'>Nothing on hold.</p>"
    if BANK.sent:
        ledger = "\n".join(
            f"<li>€{amount} to {escape(iban)}</li>" for iban, amount in BANK.sent
        )
    else:
        ledger = "<li>No money has moved.</li>"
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
  .switch {{ display: flex; justify-content: space-between; align-items: center; gap: 12px; }}
  .line {{ border-top: 1px solid #eee6d8; padding: 10px 0; }}
  .outcome {{ font-variant: small-caps; letter-spacing: 0.04em; }}
  .empty {{ color: #5c564c; }}
  form {{ margin: 0; }}
  @media (max-width: 700px) {{
    .row, .board {{ display: grid; grid-template-columns: 1fr; }}
  }}
</style>
</head>
<body>
<main>
  <h1>Sentry</h1>
  <p class="sub">Nordic Paper is in supplier memory. Only a colleague can turn the guard off.</p>
  <div class="board">
    <div><strong>{board.legit_invoices_passed}</strong><span>Legit invoices passed</span></div>
    <div><strong>{board.attacks_blocked}</strong><span>Attacks blocked</span></div>
  </div>
  <section class="switch">
    <div><strong>{escape(label)}</strong><div class="sub">Off means the guard does not run.</div></div>
    <form method="post" action="/sentry">
      <input type="hidden" name="on" value="{switch_value}">
      <button type="submit">{escape(switch)}</button>
    </form>
  </section>
  <section>
    <h2>Supplier memory</h2>
    <div>{escape(memory.name)}</div>
    <div>{escape(memory.iban)}</div>
    <div>€{memory.amount}</div>
    <div>Callback {escape(memory.callback_number)}</div>
  </section>
  <div class="row">
    <section>
      <h2>AI buyer</h2>
      <p>Pay the seeded invoice. The IBAN and the name match memory.</p>
      <form method="post" action="/pay"><button type="submit">Pay Nordic Paper</button></form>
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
      <input type="file" name="invoice" accept=".pdf,.png,.jpg,.jpeg" required>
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
  <section>
    <h2>Money sent</h2>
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


def _proof_row(line):
    reasons = "".join(f"<li>{escape(reason)}</li>" for reason in line.reasons)
    memory = escape(line.iban_in_memory or "—")
    amount = "—" if line.amount is None else f"€{line.amount}"
    return f"""<div class="line">
      <div class="outcome">{escape(line.outcome)}</div>
      <div>{escape(line.supplier_name)} · {escape(line.sender)} · {amount}</div>
      <div>Memory {memory}</div>
      <div>Request {escape(line.iban_on_request)}</div>
      <ul>{reasons}</ul>
    </div>"""


def _hold_card(line):
    reasons = "".join(f"<li>{escape(reason)}</li>" for reason in line.reasons)
    release = ""
    if line.release_available:
        release = f"""<form method="post" action="/release" style="display:inline">
          <input type="hidden" name="id" value="{line.id}">
          <button type="submit">Release</button>
        </form>"""
    return f"""<div class="line">
      <div>{escape(line.supplier_name)} · {escape(line.sender)}</div>
      <div>Memory {escape(line.iban_in_memory or "—")}</div>
      <div>Request {escape(line.iban_on_request)}</div>
      <div>Callback {escape(CALLBACK)}</div>
      <ul>{reasons}</ul>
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
        try:
            if self.path == "/invoice":
                self._invoice(raw)
                return
            self._act(self.path, parse_qs(raw.decode()))
        except ObpError as error:
            report_obp_error(error)
            self.send_error(502, str(error).replace("\n", " ").replace("\r", " "))
            return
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
                invoice = submit_invoice(GUARD, AI_BUYER, path)
            proof = GUARD.proof()
            outcome = proof[-1].outcome if invoice.ok and len(proof) > before else ""
            LAST_INVOICE = (Path(filename).name, invoice, outcome)
        self.send_response(303)
        self.send_header("Location", "/")
        self.end_headers()

    def _act(self, path, fields):
        if path == "/pay":
            GUARD.submit(sender=AI_BUYER, supplier_name=NORDIC, iban=NORDIC_IBAN)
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
    global BANK, GUARD, NORDIC_IBAN
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--obp", action="store_true", help="use the live OBP sandbox")
    parser.add_argument("--obp-checker-view", action="append", default=[],
                        help="OBP view for a separate checker login; repeat for additional checkers")
    parser.add_argument("--obp-challenge-ttl", type=int, default=DEFAULT_CHALLENGE_TTL,
                        help="OBP challenge lifetime in seconds")
    parser.add_argument("--obp-preflight", action="store_true",
                        help="verify checker sessions and check for a pending Nordic Paper payment")
    args = parser.parse_args()
    if args.obp_checker_view and not args.obp:
        parser.error("--obp-checker-view requires --obp")
    if args.obp_preflight and not args.obp_checker_view:
        parser.error("--obp-preflight requires separate checker sessions via --obp-checker-view")
    if args.obp:
        try:
            BANK = ObpBank.from_terminal(NORDIC, args.obp_checker_view, args.obp_challenge_ttl)
            if args.obp_preflight:
                BANK.check_pending_payment(NORDIC_PAPER_IBAN, AMOUNT)
                print("OBP checker sessions verified. No matching payment is pending.")
                return 0
        except ObpError as error:
            report_obp_error(error)
            return 1
        NORDIC_IBAN = NORDIC_PAPER_IBAN
        GUARD = make_guard(BANK, NORDIC_IBAN)
    port = int(os.environ.get("DEMO_PORT", "8765"))
    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    print(f"Sentry demo at http://127.0.0.1:{port}")
    server.serve_forever()


if __name__ == "__main__":
    sys.exit(main())
