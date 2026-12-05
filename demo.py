"""Local Nordic Paper demo.

The ledger is the bank adapter: send(iban, amount). The tests use the same shape.
"""

import json
from html import escape
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs

import os

import obp_iban
from iban_rules import iban_format_table_json
from sentry import AI_BUYER, COLLEAGUE, UNKNOWN, Sentry, Supplier

NORDIC = "Nordic Paper"
NORDIC_IBAN = "IT60X0542811101000000123456"
# The attacker's IBAN must be a real Open Bank Project account, or the request is
# rejected as invalid before it reaches the guard (see "Invalid IBAN" in GLOSSARY.md).
# Replace this with the sandbox attacker account from issue #1 (or set ATTACKER_IBAN).
ATTACK_HINT = os.environ.get("ATTACKER_IBAN", "DE89370400440532013000")
AMOUNT = 1000
CALLBACK = "+39 02 1234 567"


class Ledger:
    def __init__(self):
        self.sent = []

    def send(self, iban, amount):
        self.sent.append((iban, amount))


BANK = Ledger()
GUARD = Sentry(
    BANK,
    suppliers=(
        Supplier(
            name=NORDIC,
            iban=NORDIC_IBAN,
            amount=AMOUNT,
            callback_number=CALLBACK,
        ),
    ),
    scam_ibans=("GB82WEST12345698765432",),
    iban_directory=obp_iban.from_env(),
)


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


# --- JSON API -------------------------------------------------------------
# The Next.js app in web/ is only a screen. It reads this state and sends
# actions here, so the guard in sentry.py stays the single source of decisions.


def _line_json(line):
    return {
        "id": line.id,
        "sender": line.sender,
        "supplierName": line.supplier_name,
        "ibanInMemory": line.iban_in_memory,
        "ibanOnRequest": line.iban_on_request,
        "amount": line.amount,
        "outcome": line.outcome,
        "reasons": list(line.reasons),
        "releaseAvailable": line.release_available,
    }


def api_state():
    board = GUARD.scoreboard()
    proof = GUARD.proof()
    memory = GUARD.supplier(NORDIC)
    holds = []
    for line in proof:
        if hold_is_open(line):
            held = _line_json(line)
            supplier = GUARD.supplier(line.supplier_name)
            held["callbackNumber"] = None if supplier is None else supplier.callback_number
            holds.append(held)
    return {
        "scoreboard": {
            "legitInvoicesPassed": board.legit_invoices_passed,
            "attacksBlocked": board.attacks_blocked,
        },
        "sentryOn": GUARD.sentry_is_on(),
        "supplier": None
        if memory is None
        else {
            "name": memory.name,
            "iban": memory.iban,
            "amount": memory.amount,
            "callbackNumber": memory.callback_number,
        },
        "attackerIban": ATTACK_HINT,
        "supplierName": NORDIC,
        "proof": [_line_json(line) for line in proof],
        "holds": holds,
        "moneySent": [{"iban": iban, "amount": amount} for iban, amount in BANK.sent],
    }


def api_act(path, body):
    """Run one action from the JSON API. Returns False for an unknown path."""
    if path == "/api/pay":
        GUARD.submit(sender=AI_BUYER, supplier_name=NORDIC, iban=NORDIC_IBAN)
    elif path == "/api/sentry":
        GUARD.set_sentry(on=body.get("on") is True, sender=COLLEAGUE)
    elif path == "/api/attack":
        name = str(body.get("supplier_name", "")).strip()
        iban = str(body.get("iban", "")).strip()
        if name and iban:
            GUARD.submit(sender=UNKNOWN, supplier_name=name, iban=iban)
    elif path == "/api/release":
        _colleague_act({"id": [str(body.get("id", ""))]}, GUARD.release)
    elif path == "/api/refuse":
        _colleague_act({"id": [str(body.get("id", ""))]}, GUARD.refuse)
    else:
        return False
    return True


class Handler(BaseHTTPRequestHandler):
    def _json(self, payload, status=200):
        body = json.dumps(payload).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        route = self.path.split("?", 1)[0]
        if route == "/api/state":
            self._json(api_state())
            return
        if route != "/":
            self.send_error(404)
            return
        body = page().encode()
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        length = int(self.headers.get("Content-Length", "0"))
        raw = self.rfile.read(length).decode()
        if self.path.startswith("/api/"):
            try:
                body = json.loads(raw or "{}")
                if not isinstance(body, dict):
                    raise ValueError("body must be a JSON object")
            except ValueError:
                self._json({"error": "bad request"}, status=400)
                return
            if not api_act(self.path, body):
                self._json({"error": "not found"}, status=404)
                return
            self._json(api_state())
            return
        fields = parse_qs(raw)
        self._act(self.path, fields)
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
    port = int(os.environ.get("DEMO_PORT", "8765"))
    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    print(f"Sentry demo at http://127.0.0.1:{port}")
    server.serve_forever()


if __name__ == "__main__":
    main()
