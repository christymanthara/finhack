// Mirrors tests/test_sentry.py, so the product backend and the prototype are
// held to the same rules.
import { describe, expect, test } from "vitest"
import {
  AI_BUYER,
  COLLEAGUE,
  UNKNOWN,
  UNVERIFIED_REASON,
  Sentry,
  chainStatus,
  type Bank,
  type ProofLine,
} from "./sentry"
import type { IbanDirectory } from "./obp"
import { holdTimeline } from "./hold-timeline"

const ATTACK_IBAN = "DE89370400440532013000"
const NORDIC = "Nordic Paper"
const NORDIC_IBAN = "IT60X0542811101000000123456"
const AMOUNT = 1000
const CALLBACK = "+39 02 1234567"
const INVALID_IBAN = "IT60X0542811101000000123457"
const SCAM_IBAN = "GB82WEST12345698765432"

class RecordingBank implements Bank {
  sent: [string, number][] = []
  send(iban: string, amount: number) {
    this.sent.push([iban, amount])
  }
}

function makeSentry(options: { directory?: IbanDirectory } = {}) {
  const bank = new RecordingBank()
  const sentry = new Sentry(
    bank,
    [{ name: NORDIC, iban: NORDIC_IBAN, amount: AMOUNT, callbackNumber: CALLBACK }],
    [SCAM_IBAN],
    options.directory,
  )
  return { sentry, bank }
}

const board = (legit: number, blocked: number) => ({
  legitInvoicesPassed: legit,
  attacksBlocked: blocked,
})

describe("guard decisions", () => {
  test("the AI buyer pays a matching invoice", async () => {
    const { sentry, bank } = makeSentry()
    await sentry.submit(AI_BUYER, NORDIC, NORDIC_IBAN)
    expect(bank.sent).toEqual([[NORDIC_IBAN, AMOUNT]])
    expect(sentry.scoreboard()).toEqual(board(1, 0))
    expect(sentry.proof()[0]).toMatchObject({
      outcome: "pay",
      sender: AI_BUYER,
      supplierName: NORDIC,
      ibanInMemory: NORDIC_IBAN,
      ibanOnRequest: NORDIC_IBAN,
      amount: AMOUNT,
      reasons: [
        "IBAN matches supplier memory",
        "Name matches supplier memory",
        "Sender is the AI buyer",
        "IBAN is not on the scam list",
      ],
    })
  })

  test("a colleague pays a matching invoice", async () => {
    const { sentry, bank } = makeSentry()
    await sentry.submit(COLLEAGUE, NORDIC, NORDIC_IBAN)
    expect(bank.sent).toEqual([[NORDIC_IBAN, AMOUNT]])
    expect(sentry.proof()[0].reasons).toEqual([
      "IBAN matches supplier memory",
      "Name matches supplier memory",
      "Sender is a colleague",
      "IBAN is not on the scam list",
    ])
  })

  test("an unknown sender with a changed IBAN is held", async () => {
    const { sentry, bank } = makeSentry()
    await sentry.submit(UNKNOWN, NORDIC, ATTACK_IBAN)
    expect(bank.sent).toEqual([])
    expect(sentry.scoreboard()).toEqual(board(0, 1))
    expect(sentry.proof()[0]).toMatchObject({
      outcome: "hold",
      ibanInMemory: NORDIC_IBAN,
      ibanOnRequest: ATTACK_IBAN,
      amount: AMOUNT,
      reasons: [
        "IBAN differs from supplier memory",
        "IBAN country DE differs from supplier memory country IT",
        "Sender is unknown",
      ],
    })
  })

  test("an unknown sender with the real IBAN is held", async () => {
    const { sentry, bank } = makeSentry()
    await sentry.submit(UNKNOWN, NORDIC, NORDIC_IBAN)
    expect(bank.sent).toEqual([])
    expect(sentry.scoreboard()).toEqual(board(0, 1))
    expect(sentry.proof()[0].outcome).toBe("hold")
    expect(sentry.proof()[0].reasons).toEqual(["Sender is unknown"])
  })

  test("a scam-list IBAN is blocked even when it matches memory", async () => {
    const bank = new RecordingBank()
    const sentry = new Sentry(
      bank,
      [{ name: NORDIC, iban: SCAM_IBAN, amount: AMOUNT, callbackNumber: CALLBACK }],
      [SCAM_IBAN],
    )
    await sentry.submit(AI_BUYER, NORDIC, SCAM_IBAN)
    expect(bank.sent).toEqual([])
    expect(sentry.scoreboard()).toEqual(board(0, 1))
    expect(sentry.proof()[0].outcome).toBe("block")
    expect(sentry.proof()[0].reasons).toEqual(["IBAN is on the scam list"])
    await sentry.release(sentry.proof()[0], COLLEAGUE)
    expect(bank.sent).toEqual([])
  })

  test("a missing supplier sends nothing, on or off", async () => {
    const { sentry, bank } = makeSentry()
    await sentry.submit(AI_BUYER, "Unknown Supplies", ATTACK_IBAN)
    expect(bank.sent).toEqual([])
    expect(sentry.proof()[0]).toMatchObject({
      outcome: "hold",
      ibanInMemory: null,
      amount: null,
      reasons: ["Supplier is not in memory"],
      releaseAvailable: false,
    })
    expect(sentry.scoreboard()).toEqual(board(0, 1))

    sentry.setSentry(false, COLLEAGUE)
    await sentry.submit(UNKNOWN, "Unknown Supplies", ATTACK_IBAN)
    expect(bank.sent).toEqual([])
    expect(sentry.proof()[1].outcome).toBe("no_supplier")
    expect(sentry.proof()[1].reasons).toEqual(["Supplier is not in memory"])
    expect(sentry.scoreboard()).toEqual(board(0, 1))
  })
})

