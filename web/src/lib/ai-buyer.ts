// The AI buyer reads an invoice and asks the guard to pay it.
// It is built from the guard's submit function and nothing else, so it has no
// way to release, refuse, or turn Sentry on or off (ADR 0004). A tricked AI
// buyer still cannot get past the guard. Any LLM would live here, outside it.
import { readInvoice, type InvoiceRead } from "@/lib/invoice-reader"
import { AI_BUYER } from "@/lib/sentry"

type Submit = (sender: string, supplierName: string, iban: string) => Promise<unknown>

export class AiBuyer {
  readonly #submit: Submit

  constructor(submit: Submit) {
    this.#submit = submit
  }

  async payInvoice(data: Uint8Array, filename: string): Promise<InvoiceRead> {
    const invoice = await readInvoice(data, filename)
    if (invoice.ok) await this.#submit(AI_BUYER, invoice.supplierName, invoice.iban)
    return invoice
  }
}
