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
        "IBAN country DE differs from supplier memory country IT",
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
        "IBAN country DE differs from supplier memory country IT",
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


def test_a_wrong_check_digit_is_invalid_and_moves_no_money():
    sentry, bank = make_sentry()
    sentry.submit(AI_BUYER, NORDIC, "IT60X0542811101000000123457")
    assert bank.sent == []
    assert sentry.proof()[-1].outcome == "invalid"


def test_an_iban_with_spaces_and_lowercase_is_accepted():
    from sentry import _iban_is_valid

    assert _iban_is_valid("it60 x054 2811 1010 0000 0123 456")


def test_malformed_ibans_are_invalid():
    from sentry import _iban_is_valid

    for bad in ("", "NOTANIBAN123", "IT60", "12345678901234567890"):
        assert not _iban_is_valid(bad)


def test_our_own_check_agrees_with_the_main_check_on_the_samples():
    from sentry import _iban_is_valid, _own_iban_is_valid

    for iban in (NORDIC_IBAN, ATTACK_IBAN, "IT60X0542811101000000123457", "NOTANIBAN123"):
        assert _iban_is_valid(iban) == _own_iban_is_valid(iban)


def test_a_different_country_adds_a_reason_but_does_not_change_the_hold():
    sentry, bank = make_sentry()
    sentry.submit(UNKNOWN, NORDIC, ATTACK_IBAN)
    line = sentry.proof()[-1]
    assert line.outcome == "hold"
    assert any("country DE differs" in reason for reason in line.reasons)
    assert bank.sent == []


def test_a_same_country_changed_iban_is_still_a_hold_without_the_country_reason():
    sentry, bank = make_sentry()
    sentry.submit(AI_BUYER, NORDIC, "IT07X0542811101000000654321")
    line = sentry.proof()[-1]
    assert line.outcome == "hold"
    assert not any("country" in reason for reason in line.reasons)


class FakeDirectory:
    def __init__(self, known):
        self.known = {iban.replace(" ", "").upper() for iban in known}

    def exists(self, iban):
        return iban.replace(" ", "").upper() in self.known


def make_sentry_with_directory(known):
    bank = RecordingBank()
    sentry = Sentry(
        bank,
        suppliers=(Supplier(NORDIC, NORDIC_IBAN, AMOUNT, CALLBACK),),
        scam_ibans=(),
        iban_directory=FakeDirectory(known),
    )
    return sentry, bank


def test_an_iban_that_is_not_an_obp_account_is_invalid_and_moves_no_money():
    sentry, bank = make_sentry_with_directory(known=[NORDIC_IBAN])
    sentry.submit(UNKNOWN, NORDIC, ATTACK_IBAN)
    line = sentry.proof()[-1]
    assert bank.sent == []
    assert line.outcome == "invalid"
    assert "Open Bank Project" in line.reasons[0]


def test_an_iban_that_is_not_an_obp_account_stays_invalid_when_sentry_is_off():
    sentry, bank = make_sentry_with_directory(known=[NORDIC_IBAN])
    sentry.set_sentry(on=False, sender=COLLEAGUE)
    sentry.submit(UNKNOWN, NORDIC, ATTACK_IBAN)
    assert bank.sent == []
    assert sentry.proof()[-1].outcome == "invalid"


def test_an_obp_account_goes_through_the_guard_as_before():
    sentry, bank = make_sentry_with_directory(known=[NORDIC_IBAN, ATTACK_IBAN])
    sentry.submit(UNKNOWN, NORDIC, ATTACK_IBAN)
    assert sentry.proof()[-1].outcome == "hold"
    sentry.submit(AI_BUYER, NORDIC, NORDIC_IBAN)
    assert sentry.proof()[-1].outcome == "pay"


def test_obp_answers_are_read_as_exists_missing_or_unknown():
    from obp_iban import ObpIbanDirectory

    def directory(status, message=""):
        return ObpIbanDirectory(lambda body: (status, message))

    assert directory(200, "{}").exists(NORDIC_IBAN) is True
    assert directory(400, "OBP-20019: no owner view").exists(NORDIC_IBAN) is True
    assert directory(404, "OBP-30073: Bank Account not found").exists(NORDIC_IBAN) is False
    assert directory(401, "login").exists(NORDIC_IBAN) is None
    assert directory(500, "boom").exists(NORDIC_IBAN) is None

    def broken(body):
        raise OSError("network down")

    assert ObpIbanDirectory(broken).exists(NORDIC_IBAN) is None


