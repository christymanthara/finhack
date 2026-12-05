import { Suspense } from "react"
import { notFound } from "next/navigation"
import { connection } from "next/server"
import { bankById } from "@/lib/banks"
import { NORDIC, SCAM_IBANS, guard } from "@/lib/demo"
import { Visitor } from "./visitor"

export const metadata = { title: "Open an account" }

export default function VisitPage({ params }: PageProps<"/visit/[bankId]">) {
  return (
    <Suspense fallback={<p className="container py-10 text-muted">Opening your account.</p>}>
      <VisitBody params={params} />
    </Suspense>
  )
}

async function VisitBody({ params }: { params: PageProps<"/visit/[bankId]">["params"] }) {
  await connection()
  const bank = bankById((await params).bankId)
  if (!bank) notFound()
  const memory = guard.supplier(NORDIC)
  return (
    <main className="container flex flex-1 flex-col gap-8 py-8">
      <Visitor
        bank={bank}
        supplier={NORDIC}
        memoryIban={memory?.iban ?? ""}
        scamIban={SCAM_IBANS[0]}
        sentryOn={bank.sentry ? guard.sentryIsOn() : false}
      />
    </main>
  )
}
