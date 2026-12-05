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
          <h1 className="text-3xl">{signup ? "Create your account" : "Log in to Sentry"}</h1>
          <p className="mt-2 text-muted">
            {signup
              ? "Then try the attack on Nordic Paper."
              : "Pick up where the demo left off."}
          </p>
          <div className="mt-8">
            <AuthForm mode={mode} />
          </div>
          <p className="mt-6 text-sm text-muted">
            {signup ? "Already have an account? " : "New to Sentry? "}
            <Link href={signup ? "/login" : "/signup"} className="link">
              {signup ? "Log in" : "Get started"}
            </Link>
          </p>
        </div>
      </main>
      <SiteFooter />
    </>
  )
}
