"""Level A signature for the AI buyer (issue #3, ADR 0002).

The AI buyer signs the payment details (supplier, IBAN, amount) with Ed25519,
plus a timestamp and a one-time number (nonce). The guard checks the signature
before it decides. A missing, bad, changed, stale, or replayed signature makes
the sender unknown, and unknown is always held (ADR 0003).

Optional: a Sentry built without a verifier keeps sender-by-door only (level C).
"""

import json
import secrets
import time
from dataclasses import dataclass

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import (
    Ed25519PrivateKey,
    Ed25519PublicKey,
)

MAX_AGE_SECONDS = 60


@dataclass(frozen=True)
class SignedRequest:
    supplier_name: str
    iban: str
    amount: float | None
    timestamp: float
    nonce: str
    signature: bytes
    agent_key: bytes = b""  # raw public key of the signing agent


def _compact(iban):
    return "".join(iban.split()).upper()


def _raw(public_key):
    return public_key.public_bytes(
        serialization.Encoding.Raw, serialization.PublicFormat.Raw
    )


def _message(supplier_name, iban, amount, timestamp, nonce, agent_key):
    return json.dumps(
        [supplier_name, _compact(iban), amount, timestamp, nonce, agent_key.hex()],
        separators=(",", ":"),
    ).encode()


class AgentSigner:
    """Held by the AI buyer. Its private key never reaches the guard."""

    def __init__(self, private_key=None, clock=time.time):
        self._key = private_key or Ed25519PrivateKey.generate()
        self._clock = clock

    @property
    def public_key(self):
        return self._key.public_key()

    def sign(self, supplier_name, iban, amount=None):
        timestamp = self._clock()
        nonce = secrets.token_hex(16)
        agent_key = _raw(self.public_key)
        signature = self._key.sign(
            _message(supplier_name, iban, amount, timestamp, nonce, agent_key)
        )
        return SignedRequest(
            supplier_name, iban, amount, timestamp, nonce, signature, agent_key
        )


class ConsentRegistry:
    """Which agent keys hold a Consent from a person on the account (#18, #38).

    Only the key of an agent with a Consent may sign for the AI buyer. This does
    not open a Signal Channel; it records the outcome of one.
    """

    def __init__(self):
        self._keys = set()

    def grant(self, public_key):
        self._keys.add(_raw(public_key))

    def revoke(self, public_key):
        self._keys.discard(_raw(public_key))

    def holds(self, raw_key):
        return raw_key in self._keys


class SignatureVerifier:
    """Held by the guard. Accepts only signatures from agents with a Consent."""

    def __init__(self, consents, max_age=MAX_AGE_SECONDS, clock=time.time):
        if isinstance(consents, Ed25519PublicKey):  # a single pinned key
            registry = ConsentRegistry()
            registry.grant(consents)
            consents = registry
        self._consents = consents
        self._max_age = max_age
        self._clock = clock
        self._seen_nonces = set()

    def verify(self, request, supplier_name, iban):
        """True only for a fresh, unreplayed signature that covers exactly this
        supplier and IBAN. Any failure is False; the caller treats it as unknown."""
        if not isinstance(request, SignedRequest):
            return False
        if request.supplier_name != supplier_name:
            return False
        if _compact(request.iban) != _compact(iban):
            return False
        if not self._consents.holds(request.agent_key):
            return False
        try:
            Ed25519PublicKey.from_public_bytes(request.agent_key).verify(
                request.signature,
                _message(
                    request.supplier_name,
                    request.iban,
                    request.amount,
                    request.timestamp,
                    request.nonce,
                    request.agent_key,
                ),
            )
        except (InvalidSignature, TypeError, ValueError):
            return False
        age = self._clock() - request.timestamp
        if age < 0 or age > self._max_age:
            return False
        if request.nonce in self._seen_nonces:
            return False
        self._seen_nonces.add(request.nonce)
        return True
