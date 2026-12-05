import { Suspense } from "react"
import { connection } from "next/server"
import { IbanField } from "@/components/iban-field"
import { StatusShield } from "@/components/demo/status-shield"
import {
  paySeeded,
  refuseHold,
  releaseHold,
  setSentry,
  submitAttack,
  uploadInvoice,
} from "@/app/actions"
import { ATTACK_IBAN, NORDIC, bank, guard, holdIsOpen, lastInvoice } from "@/lib/demo"
import { formatEuro, groupIban } from "@/lib/format"
import type { ProofLine } from "@/lib/sentry"

const senders: Record<string, string> = {
  ai_buyer: "AI buyer",
  colleague: "Colleague",
  unknown: "Unknown sender",
}

// One word per outcome, and the signal it takes: periwinkle is done,
// apricot is waiting, error is stopped.
const outcomes: Record<string, { label: string; tone: "done" | "open" | "stop" | "quiet" }> = {
  pay: { label: "Paid", tone: "done" },
  release: { label: "Released", tone: "done" },
  hold: { label: "Held", tone: "open" },
  block: { label: "Blocked", tone: "stop" },
  refuse: { label: "Refused", tone: "stop" },
  invalid: { label: "Invalid IBAN", tone: "stop" },
  no_supplier: { label: "Unknown supplier", tone: "open" },
  sentry_off: { label: "Paid, Sentry off", tone: "quiet" },
}

export default function Home() {
  return (
    <Suspense fallback={<p className="container py-10 text-muted">Loading the demo.</p>}>
      <Demo />
    </Suspense>
  )
}

