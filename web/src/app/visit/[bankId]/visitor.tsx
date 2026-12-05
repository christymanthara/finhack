"use client"

import { useEffect, useState, useTransition } from "react"
import { formatEuro, groupIban } from "@/lib/format"
import { ibanProblem } from "@/lib/iban"
import { outcomes } from "@/lib/outcomes"
import type { RoomBank } from "@/lib/banks"
import type { VisitKind, VisitVerdict } from "@/lib/visit"
import {
  openVisitorAccount,
  requestPayment,
  type VisitorView,
} from "./actions"

const storageKey = (bankId: string) => `sentry-visit:${bankId}`

export function Visitor({
  bank,
  supplier,
  memoryIban,
  scamIban,
  sentryOn,
}: {
  bank: RoomBank
  supplier: string
  memoryIban: string
  scamIban: string
  sentryOn: boolean
}) {
  const [account, setAccount] = useState<VisitorView | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [verdict, setVerdict] = useState<(VisitVerdict & { kind: string }) | null>(null)
  const [pending, startTransition] = useTransition()
  const [typedName, setTypedName] = useState(supplier)
  const [typedIban, setTypedIban] = useState("")

  // The phone keeps its account id, so a second scan returns to the same account.
  useEffect(() => {
    let saved: string | null = null
    try {
      saved = localStorage.getItem(storageKey(bank.id))
    } catch {}
    openVisitorAccount(bank.id, saved).then((result) => {
      if (!result.ok) return setError(result.error)
      try {
        localStorage.setItem(storageKey(bank.id), result.account.id)
      } catch {}
      setAccount(result.account)
    })
  }, [bank.id])

  function run(kind: VisitKind, label: string) {
    if (!account) return
    setError(null)
    startTransition(async () => {
      const result = await requestPayment(
        bank.id,
        account.id,
        kind,
        kind === "custom" ? { name: typedName, iban: typedIban } : undefined,
      )
      if (!result.ok) return setError(result.error)
      setAccount(result.account)
      setVerdict({ ...result.verdict, kind: label })
    })
  }

  const typedProblem = typedIban.trim() ? ibanProblem(typedIban) : null

  return (
    <>
      <header className="flex flex-col gap-3">
        <span className={`status-pill w-fit ${sentryOn ? "status-pill--on" : "status-pill--off"}`}>
          <span className="status-pill__dot" aria-hidden />
          {sentryOn ? "Sentry on" : "Sentry off"}
        </span>
        <h1 className="text-[clamp(1.75rem,6vw,2.5rem)]">{bank.name}</h1>
        <p className="text-ink-2">
          {sentryOn
            ? "This bank has the guard. A payment request is checked before any money moves."
            : "This bank has no guard. A payment request is sent as asked."}
        </p>
      </header>

      <section aria-labelledby="account" className="panel flex flex-col gap-3">
        <h2 id="account" className="text-xl">Your account</h2>
        {account ? (
          <dl className="grid gap-3">
            <div className="flex flex-col gap-1">
              <dt className="text-sm text-muted">Label</dt>
              <dd>{account.label}</dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-sm text-muted">IBAN</dt>
              <dd className="num break-all">{groupIban(account.iban)}</dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-sm text-muted">Balance</dt>
              <dd className="num">{formatEuro(account.balance)}</dd>
            </div>
            {!account.inObp ? (
              <p className="text-sm text-muted">
                Held by the demo only: no Open Bank Project login is set on this laptop.
              </p>
            ) : null}
          </dl>
        ) : error ? (
          <p role="alert" className="text-error">{error}</p>
        ) : (
          <p className="text-muted">Opening your account.</p>
        )}
      </section>

      <section aria-labelledby="checks" className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 id="checks" className="text-xl">Try a payment</h2>
          <p className="text-muted">
            Supplier: <span className="text-ink">{supplier}</span>. You cannot release, refuse or
            switch Sentry. Only a colleague can.
          </p>
        </div>

        <Check
          title="The AI buyer pays the usual IBAN"
          iban={memoryIban}
          label="Pay Nordic Paper"
          disabled={!account || pending}
          onRun={() => run("pay", "The AI buyer pays the usual IBAN")}
        />
        <Check
          title="Unknown sender, your new account"
          iban={account?.iban ?? ""}
          label="Send my IBAN as the new bank"
          disabled={!account || pending}
          onRun={() => run("new", "Unknown sender, your new account")}
        />
        <Check
          title="Unknown sender, the scam-list IBAN"
          iban={scamIban}
          label="Send the scam-list IBAN"
          disabled={!account || pending}
          onRun={() => run("scam", "Unknown sender, the scam-list IBAN")}
        />

        <form
          className="panel flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            run("custom", "Your own request")
          }}
        >
          <h3 className="font-body text-base font-medium">Or type your own</h3>
          <label htmlFor="name" className="text-sm text-ink-2">Supplier name</label>
          <input
            id="name"
            value={typedName}
            onChange={(event) => setTypedName(event.target.value)}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            className="field"
          />
          <label htmlFor="typed-iban" className="text-sm text-ink-2">IBAN</label>
          <input
            id="typed-iban"
            value={typedIban}
            onChange={(event) => setTypedIban(event.target.value)}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            className="field num"
          />
          {typedProblem ? <p className="text-sm text-error">{typedProblem}</p> : null}
          <button type="submit" className="btn self-start" disabled={!account || pending || !typedIban.trim()}>
            Send request
          </button>
        </form>
      </section>

      {error && account ? <p role="alert" className="text-error">{error}</p> : null}

      {verdict ? (
        <section aria-labelledby="verdict" role="status" className="panel flex flex-col gap-3">
          <h2 id="verdict" className="text-xl">Result</h2>
          <p className="text-sm text-muted">{verdict.kind}</p>
          <p>
            <span className={`outcome outcome--${outcomes[verdict.outcome]?.tone ?? "quiet"}`}>
              {outcomes[verdict.outcome]?.label ?? verdict.outcome}
            </span>
          </p>
          <p className="num break-all text-sm">{groupIban(verdict.ibanOnRequest)}</p>
          {verdict.outcome === "sentry_off" ? (
            <p>{formatEuro(verdict.amount)} was sent. Nothing checked it.</p>
          ) : null}
          <ul className="flex flex-col gap-1.5 text-ink-2">
            {verdict.reasons.map((reason) => (
              <li key={reason} className="reason">{reason}</li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  )
}

function Check({
  title,
  iban,
  label,
  disabled,
  onRun,
}: {
  title: string
  iban: string
  label: string
  disabled: boolean
  onRun: () => void
}) {
  return (
    <div className="panel flex flex-col gap-3">
      <h3 className="font-body text-base font-medium">{title}</h3>
      <p className="num break-all text-sm text-ink-2">{groupIban(iban) || "–"}</p>
      <button type="button" className="btn self-start" disabled={disabled} onClick={onRun}>
        {label}
      </button>
    </div>
  )
}
