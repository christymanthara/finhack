# Sentry

A guard in front of supplier payments. An AI buyer asks to pay an invoice; Sentry decides **pay**, **hold** or **block**; only then does money move through the Open Bank Project (OBP) sandbox. Terms are in `GLOSSARY.md`, rules in `docs/adr/`.

## Run the tests

```
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python -m pytest
```

`pytest` is in `requirements.txt`. Plain `python3 -m unittest` finds 0 tests, because the tests are written for pytest.

## Run the demo end to end

```
.venv/bin/python demo.py
```

Without OBP settings the demo uses a fake ledger. To send through the real Open Bank Project sandbox, set these first. `docs/obp-sandbox.md` says how to get the token and what to fix before the first real payment.

```
export OBP_DIRECT_LOGIN_TOKEN=...                 # the company owner's DirectLogin token
export OBP_BANK_ID=sentry-hackathon               # bank of the company account
export OBP_ACCOUNT_ID=sentry-buyer                # company account that pays
export ATTACKER_IBAN=DE52000000000000000003       # a real sandbox account, so both balances show
# optional: OBP_BASE_URL, OBP_VIEW_ID (default owner)
```

Flow: invoice file -> AI buyer (`ai_buyer.py`) -> `Sentry.submit` -> `obp_bank.py` SEPA send -> proof page.

## Italian e-invoices (bonus)

`invoice_reader.py` also reads a FatturaPA XML file into the same three fields, using [python-a38](https://github.com/Truelite/python-a38) (Apache-2.0). It installed and read the synthetic sample `samples/invoices/nordic_paper_fattura.xml` on the first try, so it was kept. It reads the `.xml` file only, not signed `.p7m` files.

## Seed data

Supplier memory and the scam list load from `seed.json` when the demo starts (`seed.py`): per supplier a name, one IBAN, one amount and the callback number from the original contract, plus the scam IBANs and the `attacker_iban`. Memory changes only through a release, never by a payment sent while Sentry is off. Nordic Paper's IBAN and `attacker_iban` are still placeholders: replace them with the real OBP sandbox accounts from issue #1, Nordic Paper's `DE79000000000000000002` and the attacker's `DE52000000000000000003` (`docs/obp-sandbox.md`). Keep `attacker_iban` off `scam_ibans` (the attack is a hold); the one scam-list IBAN demos a block.

## Open Bank Project sandbox

Use the existing synthetic accounts at `https://apisandbox.openbankproject.com`.
The bank ID is `sentry-hackathon` and the account directory lists the `owner`
view on all three accounts. The app settings and what to fix before the first
real payment are in `docs/obp-sandbox.md`.

| Sentry role | OBP account ID | Sandbox IBAN |
| --- | --- | --- |
| Company | `sentry-buyer` | `DE09000000000000000001` |
| Nordic Paper | `sentry-supplier` | `DE79000000000000000002` |
| Attacker | `sentry-simulated-recipient` | `DE52000000000000000003` |

If `.env` is absent, create it with `cp -n .env.example .env` and restrict its
permissions with `chmod 600 .env`. Set `OBP_CONSUMER_KEY` to the registered
Sentry Consumer Key. Git ignores `.env`.

Run `python3 obp.py` from a local terminal and enter each account owner's
username and password when prompted. Input is hidden and the script only reads
`OBP_CONSUMER_KEY` from `.env`. Each login reads its own account through the
`owner` view. [OBP DirectLogin documentation](https://k3s-portal.openbankproject.com/api-explorer/glossary/Authentication:%20Direct%20Login)

Live verification succeeded for all three owner logins. Company, Nordic Paper,
and Attacker each had a balance of EUR 0.00 at the time of the check.

The bank lists `SEPA` among its supported transaction request types. For issue
#2, the SEPA operation `OBPv4.0.0-createTransactionRequestSepa` is
listed at `/obp/v5.1.0/banks/sentry-hackathon/accounts/sentry-buyer/{grant_view_id}/transaction-request-types/SEPA/transaction-requests`.
The source account is the company account. The company owner's `owner` view
was verified for balance reads. The SEPA operation requires a view with transaction
request permissions or the applicable `CanCreateAnyTransactionRequest` role.
[OBP view documentation](https://k3s-portal.openbankproject.com/api-explorer/glossary/View)

The local demo (`python3 demo.py`, Python 3.10+) uses Nordic Paper's sandbox
IBAN in supplier memory and shows the simulated attacker's sandbox IBAN in the
attack form. The demo records sends in its in-memory ledger.
