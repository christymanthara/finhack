import { describe, expect, test } from "vitest"
import { readBalances } from "./obp"

const ok = (amount: string) => ({ status: 200, body: { balance: { currency: "EUR", amount } } })

describe("readBalances", () => {
  test("lists only accounts whose token is set", async () => {
    const calls: string[] = []
    const rows = await readBalances(
      { OBP_BANK_ID: "b", OBP_DIRECT_LOGIN_TOKEN: "t1", OBP_SUPPLIER_TOKEN: "t2" },
      async (path, token) => {
        calls.push(`${token} ${path}`)
        return ok("100.00")
      },
    )
    expect(rows).toEqual([
      { label: "Company", currency: "EUR", amount: 100 },
      { label: "Nordic Paper", currency: "EUR", amount: 100 },
    ])
    expect(calls).toEqual([
      "t1 /obp/v5.1.0/banks/b/accounts/sentry-buyer/owner/account",
      "t2 /obp/v5.1.0/banks/b/accounts/sentry-supplier/owner/account",
    ])
  })

  test("returns nothing without a bank or tokens", async () => {
    const get = async () => ok("1")
    expect(await readBalances({}, get)).toEqual([])
    expect(await readBalances({ OBP_BANK_ID: "b" }, get)).toEqual([])
  })

  test("leaves out an account that cannot be read", async () => {
    const env = { OBP_BANK_ID: "b", OBP_ATTACKER_TOKEN: "t" }
    expect(await readBalances(env, async () => ({ status: 401, body: {} }))).toEqual([])
    expect(await readBalances(env, async () => { throw new Error("down") })).toEqual([])
  })
})
