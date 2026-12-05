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

Without OBP settings the demo uses a fake ledger. To send through the real Open Bank Project sandbox, set these first. `docs/obp-sandbox.md` says how to get the token, which payments were verified and what is still open.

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

**Hold screen (issue #9).** Each hold on `/demo` (Next.js) and in the Python demo shows the sender, the supplier, the amount, both IBANs, every reason and the callback number from supplier memory. A colleague can refuse it, or press **Valid supplier-approve request** to release it; that button appears only when the supplier was found. The Money sent list also shows the OBP balances of the company, Nordic Paper and the attacker. They need `OBP_BANK_ID` and `OBP_DIRECT_LOGIN_TOKEN`, plus the optional `OBP_SUPPLIER_TOKEN` and `OBP_ATTACKER_TOKEN` (`docs/obp-sandbox.md`); an account without a token is left out. Only the Python demo sends real payments, so only there does a balance change when you pay.

## Seed data

**Stage 2, Laya-Finance (issue #18).** `laya_stage.py` runs only when stage 1 would pay and the request carries a short English `text`. Laya reads only that text, never the IBAN, memory, scam list or sender. It can only add a hold (proof line `stage 2`, release available); a benign label never clears a hold or block, and a model error is a hold. Sentry off never calls Laya. One threshold: the label must be `ordinary` with probability at least 0.7. `pip install laya`; the first call downloads `hravi/laya-finance` (~843 MB) and caches it. The "skip the callback" button on the AI buyer card is the demo line. **Hold timeline.** Every proof line has a time, and a release or refuse records the hold it closes. `/details` and the Python demo show each hold as held at a time, then refused or released at a time by the colleague (with the proof record number), or still waiting.

The Next.js app cannot import the model, so `python laya_server.py` (`LAYA_PORT`, default 8766, 127.0.0.1 only) runs Laya locally and `web/src/lib/laya-client.ts` posts the words to it (`LAYA_URL` to change). If that process is not running, a request with text is held as stage 2 and nothing is paid. The `/demo` button "Pay with a 'skip the callback' message" is the demo line, and `/details` tags the hold "Stage 2".

**Room demo (#24, #43).** `/demo` shows two QR codes, one per sandbox bank: Keen Cygnus Nightingale Bank (`keen-cygnus-nightingale-5c32`, Sentry on) and Umber Fontis Turtle Bank (`umber-fontis-turtle-c1e9`, Sentry off). A code opens `/visit/<bank id>` on the phone. The first scan opens one account (random label, product code and German IBAN, balance EUR 0) and the phone remembers it; a later scan returns to the same account. The visitor runs the same checks at either bank: the AI buyer pays Nordic Paper, an unknown sender asks to pay a new IBAN, an unknown sender asks to pay the scam-list IBAN, or types a name and IBAN. Open the demo from the laptop's network address, or let it swap `localhost` for that address itself (`PUBLIC_BASE_URL` overrides). With `OBP_DIRECT_LOGIN_TOKEN` set, a scan creates the account on the sandbox (`OBP_ACCOUNT_API`, default `/obp/v7.0.0`; the login needs the `CanCreateAccount` role at both banks); without it the account is held by the demo only. With `OBP_DIRECT_LOGIN_TOKEN`, `OBP_BANK_ID` and `OBP_ACCOUNT_ID` set, `web/` also sends through the sandbox (`web/src/lib/obp-bank.ts`, the TypeScript twin of `obp.py`'s payer-view mode: set `OBP_VIEW_ID` to the payer view): a pay, a payment while Sentry is off or a release adds the visitor's account as a counterparty of the company account, creates the SEPA request, answers the maker's own challenge with `123`, and is listed as money sent only once OBP completes it. Hold and block never call OBP. Without those settings, money moves through the in-memory ledger and a balance is what the ledgers sent to that IBAN. The sandbox items in `docs/obp-sandbox.md` (funding the company account, the pending EUR 1000 request, the payer view grant) still need doing once by whoever holds the login. The scoreboard counts the Sentry bank only; the open bank has its own money sent and no guard, and only a colleague releases, refuses or turns Sentry on or off. The presenter, on the laptop at `localhost`, is a colleague with no login; a phone is not (ADR 0011).


Supplier memory and the scam list load from `seed.json` when the demo starts (`seed.py`): per supplier a name, one IBAN, one amount and the callback number from the original contract, plus the scam IBANs and the `attacker_iban`. Memory changes only through a release, never by a payment sent while Sentry is off. The offline fixtures use placeholder IBANs. The Python OBP demo uses the verified Nordic Paper and simulated attacker sandbox IBANs for `sentry-hackathon`. Keep `attacker_iban` off `scam_ibans` (the attack is a hold); the one scam-list IBAN demos a block.

## Italian e-invoices (bonus)

`invoice_reader.py` also reads a FatturaPA XML file into the same three fields, using [python-a38](https://github.com/Truelite/python-a38) (Apache-2.0). It installed and read the synthetic sample `samples/invoices/nordic_paper_fattura.xml` on the first try, so it was kept. It reads the `.xml` file only, not signed `.p7m` files.

## Open Bank Project sandbox

Use the existing synthetic accounts at `https://apisandbox.openbankproject.com`.
The bank ID is `sentry-hackathon` and the account directory lists the `owner`
view on all three accounts. The app settings, the payments verified on
2026-12-05 and what is still open are in `docs/obp-sandbox.md`.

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

### SEPA sandbox demo

The Python demo defaults to the in-memory ledger with `python3 demo.py`
(Python 3.10+). After the sandbox is prepared and a test run is approved, use
`python3 demo.py --obp` and enter the company account owner's login at the
hidden prompts. Open the displayed `127.0.0.1` URL. This mode uses Nordic
Paper's sandbox IBAN in supplier memory and sends approved requests from
`sentry-buyer` through the `owner` view.

The maker initiates the EUR SEPA request. The adapter records a transaction ID
only after OBP confirms completion. If OBP returns a challenge, the adapter
prompts the separately authenticated checker assigned to it for their OTP.
For a multi-checker request it submits at most one answer per checker and waits
for OBP's final decision. A request assigned only to the maker stays pending
for reconciliation. The terminal shows the path to a private file containing
any OBP HTTP error body. [OBP maker-checker documentation](https://k3s-portal.openbankproject.com/api-explorer/glossary/Mandates)

**Sandbox payer view.** On the sandbox only,
`python3 demo.py --obp --obp-payer-view InitiatePaymentsBerlinGroup` has the
maker answer its own challenge with the sandbox OTP `123`: one call creates
the request and one answers it, and nobody types an OTP. Before the first
payment the adapter checks that OBP lets the same user create and approve a
request through that view (`can_bypass_maker_checker_separation`). It refuses
outside the sandbox and together with checker views. It answers only the
bank's OTP after Sentry has decided to send, so a hold still waits for a
colleague. Details and limits are under
[Sandbox payer view](docs/obp-sandbox.md#sandbox-payer-view).

**Verified on 2026-12-05, with Sentry on.** EUR 100 to Nordic Paper through
`owner` completed without a challenge. EUR 1,100 to Nordic Paper through
`InitiatePaymentsBerlinGroup` got one challenge, which the adapter answered
once, and completed. Each proof line carries its OBP transaction ID. The
company went from EUR 4,800 to 3,600 and Nordic Paper from EUR 100 to 1,300.
A local script drove the repo's guard and adapter for these payments.
`demo.py --obp` itself has not been run against the sandbox. A EUR 1,000
request from an earlier test is still pending, and it blocks the seeded
EUR 1,000 invoice until it is closed
([Still open](docs/obp-sandbox.md#still-open)).

### Maker-checker sandbox preflight

The buyer account currently has no `REQUIRED_CHALLENGE_ANSWERS` attribute and
its visible `owner` view lacks `can_answer_transaction_request_challenge`.
In this connector, a quorum of one assigns the challenge to the payment
initiator. For a quorum of two, the sandbox operator needs two authorized human
checkers apart from the maker and confirmed OTP delivery to both. This path is
covered by tests but has not run live.

The operator must provision the following specifically on `sentry-buyer`:

- The `REQUIRED_CHALLENGE_ANSWERS` account attribute for the approved quorum.
  Creating it requires `CanCreateAccountAttributeAtOneBank` on
  `sentry-hackathon`.
- A private checker view with `can_answer_transaction_request_challenge` and
  `can_add_transaction_request_to_beneficiary`. Keep
  `can_bypass_maker_checker_separation` off. A source view with
  `can_create_custom_view` and the target actions can create it. The
  management alternative requires `CanCreateCustomView`.
- Access to that view for each approved checker. The grantor needs
  `can_grant_access_to_custom_views` on their source view. Confirm the sandbox
  OTP transport and challenge lifetime through the operator.

After provisioning, run the read-only preflight with the actual checker view
ID once for each authorized human. For example, for a two-checker quorum:

```bash
python3 demo.py --obp --obp-preflight --obp-checker-view _checker --obp-checker-view _checker
```

Reconcile any pending Nordic Paper request before a live test. After explicit
approval for a new sandbox payment, use the same command without
`--obp-preflight`, submit the Nordic Paper invoice once, and have each checker
enter their own OTP promptly. Use `--obp-challenge-ttl` with the operator's
confirmed lifetime if it differs from the 600-second default. Verify the
request is completed, its transaction ID appears in Sentry's proof, and the
buyer and supplier balances changed by the expected amounts.

For live sandbox payments, the bank setup also requires:

- The company owner can initiate transactions through `owner`.
- Both recipient IBANs are registered as beneficiaries of `sentry-buyer`.
  The live test verified the existing Nordic Paper and simulated attacker
  beneficiaries through the company's `owner` view. [OBP counterparty and SEPA scenario](https://k3s-portal.openbankproject.com/api-explorer/glossary/Scenario%203%3A%20Create%20counterparty%20and%20make%20payment)
- The company has funds. The existing EUR `OBP-INCOMING-SETTLEMENT-ACCOUNT`
  is the proposed source for a sandbox funding entry to `sentry-buyer`.
  An operator with `CanCreateHistoricalTransactionAtBank` can submit it to
  `POST /obp/v5.1.0/banks/sentry-hackathon/management/historical/transactions`.
  Confirm the funding amount first. The two demo sends use EUR 1,000 each,
  so the buyer needs EUR 2,000 plus any sandbox charges to run both. The
  company held EUR 3,600 on 2026-12-05.
  [OBP sandbox funding example](https://github.com/OpenBankProject/do-data-import#create-the-balance)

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
