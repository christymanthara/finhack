# Sender comes from the door

The sender of a payment request is set by which path submitted it: the AI buyer path, a colleague's logged-in session, or the attack form, which is unknown. If a signature is built, the AI buyer signs the request before the guard decides, and a failed signature makes that request unknown. If the signature is cut, the path still sets the sender. The demo can tell the three senders apart without waiting on cryptography, and a signature still has a job if we reach it.
