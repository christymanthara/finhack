# Sentry

## Open Bank Project sandbox

Use the existing synthetic accounts at `https://apisandbox.openbankproject.com`.
The bank ID is `sentry-hackathon` and the account directory lists the `owner`
view on all three accounts.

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

### Maker-checker sandbox preflight

The buyer account currently has no `REQUIRED_CHALLENGE_ANSWERS` attribute and
its visible `owner` view lacks `can_answer_transaction_request_challenge`.
In this connector, a quorum of one assigns the challenge to the payment
initiator. For a quorum of two, the sandbox operator needs two authorized human
checkers apart from the maker and confirmed OTP delivery to both.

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
  so the buyer needs EUR 2,000 plus any sandbox charges to run both.
  [OBP sandbox funding example](https://github.com/OpenBankProject/do-data-import#create-the-balance)
