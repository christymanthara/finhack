/**
 * Client for the guard. The guard itself is sentry.py at the repo root, run by
 * `python demo.py`. This app is only a screen: it reads the state and sends
 * actions, so there is one set of decisions and one set of tests.
 */

const GUARD_URL = process.env.GUARD_API_URL ?? "http://127.0.0.1:8765"

export type ProofLine = {
  id: number
  sender: string
  supplierName: string
  ibanInMemory: string | null
  ibanOnRequest: string
  amount: number | null
  outcome: string
  reasons: string[]
  releaseAvailable: boolean
}

export type Hold = ProofLine & { callbackNumber: string | null }

export type GuardState = {
  scoreboard: { legitInvoicesPassed: number; attacksBlocked: number }
  sentryOn: boolean
  supplier: {
    name: string
    iban: string
    amount: number
    callbackNumber: string
  } | null
  attackerIban: string
  supplierName: string
  proof: ProofLine[]
  holds: Hold[]
  moneySent: { iban: string; amount: number }[]
}

/** The current state, or null when the guard is not running. */
export async function getState(): Promise<GuardState | null> {
  try {
    const response = await fetch(`${GUARD_URL}/api/state`, { cache: "no-store" })
    return response.ok ? ((await response.json()) as GuardState) : null
  } catch {
    return null
  }
}

/** Send one action to the guard. Failures are ignored; the page shows the state. */
export async function act(path: string, body: Record<string, unknown> = {}) {
  try {
    await fetch(`${GUARD_URL}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    })
  } catch {
    // The guard is not running; getState() will report it.
  }
}
