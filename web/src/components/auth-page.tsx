import Link from "next/link"
import { AuthForm } from "@/components/auth-form"
import { SiteFooter } from "@/components/site-footer"
import { SiteHeader } from "@/components/site-header"

export function AuthPage({ mode }: { mode: "login" | "signup" }) {
  const signup = mode === "signup"
  return (
    <>
      <SiteHeader />
      <main className="container flex flex-1 items-start justify-center py-16 sm:py-24">
        <div className="glass w-full max-w-md p-8">
          <h1 className="text-3xl">{signup ? "Join as a colleague" : "Log in as a colleague"}</h1>
          <p className="mt-2 text-muted">
            Only a colleague turns Sentry on or off, or releases or refuses a hold.
          </p>
          <div className="mt-8">
            <AuthForm mode={mode} />
          </div>
          <p className="mt-6 text-sm text-muted">
            Not a colleague? The attack on the{" "}
            <Link href="/demo" className="link">
              demo
            </Link>{" "}
            needs no login.
            {signup ? (
              <>
                {" "}
                Already joined?{" "}
                <Link href="/login" className="link">
                  Log in
                </Link>
              </>
            ) : null}
          </p>
        </div>
      </main>
      <SiteFooter />
    </>
  )
}
