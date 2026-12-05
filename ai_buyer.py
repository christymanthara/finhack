"""The AI buyer: reads an invoice and asks the guard to pay it.

It is built from the guard's submit function and nothing else, so it has no way
to release, refuse, or turn Sentry on or off (ADR 0004). Everything it asks goes
through the guard as sender `ai_buyer`, so a tricked AI buyer still cannot get
past it. Any LLM that picks what to pay would live here, outside the guard.
"""

from invoice_reader import read_invoice
from sentry import AI_BUYER


class AiBuyer:
    def __init__(self, submit, signer=None):
        self._submit = submit
        self._signer = signer

    def pay_invoice(self, path):
        """Read an invoice and submit it to the guard. Returns the InvoiceRead."""
        invoice = read_invoice(path)
        if invoice.ok:
            extra = {}
            if self._signer is not None:
                extra["signed"] = self._signer.sign(
                    invoice.supplier_name, invoice.iban, invoice.amount
                )
            self._submit(
                sender=AI_BUYER,
                supplier_name=invoice.supplier_name,
                iban=invoice.iban,
                **extra,
            )
        return invoice
