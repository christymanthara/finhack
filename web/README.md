# Sentry web app

This Next.js app holds the guard (`src/lib/sentry.ts`) and the screens. See `docs/adr/0009-the-guard-runs-in-next-js.md`. The Python files at the repo root (`sentry.py`, `demo.py`) are the prototype.

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # guard, IBAN and OBP tests
npm run build
```

Settings (all optional):

| Variable | Meaning |
|---|---|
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
- Hero photograph: "Vallée brouillard" by Thomas Bresson, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), from [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Vallee-brouillard.jpg).
- UI: Next.js, React, Tailwind CSS, shadcn/ui on Base UI, lucide-react (all MIT).
