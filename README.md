# Sentry

A guard in front of supplier payments. An AI buyer asks to pay an invoice; Sentry decides **pay**, **hold** or **block**; only then does money move through the Open Bank Project (OBP) sandbox. Terms are in `GLOSSARY.md`, rules in `docs/adr/`.

## Run the tests

```
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python -m pytest
```

`pytest` is in `requirements.txt`. Plain `python3 -m unittest` finds 0 tests, because the tests are written for pytest.
