"""Read the three Sentry test-account balances from the OBP sandbox."""

import json
import re
import sys
import warnings
from dataclasses import dataclass, field
from decimal import Decimal, InvalidOperation
from getpass import GetPassWarning, getpass
from pathlib import Path
from threading import Lock
from time import monotonic
from urllib.error import HTTPError, URLError
from urllib.request import HTTPRedirectHandler, Request, build_opener


SANDBOX_URL = "https://apisandbox.openbankproject.com"
BASE_URL = SANDBOX_URL
BANK_ID = "sentry-hackathon"
VIEW_ID = "owner"
BUYER_ACCOUNT_ID = "sentry-buyer"
SEPA_REQUEST_PATH = (
    f"/obp/v5.1.0/banks/{BANK_ID}/accounts/{BUYER_ACCOUNT_ID}/{VIEW_ID}"
    "/transaction-request-types/SEPA/transaction-requests"
)
NORDIC_PAPER_IBAN = "DE79000000000000000002"
ATTACKER_IBAN = "DE52000000000000000003"
ACCOUNTS = (
    ("Company", BUYER_ACCOUNT_ID),
    ("Nordic Paper", "sentry-supplier"),
    ("Attacker", "sentry-simulated-recipient"),
)
ENV_FILE = Path(__file__).with_name(".env")
DEFAULT_CHALLENGE_TTL = 600
OBP_REQUEST_TIMEOUT = 15
NEXT_CHALLENGE_PENDING = "OBP-40019"
# The sandbox's DUMMY SCA method expects this fixed OTP. It is not a real one-time password.
SANDBOX_CHALLENGE_ANSWER = "123"
TRANSACTION_REQUEST_CHALLENGE = "OBP_TRANSACTION_REQUEST_CHALLENGE"
CREATE_REQUEST_ACTIONS = frozenset({
    "can_add_transaction_request_to_any_account",
    "can_add_transaction_request_to_beneficiary",
})
SELF_APPROVAL_ACTIONS = frozenset({
    "can_answer_transaction_request_challenge",
    "can_bypass_maker_checker_separation",
})


class ObpError(Exception):
    pass


class ObpHttpError(ObpError):
    def __init__(self, operation, status, body):
        super().__init__(f"{operation} failed (HTTP {status}).")
        self.status = status
        self.body = body
        try:
            data = json.loads(body)
            message = data.get("message", "") if isinstance(data, dict) else ""
        except ValueError:
            message = ""
        code = re.search(r"\bOBP-\d+\b", message) if isinstance(message, str) else None
        self.code = code.group() if code else None


@dataclass(frozen=True)
class ObpChecker:
    user_id: str
    view_id: str
    authorization: str = field(repr=False)


