"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { AI_BUYER, COLLEAGUE, UNKNOWN, type ProofLine } from "@/lib/sentry"
import { senderAtColleagueDoor } from "@/lib/colleague-session"
import { NORDIC, NORDIC_IBAN, STAGE2_TEXT, aiBuyer, guard, lastInvoice } from "@/lib/demo"

function refresh() {
  revalidatePath("/demo")
}

export async function paySeeded() {
  await guard.submit(AI_BUYER, NORDIC, NORDIC_IBAN)
  refresh()
}

export async function payWithPressure() {
  await guard.submit(AI_BUYER, NORDIC, NORDIC_IBAN, STAGE2_TEXT)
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
  refresh()
}

// The switch, Release and Refuse are the colleague door (ADR 0002, ADR 0011).
// The sender comes from the session cookie: `colleague` only with a live
// colleague session, otherwise `unknown`. The guard ignores anyone but a
// colleague, so the AI buyer path and the attack form cannot use them.
export async function setSentry(formData: FormData) {
  const sender = await senderAtColleagueDoor()
  guard.setSentry(formData.get("on") === "1", sender)
  refresh()
  if (sender !== COLLEAGUE) redirect("/login")
}

export async function submitAttack(formData: FormData) {
  const name = String(formData.get("supplier_name") ?? "").trim()
  const iban = String(formData.get("iban") ?? "").trim()
  if (name && iban) await guard.submit(UNKNOWN, name, iban)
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
  refresh()
  if (sender !== COLLEAGUE) redirect("/login")
}