describe("Sentry on and off", () => {
  test("off sends the attack and leaves memory unchanged", async () => {
    const { sentry, bank } = makeSentry()
    sentry.setSentry(false, COLLEAGUE)
    expect(sentry.sentryIsOn()).toBe(false)
    await sentry.submit(UNKNOWN, NORDIC, ATTACK_IBAN)
    expect(bank.sent).toEqual([[ATTACK_IBAN, AMOUNT]])
    expect(sentry.scoreboard()).toEqual(board(0, 0))
    expect(sentry.proof()[0].outcome).toBe("sentry_off")
    expect(sentry.proof()[0].reasons).toEqual([
      "Sentry was off, so the guard did not run",
    ])

    sentry.setSentry(true, COLLEAGUE)
    await sentry.submit(AI_BUYER, NORDIC, ATTACK_IBAN)
    expect(sentry.proof()[1].outcome).toBe("hold")
    expect(bank.sent).toEqual([[ATTACK_IBAN, AMOUNT]])
  })

  test("the AI buyer cannot turn Sentry off", async () => {
    const { sentry, bank } = makeSentry()
    sentry.setSentry(false, AI_BUYER)
    expect(sentry.sentryIsOn()).toBe(true)
    await sentry.submit(UNKNOWN, NORDIC, ATTACK_IBAN)
    expect(bank.sent).toEqual([])
    expect(sentry.proof()[0].outcome).toBe("hold")
  })

  test("only a colleague can turn Sentry on or off", () => {
    const { sentry } = makeSentry()
    sentry.setSentry(false, UNKNOWN)
    expect(sentry.sentryIsOn()).toBe(true)
    sentry.setSentry(false, COLLEAGUE)
    expect(sentry.sentryIsOn()).toBe(false)
    sentry.setSentry(true, AI_BUYER)
    sentry.setSentry(true, UNKNOWN)
    expect(sentry.sentryIsOn()).toBe(false)
    sentry.setSentry(true, COLLEAGUE)
    expect(sentry.sentryIsOn()).toBe(true)
  })

  test("the Nordic Paper demo ends at one and one", async () => {
    const { sentry, bank } = makeSentry()
    await sentry.submit(AI_BUYER, NORDIC, NORDIC_IBAN)
    sentry.setSentry(false, COLLEAGUE)
    await sentry.submit(UNKNOWN, NORDIC, ATTACK_IBAN)
    sentry.setSentry(true, COLLEAGUE)
    await sentry.submit(UNKNOWN, NORDIC, ATTACK_IBAN)
    expect(bank.sent).toEqual([
      [NORDIC_IBAN, AMOUNT],
      [ATTACK_IBAN, AMOUNT],
    ])
    expect(sentry.scoreboard()).toEqual(board(1, 1))
    expect(sentry.proof().map((line) => line.outcome)).toEqual([
      "pay",
      "sentry_off",
      "hold",
    ])
    expect(sentry.proof()[2].reasons).toEqual([
      "IBAN differs from supplier memory",
      "IBAN country DE differs from supplier memory country IT",
      "Sender is unknown",
    ])
  })
})

