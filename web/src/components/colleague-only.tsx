import Link from "next/link"

/**
 * Shows a colleague-only control (the Sentry switch, Release, Refuse) to a
 * logged-in colleague. Anyone else sees who can use it and where to log in.
 * Hiding is only for the screen: the server actions check the session again.
 */
export function ColleagueOnly({
  colleague,
  action,
  children,
}: {
  colleague: boolean
  action: string
  children: React.ReactNode
}) {
  if (colleague) return <>{children}</>
  return (
    <p className="text-sm text-muted">
      Only a colleague can {action}.{" "}
      <Link href="/login" className="link">
        Log in as a colleague
      </Link>
    </p>
  )
}
