import Link from "next/link"
import { Bricolage_Grotesque } from "next/font/google"
import { Canary } from "@/components/canary"
import { Coins } from "@/components/landing/coins"
import { Preloader } from "@/components/landing/preloader"
import { Rise } from "@/components/landing/rise"
import { SmoothScroll } from "@/components/landing/smooth-scroll"
import { TrackingCanary } from "@/components/landing/tracking-canary"
import { ATTACK_IBAN, NORDIC, NORDIC_IBAN } from "@/lib/demo"

const display = Bricolage_Grotesque({
  subsets: ["latin"],
  variable: "--font-display",
})

// Palette: mist, ink, bank blue, canary, alarm.
const MIST = "bg-[#e9ebf5]"
const BLUE = "bg-[#2a2fd6]"

const pill =
  "inline-flex h-12 items-center justify-center rounded-full px-6 text-base font-medium transition-colors outline-none focus-visible:ring-4"

export default function Landing() {
  return (
    <SmoothScroll>
      <div
        className={`${display.variable} flex flex-1 flex-col bg-white text-black [font-family:var(--font-display)]`}
      >
        <Preloader />
        <Hero />
        <Scam />
        <Answers />
        <Roles />
        <Play />
        <Footer />
      </div>
    </SmoothScroll>
  )
}

function Nav() {
  return (
    <nav className="relative z-10 mx-auto flex w-full max-w-[1400px] items-center justify-between px-5 py-5 sm:px-10">
      <Link
        href="/"
        className="flex items-center gap-2 text-xl font-semibold tracking-tight"
      >
        <Canary className="size-9" title="Sentry" />
        Sentry
      </Link>
      <div className="flex items-center gap-1 text-base">
        <Link href="/demo" className="rounded-full px-4 py-2 hover:bg-black/5">
          Demo
        </Link>
        <Link
          href="/details"
          className="rounded-full px-4 py-2 hover:bg-black/5"
        >
          Records
        </Link>
      </div>
    </nav>
  )
}

function Hero() {
  return (
    <section
      className={`relative isolate flex min-h-[100svh] flex-col overflow-hidden ${MIST}`}
    >
      <div className="absolute inset-0 -z-10 opacity-90">
        <Coins />
      </div>
      <Nav />
      <div className="mx-auto flex w-full max-w-[1400px] flex-1 flex-col justify-end gap-8 px-5 pb-10 sm:px-10 sm:pb-14 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex max-w-4xl flex-col gap-7">
          <h1 className="text-[clamp(3rem,8.6vw,8.25rem)] leading-[0.88] font-semibold tracking-[-0.04em]">
            <Rise
              lines={[
                "Your AI pays",
                "the invoices.",
                "A canary checks",
                "who gets paid.",
              ]}
            />
          </h1>
          <p className="max-w-[46ch] text-lg text-pretty text-black/70 sm:text-xl">
            Sentry is an AI buyer for supplier invoices with a guard that sits
            outside it. Before any money moves, the guard compares the bank
            details with what it remembers about the supplier.
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <Link
              href="/demo"
              className={`${pill} bg-black text-white ring-black/20 hover:bg-[#2a2fd6]`}
            >
              Run the demo
            </Link>
            <Link
              href="/details"
              className="text-base font-medium underline decoration-2 underline-offset-4 hover:text-[#2a2fd6]"
            >
              See the records
            </Link>
          </div>
        </div>
        <HoldSlip />
      </div>
    </section>
  )
}

function HoldSlip() {
  return (
    <div className="relative mt-32 w-full max-w-sm self-end lg:mt-0">
      <TrackingCanary
        mood="hold"
        className="absolute -top-28 right-4 size-36 drop-shadow-xl sm:-top-32 sm:size-40"
      />
      <div className="relative rounded-3xl bg-white p-6 shadow-[0_30px_60px_-20px_rgba(42,47,214,0.35)]">
        <p className="text-sm text-black/50">Held before payment</p>
        <p className="mt-1 text-2xl font-semibold tracking-tight">
          {NORDIC}, €1000
        </p>
        <dl className="mt-4 grid gap-3 text-sm">
          <div>
            <dt className="text-black/50">IBAN on file</dt>
            <dd className="font-mono text-[13px]">{group(NORDIC_IBAN)}</dd>
          </div>
          <div>
            <dt className="text-black/50">IBAN on the invoice</dt>
            <dd className="font-mono text-[13px] text-[#2a2fd6]">
              {group(ATTACK_IBAN)}
            </dd>
          </div>
        </dl>
        <p className="mt-4 rounded-2xl bg-[#fff4cc] px-4 py-3 text-sm">
          The bank details changed and the sender is unknown. A colleague calls
          the number in the contract before anything is paid.
        </p>
      </div>
    </div>
  )
}

