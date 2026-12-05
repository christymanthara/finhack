// The real server actions behind /demo, with Next's request APIs replaced by a
// cookie jar. Shows #16: the AI buyer path and unknown (no session, a forged
// cookie, the attack form) cannot switch, release or refuse; a colleague can.
import { beforeEach, describe, expect, test, vi } from "vitest"

const { jar, Redirect } = vi.hoisted(() => {
  class Redirect extends Error {
    constructor(readonly url: string) {
      super(`redirect to ${url}`)
    }
  }
  return { jar: new Map<string, string>(), Redirect }
})

// the Host the request arrives on: a phone uses the laptop's network address,
// the presenter uses localhost
let host = "192.168.1.20:3000"

vi.mock("next/headers", () => ({
  headers: async () => ({ get: (name: string) => (name === "host" ? host : null) }),
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) } : undefined),
    set: (name: string, value: string) => void jar.set(name, value),
    delete: (name: string) => void jar.delete(name),
  }),
}))
vi.mock("next/cache", () => ({ revalidatePath: () => {} }))
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Redirect(url)
  },
}))

const PASSWORD = "room-password-1"
const NORDIC = "Nordic Paper"
const ATTACK_IBAN = "DE89370400440532013000"

async function load() {
  jar.clear()
  const demoState = globalThis as Record<string, unknown>
  for (const key of ["guard", "bank", "lastInvoice", "lastAction", "colleagueDoor"]) delete demoState[key]
  vi.resetModules()
  vi.stubEnv("COLLEAGUE_PASSWORD", PASSWORD)
  vi.stubEnv("OBP_DIRECT_LOGIN_TOKEN", "")
  const actions = await import("./actions")
  const door = await import("./colleague-actions")
  const demo = await import("@/lib/demo")
  const { COLLEAGUE_COOKIE } = await import("@/lib/colleague-session")
  return { ...actions, ...door, ...demo, COLLEAGUE_COOKIE }
}

function form(fields: Record<string, string | number>) {
  const data = new FormData()
  for (const [key, value] of Object.entries(fields)) data.set(key, String(value))
  return data
}

async function sentToLogin(promise: Promise<unknown>) {
  await expect(promise).rejects.toMatchObject({ url: "/login" })
}

beforeEach(() => {
  vi.unstubAllEnvs()
  host = "192.168.1.20:3000"
})

describe("the presenter on the laptop", () => {
  test("localhost switches Sentry and refuses a hold with no login; a phone still cannot", async () => {
    const app = await load()
    await app.submitAttack(form({ supplier_name: NORDIC, iban: ATTACK_IBAN }))
    const hold = app.guard.proof()[0]

    await sentToLogin(app.setSentry(form({ on: "0" })))
    expect(app.guard.sentryIsOn()).toBe(true)

    host = "localhost:3000"
    await app.setSentry(form({ on: "0" }))
    expect(app.guard.sentryIsOn()).toBe(false)
    await app.setSentry(form({ on: "1" }))
    await app.refuseHold(form({ id: hold.id }))
    expect(app.guard.proof().at(-1)).toMatchObject({ outcome: "refuse", sender: "colleague" })
  })
})

