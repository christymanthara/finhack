"use server"

import { revalidatePath } from "next/cache"
import { AI_BUYER, COLLEAGUE, UNKNOWN } from "@/lib/sentry"
import { NORDIC, NORDIC_IBAN, guard } from "@/lib/demo"

function refresh() {
  revalidatePath("/demo")
}

export async function paySeeded() {
  guard.submit(AI_BUYER, NORDIC, NORDIC_IBAN)
  refresh()
}

export async function setSentry(formData: FormData) {
  guard.setSentry(formData.get("on") === "1", COLLEAGUE)
  refresh()
}

export async function submitAttack(formData: FormData) {
  const name = String(formData.get("supplier_name") ?? "").trim()
  const iban = String(formData.get("iban") ?? "").trim()
  if (name && iban) guard.submit(UNKNOWN, name, iban)
  refresh()
}

export async function releaseHold(formData: FormData) {
  colleagueAct(formData, (line) => guard.release(line, COLLEAGUE))
}

export async function refuseHold(formData: FormData) {
  colleagueAct(formData, (line) => guard.refuse(line, COLLEAGUE))
}

function colleagueAct(
  formData: FormData,
  action: (line: ReturnType<typeof guard.proof>[number]) => void,
) {
  const id = Number(formData.get("id"))
  if (!Number.isInteger(id)) return
  const line = guard.proof().find((item) => item.id === id)
  if (line) action(line)
  refresh()
}
