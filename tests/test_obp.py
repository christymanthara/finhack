import io
import json
from decimal import Decimal
from urllib.error import HTTPError

import pytest

import obp


def test_each_balance_uses_its_own_login(monkeypatch, tmp_path):
    env_file = tmp_path / ".env"
    env_file.write_text("OBP_CONSUMER_KEY='example-key'\n", encoding="utf-8")
    owner_logins = (
        ("example-buyer", "sentry-buyer"),
        ("example-supplier", "sentry-supplier"),
        ("example-recipient", "sentry-simulated-recipient"),
    )
    prompts = iter(
        entry for username, _ in owner_logins for entry in (username, "example-password")
    )
    monkeypatch.setattr(obp, "getpass", lambda _: next(prompts))

    responses = []
    expected_requests = []
    for username, account_id in owner_logins:
        token = f"{username}-token"
        responses.extend((
            {"token": token},
            {"id": account_id, "balance": {"currency": "EUR", "amount": "0.00"}},
        ))
        expected_requests.extend((
            (
                "POST",
                "https://apisandbox.openbankproject.com/obp/v6.0.0/my/logins/direct",
                f'username="{username}", password="example-password", consumer_key="example-key"',
            ),
            (
                "GET",
                "https://apisandbox.openbankproject.com/obp/v6.0.0/banks/sentry-hackathon"
                f"/accounts/{account_id}/owner/account",
                f'token="{token}"',
            ),
        ))

    class Sandbox:
        def __init__(self):
            self.requests = []

        def open(self, request, timeout):
            self.requests.append((
                request.get_method(), request.full_url, request.get_header("Directlogin")
            ))
            return io.BytesIO(json.dumps(responses[len(self.requests) - 1]).encode())

    sandbox = Sandbox()
    balances = list(obp.sandbox_balances(sandbox, obp.read_consumer_key(env_file)))

    assert sandbox.requests == expected_requests
    assert balances == [
        ("Company", "sentry-buyer", "EUR", Decimal("0.00")),
        ("Nordic Paper", "sentry-supplier", "EUR", Decimal("0.00")),
        ("Attacker", "sentry-simulated-recipient", "EUR", Decimal("0.00")),
    ]


def test_login_failure_reports_account_role_without_credentials(monkeypatch):
    inputs = iter(("example-buyer", "example-password"))
    monkeypatch.setattr(obp, "getpass", lambda _: next(inputs))

    class Sandbox:
        def open(self, request, timeout):
            assert request.get_method() == "POST"
            body = io.BytesIO(b"example-buyer example-password example-key")
            raise HTTPError(request.full_url, 401, "example-error", {}, body)

    with pytest.raises(obp.ObpError) as error:
        list(obp.sandbox_balances(Sandbox(), "example-key"))
    assert str(error.value) == "DirectLogin for Company failed (HTTP 401)."
