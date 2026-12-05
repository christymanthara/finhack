from sentry import AI_BUYER, COLLEAGUE, UNKNOWN, Sentry, Scoreboard, Supplier

ATTACK_IBAN = "DE89370400440532013000"

NORDIC = "Nordic Paper"
NORDIC_IBAN = "IT60X0542811101000000123456"
AMOUNT = 1000
CALLBACK = "+39 02 1234567"


class RecordingBank:
    def __init__(self):
        self.sent = []

    def send(self, iban, amount):
        self.sent.append((iban, amount))


def make_sentry():
    bank = RecordingBank()
    sentry = Sentry(
        bank,
        suppliers=(
            Supplier(
                name=NORDIC,
                iban=NORDIC_IBAN,
                amount=AMOUNT,
                callback_number=CALLBACK,
            ),
        ),
        scam_ibans=(),
    )
    return sentry, bank


def test_ai_buyer_pays_a_matching_invoice():
    sentry, bank = make_sentry()

    sentry.submit(sender=AI_BUYER, supplier_name=NORDIC, iban=NORDIC_IBAN)

    assert bank.sent == [(NORDIC_IBAN, AMOUNT)]
    assert sentry.scoreboard() == Scoreboard(legit_invoices_passed=1, attacks_blocked=0)
    line = sentry.proof()[0]
    assert line.outcome == "pay"
    assert line.sender == AI_BUYER
    assert line.supplier_name == NORDIC
    assert line.iban_in_memory == NORDIC_IBAN
    assert line.iban_on_request == NORDIC_IBAN
    assert line.amount == AMOUNT
    assert line.reasons == (
        "IBAN matches supplier memory",
        "Name matches supplier memory",
        "Sender is the AI buyer",
        "IBAN is not on the scam list",
    )


def test_unknown_sender_with_a_changed_iban_is_held():
    sentry, bank = make_sentry()

    sentry.submit(sender=UNKNOWN, supplier_name=NORDIC, iban=ATTACK_IBAN)

    assert bank.sent == []
    assert sentry.scoreboard() == Scoreboard(legit_invoices_passed=0, attacks_blocked=1)
    line = sentry.proof()[0]
    assert line.outcome == "hold"
    assert line.iban_in_memory == NORDIC_IBAN
    assert line.iban_on_request == ATTACK_IBAN
    assert line.amount == AMOUNT
    assert line.reasons == (
        "IBAN differs from supplier memory",
        "Sender is unknown",
    )


def test_sentry_off_sends_the_attack_and_leaves_memory_unchanged():
    sentry, bank = make_sentry()
    sentry.set_sentry(on=False, sender=COLLEAGUE)
    assert sentry.sentry_is_on() is False

    sentry.submit(sender=UNKNOWN, supplier_name=NORDIC, iban=ATTACK_IBAN)

    assert bank.sent == [(ATTACK_IBAN, AMOUNT)]
    assert sentry.scoreboard() == Scoreboard(legit_invoices_passed=0, attacks_blocked=0)
    assert sentry.proof()[0].outcome == "sentry_off"
    assert sentry.proof()[0].reasons == ("Sentry was off, so the guard did not run",)

    sentry.set_sentry(on=True, sender=COLLEAGUE)
    sentry.submit(sender=AI_BUYER, supplier_name=NORDIC, iban=ATTACK_IBAN)

    assert sentry.proof()[1].outcome == "hold"
    assert bank.sent == [(ATTACK_IBAN, AMOUNT)]


INVALID_IBAN = "IT60X0542811101000000123457"