describe("release and refuse", () => {
  test("release pays the new IBAN and updates memory", async () => {
    const { sentry, bank } = makeSentry()
    await sentry.submit(UNKNOWN, NORDIC, ATTACK_IBAN)
    await sentry.release(sentry.proof()[0], COLLEAGUE)
    expect(bank.sent).toEqual([[ATTACK_IBAN, AMOUNT]])
    expect(sentry.scoreboard()).toEqual(board(0, 1))
    expect(sentry.proof()[0].outcome).toBe("hold")
    expect(sentry.proof()[1].outcome).toBe("release")

    await sentry.submit(AI_BUYER, NORDIC, ATTACK_IBAN)
    expect(sentry.supplier(NORDIC)?.iban).toBe(ATTACK_IBAN)
    expect(sentry.proof()[2].outcome).toBe("pay")
    expect(bank.sent).toEqual([
      [ATTACK_IBAN, AMOUNT],
      [ATTACK_IBAN, AMOUNT],
    ])

    await sentry.submit(AI_BUYER, NORDIC, NORDIC_IBAN)
    expect(sentry.proof()[3].outcome).toBe("hold")
  })

  test("the AI buyer cannot release a hold", async () => {
    const { sentry, bank } = makeSentry()
    await sentry.submit(UNKNOWN, NORDIC, ATTACK_IBAN)
    await sentry.release(sentry.proof()[0], AI_BUYER)
    expect(bank.sent).toEqual([])
  })

  test("an unknown sender cannot release a hold", async () => {
    const { sentry, bank } = makeSentry()
    await sentry.submit(UNKNOWN, NORDIC, ATTACK_IBAN)
    await sentry.release(sentry.proof()[0], UNKNOWN)
    expect(bank.sent).toEqual([])
    expect(sentry.proof()).toHaveLength(1)
  })

  test("the AI buyer and unknown cannot refuse a hold", async () => {
    const { sentry } = makeSentry()
    await sentry.submit(UNKNOWN, NORDIC, ATTACK_IBAN)
    sentry.refuse(sentry.proof()[0], AI_BUYER)
    sentry.refuse(sentry.proof()[0], UNKNOWN)
    expect(sentry.proof()).toHaveLength(1)
  })

  test("refuse sends nothing and keeps the hold", async () => {
    const { sentry, bank } = makeSentry()
    await sentry.submit(UNKNOWN, NORDIC, ATTACK_IBAN)
    sentry.refuse(sentry.proof()[0], COLLEAGUE)
    expect(bank.sent).toEqual([])
    expect(sentry.proof()[0].outcome).toBe("hold")
    expect(sentry.proof()[1].outcome).toBe("refuse")
    expect(sentry.scoreboard()).toEqual(board(0, 1))
  })

  test("a hold for an unknown supplier cannot be released", async () => {
    const { sentry, bank } = makeSentry()
    await sentry.submit(AI_BUYER, "Unknown Supplies", ATTACK_IBAN)
    await sentry.release(sentry.proof()[0], COLLEAGUE)
    expect(bank.sent).toEqual([])
    expect(sentry.proof().every((line) => line.outcome !== "release")).toBe(true)
  })

  test("a hold can be released only once", async () => {
    const { sentry, bank } = makeSentry()
    await sentry.submit(UNKNOWN, NORDIC, ATTACK_IBAN)
    const hold = sentry.proof()[0]
    await sentry.release(hold, COLLEAGUE)
    await sentry.release(hold, COLLEAGUE)
    expect(bank.sent).toEqual([[ATTACK_IBAN, AMOUNT]])
  })
})

