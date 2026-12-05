# Open-source pieces, each with a plain fallback

We have about four hours of real build time, so we use open source where it saves plumbing and write ourselves what makes Sentry different. Every piece below has a plain fallback, and we use a piece only if it works within about 20 minutes. Check each licence and README before use, and credit every piece in our README.

Open Bank Project moves the money (see 0005). RapidOCR reads text from an invoice image or PDF; invoice2data sorts that text into supplier name, amount, and IBAN, and a simple regex is the fallback. schwifty validates an IBAN and gives its country and bank; our own check-digit code in `sentry.py` is the fallback, and schwifty's country lets a hold say that the new IBAN is from a different country. ACK and the AP2 mandate idea (who the AI buyer may pay, up to how much) apply only if a signature is built (see 0002); plain HMAC with a shared secret is the fallback. know-your-agent is a design reference for keeping the guard outside the AI buyer. python-a38 reads Italian e-invoices and is a bonus, the first thing cut.

Supplier memory, the scam list, the guard, the hold screen, the proof page, and the scoreboard are our own work and have no open-source fallback. Visa's Trusted Agent Protocol is a pitch line only, and we copy nothing from it.

## Links and licences

Checked on GitHub on 2026-12-05.

- Open Bank Project: https://github.com/OpenBankProject. Starter: https://github.com/OpenBankProject/Hello-OBP-DirectLogin-Python (Apache-2.0, last updated 2021, so use it as an example).
- RapidOCR: https://github.com/RapidAI/RapidOCR (Apache-2.0).
- invoice2data: https://github.com/invoice-x/invoice2data (MIT, which settles the open licence question).
- schwifty: https://github.com/mdomke/schwifty (MIT).
- ACK: https://github.com/agentcommercekit/ack (MIT). AP2: https://github.com/google-agentic-commerce/AP2 (Apache-2.0).
- python-a38: https://github.com/Truelite/python-a38 (Apache-2.0, last updated January 2024).

## Reading invoices (built in #4)

`invoice_reader.py` turns an invoice file into supplier name, amount and IBAN, and `submit_invoice` hands the name and IBAN to `Sentry.submit`. The amount is for display only: the guard pays the amount in supplier memory.

- Text: a PDF with text is read directly with pypdf; an image goes through RapidOCR.
- Fields: invoice2data reads them with the template in `invoice_templates/nordic.yml`. If no template matches, a plain regex reads the name, amount and IBAN. Both worked on all sample invoices within the 20-minute limit, so both stay in.
- A file that cannot be read (missing, wrong type, corrupt, blank, or no name or IBAN found) gives a result with `ok=False` and a "could not read invoice" message. The reader never raises.
- Samples: `python make_sample_invoices.py` writes three synthetic Nordic Paper invoices to `samples/invoices/` as PDF and PNG: normal, a different valid IBAN, and an invalid IBAN.
- The demo page has an Upload invoice section that runs this reader and shows the guard's answer.

Licences for the README (#13): RapidOCR Apache-2.0, invoice2data MIT, pypdf BSD-3-Clause, Pillow MIT-CMU, reportlab BSD-3-Clause (reportlab and Pillow only make the samples).

## Inspiration only, no dependency

These are tiny repos. We read them for ideas and take no code, and we credit any idea we use. Matched by name or description, so confirm they are the ones meant.

- ChangeLock, the callback before a bank change: probably https://github.com/mukeshkbj/changelock (MIT).
- nameproof, name matching: probably https://github.com/nadaboulaares/nameproof (Apache-2.0). Relevant only if a separate name check is kept.
- agent-policy-examples, rules written as tests: https://github.com/Iceman2050/agent-policy-examples (MIT).
- know-your-agent, the guard outside the AI buyer: the exact repo and its licence are not confirmed. Several small repos share the name and none showed a licence. Get the link from whoever wrote the plan before using it.

The web app (0010) reads invoices with unpdf (MIT) for PDFs and tesseract.js (Apache-2.0) for photos.
