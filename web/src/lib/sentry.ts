/**
 * The guard. This is the product's backend; sentry.py at the repo root is the
 * prototype it was ported from. Decisions are the same, and the tests in
 * sentry.test.ts mirror tests/test_sentry.py.
 */

import { createHash } from "node:crypto"
import { compactIban, ibanCountry, ibanIsValid } from "./iban"
import type { IbanDirectory } from "./obp"

const GENESIS = "0".repeat(64)

export const AI_BUYER = "ai_buyer"
export const COLLEAGUE = "colleague"
export const UNKNOWN = "unknown"

export const UNVERIFIED_REASON =
  "Could not check this IBAN with Open Bank Project"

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
  /** 2 when the Laya-Finance wording check made this hold (#18). */
  stage: 1 | 2
  /** On a release or refuse: the id of the hold it closes. */
  resolves: number | null
  transactionId: string | null
  previousHash: string
  hash: string
  recordedAt: string
}

export type Bank = {
  send(
    iban: string,
    amount: number,
  ): void | string | Promise<void | string | undefined>
}

export const STAGE2_ERROR_REASON =
  "Stage 2 (Laya-Finance) could not read the wording, so nothing is paid"

/** Stage 2: reads only the words. Runs in the Python Laya process (laya_server.py). */
export type Stage2 = {
  check(text: string): Promise<{ hold: boolean; reason: string }>
}

type ProofBody = Omit<ProofLine, "hash">

function lineHash(line: ProofBody) {
  const payload = JSON.stringify({
    id: line.id,
    previousHash: line.previousHash,
    sender: line.sender,
    supplierName: line.supplierName,
    ibanInMemory: line.ibanInMemory,
    ibanOnRequest: line.ibanOnRequest,
    amount: line.amount,
    outcome: line.outcome,
    reasons: line.reasons,
    releaseAvailable: line.releaseAvailable,
    stage: line.stage,
    resolves: line.resolves,
    transactionId: line.transactionId,
    recordedAt: line.recordedAt,
  })
  return createHash("sha256").update(payload).digest("hex")
}

export function chainStatus(lines: readonly ProofLine[]): "intact" | "broken" {
  let previousHash: string = GENESIS
  for (const line of lines) {
    const { hash, ...body } = line
    const recomputed = lineHash({ ...body, previousHash })
    if (line.previousHash !== previousHash || hash !== recomputed) return "broken"
    previousHash = recomputed
  }
  return "intact"
}

export class Sentry {
  private readonly bank: Bank
  private readonly suppliers: Map<string, Supplier>
  private readonly scamIbans: Set<string>
  private on = true
  private readonly lines: ProofLine[] = []
  private readonly closedHolds = new Set<number>()
  private readonly ibanDirectory?: IbanDirectory
  private readonly stage2?: Stage2

  constructor(
    bank: Bank,
    suppliers: readonly Supplier[],
    scamIbans: readonly string[],
    ibanDirectory?: IbanDirectory,
    stage2?: Stage2,
  ) {
    this.stage2 = stage2
    this.bank = bank
    this.ibanDirectory = ibanDirectory
    this.suppliers = new Map(suppliers.map((supplier) => [supplier.name, supplier]))
    this.scamIbans = new Set(scamIbans.map(compactIban))
  }

  setSentry(on: boolean, sender: string) {
    if (sender === COLLEAGUE) this.on = on
  }

  sentryIsOn() {
    return this.on
  }

  /** Clears the proof page and switches Sentry back on, for a fresh demo run. */
  reset() {
    this.on = true
    this.lines.length = 0
    this.closedHolds.clear()
  }

  supplier(name: string) {
    return this.suppliers.get(name)
  }

  supplierMemory() {
    return [...this.suppliers.values()]
  }

  scamList() {
    return [...this.scamIbans]
  }

