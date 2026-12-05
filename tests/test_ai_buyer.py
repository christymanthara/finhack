from pathlib import Path

from ai_buyer import AiBuyer
from sentry import AI_BUYER, Sentry, Supplier

SAMPLES = Path(__file__).parent.parent / "samples" / "invoices"
NORDIC_IBAN = "IT60X0542811101000000123456"


class RecordingBank:
    def __init__(self):
        self.sent = []

    def send(self, iban, amount):
        self.sent.append((iban, amount))


def make():
    bank = RecordingBank()
    supplier = Supplier("Nordic Paper", NORDIC_IBAN, 1000, "+39 02 1234567")
    sentry = Sentry(bank, suppliers=(supplier,), scam_ibans=())
    return AiBuyer(sentry.submit), sentry, bank


def test_a_normal_invoice_is_paid():
    buyer, sentry, bank = make()

    buyer.pay_invoice(SAMPLES / "nordic_paper_normal.pdf")

    line = sentry.proof()[-1]
    assert (line.sender, line.outcome) == (AI_BUYER, "pay")
    assert bank.sent == [(NORDIC_IBAN, 1000)]


def test_an_invoice_with_a_changed_iban_is_held():
    buyer, sentry, bank = make()

    buyer.pay_invoice(SAMPLES / "nordic_paper_new_iban.png")

    line = sentry.proof()[-1]
    assert (line.sender, line.outcome) == (AI_BUYER, "hold")
    assert bank.sent == []


def test_an_unreadable_invoice_is_not_submitted(tmp_path):
    buyer, sentry, bank = make()
    bad = tmp_path / "notes.txt"
    bad.write_text("hello")

    invoice = buyer.pay_invoice(bad)

    assert not invoice.ok
    assert sentry.proof() == ()


def test_the_ai_buyer_holds_no_way_to_release_refuse_or_switch_the_guard():
    buyer, _, _ = make()

    for name in ("release", "refuse", "set_sentry"):
        assert not hasattr(buyer, name)
