import { Suspense } from "react"
import Link from "next/link"
import { connection } from "next/server"
import { GuardPreview } from "@/components/landing/guard-preview"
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
        <Closing />
      </main>
      <SiteFooter />
    </>
  )
}

function Hero() {
  return (
    <section className="relative isolate overflow-hidden">
      <div className="absolute inset-0 -z-10" aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/hero-fog.jpg"
          alt=""
          className="hero__photo h-full w-full object-cover object-[50%_70%]"
        />
        <div className="hero-scrim absolute inset-0" />
      </div>
      <div className="container grid min-h-[calc(100svh-4rem)] items-center gap-12 py-16 lg:max-h-[836px] lg:grid-cols-[minmax(0,1fr)_480px] lg:py-0">
        <div className="flex flex-col gap-6 text-day-ink">
          <h1 className="max-w-[11ch]">Your AI pays suppliers, never scammers.</h1>
          <p className="lead max-w-[30ch] text-day-muted">
            Sentry sits between AI and bank. New IBANs need a human call.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/demo" className="btn btn--day">
              Run live attack
            </Link>
            <Link href="#how-it-works" className="btn btn--fog">
              See how it works
            </Link>
          </div>
        </div>
        <div className="flex justify-center lg:justify-end">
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

function Problem() {
  return (
    <section aria-label="Why now" className="border-b border-rule">
      <div className="container grid gap-6 py-12 md:grid-cols-[auto_minmax(0,1fr)] md:items-center md:gap-12">
        <p className="num font-display text-6xl font-medium sm:text-7xl">$3.05B</p>
        <div className="flex flex-col gap-2">
          <p className="lead text-ink-2">
            Lost to business email compromise in 2025, mostly by wire. Now AI agents pay invoices on their own.
          </p>
          <a href="https://www.ic3.gov/AnnualReport/Reports" className="link w-fit text-sm text-muted">
            FBI IC3 2025 Internet Crime Report
          </a>
        </div>
      </div>
    </section>
  )
}

const steps = [
  {
    title: "Read the invoice",
    text: "The AI buyer finds the supplier, the amount and the IBAN.",
    icon: "M6 3h9l3 3v15H6zM9 9h6M9 13h6M9 17h4",
  },
  {
    title: "The guard decides",
    text: "Pay, hold or block, against supplier memory and the scam list.",
    icon: "M12 3 5 6v5c0 4.4 3 8.2 7 9.5 4-1.3 7-5.1 7-9.5V6zM9 12l2 2 4-4",
  },
  {
    title: "A human confirms by phone",
    text: "Only a colleague releases or refuses a hold, after calling the contract number.",
    icon: "M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z",
  },
]

function HowItWorks() {
  return (
    <section id="how-it-works" className="container py-[var(--section-gap)]">
      <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
        <h2>Three steps before any payment.</h2>
        <Link href="/demo" className="link">
          Try it in the demo
        </Link>
      </div>
      <ol className="mt-12 border-t border-rule">
        {steps.map((step, i) => (
          <li
            key={step.title}
            className="grid gap-3 border-b border-rule py-8 md:grid-cols-[4rem_minmax(0,1fr)_minmax(0,1.4fr)] md:items-baseline md:gap-8"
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
    </section>
  )
}

function Proof() {
  return (
    <section id="proof" className="border-y border-rule bg-paper-2">
      <div className="container grid gap-12 py-[var(--section-gap)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:items-end">
        <div className="flex flex-col gap-5">
          <h2>Live from the demo.</h2>
          <p className="text-muted">Every decision is logged with its reasons.</p>
          <Link href="/demo" className="link w-fit">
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
        <div key={row.label} className="flex items-baseline justify-between gap-6 py-5">
          <dt className="text-ink-2">{row.label}</dt>
          <dd className="num font-display text-4xl font-medium">{row.value ?? "–"}</dd>
        </div>
      ))}
    </dl>
  )
}

function Closing() {
  return (
    <section className="container py-[var(--section-gap)]">
      <div className="glass grid gap-10 p-8 sm:p-12 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end lg:p-16">
        <div className="flex flex-col gap-5">
          <h2 className="text-5xl sm:text-6xl">Play the scammer.</h2>
          <p className="lead text-ink-2">Send Nordic Paper&rsquo;s €1,000 to a new IBAN and watch the hold.</p>
        </div>
        <p className="flex flex-col gap-2 lg:items-end lg:text-right">
          <span className="num font-display text-6xl font-medium sm:text-7xl">
            €1,000<span className="text-[0.6em] text-muted">.00</span>
          </span>
          <span className="text-muted">Nordic Paper&rsquo;s invoice, held until a colleague calls.</span>
        </p>
        <div className="flex flex-wrap gap-3 lg:col-span-2">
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
