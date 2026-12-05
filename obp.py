"""Read the three Sentry test-account balances from the OBP sandbox."""

import json
import sys
from decimal import Decimal, InvalidOperation
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import HTTPRedirectHandler, Request, build_opener


BASE_URL = "https://apisandbox.openbankproject.com"
BANK_ID = "sentry-hackathon"
VIEW_ID = "owner"
NORDIC_PAPER_IBAN = "DE79000000000000000002"
ATTACKER_IBAN = "DE52000000000000000003"
ACCOUNTS = (
    ("Company", "sentry-buyer"),
    ("Nordic Paper", "sentry-supplier"),
    ("Attacker", "sentry-simulated-recipient"),
)
LOGIN_FIELDS = ("username", "password", "consumer_key")
ENV_FILE = Path(__file__).with_name(".env")


class ObpError(Exception):
    pass


class NoRedirects(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def direct_login_header(path):
    try:
        lines = path.read_text(encoding="utf-8").splitlines()
    except (OSError, UnicodeError):
        raise ObpError("Could not read the local .env file. See .env.example.") from None

    settings = {}
    for line in lines:
        name, separator, value = line.partition("=")
        if separator and not name.lstrip().startswith("#"):
            settings[name.strip()] = value.strip()

    values = []
    for field in LOGIN_FIELDS:
        name = f"OBP_{field.upper()}"
        value = settings.get(name, "")
        if len(value) >= 2 and value[0] in "\"'" and value[0] == value[-1]:
            value = value[1:-1]
        if not value:
            raise ObpError(f"Set {name} in the local .env file.")
        values.append(f"{field}={header_value(value, name)}")
    return ", ".join(values)


def header_value(value, name):
    if any(not 32 <= ord(character) <= 126 or character in '\\"' for character in value):
        raise ObpError(f"{name} contains characters unsupported by DirectLogin headers.")
    return f'"{value}"'


def request_json(opener, path, operation, authorization, method="GET"):
    request = Request(
        BASE_URL + path,
        method=method,
        headers={
            "Accept": "application/json",
            "Content-Type": "application/json",
            "DirectLogin": authorization,
        },
    )
    try:
        with opener.open(request, timeout=15) as response:
            return json.load(response)
    except HTTPError as error:
        error.close()
        raise ObpError(f"{operation} failed (HTTP {error.code}).") from None
    except (URLError, OSError):
        raise ObpError(f"{operation} could not reach the OBP sandbox.") from None
    except ValueError:
        raise ObpError(f"{operation} returned invalid JSON.") from None


def sandbox_balances(opener, login_header):
    login = request_json(
        opener, "/obp/v6.0.0/my/logins/direct", "DirectLogin", login_header, method="POST"
    )
    token = login.get("token") if isinstance(login, dict) else None
    if not isinstance(token, str) or not token:
        raise ObpError("DirectLogin response did not contain a token.")
    authorization = "token=" + header_value(token, "DirectLogin token")

    for label, account_id in ACCOUNTS:
        account = request_json(
            opener,
            f"/obp/v6.0.0/banks/{BANK_ID}/accounts/{account_id}/{VIEW_ID}/account",
            f"Reading {label} balance",
            authorization,
        )
        try:
            balance = account["balance"]
            currency = balance["currency"]
            amount = Decimal(balance["amount"])
            if not (
                isinstance(currency, str)
                and len(currency) == 3
                and currency.isascii()
                and currency.isalpha()
                and amount.is_finite()
            ):
                raise ValueError
        except (KeyError, TypeError, InvalidOperation, ValueError):
            raise ObpError(f"OBP did not return a usable balance for {label}.") from None
        yield label, account_id, currency, amount


def main():
    try:
        login_header = direct_login_header(ENV_FILE)
        balances = list(sandbox_balances(build_opener(NoRedirects()), login_header))
    except ObpError as error:
        print(error, file=sys.stderr)
        return 1
    for label, account_id, currency, amount in balances:
        print(f"{label} ({account_id}): {currency} {amount}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
