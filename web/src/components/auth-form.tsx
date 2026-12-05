"use client"

import { useRouter } from "next/navigation"
import { useState } from "react"
import { logInColleague } from "@/app/colleague-actions"

type Mode = "login" | "signup"
type Errors = Partial<Record<"company" | "email" | "password" | "form", string>>

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// Both forms are the colleague door (ADR 0011). The server checks the colleague
// password; these checks only save a round trip.
function validate(mode: Mode, data: FormData): Errors {
  const errors: Errors = {}
  const company = String(data.get("company") ?? "").trim()
  const email = String(data.get("email") ?? "").trim()
  const password = String(data.get("password") ?? "")
  if (mode === "signup" && company.length < 2)
    errors.company = "Enter your company name, at least 2 characters."
  if (!email) errors.email = "Enter your work email."
  else if (!EMAIL.test(email)) errors.email = "Enter an email like name@company.com."
  if (!password) errors.password = "Enter the colleague password."
  return errors
}

export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter()
  const [errors, setErrors] = useState<Errors>({})
  const [busy, setBusy] = useState(false)
  const signup = mode === "signup"

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const found = validate(mode, data)
    setErrors(found)
    if (Object.keys(found).length > 0) return
    setBusy(true)
    let problem: string | null
    try {
      problem = await logInColleague({
        email: String(data.get("email")).trim(),
        password: String(data.get("password")),
        company: signup ? String(data.get("company")).trim() : undefined,
      })
    } catch {
      problem = "Could not reach the server. Try again."
    }
    if (problem) {
      setErrors({ form: problem })
      setBusy(false)
      return
    }
    router.push("/demo")
    router.refresh()
  }

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-5">
      {signup ? (
        <Field
          id="company"
          label="Company name"
          autoComplete="organization"
          error={errors.company}
        />
      ) : null}
      <Field
        id="email"
        label="Work email"
        type="email"
        autoComplete="email"
        error={errors.email}
      />
      <Field
        id="password"
        label="Colleague password"
        type="password"
        autoComplete="current-password"
        error={errors.password}
        hint="Printed in the terminal running Sentry, or set with COLLEAGUE_PASSWORD."
      />
      {errors.form ? (
        <p role="alert" className="text-sm text-error">
          {errors.form}
        </p>
      ) : null}
      <button type="submit" className="btn mt-1" aria-busy={busy} disabled={busy}>
        {busy ? (signup ? "Creating account…" : "Logging in…") : signup ? "Create account" : "Log in"}
      </button>
    </form>
  )
}

function Field({
  id,
  label,
  type = "text",
  autoComplete,
  error,
  hint,
}: {
  id: string
  label: string
  type?: string
  autoComplete?: string
  error?: string
  hint?: string
}) {
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-medium text-ink-2">
        {label}
      </label>
      <input
        id={id}
        name={id}
        type={type}
        autoComplete={autoComplete}
        className="field"
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
      />
      {error ? (
        <p id={`${id}-error`} className="text-sm text-error">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-sm text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  )
}
