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

Without OBP settings the demo uses a fake ledger. To send through the real Open Bank Project sandbox, set these first (accounts from issue #1):

```
export OBP_DIRECT_LOGIN_TOKEN=...   # DirectLogin token
export OBP_BANK_ID=...              # bank of the company account
export OBP_ACCOUNT_ID=...           # company account that pays
export ATTACKER_IBAN=...            # a real sandbox account, so both balances show
# optional: OBP_BASE_URL, OBP_VIEW_ID (default owner)
```

Flow: invoice file -> AI buyer (`ai_buyer.py`) -> `Sentry.submit` -> `obp_bank.py` SEPA send -> proof page.

## Italian e-invoices (bonus)

`invoice_reader.py` also reads a FatturaPA XML file into the same three fields, using [python-a38](https://github.com/Truelite/python-a38) (Apache-2.0). It installed and read the synthetic sample `samples/invoices/nordic_paper_fattura.xml` on the first try, so it was kept. It reads the `.xml` file only, not signed `.p7m` files.

## Seed data

Supplier memory and the scam list load from `seed.json` when the demo starts (`seed.py`): per supplier a name, one IBAN, one amount and the callback number from the original contract, plus the scam IBANs and the `attacker_iban`. Memory changes only through a release, never by a payment sent while Sentry is off. Nordic Paper's IBAN and `attacker_iban` are still placeholders: replace them with the real OBP sandbox accounts from issue #1. Keep `attacker_iban` off `scam_ibans` (the attack is a hold); the one scam-list IBAN demos a block.
