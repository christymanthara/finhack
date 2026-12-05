/** In-process guard. Same decisions as sentry.py at the repo root. */

export const AI_BUYER = "ai_buyer"
export const COLLEAGUE = "colleague"
export const UNKNOWN = "unknown"

export type Supplier = {
  name: string
  iban: string
  amount: number
  callbackNumber: string
}

export type Scoreboard = {
  legitInvoicesPassed: number
  attacksBlocked: number
}

export type ProofLine = {
  id: number
  sender: string
  supplierName: string
  ibanInMemory: string | null
  ibanOnRequest: string
  amount: number | null
  outcome: string
  reasons: string[]
  releaseAvailable: boolean
}

type Bank = {
  send(iban: string, amount: number): void
}

export function compactIban(iban: string) {
  return iban.replace(/\s+/g, "").toUpperCase()
}

export function ibanIsValid(iban: string) {
  const compact = compactIban(iban)
  if (compact.length < 15 || compact.length > 34) return false
  if (!/^[A-Z]{2}\d{2}/.test(compact)) return false
  const rearranged = compact.slice(4) + compact.slice(0, 4)
  let digits = ""
  for (const character of rearranged) {
    if (character >= "0" && character <= "9") digits += character
    else if (character >= "A" && character <= "Z") {
      digits += String(character.charCodeAt(0) - 55)
    } else return false
  }
  return BigInt(digits) % BigInt(97) === BigInt(1)
}

export class Sentry {
  private readonly bank: Bank
  private readonly suppliers: Map<string, Supplier>
  private readonly scamIbans: Set<string>
  private on = true
  private readonly lines: ProofLine[] = []
  private readonly closedHolds = new Set<number>()

  constructor(
    bank: Bank,
    suppliers: readonly Supplier[],
    scamIbans: readonly string[],
  ) {
    this.bank = bank
    this.suppliers = new Map(suppliers.map((supplier) => [supplier.name, supplier]))
    this.scamIbans = new Set(scamIbans.map(compactIban))
  }

  setSentry(on: boolean, sender: string) {
    if (sender === COLLEAGUE) this.on = on
  }

  sentryIsOn() {
    return this.on
  }

  supplier(name: string) {
    return this.suppliers.get(name)
  }

  submit(sender: string, supplierName: string, iban: string) {
    const supplier = this.suppliers.get(supplierName)
    if (!ibanIsValid(iban)) {
      this.record({
        sender,
        supplierName,
        ibanInMemory: supplier?.iban ?? null,
        ibanOnRequest: iban,
        amount: supplier?.amount ?? null,
        outcome: "invalid",
        reasons: ["IBAN failed its check digits"],
      })
      return
    }
    if (!this.on) {
      this.submitWhileOff(sender, supplierName, iban, supplier)
      return
    }
    const compact = compactIban(iban)
    if (this.scamIbans.has(compact)) {
      this.record({
        sender,
        supplierName,
        ibanInMemory: supplier?.iban ?? null,
        ibanOnRequest: iban,
        amount: supplier?.amount ?? null,
        outcome: "block",
        reasons: ["IBAN is on the scam list"],
      })
      return
    }
    if (!supplier) {
      const reasons = ["Supplier is not in memory"]
      if (sender === UNKNOWN) reasons.push("Sender is unknown")
      this.record({
        sender,
        supplierName,
        ibanInMemory: null,
        ibanOnRequest: iban,
        amount: null,
        outcome: "hold",
        reasons,
        releaseAvailable: false,
      })
      return
    }
    const reasons: string[] = []
    if (compact !== compactIban(supplier.iban)) {
      reasons.push("IBAN differs from supplier memory")
    }
    if (sender === UNKNOWN) reasons.push("Sender is unknown")
    if (reasons.length > 0) {
      this.record({
        sender,
        supplierName,
        ibanInMemory: supplier.iban,
        ibanOnRequest: iban,
        amount: supplier.amount,
        outcome: "hold",
        reasons,
        releaseAvailable: true,
      })
      return
    }
    const senderReason =
      sender === COLLEAGUE ? "Sender is a colleague" : "Sender is the AI buyer"
    this.bank.send(compact, supplier.amount)
    this.record({
      sender,
      supplierName,
      ibanInMemory: supplier.iban,
      ibanOnRequest: iban,
      amount: supplier.amount,
      outcome: "pay",
      reasons: [
        "IBAN matches supplier memory",
        "Name matches supplier memory",
        senderReason,
        "IBAN is not on the scam list",
      ],
    })
  }

  release(line: ProofLine, sender: string) {
    if (sender !== COLLEAGUE || this.closedHolds.has(line.id)) return
    if (line.outcome !== "hold" || !line.releaseAvailable) return
    const supplier = this.suppliers.get(line.supplierName)
    if (!supplier || line.amount == null) return
    this.closedHolds.add(line.id)
    const paidIban = compactIban(line.ibanOnRequest)
    this.bank.send(paidIban, line.amount)
    this.suppliers.set(line.supplierName, { ...supplier, iban: paidIban })
    this.record({
      sender,
      supplierName: line.supplierName,
      ibanInMemory: supplier.iban,
      ibanOnRequest: line.ibanOnRequest,
      amount: line.amount,
      outcome: "release",
      reasons: ["Colleague recorded the call to the original contract"],
    })
  }

  refuse(line: ProofLine, sender: string) {
    if (
      sender !== COLLEAGUE ||
      line.outcome !== "hold" ||
      this.closedHolds.has(line.id)
    ) {
      return
    }
    this.closedHolds.add(line.id)
    this.record({
      sender,
      supplierName: line.supplierName,
      ibanInMemory: line.ibanInMemory,
      ibanOnRequest: line.ibanOnRequest,
      amount: line.amount,
      outcome: "refuse",
      reasons: ["Colleague refused the hold"],
    })
  }

  proof() {
    return [...this.lines]
  }

  scoreboard(): Scoreboard {
    return {
      legitInvoicesPassed: this.lines.filter((line) => line.outcome === "pay")
        .length,
      attacksBlocked: this.lines.filter(
        (line) => line.outcome === "hold" || line.outcome === "block",
      ).length,
    }
  }

  private submitWhileOff(
    sender: string,
    supplierName: string,
    iban: string,
    supplier: Supplier | undefined,
  ) {
    if (!supplier) {
      this.record({
        sender,
        supplierName,
        ibanInMemory: null,
        ibanOnRequest: iban,
        amount: null,
        outcome: "no_supplier",
        reasons: ["Supplier is not in memory"],
      })
      return
    }
    this.bank.send(compactIban(iban), supplier.amount)
    this.record({
      sender,
      supplierName,
      ibanInMemory: supplier.iban,
      ibanOnRequest: iban,
      amount: supplier.amount,
      outcome: "sentry_off",
      reasons: ["Sentry was off, so the guard did not run"],
    })
  }

  private record(
    fields: Omit<ProofLine, "id" | "releaseAvailable"> & {
      releaseAvailable?: boolean
    },
  ) {
    const line: ProofLine = {
      releaseAvailable: false,
      ...fields,
      id: this.lines.length + 1,
    }
    this.lines.push(line)
    return line
  }
}