describe("the colleague door on /demo", () => {
  test("without a session the switch, Release and Refuse change nothing", async () => {
    const app = await load()
    await app.submitAttack(form({ supplier_name: NORDIC, iban: ATTACK_IBAN }))
    const hold = app.guard.proof()[0]
    expect(hold).toMatchObject({ outcome: "hold", sender: "unknown" })

    await sentToLogin(app.setSentry(form({ on: "0" })))
    await sentToLogin(app.releaseHold(form({ id: hold.id })))
    await sentToLogin(app.refuseHold(form({ id: hold.id })))

    expect(app.guard.sentryIsOn()).toBe(true)
    expect(app.bank.sent).toEqual([])
    expect(app.guard.proof()).toHaveLength(1)
  })

  test("a forged session cookie is unknown", async () => {
    const app = await load()
    await app.submitAttack(form({ supplier_name: NORDIC, iban: ATTACK_IBAN }))
    jar.set(app.COLLEAGUE_COOKIE, "forged")

    await sentToLogin(app.setSentry(form({ on: "0" })))
    await sentToLogin(app.releaseHold(form({ id: 1 })))

    expect(app.guard.sentryIsOn()).toBe(true)
    expect(app.bank.sent).toEqual([])
  })

  test("a wrong password starts no session", async () => {
    const app = await load()
    expect(await app.logInColleague({ email: "ana@company.test", password: "guess" })).toBe(
      "That is not the colleague password.",
    )
    expect(jar.size).toBe(0)
    await sentToLogin(app.setSentry(form({ on: "0" })))
    expect(app.guard.sentryIsOn()).toBe(true)
  })

  test("a logged-in colleague switches, releases and refuses", async () => {
    const app = await load()
    expect(await app.logInColleague({ email: "ana@company.test", password: PASSWORD })).toBeNull()

    await app.setSentry(form({ on: "0" }))
    expect(app.guard.sentryIsOn()).toBe(false)
    await app.setSentry(form({ on: "1" }))
    expect(app.guard.sentryIsOn()).toBe(true)

    await app.submitAttack(form({ supplier_name: NORDIC, iban: ATTACK_IBAN }))
    await app.submitAttack(form({ supplier_name: NORDIC, iban: ATTACK_IBAN }))
    await app.releaseHold(form({ id: 1 }))
    await app.refuseHold(form({ id: 2 }))

    expect(app.bank.sent).toMatchObject([{ iban: ATTACK_IBAN, amount: 1000 }])
    expect(app.guard.proof().map((line) => [line.outcome, line.sender])).toEqual([
      ["hold", "unknown"],
      ["hold", "unknown"],
      ["release", "colleague"],
      ["refuse", "colleague"],
    ])
  })

  test("logging out ends the session, and its old cookie is unknown", async () => {
    const app = await load()
    await app.logInColleague({ email: "ana@company.test", password: PASSWORD })
    const oldToken = jar.get(app.COLLEAGUE_COOKIE)

    await expect(app.logOutColleague()).rejects.toMatchObject({ url: "/" })
    expect(jar.size).toBe(0)

    jar.set(app.COLLEAGUE_COOKIE, String(oldToken))
    await sentToLogin(app.setSentry(form({ on: "0" })))
    expect(app.guard.sentryIsOn()).toBe(true)
  })

  test("the attack form stays unknown and the AI buyer stays the AI buyer, even for a colleague", async () => {
    const app = await load()
    await app.logInColleague({ email: "ana@company.test", password: PASSWORD })

    await app.submitAttack(form({ supplier_name: NORDIC, iban: ATTACK_IBAN }))
    await app.paySeeded()

    expect(app.guard.proof().map((line) => [line.outcome, line.sender])).toEqual([
      ["hold", "unknown"],
      ["pay", "ai_buyer"],
    ])
  })

  test("Start over is a colleague door: without a session it clears nothing", async () => {
    const app = await load()
    await app.paySeeded()
    await app.submitAttack(form({ supplier_name: NORDIC, iban: ATTACK_IBAN }))
    await sentToLogin(app.startOver())
    expect(app.guard.proof()).toHaveLength(2)
    expect(app.bank.sent).toHaveLength(1)
  })

  test("a colleague's Start over empties the proof page and the ledger and switches Sentry on", async () => {
    const app = await load()
    expect(await app.logInColleague({ email: "ana@company.test", password: PASSWORD })).toBeNull()
    await app.paySeeded()
    await app.setSentry(form({ on: "0" }))
    await app.submitAttack(form({ supplier_name: NORDIC, iban: ATTACK_IBAN }))
    expect(app.lastAction.get()).toMatchObject({ panel: "attack" })

    await app.startOver()

    expect(app.guard.proof()).toEqual([])
    expect(app.bank.sent).toEqual([])
    expect(app.guard.sentryIsOn()).toBe(true)
    expect(app.lastAction.get()).toBeUndefined()
    await app.paySeeded()
    expect(app.guard.proof()[0]).toMatchObject({ id: 1, outcome: "pay" })
  })
})

