import Link from "next/link"
import { Suspense } from "react"
import { logOutColleague } from "@/app/colleague-actions"
import { currentColleague } from "@/lib/colleague-session"

export function Logo() {
  return (
    <Link
      href="/"
      className="nav-link -ml-3 flex items-center gap-2 font-display text-lg font-medium text-ink"
    >
      <svg viewBox="0 0 24 24" aria-hidden className="size-5 text-accent">
        <path
          d="M12 2.5 4 5.5v6c0 4.6 3.3 8.5 8 10 4.7-1.5 8-5.4 8-10v-6l-8-3Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path
          d="m8.5 12 2.4 2.4 4.6-4.8"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      Sentry
    </Link>
  )
}

const links = [
  { href: "/demo", label: "Demo" },
  { href: "/#proof", label: "Proof log" },
  { href: "/#how-it-works", label: "How it works" },
]

// inside the demo, the middle link goes to the demo's own proof page
const appLinks = [
  { href: "/demo", label: "Demo" },
  { href: "/demo#proof", label: "Proof page" },
  { href: "/#how-it-works", label: "How it works" },
]

export function SiteHeader({ overlay = false, app = false }: { overlay?: boolean; app?: boolean }) {
  return (
    <header
      className={
        overlay
          ? "absolute inset-x-0 top-0 z-20"
          : "sticky top-0 z-20 border-b border-rule bg-paper"
      }
    >
      <div className="container flex h-16 items-center justify-between gap-4">
        <div className="flex items-center gap-6">
          <Logo />
          <nav aria-label="Main" className="hidden items-center gap-1 text-sm md:flex">
            {(app ? appLinks : links).map((link) => (
              <Link key={link.href} href={link.href} className="nav-link">
                {link.label}
              </Link>
            ))}
          </nav>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <Suspense fallback={null}>
            <Account app={app} />
          </Suspense>
        </div>
      </div>
      <nav
        aria-label="Main, small screens"
        className="container flex gap-1 pb-2 text-sm md:hidden"
      >
        {(app ? appLinks : links).map((link) => (
          <Link key={link.href} href={link.href} className="nav-link">
            {link.label}
          </Link>
        ))}
      </nav>
    </header>
  )
}

// The session is read on the server (the colleague door), so it streams in
// behind the Suspense boundary above.
async function Account({ app }: { app: boolean }) {
  const colleague = await currentColleague()
  if (colleague) {
    return (
      <>
        <span className="hidden text-ink-2 sm:inline">
          {colleague.company ?? colleague.email}
        </span>
        {colleague.presenter ? null : (
          <form action={logOutColleague}>
            <button type="submit" className="btn btn--ghost btn--sm">
              Log out
            </button>
          </form>
        )}
      </>
    )
  }
  if (app) {
    return (
      <>
        <span className="hidden text-muted sm:inline">Synthetic data</span>
        <Link href="/login" className="btn btn--ghost btn--sm">
          Log in
        </Link>
      </>
    )
  }
  return (
    <>
      <Link href="/login" className="btn btn--ghost btn--sm">
        Log in
      </Link>
      <Link href="/signup" className="btn btn--sm">
        Get started
      </Link>
    </>
  )
}
