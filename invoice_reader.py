"""Read an invoice (PDF or photo) into the three fields the guard needs.

    read_invoice(path) -> InvoiceRead(ok=True, supplier_name, amount, iban)
                       or InvoiceRead(ok=False, error="could not read ...")

Never raises. Text comes from the PDF directly (pypdf) or from RapidOCR
(Apache-2.0) for images. Fields come from invoice2data (MIT) when it matches a
template, otherwise from a plain regex. Both libraries are optional.

The amount is for display and checking only. The guard pays the amount held in
supplier memory (see "Attack" in GLOSSARY.md).
"""

import re
from dataclasses import dataclass
from pathlib import Path

TEMPLATES = Path(__file__).parent / "invoice_templates"
IMAGE_SUFFIXES = {".png", ".jpg", ".jpeg", ".bmp", ".tif", ".tiff", ".webp", ".heic"}

_NAME = re.compile(r"(?:supplier|from|vendor)\s*[:\-]\s*(.+)", re.I)
_AMOUNT = re.compile(
    r"(?:total(?:\s+due)?|amount(?:\s+due)?)\s*[:\-]?\s*(?:EUR|€)?\s*([\d][\d.,]*)", re.I
)
_IBAN = re.compile(r"\b([A-Z]{2}\d{2}(?:[ ]?[0-9A-Z]){11,30})\b")

_ocr_engine = None


@dataclass(frozen=True)
class InvoiceRead:
    ok: bool
    supplier_name: str | None = None
    amount: float | None = None
    iban: str | None = None
    error: str | None = None
    method: str | None = None  # "invoice2data", "regex" or "a38"


def _fail(message):
    return InvoiceRead(ok=False, error=f"could not read invoice: {message}")


def _text_from_pdf(path):
    from pypdf import PdfReader

    return "\n".join(page.extract_text() or "" for page in PdfReader(str(path)).pages)


def _text_from_image(path):
    global _ocr_engine
    from rapidocr import RapidOCR

    if _ocr_engine is None:
        _ocr_engine = RapidOCR()
    result = _ocr_engine(str(path))
    texts = getattr(result, "txts", None)
    return "\n".join(texts) if texts else ""


def extract_text(path):
    path = Path(path)
    if path.suffix.lower() == ".pdf":
        return _text_from_pdf(path)
    if path.suffix.lower() in IMAGE_SUFFIXES:
        return _text_from_image(path)
    raise ValueError(f"unsupported file type {path.suffix or '(none)'}")


def _parse_amount(raw):
    raw = raw.strip().rstrip(".,")
    if "," in raw and "." in raw:
        if raw.rfind(",") > raw.rfind("."):  # 1.234,56
            raw = raw.replace(".", "").replace(",", ".")
        else:  # 1,234.56
            raw = raw.replace(",", "")
    elif "," in raw:
        head, _, tail = raw.rpartition(",")
        raw = f"{head.replace(',', '')}.{tail}" if len(tail) <= 2 else raw.replace(",", "")
    return float(raw)


def _fields_by_regex(text):
    name = _NAME.search(text)
    amount = _AMOUNT.search(text)
    iban = _IBAN.search(text)
    try:
        value = _parse_amount(amount.group(1)) if amount else None
    except ValueError:
        value = None
    return {
        "supplier_name": name.group(1).strip() if name else None,
        "amount": value,
        "iban": "".join(iban.group(1).split()) if iban else None,
    }


def _fields_by_invoice2data(text):
    """Fields from the invoice2data templates, or None if the library or a template is missing."""
    try:
        from invoice2data import extract_data
        from invoice2data.extract.loader import read_templates
    except ImportError:
        return None
    try:
        templates = read_templates(str(TEMPLATES))
        found = extract_data("text", templates=templates, input_module=_TextInput(text))
    except Exception:
        return None
    if not found:
        return None
    iban = found.get("iban")
    return {
        "supplier_name": (found.get("supplier_name") or "").strip() or None,
        "amount": float(found["amount"]) if found.get("amount") is not None else None,
        "iban": "".join(iban.split()) if iban else None,
    }


class _TextInput:
    """An invoice2data input module that hands it text we already read.

    invoice2data caches by module, so the module must be hashable and each
    reader gets its own instance (the path is not a real file).
    """

    __name__ = "text"

    def __init__(self, text):
        self._text = text

    def to_text(self, path, *args, **kwargs):
        return self._text


def _read_fattura(path):
    """An Italian e-invoice (FatturaPA XML) read with python-a38 (Apache-2.0)."""
    try:
        import a38
        from xml.etree import ElementTree
    except ImportError:
        return _fail("python-a38 is not installed")
    try:
        fattura = a38.auto_from_etree(ElementTree.parse(str(path)).getroot())
        supplier = fattura.fattura_elettronica_header.cedente_prestatore.dati_anagrafici.anagrafica
        name = supplier.denominazione or " ".join(
            part for part in (supplier.nome, supplier.cognome) if part
        )
        body = fattura.fattura_elettronica_body[0]
        amount = body.dati_generali.dati_generali_documento.importo_totale_documento
        payments = [
            detail
            for group in (body.dati_pagamento or [])
            for detail in (group.dettaglio_pagamento or [])
            if detail.iban
        ]
    except Exception as error:
        return _fail(f"e-invoice {type(error).__name__}")
    if not name or not payments:
        return _fail("supplier name or IBAN not found")
    return InvoiceRead(
        ok=True,
        supplier_name=name.strip(),
        amount=None if amount is None else float(amount),
        iban="".join(payments[0].iban.split()),
        method="a38",
    )


def read_invoice(path):
    try:
        path = Path(path)
        if not path.is_file():
            return _fail("file not found")
        if path.suffix.lower() == ".xml":
            return _read_fattura(path)
        text = extract_text(path)
    except ValueError as error:
        return _fail(str(error))
    except Exception as error:  # corrupt file, OCR engine problem: never crash
        return _fail(f"{type(error).__name__}")
    if not text.strip():
        return _fail("no text found")

    method = "invoice2data"
    fields = _fields_by_invoice2data(text)
    if not fields or not (fields["supplier_name"] and fields["iban"]):
        method = "regex"
        fields = _fields_by_regex(text)
    if not fields["supplier_name"] or not fields["iban"]:
        return _fail("supplier name or IBAN not found")
    return InvoiceRead(ok=True, method=method, **fields)


def submit_invoice(sentry, sender, path):
    """Read an invoice and hand it to the guard. Returns the InvoiceRead; submits only if ok."""
    invoice = read_invoice(path)
    if invoice.ok:
        sentry.submit(sender=sender, supplier_name=invoice.supplier_name, iban=invoice.iban)
    return invoice