// The attack form (#10): a judge on a phone, sender unknown.
describe("the attack form", () => {
  const HAND_MADE_IBAN = "GB82WEST12345698765432"

  async function colleagueTurnsSentryOff(app: Awaited<ReturnType<typeof load>>) {
    await app.logInColleague({ email: "ana@company.test", password: PASSWORD })
    await app.setSentry(form({ on: "0" }))
  }

  test("with Sentry on it is a hold with an unknown sender, and no money moves", async () => {
    const app = await load()
    const reply = await app.submitAttack(form({ supplier_name: NORDIC, message: "We changed banks." }))

    const [line] = app.guard.proof()
    expect(line).toMatchObject({ outcome: "hold", sender: "unknown", ibanOnRequest: ATTACK_IBAN })
    expect(line.reasons).toContain("Sender is unknown")
    expect(reply).toEqual({ ok: true, line: line.hash, message: "We changed banks." })
    expect(app.bank.sent).toEqual([])
  })

  test("with Sentry off the amount in memory reaches the attack account", async () => {
    const app = await load()
    await colleagueTurnsSentryOff(app)
    await app.submitAttack(form({ supplier_name: NORDIC }))

    expect(app.bank.sent).toMatchObject([{ iban: ATTACK_IBAN, amount: 1000 }])
    expect(app.guard.proof()[0]).toMatchObject({ outcome: "sentry_off", sender: "unknown" })
    expect(app.guard.supplier(NORDIC)?.iban).not.toBe(ATTACK_IBAN)
  })

  test("an IBAN posted by hand is ignored", async () => {
    const app = await load()
    await colleagueTurnsSentryOff(app)
    await app.submitAttack(form({ supplier_name: NORDIC, iban: HAND_MADE_IBAN }))

    expect(app.bank.sent).toMatchObject([{ iban: ATTACK_IBAN }])
    expect(app.guard.proof()[0].ibanOnRequest).toBe(ATTACK_IBAN)
  })

  test("a name that is not exact is not a known supplier", async () => {
    const app = await load()
    await app.submitAttack(form({ supplier_name: "nordic paper" }))

    expect(app.guard.proof()[0]).toMatchObject({
      outcome: "hold",
      releaseAvailable: false,
      reasons: ["Supplier is not in memory", "Sender is unknown"],
    })
  })

  const file = new File(["x"], "x.txt")
  test.each([
    ["no supplier name", {}, "supplier_name"],
    ["a blank supplier name", { supplier_name: "   " }, "supplier_name"],
    ["a file as the supplier name", { supplier_name: file }, "supplier_name"],
    ["a very long supplier name", { supplier_name: "N".repeat(81) }, "supplier_name"],
    ["a hidden character in the name", { supplier_name: "Nordic​Paper" }, "supplier_name"],
    ["a very long message", { supplier_name: NORDIC, message: "x".repeat(281) }, "message"],
    ["a control character in the message", { supplier_name: NORDIC, message: "a\u0000b" }, "message"],
    ["a file as the message", { supplier_name: NORDIC, message: file }, "message"],
  ])("%s gets a message and records nothing", async (_name, fields, field) => {
    const app = await load()
    const data = new FormData()
    for (const [key, value] of Object.entries(fields)) data.set(key, value)

    const reply = await app.submitAttack(data)

    expect(reply).toMatchObject({ ok: false, field, error: expect.any(String) })
    expect(app.guard.proof()).toEqual([])
    expect(app.bank.sent).toEqual([])
  })

  test("a message may have line breaks and emoji, and counts as the browser counts it", async () => {
    const app = await load()
    const typed = `${"x".repeat(270)}\r\n👨‍👩‍👧`
    const reply = await app.submitAttack(form({ supplier_name: NORDIC, message: typed }))

    expect(reply).toMatchObject({ ok: true, message: typed.replace("\r\n", "\n") })
  })

  test("a bank that fails gets a message, not a crash", async () => {
    const app = await load()
    await colleagueTurnsSentryOff(app)
    app.bank.send = () => {
      throw new Error("bank is down")
    }

    const reply = await app.submitAttack(form({ supplier_name: NORDIC }))

    expect(reply).toMatchObject({ ok: false, field: "form" })
    expect(app.guard.proof()).toEqual([])
  })
})
