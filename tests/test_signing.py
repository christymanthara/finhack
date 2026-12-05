from dataclasses import replace

from ai_buyer import AiBuyer
from sentry import AI_BUYER, UNKNOWN, Sentry, Supplier
from signing import AgentSigner, ConsentRegistry, SignatureVerifier
from pathlib import Path

NORDIC = "Nordic Paper"
NORDIC_IBAN = "IT60X0542811101000000123456"
ATTACK_IBAN = "DE89370400440532013000"
SAMPLES = Path(__file__).parent.parent / "samples" / "invoices"


class RecordingBank:
    def __init__(self):
        self.sent = []

    def send(self, iban, amount):
        self.sent.append((iban, amount))


class Clock:
    def __init__(self):
        self.now = 1000.0

    def __call__(self):
        return self.now


def make():
    clock = Clock()
    signer = AgentSigner(clock=clock)
    verifier = SignatureVerifier(signer.public_key, max_age=60, clock=clock)
    bank = RecordingBank()
    sentry = Sentry(
        bank,
        suppliers=(Supplier(NORDIC, NORDIC_IBAN, 1000, "+39 02 1234567"),),
        scam_ibans=(),
        verifier=verifier,
    )
    return sentry, bank, signer, clock


def assert_unknown_hold(sentry, bank):
    line = sentry.proof()[-1]
    assert (line.sender, line.outcome) == (UNKNOWN, "hold")
    assert "Sender is unknown" in line.reasons
    assert bank.sent == []


def test_a_signed_request_from_the_ai_buyer_is_paid():
    sentry, bank, signer, _ = make()
    signed = signer.sign(NORDIC, NORDIC_IBAN, 1000)

    sentry.submit(AI_BUYER, NORDIC, NORDIC_IBAN, signed=signed)

    assert (sentry.proof()[-1].sender, sentry.proof()[-1].outcome) == (AI_BUYER, "pay")
    assert bank.sent == [(NORDIC_IBAN, 1000)]


def test_a_missing_signature_is_unknown_and_held():
    sentry, bank, _, _ = make()

    sentry.submit(AI_BUYER, NORDIC, NORDIC_IBAN)

    assert_unknown_hold(sentry, bank)


def test_an_iban_changed_after_signing_is_unknown_and_held():
    sentry, bank, signer, _ = make()
    signed = signer.sign(NORDIC, NORDIC_IBAN, 1000)

    sentry.submit(AI_BUYER, NORDIC, ATTACK_IBAN, signed=signed)

    assert_unknown_hold(sentry, bank)


def test_a_signed_payload_edited_to_a_new_iban_is_unknown_and_held():
    sentry, bank, signer, _ = make()
    signed = replace(signer.sign(NORDIC, NORDIC_IBAN, 1000), iban=ATTACK_IBAN)

    sentry.submit(AI_BUYER, NORDIC, ATTACK_IBAN, signed=signed)

    assert_unknown_hold(sentry, bank)


def test_a_replayed_request_is_unknown_and_held():
    sentry, bank, signer, _ = make()
    signed = signer.sign(NORDIC, NORDIC_IBAN, 1000)

    sentry.submit(AI_BUYER, NORDIC, NORDIC_IBAN, signed=signed)
    sentry.submit(AI_BUYER, NORDIC, NORDIC_IBAN, signed=signed)

    assert bank.sent == [(NORDIC_IBAN, 1000)]
    assert (sentry.proof()[-1].sender, sentry.proof()[-1].outcome) == (UNKNOWN, "hold")


def test_a_stale_request_is_unknown_and_held():
    sentry, bank, signer, clock = make()
    signed = signer.sign(NORDIC, NORDIC_IBAN, 1000)
    clock.now += 61

    sentry.submit(AI_BUYER, NORDIC, NORDIC_IBAN, signed=signed)

    assert_unknown_hold(sentry, bank)


