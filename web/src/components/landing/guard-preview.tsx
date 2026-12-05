"use client"

import { useState } from "react"

type Decision = "open" | "approved" | "blocked"

const checks = [
  { label: "Supplier name", value: "Matches memory", ok: true },
  { label: "IBAN", value: "Changed since last payment", ok: false },
  { label: "Sender", value: "Unknown", ok: false },
  { label: "Scam list", value: "Not listed", ok: true },
]

function group(iban: string) {
  return iban.replace(/(.{4})/g, "$1 ").trim()
}

export function GuardPreview({
  supplier,
  ibanOnFile,
  ibanOnInvoice,
  callback,
}: {
  supplier: string
  ibanOnFile: string
  ibanOnInvoice: string
  callback: string
}) {
  const [decision, setDecision] = useState<Decision>("open")

  return (
    <section aria-label="Guard preview" className="glass w-full max-w-[480px] p-6 text-ink">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
            Incoming invoice
            <span className="rounded-[var(--radius-pill)] border border-accent-2/40 px-2 py-0.5 text-xs font-medium text-accent-2">
              Unknown sender
            </span>
          </p>
          <p className="mt-1 font-display text-2xl font-medium">{supplier}</p>
        </div>
        <p className="num font-display text-2xl font-medium">
          €1,000<span className="text-muted">.00</span>
        </p>
      </div>

      <dl className="mt-5 grid gap-2 text-sm">
        <div className="flex justify-between gap-4 rounded-[var(--radius-inner)] bg-light/5 px-3 py-2">
          <dt className="shrink-0 whitespace-nowrap text-muted">On file</dt>
          <dd className="num text-right text-xs sm:text-sm">{group(ibanOnFile)}</dd>
        </div>
        <div className="flex justify-between gap-4 rounded-[var(--radius-inner)] bg-light/5 px-3 py-2">
          <dt className="shrink-0 whitespace-nowrap text-muted">On invoice</dt>
          <dd className="num text-right text-xs text-accent-2 sm:text-sm">{group(ibanOnInvoice)}</dd>
        </div>
      </dl>

      <ul className="mt-5 divide-y divide-light/7 border-y border-light/7 text-sm">
        {checks.map((check, i) => (
          <li
            key={check.label}
            className="rise flex items-center justify-between gap-4 py-2.5"
            style={{ animationDelay: `${250 + i * 140}ms` }}
          >
            <span className="text-ink-2">{check.label}</span>
            <span className={`flex items-center gap-2 ${check.ok ? "text-ink-2" : "text-accent-2"}`}>
              <svg viewBox="0 0 16 16" aria-hidden className="size-4">
                {check.ok ? (
                  <path d="m3.5 8.5 3 3 6-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                ) : (
                  <path d="M8 3.5v5.5M8 12.2v.3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                )}
              </svg>
              {check.value}
            </span>
          </li>
        ))}
      </ul>

      <div aria-live="polite" className="mt-5">
        {decision === "open" ? (
          <>
            <p className="flex items-center gap-2 text-sm">
              <span className="breathe inline-block size-2 rounded-full bg-accent-2" aria-hidden />
              <span>
                <span className="font-medium text-accent-2">Held.</span>{" "}
                <span className="text-ink-2">Call {callback} from the contract first.</span>
              </span>
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" className="btn btn--sm flex-1" onClick={() => setDecision("blocked")}>
                Block payment
              </button>
              <button type="button" className="btn btn--ghost btn--sm flex-1" onClick={() => setDecision("approved")}>
                Release after call
              </button>
            </div>
          </>
        ) : (
          <div className="flex items-center justify-between gap-4">
            <p className="text-sm text-ink-2">
              {decision === "approved"
                ? "Released after the call. €1,000 goes to the new IBAN."
                : "Blocked. Nothing was paid."}
            </p>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => setDecision("open")}>
              Replay
            </button>
          </div>
        )}
      </div>
    </section>
  )
}
