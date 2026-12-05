/**
 * What the attack form accepts (ADR 0008). Anyone on the network can post to
 * it, so every value is checked before the guard sees it.
 */

export const NAME_MAX = 80
export const MESSAGE_MAX = 280

export type AttackProblem = {
  ok: false
  field: "supplier_name" | "message" | "form"
  error: string
}

/** What the attack form is told back: the proof line it made, or why not. */
export type AttackReply = { ok: true; line: string; message: string } | AttackProblem

// control characters, and the invisible ones such as zero width and text direction
const HIDDEN_IN_NAME = /[\p{Cc}\p{Cf}]/u
// a message keeps its line breaks and tabs, and emoji keep their joiners
const HIDDEN_IN_MESSAGE = /(?![\n\t])\p{Cc}/u

function problem(field: AttackProblem["field"], error: string): AttackProblem {
  return { ok: false, field, error }
}

export function readAttack(
  data: FormData,
): { ok: true; supplierName: string; message: string } | AttackProblem {
  const name = data.get("supplier_name")
  const supplierName = typeof name === "string" ? name.trim() : ""
  if (!supplierName) return problem("supplier_name", "Enter the supplier name.")
  if (supplierName.length > NAME_MAX) {
    return problem("supplier_name", `Use ${NAME_MAX} characters or fewer for the supplier name.`)
  }
  if (HIDDEN_IN_NAME.test(supplierName)) {
    return problem("supplier_name", "The supplier name has hidden characters. Type it again.")
  }

  const words = data.get("message") ?? ""
  if (typeof words !== "string") return problem("message", "The message must be text.")
  // a browser posts a line break as two characters, but counts it as one
  const message = words.replace(/\r\n?/g, "\n").trim()
  if (message.length > MESSAGE_MAX) {
    return problem("message", `Use ${MESSAGE_MAX} characters or fewer for the message.`)
  }
  if (HIDDEN_IN_MESSAGE.test(message)) {
    return problem("message", "The message has hidden characters. Type it again.")
  }
  return { ok: true, supplierName, message }
}
