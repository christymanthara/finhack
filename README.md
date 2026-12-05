# Sentry

**Let your AI buyer pay suppliers without ever paying a scammer.**

Companies pay supplier invoices by bank transfer, and a fake "we changed banks, pay this new IBAN" email is a common scam. Sentry is an AI buyer plus a guard that sits **outside** it. The AI buyer reads an invoice and asks to pay. The guard decides **pay**, **hold** or **block** from supplier memory and a scam list. Only then does money move, through the Open Bank Project (OBP) sandbox. A colleague is the only person who can release or refuse a hold, or switch Sentry off. Every decision lands on a proof page.

Terms are in `GLOSSARY.md` and the agreed rules in `docs/adr/`.

**All data is synthetic.** The suppliers, IBANs, invoices, phone numbers and OBP accounts in this repo are made up for the demo. No real person, company or bank account is used.

## What is where

| Path | What it is |
| --- | --- |
| `sentry.py` | The guard: pay / hold / block, release, refuse, Sentry on/off, proof, scoreboard |
| `signing.py` | Ed25519 signature for the AI buyer, and the registry of agents with a Consent (#3, #38) |
| `ai_buyer.py` | The AI buyer: reads an invoice and submits it to the guard, nothing else |
| `invoice_reader.py` | Reads a PDF, photo or Italian e-invoice into supplier name, amount and IBAN |
| `obp_bank.py`, `obp_iban.py`, `obp.py` | OBP: send money, check an IBAN is an account, log in and read balances |
| `seed.json`, `seed.py` | Supplier memory, scam list and attacker IBAN, loaded when the demo starts |
| `demo.py` | The local demo page (Python) |
| `web/` | The Next.js app, with its own guard in TypeScript (see `web/README.md`) |
| `tests/` | The Python tests |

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

The AI buyer signs each request (`signing.py`, issues #3 and #38). The AI buyer card has two buttons that show a failed check: one changes the IBAN after signing, one replays the last signed request. Both are held as sender `unknown`, with the reason on the hold and the proof page. The **Money sent** list names the proof line, outcome and sender behind each payment, so a hold never looks like a payment.

## Run the web app

```
cd web
npm install
npm run dev        # http://localhost:3000
npm test
```

See `web/README.md` for its settings. It needs Node.js 22 or later.

In the Python demo, Sentry on or off is a toggle switch: green ON when the guard is checking payments, red OFF when it is not running. To turn Sentry on or off, or to release or refuse a hold, log in as a colleague at `/login`. The colleague password is printed in that terminal on the first page load, or set it with `COLLEAGUE_PASSWORD` (`docs/colleague-login.md`).

## Seed data

**Stage 2, Laya-Finance (issue #18).** `laya_stage.py` runs only when stage 1 would pay and the request carries a short English `text`. Laya reads only that text, never the IBAN, memory, scam list or sender. It can only add a hold (proof line `stage 2`, release available); a benign label never clears a hold or block, and a model error is a hold. Sentry off never calls Laya. One threshold: the label must be `ordinary` with probability at least 0.7. `pip install laya`; the first call downloads `hravi/laya-finance` (~843 MB) and caches it. The "skip the callback" button on the AI buyer card is the demo line. **Hold timeline.** Every proof line has a time, and a release or refuse records the hold it closes. `/details` and the Python demo show each hold as held at a time, then refused or released at a time by the colleague (with the proof record number), or still waiting.

The Next.js app cannot import the model, so `python laya_server.py` (`LAYA_PORT`, default 8766, 127.0.0.1 only) runs Laya locally and `web/src/lib/laya-client.ts` posts the words to it (`LAYA_URL` to change). If that process is not running, a request with text is held as stage 2 and nothing is paid. The `/demo` button "Pay with a 'skip the callback' message" is the demo line, and `/details` tags the hold "Stage 2".

Supplier memory and the scam list load from `seed.json` when the demo starts (`seed.py`): per supplier a name, one IBAN, one amount and the callback number from the original contract, plus the scam IBANs and the `attacker_iban`. Memory changes only through a release, never by a payment sent while Sentry is off. Nordic Paper's IBAN and `attacker_iban` are still placeholders: replace them with the real OBP sandbox accounts from issue #1, Nordic Paper's `DE79000000000000000002` and the attacker's `DE52000000000000000003` (`docs/obp-sandbox.md`). Keep `attacker_iban` off `scam_ibans` (the attack is a hold); the one scam-list IBAN demos a block.

## Italian e-invoices (bonus)

`invoice_reader.py` also reads a FatturaPA XML file into the same three fields, using [python-a38](https://github.com/Truelite/python-a38) (Apache-2.0). It installed and read the synthetic sample `samples/invoices/nordic_paper_fattura.xml` on the first try, so it was kept. It reads the `.xml` file only, not signed `.p7m` files.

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

## Credits

Every open-source piece we use, with its licence (checked on GitHub and in the installed packages on 2026-12-05). `docs/adr/0006-open-source-pieces.md` says why each was chosen and what the fallback is.

| Project | Used for | Licence |
| --- | --- | --- |
| [Open Bank Project](https://github.com/OpenBankProject) | The sandbox bank: accounts, IBAN check, SEPA payments | Sandbox terms apply (see their site) |
| [RapidOCR](https://github.com/RapidAI/RapidOCR) | Reads text from invoice photos (Python) | Apache-2.0 |
| [invoice2data](https://github.com/invoice-x/invoice2data) | Sorts invoice text into name, amount and IBAN (Python) | MIT |
| [schwifty](https://github.com/mdomke/schwifty) | IBAN validation and country | MIT |
| [python-a38](https://github.com/Truelite/python-a38) | Reads Italian e-invoices (FatturaPA) | Apache-2.0 |
| [pypdf](https://github.com/py-pdf/pypdf) | Reads text from PDF invoices | BSD-3-Clause |
| [Pillow](https://github.com/python-pillow/Pillow), [reportlab](https://www.reportlab.com/) | Only to make the sample invoices | MIT-CMU, BSD-3-Clause |
| [ONNX Runtime](https://github.com/microsoft/onnxruntime) | Runs RapidOCR | MIT |
| [pytest](https://github.com/pytest-dev/pytest) | Python tests | MIT |
| [unpdf](https://github.com/unjs/unpdf) | Reads PDF invoices in the web app | MIT |
| [tesseract.js](https://github.com/naptha/tesseract.js) | Reads invoice photos in the web app | Apache-2.0 |
| [Next.js](https://github.com/vercel/next.js), [React](https://github.com/facebook/react), [Tailwind CSS](https://github.com/tailwindlabs/tailwindcss), [shadcn/ui](https://github.com/shadcn-ui/ui), [Base UI](https://github.com/mui/base-ui), [Vitest](https://github.com/vitest-dev/vitest) | The web app and its tests | MIT |

Read for ideas, no code taken and nothing depends on them: ChangeLock, nameproof, agent-policy-examples, know-your-agent, ACK and AP2 (see ADR 0006). The Visa Trusted Agent Protocol is a pitch line only, and nothing is copied from it. The supplier memory, scam list, guard, hold screen, proof page and scoreboard are our own work.

