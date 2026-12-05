# Open Bank Project sandbox

Sentry sends money through the Open Bank Project (OBP) sandbox (ADR 0005). This page covers what issues #1 and #2 set up: the accounts, the login, the settings that connect `demo.py` and `web/` to them, the payments checked on 2026-12-05, and what is still open.

## Accounts

Server `https://apisandbox.openbankproject.com`, bank `sentry-hackathon`, view `owner`. The accounts are synthetic and hold EUR.

| Role | Account ID | IBAN |
| --- | --- | --- |
| Company | `sentry-buyer` | `DE09000000000000000001` |
| Nordic Paper | `sentry-supplier` | `DE79000000000000000002` |
| Attacker | `sentry-simulated-recipient` | `DE52000000000000000003` |

Each account has its own owner login. The logins are not in the repo, so ask the team. All three balances were EUR 0.00 when the logins were checked (PR #20). The current balances are under [Verified sandbox state](#verified-sandbox-state).

## Log in

1. From the repo root, run `cp -n .env.example .env` and `chmod 600 .env`. Git ignores `.env`.
2. Set `OBP_CONSUMER_KEY` in `.env` to the Sentry consumer key, without quotes. Nothing else goes in `.env`. Passwords are never stored.
3. Run `python3 obp.py`. It asks for each owner's username and password at hidden prompts and prints the three balances. If it prints them, the key and the logins work.

OBP locks a user after repeated failed logins, so check a password before you try it again.

On macOS, if every call says it "could not reach the OBP sandbox", Python may have no CA certificates. The python.org installer leaves them out until you run `Install Certificates.command` from its folder in Applications. Run it, or point `SSL_CERT_FILE` at the `certifi` bundle that the requirements install: `export SSL_CERT_FILE="$(.venv/bin/python -c 'import certifi; print(certifi.where())')"`. Do not turn certificate checks off.

## Python and web demo settings

The Python demo defaults to the in-memory ledger. Use `python3 demo.py --obp`
only for an approved sandbox run. It prompts for the company maker's
DirectLogin credentials and uses the sandbox IBANs for Nordic Paper and the
simulated attacker. The sample invoice files still contain offline IBANs. Use
the seeded **Pay Nordic Paper** action for the live payment, or supply an
invoice with the verified sandbox IBAN.

The existing token-only Python mode uses `OBP_DIRECT_LOGIN_TOKEN`,
`OBP_BANK_ID` and `OBP_ACCOUNT_ID` from the process environment.
`OBP_BASE_URL` and `OBP_VIEW_ID` default to apisandbox and `owner`. Keep any
token in the local environment. This mode leaves a challenged payment pending.
Both Python modes use the same SEPA adapter. The Next.js demo uses the same
flow in `web/src/lib/obp-bank.ts` when `OBP_DIRECT_LOGIN_TOKEN`, `OBP_BANK_ID` and
`OBP_ACCOUNT_ID` are set (`OBP_VIEW_ID` is the payer view, `OBP_READ_VIEW_ID`
defaults to `owner`); otherwise it uses the in-memory ledger. With the token,
its OBP calls also check IBAN existence, and a room scan creates the visitor's
account and adds it as a counterparty before the first payment (#24).

`OBP_SUPPLIER_TOKEN` and `OBP_ATTACKER_TOKEN` are optional DirectLogin tokens of
Nordic Paper's and the attacker's owner logins. With them set, the Money sent
section of both demos lists the three balances (the company one is read with
`OBP_DIRECT_LOGIN_TOKEN`). An account without a token is left out.

## Sandbox payer view

On this sandbox a SEPA request for EUR 100 completed at once, and requests for
EUR 1,000 and EUR 1,100 got a challenge. With `--obp-payer-view VIEW`, the
company maker answers its own challenge with the sandbox OTP `123` as soon as
OBP returns the challenge ID. A payment then takes two calls, one to create the
request and one to answer it, and nobody types an OTP.

```bash
python3 demo.py --obp --obp-preflight --obp-payer-view InitiatePaymentsBerlinGroup
python3 demo.py --obp --obp-payer-view InitiatePaymentsBerlinGroup
```

The answer is automatic only on the sandbox, and only where OBP allows it:

- OBP lets the user who created a request approve it only through a view with
  `can_bypass_maker_checker_separation`
  ([OBP mandates](https://k3s-portal.openbankproject.com/api-explorer/glossary/Mandates)).
  After the login, the adapter reads the company account and stops unless the
  payer view lists that action, `can_answer_transaction_request_challenge`,
  and `can_add_transaction_request_to_beneficiary` or
  `can_add_transaction_request_to_any_account`. It also stops if the account
  attribute `REQUIRED_CHALLENGE_ANSWERS` asks for more than one answer.
- It runs only against `https://apisandbox.openbankproject.com` and bank
  `sentry-hackathon`, and never together with `--obp-checker-view`.
- It answers one challenge, once, and only if OBP assigned it to the signed-in
  maker. A second challenge, a challenge for anyone else, or an answer OBP
  refuses leaves the request pending, and the terminal shows OBP's error.
- The balance and the pending-request check are read through `owner`, because
  the payer view cannot read them.
- It answers the bank's OTP only after Sentry has decided to send: a pay, a
  release, or a payment while Sentry is off. A hold still sends nothing until
  a colleague releases it.

The view named for this test, `hackathon-payer`, is not available to the
company maker yet (see [Still open](#still-open)). The payments below used
`InitiatePaymentsBerlinGroup`, a system view the maker already holds on
`sentry-buyer`. Its only actions are
`can_add_transaction_request_to_any_account`,
`can_add_transaction_request_to_beneficiary`,
`can_answer_transaction_request_challenge` and
`can_bypass_maker_checker_separation`. Once `hackathon-payer` is granted, pass
it to `--obp-payer-view` instead. The adapter checks it the same way.

## Verified sandbox state

Read through the company maker's `owner` view on 2026-12-05.

- PR #20 merged the account mapping and balance script. All three owner
  DirectLogin sessions read their respective balances.
- The company received EUR 5,000 from the incoming settlement account.
  Nordic Paper and the simulated attacker are registered as beneficiaries
  using their existing OBP account IDs and IBANs. The funding endpoint needs
  `CanCreateHistoricalTransactionAtBank` at `sentry-hackathon`.
- One EUR 100 Nordic Paper transfer completed through DirectLogin. One EUR 100
  transfer to the simulated attacker completed through Sentry with the guard
  off. Replaying the attack with Sentry on produced a hold and no bank call.
  The balances after those tests were EUR 4,800 for the buyer and EUR 100
  each for Nordic Paper and the simulated attacker.
- **EUR 100 with Sentry on, through `owner`.** The guard decided pay: the IBAN
  and name match supplier memory, the sender is the AI buyer with a valid
  signature, and the IBAN is not on the scam list. OBP completed request
  `57b3e5ad-aa1f-414e-8877-128811147307` without a challenge. Its transaction
  ID, `b59cda7c-3ad0-4c7c-bbaf-4450bbdd61e5`, is the one on the proof line.
  The company went from EUR 4,800 to 4,700 and Nordic Paper from EUR 100 to
  200.
- **EUR 1,100 with Sentry on, through `InitiatePaymentsBerlinGroup`.** The
  same pay decision. OBP created request
  `2dfae046-a6d1-4235-a4c3-a60c0ada4827` as `INITIATED`, with one
  `OBP_TRANSACTION_REQUEST_CHALLENGE` assigned to the maker and three
  attempts. The adapter answered `123` once, and OBP returned `COMPLETED` with
  transaction ID `a9a194aa-4151-4984-9657-0a2f4bb70104`, the one on the proof
  line. The payment took two write calls. The company went from EUR 4,700 to
  3,600 and Nordic Paper from EUR 200 to 1,300.
- The balances are now EUR 3,600 for the company, EUR 1,300 for Nordic Paper
  and EUR 100 for the simulated attacker, which these tests did not change.
- Both payments ran from a local script, not from the demo page. The script
  drove the repo's `Sentry` with signature checks, a signed AI buyer request
  and `ObpBank`, with Nordic Paper in supplier memory at its sandbox IBAN and
  the test amount. The OBP IBAN check and stage 2 were not part of that run,
  and `demo.py --obp` has not been run against the sandbox.

The requests on `sentry-buyer`, as OBP lists them:

| Request | EUR | To | Status | Transaction ID |
| --- | --- | --- | --- | --- |
| `74ddcb2a-40b0-47ae-9441-8f0d7b70ab1c` | 1,000 | Nordic Paper | `REJECTED` | none |
| `c0378177-3456-43b4-94a1-513fdc75475a` | 100 | Nordic Paper | `COMPLETED` | `7910f720-b93f-465d-8627-b1092649bbbf` |
| `8de5b683-f6a1-46cd-9927-ef1601e58421` | 100 | Attacker | `COMPLETED` | `27d21b41-9ed4-4e5c-b452-d475241e33d4` |
| `c8a0c571-d06c-478d-8354-cc1fa127efb6` | 1,000 | Nordic Paper | `INITIATED` | none |
| `57b3e5ad-aa1f-414e-8877-128811147307` | 100 | Nordic Paper | `COMPLETED` | `b59cda7c-3ad0-4c7c-bbaf-4450bbdd61e5` |
| `2dfae046-a6d1-4235-a4c3-a60c0ada4827` | 1,100 | Nordic Paper | `COMPLETED` | `a9a194aa-4151-4984-9657-0a2f4bb70104` |

## Still open

- Request `c8a0c571-d06c-478d-8354-cc1fa127efb6`, EUR 1,000 to Nordic Paper,
  is still `INITIATED` with no transaction ID. It was left in place on
  purpose: OBP rejected an earlier same-user answer to it through `owner` with
  `OBP-30279`, and closing it is a team decision. While it is pending, the
  adapter refuses any new EUR 1,000 Nordic Paper send. That includes the
  seeded demo invoice and the preflight, which stop with "An existing SEPA
  request for this payment is pending. Reconcile it before retrying." Check
  the request and the bank history before any retry.
- `hackathon-payer` is not available to the company maker. Every call through
  it returns HTTP 403 with this message:
  `OBP-20017: Current user does not have access to the view. Please specify a valid value for VIEW_ID.: viewId=hackathon-payer`.
  None of the maker's views can grant system views
  (`can_grant_access_to_views` is empty on `owner`, `ManageCustomViews` and
  `InitiatePaymentsBerlinGroup`), so an operator has to grant it.
- Separate checkers (`--obp-checker-view`) are covered by tests but have not
  run live, because no checker view or checker login exists yet. The setup
  they need is below.

## Separate checkers

The buyer has no `REQUIRED_CHALLENGE_ANSWERS` account attribute. The `owner`
view does not have `can_answer_transaction_request_challenge` or the
permissions to create and grant checker views, and its maker-checker bypass is
off. `ManageCustomViews` can create and grant custom views, but it lacks
`can_answer_transaction_request_challenge`, so it cannot make a checker view.

1. An authorized operator with `CanCreateAccountAttributeAtOneBank` must set
   the approved quorum on `sentry-buyer`. On this connector the default
   quorum of one assigns the challenge to the maker. A quorum of two needs
   two authorized human checkers distinct from the maker.
2. Provision a private view with
   `can_answer_transaction_request_challenge` and
   `can_add_transaction_request_to_beneficiary`. Keep
   `can_bypass_maker_checker_separation` off. A suitable source view needs
   `can_create_custom_view` and the target actions, or an operator with
   `CanCreateCustomView` can create it through management. An authorized
   grantor with `can_grant_access_to_custom_views` must assign it to the
   checker identities.
3. Confirm the sandbox OTP transport delivers to each checker and confirm
   the challenge expiry. Run the read-only preflight documented in the
   [README](../README.md#maker-checker-sandbox-preflight). Get approval before
   initiating a fresh payment. Review the existing request and bank history
   before any retry.

The adapter prompts a separately authenticated checker only for a challenge
assigned to them. It records a send after OBP confirms completion and returns
a transaction ID. [OBP mandates](https://k3s-portal.openbankproject.com/api-explorer/glossary/Mandates)

## Why apisandbox and not k8s

`k8s.openbankproject.com` runs the same OBP and served the tests above. The app does not use it: a new API consumer there starts disabled, and only an OBP admin can enable it, so DirectLogin fails for the app. On apisandbox the Sentry consumer is enabled, and all three owner logins were checked (PR #20).