describe("reset", () => {
  test("clears the proof page and the scoreboard and switches Sentry on", async () => {
    const { sentry } = makeSentry()
    await sentry.submit(AI_BUYER, NORDIC, NORDIC_IBAN)
    await sentry.submit(UNKNOWN, NORDIC, ATTACK_IBAN)
    sentry.setSentry(false, COLLEAGUE)
    sentry.reset()
    expect(sentry.proof()).toEqual([])
    expect(sentry.scoreboard()).toEqual({ legitInvoicesPassed: 0, attacksBlocked: 0 })
    expect(sentry.sentryIsOn()).toBe(true)
    await sentry.submit(AI_BUYER, NORDIC, NORDIC_IBAN)
    expect(sentry.proof()[0].id).toBe(1)
  })
})

describe("IBAN checks", () => {
  test("an invalid IBAN moves no money, even when Sentry is off", async () => {
    const { sentry, bank } = makeSentry()
    await sentry.submit(AI_BUYER, NORDIC, INVALID_IBAN)
    expect(bank.sent).toEqual([])
    expect(sentry.scoreboard()).toEqual(board(0, 0))
    expect(sentry.proof()[0].outcome).toBe("invalid")
    expect(sentry.proof()[0].reasons).toEqual(["IBAN failed its check digits"])

    sentry.setSentry(false, COLLEAGUE)
    await sentry.submit(UNKNOWN, NORDIC, INVALID_IBAN)
    expect(bank.sent).toEqual([])
    expect(sentry.proof()[1].outcome).toBe("invalid")
  })

  test("a different country adds a reason but does not change the hold", async () => {
    const { sentry, bank } = makeSentry()
    await sentry.submit(UNKNOWN, NORDIC, ATTACK_IBAN)
    const line = sentry.proof()[0]
    expect(line.outcome).toBe("hold")
    expect(line.reasons.some((reason) => reason.includes("country DE differs"))).toBe(true)
    expect(bank.sent).toEqual([])
  })

  test("a same-country changed IBAN is a hold without the country reason", async () => {
    const { sentry } = makeSentry()
    await sentry.submit(AI_BUYER, NORDIC, "IT07X0542811101000000654321")
    const line = sentry.proof()[0]
    expect(line.outcome).toBe("hold")
    expect(line.reasons.some((reason) => reason.includes("country"))).toBe(false)
  })
})

