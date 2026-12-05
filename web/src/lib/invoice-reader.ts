// Reads an invoice (PDF or photo) into the three fields the guard needs.
// Port of invoice_reader.py. Never throws: a bad file gives { ok: false, error }.
// The amount is for display only. The guard pays the amount in supplier memory.

export type InvoiceRead =
  | { ok: true; supplierName: string; amount: number | null; iban: string }
  | { ok: false; error: string }

const IMAGE_SUFFIXES = [".png", ".jpg", ".jpeg", ".bmp", ".tif", ".tiff", ".webp"]

const NAME = /(?:supplier|from|vendor)\s*[:-]\s*(.+)/i
const AMOUNT =
  /(?:total(?:\s+due)?|amount(?:\s+due)?)\s*[:-]?\s*(?:EUR|€)?\s*(\d[\d.,]*)/i
const IBAN = /\b([A-Z]{2}\d{2}(?: ?[0-9A-Z]){11,30})\b/

const fail = (message: string): InvoiceRead => ({
  ok: false,
  error: `could not read invoice: ${message}`,
})

export function parseAmount(raw: string): number | null {
  let value = raw.trim().replace(/[.,]+$/, "")
  if (value.includes(",") && value.includes(".")) {
    value =
      value.lastIndexOf(",") > value.lastIndexOf(".")
        ? value.replaceAll(".", "").replace(",", ".") // 1.234,56
        : value.replaceAll(",", "") // 1,234.56
  } else if (value.includes(",")) {
    const at = value.lastIndexOf(",")
    const head = value.slice(0, at)
    const tail = value.slice(at + 1)
    value = tail.length <= 2 ? `${head.replaceAll(",", "")}.${tail}` : value.replaceAll(",", "")
  }
  const number = Number(value)
  return Number.isFinite(number) ? number : null
}

export function parseInvoiceText(text: string): InvoiceRead {
  const name = NAME.exec(text)?.[1].trim()
  const iban = IBAN.exec(text)?.[1].replaceAll(" ", "")
  const amount = AMOUNT.exec(text)
  if (!name || !iban) return fail("supplier name or IBAN not found")
  return {
    ok: true,
    supplierName: name,
    amount: amount ? parseAmount(amount[1]) : null,
    iban,
  }
}

async function textFromPdf(data: Uint8Array) {
  const { extractText, getDocumentProxy } = await import("unpdf")
  const pdf = await getDocumentProxy(data)
  const { text } = await extractText(pdf, { mergePages: true })
  return text
}

async function textFromImage(data: Uint8Array) {
  const { recognize } = await import("tesseract.js")
  const { data: result } = await recognize(Buffer.from(data), "eng")
  return result.text
}

export async function readInvoice(
  data: Uint8Array,
  filename: string,
): Promise<InvoiceRead> {
  const lower = filename.toLowerCase()
  const suffix = lower.includes(".") ? lower.slice(lower.lastIndexOf(".")) : ""
  try {
    let text: string
    if (suffix === ".pdf") text = await textFromPdf(data)
    else if (IMAGE_SUFFIXES.includes(suffix)) text = await textFromImage(data)
    else return fail(`unsupported file type ${suffix || "(none)"}`)
    if (!text.trim()) return fail("no text found")
    return parseInvoiceText(text)
  } catch (error) {
    // corrupt file, OCR problem: never crash
    return fail(error instanceof Error ? error.name : "unknown error")
  }
}
