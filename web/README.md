# Sentry web screen

This Next.js app is only a screen. The guard is `sentry.py` at the repo root; see `docs/adr/0009-web-is-a-screen-for-the-python-guard.md`.

Run both from the repo root:

```bash
# 1. the guard (JSON API on http://127.0.0.1:8765)
.venv/bin/python demo.py          # use DEMO_PORT=8770 if 8765 is taken

# 2. the screen (http://localhost:3000)
cd web
npm install
GUARD_API_URL=http://127.0.0.1:8765 npm run dev
```

`GUARD_API_URL` defaults to `http://127.0.0.1:8765`. If the guard is not running, the page says so.
