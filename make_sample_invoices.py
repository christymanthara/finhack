"""Make the three synthetic sample invoices (PDF with text, and PNG photo-style).

Run: python make_sample_invoices.py   (writes to samples/invoices/)
All names, numbers and IBANs are made up for the demo.
"""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas

OUT = Path(__file__).parent / "samples" / "invoices"

SAMPLES = {
    # (a) normal: IBAN matches supplier memory
    "nordic_paper_normal": ("Nordic Paper", "NP-2026-0412", "1000.00", "IT60 X054 2811 1010 0000 0123 456"),
    # (b) same supplier, a different (valid) IBAN: the attack
    "nordic_paper_new_iban": ("Nordic Paper", "NP-2026-0413", "1000.00", "DE89 3704 0044 0532 0130 00"),
    # (c) check digits are wrong: invalid IBAN
    "nordic_paper_invalid_iban": ("Nordic Paper", "NP-2026-0414", "1000.00", "IT61 X054 2811 1010 0000 0123 456"),
}


def lines(name, number, amount, iban):
    return [
        f"INVOICE {number}",
        f"Supplier: {name}",
        "Bill to: Hack Buyer Ltd",
        "Date: 2026-12-05",
        "Description: Paper reels, 40 pallets",
        f"Total due: EUR {amount}",
        f"Pay to IBAN: {iban}",
    ]


def make_pdf(path, text_lines):
    pdf = canvas.Canvas(str(path), pagesize=A4)
    y = 780
    for line in text_lines:
        pdf.drawString(60, y, line)
        y -= 28
    pdf.save()


def make_png(path, text_lines):
    image = Image.new("RGB", (1000, 120 + 60 * len(text_lines)), "white")
    draw = ImageDraw.Draw(image)
    font = ImageFont.load_default(size=32)
    y = 40
    for line in text_lines:
        draw.text((40, y), line, fill="black", font=font)
        y += 60
    image.save(path)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for stem, fields in SAMPLES.items():
        text_lines = lines(*fields)
        make_pdf(OUT / f"{stem}.pdf", text_lines)
        make_png(OUT / f"{stem}.png", text_lines)
        print("wrote", stem)
