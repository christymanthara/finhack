"""Read the three Sentry test-account balances from the OBP sandbox."""

import json
import re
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
BUYER_ACCOUNT_ID = "sentry-buyer"
SEPA_REQUEST_PATH = (
    f"/obp/v5.1.0/banks/{BANK_ID}/accounts/{BUYER_ACCOUNT_ID}/{VIEW_ID}"
    "/transaction-request-types/SEPA/transaction-requests"
)
NORDIC_PAPER_IBAN = "DE79000000000000000002"
ATTACKER_IBAN = "DE52000000000000000003"
ACCOUNTS = (
    ("Company", BUYER_ACCOUNT_ID),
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


def request_json(opener, path, operation, authorization, method="GET", body=None):
    request = Request(
        BASE_URL + path,
        data=None if body is None else json.dumps(body).encode("utf-8"),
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


def prompt_direct_login(opener, consumer_key, label):
    with warnings.catch_warnings():
        warnings.simplefilter("error", GetPassWarning)
        try:
            username = getpass(f"OBP sandbox username for {label} (hidden): ").strip()
            password = getpass(f"OBP sandbox password for {label} (hidden): ")
        except (GetPassWarning, EOFError):
            raise ObpError("Could not open a hidden password prompt.") from None
    if not username or not password:
        raise ObpError(f"Enter both sandbox login values for {label}.")
    return direct_login(opener, username, password, consumer_key, label)


def sandbox_balances(opener, consumer_key):
    for label, account_id in ACCOUNTS:
        authorization = prompt_direct_login(opener, consumer_key, label)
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


class ObpBank:
    """Send from the Sentry sandbox company account for one supplier."""

    def __init__(self, opener, authorization, supplier_name):
        self._opener = opener
        self._authorization = authorization
        self._supplier_name = supplier_name
        self.sent = []

    @classmethod
    def from_terminal(cls, supplier_name):
        if not sys.stdin.isatty():
            raise ObpError("Run the OBP demo directly in a terminal to sign in securely.")
        opener = build_opener(NoRedirects())
        authorization = prompt_direct_login(opener, read_consumer_key(ENV_FILE), "Company")
        return cls(opener, authorization, supplier_name)

    def send(self, iban, amount):
        try:
            value = Decimal(str(amount))
            cents = value.quantize(Decimal("0.01"))
            if not value.is_finite() or value <= 0 or value != cents:
                raise ValueError
        except (InvalidOperation, ValueError):
            raise ObpError("SEPA requires a positive EUR amount with at most two decimal places.") from None

        result = request_json(
            self._opener,
            SEPA_REQUEST_PATH,
            "Creating the SEPA transaction request",
            self._authorization,
            method="POST",
            body={
                "to": {"iban": iban},
                "value": {"currency": "EUR", "amount": str(cents)},
                "description": self._supplier_name,
                "charge_policy": "SHARED",
            },
        )
        request_id = result.get("id") if isinstance(result, dict) else None
        if not isinstance(request_id, str) or not re.fullmatch(r"[a-zA-Z0-9_-]+", request_id):
            raise ObpError("OBP did not return a usable SEPA request ID. Check bank history before retrying.")
        if result.get("status") == "INITIATED":
            result = self._answer_challenge(request_id, result)

        if not isinstance(result, dict) or result.get("status") != "COMPLETED":
            raise ObpError(f"OBP did not confirm completion of SEPA request {request_id}.")
        transaction_ids = result.get("transaction_ids")
        if not isinstance(transaction_ids, list) or not transaction_ids or not all(
            isinstance(transaction_id, str) and transaction_id.strip()
            for transaction_id in transaction_ids
        ):
            raise ObpError(f"OBP completed SEPA request {request_id} without a transaction ID.")
        self.sent.append((iban, amount))
        return transaction_ids[0]

    def _answer_challenge(self, request_id, result):
        challenges = result.get("challenges")
        if not challenges and result.get("challenge"):
            challenges = [result["challenge"]]
        if not isinstance(challenges, list) or len(challenges) != 1:
            raise ObpError(f"SEPA request {request_id} requires authorization outside this demo.")
        challenge = challenges[0]
        challenge_id = challenge.get("id") if isinstance(challenge, dict) else None
        if not isinstance(challenge_id, str) or not challenge_id.strip():
            raise ObpError(f"OBP did not return a challenge ID for SEPA request {request_id}.")
        return request_json(
            self._opener,
            f"{SEPA_REQUEST_PATH}/{request_id}/challenge",
            f"Answering the sandbox challenge for SEPA request {request_id}",
            self._authorization,
            method="POST",
            body={"id": challenge_id, "answer": "123"},
        )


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
    except KeyboardInterrupt:
        print("\nStopped.", file=sys.stderr)
        return 130
    for label, account_id, currency, amount in balances:
        print(f"{label} ({account_id}): {currency} {amount}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
