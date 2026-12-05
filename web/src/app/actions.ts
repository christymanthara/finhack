"use server"

import { revalidatePath } from "next/cache"
import { AI_BUYER, COLLEAGUE, UNKNOWN } from "@/lib/sentry"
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

export async function setSentry(formData: FormData) {
  guard.setSentry(formData.get("on") === "1", COLLEAGUE)
  refresh()
}

export async function submitAttack(formData: FormData) {
  const name = String(formData.get("supplier_name") ?? "").trim()
  const iban = String(formData.get("iban") ?? "").trim()
  if (name && iban) await guard.submit(UNKNOWN, name, iban)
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
  refresh()
}
