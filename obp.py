"""Read the three Sentry test-account balances from the OBP sandbox."""

import json
import sys
import warnings
from decimal import Decimal, InvalidOperation
from getpass import GetPassWarning, getpass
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
ENV_FILE = Path(__file__).with_name(".env")


class ObpError(Exception):
    pass


class NoRedirects(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def read_consumer_key(path):
    try:
        lines = path.read_text(encoding="utf-8").splitlines()
    except (OSError, UnicodeError):
        raise ObpError("Could not read the local .env file. See .env.example.") from None

    consumer_key = ""
    for line in lines:
        name, separator, value = line.partition("=")
        if separator and name.strip() == "OBP_CONSUMER_KEY":
            consumer_key = value.strip()
    if (
        len(consumer_key) >= 2
        and consumer_key[0] in "\"'"
        and consumer_key[0] == consumer_key[-1]
    ):
        consumer_key = consumer_key[1:-1]
    if not consumer_key:
        raise ObpError("Set OBP_CONSUMER_KEY in the local .env file.")
    return consumer_key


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


def direct_login(opener, username, password, consumer_key, label):
    login_header = ", ".join((
        "username=" + header_value(username, "Sandbox username"),
        "password=" + header_value(password, "Sandbox password"),
        "consumer_key=" + header_value(consumer_key, "OBP_CONSUMER_KEY"),
    ))
    login = request_json(
        opener,
        "/obp/v6.0.0/my/logins/direct",
        f"DirectLogin for {label}",
        login_header,
        method="POST",
    )
    token = login.get("token") if isinstance(login, dict) else None
    if not isinstance(token, str) or not token:
        raise ObpError("DirectLogin response did not contain a token.")
    return "token=" + header_value(token, "DirectLogin token")


def sandbox_balances(opener, consumer_key):
    for label, account_id in ACCOUNTS:
        with warnings.catch_warnings():
            warnings.simplefilter("error", GetPassWarning)
            username = getpass(f"OBP sandbox username for {label} (hidden): ").strip()
            password = getpass(f"OBP sandbox password for {label} (hidden): ")
        if not username or not password:
            raise ObpError(f"Enter both sandbox login values for {label}.")
        authorization = direct_login(opener, username, password, consumer_key, label)
        del password
        account = request_json(
            opener,
            f"/obp/v6.0.0/banks/{BANK_ID}/accounts/{account_id}/{VIEW_ID}/account",
            f"Reading {label} balance",
            authorization,
        )
        try:
            if account["id"] != account_id:
                raise ValueError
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
    if not sys.stdin.isatty():
        print("Run this script directly in a terminal to enter passwords securely.", file=sys.stderr)
        return 1
    try:
        consumer_key = read_consumer_key(ENV_FILE)
        balances = list(sandbox_balances(build_opener(NoRedirects()), consumer_key))
    except ObpError as error:
        print(error, file=sys.stderr)
        return 1
    except (GetPassWarning, EOFError):
        print("Could not open a hidden password prompt.", file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        print("\nStopped.", file=sys.stderr)
        return 130
    for label, account_id, currency, amount in balances:
        print(f"{label} ({account_id}): {currency} {amount}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
