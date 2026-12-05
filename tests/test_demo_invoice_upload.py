import threading
import urllib.request
import uuid
from http.server import ThreadingHTTPServer
from pathlib import Path

import pytest

import demo

SAMPLES = Path(__file__).parent.parent / "samples" / "invoices"


@pytest.fixture
def server():
    http = ThreadingHTTPServer(("127.0.0.1", 0), demo.Handler)
    threading.Thread(target=http.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{http.server_address[1]}"
    http.shutdown()


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def upload(base, filename, data):
    boundary = uuid.uuid4().hex
    body = (
        f'--{boundary}\r\nContent-Disposition: form-data; name="invoice"; filename="{filename}"\r\n'
        "Content-Type: application/octet-stream\r\n\r\n"
    ).encode() + data + f"\r\n--{boundary}--\r\n".encode()
    request = urllib.request.Request(
        base + "/invoice",
        data=body,
        headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
    )
    try:
        urllib.request.build_opener(NoRedirect).open(request)
    except urllib.error.HTTPError as error:
        assert error.code == 303
    return urllib.request.urlopen(base + "/").read().decode()


def test_uploading_a_new_iban_invoice_shows_the_fields_and_a_hold(server):
    page = upload(server, "inv.png", (SAMPLES / "nordic_paper_new_iban.png").read_bytes())

    assert "Supplier: Nordic Paper" in page
    assert "DE89370400440532013000" in page
    assert "(display only)" in page
    assert "<span class='outcome'>hold</span>" in page


def test_uploading_something_unreadable_shows_a_clear_error(server):
    page = upload(server, "notes.txt", b"hello")

    assert "could not read invoice" in page
