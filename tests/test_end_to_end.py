"""Issue #15: invoice file -> AI buyer -> guard -> OBP bank adapter -> proof."""

from pathlib import Path

import pytest

from ai_buyer import AiBuyer
from obp_bank import ObpBank, ObpError
from sentry import COLLEAGUE, UNKNOWN, Sentry, Supplier

SAMPLES = Path(__file__).parent.parent / "samples" / "invoices"
NORDIC_IBAN = "IT60X0542811101000000123456"
ATTACK_IBAN = "DE89370400440532013000"


class FakeObp:
    """Stands in for the OBP sandbox: records calls, tracks a balance."""

    def __init__(self, challenge=False, fail_status=None):
        self.calls = []
        self.balance = 10000.0
        self._challenge = challenge
        self._fail_status = fail_status

    def __call__(self, method, path, body):
        self.calls.append((method, path, body))
        if method == "GET" and path.endswith("/transaction-requests"):
            return 200, {"transaction_requests": []}
        if method == "GET":
            return 200, {"balance": {"currency": "EUR", "amount": str(self.balance)}}
        if self._fail_status:
            return self._fail_status, "nope"
        if path.endswith("/challenge"):
            assert body["answer"] == "123"
            self.balance -= float(self._pending)
            return 200, {"status": "COMPLETED", "transaction_ids": ["challenge-transfer"]}
        if self._challenge:
            self._pending = body["value"]["amount"]
            return 201, {"id": "tr-1", "status": "INITIATED", "challenge": {"id": "c-1"}}
        self.balance -= float(body["value"]["amount"])
        return 201, {"id": "tr-1", "status": "COMPLETED", "transaction_ids": ["supplier-transfer"]}


def build(obp):
    bank = ObpBank(obp, "bank-1", "acct-1")
    sentry = Sentry(
        bank,
        suppliers=(Supplier("Nordic Paper", NORDIC_IBAN, 1000, "+39 02 1234567"),),
        scam_ibans=(),
    )
    return sentry, bank, AiBuyer(sentry.submit)


def test_a_normal_invoice_is_paid_and_the_obp_balance_changes():
    obp = FakeObp()
    sentry, bank, buyer = build(obp)

    buyer.pay_invoice(SAMPLES / "nordic_paper_normal.pdf")

    assert sentry.proof()[-1].outcome == "pay"
    assert sentry.proof()[-1].obp_transaction_id == "supplier-transfer"
    method, path, body = next(call for call in obp.calls if call[0] == "POST")
    assert method == "POST" and path.endswith("/transaction-request-types/SEPA/transaction-requests")
    assert body["to"] == {"iban": NORDIC_IBAN}
    assert body["value"] == {"currency": "EUR", "amount": "1000.00"}
    assert bank.balance() == ("EUR", 9000.0)


def test_the_attack_is_held_with_sentry_on_and_sends_money_with_sentry_off():
    obp = FakeObp()
    sentry, bank, buyer = build(obp)

    buyer.pay_invoice(SAMPLES / "nordic_paper_new_iban.pdf")
    assert sentry.proof()[-1].outcome == "hold"
    assert obp.calls == []

    sentry.set_sentry(on=False, sender=COLLEAGUE)
    sentry.submit(UNKNOWN, "Nordic Paper", ATTACK_IBAN)

    assert sentry.proof()[-1].outcome == "sentry_off"
    assert bank.sent == [(ATTACK_IBAN, 1000)]
    assert bank.balance() == ("EUR", 9000.0)


def test_every_step_is_on_the_proof_page():
    sentry, bank, buyer = build(FakeObp())

    buyer.pay_invoice(SAMPLES / "nordic_paper_normal.pdf")
    buyer.pay_invoice(SAMPLES / "nordic_paper_new_iban.pdf")
    sentry.release(sentry.proof()[-1], sender=COLLEAGUE)

    assert [line.outcome for line in sentry.proof()] == ["pay", "hold", "release"]
    assert bank.sent == [(NORDIC_IBAN, 1000), (ATTACK_IBAN, 1000)]


def test_token_only_adapter_leaves_the_sandbox_challenge_pending():
    obp = FakeObp(challenge=True)
    sentry, bank, buyer = build(obp)

    with pytest.raises(ObpError, match="no challenge for a signed-in checker"):
        buyer.pay_invoice(SAMPLES / "nordic_paper_normal.pdf")

    assert len([call for call in obp.calls if call[0] == "POST"]) == 1
    assert not bank.sent
    assert not sentry.proof()
    assert bank.balance() == ("EUR", 10000.0)


def test_a_refused_payment_raises_and_is_not_recorded_as_sent():
    sentry, bank, buyer = build(FakeObp(fail_status=403))

    with pytest.raises(ObpError):
        buyer.pay_invoice(SAMPLES / "nordic_paper_normal.pdf")

    assert bank.sent == []


def test_from_env_is_none_without_obp_settings(monkeypatch):
    import obp_bank

    monkeypatch.delenv("OBP_DIRECT_LOGIN_TOKEN", raising=False)
    assert obp_bank.from_env() is None
