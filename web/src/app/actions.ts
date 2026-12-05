"use server"

import { revalidatePath } from "next/cache"
import { act } from "@/lib/guard"

async function send(path: string, body: Record<string, unknown> = {}) {
  await act(path, body)
  revalidatePath("/")
}

export async function paySeeded() {
  await send("/api/pay")
}

export async function setSentry(formData: FormData) {
  await send("/api/sentry", { on: formData.get("on") === "1" })
}

export async function submitAttack(formData: FormData) {
  const name = String(formData.get("supplier_name") ?? "").trim()
  const iban = String(formData.get("iban") ?? "").trim()
  if (name && iban) await send("/api/attack", { supplier_name: name, iban })
}

export async function releaseHold(formData: FormData) {
  await send("/api/release", { id: Number(formData.get("id")) })
}

export async function refuseHold(formData: FormData) {
  await send("/api/refuse", { id: Number(formData.get("id")) })
}
