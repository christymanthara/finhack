/**
 * The bank adapter for web/: send(iban, amount) through Open Bank Project
 * (ADR 0005, #2). The guard decides first; this runs only after a pay, a payment
 * while Sentry is off, or a release. It is the TypeScript counterpart of
 * `obp.py`'s ObpBank in the sandbox payer-view mode: the company maker creates a
 * SEPA request and, when OBP assigns the challenge to that same maker, answers it
 * with the sandbox OTP. It never calls OBP for an invalid IBAN, because the guard
 * rejects those before the bank is reached.
 */

import type { Bank } from "./sentry"

export const SANDBOX_URL = "https://apisandbox.openbankproject.com"
export const SANDBOX_OTP = "123"
const API = "/obp/v5.1.0"
const OPEN_STATUSES = new Set(["INITIATED", "NEXT_CHALLENGE_PENDING", "PENDING", "FORWARDED"])

export class ObpSendError extends Error {}

export type ObpRequest = (
  method: "GET" | "POST",
  path: string,
  body?: unknown,
) => Promise<{ status: number; json: unknown }>

/** Where an IBAN lives on the sandbox, so the company account can name it as a counterparty. */
export type AccountRoute = { bankId: string; accountId: string }

export type ObpBankConfig = {
  request: ObpRequest
  bankId: string
  accountId: string
  /** The view that creates and answers payments. */
  viewId?: string
  /** The view that reads pending requests and the balance. */
  readViewId?: string
  /** The view that holds counterparties. */
  counterpartyViewId?: string
  currency?: string
  description?: string
  /** Finds the sandbox account behind an IBAN. */
  route?: (iban: string) => AccountRoute | undefined
  /** Answering the challenge with the sandbox OTP is only allowed on the sandbox. */
  sandbox?: boolean
}

type Obj = Record<string, unknown>
const isObj = (value: unknown): value is Obj => typeof value === "object" && value !== null
const safeId = (value: string) => /^[a-zA-Z0-9_.-]+$/.test(value) && value !== "." && value !== ".."

export class ObpSepaBank implements Bank {
  private readonly cfg: Required<Omit<ObpBankConfig, "route">> & Pick<ObpBankConfig, "route">
  private makerUserId?: string
  private readonly counterparties = new Set<string>()
  private readonly unconfirmed = new Set<string>()
  private queue: Promise<unknown> = Promise.resolve()

  constructor(config: ObpBankConfig) {
    for (const id of [config.bankId, config.accountId, config.viewId ?? "owner", config.readViewId ?? "owner"]) {
      if (!safeId(id)) throw new ObpSendError("Invalid OBP bank, account or view ID.")
    }
    this.cfg = {
      viewId: "owner",
      readViewId: config.viewId ?? "owner",
      counterpartyViewId: "owner",
      currency: "EUR",
      description: "Sentry payment",
      sandbox: true,
      ...config,
    }
  }

  private path(view: string) {
    return `${API}/banks/${this.cfg.bankId}/accounts/${this.cfg.accountId}/${view}`
  }

  /** One send at a time, so two payments cannot race the pending-request check. */
  send(iban: string, amount: number): Promise<string> {
    const run = this.queue.then(() => this.sendNow(iban, amount))
    this.queue = run.catch(() => undefined)
    return run
  }

  private async call(operation: string, method: "GET" | "POST", path: string, body?: unknown) {
    let result
    try {
      result = await this.cfg.request(method, path, body)
    } catch {
      throw new ObpSendError(`${operation} could not reach the OBP sandbox.`)
    }
    if (result.status < 200 || result.status >= 300) {
      const detail = JSON.stringify(result.json)?.slice(0, 240) ?? ""
      throw new ObpSendError(`${operation} failed (HTTP ${result.status}) ${detail}`.trim())
    }
    if (!isObj(result.json)) throw new ObpSendError(`${operation} returned invalid JSON.`)
    return result.json
  }

  async balance() {
    try {
      const data = await this.call("Reading the company balance", "GET", `${this.path(this.cfg.readViewId)}/account`)
      const balance = data.balance as Obj
      return { currency: String(balance.currency), amount: Number(balance.amount) }
    } catch {
      return null
    }
  }

  /** The balance OBP reports for any account the company login can read, or null. */
  async accountBalance(bankId: string, accountId: string) {
    if (!safeId(bankId) || !safeId(accountId)) return null
    try {
      const data = await this.call(
        "Reading an account balance",
        "GET",
        `${API}/banks/${bankId}/accounts/${accountId}/${this.cfg.readViewId}/account`,
      )
      const balance = data.balance as Obj
      return Number(balance.amount)
    } catch {
      return null
    }
  }

  private async sendNow(iban: string, amount: number) {
    const cents = amount.toFixed(2)
    if (!(amount > 0) || Number(cents) !== amount) {
      throw new ObpSendError("SEPA requires a positive EUR amount with at most two decimal places.")
    }
    const key = `${iban}|${cents}`
    if (this.unconfirmed.has(key)) {
      throw new ObpSendError("An earlier send was not confirmed. Reconcile it in OBP before retrying.")
    }
    await this.checkPending(iban, cents)
    await this.ensureCounterparty(iban)
    this.unconfirmed.add(key)
    const transactionId = await this.create(iban, cents)
    this.unconfirmed.delete(key)
    return transactionId
  }