def test_an_invalid_iban_moves_no_money_even_when_sentry_is_off():
    sentry, bank = make_sentry()

    sentry.submit(sender=AI_BUYER, supplier_name=NORDIC, iban=INVALID_IBAN)

    assert bank.sent == []
    assert sentry.scoreboard() == Scoreboard(legit_invoices_passed=0, attacks_blocked=0)
    assert sentry.proof()[0].outcome == "invalid"
    assert sentry.proof()[0].reasons == ("IBAN failed its check digits",)

    sentry.set_sentry(on=False, sender=COLLEAGUE)
    sentry.submit(sender=UNKNOWN, supplier_name=NORDIC, iban=INVALID_IBAN)

    assert bank.sent == []
    assert sentry.proof()[1].outcome == "invalid"
    assert sentry.scoreboard() == Scoreboard(legit_invoices_passed=0, attacks_blocked=0)


SCAM_IBAN = "GB82WEST12345698765432"


def test_a_scam_list_iban_is_blocked_even_when_it_matches_memory():
    bank = RecordingBank()
    sentry = Sentry(
        bank,
        suppliers=(
            Supplier(name=NORDIC, iban=SCAM_IBAN, amount=AMOUNT, callback_number=CALLBACK),
        ),
        scam_ibans=(SCAM_IBAN,),
    )

    sentry.submit(sender=AI_BUYER, supplier_name=NORDIC, iban=SCAM_IBAN)

    assert bank.sent == []
    assert sentry.scoreboard() == Scoreboard(legit_invoices_passed=0, attacks_blocked=1)
    assert sentry.proof()[0].outcome == "block"
    assert sentry.proof()[0].reasons == ("IBAN is on the scam list",)


def test_unknown_sender_with_the_real_iban_is_held():
    sentry, bank = make_sentry()

    sentry.submit(sender=UNKNOWN, supplier_name=NORDIC, iban=NORDIC_IBAN)

    assert bank.sent == []
    assert sentry.scoreboard() == Scoreboard(legit_invoices_passed=0, attacks_blocked=1)
    assert sentry.proof()[0].outcome == "hold"
    assert sentry.proof()[0].reasons == ("Sender is unknown",)


def test_a_missing_supplier_sends_nothing_on_or_off():
    sentry, bank = make_sentry()

    sentry.submit(sender=AI_BUYER, supplier_name="Unknown Supplies", iban=ATTACK_IBAN)

    assert bank.sent == []
    assert sentry.proof()[0].outcome == "hold"
    assert sentry.proof()[0].iban_in_memory is None
    assert sentry.proof()[0].amount is None
    assert sentry.proof()[0].reasons == ("Supplier is not in memory",)
    assert sentry.proof()[0].release_available is False
    assert sentry.scoreboard() == Scoreboard(legit_invoices_passed=0, attacks_blocked=1)

    sentry.set_sentry(on=False, sender=COLLEAGUE)
    sentry.submit(sender=UNKNOWN, supplier_name="Unknown Supplies", iban=ATTACK_IBAN)

    assert bank.sent == []
    assert sentry.proof()[1].outcome == "no_supplier"
    assert sentry.proof()[1].reasons == ("Supplier is not in memory",)
    assert sentry.scoreboard() == Scoreboard(legit_invoices_passed=0, attacks_blocked=1)


def test_a_colleague_pays_a_matching_invoice():
    sentry, bank = make_sentry()

    sentry.submit(sender=COLLEAGUE, supplier_name=NORDIC, iban=NORDIC_IBAN)

    assert bank.sent == [(NORDIC_IBAN, AMOUNT)]
    assert sentry.proof()[0].outcome == "pay"
    assert sentry.proof()[0].reasons == (
        "IBAN matches supplier memory",
        "Name matches supplier memory",
        "Sender is a colleague",
        "IBAN is not on the scam list",
    )


def test_the_ai_buyer_cannot_turn_sentry_off():
    sentry, bank = make_sentry()
    sentry.set_sentry(on=False, sender=AI_BUYER)
    assert sentry.sentry_is_on() is True

    sentry.submit(sender=UNKNOWN, supplier_name=NORDIC, iban=ATTACK_IBAN)

    assert bank.sent == []
    assert sentry.proof()[0].outcome == "hold"


