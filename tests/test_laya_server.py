import json

from laya_server import answer
from laya_stage import Stage2Result


class Checker:
    def __init__(self, result=None, error=None):
        self.result, self.error = result, error

    def check(self, text):
        if self.error:
            raise self.error
        return self.result


def body(text):
    return json.dumps({"text": text}).encode()


def test_a_hold_answer_carries_the_stage_2_reason():
    status, out = answer(Checker(Stage2Result(True, "Stage 2: pressure")), body("skip the callback"))
    assert (status, out) == (200, {"hold": True, "reason": "Stage 2: pressure"})


def test_a_pass_answer():
    status, out = answer(Checker(Stage2Result(False, "ok")), body("Invoice 114"))
    assert (status, out["hold"]) == (200, False)


def test_a_model_error_is_a_500_so_the_web_guard_holds():
    status, _ = answer(Checker(error=RuntimeError("no checkpoint")), body("Invoice 114"))
    assert status == 500


def test_bad_bodies_are_400_and_never_reach_the_model():
    checker = Checker(error=AssertionError("must not be called"))
    for raw in (b"nope", b"{}", body(""), body("x" * 5000), json.dumps({"text": 5}).encode()):
        assert answer(checker, raw)[0] == 400
