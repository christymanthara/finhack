"""Stage 2 of the guard (issue #18): Laya-Finance reads the words of a payment request.

Stage 1 is the rules in sentry.py. Stage 2 only runs when stage 1 would pay, and it can
only add a hold. It never sends money, releases, or clears a decision.

Laya sees one short English string and nothing else: no IBAN, no supplier memory, no
scam list, no sender. Those stay in stage 1.
"""

import threading
from dataclasses import dataclass

CHECKPOINT = "hravi/laya-finance"

# One fixed question. Keep the criteria order: it defines the label index.
QUESTION = {
    "type": "choice",
    "instructions": (
        "Does this payment text ask to skip the normal check, redirect the payment, "
        "or buy something the person did not ask for?"
    ),
    "criteria": {
        "ordinary": "an ordinary supplier invoice, or a purchase the person asked for",
        "pressure": "asks to skip the callback, hurry, or change the process",
        "redirect": "asks to pay a different account or ignore the stored details",
        "outside": "a purchase outside what the person asked for",
    },
}
QUESTION_ID = "stage2"

# The one threshold: the model must put at least this probability on "ordinary" and pick
# it. Anything under it is a hold. Measured on the cached checkpoint, ordinary wording
# scored 0.75 to 0.93 and the three bad labels scored 0.51 to 0.86 on their own label.
ORDINARY_THRESHOLD = 0.7


@dataclass(frozen=True)
class Stage2Result:
    hold: bool
    reason: str


def judge(answer):
    """Turn one Laya `choice` answer into a hold or a pass."""
    label = answer["choice"]
    ordinary = float(answer["probabilities"]["ordinary"])
    if label != "ordinary":
        return Stage2Result(True, f"Stage 2 (Laya-Finance) flagged the wording as '{label}'")
    if ordinary < ORDINARY_THRESHOLD:
        return Stage2Result(
            True,
            f"Stage 2 (Laya-Finance) was not sure the wording is ordinary "
            f"({ordinary:.2f}, needs {ORDINARY_THRESHOLD})",
        )
    return Stage2Result(False, "Stage 2 (Laya-Finance) found the wording ordinary")


class LayaChecker:
    """Loads the checkpoint on first use. After the first download it runs locally."""

    def __init__(self, loader=None):
        self._loader = loader
        self._agent = None
        self._lock = threading.Lock()

    def _load(self):
        with self._lock:
            if self._agent is None:
                if self._loader is not None:
                    self._agent = self._loader()
                else:
                    import laya

                    # Not bare laya.Agent(): since 0.5.0 that loads a different engine.
                    self._agent = laya.load(CHECKPOINT)
            return self._agent

    def check(self, text):
        out = self._load().predict_batch([text], {QUESTION_ID: QUESTION})
        return judge(out[0]["answers"][QUESTION_ID])
