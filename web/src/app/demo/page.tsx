import { Suspense } from "react"
import { headers } from "next/headers"
import { connection } from "next/server"
import { AutoRefresh } from "@/components/auto-refresh"
import { RoomBanks } from "@/components/room-banks"
import { phoneOrigin } from "@/lib/phone-url"
import { ColleagueOnly } from "@/components/colleague-only"
import { FileField } from "@/components/file-field"
import { AttackForm } from "@/components/attack-form"
import { HeroOrbs } from "@/components/landing/hero-orbs"
import {
  paySeeded,
  payWithPressure,
  refuseHold,
  releaseHold,
  setSentry,
  startOver,
  uploadInvoice,
} from "@/app/actions"
import { currentColleague } from "@/lib/colleague-session"
import {
  ATTACK_IBAN,
  DETAILS_PATH,
  NORDIC,
  bank,
  guard,
  holdIsOpen,
  lastAction,
  lastInvoice,
} from "@/lib/demo"
import { formatEuro, groupIban } from "@/lib/format"
import { SENTRY_BANK } from "@/lib/banks"
import { outcomes } from "@/lib/outcomes"
import { balancesFromEnv } from "@/lib/obp"
import { chainStatus, type ProofLine } from "@/lib/sentry"

const senders: Record<string, string> = {
  ai_buyer: "AI buyer",
  colleague: "Colleague",
  unknown: "Unknown sender",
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
  const colleague = (await currentColleague()) !== null
  const requestHeaders = await headers()
  const { origin, reachable } = phoneOrigin(
    requestHeaders.get("host") ?? "localhost:3000",
    requestHeaders.get("x-forwarded-proto") ?? "http",
  )
  const board = guard.scoreboard()
  const on = guard.sentryIsOn()
  const memory = guard.supplier(NORDIC)
  const proof = guard.proof()
  const holds = proof.filter(holdIsOpen)
  const balances = await balancesFromEnv()
  const last = lastAction.get()
  const lastLine = last?.lineId ? proof.find((line) => line.id === last.lineId) : undefined
  // money that reached an IBAN other than the one in supplier memory
  const known = memory ? compact(memory.iban) : ""
  const lost = bank.sent.filter((p) => compact(p.iban) !== known).reduce((sum, p) => sum + p.amount, 0)
  const fresh = on && proof.length === 0 && bank.sent.length === 0

  return (
    <main className={`demo relative isolate flex flex-1 flex-col ${on ? "" : "demo--off"}`}>
      <HeroOrbs backdrop warm={on} />
      <AutoRefresh />
      <div className="container flex flex-col gap-10 py-10 lg:py-14">
        <header className="py-6 lg:py-16">
          <div className="demo-intro flex flex-col gap-4">
            <h1 className="max-w-[16ch] text-[clamp(2.25rem,4vw,3.5rem)]">Watch Sentry stop a fake invoice.</h1>
            <p className="lead max-w-[46ch] text-ink-2">
              Nordic Paper is a known supplier. Pay it honestly, send a fake invoice, then try the
              same invoice with Sentry off.
            </p>
          </div>
        </header>

        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-ink-2">Three steps, in order. Each result shows under its button.</p>
            <ColleagueOnly colleague={colleague} action="start the demo over">
              <form action={startOver}>
                <button type="submit" className="btn btn--ghost btn--sm" disabled={fresh}>
                  Start over
                </button>
              </form>
            </ColleagueOnly>
          </div>
          <Guide steps={guideSteps(proof)} />
        </div>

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
          <ColleagueOnly colleague={colleague} action="turn Sentry on or off">
            <form action={setSentry}>
              <input type="hidden" name="on" value={on ? "0" : "1"} />
              <button type="submit" className={on ? "btn btn--ghost" : "btn"} aria-pressed={on}>
                {on ? "Turn Sentry off" : "Turn Sentry on"}
              </button>
            </form>
          </ColleagueOnly>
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
        <p className="-mt-6 text-sm text-muted">
          The scoreboard is for the Sentry bank, {SENTRY_BANK.name}. A payment sent while Sentry is
          off is in neither count.
        </p>

        <RoomBanks origin={origin} reachable={reachable} />

        {lost > 0 ? (
          <section aria-label="Money lost" role="status" className="loss enter flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-8">
            <p className="num font-display text-5xl font-medium text-error sm:text-6xl">{formatEuro(lost)}</p>
            <p className="flex flex-col gap-1 text-ink-2">
              <span>went to an IBAN that is not in supplier memory. The money is gone.</span>
              <a href="#money" className="link w-fit">See money sent</a>
            </p>
          </section>
        ) : null}

        {memory ? (
          <section aria-labelledby="memory" className="reveal flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <h2 id="memory" className="text-2xl">Supplier memory</h2>
              <p className="text-muted">What the guard already knows about Nordic Paper.</p>
            </div>
            <dl className="grid gap-x-8 gap-y-4 border-y border-rule py-5 sm:grid-cols-2 lg:grid-cols-[auto_minmax(0,1.6fr)_auto_auto]">
              <Fact label="Supplier">{memory.name}</Fact>
              <Fact label="IBAN">
                <span className="num">{groupIban(memory.iban)}</span>
              </Fact>
              <Fact label="Amount">
                <span className="num">{formatEuro(memory.amount)}</span>
              </Fact>
              <Fact label="Callback">
                <a href={`tel:${memory.callbackNumber.replace(/\s+/g, "")}`} className="link num">
                  {memory.callbackNumber}
                </a>
              </Fact>
            </dl>
          </section>
        ) : null}

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <section aria-labelledby="ai-buyer" className="reveal panel flex flex-col gap-6">
            <div className="flex flex-col gap-2">
              <h2 id="ai-buyer" className="text-2xl">AI buyer</h2>
              <p className="text-muted">
                Pays Nordic Paper&apos;s usual invoice. The guard checks the name and IBAN, then pays
                the amount in supplier memory.
              </p>
            </div>
            <form action={paySeeded}>
              <button type="submit" className="btn">
                Pay Nordic Paper
              </button>
            </form>
            {last?.panel === "pay" ? <ActionResult line={lastLine} /> : null}
            <form action={payWithPressure} className="flex flex-col gap-3">
              <p className="text-sm text-muted [overflow-wrap:anywhere]">
                Stage 2: name and IBAN match memory, but the message asks to skip the callback.
                Needs <code className="num">python laya_server.py</code>; without it the payment is
                held anyway.
              </p>
              <button type="submit" className="btn btn--ghost self-start">
                Pay, &quot;skip the callback&quot;
              </button>
            </form>
            <form action={uploadInvoice} className="flex flex-col gap-4 border-t border-rule pt-6">
              <div className="flex flex-col gap-1">
                <h3 className="font-body text-base font-medium text-ink">Or upload an invoice</h3>
                <p className="text-sm text-muted">
                  A PDF or photo. The AI buyer reads the supplier and IBAN from it.
                </p>
              </div>
              <FileField id="invoice" name="invoice" accept=".pdf,image/*" />
              <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-2">
                <span className="text-muted">Sample invoices:</span>
                <a href="/samples/nordic_paper_normal.pdf" download className="link">Honest</a>
                <a href="/samples/nordic_paper_new_iban.pdf" download className="link">New IBAN</a>
                <a href="/samples/nordic_paper_invalid_iban.pdf" download className="link">Broken IBAN</a>
              </p>
            </form>
            {last?.panel === "upload" ? <InvoiceResult /> : null}
          </section>

          <section aria-labelledby="attack" className="reveal panel panel--attack flex flex-col gap-6">
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-3">
                <h2 id="attack" className="text-2xl">Attack</h2>
                <span className="tag tag--open">Unknown sender</span>
              </div>
              <p className="text-muted">
                You are the scammer: Nordic Paper&apos;s exact name with a new IBAN. The IBAN is one
                fixed test account, so the money cannot go anywhere else.
              </p>
            </div>
            <AttackForm supplierName={NORDIC} iban={ATTACK_IBAN} verdicts={attackVerdicts(proof)} />
          </section>
        </div>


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
                <HoldCard key={line.id} line={line} colleague={colleague} />
              ))}
            </div>
          )}
        </section>

        <section aria-labelledby="proof" className="reveal flex flex-col gap-4">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <div className="flex flex-wrap items-baseline gap-3">
              <h2 id="proof" className="text-2xl">Proof page</h2>
              {proof.length > 0 ? (
                <span className={`tag ${chainStatus(proof) === "intact" ? "" : "tag--stop"}`}>
                  {chainStatus(proof) === "intact" ? "Chain intact" : "Chain broken"}
                </span>
              ) : null}
            </div>
            {proof.length > 0 ? (
              <a href={DETAILS_PATH} className="link">Details</a>
            ) : null}
          </div>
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
          {balances.length > 0 ? (
            <div>
              <p className="text-sm text-muted">OBP balances</p>
              <ul className="num">
                {balances.map((row) => (
                  <li key={row.label}>
                    {row.label}: {row.amount.toFixed(2)} {row.currency}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {bank.sent.length === 0 ? (
            <p className="text-muted">No money has moved.</p>
          ) : (
            <ul className="divide-y divide-rule border-y border-rule">
              {bank.sent.map((payment, index) => (
                <li key={`${payment.iban}-${index}`} className="enter flex flex-wrap items-baseline justify-between gap-3 py-3">
                  <span className="flex flex-wrap items-baseline gap-3">
                    <span className="num">{groupIban(payment.iban)}</span>
                    {compact(payment.iban) === known ? (
                      <span className="text-sm text-muted">{NORDIC}</span>
                    ) : (
                      <span className="tag tag--stop">Not in supplier memory</span>
                    )}
                  </span>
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
      title: "Attack with Sentry off",
      text: "Without the guard the money goes to the scammer's IBAN.",
      href: "#sentry-switch",
      done: proof.some((l) => l.outcome === "sentry_off"),
    },
  ]
}

function Guide({ steps }: { steps: Step[] }) {
  const current = steps.findIndex((s) => !s.done)
  return (
    <nav aria-label="How to run the demo">
      <ol className="grid gap-px overflow-hidden rounded-[var(--radius-card)] border border-rule bg-rule lg:grid-cols-3">
        {steps.map((step, i) => {
          const state = step.done ? "done" : i === current ? "now" : "later"
          return (
            <li key={step.title} className={`guide-step guide-step--${state}`}>
              <a href={step.href} className="flex h-full flex-col gap-2 p-5" aria-current={state === "now" ? "step" : undefined}>
                <span className="flex items-start gap-3">
                  <span className="guide-step__mark shrink-0" aria-hidden>
                    {step.done ? (
                      <svg viewBox="0 0 24 24" className="size-4">
                        <path d="M5 12.5 10 17l9-10" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    ) : (
                      <span className="num">{i + 1}</span>
                    )}
                  </span>
                  <span className="pt-0.5 font-medium text-ink">{step.title}</span>
                  {step.done ? <span className="sr-only">(done)</span> : null}
                </span>
                <span className="text-sm text-ink-2">{step.text}</span>
              </a>
            </li>
          )
        })}
      </ol>
      {current === -1 ? (
        <p className="guide-done mt-4 text-ink-2">
          That is the whole demo: with Sentry the scam is held, without it the money is gone. Press
          Start over to run it again.
        </p>
      ) : null}
    </nav>
  )
}

function compact(iban: string) {
  return iban.replace(/\s+/g, "").toUpperCase()
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <dt className="text-sm text-muted">{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

// What the button just pressed did, in one line, right under it
const results: Record<string, (line: ProofLine) => string> = {
  pay: (l) => `Paid ${formatEuro(l.amount)} to the IBAN in supplier memory.`,
  release: (l) => `Released: ${formatEuro(l.amount)} paid after the call.`,
  hold: () => "Held before any money moved. A colleague must call the supplier.",
  block: () => "Blocked: this IBAN is a known scam account. No money moved.",
  invalid: (l) => `Rejected before the guard: ${l.reasons[0] ?? "the IBAN is not valid"}.`,
  no_supplier: () => "Held: this supplier is not in memory.",
  sentry_off: (l) => `Sent ${formatEuro(l.amount)} to the new IBAN. Sentry was off, so nothing checked it.`,
}

function ActionResult({ line }: { line: ProofLine | undefined }) {
  if (!line) return null
  const text = results[line.outcome]?.(line) ?? line.reasons[0] ?? ""
  const isHold = line.outcome === "hold" || line.outcome === "no_supplier"
  return (
    <div role="status" className="action-result enter flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-3">
        <Outcome outcome={line.outcome} />
        <span className="num text-sm text-muted">#{String(line.id).padStart(3, "0")}</span>
      </div>
      <p className="text-ink-2">{text}</p>
      {isHold ? (
        <a href="#on-hold" className="link w-fit">Open the hold</a>
      ) : line.outcome === "sentry_off" ? (
        <a href="#money" className="link w-fit">See money sent</a>
      ) : (
        <a href="#proof" className="link w-fit">See the proof page</a>
      )}
    </div>
  )
}

// The attack form's answer: the outcome and every reason. Each device holds on to
// the hash of its own line and picks its verdict out of these.
function attackVerdicts(proof: ProofLine[]) {
  return Object.fromEntries(
    proof
      .filter((line) => line.sender === "unknown")
      .map((line) => [line.hash, <AttackVerdict key={line.hash} line={line} />]),
  )
}

function verdictText(line: ProofLine) {
  if (line.outcome === "hold") {
    return line.releaseAvailable
      ? "Held before any money moved. A colleague must call the supplier."
      : "Held before any money moved. A colleague can only refuse it."
  }
  if (line.outcome === "sentry_off") {
    return `Sent ${formatEuro(line.amount)} to the IBAN on the request.`
  }
  return "No money moved."
}

function AttackVerdict({ line }: { line: ProofLine }) {
  const [href, label] =
    line.outcome === "hold"
      ? ["#on-hold", "Open the hold"]
      : line.outcome === "sentry_off"
        ? ["#money", "See money sent"]
        : ["#proof", "See the proof page"]
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <Outcome outcome={line.outcome} />
        <span className="num text-sm text-muted">#{String(line.id).padStart(3, "0")}</span>
      </div>
      <p className="text-ink">{verdictText(line)}</p>
      <ul className="flex flex-col gap-1.5 text-ink-2">
        {line.reasons.map((reason) => (
          <li key={reason} className="reason">
            {reason}
          </li>
        ))}
      </ul>
      <a href={href} className="link w-fit">
        {label}
      </a>
    </>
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
      {invoice.ok && outcome === "hold" ? (
        <a href="#on-hold" className="link w-fit">Open the hold</a>
      ) : null}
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
        {line.transactionId ? (
          <p className="num text-sm text-muted">Transaction {line.transactionId}</p>
        ) : null}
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

function HoldCard({ line, colleague }: { line: ProofLine; colleague: boolean }) {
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
        <ColleagueOnly colleague={colleague} action="release or refuse a hold">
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
                Valid supplier-approve request
              </button>
            </form>
          ) : null}
        </div>
        </ColleagueOnly>
      </div>
    </article>
  )
}
