# Open Bank Project sandbox

Sentry sends money through the Open Bank Project (OBP) sandbox (ADR 0005). This page covers what issue #1 set up: the accounts, the login, the settings that connect `demo.py` and `web/` to them, and what to fix before the first real payment.

## Accounts

Server `https://apisandbox.openbankproject.com`, bank `sentry-hackathon`, view `owner`. The accounts are synthetic and hold EUR.

| Role | Account ID | IBAN |
| --- | --- | --- |
| Company | `sentry-buyer` | `DE09000000000000000001` |
| Nordic Paper | `sentry-supplier` | `DE79000000000000000002` |
| Attacker | `sentry-simulated-recipient` | `DE52000000000000000003` |

Each account has its own owner login. The logins are not in the repo, so ask the team. All three balances were EUR 0.00 when the logins were checked (PR #20).

## Log in

1. From the repo root, run `cp -n .env.example .env` and `chmod 600 .env`. Git ignores `.env`.
2. Set `OBP_CONSUMER_KEY` in `.env` to the Sentry consumer key, without quotes. Nothing else goes in `.env`. Passwords are never stored.
3. Run `python3 obp.py`. It asks for each owner's username and password at hidden prompts and prints the three balances. If it prints them, the key and the logins work.

OBP locks a user after repeated failed logins, so check a password before you try it again.

## Settings for demo.py and web/

```sh
export OBP_BANK_ID=sentry-hackathon
export OBP_ACCOUNT_ID=sentry-buyer
export ATTACKER_IBAN=DE52000000000000000003
export OBP_DIRECT_LOGIN_TOKEN=<the company owner's token>
```

`OBP_BASE_URL` and `OBP_VIEW_ID` can stay unset. Their defaults are apisandbox and `owner`.

- `ATTACKER_IBAN` is the IBAN in the attack form of both apps.
- `OBP_DIRECT_LOGIN_TOKEN` turns on the OBP IBAN check in both apps (`obp_iban.py`, `web/src/lib/obp.ts`).
- With the token, `OBP_BANK_ID` and `OBP_ACCOUNT_ID` all set, `demo.py` sends real SEPA payments from the company account through `obp_bank.py` instead of its fake ledger. `web/` always records payments in its in-memory ledger.

To get the token, log in as the company account's owner. Run this from the repo root. The first `read` takes the username and the second takes the password, which stays hidden. The token goes straight into the variable and is not printed.

```sh
read -r OBP_USERNAME
read -rs OBP_PASSWORD
export OBP_DIRECT_LOGIN_TOKEN=$(curl -s -X POST \
  https://apisandbox.openbankproject.com/obp/v6.0.0/my/logins/direct \
  -H 'Content-Type: application/json' \
  -H "DirectLogin: username=\"$OBP_USERNAME\", password=\"$OBP_PASSWORD\", consumer_key=\"$(sed -n 's/^OBP_CONSUMER_KEY=//p' .env)\"" \
  | python3 -c 'import json, sys; print(json.load(sys.stdin)["token"])')
unset OBP_PASSWORD
```

If `python3` prints an error, the login failed and the variable is empty. If calls fail later because the user is not logged in, log in again the same way.

## Before the first real payment

Items 2 to 5 were tested on 2026-12-05 on OBP's k8s sandbox (`k8s.openbankproject.com`), with a separate bank. It runs the same OBP version, 7.0.0. They have not been tried on apisandbox yet.

1. **Once the token is set, every IBAN must be a sandbox account.** The OBP IBAN check runs before the guard. An IBAN that is not an account in OBP is an invalid IBAN: it never reaches the guard and moves no money. `seed.json` (for `demo.py`) and `web/src/lib/demo.ts` still hold placeholder IBANs, so with the token Nordic Paper's own invoice is recorded as invalid. Put `DE79000000000000000002` in Nordic Paper's supplier memory and on the sample invoices in `samples/invoices/`. Set `attacker_iban` in `seed.json` to `DE52000000000000000003`. The scam-list IBAN `GB82WEST12345698765432` is invalid too, so the block shows only if that IBAN is also an account in OBP (a fourth account at `sentry-hackathon`, for example) or the token is unset.

2. **Each recipient needs a counterparty first.** A SEPA request to an IBAN with no counterparty on the company account fails with `OBP-30012: Counterparty not found`. On apisandbox, the company's `owner` view had no counterparties when #2 checked. Create one for Nordic Paper and one for the attacker with `POST /obp/v5.1.0/banks/sentry-hackathon/accounts/sentry-buyer/owner/counterparties`. Give the bank and the account as `OBP` routings and the IBAN as the secondary routing, so the money lands in the sandbox account. An IBAN as the primary account routing fails with `OBP-30018`.

   ```json
   {
     "name": "Nordic Paper",
     "description": "Supplier (synthetic)",
     "currency": "EUR",
     "other_bank_routing_scheme": "OBP",
     "other_bank_routing_address": "sentry-hackathon",
     "other_account_routing_scheme": "OBP",
     "other_account_routing_address": "sentry-supplier",
     "other_account_secondary_routing_scheme": "IBAN",
     "other_account_secondary_routing_address": "DE79000000000000000002",
     "other_branch_routing_scheme": "",
     "other_branch_routing_address": "",
     "is_beneficiary": true,
     "bespoke": []
   }
   ```

   For the attacker, use `sentry-simulated-recipient` and `DE52000000000000000003`. `obp_bank.py` creates no counterparties.

   _Contradicts ADR 0005, which says a SEPA request accepts an IBAN the judge types. It accepts only an IBAN that already has a counterparty, so an IBAN typed during the demo needs one before the send._

3. **The company account holds EUR 0.00.** Fund it with a historical transaction from the bank's `OBP-INCOMING-SETTLEMENT-ACCOUNT` to `sentry-buyer`, using `POST /obp/v4.0.0/banks/sentry-hackathon/management/historical/transactions`. That needs the role `CanCreateHistoricalTransactionAtBank` at `sentry-hackathon`. On k8s, a payment lowered the balance by its amount only. The charge shown in the response was not taken.

4. **EUR 1000 fails unless the company owner has a confirmed email or phone.** EUR 1 and EUR 999 completed at once, with `"challenges": []`. At EUR 1000 OBP asks for a challenge. With no email or phone to send it to, OBP refuses the payment: `OBP-50215: Connector did not return the set of challenge we requested. <- OBP-35059: There is no e-mail address or phone number to send the challenge to.` The guard pays the amount in supplier memory (ADR 0010), and Nordic Paper's is 1000, so the normal invoice and the attack both hit this. Options:
   - Confirm the company owner's email on the sandbox, or link a customer with an email or phone number to that user. That is OBP's own advice, not yet tried.
   - Lower Nordic Paper's amount in `seed.json` below 1000.

   _Contradicts ADR 0005, which expects a challenge that `123` answers. At this amount OBP returned an error and no challenge._

5. **`obp_bank.py` reads `challenge`, but OBP answers `challenges`, a list.** When a challenge does come back, the adapter will not answer it. The payment stays unfinished, while the proof page records pay. The adapter for #2 (branch `issue-2-obp-sepa`) reads both keys.

## Why apisandbox and not k8s

`k8s.openbankproject.com` runs the same OBP and served the tests above. The app does not use it: a new API consumer there starts disabled, and only an OBP admin can enable it, so DirectLogin fails for the app. On apisandbox the Sentry consumer is enabled, and all three owner logins were checked (PR #20).