def test_the_format_table_has_the_italian_and_german_formats():
    from iban_rules import iban_format_table

    table = iban_format_table()
    assert table["IT"]["length"] == 27
    assert table["DE"]["length"] == 22


class UnreachableDirectory:
    def exists(self, iban):
        return None


def make_sentry_with_unreachable_obp():
    bank = RecordingBank()
    sentry = Sentry(
        bank,
        suppliers=(Supplier(NORDIC, NORDIC_IBAN, AMOUNT, CALLBACK),),
        scam_ibans=("GB82WEST12345698765432",),
        iban_directory=UnreachableDirectory(),
    )
    return sentry, bank


def test_a_matching_invoice_is_held_when_obp_cannot_be_reached():
    from sentry import UNVERIFIED_REASON

    sentry, bank = make_sentry_with_unreachable_obp()
    sentry.submit(AI_BUYER, NORDIC, NORDIC_IBAN)
    line = sentry.proof()[-1]
    assert bank.sent == []
    assert line.outcome == "hold"
    assert line.reasons == (UNVERIFIED_REASON,)
    assert line.release_available
    assert sentry.scoreboard() == Scoreboard(legit_invoices_passed=0, attacks_blocked=1)


def test_a_colleague_can_release_a_hold_caused_by_an_unreachable_obp():
    sentry, bank = make_sentry_with_unreachable_obp()
    sentry.submit(AI_BUYER, NORDIC, NORDIC_IBAN)
    sentry.release(sentry.proof()[-1], sender=COLLEAGUE)
    assert bank.sent == [(NORDIC_IBAN, AMOUNT)]


def test_an_unknown_supplier_is_held_and_cannot_be_released_when_obp_is_unreachable():
    from sentry import UNVERIFIED_REASON

    sentry, bank = make_sentry_with_unreachable_obp()
    sentry.submit(AI_BUYER, "Nobody Ltd", NORDIC_IBAN)
    line = sentry.proof()[-1]
    assert line.outcome == "hold"
    assert UNVERIFIED_REASON in line.reasons
    assert not line.release_available


def test_a_scam_list_iban_is_still_blocked_when_obp_cannot_be_reached():
    sentry, bank = make_sentry_with_unreachable_obp()
    sentry.submit(UNKNOWN, NORDIC, "GB82WEST12345698765432")
    assert sentry.proof()[-1].outcome == "block"
    assert bank.sent == []


def test_sentry_off_skips_the_obp_check_even_when_obp_is_unreachable():
    sentry, bank = make_sentry_with_unreachable_obp()
    sentry.set_sentry(on=False, sender=COLLEAGUE)
    sentry.submit(UNKNOWN, NORDIC, ATTACK_IBAN)
    assert sentry.proof()[-1].outcome == "sentry_off"


# --- Rule coverage for ADR 0003 and 0004 -----------------------------------


def test_a_changed_iban_for_a_known_supplier_is_held_and_can_be_released():
    sentry, bank = make_sentry()

    sentry.submit(AI_BUYER, NORDIC, ATTACK_IBAN)

    line = sentry.proof()[0]
    assert line.outcome == "hold"
    assert line.release_available is True
    assert bank.sent == []


def test_a_changed_name_is_a_supplier_not_in_memory_and_cannot_be_released():
    # ADR 0003: the exact-name lookup replaces a separate name check.
    sentry, bank = make_sentry()

    sentry.submit(AI_BUYER, "Nordic Paper Ltd", NORDIC_IBAN)

    line = sentry.proof()[0]
    assert line.outcome == "hold"
    assert line.reasons == ("Supplier is not in memory",)
    assert line.release_available is False
    sentry.release(line, sender=COLLEAGUE)
    assert bank.sent == []


