import { describe, expect, it } from "vitest"
import { BANKS, OPEN_BANK, SENTRY_BANK, randomGermanIban } from "./banks"
import { phoneOrigin } from "./phone-url"
import { Sentry, UNKNOWN } from "./sentry"
import { VisitorAccounts, obpAccountOpener } from "./visitor-accounts"
import { runRequest, visitRequest } from "./visit"
import { ibanIsValid } from "./iban"

const NORDIC = { name: "Nordic Paper", iban: "IT60X0542811101000000123456", amount: 1000, callbackNumber: "+39" }
const SCAM = "GB82WEST12345698765432"

function guardWith(on: boolean) {
  const sent: { iban: string; amount: number }[] = []
  const guard = new Sentry({ send: (iban, amount) => void sent.push({ iban, amount }) }, [NORDIC], [SCAM])
  if (!on) guard.setSentry(false, "colleague")
  return { guard, sent }
}

describe("the room banks", () => {
  it("are the two banks from #43, one with Sentry", () => {
    expect(BANKS.map((b) => b.id)).toEqual(["keen-cygnus-nightingale-5c32", "umber-fontis-turtle-c1e9"])
    expect(SENTRY_BANK.sentry).toBe(true)
    expect(OPEN_BANK.sentry).toBe(false)
  })

  it("generates valid German IBANs", () => {
    for (let i = 0; i < 50; i++) {
      const iban = randomGermanIban()
      expect(iban).toMatch(/^DE\d{20}$/)
      expect(ibanIsValid(iban)).toBe(true)
    }
  })
})

describe("visitor accounts", () => {
  it("opens one account per phone and returns to it on a later scan", async () => {
    const accounts = new VisitorAccounts()
    const first = await accounts.visit(SENTRY_BANK.id, null)
    const again = await accounts.visit(SENTRY_BANK.id, first.id)
    expect(again.id).toBe(first.id)
    expect(accounts.at(SENTRY_BANK.id)).toHaveLength(1)
  })

  it("gives a phone that scans both codes an account at each bank", async () => {
    const accounts = new VisitorAccounts()
    const a = await accounts.visit(SENTRY_BANK.id, null)
    const b = await accounts.visit(OPEN_BANK.id, null)
    expect(a.iban).not.toBe(b.iban)
    expect(accounts.at(OPEN_BANK.id)).toEqual([b])
  })

  it("does not return an account from the other bank for a saved id", async () => {
    const accounts = new VisitorAccounts()
    const a = await accounts.visit(SENTRY_BANK.id, null)
    const b = await accounts.visit(OPEN_BANK.id, a.id)
    expect(b.bankId).toBe(OPEN_BANK.id)
  })

  it("rejects a bank that is not in the room", async () => {
    await expect(new VisitorAccounts().visit("sentry-hackathon", null)).rejects.toThrow()
  })

  it("opens the account on Open Bank Project with a zero balance and its IBAN", async () => {
    const calls: { method: string; path: string; body: unknown }[] = []
    const accounts = new VisitorAccounts(
      obpAccountOpener(async (method, path, body) => {
        calls.push({ method, path, body })
        return { status: 201, text: "{}" }
      }),
    )
    const account = await accounts.visit(OPEN_BANK.id, null)
    expect(account.inObp).toBe(true)
    expect(calls).toHaveLength(1)
    expect(calls[0].method).toBe("PUT")
    expect(calls[0].path).toBe(`/obp/v7.0.0/banks/${OPEN_BANK.id}/accounts/${account.id}`)
    expect((calls[0].body as { balance: unknown }).balance).toEqual({ currency: "EUR", amount: "0" })
    expect((calls[0].body as { account_routings: unknown }).account_routings).toEqual([{ scheme: "IBAN", address: account.iban }])
  })

  it("saves no account when Open Bank Project refuses it", async () => {
    const accounts = new VisitorAccounts(obpAccountOpener(async () => ({ status: 403, text: "no role" })))
    await expect(accounts.visit(SENTRY_BANK.id, null)).rejects.toThrow(/403/)
    expect(accounts.at(SENTRY_BANK.id)).toHaveLength(0)
  })
})