async function Demo() {
  await connection()
  const board = guard.scoreboard()
  const on = guard.sentryIsOn()
  const memory = guard.supplier(NORDIC)
  const proof = guard.proof()
  const holds = proof.filter(holdIsOpen)

  return (
    <main className={`demo flex flex-1 flex-col ${on ? "" : "demo--off"}`}>
      <div className="container flex flex-col gap-10 py-10 lg:py-14">
        <header className="grid items-center gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,380px)]">
          <div className="demo-intro flex flex-col gap-4">
            <h1 className="max-w-[16ch] text-[clamp(2.25rem,4vw,3.5rem)]">Try to scam the AI buyer.</h1>
            <p className="lead max-w-[46ch] text-ink-2">
              Nordic Paper is in supplier memory. Pay it honestly, then send a fake invoice, then
              switch Sentry off and send it again.
            </p>
          </div>
          <StatusShield on={on} />
        </header>

        <Guide steps={guideSteps(proof)} />

        <section
          id="sentry-switch"
          aria-label="Sentry switch"
          className={`reveal switch-bar flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between ${on ? "" : "switch-bar--off"}`}
        >
          <div className="flex items-center gap-4">
            <span className={`status-pill ${on ? "status-pill--on" : "status-pill--off"}`}>
              <span className="status-pill__dot" aria-hidden />
              {on ? "Sentry on" : "Sentry off"}
            </span>
            <p className="text-ink-2">Off means the guard does not run. Only a colleague can switch it.</p>
          </div>
          <form action={setSentry}>
            <input type="hidden" name="on" value={on ? "0" : "1"} />
            <button type="submit" className={on ? "btn btn--ghost" : "btn"} aria-pressed={on}>
              {on ? "Turn Sentry off" : "Turn Sentry on"}
            </button>
          </form>
        </section>

        <dl className="reveal grid border-y border-rule sm:grid-cols-2 sm:divide-x sm:divide-rule">
          <div className="flex items-baseline justify-between gap-6 py-6 sm:pr-8">
            <dt className="text-ink-2">Attacks blocked</dt>
            <dd className="num overflow-hidden font-display text-6xl font-medium sm:text-7xl">
              <span key={board.attacksBlocked} className="tick inline-block">{board.attacksBlocked}</span>
            </dd>
          </div>
          <div className="flex items-baseline justify-between gap-6 border-t border-rule py-6 sm:border-t-0 sm:pl-8">
            <dt className="text-ink-2">Legit invoices passed</dt>
            <dd className="num overflow-hidden font-display text-6xl font-medium sm:text-7xl">
              <span key={board.legitInvoicesPassed} className="tick inline-block">{board.legitInvoicesPassed}</span>
            </dd>
          </div>
        </dl>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <section aria-labelledby="ai-buyer" className="reveal panel flex flex-col gap-6">
            <div className="flex flex-col gap-2">
              <h2 id="ai-buyer" className="text-2xl">AI buyer</h2>
              <p className="text-muted">
                Reads a PDF or photo. The name and IBAN go to the guard. The amount is shown only:
                the guard pays the amount in supplier memory.
              </p>
            </div>
            <form action={uploadInvoice} className="flex flex-col gap-3">
              <label htmlFor="invoice" className="text-sm text-ink-2">
                Upload invoice
              </label>
              <input id="invoice" name="invoice" type="file" accept=".pdf,image/*" className="field field--file" />
              <button type="submit" className="btn btn--ghost self-start">
                Upload invoice
              </button>
            </form>
            <InvoiceResult />
            <form action={paySeeded} className="border-t border-rule pt-6">
              <button type="submit" className="btn">
                Pay Nordic Paper
              </button>
            </form>
          </section>

          <section aria-labelledby="attack" className="reveal panel panel--attack flex flex-col gap-6">
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-3">
                <h2 id="attack" className="text-2xl">Attack</h2>
                <span className="tag tag--open">Unknown sender</span>
              </div>
              <p className="text-muted">
                Unknown sender. The name must match exactly. The attacker&apos;s account is fixed so
                the payment only goes between the two intended parties.
              </p>
            </div>
            <form action={submitAttack} className="flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <label htmlFor="supplier" className="text-sm text-ink-2">
                  Supplier name
                </label>
                <input
                  id="supplier"
                  name="supplier_name"
                  defaultValue={NORDIC}
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  className="field"
                />
              </div>
              <IbanField defaultValue={ATTACK_IBAN} readOnly submitLabel="Submit attack" />
            </form>
          </section>
        </div>

        {memory ? (
          <section aria-labelledby="memory" className="reveal flex flex-col gap-4">
            <h2 id="memory" className="text-2xl">Supplier memory</h2>
            <dl className="divide-y divide-rule border-y border-rule">
              <Row label="Supplier">{memory.name}</Row>
              <Row label="IBAN">
                <span className="num">{groupIban(memory.iban)}</span>
              </Row>
              <Row label="Amount">
                <span className="num">{formatEuro(memory.amount)}</span>
              </Row>
              <Row label="Callback">
                <a href={`tel:${memory.callbackNumber.replace(/\s+/g, "")}`} className="link num">
                  {memory.callbackNumber}
                </a>
              </Row>
            </dl>
          </section>
        ) : null}

        <section aria-labelledby="on-hold" className="reveal flex flex-col gap-4">
          <div className="flex items-baseline gap-3">
            <h2 id="on-hold" className="text-2xl">On hold</h2>
            {holds.length > 0 ? <span className="num text-muted">{holds.length}</span> : null}
          </div>
          {holds.length === 0 ? (
            <p className="text-muted">Nothing on hold.</p>
          ) : (
            <div className="flex flex-col gap-4">
              {holds.map((line) => (
                <HoldCard key={line.id} line={line} />
              ))}
            </div>
          )}
        </section>

        <section aria-labelledby="proof" className="reveal flex flex-col gap-4">
          <h2 id="proof" className="text-2xl">Proof page</h2>
          {proof.length === 0 ? (
            <p className="text-muted">No payments yet.</p>
          ) : (
            <ol className="divide-y divide-rule border-y border-rule">
              {[...proof].reverse().map((line) => (
                <ProofRow key={line.id} line={line} />
              ))}
            </ol>
          )}
        </section>

        <section aria-labelledby="money" className="reveal flex flex-col gap-4">
          <h2 id="money" className="text-2xl">Money sent</h2>
          {bank.sent.length === 0 ? (
            <p className="text-muted">No money has moved.</p>
          ) : (
            <ul className="divide-y divide-rule border-y border-rule">
              {bank.sent.map((payment, index) => (
                <li key={`${payment.iban}-${index}`} className="enter flex flex-wrap items-baseline justify-between gap-3 py-3">
                  <span className="num">{groupIban(payment.iban)}</span>
                  <span className="num font-medium">{formatEuro(payment.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  )
}

type Step = { title: string; text: string; href: string; done: boolean }

function guideSteps(proof: ProofLine[]): Step[] {
  return [
    {
      title: "Pay honestly",
      text: "Press Pay Nordic Paper. The AI buyer pays and Sentry lets it through.",
      href: "#ai-buyer",
      done: proof.some((l) => l.outcome === "pay"),
    },
    {
      title: "Send a fake invoice",
      text: "Press Submit attack. Same supplier, new IBAN: Sentry holds it.",
      href: "#attack",
      done: proof.some((l) => l.sender === "unknown" && (l.outcome === "hold" || l.outcome === "block")),
    },
    {
      title: "Switch Sentry off, attack again",
      text: "Without the guard the money goes to the scammer's IBAN.",
      href: "#sentry-switch",
      done: proof.some((l) => l.outcome === "sentry_off"),
    },
  ]
}

function Guide({ steps }: { steps: Step[] }) {
  const current = steps.findIndex((s) => !s.done)
  return (
    <nav aria-label="How to run the demo" className="reveal">
      <ol className="grid gap-px overflow-hidden rounded-[var(--radius-card)] border border-rule bg-rule md:grid-cols-3">
        {steps.map((step, i) => {
          const state = step.done ? "done" : i === current ? "now" : "later"
          return (
            <li key={step.title} className={`guide-step guide-step--${state}`}>
              <a href={step.href} className="flex h-full flex-col gap-2 p-5" aria-current={state === "now" ? "step" : undefined}>
                <span className="flex items-center gap-3">
                  <span className="guide-step__mark" aria-hidden>
                    {step.done ? (
                      <svg viewBox="0 0 24 24" className="size-4">
                        <path d="M5 12.5 10 17l9-10" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    ) : (
                      <span className="num">{i + 1}</span>
                    )}
                  </span>
                  <span className="font-medium text-ink">{step.title}</span>
                  {step.done ? <span className="sr-only">(done)</span> : null}
                </span>
                <span className="text-sm text-muted">{step.text}</span>
              </a>
            </li>
          )
        })}
      </ol>
      {current === -1 ? (
        <p className="guide-done mt-4 text-ink-2">
          That is the whole demo: with Sentry the scam is held, without it the money is gone.
        </p>
      ) : null}
    </nav>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-3 py-3">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right">{children}</dd>
    </div>
  )
}

function Outcome({ outcome }: { outcome: string }) {
  const o = outcomes[outcome] ?? { label: outcome, tone: "quiet" as const }
  return <span className={`outcome outcome--${o.tone}`}>{o.label}</span>
}

function Ibans({ line }: { line: ProofLine }) {
  const changed = line.ibanInMemory != null && line.ibanInMemory !== line.ibanOnRequest
  return (
    <dl className="grid gap-2 text-sm">
      <div className="iban-row">
        <dt className="text-muted">Memory</dt>
        <dd className="num">{groupIban(line.ibanInMemory)}</dd>
      </div>
      <div className="iban-row">
        <dt className="text-muted">Request</dt>
        <dd className={`num ${changed ? "text-accent-2" : ""}`}>{groupIban(line.ibanOnRequest)}</dd>
      </div>
    </dl>
  )
}

function InvoiceResult() {
  const last = lastInvoice.get()
  if (!last) return null
  const { filename, invoice, outcome } = last
  return (
    <article className="flex flex-col gap-3 rounded-[var(--radius-inner)] border border-rule p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-medium">{filename}</p>
        {invoice.ok && outcome ? <Outcome outcome={outcome} /> : null}
      </div>
      {invoice.ok ? (
        <dl className="divide-y divide-rule">
          <Row label="Supplier">{invoice.supplierName}</Row>
          <Row label="Amount on invoice">
            <span className="num">{formatEuro(invoice.amount)}</span>{" "}
            <span className="text-muted">(display only)</span>
          </Row>
          <Row label="IBAN">
            <span className="num">{groupIban(invoice.iban)}</span>
          </Row>
        </dl>
      ) : (
        <p className="text-ink-2">{invoice.error}</p>
      )}
    </article>
  )
}

function ProofRow({ line }: { line: ProofLine }) {
  return (
    <li className="enter proof-row grid gap-3 py-5 md:grid-cols-[10rem_minmax(0,1fr)_minmax(0,1.2fr)] md:gap-6">
      <div className="flex flex-col items-start gap-2">
        <Outcome outcome={line.outcome} />
        <span className="num text-sm text-muted">#{String(line.id).padStart(3, "0")}</span>
      </div>
      <div className="flex flex-col gap-2">
        <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="font-medium">{line.supplierName}</span>
          <span className="num">{formatEuro(line.amount)}</span>
        </p>
        <span className={`tag w-fit ${line.sender === "unknown" ? "tag--open" : ""}`}>
          {senders[line.sender] ?? line.sender}
        </span>
        <Ibans line={line} />
      </div>
      <ul className="flex flex-col gap-1.5 text-ink-2">
        {line.reasons.map((reason) => (
          <li key={reason} className="reason">
            {reason}
          </li>
        ))}
      </ul>
    </li>
  )
}

function HoldCard({ line }: { line: ProofLine }) {
  const callback = guard.supplier(line.supplierName)?.callbackNumber
  return (
    <article className="enter hold-card grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <Outcome outcome="hold" />
          <span className={`tag ${line.sender === "unknown" ? "tag--open" : ""}`}>
            {senders[line.sender] ?? line.sender}
          </span>
        </div>
        <p className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <span className="font-display text-2xl font-medium">{line.supplierName}</span>
          <span className="num font-display text-2xl font-medium">{formatEuro(line.amount)}</span>
        </p>
        <Ibans line={line} />
      </div>
      <div className="flex flex-col gap-4">
        <ul className="flex flex-col gap-1.5 text-ink">
          {line.reasons.map((reason) => (
            <li key={reason} className="reason">
              {reason}
            </li>
          ))}
        </ul>
        <p className="text-ink-2">
          Callback{" "}
          {callback ? (
            <a href={`tel:${callback.replace(/\s+/g, "")}`} className="link num">
              {callback}
            </a>
          ) : (
            "–"
          )}
        </p>
        <div className="flex flex-wrap gap-3">
          <form action={refuseHold}>
            <input type="hidden" name="id" value={line.id} />
            <button type="submit" className="btn">
              Refuse
            </button>
          </form>
          {line.releaseAvailable ? (
            <form action={releaseHold}>
              <input type="hidden" name="id" value={line.id} />
              <button type="submit" className="btn btn--ghost">
                Release
              </button>
            </form>
          ) : null}
        </div>
      </div>
    </article>
  )
}