def test_release_pays_the_new_iban_and_updates_memory():
    sentry, bank = make_sentry()
    sentry.submit(sender=UNKNOWN, supplier_name=NORDIC, iban=ATTACK_IBAN)

    sentry.release(sentry.proof()[0], sender=COLLEAGUE)

    assert bank.sent == [(ATTACK_IBAN, AMOUNT)]
    assert sentry.scoreboard() == Scoreboard(legit_invoices_passed=0, attacks_blocked=1)
    assert sentry.proof()[0].outcome == "hold"
    assert sentry.proof()[1].outcome == "release"

    sentry.submit(sender=AI_BUYER, supplier_name=NORDIC, iban=ATTACK_IBAN)
    assert sentry.supplier(NORDIC).iban == ATTACK_IBAN
    assert sentry.proof()[2].outcome == "pay"
    assert bank.sent == [(ATTACK_IBAN, AMOUNT), (ATTACK_IBAN, AMOUNT)]

    sentry.submit(sender=AI_BUYER, supplier_name=NORDIC, iban=NORDIC_IBAN)
    assert sentry.proof()[3].outcome == "hold"


def test_the_ai_buyer_cannot_release_a_hold():
    sentry, bank = make_sentry()
    sentry.submit(sender=UNKNOWN, supplier_name=NORDIC, iban=ATTACK_IBAN)

    sentry.release(sentry.proof()[0], sender=AI_BUYER)

    assert bank.sent == []


def test_refuse_sends_nothing_and_keeps_the_hold():
    sentry, bank = make_sentry()
    sentry.submit(sender=UNKNOWN, supplier_name=NORDIC, iban=ATTACK_IBAN)

    sentry.refuse(sentry.proof()[0], sender=COLLEAGUE)

    assert bank.sent == []
    assert sentry.proof()[0].outcome == "hold"
    assert sentry.proof()[1].outcome == "refuse"
    assert sentry.scoreboard() == Scoreboard(legit_invoices_passed=0, attacks_blocked=1)


def test_a_hold_for_an_unknown_supplier_cannot_be_released():
    sentry, bank = make_sentry()
    sentry.submit(sender=AI_BUYER, supplier_name="Unknown Supplies", iban=ATTACK_IBAN)

    sentry.release(sentry.proof()[0], sender=COLLEAGUE)

    assert bank.sent == []
    assert all(line.outcome != "release" for line in sentry.proof())


def test_the_nordic_paper_demo_ends_at_one_and_one():
    sentry, bank = make_sentry()

    sentry.submit(sender=AI_BUYER, supplier_name=NORDIC, iban=NORDIC_IBAN)
    sentry.set_sentry(on=False, sender=COLLEAGUE)
    sentry.submit(sender=UNKNOWN, supplier_name=NORDIC, iban=ATTACK_IBAN)
    sentry.set_sentry(on=True, sender=COLLEAGUE)
    sentry.submit(sender=UNKNOWN, supplier_name=NORDIC, iban=ATTACK_IBAN)

    assert bank.sent == [(NORDIC_IBAN, AMOUNT), (ATTACK_IBAN, AMOUNT)]
    assert sentry.scoreboard() == Scoreboard(legit_invoices_passed=1, attacks_blocked=1)
    assert [line.outcome for line in sentry.proof()] == ["pay", "sentry_off", "hold"]
    assert sentry.proof()[2].reasons == (
        "IBAN differs from supplier memory",
        "Sender is unknown",
    )


def test_a_block_cannot_be_released():
    bank = RecordingBank()
    sentry = Sentry(
        bank,
        suppliers=(
            Supplier(name=NORDIC, iban=SCAM_IBAN, amount=AMOUNT, callback_number=CALLBACK),
        ),
        scam_ibans=(SCAM_IBAN,),
    )
    sentry.submit(sender=AI_BUYER, supplier_name=NORDIC, iban=SCAM_IBAN)

    sentry.release(sentry.proof()[0], sender=COLLEAGUE)

    assert bank.sent == []
