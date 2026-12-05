import Link from "next/link"

export function SiteFooter() {
  return (
    <footer className="border-t border-rule">
      <div className="container flex flex-col gap-3 py-8 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
        <p>Sentry, built at Hack The Transaction, Milan 2026. Synthetic data only.</p>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-2">
          <Link href="/demo" className="link">Demo</Link>
          <Link href="/#how-it-works" className="link">How it works</Link>
          <Link href="/login" className="link">Log in</Link>
          <a
            href="https://commons.wikimedia.org/wiki/File:Vallee-brouillard.jpg"
            className="link"
          >
            Photograph: Thomas Bresson, CC BY 3.0
          </a>
        </nav>
      </div>
    </footer>
  )
}
