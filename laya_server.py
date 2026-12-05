"""Local Laya process for the Next.js app (issue #18).

The TypeScript guard cannot import the model, so web/src/lib/laya-client.ts calls this.
POST /check with {"text": "..."} answers {"hold": bool, "reason": str}. Any failure is an
HTTP 500, which the web guard treats as a hold. It listens on 127.0.0.1 only and never
sees an IBAN, a supplier or a sender: just the words.

    .venv/bin/python laya_server.py        (LAYA_PORT, default 8766)
"""

import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from laya_stage import LayaChecker

CHECKER = LayaChecker()
MAX_TEXT = 4000  # "a few hundred words at most"


def answer(checker, raw_body):
    """(status, body) for one request body. Pure, so the tests need no socket."""
    try:
        text = json.loads(raw_body)["text"]
        if not isinstance(text, str) or not text.strip() or len(text) > MAX_TEXT:
            return 400, {"error": "text must be a short non-empty string"}
    except (ValueError, KeyError, TypeError):
        return 400, {"error": "send JSON like {\"text\": \"...\"}"}
    try:
        result = checker.check(text)
    except Exception as error:  # model missing, download failed, inference error
        return 500, {"error": f"{type(error).__name__}: {error}"}
    return 200, {"hold": result.hold, "reason": result.reason}


class Handler(BaseHTTPRequestHandler):
    def do_POST(self):
        if self.path != "/check":
            self.send_error(404)
            return
        length = int(self.headers.get("Content-Length", "0"))
        status, body = answer(CHECKER, self.rfile.read(length))
        data = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, fmt, *args):
        return


def main():
    port = int(os.environ.get("LAYA_PORT", "8766"))
    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    print(f"Laya stage 2 at http://127.0.0.1:{port}/check")
    server.serve_forever()


if __name__ == "__main__":
    main()
