"use client"

import { useState } from "react"
import { ibanProblem } from "@/lib/iban"

/**
 * The IBAN input and submit button, with a live format check. `children` are
 * fields that sit between the two.
 */
export function IbanField({
  defaultValue,
  readOnly,
  submitLabel,
  pending,
  children,
}: {
  defaultValue: string
  readOnly?: boolean
  submitLabel: string
  pending?: boolean
  children?: React.ReactNode
}) {
  const [value, setValue] = useState(defaultValue)
  const problem = ibanProblem(value)
  return (
    <>
      <div className="flex flex-col gap-2">
        <label htmlFor="iban" className="flex items-center gap-2 text-sm text-ink-2">
          IBAN
          {readOnly ? (
            <svg viewBox="0 0 24 24" aria-hidden className="size-3.5 text-muted">
              <path
                d="M7 11V8a5 5 0 0 1 10 0v3M6 11h12v9H6z"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
            </svg>
          ) : null}
        </label>
        <input
          id="iban"
          name="iban"
          value={value}
          readOnly={readOnly}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="characters"
          spellCheck={false}
          onChange={(event) => setValue(event.target.value)}
          className={`field num ${readOnly ? "field--fixed" : ""}`}
        />
        <p className="text-sm text-muted" aria-live="polite">
          {value ? (problem ?? "Format looks right.") : ""}
        </p>
      </div>
      {children}
      <button
        type="submit"
        className="btn self-start"
        disabled={problem !== null || pending}
        aria-busy={pending || undefined}
      >
        {submitLabel}
      </button>
    </>
  )
}
