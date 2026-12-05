import type { Metadata } from "next"
import { AuthPage } from "@/components/auth-page"

export const metadata: Metadata = { title: "Get started with Sentry" }

export default function SignupPage() {
  return <AuthPage mode="signup" />
}