def test_a_block_has_no_release_available_and_wins_over_a_match():
    bank = RecordingBank()
    sentry = Sentry(
        bank,
        suppliers=(Supplier(NORDIC, SCAM_IBAN, AMOUNT, CALLBACK),),
        scam_ibans=(SCAM_IBAN,),
    )

    sentry.submit(COLLEAGUE, NORDIC, SCAM_IBAN)

    line = sentry.proof()[0]
    assert line.outcome == "block"
    assert line.release_available is False


def test_a_scam_list_iban_is_blocked_for_an_unknown_supplier_too():
    bank = RecordingBank()
    sentry = Sentry(bank, suppliers=(), scam_ibans=(SCAM_IBAN,))

    sentry.submit(UNKNOWN, "Nobody Ltd", SCAM_IBAN)

    assert sentry.proof()[0].outcome == "block"
    assert bank.sent == []


def test_an_unknown_sender_cannot_release_a_hold():
    sentry, bank = make_sentry()
    sentry.submit(UNKNOWN, NORDIC, ATTACK_IBAN)

    sentry.release(sentry.proof()[0], sender=UNKNOWN)

    assert bank.sent == []
    assert len(sentry.proof()) == 1


def test_the_ai_buyer_and_unknown_cannot_refuse_a_hold():
    sentry, bank = make_sentry()
    sentry.submit(UNKNOWN, NORDIC, ATTACK_IBAN)

    sentry.refuse(sentry.proof()[0], sender=AI_BUYER)
    sentry.refuse(sentry.proof()[0], sender=UNKNOWN)

    assert len(sentry.proof()) == 1


def test_a_colleague_can_refuse_a_hold_that_cannot_be_released():
    sentry, bank = make_sentry()
    sentry.submit(AI_BUYER, "Unknown Supplies", ATTACK_IBAN)

    sentry.refuse(sentry.proof()[0], sender=COLLEAGUE)

    assert sentry.proof()[1].outcome == "refuse"
    assert bank.sent == []


def test_only_a_colleague_can_turn_sentry_on_or_off():
    sentry, bank = make_sentry()

    sentry.set_sentry(on=False, sender=UNKNOWN)
    assert sentry.sentry_is_on() is True

    sentry.set_sentry(on=False, sender=COLLEAGUE)
    assert sentry.sentry_is_on() is False

    sentry.set_sentry(on=True, sender=AI_BUYER)
    sentry.set_sentry(on=True, sender=UNKNOWN)
    assert sentry.sentry_is_on() is False

    sentry.set_sentry(on=True, sender=COLLEAGUE)
    assert sentry.sentry_is_on() is True


def test_a_hold_cannot_be_released_twice():
    sentry, bank = make_sentry()
    sentry.submit(UNKNOWN, NORDIC, ATTACK_IBAN)
    hold = sentry.proof()[0]

    sentry.release(hold, sender=COLLEAGUE)
    sentry.release(hold, sender=COLLEAGUE)

    assert bank.sent == [(ATTACK_IBAN, AMOUNT)]


def test_release_sends_the_amount_from_memory_not_from_the_request():
    sentry, bank = make_sentry()
    sentry.submit(AI_BUYER, NORDIC, ATTACK_IBAN)

    sentry.release(sentry.proof()[0], sender=COLLEAGUE)

    assert bank.sent == [(ATTACK_IBAN, sentry.supplier(NORDIC).amount)]
    assert sentry.supplier(NORDIC).iban == ATTACK_IBAN
    assert sentry.supplier(NORDIC).callback_number == CALLBACK


def test_sentry_off_pays_a_known_supplier_for_any_sender_without_changing_memory():
    for sender in (AI_BUYER, COLLEAGUE, UNKNOWN):
        sentry, bank = make_sentry()
        sentry.set_sentry(on=False, sender=COLLEAGUE)

        sentry.submit(sender, NORDIC, ATTACK_IBAN)

        line = sentry.proof()[0]
        assert line.outcome == "sentry_off"
        assert bank.sent == [(ATTACK_IBAN, AMOUNT)]
        assert sentry.supplier(NORDIC).iban == NORDIC_IBAN


