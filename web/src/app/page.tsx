import { Suspense } from "react"
import Link from "next/link"
import { connection } from "next/server"
import { GuardPreview } from "@/components/landing/guard-preview"
import { HeroOrbs } from "@/components/landing/hero-orbs"
import { SiteFooter } from "@/components/site-footer"
import { SiteHeader } from "@/components/site-header"
import { ATTACK_IBAN, CALLBACK, NORDIC, NORDIC_IBAN, guard } from "@/lib/demo"

export default function Landing() {
  return (
    <>
      <SiteHeader />
      <main className="flex flex-1 flex-col">
        <Hero />
        <Problem />
        <HowItWorks />
        <Proof />
        <WhoItsFor />
        <Closing />
      </main>
      <SiteFooter />
    </>
  )
}

function Hero() {
  return (
    <section className="relative isolate overflow-hidden">
      <div className="hero-light absolute inset-0 -z-10" aria-hidden />
      <HeroOrbs />
      <div className="container grid min-h-[calc(100svh-4rem)] grid-cols-[minmax(0,1fr)] items-center gap-12 py-16 lg:max-h-[836px] lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)] xl:grid-cols-[minmax(0,1fr)_480px] lg:py-0">
        <div className="hero-away flex flex-col gap-6">
          <h1 className="max-w-[12ch] text-[clamp(2.5rem,4.4vw,4.75rem)] leading-[1.04] text-ink">Let AI pay. Keep humans in control.</h1>
          <p className="lead max-w-[34ch] text-ink-2">
            An independent check between AI agents and your business payments.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/demo" className="btn">
              Run live attack
            </Link>
            <Link href="#how-it-works" className="btn btn--ghost">
              See how it works
            </Link>
          </div>
        </div>
        <div className="card-away flex justify-center lg:translate-y-20 lg:justify-end">
          <GuardPreview
            supplier={NORDIC}
            ibanOnFile={NORDIC_IBAN}
            ibanOnInvoice={ATTACK_IBAN}
            callback={CALLBACK}
          />
        </div>
      </div>
    </section>
  )
}

const facts = [
  {
    figure: "€8,600",
    text: "Paid by a company in Quistello, Lombardy, to an invoice with a swapped IBAN.",
    source: "Prima Mantova, 18 Sep 2026",
    href: "https://primadituttomantova.it/cronaca/quistello-bonifico-da-8-600-euro-a-un-falso-fornitore-denunciati-due-giovani/",
  },
  {
    figure: "$3.05B",
    text: "Lost to business email compromise in 2025, mostly by wire.",
    source: "FBI IC3 2025 report",
    href: "https://www.ic3.gov/AnnualReport/Reports/2025_IC3Report.pdf",
  },
  {
    figure: "76%",
    text: "Of US organizations faced attempted or actual payments fraud in 2025.",
    source: "AFP 2026 survey",
    href: "https://www.financialprofessionals.org/about/learn-more/press-releases/Details/over-75-percent-of-us-firms-experienced-payments-fraud-in-2025-while-ai-adoption-for-fraud-mitigation-lags",
  },
]