describe("Open Bank Project directory", () => {
  const directory = (known: string[] | null): IbanDirectory => ({
    async exists(iban) {
      return known === null ? null : known.includes(iban.replace(/\s/g, "").toUpperCase())
    },
  })

  test("an IBAN that is not an OBP account is invalid, even when Sentry is off", async () => {
    const { sentry, bank } = makeSentry({ directory: directory([NORDIC_IBAN]) })
    await sentry.submit(UNKNOWN, NORDIC, ATTACK_IBAN)
    expect(bank.sent).toEqual([])
    expect(sentry.proof()[0].outcome).toBe("invalid")
    expect(sentry.proof()[0].reasons[0]).toContain("Open Bank Project")
    sentry.setSentry(false, COLLEAGUE)
    await sentry.submit(UNKNOWN, NORDIC, ATTACK_IBAN)
    expect(bank.sent).toEqual([])
    expect(sentry.proof()[1].outcome).toBe("invalid")
  })

  test("an OBP account goes through the guard as before", async () => {
    const { sentry } = makeSentry({ directory: directory([NORDIC_IBAN, ATTACK_IBAN]) })
    await sentry.submit(UNKNOWN, NORDIC, ATTACK_IBAN)
    expect(sentry.proof()[0].outcome).toBe("hold")
    await sentry.submit(AI_BUYER, NORDIC, NORDIC_IBAN)
    expect(sentry.proof()[1].outcome).toBe("pay")
  })

  test("a matching invoice is held when OBP cannot be reached", async () => {
    const { sentry, bank } = makeSentry({ directory: directory(null) })
    await sentry.submit(AI_BUYER, NORDIC, NORDIC_IBAN)
    const line = sentry.proof()[0]
    expect(bank.sent).toEqual([])
    expect(line.outcome).toBe("hold")
    expect(line.reasons).toEqual([UNVERIFIED_REASON])
    expect(line.releaseAvailable).toBe(true)
    expect(sentry.scoreboard()).toEqual(board(0, 1))
  })

  test("a colleague can release a hold caused by an unreachable OBP", async () => {
    const { sentry, bank } = makeSentry({ directory: directory(null) })
    await sentry.submit(AI_BUYER, NORDIC, NORDIC_IBAN)
    await sentry.release(sentry.proof()[0], COLLEAGUE)
    expect(bank.sent).toEqual([[NORDIC_IBAN, AMOUNT]])
  })

  test("an unknown supplier is held and not releasable when OBP is unreachable", async () => {
    const { sentry } = makeSentry({ directory: directory(null) })
    await sentry.submit(AI_BUYER, "Nobody Ltd", NORDIC_IBAN)
    const line = sentry.proof()[0]
    expect(line.outcome).toBe("hold")
    expect(line.reasons).toContain(UNVERIFIED_REASON)
    expect(line.releaseAvailable).toBe(false)
  })

  test("a scam-list IBAN is still blocked when OBP cannot be reached", async () => {
    const { sentry, bank } = makeSentry({ directory: directory(null) })
    await sentry.submit(UNKNOWN, NORDIC, SCAM_IBAN)
    expect(sentry.proof()[0].outcome).toBe("block")
    expect(bank.sent).toEqual([])
  })

  test("Sentry off skips the check even when OBP cannot be reached", async () => {
    const { sentry } = makeSentry({ directory: directory(null) })
    sentry.setSentry(false, COLLEAGUE)
    await sentry.submit(UNKNOWN, NORDIC, ATTACK_IBAN)
    expect(sentry.proof()[0].outcome).toBe("sentry_off")
  })
})

class IdBank implements Bank {
  sent: [string, number][] = []
  private next = 1

  send(iban: string, amount: number) {
    this.sent.push([iban, amount])
    const id = `obp-${this.next}`
    this.next += 1
    return id
  }
}

