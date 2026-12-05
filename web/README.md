# Sentry web app

This Next.js app holds the guard (`src/lib/sentry.ts`) and the screens. See `docs/adr/0009-the-guard-runs-in-next-js.md`. The Python files at the repo root (`sentry.py`, `demo.py`) are the prototype.

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # guard, IBAN, OBP and AI buyer tests
npm run build
```

The AI buyer card reads an uploaded invoice (PDF or photo) and submits it to the guard (see `docs/adr/0010-the-ai-buyer-only-submits.md`). Sample invoices are in `../samples/invoices/`. The first photo upload downloads tesseract.js's English data, so it can take a few seconds.

Only a colleague can switch Sentry, release a hold or refuse one. Log in at `/login` with any work email and the colleague password. The terminal running the server prints that password on the first page load, unless `COLLEAGUE_PASSWORD` sets it. Without that session the switch, Release and Refuse do nothing, even when posted directly. See `../docs/colleague-login.md` and `docs/adr/0011-the-colleague-logs-in-on-the-server.md`.

Settings (all optional):

| Variable | Meaning |
|---|---|
| `COLLEAGUE_PASSWORD` | The colleague password. Without it, a new random one is printed in the terminal on each start. |
| `ATTACKER_IBAN` | The IBAN the attack form is prefilled with. Use a real sandbox account. |
| `OBP_DIRECT_LOGIN_TOKEN` | Turns on the Open Bank Project check. Without it the check is off. |
| `OBP_BASE_URL` | Defaults to `https://apisandbox.openbankproject.com`. |

To regenerate the IBAN country table from schwifty (from the repo root):

```bash
.venv/bin/python iban_rules.py > web/src/lib/iban-formats.json
```

## Credits

- Landing design system: [Hallmark](https://github.com/nutlope/hallmark) (MIT), theme Dusk.
- Fonts: Wix Madefor Display and Wix Madefor Text (SIL Open Font License), Geist Mono (SIL Open Font License), via `next/font`.
- UI: Next.js, React, Tailwind CSS, shadcn/ui on Base UI, lucide-react (all MIT).
- Hero 3D: [three.js](https://threejs.org) (MIT).
