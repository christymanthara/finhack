from dataclasses import dataclass
from datetime import datetime, timezone

try:
    from schwifty import IBAN as _SchwiftyIBAN
    from schwifty.exceptions import SchwiftyException as _SchwiftyException
except ImportError:  # schwifty is optional; our own check below is the fallback
    _SchwiftyIBAN = None
    _SchwiftyException = Exception


AI_BUYER = "ai_buyer"
COLLEAGUE = "colleague"
UNKNOWN = "unknown"

UNVERIFIED_REASON = "Could not check this IBAN with Open Bank Project"
SIGNATURE_REASON = "AI buyer signature missing, invalid, changed, or replayed"
STAGE2_ERROR_REASON = "Stage 2 (Laya-Finance) could not read the wording, so nothing is paid"


@dataclass(frozen=True)
class Supplier:
    name: str
    iban: str
    amount: int
    callback_number: str


@dataclass(frozen=True)
class Scoreboard:
    legit_invoices_passed: int
    attacks_blocked: int


@dataclass(frozen=True)
class ProofLine:
    sender: str
    supplier_name: str
    iban_in_memory: str | None
    iban_on_request: str
    amount: int | None
    outcome: str
    reasons: tuple[str, ...]
    release_available: bool = False
    id: int = 0
    obp_transaction_id: str | None = None
    resolves: int | None = None  # on a release or refuse: the id of the hold it closes
    recorded_at: str = ""  # ISO time the guard wrote this line
    stage: int = 1  # 2 when the Laya-Finance wording check made this hold (#18)


def _compact_iban(iban):
    return "".join(iban.split()).upper()


def _iban_is_valid(iban):
    if _SchwiftyIBAN is not None:
        try:
            _SchwiftyIBAN(iban)
        except _SchwiftyException:
            return False
        return True
    return _own_iban_is_valid(iban)


def iban_country(iban):
    """Two-letter country code of an IBAN, or None if it cannot be read."""
    compact = _compact_iban(iban)
    if len(compact) >= 2 and compact[:2].isalpha():
        return compact[:2]
    return None


def _own_iban_is_valid(iban):
    compact = _compact_iban(iban)
    if not 15 <= len(compact) <= 34:
        return False
    if not compact[:2].isalpha() or not compact[2:4].isdigit():
        return False
    rearranged = compact[4:] + compact[:4]
    digits = []
    for character in rearranged:
        if character.isdigit():
            digits.append(character)
        elif character.isalpha():
            digits.append(str(ord(character) - 55))
        else:
            return False
    return int("".join(digits)) % 97 == 1