def test_a_signature_from_another_key_is_unknown_and_held():
    sentry, bank, _, clock = make()
    stranger = AgentSigner(clock=clock)

    sentry.submit(
        AI_BUYER, NORDIC, NORDIC_IBAN, signed=stranger.sign(NORDIC, NORDIC_IBAN, 1000)
    )

    assert_unknown_hold(sentry, bank)


def test_the_hold_tells_the_colleague_the_signature_failed():
    sentry, _, _, _ = make()

    sentry.submit(AI_BUYER, NORDIC, NORDIC_IBAN)

    assert any("signature" in reason for reason in sentry.proof()[-1].reasons)


def test_a_failed_signature_cannot_pay_a_scam_list_iban_past_a_block():
    sentry, bank, _, _ = make()
    sentry._scam_ibans.add(ATTACK_IBAN)

    sentry.submit(AI_BUYER, NORDIC, ATTACK_IBAN)

    assert sentry.proof()[-1].outcome == "block"
    assert bank.sent == []


def test_the_ai_buyer_signs_an_invoice_it_submits():
    sentry, bank, signer, _ = make()
    buyer = AiBuyer(sentry.submit, signer=signer)

    buyer.pay_invoice(SAMPLES / "nordic_paper_normal.pdf")

    assert sentry.proof()[-1].sender == AI_BUYER
    assert bank.sent == [(NORDIC_IBAN, 1000)]


def test_without_a_verifier_the_door_still_sets_the_sender():
    bank = RecordingBank()
    sentry = Sentry(
        bank, suppliers=(Supplier(NORDIC, NORDIC_IBAN, 1000, "x"),), scam_ibans=()
    )

    sentry.submit(AI_BUYER, NORDIC, NORDIC_IBAN)

    assert sentry.proof()[-1].outcome == "pay"


def make_with_consents():
    clock = Clock()
    consents = ConsentRegistry()
    sentry = Sentry(
        RecordingBank(),
        suppliers=(Supplier(NORDIC, NORDIC_IBAN, 1000, "x"),),
        scam_ibans=(),
        verifier=SignatureVerifier(consents, clock=clock),
    )
    return sentry, consents, clock


def test_a_valid_signature_from_an_agent_with_no_consent_is_unknown_and_held():
    sentry, _, clock = make_with_consents()
    agent = AgentSigner(clock=clock)

    sentry.submit(AI_BUYER, NORDIC, NORDIC_IBAN, signed=agent.sign(NORDIC, NORDIC_IBAN))

    assert (sentry.proof()[-1].sender, sentry.proof()[-1].outcome) == (UNKNOWN, "hold")


def test_the_agent_with_a_consent_reaches_stage_one_and_is_paid():
    sentry, consents, clock = make_with_consents()
    agent = AgentSigner(clock=clock)
    consents.grant(agent.public_key)

    sentry.submit(AI_BUYER, NORDIC, NORDIC_IBAN, signed=agent.sign(NORDIC, NORDIC_IBAN))

    assert (sentry.proof()[-1].sender, sentry.proof()[-1].outcome) == (AI_BUYER, "pay")


def test_a_revoked_consent_makes_the_agent_unknown():
    sentry, consents, clock = make_with_consents()
    agent = AgentSigner(clock=clock)
    consents.grant(agent.public_key)
    consents.revoke(agent.public_key)

    sentry.submit(AI_BUYER, NORDIC, NORDIC_IBAN, signed=agent.sign(NORDIC, NORDIC_IBAN))

    assert sentry.proof()[-1].sender == UNKNOWN


def test_swapping_in_a_consented_key_without_its_signature_is_unknown():
    sentry, consents, clock = make_with_consents()
    agent, stranger = AgentSigner(clock=clock), AgentSigner(clock=clock)
    consents.grant(agent.public_key)
    forged = replace(
        stranger.sign(NORDIC, NORDIC_IBAN), agent_key=agent.sign(NORDIC, NORDIC_IBAN).agent_key
    )

    sentry.submit(AI_BUYER, NORDIC, NORDIC_IBAN, signed=forged)

    assert sentry.proof()[-1].sender == UNKNOWN