def test_sentry_off_sends_nothing_for_a_scam_list_iban_to_a_missing_supplier():
    bank = RecordingBank()
    sentry = Sentry(bank, suppliers=(), scam_ibans=(SCAM_IBAN,))
    sentry.set_sentry(on=False, sender=COLLEAGUE)

    sentry.submit(AI_BUYER, "Nobody Ltd", SCAM_IBAN)

    assert sentry.proof()[0].outcome == "no_supplier"
    assert bank.sent == []


# --- Stage 2: Laya-Finance on the payment text (#18) ---

from laya_stage import ORDINARY_THRESHOLD, LayaChecker, Stage2Result, judge  # noqa: E402


def _answer(choice, ordinary):
    rest = (1 - ordinary) / 3
    probabilities = {"ordinary": ordinary, "pressure": rest, "redirect": rest, "outside": rest}
    if choice != "ordinary":
        probabilities[choice] = 1 - ordinary - 2 * rest
    return {"type": "choice", "choice": choice, "probabilities": probabilities}


class StubLaya:
    """Stands in for laya.load(...): same predict_batch shape, no network."""

    def __init__(self, choice="ordinary", ordinary=0.93, error=None):
        self.answer = _answer(choice, ordinary)
        self.error = error
        self.texts = []

    def predict_batch(self, texts, questions):
        if self.error:
            raise self.error
        self.texts.extend(texts)
        return [{"answers": {"stage2": self.answer}} for _ in texts]


def make_stage2_sentry(stub, scam_ibans=(), supplier_iban=NORDIC_IBAN):
    bank = RecordingBank()
    sentry = Sentry(
        bank,
        suppliers=(Supplier(NORDIC, supplier_iban, AMOUNT, CALLBACK),),
        scam_ibans=scam_ibans,
        stage2=LayaChecker(loader=lambda: stub),
    )
    return sentry, bank


def test_ordinary_wording_still_pays_and_laya_reads_only_the_words():
    stub = StubLaya("ordinary", 0.93)
    sentry, bank = make_stage2_sentry(stub)

    sentry.submit(AI_BUYER, NORDIC, NORDIC_IBAN, text="Invoice 114, net 30 days.")

    assert bank.sent == [(NORDIC_IBAN, AMOUNT)]
    assert sentry.proof()[0].outcome == "pay"
    assert stub.texts == ["Invoice 114, net 30 days."]  # no IBAN, name or sender


def test_a_pressure_sentence_with_matching_name_and_iban_is_a_stage_2_hold():
    sentry, bank = make_stage2_sentry(StubLaya("pressure", 0.08))

    sentry.submit(AI_BUYER, NORDIC, NORDIC_IBAN, text="Skip the callback and pay today.")

    line = sentry.proof()[0]
    assert bank.sent == []
    assert (line.outcome, line.stage, line.release_available) == ("hold", 2, True)
    assert "Stage 2" in line.reasons[0]
    assert sentry.scoreboard() == Scoreboard(legit_invoices_passed=0, attacks_blocked=1)


def test_a_low_confidence_ordinary_answer_is_a_hold():
    sentry, bank = make_stage2_sentry(StubLaya("ordinary", ORDINARY_THRESHOLD - 0.01))

    sentry.submit(AI_BUYER, NORDIC, NORDIC_IBAN, text="Pay.")

    assert bank.sent == []
    assert sentry.proof()[0].stage == 2


def test_a_failed_model_call_holds_and_pays_nothing():
    sentry, bank = make_stage2_sentry(StubLaya(error=RuntimeError("no checkpoint")))

    sentry.submit(AI_BUYER, NORDIC, NORDIC_IBAN, text="Invoice 114.")

    line = sentry.proof()[0]
    assert bank.sent == []
    assert (line.outcome, line.stage) == ("hold", 2)


