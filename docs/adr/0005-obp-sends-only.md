# Open Bank Project only sends

Open Bank Project is the bank adapter behind `send(iban, amount)`. Sentry still decides pay, hold, and block. OBP runs only after that decision is to send: a pay, a payment while Sentry is off, or a release.

The sandbox is `https://apisandbox.openbankproject.com`. A logged-in user can create a SEPA transaction request from the company account to an IBAN:

```json
{
  "to": { "iban": "DE89370400440532013000" },
  "value": { "currency": "EUR", "amount": "1000.00" },
  "description": "Nordic Paper",
  "charge_policy": "SHARED"
}
```

If the response includes a challenge, the sandbox accepts a positive integer as the answer. The documented default is `123`. That challenge is a sandbox OTP on the payment. It is not a hold, and it is not the phone call on the original contract.

A SEPA request accepts an IBAN the judge types. The sandbox does not reliably show that money arriving in a second account unless the IBAN belongs to another account on this sandbox. For the demo, Nordic Paper's IBAN and the attack IBAN should each be a real sandbox account, so both balances are visible. `SANDBOX_TAN` moves money between two accounts on this sandbox. SEPA is the call that takes a raw IBAN.

OBP does not implement supplier memory, the scam list, sender, Sentry on or off, release updating memory, the proof-page reasons, or the scoreboard. An invalid IBAN is rejected in Sentry before OBP is called. An OBP transaction can be linked from a proof line. It does not explain the decision.
