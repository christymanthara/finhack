"""Compatibility entry point for the Python demo's configured OBP session.

The SEPA adapter and maker-checker rules live in obp.ObpBank. The token-only
entry point can send an unchallenged payment and leaves challenges pending.
"""

import json
import os
from urllib.error import HTTPError, URLError
from urllib.request import Request, build_opener

from obp import (
    BASE_URL, OBP_REQUEST_TIMEOUT, NoRedirects, ObpBank as SepaBank, ObpError,
    ObpHttpError, header_value,
)


class ObpBank(SepaBank):
    def __init__(self, request, bank_id, account_id, view_id="owner", currency="EUR",
                 supplier_name="Sentry payment"):
        """Accept the existing request(method, path, body) transport."""
        self._legacy_request = request
        super().__init__(None, "", supplier_name, bank_id=bank_id, account_id=account_id,
                         view_id=view_id, currency=currency)

    def _request(self, path, operation, authorization, method="GET", body=None):
        try:
            status, data = self._legacy_request(method, path, body)
        except (URLError, OSError):
            raise ObpError(f"{operation} could not reach the OBP sandbox.") from None
        if not 200 <= status < 300:
            if not isinstance(data, bytes):
                data = (data if isinstance(data, str) else json.dumps(data)).encode("utf-8")
            raise ObpHttpError(operation, status, data)
        if not isinstance(data, dict):
            raise ObpError(f"{operation} returned invalid JSON.")
        return data


# The three sandbox accounts, each with its own owner login (docs/obp-sandbox.md).
# An account without a token is left out of the list.
BALANCE_ACCOUNTS = (
    ("Company", "OBP_ACCOUNT_ID", "sentry-buyer", "OBP_DIRECT_LOGIN_TOKEN"),
    ("Nordic Paper", None, "sentry-supplier", "OBP_SUPPLIER_TOKEN"),
    ("Attacker", None, "sentry-simulated-recipient", "OBP_ATTACKER_TOKEN"),
)


def read_balance(request, bank_id, account_id, view_id="owner"):
    """(currency, amount) of one account, or None if it cannot be read."""
    try:
        status, data = request("GET", f"/obp/v5.1.0/banks/{bank_id}/accounts/{account_id}/{view_id}/account", None)
        if status == 200:
            return data["balance"]["currency"], float(data["balance"]["amount"])
    except Exception:
        pass
    return None


def balances(environ=None, request_for=None):
    """[(label, (currency, amount))] for the accounts whose token is set and
    whose balance can be read."""
    environ = os.environ if environ is None else environ
    request_for = request_for or (lambda base, token: direct_login_request(base, token))
    base_url = environ.get("OBP_BASE_URL", BASE_URL)
    bank_id = environ.get("OBP_BANK_ID")
    rows = []
    for label, account_variable, default_account, variable in BALANCE_ACCOUNTS:
        account_id = (account_variable and environ.get(account_variable)) or default_account
        token = environ.get(variable)
        if not (token and bank_id):
            continue
        balance = read_balance(request_for(base_url, token), bank_id, account_id, environ.get("OBP_VIEW_ID", "owner"))
        if balance:
            rows.append((label, balance))
    return rows


def direct_login_request(base_url, token):
    opener = build_opener(NoRedirects())
    authorization = "DirectLogin token=" + header_value(token, "DirectLogin token")

    def request(method, path, body):
        http_request = Request(
            base_url.rstrip("/") + path,
            data=None if body is None else json.dumps(body).encode("utf-8"),
            headers={
                "Accept": "application/json",
                "Content-Type": "application/json",
                "Authorization": authorization,
            },
            method=method,
        )
        try:
            with opener.open(http_request, timeout=OBP_REQUEST_TIMEOUT) as response:
                status, raw = response.status, response.read()
        except HTTPError as error:
            with error:
                return error.code, error.read()
        try:
            return status, json.loads(raw)
        except ValueError:
            return status, raw

    return request


def from_env(supplier_name="Sentry payment"):
    """Build the existing token-only adapter from the local OBP settings."""
    token = os.environ.get("OBP_DIRECT_LOGIN_TOKEN")
    bank_id = os.environ.get("OBP_BANK_ID")
    account_id = os.environ.get("OBP_ACCOUNT_ID")
    if not (token and bank_id and account_id):
        return None
    return ObpBank(
        direct_login_request(os.environ.get("OBP_BASE_URL", BASE_URL), token),
        bank_id, account_id, os.environ.get("OBP_VIEW_ID", "owner"),
        supplier_name=supplier_name,
    )
