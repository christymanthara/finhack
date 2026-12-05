import io
import json
from decimal import Decimal
from urllib.error import HTTPError

import pytest

import obp
from sentry import AI_BUYER, COLLEAGUE, UNKNOWN, Sentry, Supplier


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

    with pytest.raises(obp.ObpHttpError) as error:
        list(obp.sandbox_balances(Sandbox(), "example-key"))
    assert str(error.value) == "DirectLogin for Company failed (HTTP 401)."
    assert error.value.body == b"example-buyer example-password example-key"


class PaymentSandbox:
    def __init__(self, *responses, pending=()):
        self.responses = iter(responses)
        self.requests = []
        self.authorizations = []
        self.pending = pending

    def open(self, request, timeout):
        authorization = request.get_header("Directlogin")
        if request.get_method() == "GET":
            assert request.full_url.endswith("/sentry-buyer/owner/transaction-requests")
            assert authorization == 'token="example-token"'
            return io.BytesIO(json.dumps({"transaction_requests": self.pending}).encode())
        assert request.get_method() == "POST"
        self.authorizations.append(authorization)
        self.requests.append((request.full_url, json.loads(request.data)))
        response = next(self.responses)
        if isinstance(response, HTTPError):
            raise response
        return io.BytesIO(json.dumps(response).encode())


def payment_guard(sandbox, **approval):
    bank = obp.ObpBank(sandbox, 'token="example-token"', "Nordic Paper", **approval)
    guard = Sentry(
        bank,
        suppliers=(Supplier("Nordic Paper", obp.NORDIC_PAPER_IBAN, 1000, "test callback"),),
        scam_ibans=("GB82WEST12345698765432",),
    )
    return bank, guard


def completed(transaction_id):
    return {"id": "request-1", "status": "COMPLETED", "transaction_ids": [transaction_id]}


def test_sentry_sends_to_the_supplier_and_the_attacker_only_when_allowed():
    sandbox = PaymentSandbox(completed("supplier-transfer"), completed("attacker-transfer"))
    bank, guard = payment_guard(sandbox)
    sepa_url = (
        "https://apisandbox.openbankproject.com/obp/v5.1.0/banks/sentry-hackathon"
        "/accounts/sentry-buyer/owner/transaction-request-types/SEPA/transaction-requests"
    )

    guard.submit(AI_BUYER, "Nordic Paper", obp.NORDIC_PAPER_IBAN)
    guard.submit(UNKNOWN, "Nordic Paper", obp.ATTACKER_IBAN)
    guard.submit(UNKNOWN, "Nordic Paper", "GB82WEST12345698765432")
    guard.submit(AI_BUYER, "Nordic Paper", "DE79000000000000000003")
    guard.set_sentry(False, COLLEAGUE)
    guard.submit(UNKNOWN, "Nordic Paper", obp.ATTACKER_IBAN)

    assert sandbox.requests == [
        (
            sepa_url,
            {
                "to": {"iban": iban},
                "value": {"currency": "EUR", "amount": "1000.00"},
                "description": "Nordic Paper",
                "charge_policy": "SHARED",
            },
        )
        for iban in (obp.NORDIC_PAPER_IBAN, obp.ATTACKER_IBAN)
    ]
    assert bank.sent == [(obp.NORDIC_PAPER_IBAN, 1000), (obp.ATTACKER_IBAN, 1000)]
    assert [line.outcome for line in guard.proof()] == ["pay", "hold", "block", "invalid", "sentry_off"]
    assert [line.obp_transaction_id for line in guard.proof()] == [
        "supplier-transfer", None, None, None, "attacker-transfer",
    ]
    assert guard.supplier("Nordic Paper").iban == obp.NORDIC_PAPER_IBAN


@pytest.mark.parametrize("challenge", [
    {"challenges": [{"id": "challenge-1", "user_id": "checker"}]},
    {"challenge": {"id": "challenge-1", "user_id": "checker"}},
])
def test_release_answers_with_a_separate_checker_and_records_the_result(challenge):
    sandbox = PaymentSandbox(
        {"id": "request-1", "status": "INITIATED", **challenge},
        completed("release-transfer"),
    )
    _, guard = payment_guard(
        sandbox, maker_user_id="maker",
        checkers=(obp.ObpChecker("checker", "_checker", 'token="checker-token"'),),
        answer_challenge=lambda checker, amount: "checker-otp",
    )
    guard.submit(UNKNOWN, "Nordic Paper", obp.ATTACKER_IBAN)
    guard.release(guard.proof()[0], COLLEAGUE)

    assert sandbox.requests[1] == (
        sandbox.requests[0][0].replace("/owner/", "/_checker/") + "/request-1/challenge",
        {"id": "challenge-1", "answer": "checker-otp"},
    )
    assert sandbox.authorizations == ['token="example-token"', 'token="checker-token"']
    assert guard.proof()[-1].outcome == "release"
    assert guard.proof()[-1].obp_transaction_id == "release-transfer"
    assert guard.supplier("Nordic Paper").iban == obp.ATTACKER_IBAN


