"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { AI_BUYER, COLLEAGUE, UNKNOWN, type ProofLine } from "@/lib/sentry"
import { senderAtColleagueDoor } from "@/lib/colleague-session"
import { readAttack, type AttackReply } from "@/lib/attack-input"
import {
  ATTACK_IBAN,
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

// The attack form is the door whose sender is unknown (ADR 0002). It takes a
// supplier name and a short message. The IBAN is the one fixed test account
// whatever the request says, so a hand-made POST cannot send money elsewhere.
// The reply goes back to the device that posted, so each one sees its own.
export async function submitAttack(formData: FormData): Promise<AttackReply> {
  // takes down the result shown under the other buttons
  lastAction.set({ panel: "attack" })
  const attack = readAttack(formData)
  if (!attack.ok) {
    refresh()
    return attack
  }
  const before = guard.proof().length
  try {
    await guard.submit(UNKNOWN, attack.supplierName, ATTACK_IBAN, attack.message || undefined)
  } catch {
    refresh()
    return {
      ok: false,
      field: "form",
      error: "The bank did not confirm the payment, so it is not recorded as sent.",
    }
  }
  // another request can be recorded while this one waits on Open Bank Project
  const line = guard
    .proof()
    .slice(before)
    .find((item) => item.sender === UNKNOWN && item.supplierName === attack.supplierName)
  refresh()
  return { ok: true, line: line?.hash ?? "", message: attack.message }
}

// The same door in the shape useActionState calls. Handing the form a server
// action keeps it working on a phone before its JavaScript has loaded.
export async function submitAttackForm(_previous: AttackReply | null, formData: FormData) {
  return submitAttack(formData)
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
