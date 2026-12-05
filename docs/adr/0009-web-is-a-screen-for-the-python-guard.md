# The web app is a screen for the Python guard

The Next.js app in `web/` does not hold a guard of its own. `sentry.py` is the only guard, and `python demo.py` serves it as a small JSON API next to the plain HTML demo: `GET /api/state`, and `POST /api/pay`, `/api/sentry`, `/api/attack`, `/api/release`, `/api/refuse`. The web app reads the state and sends the actions from its server actions, so every decision, every IBAN rule, the Open Bank Project checks, and all the tests live in one place. An earlier TypeScript copy of the guard was removed because it did not have the IBAN country table, the country reason, or the Open Bank Project rules, and it had no tests.

Both processes must run for the web demo: `python demo.py` (port 8765, or `DEMO_PORT`) and `npm run dev` in `web/`, with `GUARD_API_URL` set if the guard is not on port 8765. If the guard is not running, the web page says so. The attacker IBAN comes from the guard, and the attack form shows it read-only.
