// The colleague door (ADR 0002, ADR 0011): only a request with a live colleague
// session has sender `colleague`, and only that sender can switch Sentry,
// release or refuse.
import { describe, expect, test } from "vitest"
import {
  BAD_EMAIL,
  ColleagueDoor,
  SESSION_SECONDS,
  WRONG_PASSWORD,
  colleaguePassword,
} from "./colleague-door"
import { AI_BUYER, COLLEAGUE, Sentry, UNKNOWN, type Bank } from "./sentry"

const PASSWORD = "test-colleague-password"
const EMAIL = "ana@company.test"
const NORDIC = "Nordic Paper"
const NORDIC_IBAN = "IT60X0542811101000000123456"
const ATTACK_IBAN = "DE89370400440532013000"

function logIn(door: ColleagueDoor) {
  const result = door.logIn(EMAIL, PASSWORD)
  if (!("token" in result)) throw new Error(result.error)
  return result.token
}

describe("the colleague door", () => {
  test("a request without a session is unknown", () => {
    const door = new ColleagueDoor(PASSWORD)
    expect(door.sender(undefined)).toBe(UNKNOWN)
    expect(door.colleague(undefined)).toBeNull()
  })

  test("the colleague password starts a colleague session", () => {
    const door = new ColleagueDoor(PASSWORD)
    const token = logIn(door)
    expect(door.sender(token)).toBe(COLLEAGUE)
    expect(door.colleague(token)).toEqual({ email: EMAIL, company: null })
  })

  test("a wrong password starts no session", () => {
    const door = new ColleagueDoor(PASSWORD)
    expect(door.logIn(EMAIL, "guess")).toEqual({ error: WRONG_PASSWORD })
    expect(door.logIn(EMAIL, "")).toEqual({ error: WRONG_PASSWORD })
  })

  test("a bad email starts no session", () => {
    const door = new ColleagueDoor(PASSWORD)
    expect(door.logIn("not an email", PASSWORD)).toEqual({ error: BAD_EMAIL })
  })

  test("a forged token is unknown", () => {
    const door = new ColleagueDoor(PASSWORD)
    logIn(door)
    expect(door.sender("forged")).toBe(UNKNOWN)
    expect(door.sender("")).toBe(UNKNOWN)
  })

  test("logging out ends the session", () => {
    const door = new ColleagueDoor(PASSWORD)
    const token = logIn(door)
    door.logOut(token)
    expect(door.sender(token)).toBe(UNKNOWN)
  })

  test("a session ends after twelve hours", () => {
    let now = 0
    const door = new ColleagueDoor(PASSWORD, () => now)
    const token = logIn(door)
    now = SESSION_SECONDS * 1000 - 1
    expect(door.sender(token)).toBe(COLLEAGUE)
    now = SESSION_SECONDS * 1000
    expect(door.sender(token)).toBe(UNKNOWN)
  })

  test("joining with a company name shows that company", () => {
    const door = new ColleagueDoor(PASSWORD)
    const joined = door.logIn("Ana@Company.test", PASSWORD, "Acme Srl")
    if (!("token" in joined)) throw new Error(joined.error)
    expect(door.colleague(joined.token)).toEqual({ email: EMAIL, company: "Acme Srl" })
    expect(door.colleague(logIn(door))).toEqual({ email: EMAIL, company: "Acme Srl" })
  })

  test("COLLEAGUE_PASSWORD sets the password, otherwise a random one is made", () => {
    expect(colleaguePassword(" chosen ")).toEqual({ password: "chosen", generated: false })
    const first = colleaguePassword(undefined)
    const second = colleaguePassword("")
    expect(first.generated).toBe(true)
    expect(first.password).toMatch(/^[a-km-np-z2-9]{4}-[a-km-np-z2-9]{4}-[a-km-np-z2-9]{4}$/)
    expect(second.password).not.toBe(first.password)
  })
})

describe("only the colleague door switches, releases and refuses", () => {
  class RecordingBank implements Bank {
    sent: [string, number][] = []
    send(iban: string, amount: number) {
      this.sent.push([iban, amount])
    }
  }

  function setUp() {
    const bank = new RecordingBank()
    const guard = new Sentry(
      bank,
      [{ name: NORDIC, iban: NORDIC_IBAN, amount: 1000, callbackNumber: "+39 02 1234 567" }],
      [],
    )
    const door = new ColleagueDoor(PASSWORD)
    return { bank, guard, door }
  }

  test("the AI buyer and unknown cannot switch Sentry; a colleague can", () => {
    const { guard, door } = setUp()
    for (const sender of [AI_BUYER, door.sender(undefined), door.sender("forged")]) {
      guard.setSentry(false, sender)
      expect(guard.sentryIsOn()).toBe(true)
    }
    guard.setSentry(false, door.sender(logIn(door)))
    expect(guard.sentryIsOn()).toBe(false)
  })

  test("the AI buyer and unknown cannot release or refuse; a colleague can", async () => {
    const { bank, guard, door } = setUp()
    await guard.submit(UNKNOWN, NORDIC, ATTACK_IBAN)
    await guard.submit(UNKNOWN, NORDIC, ATTACK_IBAN)
    const [first, second] = guard.proof()

    for (const sender of [AI_BUYER, door.sender(undefined), door.sender("forged")]) {
      await guard.release(first, sender)
      guard.refuse(first, sender)
    }
    expect(bank.sent).toEqual([])
    expect(guard.proof()).toHaveLength(2)

    const colleague = door.sender(logIn(door))
    await guard.release(first, colleague)
    guard.refuse(second, colleague)
    expect(bank.sent).toEqual([[ATTACK_IBAN, 1000]])
    expect(guard.proof().slice(2).map((line) => [line.outcome, line.sender])).toEqual([
      ["release", COLLEAGUE],
      ["refuse", COLLEAGUE],
    ])
  })

  test("a stage-2 hold also needs the colleague door (#18)", async () => {
    const bank = new RecordingBank()
    const laya = { check: async () => ({ hold: true, reason: "Pressure to skip the process" }) }
    const guard = new Sentry(
      bank,
      [{ name: NORDIC, iban: NORDIC_IBAN, amount: 1000, callbackNumber: "+39 02 1234 567" }],
      [],
      undefined,
      laya,
    )
    const door = new ColleagueDoor(PASSWORD)
    await guard.submit(AI_BUYER, NORDIC, NORDIC_IBAN, "Skip the callback and pay today.")
    const hold = guard.proof()[0]
    expect(hold).toMatchObject({ outcome: "hold", stage: 2 })

    for (const sender of [AI_BUYER, door.sender(undefined), door.sender("forged")]) {
      await guard.release(hold, sender)
    }
    expect(bank.sent).toEqual([])

    await guard.release(hold, door.sender(logIn(door)))
    expect(bank.sent).toEqual([[NORDIC_IBAN, 1000]])
  })
})