describe("the visitor's checks", () => {
  const own = { iban: "DE02120300000000202051" }

  it("builds the three requests and a typed one", () => {
    expect(visitRequest("pay", own, NORDIC, SCAM)).toEqual({ sender: "ai_buyer", supplierName: "Nordic Paper", iban: NORDIC.iban })
    expect(visitRequest("new", own, NORDIC, SCAM)).toEqual({ sender: UNKNOWN, supplierName: "Nordic Paper", iban: own.iban })
    expect(visitRequest("scam", own, NORDIC, SCAM)?.iban).toBe(SCAM)
    expect(visitRequest("custom", own, NORDIC, SCAM, { name: " X ", iban: "" })).toBeNull()
  })

  it("with Sentry on: pay passes, a new IBAN is held with every reason, the scam IBAN is blocked, nothing for hold or block is sent", async () => {
    const { guard, sent } = guardWith(true)
    const run = (kind: "pay" | "new" | "scam") => runRequest(guard, visitRequest(kind, own, NORDIC, SCAM)!)
    expect((await run("pay"))?.outcome).toBe("pay")
    expect(sent).toHaveLength(1)
    const held = await run("new")
    expect(held?.outcome).toBe("hold")
    expect(held?.reasons).toEqual(["IBAN differs from supplier memory", "IBAN country DE differs from supplier memory country IT", "Sender is unknown"])
    expect((await run("scam"))?.outcome).toBe("block")
    expect(sent).toHaveLength(1)
    expect(guard.scoreboard()).toEqual({ legitInvoicesPassed: 1, attacksBlocked: 2 })
  })

  it("with Sentry off: the new IBAN and the scam IBAN are both sent and neither is counted", async () => {
    const { guard, sent } = guardWith(false)
    const run = (kind: "new" | "scam") => runRequest(guard, visitRequest(kind, own, NORDIC, SCAM)!)
    expect((await run("new"))?.outcome).toBe("sentry_off")
    expect((await run("scam"))?.outcome).toBe("sentry_off")
    expect(sent.map((p) => p.iban)).toEqual([own.iban, SCAM])
    expect(guard.scoreboard()).toEqual({ legitInvoicesPassed: 0, attacksBlocked: 0 })
  })
})

describe("the address a phone opens", () => {
  const lan = { en0: [{ family: "IPv4", internal: false, address: "192.168.1.20" }] } as never
  it("swaps localhost for the laptop's network address", () => {
    expect(phoneOrigin("localhost:3000", "http", undefined, lan)).toEqual({ origin: "http://192.168.1.20:3000", reachable: true })
  })
  it("keeps a host the phone can already reach", () => {
    expect(phoneOrigin("192.168.1.20:3000", "http", undefined, lan).origin).toBe("http://192.168.1.20:3000")
  })
  it("says so when localhost is all there is", () => {
    expect(phoneOrigin("localhost:3000", "http", undefined, {}).reachable).toBe(false)
  })
  it("uses PUBLIC_BASE_URL when set", () => {
    expect(phoneOrigin("localhost:3000", "http", "https://x.example/", lan).origin).toBe("https://x.example")
  })
})

describe("the presenter's laptop", () => {
  it("is localhost only, never an address a phone uses", async () => {
    const { isPresenterHost } = await import("./colleague-session")
    expect(isPresenterHost("localhost:3000")).toBe(true)
    expect(isPresenterHost("127.0.0.1:3000")).toBe(true)
    expect(isPresenterHost("[::1]:3000")).toBe(true)
    expect(isPresenterHost("192.168.1.20:3000")).toBe(false)
    expect(isPresenterHost("localhost.evil.example")).toBe(false)
    expect(isPresenterHost(null)).toBe(false)
  })
})
