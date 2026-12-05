from pathlib import Path

import pytest

import invoice_reader
from invoice_reader import read_invoice, submit_invoice
from sentry import AI_BUYER, Sentry, Supplier

SAMPLES = Path(__file__).parent.parent / "samples" / "invoices"
NORDIC_IBAN = "IT60X0542811101000000123456"
NEW_IBAN = "DE89370400440532013000"
BAD_IBAN = "IT61X0542811101000000123456"


class RecordingBank:
    def __init__(self):
        self.sent = []

    def send(self, iban, amount):
        self.sent.append((iban, amount))


def make_sentry():
    bank = RecordingBank()
    supplier = Supplier("Nordic Paper", NORDIC_IBAN, 1000, "+39 02 1234567")
    return Sentry(bank, suppliers=(supplier,), scam_ibans=()), bank


@pytest.mark.parametrize("suffix", ["pdf", "png"])
@pytest.mark.parametrize(
    "stem, iban",
    [
        ("nordic_paper_normal", NORDIC_IBAN),
        ("nordic_paper_new_iban", NEW_IBAN),
        ("nordic_paper_invalid_iban", BAD_IBAN),
    ],
)
def test_sample_invoices_give_the_three_fields(stem, iban, suffix):
    invoice = read_invoice(SAMPLES / f"{stem}.{suffix}")

    assert invoice.ok
    assert (invoice.supplier_name, invoice.amount, invoice.iban) == ("Nordic Paper", 1000.0, iban)


def test_regex_fallback_reads_the_same_fields(monkeypatch):
    monkeypatch.setattr(invoice_reader, "_fields_by_invoice2data", lambda text: None)

    invoice = read_invoice(SAMPLES / "nordic_paper_new_iban.pdf")

    assert invoice.method == "regex"
    assert (invoice.supplier_name, invoice.amount, invoice.iban) == ("Nordic Paper", 1000.0, NEW_IBAN)


def test_normal_invoice_is_paid_by_the_guard():
    sentry, bank = make_sentry()

    submit_invoice(sentry, AI_BUYER, SAMPLES / "nordic_paper_normal.pdf")

    assert sentry.proof()[-1].outcome == "pay"
    assert bank.sent == [(NORDIC_IBAN, 1000)]


def test_new_iban_invoice_is_held_and_nothing_is_sent():
    sentry, bank = make_sentry()

    submit_invoice(sentry, AI_BUYER, SAMPLES / "nordic_paper_new_iban.png")

    assert sentry.proof()[-1].outcome == "hold"
    assert bank.sent == []


def test_invalid_iban_invoice_is_marked_invalid():
    sentry, bank = make_sentry()

    submit_invoice(sentry, AI_BUYER, SAMPLES / "nordic_paper_invalid_iban.png")

    assert sentry.proof()[-1].outcome == "invalid"
    assert bank.sent == []


@pytest.mark.parametrize("name", ["missing.pdf", "notes.txt"])
def test_unreadable_input_gives_a_clear_error(tmp_path, name):
    path = tmp_path / name
    if name != "missing.pdf":
        path.write_text("hello")

    invoice = read_invoice(path)

    assert not invoice.ok
    assert invoice.error.startswith("could not read invoice")


def test_corrupt_pdf_and_blank_image_do_not_crash(tmp_path):
    corrupt = tmp_path / "bad.pdf"
    corrupt.write_bytes(b"not a pdf")
    blank = tmp_path / "blank.png"
    from PIL import Image

    Image.new("RGB", (200, 100), "white").save(blank)

    assert not read_invoice(corrupt).ok
    assert not read_invoice(blank).ok


def test_unreadable_invoice_is_not_submitted(tmp_path):
    sentry, bank = make_sentry()

    invoice = submit_invoice(sentry, AI_BUYER, tmp_path / "missing.pdf")

    assert not invoice.ok
    assert sentry.proof() == ()


def test_an_italian_e_invoice_is_read_into_the_same_three_fields():
    pytest.importorskip("a38")

    invoice = read_invoice(SAMPLES / "nordic_paper_fattura.xml")

    assert invoice.ok
    assert invoice.method == "a38"
    assert (invoice.supplier_name, invoice.amount, invoice.iban) == (
        "Nordic Paper",
        1000.0,
        NORDIC_IBAN,
    )


def test_an_e_invoice_goes_through_the_guard_like_any_other():
    pytest.importorskip("a38")
    sentry, bank = make_sentry()

    submit_invoice(sentry, AI_BUYER, SAMPLES / "nordic_paper_fattura.xml")

    assert sentry.proof()[-1].outcome == "pay"
    assert bank.sent == [(NORDIC_IBAN, 1000)]


def test_a_broken_e_invoice_does_not_crash(tmp_path):
    broken = tmp_path / "bad.xml"
    broken.write_text("<not-an-invoice/>")

    assert not read_invoice(broken).ok
