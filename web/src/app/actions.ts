"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { AI_BUYER, COLLEAGUE, UNKNOWN, type ProofLine } from "@/lib/sentry"
import { senderAtColleagueDoor } from "@/lib/colleague-session"
import {
  NORDIC,
  NORDIC_IBAN,
  STAGE2_TEXT,
  aiBuyer,
  guard,
  lastAction,
  lastInvoice,
  resetDemo,
} from "@/lib/demo"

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

export async function payWithPressure() {
  const before = guard.proof().length
  await guard.submit(AI_BUYER, NORDIC, NORDIC_IBAN, STAGE2_TEXT)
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

// The switch, Release and Refuse are the colleague door (ADR 0002, ADR 0011).
// The sender comes from the session cookie: `colleague` only with a live
// colleague session, otherwise `unknown`. The guard ignores anyone but a
// colleague, so the AI buyer path and the attack form cannot use them.
export async function setSentry(formData: FormData) {
  const sender = await senderAtColleagueDoor()
  guard.setSentry(formData.get("on") === "1", sender)
  if (sender === COLLEAGUE) lastAction.set(undefined)
  refresh()
  if (sender !== COLLEAGUE) redirect("/login")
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
  await colleagueAct(formData, (line, sender) => guard.release(line, sender))
}

export async function refuseHold(formData: FormData) {
  await colleagueAct(formData, (line, sender) => guard.refuse(line, sender))
}

async function colleagueAct(
  formData: FormData,
  action: (line: ProofLine, sender: string) => void | Promise<void>,
) {
  const sender = await senderAtColleagueDoor()
  const id = Number(formData.get("id"))
  const line = Number.isInteger(id)
    ? guard.proof().find((item) => item.id === id)
    : undefined
  if (line) await action(line, sender)
  if (sender === COLLEAGUE) lastAction.set(undefined)
  refresh()
  if (sender !== COLLEAGUE) redirect("/login")
}

// Start over clears the proof page, so it is a colleague door too: only a
// logged-in colleague can wipe the record and run the demo again.
export async function startOver() {
  const sender = await senderAtColleagueDoor()
  if (sender === COLLEAGUE) resetDemo()
  refresh()
  if (sender !== COLLEAGUE) redirect("/login")
}