function Problem() {
  return (
    <section aria-labelledby="why-now" className="border-b border-rule">
      <div className="container py-12">
        <h2 id="why-now" className="reveal max-w-[24ch]">
          Now AI agents pay invoices on their own.
        </h2>
        <ul className="mt-10 grid gap-10 md:grid-cols-3 md:gap-8">
          {facts.map((fact) => (
            <li key={fact.figure} className="reveal flex flex-col gap-3 border-t border-rule pt-6">
              <p className="num font-display text-5xl font-medium sm:text-6xl">{fact.figure}</p>
              <p className="text-ink-2">{fact.text}</p>
              <a href={fact.href} className="link w-fit text-sm text-muted">
                {fact.source}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

const steps = [
  {
    title: "Read the invoice",
    text: "The supplier, the amount and the IBAN, from a PDF or an e-invoice.",
    icon: "M6 3h9l3 3v15H6zM9 9h6M9 13h6M9 17h4",
  },
  {
    title: "Identify the sender",
    text: "The AI buyer, a colleague, or someone unknown.",
    icon: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0",
  },
  {
    title: "Check supplier memory",
    text: "The IBAN on the invoice against the one on file and the scam list.",
    icon: "M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3",
  },
  {
    title: "Pay, hold or block",
    text: "Each decision is logged with its reasons.",
    icon: "M12 3 5 6v5c0 4.4 3 8.2 7 9.5 4-1.3 7-5.1 7-9.5V6zM9 12l2 2 4-4",
  },
  {
    title: "A human decides on a hold",
    text: "A colleague calls the contract number, then releases or refuses.",
    icon: "M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z",
  },
]

function HowItWorks() {
  return (
    <section id="how-it-works" className="container py-[var(--section-gap)]">
      <div className="reveal flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
        <h2>Five checks before any payment.</h2>
        <Link href="/demo" className="link">
          Try it in the demo
        </Link>
      </div>
      <ol className="mt-12 border-t border-rule">
        {steps.map((step, i) => (
          <li
            key={step.title}
            className="reveal-side grid gap-3 border-b border-rule py-8 md:grid-cols-[4rem_minmax(0,1fr)_minmax(0,1.4fr)] md:items-baseline md:gap-8"
          >
            <span className="num font-display text-2xl text-muted">{i + 1}</span>
            <h3 className="flex items-center gap-3">
              <svg viewBox="0 0 24 24" aria-hidden className="size-6 shrink-0 text-accent">
                <path d={step.icon} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              {step.title}
            </h3>
            <p className="text-muted">{step.text}</p>
          </li>
        ))}
      </ol>
      <p className="reveal mt-8 max-w-[60ch] text-muted">
        Sentry works alongside your bank&rsquo;s security and{" "}
        <a href="https://www.ecb.europa.eu/paym/integration/retail/instant_payments/html/instant_payments_regulation.en.html" className="link">
          Verification of Payee
        </a>{" "}
        under{" "}
        <a href="https://eur-lex.europa.eu/eli/reg/2024/886/oj" className="link">
          Regulation (EU) 2024/886
        </a>
        . It does not replace them: it checks the invoice before the payment reaches the bank.
      </p>
    </section>
  )
}

function Proof() {
  return (
    <section id="proof" className="border-y border-rule bg-paper-2">
      <div className="container grid gap-12 py-[var(--section-gap)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:items-end">
        <div className="reveal flex flex-col gap-5">
          <h2>Live from the demo.</h2>
          <p className="text-muted">Every decision is logged with its reasons.</p>
          <Link href="/demo#proof" className="link w-fit">
            Open the proof log
          </Link>
        </div>
        <Suspense fallback={<Tally blocked={null} passed={null} lines={null} />}>
          <LiveTally />
        </Suspense>
      </div>
    </section>
  )
}

async function LiveTally() {
  await connection()
  const board = guard.scoreboard()
  return (
    <Tally
      blocked={board.attacksBlocked}
      passed={board.legitInvoicesPassed}
      lines={guard.proof().length}
    />
  )
}

function Tally({
  blocked,
  passed,
  lines,
}: {
  blocked: number | null
  passed: number | null
  lines: number | null
}) {
  const rows = [
    { label: "Scams stopped before payment", value: blocked },
    { label: "Legit invoices passed", value: passed },
    { label: "Decisions in the proof log", value: lines },
  ]
  return (
    <dl className="divide-y divide-rule border-y border-rule">
      {rows.map((row) => (
        <div key={row.label} className="reveal flex items-baseline justify-between gap-6 py-5">
          <dt className="text-ink-2">{row.label}</dt>
          <dd className="num font-display text-4xl font-medium">{row.value ?? "–"}</dd>
        </div>
      ))}
    </dl>
  )
}

const plans = [
  { who: "Small and mid-sized companies", price: "€49–149", per: "a month per company" },
  { who: "Accounting firms", price: "€15", per: "a month per client" },
]

function WhoItsFor() {
  return (
    <section aria-labelledby="who" className="container py-[var(--section-gap)]">
      <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <div className="reveal flex flex-col gap-5">
          <h2 id="who">Who it&rsquo;s for.</h2>
          <p className="text-muted">
            Pricing is a hypothesis we are testing, not a live offer. Next come connectors for accounting
            software and bank APIs. Later, a shared network where companies warn each other about risky
            supplier IBANs.
          </p>
        </div>
        <dl className="divide-y divide-rule border-y border-rule">
          {plans.map((plan) => (
            <div key={plan.who} className="reveal grid gap-1 py-6 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-baseline sm:gap-6">
              <dt className="text-ink-2">{plan.who}</dt>
              <dd className="flex items-baseline gap-2 sm:justify-end">
                <span className="num font-display text-4xl font-medium">{plan.price}</span>
                <span className="text-sm text-muted">{plan.per}</span>
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}

function Closing() {
  return (
    <section className="container pb-[var(--section-gap)]">
      <div className="reveal-scale glass flex flex-col gap-8 p-8 sm:p-12 lg:p-16">
        <h2 className="max-w-[18ch] text-4xl sm:text-5xl">The future of payments is autonomous. Trust should not be.</h2>
        <p className="lead max-w-[40ch] text-ink-2">Send Nordic Paper&rsquo;s €1,000 to a new IBAN and watch the hold.</p>
        <div className="flex flex-wrap gap-3">
          <Link href="/demo" className="btn">
            Run live attack
          </Link>
          <Link href="/signup" className="btn btn--ghost">
            Get started
          </Link>
        </div>
      </div>
    </section>
  )
}