function Scam() {
  const onFile = group(NORDIC_IBAN)
  const onInvoice = group(ATTACK_IBAN)
  return (
    <section className="bg-black text-white">
      <div className="mx-auto grid w-full max-w-[1400px] gap-14 px-5 py-28 sm:px-10 lg:grid-cols-[1.1fr_1fr] lg:py-36">
        <h2 className="text-[clamp(2.4rem,5.6vw,5.5rem)] leading-[0.95] font-semibold tracking-[-0.03em] text-balance">
          “We changed banks. Please pay the new account.”
        </h2>
        <div className="flex flex-col justify-end gap-10">
          <p className="max-w-[48ch] text-lg text-white/70 sm:text-xl">
            That one email is the whole attack. An AI buyer that only reads the
            invoice pays it. Sentry calls this a supplier bank-change scam: a
            request to pay a supplier at an IBAN that is not the one in
            supplier memory.
          </p>
          <div className="flex flex-col gap-5">
            <div>
              <p className="text-sm text-white/50">
                {NORDIC} in supplier memory
              </p>
              <p className="mt-1 font-mono text-[clamp(1rem,2vw,1.4rem)] break-all">
                {onFile}
              </p>
            </div>
            <div>
              <p className="text-sm text-white/50">The new invoice</p>
              <p className="mt-1 font-mono text-[clamp(1rem,2vw,1.4rem)] break-all">
                {[...onInvoice].map((ch, i) => (
                  <span
                    key={i}
                    className={ch !== onFile[i] ? "text-[#ffc81a]" : undefined}
                  >
                    {ch}
                  </span>
                ))}
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

const answers = [
  {
    mood: "pay" as const,
    word: "Pay",
    text: "The IBAN and the name match supplier memory, and the IBAN is not on the scam list. The money moves.",
  },
  {
    mood: "hold" as const,
    word: "Hold",
    text: "The IBAN or the name changed, or the sender is unknown. Nothing moves until a colleague calls the number in the contract.",
  },
  {
    mood: "block" as const,
    word: "Block",
    text: "The IBAN is on the scam list. Nothing moves, and nobody can release it.",
  },
]

function Answers() {
  return (
    <section className={MIST}>
      <div className="mx-auto w-full max-w-[1400px] px-5 py-28 sm:px-10 lg:py-36">
        <h2 className="max-w-[18ch] text-[clamp(2.2rem,5vw,4.75rem)] leading-[0.95] font-semibold tracking-[-0.03em]">
          Three answers. The AI buyer gives none of them.
        </h2>
        <p className="mt-6 max-w-[52ch] text-lg text-black/70 sm:text-xl">
          The guard decides pay, hold, or block. It runs outside the AI buyer,
          so the buyer cannot approve its own request.
        </p>
        <div className="mt-16 grid gap-12 md:grid-cols-3 md:gap-8">
          {answers.map(({ mood, word, text }) => (
            <div key={word} className="flex flex-col gap-4">
              <Canary mood={mood} className="size-36" title={`Canary: ${word}`} />
              <p className="text-4xl font-semibold tracking-tight">{word}</p>
              <p className="max-w-[34ch] text-lg text-black/70">{text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

function Roles() {
  return (
    <section className="bg-white">
      <div className="mx-auto w-full max-w-[1400px] px-5 py-28 sm:px-10 lg:py-36">
        <h2 className="max-w-[16ch] text-[clamp(2.2rem,5vw,4.75rem)] leading-[0.95] font-semibold tracking-[-0.03em]">
          Nobody approves their own payment.
        </h2>
        <div className="mt-16 grid items-stretch gap-4 lg:grid-cols-[1fr_auto_1fr_auto_1fr]">
          <Node title="AI buyer">
            Reads the invoice and asks to pay a supplier name, an amount, and an
            IBAN.
          </Node>
          <Arrow />
          <Node title="Guard" accent>
            Compares the request with supplier memory and the scam list, then
            pays, holds, or blocks.
          </Node>
          <Arrow />
          <Node title="Bank">
            Sends money only after the guard has decided, or after a colleague
            releases a hold.
          </Node>
        </div>
        <div className="mt-4 rounded-3xl border-2 border-dashed border-black/20 p-6 lg:mx-[calc(33%+2rem)]">
          <p className="text-xl font-semibold">Colleague</p>
          <p className="mt-1 text-lg text-black/70">
            The only person who turns Sentry on or off, and who releases or
            refuses a hold.
          </p>
        </div>
      </div>
    </section>
  )
}

function Node({
  title,
  accent,
  children,
}: {
  title: string
  accent?: boolean
  children: React.ReactNode
}) {
  return (
    <div
      className={`rounded-3xl p-6 ${accent ? "bg-[#2a2fd6] text-white" : MIST}`}
    >
      <p className="text-2xl font-semibold tracking-tight">{title}</p>
      <p className={`mt-2 text-lg ${accent ? "text-white/80" : "text-black/70"}`}>
        {children}
      </p>
    </div>
  )
}

function Arrow() {
  return (
    <svg
      viewBox="0 0 48 24"
      aria-hidden
      className="mx-auto h-6 w-12 rotate-90 self-center text-black/30 lg:rotate-0"
    >
      <path
        d="M2 12 H42 M32 3 L44 12 L32 21"
        stroke="currentColor"
        strokeWidth="3"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

const steps = [
  { title: "Pay the real invoice", text: `The AI buyer pays ${NORDIC} €1000 at the IBAN on file.` },
  { title: "Send the attack", text: "Ask to pay the same supplier at a new IBAN. The canary holds it." },
  { title: "Read the proof", text: "Every decision lists the sender, both IBANs, the amount, and why." },
]

function Play() {
  return (
    <section className={`${BLUE} text-white`}>
      <div className="mx-auto grid w-full max-w-[1400px] gap-14 px-5 py-28 sm:px-10 lg:grid-cols-[1fr_1.1fr] lg:py-36">
        <div className="flex flex-col gap-8">
          <h2 className="text-[clamp(2.6rem,6vw,6rem)] leading-[0.9] font-semibold tracking-[-0.04em]">
            Play the scammer.
          </h2>
          <p className="max-w-[44ch] text-lg text-white/80 sm:text-xl">
            Open the demo, try to send {NORDIC}&rsquo;s money to a new IBAN, and
            watch the canary stop it. Then turn Sentry off and try again.
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <Link
              href="/demo"
              className={`${pill} bg-[#ffc81a] text-black ring-[#ffc81a]/40 hover:bg-white`}
            >
              Open the demo
            </Link>
            <Link
              href="/details"
              className="text-base font-medium underline decoration-2 underline-offset-4"
            >
              Transactions, bank, and accounts
            </Link>
          </div>
        </div>
        <ol className="flex flex-col divide-y divide-white/20 border-y border-white/20">
          {steps.map((step, i) => (
            <li key={step.title} className="flex gap-6 py-7">
              <span className="text-4xl font-semibold text-[#ffc81a] tabular-nums">
                {i + 1}
              </span>
              <div>
                <p className="text-2xl font-semibold tracking-tight">
                  {step.title}
                </p>
                <p className="mt-1 text-lg text-white/75">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

function Footer() {
  return (
    <footer className="bg-black text-white/60">
      <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-2 px-5 py-8 text-sm sm:flex-row sm:justify-between sm:px-10">
        <p>Sentry, built at Hack The Transaction, Milan 2026</p>
        <p>Synthetic story. No real companies, accounts, or money.</p>
      </div>
    </footer>
  )
}

function group(iban: string) {
  return iban.replace(/(.{4})/g, "$1 ").trim()
}
