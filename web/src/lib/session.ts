"use client"

import { useSyncExternalStore } from "react"

// Demo-only session. Nothing here is real authentication: there is no
// backend, and a password is never stored, sent or logged.

export type Session = { company: string; email: string }

const SESSION_KEY = "sentry.session"
const ACCOUNTS_KEY = "sentry.accounts"
const EVENT = "sentry-session"

function read<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

function write(key: string, value: unknown) {
  try {
    if (value === null) window.localStorage.removeItem(key)
    else window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Private mode or blocked storage: the session lasts for this page only.
  }
}

let cachedRaw: string | null | undefined
let cached: Session | null = null

function snapshot(): Session | null {
  let raw: string | null = null
  try {
    raw = window.localStorage.getItem(SESSION_KEY)
  } catch {
    raw = null
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw
    cached = raw ? read<Session>(SESSION_KEY) : null
  }
  return cached
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange)
  window.addEventListener("storage", onChange)
  return () => {
    window.removeEventListener(EVENT, onChange)
    window.removeEventListener("storage", onChange)
  }
}

export function useSession() {
  return useSyncExternalStore(subscribe, snapshot, () => null)
}

function setSession(session: Session | null) {
  write(SESSION_KEY, session)
  window.dispatchEvent(new Event(EVENT))
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

export async function signUp(company: string, email: string) {
  await wait(700)
  const accounts = read<Record<string, string>>(ACCOUNTS_KEY) ?? {}
  accounts[email.toLowerCase()] = company
  write(ACCOUNTS_KEY, accounts)
  setSession({ company, email })
}

export async function logIn(email: string) {
  await wait(700)
  const accounts = read<Record<string, string>>(ACCOUNTS_KEY) ?? {}
  const company = accounts[email.toLowerCase()]
  if (!company) return "No demo account uses this email. Sign up first."
  setSession({ company, email })
  return null
}

export function logOut() {
  setSession(null)
}