  private async checkPending(iban: string, cents: string) {
    const result = await this.call(
      "Checking for pending SEPA requests",
      "GET",
      `${this.path(this.cfg.readViewId)}/transaction-requests`,
    )
    const rows = result.transaction_requests
    if (!Array.isArray(rows)) throw new ObpSendError("OBP did not return the buyer's request list.")
    for (const row of rows) {
      if (!isObj(row) || !isObj(row.details)) continue
      const to = isObj(row.details.to_sepa) ? row.details.to_sepa : {}
      const value = isObj(row.details.value) ? row.details.value : {}
      if (
        OPEN_STATUSES.has(String(row.status)) &&
        to.iban === iban &&
        value.currency === this.cfg.currency &&
        Number(value.amount) === Number(cents)
      ) {
        throw new ObpSendError(
          "An existing SEPA request for this payment is pending. Reconcile it before retrying.",
        )
      }
    }
  }

  /**
   * A SEPA request to an IBAN with no counterparty on the company account fails
   * with OBP-30012, so the first send to an IBAN names it. The bank and account
   * are the OBP routing, the IBAN is the secondary routing, so the money lands in
   * that sandbox account.
   */
  private async ensureCounterparty(iban: string) {
    if (this.counterparties.has(iban)) return
    const route = this.cfg.route?.(iban)
    if (!route) return // an IBAN with no known account: OBP answers for it
    try {
      await this.call(
        "Adding the recipient as a counterparty",
        "POST",
        `${this.path(this.cfg.counterpartyViewId)}/counterparties`,
        {
          name: `Sentry ${iban.slice(-6)}`,
          description: "Sentry demo recipient (synthetic)",
          currency: this.cfg.currency,
          other_bank_routing_scheme: "OBP",
          other_bank_routing_address: route.bankId,
          other_account_routing_scheme: "OBP",
          other_account_routing_address: route.accountId,
          other_account_secondary_routing_scheme: "IBAN",
          other_account_secondary_routing_address: iban,
          other_branch_routing_scheme: "",
          other_branch_routing_address: "",
          is_beneficiary: true,
          bespoke: [],
        },
      )
      this.counterparties.add(iban)
    } catch (error) {
      // An existing counterparty is fine. Any other failure is not cached, and
      // the send that follows reports what OBP says (OBP-30012 if it is missing).
      if (!(error instanceof ObpSendError)) throw error
    }
  }

  private async create(iban: string, cents: string) {
    const base = `${this.path(this.cfg.viewId)}/transaction-request-types/SEPA/transaction-requests`
    let result = await this.call("Creating the SEPA transaction request", "POST", base, {
      to: { iban },
      value: { currency: this.cfg.currency, amount: cents },
      description: this.cfg.description,
      charge_policy: "SHARED",
    })
    const requestId = result.id
    if (typeof requestId !== "string" || !/^[a-zA-Z0-9_-]+$/.test(requestId)) {
      throw new ObpSendError("OBP did not return a usable SEPA request ID. Check bank history before retrying.")
    }
    if (result.status === "INITIATED" || result.status === "NEXT_CHALLENGE_PENDING") {
      result = await this.answerChallenge(base, requestId, result)
    }
    if (result.status !== "COMPLETED") {
      throw new ObpSendError(`OBP did not confirm completion of SEPA request ${requestId}.`)
    }
    const ids = result.transaction_ids
    if (!Array.isArray(ids) || ids.length === 0 || !ids.every((id) => typeof id === "string" && id.trim())) {
      throw new ObpSendError(`OBP completed SEPA request ${requestId} without a transaction ID.`)
    }
    return ids[0] as string
  }

  /** Answer the one challenge OBP assigned to the maker, once, with the sandbox OTP. */
  private async answerChallenge(base: string, requestId: string, result: Obj) {
    const list = Array.isArray(result.challenges)
      ? result.challenges
      : isObj(result.challenge)
        ? [result.challenge]
        : []
    const challenge = list.length === 1 && isObj(list[0]) ? list[0] : undefined
    if (!this.cfg.sandbox || !challenge || challenge.user_id !== (await this.maker())) {
      throw new ObpSendError(`SEPA request ${requestId} needs an approval the sandbox payer cannot give. It remains pending.`)
    }
    const id = challenge.id
    if (typeof id !== "string" || !id.trim() || challenge.allowed_attempts === 0) {
      throw new ObpSendError(`OBP did not return an answerable sandbox challenge for SEPA request ${requestId}.`)
    }
    return this.call("Answering the sandbox challenge", "POST", `${base}/${requestId}/challenge`, {
      id,
      answer: SANDBOX_OTP,
    })
  }

  private async maker() {
    if (!this.makerUserId) {
      const me = await this.call("Reading the signed-in user", "GET", `${API}/users/current`)
      this.makerUserId = String(me.user_id)
    }
    return this.makerUserId
  }
}

/** An adapter from the OBP_* settings, or undefined when they are not all set. */
export function obpBankFromEnv(route?: ObpBankConfig["route"]): ObpSepaBank | undefined {
  const token = process.env.OBP_DIRECT_LOGIN_TOKEN
  const bankId = process.env.OBP_BANK_ID
  const accountId = process.env.OBP_ACCOUNT_ID
  if (!token || !bankId || !accountId) return undefined
  const base = (process.env.OBP_BASE_URL ?? SANDBOX_URL).replace(/\/$/, "")
  return new ObpSepaBank({
    bankId,
    accountId,
    viewId: process.env.OBP_VIEW_ID ?? "owner",
    readViewId: process.env.OBP_READ_VIEW_ID ?? "owner",
    sandbox: base === SANDBOX_URL,
    route,
    request: async (method, path, body) => {
      const response = await fetch(base + path, {
        method,
        headers: { "Content-Type": "application/json", Authorization: `DirectLogin token="${token}"` },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(15000),
        cache: "no-store",
        redirect: "error",
      })
      const text = await response.text()
      try {
        return { status: response.status, json: JSON.parse(text) }
      } catch {
        return { status: response.status, json: text }
      }
    },
  })
}