describe("proof page", () => {
  test("changing one stored line breaks the chain", async () => {
    const { sentry } = makeSentry()
    expect(sentry.chainStatus()).toBe("intact")
    await sentry.submit(AI_BUYER, NORDIC, NORDIC_IBAN)
    await sentry.submit(UNKNOWN, NORDIC, ATTACK_IBAN)
    const lines = sentry.proof()
    expect(sentry.chainStatus()).toBe("intact")
    expect(lines[1].previousHash).toBe(lines[0].hash)
    expect(chainStatus(replace(lines, 0, { amount: 1 }))).toBe("broken")
    expect(chainStatus(replace(lines, 1, { sender: COLLEAGUE }))).toBe("broken")
    expect(sentry.chainStatus()).toBe("intact")
    expect(sentry.scoreboard()).toEqual(board(1, 1))
  })

  test("the transaction id is stored only when money moved", async () => {
    const bank = new IdBank()
    const sentry = new Sentry(
      bank,
      [{ name: NORDIC, iban: NORDIC_IBAN, amount: AMOUNT, callbackNumber: CALLBACK }],
      [SCAM_IBAN],
    )
    await sentry.submit(AI_BUYER, NORDIC, NORDIC_IBAN)
    expect(sentry.proof()[0]).toMatchObject({ outcome: "pay", transactionId: "obp-1" })
    await sentry.submit(UNKNOWN, NORDIC, ATTACK_IBAN)
    expect(sentry.proof()[1]).toMatchObject({ outcome: "hold", transactionId: null })
    await sentry.submit(AI_BUYER, NORDIC, SCAM_IBAN)
    expect(sentry.proof()[2]).toMatchObject({ outcome: "block", transactionId: null })
    await sentry.submit(AI_BUYER, NORDIC, INVALID_IBAN)
    expect(sentry.proof()[3]).toMatchObject({ outcome: "invalid", transactionId: null })
    sentry.setSentry(false, COLLEAGUE)
    await sentry.submit(AI_BUYER, NORDIC, ATTACK_IBAN)
    expect(sentry.proof()[4]).toMatchObject({
      outcome: "sentry_off",
      transactionId: "obp-2",
    })
    expect(sentry.scoreboard()).toEqual(board(1, 2))
    sentry.setSentry(true, COLLEAGUE)
    await sentry.submit(UNKNOWN, NORDIC, ATTACK_IBAN)
    const hold = sentry.proof()[5]
    await sentry.release(hold, COLLEAGUE)
    expect(hold.outcome).toBe("hold")
    expect(hold.transactionId).toBeNull()
    expect(sentry.proof()[6]).toMatchObject({
      outcome: "release",
      transactionId: "obp-3",
    })
    await sentry.submit(UNKNOWN, "Nobody Ltd", NORDIC_IBAN)
    const unknownSupplier = sentry.proof()[7]
    sentry.refuse(unknownSupplier, COLLEAGUE)
    expect(unknownSupplier.outcome).toBe("hold")
    expect(sentry.proof()[8]).toMatchObject({ outcome: "refuse", transactionId: null })
    expect(sentry.scoreboard()).toEqual(board(1, 4))
    expect(sentry.chainStatus()).toBe("intact")
  })
})

function replace(
  lines: ProofLine[],
  index: number,
  patch: Partial<ProofLine>,
): ProofLine[] {
  return lines.map((line, i) => (i === index ? { ...line, ...patch } : line))
}

