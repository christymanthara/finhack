"use server"

import { revalidatePath } from "next/cache"
import { bankById } from "@/lib/banks"
import { NORDIC, SCAM_IBANS, balanceOf, guard, obpCompany, openGuard, visitors } from "@/lib/demo"
import { runRequest, visitRequest, type VisitKind, type VisitVerdict } from "@/lib/visit"

export type VisitorView = {
  id: string
  label: string
  iban: string
  balance: number
  inObp: boolean
}

export type OpenResult = { ok: true; account: VisitorView } | { ok: false; error: string }

async function view(id: string): Promise<VisitorView | null> {
  const account = visitors.get(id)
  if (!account) return null
  // the sandbox's own balance when OBP is connected, else what the demo sent
  const real = account.inObp ? await obpCompany?.accountBalance(account.bankId, account.id) : null
  return {
    id: account.id,
    label: account.label,
    iban: account.iban,
    balance: real ?? balanceOf(account.iban),
    inObp: account.inObp,
  }
}

/** First scan opens an account; a later scan with the saved id returns to it. */
export async function openVisitorAccount(bankId: string, storedId: string | null): Promise<OpenResult> {
  if (!bankById(bankId)) return { ok: false, error: "This bank is not part of the demo." }
  try {
    const account = await visitors.visit(bankId, storedId)
    revalidatePath("/demo")
    return { ok: true, account: (await view(account.id))! }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Could not open an account." }
  }
}

export type RequestResult =
  | { ok: true; verdict: VisitVerdict; account: VisitorView; memoryIban: string }
  | { ok: false; error: string }

export async function requestPayment(
  bankId: string,
  accountId: string,
  kind: VisitKind,
  typed?: { name: string; iban: string },
): Promise<RequestResult> {
  const bank = bankById(bankId)
  const account = visitors.get(accountId)
  const memory = guard.supplier(NORDIC)
  if (!bank || !account || account.bankId !== bankId) {
    return { ok: false, error: "Scan the code again to open your account." }
  }
  if (!memory) return { ok: false, error: "Supplier memory has no Nordic Paper." }
  const request = visitRequest(kind, account, memory, SCAM_IBANS[0], typed)
  if (!request) return { ok: false, error: "Type a supplier name and an IBAN." }
  let verdict
  try {
    verdict = await runRequest(bank.sentry ? guard : openGuard, request)
  } catch (error) {
    // Open Bank Project refused or could not be reached: nothing was recorded as sent
    return { ok: false, error: error instanceof Error ? error.message : "The payment could not be sent." }
  }
  if (!verdict) return { ok: false, error: "The guard gave no answer." }
  revalidatePath("/demo")
  return { ok: true, verdict, account: (await view(account.id))!, memoryIban: memory.iban }
}
