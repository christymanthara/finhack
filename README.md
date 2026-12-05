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
permissions with `chmod 600 .env`. Fill in `OBP_USERNAME`, `OBP_PASSWORD`, and
`OBP_CONSUMER_KEY` with the team's sandbox DirectLogin credentials. Use one
`KEY=value` entry per line. Git ignores `.env`.

Run `python3 obp.py` to log in and print the three current balances. The login
must have access to the `owner` view on each account. [OBP DirectLogin documentation](https://k3s-portal.openbankproject.com/api-explorer/glossary/Authentication:%20Direct%20Login)

The bank lists `SEPA` among its supported transaction request types. For issue
#2, the SEPA operation `OBPv4.0.0-createTransactionRequestSepa` is
listed at `/obp/v5.1.0/banks/sentry-hackathon/accounts/sentry-buyer/{grant_view_id}/transaction-request-types/SEPA/transaction-requests`.
The source account is the company account. `owner` is the account holder's view
to verify with the team's login. The operation requires a view with transaction
request permissions or the applicable `CanCreateAnyTransactionRequest` role.
[OBP view documentation](https://k3s-portal.openbankproject.com/api-explorer/glossary/View)

The local demo (`python3 demo.py`, Python 3.10+) uses Nordic Paper's sandbox
IBAN in supplier memory and shows the simulated attacker's sandbox IBAN in the
attack form. The demo records sends in its in-memory ledger.