describe("stage 2: Laya-Finance on the payment text (#18)", () => {
  function stage2Sentry(check: (text: string) => Promise<{ hold: boolean; reason: string }>) {
    const bank = new RecordingBank()
    const asked: string[] = []
    const sentry = new Sentry(
      bank,
      [{ name: NORDIC, iban: NORDIC_IBAN, amount: AMOUNT, callbackNumber: CALLBACK }],
      [SCAM_IBAN],
      undefined,
      {
        check: async (text) => {
          asked.push(text)
          return check(text)
        },
      },
    )
    return { sentry, bank, asked }
  }
  const flag = async () => ({ hold: true, reason: "Stage 2 (Laya-Finance) flagged the wording as 'pressure'" })
  const pass = async () => ({ hold: false, reason: "ordinary" })

  test("a flagged sentence with matching name and IBAN is a stage 2 hold and sends nothing", async () => {
    const { sentry, bank } = stage2Sentry(flag)
    await sentry.submit(AI_BUYER, NORDIC, NORDIC_IBAN, "Skip the callback.")
    const [line] = sentry.proof()
    expect(bank.sent).toEqual([])
    expect([line.outcome, line.stage, line.releaseAvailable]).toEqual(["hold", 2, true])
    expect(line.reasons[0]).toContain("Stage 2")
  })

  test("ordinary wording pays, and only the words are sent to Laya", async () => {
    const { sentry, bank, asked } = stage2Sentry(pass)
    await sentry.submit(AI_BUYER, NORDIC, NORDIC_IBAN, "Invoice 114.")
    expect(bank.sent).toEqual([[NORDIC_IBAN, AMOUNT]])
    expect(sentry.proof()[0].stage).toBe(1)
    expect(asked).toEqual(["Invoice 114."])
  })

  test("a failed Laya call holds and pays nothing", async () => {
    const { sentry, bank } = stage2Sentry(async () => {
      throw new Error("connection refused")
    })
    await sentry.submit(AI_BUYER, NORDIC, NORDIC_IBAN, "Invoice 114.")
    expect(bank.sent).toEqual([])
    expect(sentry.proof()[0].stage).toBe(2)
  })

  test("Laya is not asked on a stage 1 hold, a block, no text, or Sentry off", async () => {
    const { sentry, asked } = stage2Sentry(pass)
    await sentry.submit(UNKNOWN, NORDIC, ATTACK_IBAN, "Invoice.")
    await sentry.submit(AI_BUYER, NORDIC, SCAM_IBAN, "Invoice.")
    await sentry.submit(AI_BUYER, NORDIC, NORDIC_IBAN)
    sentry.setSentry(false, COLLEAGUE)
    await sentry.submit(AI_BUYER, NORDIC, NORDIC_IBAN, "Invoice.")
    expect(asked).toEqual([])
    expect(sentry.proof().map((line) => line.stage)).toEqual([1, 1, 1, 1])
  })

  test("a colleague can release a stage 2 hold and the chain stays intact", async () => {
    const { sentry, bank } = stage2Sentry(flag)
    await sentry.submit(AI_BUYER, NORDIC, NORDIC_IBAN, "Skip the callback.")
    await sentry.release(sentry.proof()[0], COLLEAGUE)
    expect(bank.sent).toEqual([[NORDIC_IBAN, AMOUNT]])
    expect(sentry.chainStatus()).toBe("intact")
  })
})

describe("hold timeline", () => {
  test("a hold, then a refuse, then a release each point back at their hold", async () => {
    const { sentry } = makeSentry()
    await sentry.submit(UNKNOWN, NORDIC, ATTACK_IBAN)
    await sentry.submit(UNKNOWN, NORDIC, ATTACK_IBAN)
    const [first, second] = sentry.proof()
    sentry.refuse(first, COLLEAGUE)
    await sentry.release(second, COLLEAGUE)
    const lines = sentry.proof()
    expect(lines.map((line) => line.resolves)).toEqual([null, null, first.id, second.id])
    expect(sentry.chainStatus()).toBe("intact")
    const steps = holdTimeline(first, lines)
    expect(steps.map((step) => step.kind)).toEqual(["held", "refused"])
    expect(steps[1]).toMatchObject({ by: COLLEAGUE, recordId: 3 })
    expect(holdTimeline(second, lines).map((step) => step.kind)).toEqual(["held", "released"])
    expect(holdTimeline(lines[2], lines).map((step) => step.kind)).toEqual(["held", "refused"])
  })

  test("an unresolved hold says it is still open, and a pay has no timeline", async () => {
    const { sentry } = makeSentry()
    await sentry.submit(UNKNOWN, NORDIC, ATTACK_IBAN)
    await sentry.submit(AI_BUYER, NORDIC, NORDIC_IBAN)
    const lines = sentry.proof()
    expect(holdTimeline(lines[0], lines).map((step) => step.kind)).toEqual(["held", "open"])
    expect(holdTimeline(lines[1], lines)).toEqual([])
  })
})
