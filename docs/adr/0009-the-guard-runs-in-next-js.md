# The guard runs in Next.js

The Next.js app in `web/` is the product's backend and screen. The guard lives in `web/src/lib/sentry.ts`, and its server actions call it directly. `sentry.py`, `demo.py` and the Python tests at the repo root are the prototype the guard was ported from. They stay as a reference and are no longer where new work goes.

The port keeps the decisions the same. `web/src/lib/sentry.test.ts` mirrors `tests/test_sentry.py` case for case, and the new IBAN and Open Bank Project checks are tested in both. The pieces:

- `iban.ts` checks the country, the exact length, the pattern of the account part, and the check digits. Its country table, `iban-formats.json`, is generated from schwifty's registry with `.venv/bin/python iban_rules.py > web/src/lib/iban-formats.json`, so the rules match the prototype. The same file runs in the browser for the live check on the attack form.
- `obp.ts` asks Open Bank Project whether an IBAN is an account, and reads the answers as exists, missing, or unknown (ADR 0005). It is on only when `OBP_DIRECT_LOGIN_TOKEN` is set.
- `sentry.ts` is async, because the Open Bank Project check and the bank send are network calls. If Open Bank Project cannot be reached the request is held (ADR 0003).

One difference from the prototype: schwifty also checks some countries' own check digits inside the account part. The TypeScript check does not, so it can accept an IBAN that schwifty rejects for such a country. Check digits, length and format are checked for every country.
