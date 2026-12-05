"""The bank adapter: send(iban, amount) through Open Bank Project (ADR 0005).

The guard decides first; this only runs after a pay, a payment while Sentry is
off, or a release. It creates a SEPA transaction request from the company
account to the IBAN and answers the sandbox challenge with the documented 123.
"""

import json
import os
import urllib.error
import urllib.request

DEFAULT_BASE_URL = "https://apisandbox.openbankproject.com"
API = "/obp/v5.1.0"
SANDBOX_CHALLENGE_ANSWER = "123"


class ObpError(Exception):
    pass


class ObpBank:
    def __init__(self, request, bank_id, account_id, view_id="owner", currency="EUR"):
        """request(method, path, body|None) -> (status_code, parsed_json_or_text)"""
        self._request = request
        self._base = f"{API}/banks/{bank_id}/accounts/{account_id}"
        self._view_id = view_id
        self._currency = currency
        self.sent = []

    def send(self, iban, amount):
        path = f"{self._base}/{self._view_id}/transaction-request-types/SEPA/transaction-requests"
        body = {
            "to": {"iban": iban},
            "value": {"currency": self._currency, "amount": f"{amount:.2f}"},
            "description": "Sentry payment",
            "charge_policy": "SHARED",
        }
        status, data = self._request("POST", path, body)
        if status not in (200, 201):
            raise ObpError(f"OBP refused the payment ({status}): {data}")
        challenge = data.get("challenge") if isinstance(data, dict) else None
        if challenge and data.get("status") != "COMPLETED":
            answer_path = f"{path}/{data['id']}/challenge"
            status, data = self._request(
                "POST", answer_path, {"id": challenge.get("id"), "answer": SANDBOX_CHALLENGE_ANSWER}
            )
            if status not in (200, 201):
                raise ObpError(f"OBP rejected the challenge answer ({status}): {data}")
        self.sent.append((iban, amount))

    def balance(self):
        """(currency, amount) of the company account, or None if it cannot be read."""
        try:
            status, data = self._request("GET", f"{self._base}/{self._view_id}/account", None)
            if status == 200:
                balance = data["balance"]
                return balance["currency"], float(balance["amount"])
        except Exception:
            pass
        return None


def direct_login_request(base_url, token):
    def request(method, path, body):
        http_request = urllib.request.Request(
            base_url.rstrip("/") + path,
            data=None if body is None else json.dumps(body).encode(),
            headers={
                "Content-Type": "application/json",
                "Authorization": f'DirectLogin token="{token}"',
            },
            method=method,
        )
        try:
            with urllib.request.urlopen(http_request, timeout=15) as response:
                status, text = response.status, response.read().decode()
        except urllib.error.HTTPError as error:
            status, text = error.code, error.read().decode()
        try:
            return status, json.loads(text)
        except ValueError:
            return status, text

    return request


def from_env():
    """An ObpBank from the OBP_* variables, or None when they are not all set."""
    token = os.environ.get("OBP_DIRECT_LOGIN_TOKEN")
    bank_id = os.environ.get("OBP_BANK_ID")
    account_id = os.environ.get("OBP_ACCOUNT_ID")
    if not (token and bank_id and account_id):
        return None
    base_url = os.environ.get("OBP_BASE_URL", DEFAULT_BASE_URL)
    return ObpBank(
        direct_login_request(base_url, token),
        bank_id,
        account_id,
        os.environ.get("OBP_VIEW_ID", "owner"),
    )
