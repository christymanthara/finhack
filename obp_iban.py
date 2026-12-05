"""Ask Open Bank Project whether an IBAN belongs to an account in the sandbox.

Uses OBPv4.0.0-getAccountByAccountRouting. Observed answers on the sandbox:
  200                      the account exists and we can see it
  400 OBP-20019            the account exists but our user has no view on it
  404 OBP-30073            no account with this IBAN at any bank
Anything else (network error, login problem) is "unknown", not "no".
"""

import json
import os
import urllib.error
import urllib.request

QUERY_PATH = "/obp/v5.1.0/management/accounts/account-routing-query"


class ObpIbanDirectory:
    def __init__(self, post):
        """post(body: dict) -> (status_code: int, message: str)"""
        self._post = post

    def exists(self, iban):
        """True if OBP has an account with this IBAN, False if not, None if unknown."""
        body = {
            "account_routing": {
                "scheme": "IBAN",
                "address": "".join(iban.split()).upper(),
            }
        }
        try:
            status, message = self._post(body)
        except Exception:
            return None
        if status == 200:
            return True
        if status == 400 and "OBP-20019" in message:
            return True
        if status == 404 and "OBP-30073" in message:
            return False
        return None


def direct_login_post(base_url, token):
    url = base_url.rstrip("/") + QUERY_PATH

    def post(body):
        request = urllib.request.Request(
            url,
            data=json.dumps(body).encode(),
            headers={
                "Content-Type": "application/json",
                "Authorization": f'DirectLogin token="{token}"',
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(request, timeout=5) as response:
                return response.status, response.read().decode()
        except urllib.error.HTTPError as error:
            return error.code, error.read().decode()

    return post


def from_env():
    """A directory built from OBP_BASE_URL and OBP_DIRECT_LOGIN_TOKEN, or None."""
    base_url = os.environ.get("OBP_BASE_URL", "https://apisandbox.openbankproject.com")
    token = os.environ.get("OBP_DIRECT_LOGIN_TOKEN")
    if not token:
        return None
    return ObpIbanDirectory(direct_login_post(base_url, token))
