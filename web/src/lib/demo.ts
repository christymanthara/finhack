import { directoryFromEnv } from "@/lib/obp"
import { AiBuyer } from "@/lib/ai-buyer"
import type { InvoiceRead } from "@/lib/invoice-reader"
import { Sentry, type ProofLine } from "@/lib/sentry"

export const NORDIC = "Nordic Paper"
export const NORDIC_IBAN = "IT60X0542811101000000123456"
// The attacker's IBAN must be a real Open Bank Project account, or the request is
// rejected as invalid before it reaches the guard (see "Invalid IBAN" in GLOSSARY.md).
// Replace this with the sandbox attacker account (or set ATTACKER_IBAN).
export const ATTACK_IBAN = process.env.ATTACKER_IBAN ?? "DE89370400440532013000"
export const AMOUNT = 1000
export const CALLBACK = "+39 02 1234 567"

export class Ledger {
  readonly sent: { iban: string; amount: number }[] = []

  send(iban: string, amount: number) {
    this.sent.push({ iban, amount })
  }

  reset() {
    this.sent.length = 0
  }
}

const globalDemo = globalThis as unknown as {
  bank?: Ledger
  guard?: Sentry
  lastInvoice?: LastInvoice
  lastAction?: LastAction
}

export type LastInvoice = { filename: string; invoice: InvoiceRead; outcome: string }

export const lastInvoice = {
  get: () => globalDemo.lastInvoice,
  set: (value: LastInvoice) => {
    globalDemo.lastInvoice = value
  },
}

// The button pressed last, so its result is shown right under it: the pay
// button, the invoice upload or the attack, with the proof line it made.
export type LastAction = { panel: "pay" | "upload" | "attack"; lineId?: number }

export const lastAction = {
  get: () => globalDemo.lastAction,
  set: (value: LastAction | undefined) => {
    globalDemo.lastAction = value
  },
}

export const bank = globalDemo.bank ?? new Ledger()

export const guard =
  globalDemo.guard ??
  new Sentry(
    bank,
    [
      {
        name: NORDIC,
        iban: NORDIC_IBAN,
        amount: AMOUNT,
        callbackNumber: CALLBACK,
      },
    ],
    ["GB82WEST12345698765432"],
    directoryFromEnv(),
  )

export const aiBuyer = new AiBuyer(guard.submit.bind(guard))

globalDemo.bank = bank
globalDemo.guard = guard

export function holdIsOpen(line: ProofLine) {
  if (line.outcome !== "hold") return false
  return !guard.proof().some(
    (later) =>
      later.id > line.id &&
      later.supplierName === line.supplierName &&
      later.ibanOnRequest === line.ibanOnRequest &&
      (later.outcome === "release" || later.outcome === "refuse"),
  )
}

/** Start the demo over: empty proof page and ledger, Sentry on. */
export function resetDemo() {
  guard.reset()
  bank.reset()
  globalDemo.lastInvoice = undefined
  globalDemo.lastAction = undefined
}
