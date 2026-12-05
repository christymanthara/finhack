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
Both Python modes use the same SEPA adapter. The Next.js demo uses the
in-memory ledger. If `OBP_DIRECT_LOGIN_TOKEN` is set, its OBP calls check IBAN
existence.

## Verified sandbox state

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
  each for Nordic Paper and the simulated attacker. The transfer IDs are
  recorded in PR #29.
- End-to-end live verification of a Nordic Paper payment through Sentry with
  the guard on is still pending. The automated test covers that path.

## Before testing a live challenge

The bank rejected same-user approval with `OBP-30279`. Request
`c8a0c571-d06c-478d-8354-cc1fa127efb6` remains `INITIATED` without a completed
transaction ID. Reconcile it before submitting a replacement.

The buyer has no `REQUIRED_CHALLENGE_ANSWERS` account attribute. The visible
`owner` view does not have `can_answer_transaction_request_challenge` or the
permissions to create and grant checker views. Maker-checker bypass is off.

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
