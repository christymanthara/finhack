import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, test } from "vitest"
import { AiBuyer } from "./ai-buyer"
import { parseAmount, parseInvoiceText } from "./invoice-reader"
import { AI_BUYER, Sentry, type Bank } from "./sentry"

const NORDIC = "Nordic Paper"
const NORDIC_IBAN = "IT60X0542811101000000123456"
const NEW_IBAN = "DE89370400440532013000"
const SAMPLES = join(__dirname, "../../../samples/invoices")

class RecordingBank implements Bank {
  sent: [string, number][] = []
  send(iban: string, amount: number) {
    this.sent.push([iban, amount])
  }
}

function make() {
  const bank = new RecordingBank()
  const sentry = new Sentry(
    bank,
    [{ name: NORDIC, iban: NORDIC_IBAN, amount: 1000, callbackNumber: "+39 02 1234567" }],
    [],
  )
  const submit = sentry.submit.bind(sentry)
  return { buyer: new AiBuyer(submit), sentry, bank }
}

const sample = (name: string) => new Uint8Array(readFileSync(join(SAMPLES, name)))

describe("the AI buyer", () => {
  test("a normal invoice is paid", async () => {
    const { buyer, sentry, bank } = make()
    await buyer.payInvoice(sample("nordic_paper_normal.pdf"), "inv.pdf")
    expect(sentry.proof()[0]).toMatchObject({ sender: AI_BUYER, outcome: "pay" })
    expect(bank.sent).toEqual([[NORDIC_IBAN, 1000]])
  })

  test("an invoice with a changed IBAN is held", async () => {
    const { buyer, sentry, bank } = make()
    const invoice = await buyer.payInvoice(sample("nordic_paper_new_iban.pdf"), "inv.pdf")
    expect(invoice).toMatchObject({ ok: true, iban: NEW_IBAN })
    expect(sentry.proof()[0]).toMatchObject({ sender: AI_BUYER, outcome: "hold" })
    expect(bank.sent).toEqual([])
  })

  test("a photo is read by OCR and held", { timeout: 120_000 }, async () => {
    const { buyer, sentry } = make()
    const invoice = await buyer.payInvoice(sample("nordic_paper_new_iban.png"), "inv.png")
    expect(invoice).toMatchObject({ ok: true, supplierName: NORDIC, iban: NEW_IBAN })
    expect(sentry.proof()[0].outcome).toBe("hold")
  })

  test("an unreadable file is not submitted", async () => {
    const { buyer, sentry } = make()
    const invoice = await buyer.payInvoice(new TextEncoder().encode("hello"), "notes.txt")
    expect(invoice.ok).toBe(false)
    expect(sentry.proof()).toEqual([])
  })

  test("it holds no way to release, refuse or switch the guard", () => {
    const { buyer } = make()
    for (const name of ["release", "refuse", "setSentry"]) {
      expect(name in buyer).toBe(false)
    }
  })
})

describe("invoice text", () => {
  test("reads the three fields", () => {
    expect(
      parseInvoiceText(`Supplier: ${NORDIC}\nTotal due: EUR 1,000.00\nIBAN: IT60 X054 2811 1010 0000 0123 456`),
    ).toEqual({ ok: true, supplierName: NORDIC, amount: 1000, iban: NORDIC_IBAN })
  })
  test("says what is missing", () => {
    expect(parseInvoiceText("hello")).toMatchObject({ ok: false })
  })
  test("amounts in both European and US style", () => {
    expect(parseAmount("1.234,56")).toBe(1234.56)
    expect(parseAmount("1,234.56")).toBe(1234.56)
  })
})