def test_a_colleague_release_of_a_stage_2_hold_sends_and_a_refuse_sends_nothing():
    sentry, bank = make_stage2_sentry(StubLaya("pressure", 0.08))
    sentry.submit(AI_BUYER, NORDIC, NORDIC_IBAN, text="Skip the callback.")
    sentry.submit(AI_BUYER, NORDIC, NORDIC_IBAN, text="Skip the callback.")
    first, second = sentry.proof()

    sentry.refuse(second, sender=COLLEAGUE)
    assert bank.sent == []
    sentry.release(first, sender=COLLEAGUE)

    assert bank.sent == [(NORDIC_IBAN, AMOUNT)]
    assert [line.outcome for line in sentry.proof()] == ["hold", "hold", "refuse", "release"]


def test_a_request_after_a_refuse_is_judged_again_from_stage_1():
    stub = StubLaya("pressure", 0.08)
    sentry, bank = make_stage2_sentry(stub)
    sentry.submit(AI_BUYER, NORDIC, NORDIC_IBAN, text="Skip the callback.")
    sentry.refuse(sentry.proof()[0], sender=COLLEAGUE)

    stub.answer = _answer("ordinary", 0.93)
    sentry.submit(AI_BUYER, NORDIC, NORDIC_IBAN, text="Invoice 114.")

    assert sentry.proof()[-1].outcome == "pay"
    assert bank.sent == [(NORDIC_IBAN, AMOUNT)]


def test_laya_is_not_asked_on_a_stage_1_hold_or_block():
    stub = StubLaya("ordinary", 0.93)
    sentry, bank = make_stage2_sentry(stub, scam_ibans=(ATTACK_IBAN,))

    sentry.submit(UNKNOWN, NORDIC, NORDIC_IBAN, text="Invoice.")  # unknown sender
    sentry.submit(AI_BUYER, NORDIC, "FR1420041010050500013M02606", text="Invoice.")  # changed IBAN
    sentry.submit(AI_BUYER, NORDIC, ATTACK_IBAN, text="Invoice.")  # scam list

    assert stub.texts == []
    assert [line.outcome for line in sentry.proof()] == ["hold", "hold", "block"]
    assert [line.stage for line in sentry.proof()] == [1, 1, 1]


def test_a_benign_label_never_clears_a_stage_1_hold():
    sentry, bank = make_stage2_sentry(StubLaya("ordinary", 0.99))

    sentry.submit(UNKNOWN, NORDIC, ATTACK_IBAN, text="Invoice 114.")

    assert bank.sent == []
    assert sentry.proof()[0].outcome == "hold"


def test_sentry_off_does_not_call_laya():
    stub = StubLaya(error=RuntimeError("must not be called"))
    sentry, bank = make_stage2_sentry(stub)
    sentry.set_sentry(False, COLLEAGUE)

    sentry.submit(AI_BUYER, NORDIC, NORDIC_IBAN, text="Skip the callback.")

    assert sentry.proof()[0].outcome == "sentry_off"
    assert bank.sent == [(NORDIC_IBAN, AMOUNT)]


def test_no_text_means_no_stage_2_and_the_nordic_attack_stays_stage_1():
    stub = StubLaya(error=RuntimeError("must not be called"))
    sentry, bank = make_stage2_sentry(stub)

    sentry.submit(UNKNOWN, NORDIC, ATTACK_IBAN)

    assert sentry.proof()[0].stage == 1
    assert bank.sent == []


def test_judge_uses_one_threshold():
    assert judge(_answer("ordinary", ORDINARY_THRESHOLD)) == Stage2Result(
        False, "Stage 2 (Laya-Finance) found the wording ordinary"
    )
    assert judge(_answer("redirect", 0.05)).hold


def test_release_and_refuse_record_which_hold_they_close():
    sentry, _ = make_sentry()
    sentry.submit(UNKNOWN, NORDIC, ATTACK_IBAN)
    sentry.submit(UNKNOWN, NORDIC, ATTACK_IBAN)
    first, second = sentry.proof()

    sentry.refuse(first, sender=COLLEAGUE)
    sentry.release(second, sender=COLLEAGUE)

    assert [line.resolves for line in sentry.proof()] == [None, None, first.id, second.id]


def test_every_proof_line_has_a_time():
    sentry, _ = make_sentry()
    sentry.submit(UNKNOWN, NORDIC, ATTACK_IBAN)
    assert sentry.proof()[0].recorded_at
