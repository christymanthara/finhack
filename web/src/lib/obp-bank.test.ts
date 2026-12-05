import { describe, expect, it } from "vitest"
import { ObpSepaBank, type ObpRequest } from "./obp-bank"

const IBAN = "DE02120300000000202051"
const BASE = "/obp/v5.1.0/banks/sentry-hackathon/accounts/sentry-buyer"

function fake(handlers: Record<string, (body: unknown) => { status: number; json: unknown }>) {
  const calls: { method: string; path: string; body: unknown }[] = []
  const request: ObpRequest = async (method, path, body) => {
    calls.push({ method, path, body })
    const key = `${method} ${path.replace(BASE, "")}`
    const handler = Object.entries(handlers).find(([pattern]) => key.startsWith(pattern))
    if (!handler) return { status: 404, json: { error: `no handler for ${key}` } }
    return handler[1](body)
  }
  return { calls, request }
}

const bankWith = (request: ObpRequest, extra = {}) =>
  new ObpSepaBank({
    request,
    bankId: "sentry-hackathon",
    accountId: "sentry-buyer",
    route: () => ({ bankId: "umber-fontis-turtle-c1e9", accountId: "visitor-1" }),
    ...extra,
  })

const noPending = { status: 200, json: { transaction_requests: [] } }

describe("the OBP SEPA bank", () => {
  it("names the recipient, creates the SEPA request, and returns the transaction id", async () => {
    const { calls, request } = fake({
      "GET /owner/transaction-requests": () => noPending,
      "POST /owner/counterparties": () => ({ status: 201, json: {} }),
      "POST /owner/transaction-request-types/SEPA/transaction-requests": () => ({
        status: 201,
        json: { id: "req-1", status: "COMPLETED", transaction_ids: ["tx-9"] },
      }),
    })
    expect(await bankWith(request).send(IBAN, 1000)).toBe("tx-9")
    const counterparty = calls.find((c) => c.path.endsWith("/counterparties"))!
    expect((counterparty.body as Record<string, unknown>).other_account_routing_address).toBe("visitor-1")
    expect((counterparty.body as Record<string, unknown>).other_account_secondary_routing_address).toBe(IBAN)
    const sepa = calls.find((c) => c.path.endsWith("/SEPA/transaction-requests"))!
    expect(sepa.body as object).toMatchObject({
      to: { iban: IBAN },
      value: { currency: "EUR", amount: "1000.00" },
      charge_policy: "SHARED",
    })
  })

  it("answers the maker's own challenge with the sandbox OTP", async () => {
    const { calls, request } = fake({
      "GET /owner/transaction-requests": () => noPending,
      "POST /owner/counterparties": () => ({ status: 201, json: {} }),
      "GET /../../../../users/current": () => ({ status: 200, json: {} }),
      "POST /owner/transaction-request-types/SEPA/transaction-requests/req-2/challenge": (body) => ({
        status: 201,
        json: { id: "req-2", status: "COMPLETED", transaction_ids: ["tx-2"], echoed: body },
      }),
      "POST /owner/transaction-request-types/SEPA/transaction-requests": () => ({
        status: 201,
        json: { id: "req-2", status: "INITIATED", challenges: [{ id: "ch-1", user_id: "maker-1" }] },
      }),
    })
    const wrapped: ObpRequest = (method, path, body) =>
      path.endsWith("/users/current")
        ? Promise.resolve({ status: 200, json: { user_id: "maker-1" } })
        : request(method, path, body)
    expect(await bankWith(wrapped).send(IBAN, 1000)).toBe("tx-2")
    const answer = calls.find((c) => c.path.endsWith("/challenge"))!
    expect(answer.body).toEqual({ id: "ch-1", answer: "123" })
  })

  it("leaves a challenge assigned to someone else pending and records nothing", async () => {
    const { request } = fake({
      "GET /owner/transaction-requests": () => noPending,
      "POST /owner/counterparties": () => ({ status: 201, json: {} }),
      "POST /owner/transaction-request-types/SEPA/transaction-requests": () => ({
        status: 201,
        json: { id: "req-3", status: "INITIATED", challenges: [{ id: "ch-1", user_id: "someone-else" }] },
      }),
    })
    const wrapped: ObpRequest = (method, path, body) =>
      path.endsWith("/users/current")
        ? Promise.resolve({ status: 200, json: { user_id: "maker-1" } })
        : request(method, path, body)
    await expect(bankWith(wrapped).send(IBAN, 1000)).rejects.toThrow(/remains pending/)
  })

  it("refuses to send again while the same request is still pending", async () => {
    const { calls, request } = fake({
      "GET /owner/transaction-requests": () => ({
        status: 200,
        json: {
          transaction_requests: [
            { status: "INITIATED", details: { to_sepa: { iban: IBAN }, value: { currency: "EUR", amount: "1000.00" } } },
          ],
        },
      }),
    })
    await expect(bankWith(request).send(IBAN, 1000)).rejects.toThrow(/pending/)
    expect(calls.some((c) => c.method === "POST")).toBe(false)
  })

  it("reports an OBP refusal as an error", async () => {
    const { request } = fake({
      "GET /owner/transaction-requests": () => noPending,
      "POST /owner/counterparties": () => ({ status: 400, json: { message: "OBP-30xxx exists" } }),
      "POST /owner/transaction-request-types/SEPA/transaction-requests": () => ({
        status: 400,
        json: { message: "OBP-30012: Counterparty not found" },
      }),
    })
    await expect(bankWith(request).send(IBAN, 50)).rejects.toThrow(/OBP-30012/)
  })

  it("rejects an amount SEPA cannot carry before calling OBP", async () => {
    const { calls, request } = fake({})
    await expect(bankWith(request).send(IBAN, 10.005)).rejects.toThrow(/two decimal/)
    expect(calls).toHaveLength(0)
  })
})
