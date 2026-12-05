import { Fragment, Suspense } from "react"
import { connection } from "next/server"
import {
  DEMO_PATH,
  LANDING_PATH,
  bank,
  guard,
  holdIsOpen,
} from "@/lib/demo"
import { chainStatus, type ProofLine } from "@/lib/sentry"
import { holdTimeline } from "@/lib/hold-timeline"

const senders: Record<string, string> = {
  ai_buyer: "AI buyer",
  colleague: "Colleague",
  unknown: "Unknown",
}

const outcomes: Record<string, string> = {
  pay: "Pay",
  hold: "Hold",
  block: "Block",
  release: "Release",
  refuse: "Refuse",
  invalid: "Invalid IBAN",
  sentry_off: "Sentry off",
  no_supplier: "No supplier",
}

export default function DetailsPage() {
  return (
    <Suspense
      fallback={<LoadingRecord />}
    >
      <Record />
    </Suspense>
  )
}

async function Record() {
  await connection()
  const proof = guard.proof()
  const board = guard.scoreboard()
  const openHolds = proof.filter(holdIsOpen).length
  const chain = chainStatus(proof)
  const filled = proof.length > 0

  return (
    <>
      <div className="workspace">
        <header className="page-head">
          <div>
            <h1>Your activity accounted for</h1>
            <p className="lead">
              A read-only record of the accounts, the bank payments, and every
              guard decision from the demo.
            </p>
          </div>
          <div className="page-actions">
            <a className="button" href={LANDING_PATH}>
              Go to landing
            </a>
            <a
              className={filled ? "button button-primary" : "button"}
              href={DEMO_PATH}
            >
              Go to demo
            </a>
          </div>
        </header>

        <section className="stats" aria-label="Scoreboard">
          <article className="stat stat-pay">
            <p className="stat-label">Legit invoices passed</p>
            <p className="stat-value num">{board.legitInvoicesPassed}</p>
          </article>
          <article className="stat stat-block">
            <p className="stat-label">Attacks blocked</p>
            <p className="stat-value num">{board.attacksBlocked}</p>
            <p className="stat-note">Holds plus blocks</p>
          </article>
          <article className="stat stat-quiet">
            <p className="stat-label">Payments sent</p>
            <p className="stat-value num">{bank.sent.length}</p>
            <p className="stat-note">Bank ledger</p>
          </article>
          <article className="stat stat-hold">
            <p className="stat-label">Open holds</p>
            <p className="stat-value num">{openHolds}</p>
          </article>
        </section>

        <div className="columns">
          <section aria-labelledby="transactions-title">
            <div className="panel-head">
              <div>
                <h2 id="transactions-title">Transactions</h2>
                <p className="panel-note">
                  Every proof line from the demo, with the decision and every
                  reason. A payment sent while Sentry is off is in neither count.
                </p>
                <p className="chain">
                  {chain === "intact" ? "Chain intact" : "Chain broken"}
                </p>
              </div>
              <p className="score-chip">
                <span>Attacks blocked {board.attacksBlocked}</span>
                <span>Legit invoices passed {board.legitInvoicesPassed}</span>
              </p>
            </div>
            {filled ? <TransactionTable lines={proof} all={proof} /> : <EmptyRecord />}
          </section>
          <div className="stack">
            <Accounts proof={proof} />
            <Bank />
          </div>
        </div>
      </div>
    </>
  )
}

function LoadingRecord() {
  return (
    <div className="workspace" aria-busy="true">
      <p>Loading the record.</p>
      <div className="stats" aria-hidden="true">
        <span className="skeleton" />
        <span className="skeleton" />
        <span className="skeleton" />
        <span className="skeleton" />
      </div>
    </div>
  )
}

function EmptyRecord() {
  return (
    <div className="empty">
      <h3>No records yet</h3>
      <p>Nothing has been submitted in the demo. Run the demo to create transactions.</p>
      <a className="button button-primary" href={DEMO_PATH}>
        Go to demo
      </a>
    </div>
  )
}

