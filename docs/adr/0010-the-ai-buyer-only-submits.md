# The AI buyer only submits

The AI buyer reads an invoice and hands the supplier name and IBAN to the guard as sender `ai_buyer`. It is built from the guard's submit function and nothing else, so it has no way to release, refuse, or turn Sentry on or off (0004). The amount on the invoice is shown, never used: the guard pays the amount in supplier memory.

It exists twice, like the guard (0009): `ai_buyer.py` in the prototype and `web/src/lib/ai-buyer.ts` in the product. Both use their own invoice reader. The web one (`invoice-reader.ts`) reads PDFs with unpdf and photos with tesseract.js, and finds the fields with the same regex as the prototype's fallback. It does not use invoice2data templates.

No LLM is used. If one is added to choose what to pay, it goes inside the AI buyer, outside the guard, so a tricked AI buyer still cannot get past the guard.

A normal invoice is paid. An invoice with a changed IBAN is held. An unreadable file is not submitted and the screen says why.