class NoRedirects(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def read_consumer_key(path):
    try:
        lines = path.read_text(encoding="utf-8").splitlines()
    except (OSError, UnicodeError):
        raise ObpError("Could not read the local .env file. See .env.example.") from None

    consumer_key = ""
    for line in lines:
        name, separator, value = line.partition("=")
        if separator and name.strip() == "OBP_CONSUMER_KEY":
            consumer_key = value.strip()
    if (
        len(consumer_key) >= 2
        and consumer_key[0] in "\"'"
        and consumer_key[0] == consumer_key[-1]
    ):
        consumer_key = consumer_key[1:-1]
    if not consumer_key:
        raise ObpError("Set OBP_CONSUMER_KEY in the local .env file.")
    return consumer_key


def header_value(value, name):
    if any(not 32 <= ord(character) <= 126 or character in '\\"' for character in value):
        raise ObpError(f"{name} contains characters unsupported by DirectLogin headers.")
    return f'"{value}"'


def request_json(opener, path, operation, authorization, method="GET", body=None):
    request = Request(
        BASE_URL + path,
        data=None if body is None else json.dumps(body).encode("utf-8"),
        method=method,
        headers={
            "Accept": "application/json",
            "Content-Type": "application/json",
            "DirectLogin": authorization,
        },
    )
    try:
        with opener.open(request, timeout=OBP_REQUEST_TIMEOUT) as response:
            return json.load(response)
    except HTTPError as error:
        with error:
            error_body = error.read()
        raise ObpHttpError(operation, error.code, error_body) from None
    except (URLError, OSError):
        raise ObpError(f"{operation} could not reach the OBP sandbox.") from None
    except ValueError:
        raise ObpError(f"{operation} returned invalid JSON.") from None


def direct_login(opener, username, password, consumer_key, label):
    login_header = ", ".join((
        "username=" + header_value(username, "Sandbox username"),
        "password=" + header_value(password, "Sandbox password"),
        "consumer_key=" + header_value(consumer_key, "OBP_CONSUMER_KEY"),
    ))
    login = request_json(
        opener,
        "/obp/v6.0.0/my/logins/direct",
        f"DirectLogin for {label}",
        login_header,
        method="POST",
    )
    token = login.get("token") if isinstance(login, dict) else None
    if not isinstance(token, str) or not token:
        raise ObpError("DirectLogin response did not contain a token.")
    return "token=" + header_value(token, "DirectLogin token")


def prompt_direct_login(opener, consumer_key, label):
    with warnings.catch_warnings():
        warnings.simplefilter("error", GetPassWarning)
        try:
            username = getpass(f"OBP sandbox username for {label} (hidden): ").strip()
            password = getpass(f"OBP sandbox password for {label} (hidden): ")
        except (GetPassWarning, EOFError):
            raise ObpError("Could not open a hidden password prompt.") from None
    if not username or not password:
        raise ObpError(f"Enter both sandbox login values for {label}.")
    return direct_login(opener, username, password, consumer_key, label)


def _session_user_id(opener, authorization):
    user = request_json(
        opener, "/obp/v7.0.0/users/current", "Checking the sandbox login", authorization
    )
    user_id = user.get("user_id") if isinstance(user, dict) else None
    if not isinstance(user_id, str) or not user_id:
        raise ObpError("OBP did not identify this sandbox login.")
    return user_id


def _account_path(bank_id, account_id, view_id):
    if not all(isinstance(part, str) and re.fullmatch(r"[a-zA-Z0-9_.-]+", part)
               and part not in {".", ".."} for part in (bank_id, account_id, view_id)):
        raise ObpError("Invalid OBP bank, account or view ID.")
    return f"/banks/{bank_id}/accounts/{account_id}/{view_id}"


def _view_actions(opener, authorization, view_id, read_view_id=None):
    """Read the buyer account, through read_view_id if given: view_id's actions and the attributes."""
    account = request_json(
        opener, f"/obp/v6.0.0{_account_path(BANK_ID, BUYER_ACCOUNT_ID, read_view_id or view_id)}/account",
        "Checking the approval view", authorization,
    )
    if not isinstance(account, dict) or account.get("id") != BUYER_ACCOUNT_ID:
        return None, {}
    views = account.get("views_available")
    actions = next((
        v.get("allowed_actions") for v in (views if isinstance(views, list) else [])
        if isinstance(v, dict) and v.get("view_id") == view_id
    ), None)
    attributes = account.get("account_attributes")
    attributes = {
        a.get("name"): a.get("value") for a in (attributes if isinstance(attributes, list) else [])
        if isinstance(a, dict)
    }
    if not isinstance(actions, list):
        return None, attributes
    return frozenset(a for a in actions if isinstance(a, str)), attributes


def _require_checker_view(opener, authorization, view_id):
    actions, _ = _view_actions(opener, authorization, view_id)
    actions = actions or frozenset()
    if (
        "can_answer_transaction_request_challenge" not in actions
        or "can_bypass_maker_checker_separation" in actions
        or not CREATE_REQUEST_ACTIONS.intersection(actions)
    ):
        raise ObpError(f"OBP view {view_id} must allow challenge answers and enforce maker-checker separation.")


def _require_sandbox_payer_view(opener, authorization, view_id):
    """Check that OBP lets the signed-in maker approve their own request through view_id.

    OBP allows that only on a view with can_bypass_maker_checker_separation, and
    only one answer is required while REQUIRED_CHALLENGE_ANSWERS is unset or 1.
    The account is read through owner, which lists every view the maker holds.
    """
    actions, attributes = _view_actions(opener, authorization, view_id, VIEW_ID)
    if actions is None:
        raise ObpError(f"The signed-in user does not hold OBP view {view_id} on the buyer account.")
    missing = sorted(SELF_APPROVAL_ACTIONS - actions)
    if not CREATE_REQUEST_ACTIONS.intersection(actions):
        missing.append("can_add_transaction_request_to_beneficiary")
    if missing:
        raise ObpError(f"OBP view {view_id} does not permit sandbox self-approval. Missing: {', '.join(missing)}.")
    if str(attributes.get("REQUIRED_CHALLENGE_ANSWERS", "1")).strip() != "1":
        raise ObpError("The buyer account requires more than one challenge answer. Use separate checkers.")


def _prompt_checker_otp(checker, amount):
    with warnings.catch_warnings():
        warnings.simplefilter("error", GetPassWarning)
        try:
            return getpass(f"Checker on {checker.view_id}: OTP for EUR {amount} (hidden, Enter to stop): ").strip()
        except (GetPassWarning, EOFError):
            raise ObpError("Could not open a hidden checker OTP prompt.") from None


def sandbox_balances(opener, consumer_key):
    for label, account_id in ACCOUNTS:
        authorization = prompt_direct_login(opener, consumer_key, label)
        account = request_json(
            opener,
            f"/obp/v6.0.0/banks/{BANK_ID}/accounts/{account_id}/{VIEW_ID}/account",
            f"Reading {label} balance",
            authorization,
        )
        try:
            if account["id"] != account_id:
                raise ValueError
            balance = account["balance"]
            currency = balance["currency"]
            amount = Decimal(balance["amount"])
            if not (
                isinstance(currency, str)
                and len(currency) == 3
                and currency.isascii()
                and currency.isalpha()
                and amount.is_finite()
            ):
                raise ValueError
        except (KeyError, TypeError, InvalidOperation, ValueError):
            raise ObpError(f"OBP did not return a usable balance for {label}.") from None
        yield label, account_id, currency, amount


class ObpBank:
    """Send from the Sentry sandbox company account for one supplier."""

    def __init__(
        self, opener, authorization, supplier_name, *, maker_user_id=None,
        checkers=(), answer_challenge=None, challenge_ttl_seconds=DEFAULT_CHALLENGE_TTL,
        bank_id=BANK_ID, account_id=BUYER_ACCOUNT_ID, view_id=VIEW_ID, currency="EUR",
        sandbox_self_approval=False, read_view_id=None,
    ):
        self._bank_id = bank_id
        self._account_id = account_id
        self._account_path = f"/obp/v5.1.0{_account_path(bank_id, account_id, view_id)}"
        # Balance and pending requests are read through read_view_id: a payer view may only write.
        self._read_path = f"/obp/v5.1.0{_account_path(bank_id, account_id, read_view_id or view_id)}"
        self._currency = currency
        if sandbox_self_approval and (
            BASE_URL != SANDBOX_URL or bank_id != BANK_ID or not maker_user_id or checkers
        ):
            raise ObpError("Sandbox self-approval needs the OBP sandbox, the Sentry bank and one known maker.")
        self._sandbox_self_approval = sandbox_self_approval
        self._maker_user_id = maker_user_id
        self._checkers = {}
        checker_tokens = set()
        for checker in checkers:
            _account_path(bank_id, account_id, checker.view_id)
            if (
                not maker_user_id or not checker.user_id or checker.user_id == maker_user_id
                or checker.user_id in self._checkers or checker.authorization == authorization
                or checker.authorization in checker_tokens
            ):
                raise ObpError("The maker and each checker must have separate OBP identities and sessions.")
            self._checkers[checker.user_id] = checker
            checker_tokens.add(checker.authorization)
        if self._checkers and not callable(answer_challenge):
            raise ObpError("An OTP prompt is required for challenge approval.")
        if challenge_ttl_seconds <= OBP_REQUEST_TIMEOUT:
            raise ObpError("The challenge lifetime must exceed the OBP request timeout.")

        self._opener = opener
        self._authorization = authorization
        self._supplier_name = supplier_name
        self._answer = answer_challenge
        self._challenge_ttl = challenge_ttl_seconds
        self._send_lock = Lock()
        self._unconfirmed = set()
        self.sent = []

    def _request(self, path, operation, authorization, method="GET", body=None):
        return request_json(self._opener, path, operation, authorization, method, body)

    def balance(self):
        """Return the company account balance when OBP makes it available."""
        try:
            data = self._request(f"{self._read_path}/account", "Reading the company balance", self._authorization)
            balance = data["balance"]
            return balance["currency"], float(balance["amount"])
        except (ObpError, KeyError, TypeError, ValueError):
            return None

    @classmethod
    def from_terminal(cls, supplier_name, checker_views=(), challenge_ttl_seconds=DEFAULT_CHALLENGE_TTL,
                      payer_view=None):
        if payer_view and checker_views:
            raise ObpError("Use either a sandbox payer view or separate checker views, not both.")
        if not sys.stdin.isatty():
            raise ObpError("Run the OBP demo directly in a terminal to sign in securely.")
        opener = build_opener(NoRedirects())
        key = read_consumer_key(ENV_FILE)
        authorization = prompt_direct_login(opener, key, "Company maker")
        if payer_view:
            maker_user_id = _session_user_id(opener, authorization)
            _require_sandbox_payer_view(opener, authorization, payer_view)
            return cls(
                opener, authorization, supplier_name, maker_user_id=maker_user_id,
                view_id=payer_view, read_view_id=VIEW_ID, challenge_ttl_seconds=challenge_ttl_seconds,
                sandbox_self_approval=True,
            )
        maker_user_id = _session_user_id(opener, authorization) if checker_views else None
        checkers = []
        for view_id in checker_views:
            checker_auth = prompt_direct_login(opener, key, f"checker on {view_id}")
            checker_id = _session_user_id(opener, checker_auth)
            _require_checker_view(opener, checker_auth, view_id)
            checkers.append(ObpChecker(checker_id, view_id, checker_auth))
        return cls(
            opener, authorization, supplier_name, maker_user_id=maker_user_id,
            checkers=checkers, answer_challenge=_prompt_checker_otp,
            challenge_ttl_seconds=challenge_ttl_seconds,
        )

    def send(self, iban, amount):
        try:
            value = Decimal(str(amount))
            cents = value.quantize(Decimal("0.01"))
            if not value.is_finite() or value <= 0 or value != cents:
                raise ValueError
        except (InvalidOperation, ValueError):
            raise ObpError("SEPA requires a positive EUR amount with at most two decimal places.") from None

        key = (iban, str(cents))
        with self._send_lock:
            if key in self._unconfirmed:
                raise ObpError("An earlier send was not confirmed. Reconcile it in OBP before retrying.")
            self.check_pending_payment(iban, cents)
            self._unconfirmed.add(key)
            transaction_id = self._send(iban, cents)
            self.sent.append((iban, amount))
            self._unconfirmed.remove(key)
            return transaction_id

    def check_pending_payment(self, iban, amount):
        """Check the buyer's request list without creating a payment."""
        result = self._request(
            f"{self._read_path}/transaction-requests",
            "Checking for pending SEPA requests", self._authorization,
        )
        rows = result.get("transaction_requests") if isinstance(result, dict) else None
        if not isinstance(rows, list):
            raise ObpError("OBP did not return the buyer's request list.")
        for row in rows:
            details = row.get("details", {})
            value = details.get("value", {})
            if (
                row.get("status") in {"INITIATED", "NEXT_CHALLENGE_PENDING", "PENDING", "FORWARDED"}
                and details.get("to_sepa", {}).get("iban") == iban
                and value.get("currency") == self._currency
            ):
                try:
                    same_amount = Decimal(str(value.get("amount"))) == amount
                except InvalidOperation:
                    raise ObpError("The amount on an existing pending SEPA request could not be verified.") from None
                if same_amount:
                    raise ObpError("An existing SEPA request for this payment is pending. Reconcile it before retrying.")

    def _send(self, iban, cents):
        started = monotonic()
        result = self._request(
            f"{self._account_path}/transaction-request-types/SEPA/transaction-requests",
            "Creating the SEPA transaction request",
            self._authorization,
            method="POST",
            body={
                "to": {"iban": iban},
                "value": {"currency": self._currency, "amount": str(cents)},
                "description": self._supplier_name,
                "charge_policy": "SHARED",
            },
        )
        request_id = result.get("id") if isinstance(result, dict) else None
        if not isinstance(request_id, str) or not re.fullmatch(r"[a-zA-Z0-9_-]+", request_id):
            raise ObpError("OBP did not return a usable SEPA request ID. Check bank history before retrying.")
        if result.get("status") in {"INITIATED", "NEXT_CHALLENGE_PENDING"}:
            result = self._answer_challenges(request_id, result, cents, started)

        if not isinstance(result, dict) or result.get("status") != "COMPLETED":
            raise ObpError(f"OBP did not confirm completion of SEPA request {request_id}.")
        transaction_ids = result.get("transaction_ids")
        if not isinstance(transaction_ids, list) or not transaction_ids or not all(
            isinstance(transaction_id, str) and transaction_id.strip()
            for transaction_id in transaction_ids
        ):
            raise ObpError(f"OBP completed SEPA request {request_id} without a transaction ID.")
        return transaction_ids[0]

    def _answer_challenges(self, request_id, result, amount, started):
        challenges = result.get("challenges")
        if not challenges and result.get("challenge"):
            challenges = [result["challenge"]]
        if not isinstance(challenges, list):
            challenges = []
        if self._sandbox_self_approval:
            return self._answer_sandbox_challenge(request_id, challenges, started)
        eligible = [
            challenge for challenge in challenges
            if isinstance(challenge, dict) and challenge.get("user_id") in self._checkers
        ]
        if not eligible:
            raise ObpError(f"SEPA request {request_id} has no challenge for a signed-in checker. It remains pending.")

        used_checkers = set()
        for challenge in eligible:
            checker = self._checkers[challenge["user_id"]]
            if checker.user_id in used_checkers:
                continue
            challenge_id = challenge.get("id")
            if not isinstance(challenge_id, str) or not challenge_id.strip():
                raise ObpError(f"OBP did not return a usable checker challenge ID for SEPA request {request_id}.")
            if challenge.get("allowed_attempts") == 0:
                raise ObpError(f"OBP reports no allowed checker attempts for SEPA request {request_id}.")
            cutoff = started + self._challenge_ttl - OBP_REQUEST_TIMEOUT
            if monotonic() >= cutoff:
                raise ObpError(f"Too little time remains to approve SEPA request {request_id}.")
            answer = self._answer(checker, amount)
            if not answer or monotonic() >= cutoff:
                raise ObpError(f"No timely checker answer was available for SEPA request {request_id}.")
            used_checkers.add(checker.user_id)
            try:
                result = self._request(
                    f"/obp/v5.1.0{_account_path(self._bank_id, self._account_id, checker.view_id)}"
                    f"/transaction-request-types/SEPA/transaction-requests/{request_id}/challenge",
                    f"Approving SEPA request {request_id} as a separate checker",
                    checker.authorization,
                    method="POST",
                    body={"id": challenge_id, "answer": answer},
                )
            except ObpHttpError as error:
                if error.status != 400 or error.code != NEXT_CHALLENGE_PENDING:
                    raise
                continue
            if not isinstance(result, dict) or result.get("status") != "NEXT_CHALLENGE_PENDING":
                return result
        raise ObpError(f"SEPA request {request_id} still needs more authorized checker approvals.")

    def _answer_sandbox_challenge(self, request_id, challenges, started):
        """Answer the one challenge OBP assigned to the maker, once, with the sandbox OTP."""
        challenge = challenges[0] if len(challenges) == 1 else None
        if not isinstance(challenge, dict) or challenge.get("user_id") != self._maker_user_id:
            raise ObpError(f"SEPA request {request_id} needs an approval the sandbox payer cannot give. It remains pending.")
        challenge_id = challenge.get("id")
        if (
            not isinstance(challenge_id, str) or not challenge_id.strip()
            or challenge.get("challenge_type", TRANSACTION_REQUEST_CHALLENGE) != TRANSACTION_REQUEST_CHALLENGE
            or challenge.get("allowed_attempts") == 0
        ):
            raise ObpError(f"OBP did not return an answerable sandbox challenge for SEPA request {request_id}.")
        if monotonic() >= started + self._challenge_ttl - OBP_REQUEST_TIMEOUT:
            raise ObpError(f"Too little time remains to approve SEPA request {request_id}.")
        return self._request(
            f"{self._account_path}/transaction-request-types/SEPA/transaction-requests/{request_id}/challenge",
            f"Answering the sandbox challenge for SEPA request {request_id}",
            self._authorization,
            method="POST",
            body={"id": challenge_id, "answer": SANDBOX_CHALLENGE_ANSWER},
        )


def main():
    if not sys.stdin.isatty():
        print("Run this script directly in a terminal to enter passwords securely.", file=sys.stderr)
        return 1
    try:
        consumer_key = read_consumer_key(ENV_FILE)
        balances = list(sandbox_balances(build_opener(NoRedirects()), consumer_key))
    except ObpError as error:
        print(error, file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        print("\nStopped.", file=sys.stderr)
        return 130
    for label, account_id, currency, amount in balances:
        print(f"{label} ({account_id}): {currency} {amount}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
