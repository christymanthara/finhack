# Open-source pieces, each with a plain fallback

We have about four hours of real build time, so we use open source where it saves plumbing and write ourselves what makes Sentry different. Every piece below has a plain fallback, and we use a piece only if it works within about 20 minutes. Check each licence and README before use, and credit every piece in our README.

Open Bank Project moves the money (see 0005). RapidOCR reads text from an invoice image or PDF; invoice2data sorts that text into supplier name, amount, and IBAN, and a simple regex is the fallback. schwifty validates an IBAN and gives its country and bank; our own check-digit code in `sentry.py` is the fallback, and schwifty's country lets a hold say that the new IBAN is from a different country. ACK and the AP2 mandate idea (who the AI buyer may pay, up to how much) apply only if a signature is built (see 0002); plain HMAC with a shared secret is the fallback. know-your-agent is a design reference for keeping the guard outside the AI buyer. python-a38 reads Italian e-invoices and is a bonus, the first thing cut.

Supplier memory, the scam list, the guard, the hold screen, the proof page, and the scoreboard are our own work and have no open-source fallback. Visa's Trusted Agent Protocol is a pitch line only, and we copy nothing from it.
