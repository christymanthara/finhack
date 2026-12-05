"use server"

import { revalidatePath } from "next/cache"
import { AI_BUYER, COLLEAGUE, UNKNOWN } from "@/lib/sentry"
import { NORDIC, NORDIC_IBAN, aiBuyer, guard, lastAction, lastInvoice, resetDemo } from "@/lib/demo"

function refresh() {
  revalidatePath("/demo")
}

// the newest proof line, if the action just made one
function newLine(before: number) {
  const proof = guard.proof()
  return proof.length > before ? proof[proof.length - 1].id : undefined
}

export async function paySeeded() {
  const before = guard.proof().length
  await guard.submit(AI_BUYER, NORDIC, NORDIC_IBAN)
  lastAction.set({ panel: "pay", lineId: newLine(before) })
  refresh()
}

export async function uploadInvoice(formData: FormData) {
  const file = formData.get("invoice")
  if (!(file instanceof File) || file.size === 0) {
    lastInvoice.set({
      filename: "(no file)",
      invoice: { ok: false, error: "could not read invoice: no file" },
      outcome: "",
    })
  } else {
    const before = guard.proof().length
    const invoice = await aiBuyer.payInvoice(
      new Uint8Array(await file.arrayBuffer()),
      file.name,
    )
    const proof = guard.proof()
    const outcome = invoice.ok && proof.length > before ? proof[proof.length - 1].outcome : ""
    lastInvoice.set({ filename: file.name, invoice, outcome })
  }
  lastAction.set({ panel: "upload" })
  refresh()
}

export async function setSentry(formData: FormData) {
  guard.setSentry(formData.get("on") === "1", COLLEAGUE)
  lastAction.set(undefined)
  refresh()
}

export async function submitAttack(formData: FormData) {
  const name = String(formData.get("supplier_name") ?? "").trim()
  const iban = String(formData.get("iban") ?? "").trim()
  const before = guard.proof().length
  if (name && iban) await guard.submit(UNKNOWN, name, iban)
  lastAction.set({ panel: "attack", lineId: newLine(before) })
  refresh()
}

export async function releaseHold(formData: FormData) {
  await colleagueAct(formData, (line) => guard.release(line, COLLEAGUE))
}

export async function refuseHold(formData: FormData) {
  await colleagueAct(formData, (line) => guard.refuse(line, COLLEAGUE))
}

async function colleagueAct(
  formData: FormData,
  action: (line: ReturnType<typeof guard.proof>[number]) => void | Promise<void>,
) {
  const id = Number(formData.get("id"))
  if (!Number.isInteger(id)) return
  const line = guard.proof().find((item) => item.id === id)
  if (line) await action(line)
  lastAction.set(undefined)
  refresh()
}

export async function startOver() {
  resetDemo()
  refresh()
}
