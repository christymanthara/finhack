"""Load supplier memory and the scam list from a JSON seed file (issue #7).

Memory changes only through a release (ADR 0004), never by editing this file
while the demo runs: it is read once at start.
"""

import json
from dataclasses import dataclass
from pathlib import Path

from sentry import Supplier

DEFAULT_SEED = Path(__file__).parent / "seed.json"


@dataclass(frozen=True)
class Seed:
    suppliers: tuple[Supplier, ...]
    scam_ibans: tuple[str, ...]
    attacker_iban: str | None


def load_seed(path=DEFAULT_SEED):
    data = json.loads(Path(path).read_text())
    suppliers = tuple(
        Supplier(
            name=item["name"],
            iban=item["iban"],
            amount=item["amount"],
            callback_number=item["callback_number"],
        )
        for item in data["suppliers"]
    )
    names = [supplier.name for supplier in suppliers]
    if len(set(names)) != len(names):
        raise ValueError("seed file has two suppliers with the same name")
    scam_ibans = tuple(data.get("scam_ibans", ()))
    attacker = data.get("attacker_iban")
    compact = lambda iban: "".join(iban.split()).upper()
    if attacker and compact(attacker) in {compact(iban) for iban in scam_ibans}:
        raise ValueError("attacker_iban must not be on the scam list (it demos a hold)")
    return Seed(suppliers=suppliers, scam_ibans=scam_ibans, attacker_iban=attacker)