function TransactionTable({ lines, all }: { lines: ProofLine[]; all: ProofLine[] }) {
  return (
    <table className="lines">
      <thead>
        <tr>
          <th>Time</th>
          <th>Sender</th>
          <th>Supplier</th>
          <th>IBAN in memory</th>
          <th>IBAN on request</th>
          <th>Amount</th>
          <th>Outcome</th>
        </tr>
      </thead>
      <tbody>
        {lines.map((line) => (
          <Fragment key={line.id}>
          <tr>
            <td className="num" data-label="Time">
              {clock(line.recordedAt)}
            </td>
            <td data-label="Sender">{senders[line.sender] ?? line.sender}</td>
            <td data-label="Supplier">{line.supplierName}</td>
            <td className="iban" data-label="IBAN in memory" title={line.ibanInMemory ?? undefined}>
              {shortIban(line.ibanInMemory)}
            </td>
            <td className="iban" data-label="IBAN on request" title={line.ibanOnRequest}>
              {shortIban(line.ibanOnRequest)}
            </td>
            <td className="num" data-label="Amount">
              {euros(line.amount)}
            </td>
            <td data-label="Outcome">
              <span className={`outcome outcome-${line.outcome}`}>
                {outcomes[line.outcome] ?? line.outcome}
              </span>
              {line.stage === 2 ? <span className="stage-tag">Stage 2</span> : null}
            </td>
          </tr>
          <tr>
            <td className="reason-row" colSpan={7} data-label="Reasons">
              <ul className="reasons">
                {line.reasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
              <HoldTimeline line={line} all={all} />
              {line.outcome === "sentry_off" ? <p>Not in either count.</p> : null}
              {line.transactionId ? <p>Transaction {line.transactionId}</p> : null}
            </td>
          </tr>
          </Fragment>
        ))}
      </tbody>
    </table>
  )
}

function HoldTimeline({ line, all }: { line: ProofLine; all: ProofLine[] }) {
  const steps = holdTimeline(line, all)
  if (steps.length === 0) return null
  return (
    <ol className="timeline" aria-label="What happened to this hold">
      {steps.map((step) => (
        <li key={step.label} className={`timeline-step timeline-${step.kind}`}>
          <span className="timeline-what">{step.label}</span>
          {step.at ? (
            <time className="num" dateTime={step.at}>
              {clockSeconds(step.at)}
            </time>
          ) : null}
          {step.by ? (
            <span className="timeline-by">
              by {senders[step.by] ?? step.by}, record #{step.recordId}
            </span>
          ) : null}
        </li>
      ))}
    </ol>
  )
}

function clockSeconds(iso: string) {
  return new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(new Date(iso))
}

function Accounts({ proof }: { proof: ProofLine[] }) {
  const shown = new Set<string>()
  const extras: { iban: string; label: string }[] = []
  for (const line of proof) {
    for (const [iban, label] of [
      [line.ibanInMemory, "IBAN in memory"],
      [line.ibanOnRequest, "IBAN on request"],
    ] as const) {
      if (!iban) continue
      const key = iban.replace(/\s/g, "").toUpperCase()
      if (shown.has(key)) continue
      shown.add(key)
      extras.push({ iban, label })
    }
  }

  return (
    <section className="stack" aria-labelledby="accounts-title">
      <div>
        <h2 id="accounts-title">Accounts</h2>
        <p className="panel-note">Supplier and known IBANs from memory.</p>
      </div>
      {guard.supplierMemory().map((supplier) => (
        <article className="account" key={supplier.iban}>
          <p>
            <strong>{supplier.name}</strong>{" "}
            <span className="account-kicker">Supplier in memory</span>
          </p>
          <p className="iban">IBAN {supplier.iban}</p>
          <p>Amount {euros(supplier.amount)}</p>
          <p>Callback {supplier.callbackNumber}</p>
        </article>
      ))}
      {guard.scamList().map((iban) => (
        <article className="account account-scam" key={iban}>
          <p className="iban">{iban}</p>
          <p className="account-kicker">Scam-list IBAN</p>
          <p>A payment to this IBAN is a block and cannot be released.</p>
        </article>
      ))}
      {extras
        .filter((item) => {
          const key = item.iban.replace(/\s/g, "").toUpperCase()
          const inMemory = guard.supplierMemory().some(
            (supplier) => supplier.iban.replace(/\s/g, "").toUpperCase() === key,
          )
          const onScam = guard.scamList().some(
            (iban) => iban.replace(/\s/g, "").toUpperCase() === key,
          )
          return !inMemory && !onScam
        })
        .map((item) => (
          <article className="account" key={`${item.label}-${item.iban}`}>
            <p className="account-kicker">{item.label}</p>
            <p className="iban">{item.iban}</p>
          </article>
        ))}
    </section>
  )
}

function Bank() {
  return (
    <section className="stack" aria-labelledby="bank-title">
      <div>
        <h2 id="bank-title">Bank</h2>
        <p className="panel-note">The local ledger is the bank for this demo.</p>
      </div>
      {bank.sent.length === 0 ? (
        <p>No money has moved.</p>
      ) : (
        <table className="bank-list">
          <thead>
            <tr>
              <th>Sent at</th>
              <th>IBAN</th>
              <th>Amount</th>
            </tr>
          </thead>
          <tbody>
            {bank.sent.map((payment) => (
              <tr key={`${payment.at}-${payment.iban}`}>
                <td className="num" data-label="Sent at">
                  {clock(payment.at)}
                </td>
                <td className="iban" data-label="IBAN" title={payment.iban}>
                  {shortIban(payment.iban)}
                </td>
                <td className="num" data-label="Amount">
                  {euros(payment.amount)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="bank-note">
        Open Bank Project is the later bank adapter and is not wired on this page.
      </p>
    </section>
  )
}

function euros(amount: number | null) {
  if (amount == null) return "—"
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "EUR",
  }).format(amount)
}

function clock(iso: string | undefined) {
  if (!iso) return "—"
  return new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso))
}

function shortIban(iban: string | null) {
  if (!iban) return "—"
  const compact = iban.replace(/\s/g, "")
  if (compact.length <= 18) return compact
  return `${compact.slice(0, 14)}…${compact.slice(-4)}`
}
