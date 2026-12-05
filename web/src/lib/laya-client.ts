import type { Stage2 } from "./sentry"

/**
 * Stage 2 (#18). The TypeScript guard cannot import the model, so it asks the local
 * Python process (`python laya_server.py` at the repo root). Only the words are sent.
 * A refused connection, a timeout, or any non-200 answer throws, and the guard holds.
 */
const LAYA_URL = process.env.LAYA_URL ?? "http://127.0.0.1:8766"
const TIMEOUT_MS = 60_000 // the first call loads the checkpoint

export function layaFromEnv(): Stage2 {
  return {
    async check(text) {
      const response = await fetch(`${LAYA_URL}/check`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      })
      if (!response.ok) throw new Error(`Laya answered ${response.status}`)
      const answer = await response.json()
      if (typeof answer.hold !== "boolean" || typeof answer.reason !== "string") {
        throw new Error("Laya answered in an unknown shape")
      }
      return { hold: answer.hold, reason: answer.reason }
    },
  }
}