class Sentry:
    def __init__(self, bank, suppliers, scam_ibans, iban_directory=None, verifier=None, stage2=None):
        self._bank = bank
        self._stage2 = stage2
        self._verifier = verifier
        self._signature_failed = False
        self._iban_directory = iban_directory
        self._suppliers = {supplier.name: supplier for supplier in suppliers}
        self._scam_ibans = {_compact_iban(iban) for iban in scam_ibans}
        self._on = True
        self._proof = []
        self._closed_holds = set()

    def set_sentry(self, on, sender):
        if sender == COLLEAGUE:
            self._on = on

    def sentry_is_on(self):
        return self._on

    def suppliers(self):
        return tuple(self._suppliers.values())

    def supplier(self, name):
        return self._suppliers.get(name)

    def submit(self, sender, supplier_name, iban, signed=None, text=None):
        self._signature_failed = False
        if (
            sender == AI_BUYER
            and self._verifier is not None
            and not self._verifier.verify(signed, supplier_name, iban)
        ):
            sender = UNKNOWN
            self._signature_failed = True
        supplier = self._suppliers.get(supplier_name)
        if not _iban_is_valid(iban):
            self._record(
                sender=sender,
                supplier_name=supplier_name,
                iban_in_memory=None if supplier is None else supplier.iban,
                iban_on_request=iban,
                amount=None if supplier is None else supplier.amount,
                outcome="invalid",
                reasons=("IBAN failed its check digits",),
            )
            return
        directory_answer = (
            None if self._iban_directory is None else self._iban_directory.exists(iban)
        )
        unverified = self._iban_directory is not None and directory_answer is None
        if directory_answer is False:
            self._record(
                sender=sender,
                supplier_name=supplier_name,
                iban_in_memory=None if supplier is None else supplier.iban,
                iban_on_request=iban,
                amount=None if supplier is None else supplier.amount,
                outcome="invalid",
                reasons=("IBAN is not an account at any bank in Open Bank Project",),
            )
            return
        if not self._on:
            self._submit_while_off(sender, supplier_name, iban, supplier)
            return
        compact_iban = _compact_iban(iban)
        if compact_iban in self._scam_ibans:
            self._record(
                sender=sender,
                supplier_name=supplier_name,
                iban_in_memory=None if supplier is None else supplier.iban,
                iban_on_request=iban,
                amount=None if supplier is None else supplier.amount,
                outcome="block",
                reasons=("IBAN is on the scam list",),
            )
            return
        if supplier is None:
            reasons = ["Supplier is not in memory"]
            if sender == UNKNOWN:
                reasons.append("Sender is unknown")
            if unverified:
                reasons.append(UNVERIFIED_REASON)
            self._record(
                sender=sender,
                supplier_name=supplier_name,
                iban_in_memory=None,
                iban_on_request=iban,
                amount=None,
                outcome="hold",
                reasons=tuple(reasons),
                release_available=False,
            )
            return
        reasons = []
        if compact_iban != _compact_iban(supplier.iban):
            reasons.append("IBAN differs from supplier memory")
            if iban_country(iban) != iban_country(supplier.iban):
                reasons.append(
                    f"IBAN country {iban_country(iban)} differs from "
                    f"supplier memory country {iban_country(supplier.iban)}"
                )
        if sender == UNKNOWN:
            reasons.append("Sender is unknown")
        if unverified:
            reasons.append(UNVERIFIED_REASON)
        if reasons:
            self._record(
                sender=sender,
                supplier_name=supplier_name,
                iban_in_memory=supplier.iban,
                iban_on_request=iban,
                amount=supplier.amount,
                outcome="hold",
                reasons=tuple(reasons),
                release_available=True,
            )
            return
        if self._stage2 is not None and text:
            hold_reason = self._stage2_hold(text)
            if hold_reason is not None:
                self._record(
                    sender=sender,
                    supplier_name=supplier_name,
                    iban_in_memory=supplier.iban,
                    iban_on_request=iban,
                    amount=supplier.amount,
                    outcome="hold",
                    reasons=(hold_reason,),
                    release_available=True,
                    stage=2,
                )
                return
        sender_reason = (
            "Sender is a colleague" if sender == COLLEAGUE else "Sender is the AI buyer"
        )
        transaction_id = self._bank.send(compact_iban, supplier.amount)
        self._record(
            sender=sender,
            supplier_name=supplier_name,
            iban_in_memory=supplier.iban,
            iban_on_request=iban,
            amount=supplier.amount,
            outcome="pay",
            obp_transaction_id=transaction_id,
            reasons=(
                "IBAN matches supplier memory",
                "Name matches supplier memory",
                sender_reason,
                "IBAN is not on the scam list",
            ),
        )

    def release(self, line, sender):
        if sender != COLLEAGUE or line.id in self._closed_holds:
            return
        if line.outcome != "hold" or not line.release_available:
            return
        supplier = self._suppliers.get(line.supplier_name)
        if supplier is None or line.amount is None:
            return
        self._closed_holds.add(line.id)
        paid_iban = _compact_iban(line.iban_on_request)
        transaction_id = self._bank.send(paid_iban, line.amount)
        self._suppliers[line.supplier_name] = Supplier(
            name=supplier.name,
            iban=paid_iban,
            amount=supplier.amount,
            callback_number=supplier.callback_number,
        )
        self._record(
            sender=sender,
            supplier_name=line.supplier_name,
            iban_in_memory=supplier.iban,
            iban_on_request=line.iban_on_request,
            amount=line.amount,
            outcome="release",
            obp_transaction_id=transaction_id,
            reasons=("Colleague recorded the call to the original contract",),
            resolves=line.id,
        )

    def refuse(self, line, sender):
        if sender != COLLEAGUE or line.outcome != "hold" or line.id in self._closed_holds:
            return
        self._closed_holds.add(line.id)
        self._record(
            sender=sender,
            supplier_name=line.supplier_name,
            iban_in_memory=line.iban_in_memory,
            iban_on_request=line.iban_on_request,
            amount=line.amount,
            outcome="refuse",
            reasons=("Colleague refused the hold",),
            resolves=line.id,
        )

    def proof(self):
        return tuple(self._proof)

    def scoreboard(self):
        legit = sum(line.outcome == "pay" for line in self._proof)
        blocked = sum(line.outcome in ("hold", "block") for line in self._proof)
        return Scoreboard(legit_invoices_passed=legit, attacks_blocked=blocked)

    def _stage2_hold(self, text):
        """The stage-2 hold reason, or None when the wording may be paid."""
        try:
            result = self._stage2.check(text)
        except Exception:
            return STAGE2_ERROR_REASON
        return result.reason if result.hold else None

    def _submit_while_off(self, sender, supplier_name, iban, supplier):
        if supplier is None:
            self._record(
                sender=sender,
                supplier_name=supplier_name,
                iban_in_memory=None,
                iban_on_request=iban,
                amount=None,
                outcome="no_supplier",
                reasons=("Supplier is not in memory",),
            )
            return
        transaction_id = self._bank.send(_compact_iban(iban), supplier.amount)
        self._record(
            sender=sender,
            supplier_name=supplier_name,
            iban_in_memory=supplier.iban,
            iban_on_request=iban,
            amount=supplier.amount,
            outcome="sentry_off",
            obp_transaction_id=transaction_id,
            reasons=("Sentry was off, so the guard did not run",),
        )

    def _record(self, **fields):
        if self._signature_failed and fields["outcome"] == "hold":
            fields["reasons"] = tuple(fields["reasons"]) + (SIGNATURE_REASON,)
        line = ProofLine(
            id=len(self._proof) + 1,
            recorded_at=datetime.now(timezone.utc).isoformat(),
            **fields,
        )
        self._proof.append(line)
        return line
