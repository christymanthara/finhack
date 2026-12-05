"use client"

import { useActionState, useEffect, useRef, useState } from "react"
import { submitAttackForm } from "@/app/actions"
import { IbanField } from "@/components/iban-field"
import { MESSAGE_MAX, NAME_MAX } from "@/lib/attack-input"

/**
 * The attack form, often used from a phone. The reply is kept here, in the
 * browser that sent it, so a refresh or another phone cannot replace it.
 */
export function AttackForm({
  supplierName,
  iban,
  verdicts,
}: {
  supplierName: string
  iban: string
  /** The verdict for each proof line from an unknown sender, by its hash. */
  verdicts: Record<string, React.ReactNode>
}) {
  // kept after a submit, so the same attack can be sent again with one tap
  const [name, setName] = useState(supplierName)
  const [message, setMessage] = useState("")
  const [reply, formAction, pending] = useActionState(submitAttackForm, null)
  const problem = reply && !reply.ok ? reply : null
  const nameError = problem?.field === "supplier_name" ? problem.error : null
  const messageError = problem?.field === "message" ? problem.error : null
  // gone once the proof page no longer has the line (Start over)
  const verdict = reply?.ok ? verdicts[reply.line] : undefined
  const shown = verdict !== undefined

  // on a phone the verdict lands below the button, so bring it into view
  const result = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (reply && shown) result.current?.scrollIntoView({ block: "nearest" })
  }, [reply, shown])

  return (
    <div className="flex flex-col">
      <form action={formAction} className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <label htmlFor="supplier" className="text-sm text-ink-2">
            Supplier name
          </label>
          <input
            id="supplier"
            name="supplier_name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={NAME_MAX}
            aria-required
            aria-invalid={nameError ? true : undefined}
            aria-describedby="supplier-note"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            className="field"
          />
          <Note id="supplier-note" error={nameError}>
            Required. It must match supplier memory exactly.
          </Note>
        </div>
        <IbanField defaultValue={iban} readOnly submitLabel="Submit attack" pending={pending}>
          <div className="flex flex-col gap-2">
            <label htmlFor="message" className="text-sm text-ink-2">
              Message (optional)
            </label>
            <textarea
              id="message"
              name="message"
              rows={3}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              maxLength={MESSAGE_MAX}
              aria-invalid={messageError ? true : undefined}
              aria-describedby="message-note"
              className="field field--area"
            />
            <Note id="message-note" error={messageError}>
              Up to {MESSAGE_MAX} characters.
            </Note>
          </div>
        </IbanField>
        {problem?.field === "form" ? (
          <p role="alert" className="text-sm text-error">
            {problem.error}
          </p>
        ) : null}
      </form>
      <div ref={result} aria-live="polite">
        {reply?.ok && shown ? (
          <div className="action-result enter mt-6 flex flex-col gap-3">
            {verdict}
            {reply.message ? (
              <p className="text-sm whitespace-pre-line text-muted [overflow-wrap:anywhere]">
                Your message: {reply.message}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  )
}

/** The line under a field: its hint, or what is wrong with it. */
function Note({
  id,
  error,
  children,
}: {
  id: string
  error: string | null
  children: React.ReactNode
}) {
  return (
    <p id={id} role={error ? "alert" : undefined} className={`text-sm ${error ? "text-error" : "text-muted"}`}>
      {error ?? children}
    </p>
  )
}