  async submit(sender: string, supplierName: string, iban: string, text?: string) {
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
    const directoryAnswer = this.ibanDirectory
      ? await this.ibanDirectory.exists(iban)
      : true
    const unverified = directoryAnswer === null
    if (directoryAnswer === false) {
      this.record({
        sender,
        supplierName,
        ibanInMemory: supplier?.iban ?? null,
        ibanOnRequest: iban,
        amount: supplier?.amount ?? null,
        outcome: "invalid",
        reasons: ["IBAN is not an account at any bank in Open Bank Project"],
      })
      return
    }
    if (!this.on) {
      await this.submitWhileOff(sender, supplierName, iban, supplier)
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
      if (unverified) reasons.push(UNVERIFIED_REASON)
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
      const requestCountry = ibanCountry(iban)
      const memoryCountry = ibanCountry(supplier.iban)
      if (requestCountry !== memoryCountry) {
        reasons.push(
          `IBAN country ${requestCountry} differs from supplier memory country ${memoryCountry}`,
        )
      }
    }
    if (sender === UNKNOWN) reasons.push("Sender is unknown")
    if (unverified) reasons.push(UNVERIFIED_REASON)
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
    if (this.stage2 && text) {
      const holdReason = await this.stage2Hold(text)
      if (holdReason) {
        this.record({
          sender,
          supplierName,
          ibanInMemory: supplier.iban,
          ibanOnRequest: iban,
          amount: supplier.amount,
          outcome: "hold",
          reasons: [holdReason],
          releaseAvailable: true,
          stage: 2,
        })
        return
      }
    }
    const senderReason =
      sender === COLLEAGUE ? "Sender is a colleague" : "Sender is the AI buyer"
    const transactionId = await this.paymentId(compact, supplier.amount)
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
      transactionId,
    })
  }

  async release(line: ProofLine, sender: string) {
    if (sender !== COLLEAGUE || this.closedHolds.has(line.id)) return
    if (line.outcome !== "hold" || !line.releaseAvailable) return
    const supplier = this.suppliers.get(line.supplierName)
    if (!supplier || line.amount == null) return
    this.closedHolds.add(line.id)
    const paidIban = compactIban(line.ibanOnRequest)
    const transactionId = await this.paymentId(paidIban, line.amount)
    this.suppliers.set(line.supplierName, { ...supplier, iban: paidIban })
    this.record({
      sender,
      supplierName: line.supplierName,
      ibanInMemory: supplier.iban,
      ibanOnRequest: line.ibanOnRequest,
      amount: line.amount,
      outcome: "release",
      reasons: ["Colleague recorded the call to the original contract"],
      resolves: line.id,
      transactionId,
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
      resolves: line.id,
    })
  }

  proof() {
    return [...this.lines]
  }

  chainStatus() {
    return chainStatus(this.lines)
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

  /** The stage-2 hold reason, or null when the wording may be paid. */
  private async stage2Hold(text: string) {
    try {
      const result = await this.stage2!.check(text)
      return result.hold ? result.reason : null
    } catch {
      return STAGE2_ERROR_REASON
    }
  }

  private async submitWhileOff(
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
    const transactionId = await this.paymentId(compactIban(iban), supplier.amount)
    this.record({
      sender,
      supplierName,
      ibanInMemory: supplier.iban,
      ibanOnRequest: iban,
      amount: supplier.amount,
      outcome: "sentry_off",
      reasons: ["Sentry was off, so the guard did not run"],
      transactionId,
    })
  }

  private async paymentId(iban: string, amount: number) {
    const id = await this.bank.send(iban, amount)
    return typeof id === "string" && id.length > 0 ? id : null
  }

  private record(
    fields: Omit<
      ProofLine,
      "id" | "hash" | "previousHash" | "releaseAvailable" | "transactionId" | "recordedAt" | "stage" | "resolves"
    > & {
      resolves?: number
      releaseAvailable?: boolean
      stage?: 1 | 2
      transactionId?: string | null
    },
  ) {
    const previousHash = this.lines.at(-1)?.hash ?? GENESIS
    const body: ProofBody = {
      releaseAvailable: false,
      stage: 1,
      resolves: null,
      transactionId: null,
      ...fields,
      id: this.lines.length + 1,
      previousHash,
      recordedAt: new Date().toISOString(),
    }
    const line: ProofLine = { ...body, hash: lineHash(body) }
    this.lines.push(line)
    return line
  }
}
