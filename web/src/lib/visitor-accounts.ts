/**
 * The accounts a scan opens (#43). The first scan of a bank's code on a phone
 * opens one account; the phone remembers its id and a later scan returns to it.
 * The opening balance is EUR 0, the only amount Open Bank Project accepts when
 * an account is created.
 */

import { PRODUCT_CODE, bankById, randomGermanIban, randomLabel } from "./banks"

export type VisitorAccount = {
  id: string
  bankId: string
  label: string
  productCode: string
  iban: string
  openedAt: string
  /** true when the account exists on the Open Bank Project sandbox, false when only held here. */
  inObp: boolean
}

export type AccountOpener = {
  open(account: Omit<VisitorAccount, "inObp">): Promise<void>
}

/** Where the sandbox serves Create Account (PUT), overridable with OBP_ACCOUNT_API. */
const DEFAULT_ACCOUNT_API = "/obp/v7.0.0"

export function obpAccountOpener(
  request: (method: string, path: string, body: unknown) => Promise<{ status: number; text: string }>,
  api = DEFAULT_ACCOUNT_API,
): AccountOpener {
  return {
    async open(account) {
      const { status, text } = await request(
        "PUT",
        `${api}/banks/${account.bankId}/accounts/${account.id}`,
        {
          label: account.label,
          product_code: account.productCode,
          balance: { currency: "EUR", amount: "0" },
          branch_id: "",
          account_routings: [{ scheme: "IBAN", address: account.iban }],
        },
      )
      if (status !== 200 && status !== 201) {
        throw new Error(`Open Bank Project did not open the account (${status}): ${text.slice(0, 200)}`)
      }
    },
  }
}

/** An opener built from OBP_DIRECT_LOGIN_TOKEN, or undefined when there is no login. */
export function accountOpenerFromEnv(): AccountOpener | undefined {
  const token = process.env.OBP_DIRECT_LOGIN_TOKEN
  if (!token) return undefined
  const base = (process.env.OBP_BASE_URL ?? "https://apisandbox.openbankproject.com").replace(/\/$/, "")
  return obpAccountOpener(async (method, path, body) => {
    const response = await fetch(base + path, {
      method,
      headers: { "Content-Type": "application/json", Authorization: `DirectLogin token="${token}"` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
      cache: "no-store",
    })
    return { status: response.status, text: await response.text() }
  }, process.env.OBP_ACCOUNT_API ?? DEFAULT_ACCOUNT_API)
}

export class VisitorAccounts {
  private readonly byId = new Map<string, VisitorAccount>()
  private readonly opener?: AccountOpener

  constructor(opener?: AccountOpener) {
    this.opener = opener
  }

  /** The account for a phone: the one it already has at this bank, else a new one. */
  async visit(bankId: string, storedId?: string | null): Promise<VisitorAccount> {
    if (!bankById(bankId)) throw new Error("Unknown bank")
    const existing = storedId ? this.byId.get(storedId) : undefined
    if (existing && existing.bankId === bankId) return existing
    const account = {
      id: `visitor-${crypto.randomUUID()}`,
      bankId,
      label: randomLabel(),
      productCode: PRODUCT_CODE,
      iban: randomGermanIban(),
      openedAt: new Date().toISOString(),
    }
    if (this.opener) await this.opener.open(account)
    const saved = { ...account, inObp: this.opener !== undefined }
    this.byId.set(saved.id, saved)
    return saved
  }

  get(id: string) {
    return this.byId.get(id)
  }

  byIban(iban: string) {
    const wanted = iban.replace(/\s+/g, "").toUpperCase()
    return [...this.byId.values()].find((account) => account.iban === wanted)
  }

  at(bankId: string) {
    return [...this.byId.values()].filter((account) => account.bankId === bankId)
  }

  clear() {
    this.byId.clear()
  }
}
