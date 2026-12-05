# Open Bank Project only sends

Open Bank Project is the bank adapter behind `send(iban, amount)`. Sentry still decides pay, hold, and block. OBP runs only after that decision is to send: a pay, a payment while Sentry is off, or a release.

The team calls the sandbox through the Open Bank Project MCP, `call_obp_api`, with an `endpoint_id` from that server's endpoint index. That MCP is how we set up accounts and try a payment. The demo process does not go through it. `demo.py --obp` makes the same SEPA calls itself through `obp.py`. Without it, the demo uses the local ledger.

The sandbox is `https://apisandbox.openbankproject.com`. A logged-in user can create a SEPA transaction request from the company account to an IBAN:

```json
{
  "to": { "iban": "DE89370400440532013000" },
  "value": { "currency": "EUR", "amount": "1000.00" },
  "description": "Nordic Paper",
  "charge_policy": "SHARED"
}
```

If the response includes a challenge, the sandbox accepts a positive integer as the answer. The documented default is `123`. That challenge is a sandbox OTP on the payment. It is not a hold, and it is not the phone call on the original contract. The demo answers it by itself only on the sandbox, with `--obp-payer-view`, through a view where OBP lets the same user create and approve a request (`can_bypass_maker_checker_separation`). Otherwise only a separately logged-in checker answers it, or the request stays pending (`docs/obp-sandbox.md`).

A SEPA request takes an IBAN. OBP requires it to match a beneficiary registered on the company account. For the demo, link Nordic Paper's and the attacker's existing sandbox accounts as beneficiaries so their balances can be checked after a send. `SANDBOX_TAN` addresses sandbox accounts by bank and account ID. [OBP counterparty and SEPA scenario](https://k3s-portal.openbankproject.com/api-explorer/glossary/Scenario%203%3A%20Create%20counterparty%20and%20make%20payment)

OBP does not implement supplier memory, the scam list, sender, Sentry on or off, release updating memory, the proof-page reasons, or the scoreboard. An invalid IBAN is rejected in Sentry before OBP is called. An OBP transaction can be linked from a proof line. It does not explain the decision.

OBP is also asked one question before the guard: whether an IBAN is an account at any bank in the sandbox (`OBPv4.0.0-getAccountByAccountRouting`, in `obp_iban.py`). On the sandbox, 404 `OBP-30073` means no such account, and 400 `OBP-20019` means the account exists but our user has no view on it, so both are decided answers. Any other answer is unknown. OBP's own `ibanChecker` endpoint is not used: it answered valid for every input we tried, including text that is not an IBAN. Format and check digits are checked by schwifty (`sentry.py`) and, in the browser, by the same country table (`iban_rules.py`).
