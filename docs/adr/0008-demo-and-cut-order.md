# Demo and cut order

The demo is a live attack played by a judge, so nobody can say it is hard coded. One QR code opens the attack form, which has only a few fields: supplier name, new IBAN, and a message. The form validates input and rejects anything strange without crashing. We run it locally on a laptop and keep a recorded backup video.

The 3-minute run: a normal invoice is paid; with Sentry off the judge's bank-change request sends the money to the attacker; with Sentry on the same attack is held and the sender shows as unknown; then the scoreboard and the proof page. The Sentry off switch must really stop the guard's checks, as the glossary defines, and not only hide a screen. If we cannot do that in time, we show a real proof page instead of faking it.

The judging categories are completion, business viability, challenge met, usage of tech, and technical excellence, each scored out of five. The presentation weighs heavily, so the demo matters as much as the code.

If we run short, cut in this order: rules written as automatic tests, then extras on the proof page, then the signature. Never cut supplier memory, the guard's hold on a changed IBAN, the hold screen, the AI buyer, or the sender. If a signature is built and is not working by 12:15, fall back to HMAC; if HMAC is not working by 14:30, fall back to the sender set by the door alone (0002). Never debug after 14:30.
