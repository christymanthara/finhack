import json

import pytest

import demo
from sentry import COLLEAGUE, UNKNOWN, AI_BUYER, Sentry, _iban_is_valid
from seed import load_seed


class Bank:
    def __init__(self):
        self.sent = []

    def send(self, iban, amount):
        self.sent.append((iban, amount))


def guard_from_seed():
    seed = load_seed()
    bank = Bank()
    return seed, bank, Sentry(bank, seed.suppliers, seed.scam_ibans)


def test_the_seed_file_has_several_suppliers_with_valid_ibans():
    seed = load_seed()
    assert len(seed.suppliers) >= 3
    assert all(_iban_is_valid(s.iban) for s in seed.suppliers)
    assert all(s.callback_number and s.amount > 0 for s in seed.suppliers)


def test_the_attacker_is_off_the_scam_list_so_the_attack_is_a_hold():
    seed, bank, sentry = guard_from_seed()
    sentry.submit(UNKNOWN, "Nordic Paper", seed.attacker_iban)
    assert sentry.proof()[-1].outcome == "hold"
    assert bank.sent == []


def test_a_scam_list_iban_from_the_seed_is_blocked():
    seed, bank, sentry = guard_from_seed()
    sentry.submit(AI_BUYER, "Nordic Paper", seed.scam_ibans[0])
    assert sentry.proof()[-1].outcome == "block"


def test_every_seeded_supplier_is_paid_at_its_own_memory():
    seed, bank, sentry = guard_from_seed()
    for supplier in seed.suppliers:
        sentry.submit(AI_BUYER, supplier.name, supplier.iban)
    assert bank.sent == [(s.iban, s.amount) for s in seed.suppliers]


def test_memory_changes_only_through_a_release_not_a_payment_while_sentry_is_off():
    seed, bank, sentry = guard_from_seed()
    original = sentry.supplier("Lyon Packaging").iban
    sentry.set_sentry(False, COLLEAGUE)
    sentry.submit(UNKNOWN, "Lyon Packaging", seed.attacker_iban)
    assert sentry.supplier("Lyon Packaging").iban == original


def test_the_demo_starts_from_the_seed_file():
    assert {s.name for s in demo.GUARD.suppliers()} == {s.name for s in load_seed().suppliers}
    assert "Rhine Logistics" in demo.page()


def test_a_bad_seed_is_refused(tmp_path):
    seed = {
        "suppliers": [
            {"name": "A", "iban": "x", "amount": 1, "callback_number": "1"},
            {"name": "A", "iban": "y", "amount": 1, "callback_number": "2"},
        ],
        "scam_ibans": [],
    }
    path = tmp_path / "seed.json"
    path.write_text(json.dumps(seed))
    with pytest.raises(ValueError):
        load_seed(path)

    seed["suppliers"].pop()
    seed["scam_ibans"] = ["DE89 3704 0044 0532 0130 00"]
    seed["attacker_iban"] = "DE89370400440532013000"
    path.write_text(json.dumps(seed))
    with pytest.raises(ValueError):
        load_seed(path)


def test_the_banner_says_money_was_sent_when_sentry_is_off():
    import demo

    seed, bank, sentry = guard_from_seed()
    sentry.set_sentry(False, COLLEAGUE)
    sentry.submit(UNKNOWN, "Nordic Paper", seed.attacker_iban)

    kind, headline, detail = demo.banner(sentry.proof()[-1])
    assert kind == "danger"
    assert "Sentry is off" in headline and seed.attacker_iban in headline and "€1000" in headline
    assert "not the IBAN in supplier memory" in detail


def test_the_banner_for_each_outcome():
    import demo

    seed, bank, sentry = guard_from_seed()
    sentry.submit(AI_BUYER, "Nordic Paper", seed.suppliers[0].iban)
    assert demo.banner(sentry.proof()[-1])[0] == "ok"
    sentry.submit(UNKNOWN, "Nordic Paper", seed.attacker_iban)
    kind, headline, _ = demo.banner(sentry.proof()[-1])
    assert kind == "warn" and headline.startswith("Held")
    sentry.release(sentry.proof()[-1], COLLEAGUE)
    assert demo.banner(sentry.proof()[-1])[1].startswith("Released")
    assert demo.banner(None) is None
