"""Country IBAN formats, shared by the backend check and the browser check.

schwifty holds the registry (length and the pattern of each country's BBAN).
The demo page gets this same table as JSON, so the browser and the server
apply the same rule.
"""

import json

try:
    from schwifty import registry as _registry
except ImportError:  # schwifty is optional
    _registry = None


def iban_format_table():
    """{country: {"length": 27, "bban": "^[A-Z]{1}\\d{5}..."}} for every IBAN country."""
    if _registry is None:
        return {}
    table = {}
    for country in _registry.get_countries():
        spec = _registry.get_iban_spec(country)
        if spec is not None:
            table[country] = {"length": spec.iban_length, "bban": spec.regex.pattern}
    return table


def iban_format_table_json():
    return json.dumps(iban_format_table(), separators=(",", ":"))


if __name__ == "__main__":
    # Regenerate the table the web app uses:
    #   .venv/bin/python iban_rules.py > web/src/lib/iban-formats.json
    print(iban_format_table_json())
