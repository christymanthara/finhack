# Sender comes from the door

The sender of a payment request is set by which path submitted it: the AI buyer path, a colleague's logged-in session, or the attack form, which is unknown. If a signature is built, the AI buyer signs the request before the guard decides, and a failed signature makes that request unknown. If the signature is cut, the path still sets the sender. The demo can tell the three senders apart without waiting on cryptography, and a signature still has a job if we reach it.

## Built (issues #3 and #38)

Level A was built in the Python prototype (`signing.py`). The AI buyer signs the supplier name, IBAN and amount with Ed25519, plus a timestamp and a one-time number. The guard accepts the request as `ai_buyer` only when the signature is valid, covers exactly the submitted supplier and IBAN, is under 60 seconds old, has an unused one-time number, and comes from a key that holds a Consent (the agent verified in #18). Anything else makes the sender unknown, so the request is held, and the hold gives the colleague the reason. A scam-list IBAN is still a block. With Sentry off the signature is not checked. A Sentry built without a verifier keeps the sender set by the door alone.

Not built: the real Consent and Signal Channel from Open Bank Project (#18). The demo grants the Consent to its own key in code. The TypeScript guard in `web/` does not check signatures.

## Built (issue #16)

The colleague's logged-in session is a server session in `web/` (0011). The Sentry switch, Release and Refuse take the sender from its cookie: `colleague` for a live session, `unknown` otherwise. The attack form stays `unknown` and the AI buyer stays `ai_buyer`, even in a colleague's browser.

