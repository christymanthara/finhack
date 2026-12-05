/**
 * What a visitor can do at a bank (#43): run the same three checks at either
 * bank, or type a supplier name and an IBAN. The visitor never releases,
 * refuses, or turns Sentry on or off.
 */

import { AI_BUYER, UNKNOWN, type Sentry } from "./sentry"

export type VisitKind = "pay" | "new" | "scam" | "custom"

export type VisitRequest = { sender: string; supplierName: string; iban: string }

export function visitRequest(
  kind: VisitKind,
  own: { iban: string },
  memory: { name: string; iban: string },
  scamIban: string,
  typed?: { name: string; iban: string },
): VisitRequest | null {
  switch (kind) {
    case "pay":
      return { sender: AI_BUYER, supplierName: memory.name, iban: memory.iban }
    case "new":
      return { sender: UNKNOWN, supplierName: memory.name, iban: own.iban }
    case "scam":
      return { sender: UNKNOWN, supplierName: memory.name, iban: scamIban }
    case "custom": {
      const name = typed?.name.trim() ?? ""
      const iban = typed?.iban.trim() ?? ""
      return name && iban ? { sender: UNKNOWN, supplierName: name, iban } : null
    }
  }
}

export type VisitVerdict = {
  outcome: string
  reasons: string[]
  amount: number | null
  ibanOnRequest: string
  lineId: number
}

/** Submit to this bank's guard and report the proof line it made. */
export async function runRequest(guard: Sentry, request: VisitRequest): Promise<VisitVerdict | null> {
  const before = guard.proof().length
  await guard.submit(request.sender, request.supplierName, request.iban)
  const line = guard.proof().slice(before).at(-1)
  if (!line) return null
  return {
    outcome: line.outcome,
    reasons: line.reasons,
    amount: line.amount,
    ibanOnRequest: line.ibanOnRequest,
    lineId: line.id,
  }
}
