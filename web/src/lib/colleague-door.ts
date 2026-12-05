/**
 * The colleague door (ADR 0002, ADR 0011). A colleague is a logged-in person at
 * the company (GLOSSARY.md). Logging in with the colleague password starts a
 * session. A request that carries a live session token has sender `colleague`;
 * any other request at this door has sender `unknown`, so the guard refuses it.
 *
 * Sessions live in this server process, like the guard and the ledger in
 * demo.ts: a restart ends every session. No password is stored in a cookie.
 */
import { createHash, randomBytes, timingSafeEqual } from "node:crypto"
import { COLLEAGUE, UNKNOWN } from "./sentry"

export type Colleague = { email: string; company: string | null }

export const SESSION_SECONDS = 12 * 60 * 60

export const WRONG_PASSWORD = "That is not the colleague password."
export const BAD_EMAIL = "Enter an email like name@company.com."

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

type Session = Colleague & { expiresAt: number }

export class ColleagueDoor {
  private readonly password: string
  private readonly now: () => number
  private readonly sessions = new Map<string, Session>()
  private readonly companies = new Map<string, string>()

  constructor(password: string, now: () => number = Date.now) {
    if (!password) throw new Error("The colleague door needs a password")
    this.password = password
    this.now = now
  }

  /** Starts a session when the password is the colleague password. */
  logIn(
    email: string,
    password: string,
    company?: string,
  ): { token: string } | { error: string } {
    const address = email.trim().toLowerCase()
    if (address.length > 254 || !EMAIL.test(address)) return { error: BAD_EMAIL }
    if (!samePassword(password, this.password)) return { error: WRONG_PASSWORD }
    const name = company?.trim().slice(0, 80)
    if (name) this.companies.set(address, name)
    const token = randomBytes(32).toString("base64url")
    this.sessions.set(token, {
      email: address,
      company: this.companies.get(address) ?? null,
      expiresAt: this.now() + SESSION_SECONDS * 1000,
    })
    return { token }
  }

  /** The colleague behind a session token, or null for no, a forged or an ended session. */
  colleague(token: string | undefined): Colleague | null {
    if (!token) return null
    const session = this.sessions.get(token)
    if (!session) return null
    if (session.expiresAt <= this.now()) {
      this.sessions.delete(token)
      return null
    }
    return { email: session.email, company: session.company }
  }

  /** The sender of a request at this door. */
  sender(token: string | undefined): typeof COLLEAGUE | typeof UNKNOWN {
    return this.colleague(token) ? COLLEAGUE : UNKNOWN
  }

  logOut(token: string | undefined) {
    if (token) this.sessions.delete(token)
  }
}

/**
 * COLLEAGUE_PASSWORD when it is set. Otherwise a new random password for this
 * server process, which the caller prints where the server was started.
 */
export function colleaguePassword(env: string | undefined = process.env.COLLEAGUE_PASSWORD) {
  const chosen = env?.trim()
  if (chosen) return { password: chosen, generated: false }
  return { password: randomPassword(), generated: true }
}

// 32 letters and digits without 0, 1, l and o, so a byte maps without bias.
const ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789"

function randomPassword() {
  const chars = [...randomBytes(12)].map((byte) => ALPHABET[byte & 31])
  return [0, 4, 8].map((start) => chars.slice(start, start + 4).join("")).join("-")
}

function samePassword(given: string, expected: string) {
  const a = createHash("sha256").update(given).digest()
  const b = createHash("sha256").update(expected).digest()
  return timingSafeEqual(a, b)
}
