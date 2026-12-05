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

The adapter sends EUR SEPA requests, answers the single dummy sandbox challenge
when required, and records the completed transaction ID on the proof line.
After a connection failure, check the company's transaction history before
retrying a payment. [OBP transaction request documentation](https://k3s-portal.openbankproject.com/api-explorer/glossary/Transaction-Request-Introduction)

Before a live sandbox test, verify the following:

- The company owner can initiate transactions through `owner`.
- Both recipient IBANs are registered as beneficiaries of `sentry-buyer`. The
  sandbox counterparty lookup returned an empty list for the company's
  `owner` view. Link the existing Nordic Paper and simulated attacker
  accounts to that view before testing. [OBP counterparty and SEPA scenario](https://k3s-portal.openbankproject.com/api-explorer/glossary/Scenario%203%3A%20Create%20counterparty%20and%20make%20payment)
- The company has funds. The existing EUR `OBP-INCOMING-SETTLEMENT-ACCOUNT`
  is the proposed source for a sandbox funding entry to `sentry-buyer`.
  An operator with `CanCreateHistoricalTransactionAtBank` can submit it to
  `POST /obp/v5.1.0/banks/sentry-hackathon/management/historical/transactions`.
  Confirm the funding amount first. The two demo sends use EUR 1,000 each,
  so the buyer needs EUR 2,000 plus any sandbox charges to run both.
  [OBP sandbox funding example](https://github.com/OpenBankProject/do-data-import#create-the-balance)
