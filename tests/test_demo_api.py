import json
import threading
import urllib.request
from http.server import ThreadingHTTPServer

import demo


def start_server():
    server = ThreadingHTTPServer(("127.0.0.1", 0), demo.Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server, f"http://127.0.0.1:{server.server_address[1]}"


def call(base, path, body=None):
    data = None if body is None else json.dumps(body).encode()
    request = urllib.request.Request(
        base + path,
        data=data,
        method="GET" if body is None else "POST",
        headers={"Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(request) as response:
            return response.status, json.loads(response.read())
    except urllib.error.HTTPError as error:
        return error.code, json.loads(error.read())


def test_the_api_walks_through_pay_attack_off_and_refuse():
    server, base = start_server()
    try:
        before = len(demo.BANK.sent)
        status, state = call(base, "/api/pay", {})
        assert status == 200
        assert state["scoreboard"]["legitInvoicesPassed"] >= 1
        assert len(state["moneySent"]) == before + 1

        status, state = call(base, "/api/attack", {"supplier_name": demo.NORDIC, "iban": demo.ATTACK_HINT})
        assert status == 200 and state["holds"]
        hold = state["holds"][-1]
        assert hold["callbackNumber"] == demo.CALLBACK
        assert any("country DE differs" in reason for reason in hold["reasons"])
        sent_after_hold = len(state["moneySent"])

        status, state = call(base, "/api/refuse", {"id": hold["id"]})
        assert status == 200
        assert all(h["id"] != hold["id"] for h in state["holds"])
        assert len(state["moneySent"]) == sent_after_hold

        status, state = call(base, "/api/sentry", {"on": False})
        assert state["sentryOn"] is False
        status, state = call(base, "/api/attack", {"supplier_name": demo.NORDIC, "iban": demo.ATTACK_HINT})
        assert state["moneySent"][-1]["iban"] == demo.ATTACK_HINT
        assert state["proof"][-1]["outcome"] == "sentry_off"
        call(base, "/api/sentry", {"on": True})
    finally:
        server.shutdown()


def test_the_api_rejects_bad_input_without_crashing():
    server, base = start_server()
    try:
        request = urllib.request.Request(base + "/api/attack", data=b"not json", method="POST")
        try:
            urllib.request.urlopen(request)
            assert False, "expected an error"
        except urllib.error.HTTPError as error:
            assert error.code == 400
        assert call(base, "/api/nothing", {})[0] == 404
        status, state = call(base, "/api/attack", {"supplier_name": "", "iban": ""})
        assert status == 200
        status, state = call(base, "/api/release", {"id": "abc"})
        assert status == 200
    finally:
        server.shutdown()