def test_uncompleted_payment_does_not_record_a_send():
    sandbox = PaymentSandbox(
        {"id": "request-1", "status": "INITIATED", "challenges": [{"id": "challenge-1", "user_id": "checker"}]},
        {"id": "request-1", "status": "NEXT_CHALLENGE_PENDING"},
    )
    bank, guard = payment_guard(
        sandbox, maker_user_id="maker",
        checkers=(obp.ObpChecker("checker", "_checker", 'token="checker-token"'),),
        answer_challenge=lambda checker, amount: "checker-otp",
    )

    with pytest.raises(obp.ObpError, match="request-1.*needs more"):
        guard.submit(AI_BUYER, "Nordic Paper", obp.NORDIC_PAPER_IBAN)
    with pytest.raises(obp.ObpError, match="earlier send was not confirmed"):
        guard.submit(AI_BUYER, "Nordic Paper", obp.NORDIC_PAPER_IBAN)

    assert len(sandbox.requests) == 2
    assert not bank.sent
    assert not guard.proof()


def test_maker_cannot_be_configured_as_a_checker():
    with pytest.raises(obp.ObpError, match="separate OBP identities and sessions"):
        payment_guard(
            PaymentSandbox(), maker_user_id="maker",
            checkers=(obp.ObpChecker("maker", "_checker", 'token="different-token"'),),
            answer_challenge=lambda checker, amount: "checker-otp",
        )


def test_maker_assigned_challenge_is_left_pending():
    sandbox = PaymentSandbox({
        "id": "request-1", "status": "INITIATED",
        "challenges": [{"id": "challenge-1", "user_id": "maker"}],
    })
    def unexpected_prompt(checker, amount):
        pytest.fail("A maker-assigned challenge must not prompt for an OTP")

    _, guard = payment_guard(
        sandbox, maker_user_id="maker",
        checkers=(obp.ObpChecker("checker", "_checker", 'token="checker-token"'),),
        answer_challenge=unexpected_prompt,
    )
    with pytest.raises(obp.ObpError, match="request-1.*no challenge for a signed-in checker"):
        guard.submit(AI_BUYER, "Nordic Paper", obp.NORDIC_PAPER_IBAN)
    assert sandbox.authorizations == ['token="example-token"']
    assert not guard.proof()


def test_two_checkers_answer_in_their_own_sessions():
    pending = HTTPError(
        "https://apisandbox.openbankproject.com", 400, "Pending", {},
        io.BytesIO(b'{"message":"OBP-40019: NEXT_CHALLENGE_PENDING"}'),
    )
    sandbox = PaymentSandbox(
        {"id": "request-1", "status": "INITIATED",
         "challenges": [{"id": "id-a", "user_id": "a"}, {"id": "id-b", "user_id": "b"}]},
        pending,
        completed("two-checker-transfer"),
    )
    bank, _ = payment_guard(
        sandbox, maker_user_id="maker",
        checkers=(obp.ObpChecker("a", "_checker", 'token="token-a"'),
                  obp.ObpChecker("b", "_checker", 'token="token-b"')),
        answer_challenge=lambda checker, amount: f"code-{checker.user_id}",
    )
    assert bank.send(obp.NORDIC_PAPER_IBAN, 1000) == "two-checker-transfer"
    assert sandbox.authorizations == ['token="example-token"', 'token="token-a"', 'token="token-b"']
    assert [body for _, body in sandbox.requests[1:]] == [
        {"id": "id-a", "answer": "code-a"},
        {"id": "id-b", "answer": "code-b"},
    ]


def test_existing_pending_request_blocks_a_duplicate_submission():
    sandbox = PaymentSandbox(pending=[{
        "status": "INITIATED",
        "details": {
            "to_sepa": {"iban": obp.NORDIC_PAPER_IBAN},
            "value": {"currency": "EUR", "amount": "1000"},
        },
    }])
    bank, guard = payment_guard(sandbox)
    with pytest.raises(obp.ObpError, match="existing SEPA request.*pending"):
        guard.submit(AI_BUYER, "Nordic Paper", obp.NORDIC_PAPER_IBAN)
    assert not sandbox.requests
    assert not bank.sent


@pytest.mark.parametrize("extra_actions, allowed", [
    ([], True),
    (["can_bypass_maker_checker_separation"], False),
])
def test_checker_view_must_enforce_maker_checker(monkeypatch, extra_actions, allowed):
    def account(*args, **kwargs):
        return {
            "id": obp.BUYER_ACCOUNT_ID,
            "views_available": [{
                "view_id": "_checker",
                "allowed_actions": [
                    "can_answer_transaction_request_challenge",
                    "can_add_transaction_request_to_beneficiary",
                    *extra_actions,
                ],
            }],
        }
    monkeypatch.setattr(obp, "request_json", account)
    if allowed:
        obp._require_checker_view(object(), "checker-token", "_checker")
    else:
        with pytest.raises(obp.ObpError, match="enforce maker-checker separation"):
            obp._require_checker_view(object(), "checker-token", "_checker")
