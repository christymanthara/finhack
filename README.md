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
