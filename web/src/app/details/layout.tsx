import type { Metadata } from "next"
import { DEMO_PATH, DETAILS_PATH, LANDING_PATH } from "@/lib/demo"
import "./details.css"

export const metadata: Metadata = {
  title: "Details",
  description:
    "A read-only record of the accounts, the bank payments, and every guard decision from the demo.",
}

export default function DetailsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="details-screen">
      <aside className="sidebar">
        <a className="wordmark" href={DEMO_PATH} aria-label="Sentry demo">
          Sentry
        </a>
        <details className="nav-fold" open>
          <summary className="nav-summary">Menu</summary>
          <nav className="nav" aria-label="Demo">
            <a className="nav-link" href={LANDING_PATH}>
              Landing
            </a>
            <a className="nav-link" href={DEMO_PATH}>
              Demo
            </a>
            <a className="nav-link" href={DETAILS_PATH} aria-current="page">
              Details
            </a>
          </nav>
        </details>
        <p className="sidebar-note">Sentry demo</p>
      </aside>
      {children}
    </div>
  )
}
