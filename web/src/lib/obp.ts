/**
 * Ask Open Bank Project whether an IBAN belongs to an account in the sandbox
 * (OBPv4.0.0-getAccountByAccountRouting). Observed answers on the sandbox:
 *   200                 the account exists and we can see it
 *   400 OBP-20019       the account exists but our user has no view on it
 *   404 OBP-30073       no account with this IBAN at any bank
 * Anything else (network error, login problem) is "unknown", not "no".
 */

import { compactIban } from "./iban"

export type IbanDirectory = {
  /** true: an account; false: no such account; null: could not tell. */
  exists(iban: string): Promise<boolean | null>
}

const QUERY_PATH = "/obp/v5.1.0/management/accounts/account-routing-query"

export function classifyObpAnswer(status: number, message: string) {
  if (status === 200) return true
  if (status === 400 && message.includes("OBP-20019")) return true
  if (status === 404 && message.includes("OBP-30073")) return false
  return null
}

export function obpIbanDirectory(
  post: (body: unknown) => Promise<{ status: number; message: string }>,
): IbanDirectory {
  return {
    async exists(iban) {
      const body = {
        account_routing: { scheme: "IBAN", address: compactIban(iban) },
      }
      try {
        const { status, message } = await post(body)
        return classifyObpAnswer(status, message)
      } catch {
        return null
      }
    },
  }
}

/** A directory built from OBP_BASE_URL and OBP_DIRECT_LOGIN_TOKEN, or undefined. */
export function directoryFromEnv(): IbanDirectory | undefined {
  const token = process.env.OBP_DIRECT_LOGIN_TOKEN
  if (!token) return undefined
  const base = (
    process.env.OBP_BASE_URL ?? "https://apisandbox.openbankproject.com"
  ).replace(/\/$/, "")
  return obpIbanDirectory(async (body) => {
    const response = await fetch(base + QUERY_PATH, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `DirectLogin token="${token}"`,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
    })
    return { status: response.status, message: await response.text() }
  })
}
