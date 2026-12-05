import { beforeEach, describe, expect, it } from "vitest"
import { OPEN_BANK, SENTRY_BANK } from "./banks"
import { NORDIC, SCAM_IBANS, balanceOf, bank, guard, openBank, openGuard, resetDemo, visitors } from "./demo"
import { runRequest, visitRequest } from "./visit"

const memory = () => guard.supplier(NORDIC)!

beforeEach(() => resetDemo())

describe("the two banks on the demo server", () => {
  it("the Sentry bank holds a new IBAN and moves no money; the open bank sends it", async () => {
    const keen = await visitors.visit(SENTRY_BANK.id, null)
    const umber = await visitors.visit(OPEN_BANK.id, null)

    const held = await runRequest(guard, visitRequest("new", keen, memory(), SCAM_IBANS[0])!)
    expect(held?.outcome).toBe("hold")
    expect(bank.sent).toHaveLength(0)
    expect(balanceOf(keen.iban)).toBe(0)
    expect(guard.scoreboard().attacksBlocked).toBe(1)

    const sent = await runRequest(openGuard, visitRequest("new", umber, memory(), SCAM_IBANS[0])!)
    expect(sent?.outcome).toBe("sentry_off")
    expect(balanceOf(umber.iban)).toBe(1000)
    expect(openBank.sent).toHaveLength(1)
    // the open bank is in neither count and not in the Sentry bank's money sent
    expect(guard.scoreboard()).toEqual({ legitInvoicesPassed: 0, attacksBlocked: 1 })
    expect(bank.sent).toHaveLength(0)
  })

  it("a colleague's switch moves the Sentry bank only, and Start over keeps the open bank unguarded", async () => {
    guard.setSentry(false, "colleague")
    expect(openGuard.sentryIsOn()).toBe(false)
    resetDemo()
    expect(guard.sentryIsOn()).toBe(true)
    expect(openGuard.sentryIsOn()).toBe(false)
    expect(visitors.at(SENTRY_BANK.id)).toHaveLength(0)
  })
})
