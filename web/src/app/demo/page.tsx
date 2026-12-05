import { Suspense } from "react"
import { connection } from "next/server"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { ColleagueOnly } from "@/components/colleague-only"
import { IbanField } from "@/components/iban-field"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  payWithPressure,
  paySeeded,
  refuseHold,
  releaseHold,
  setSentry,
  submitAttack,
  uploadInvoice,
} from "@/app/actions"
import { currentColleague } from "@/lib/colleague-session"
import {
  ATTACK_IBAN,
  DETAILS_PATH,
  NORDIC,
  bank,
  guard,
  holdIsOpen,
  lastInvoice,
} from "@/lib/demo"
import { chainStatus, type ProofLine } from "@/lib/sentry"

const senders: Record<string, string> = {
  ai_buyer: "AI buyer",
  colleague: "Colleague",
  unknown: "Unknown",
}

export default function Home() {
  return (
    <Suspense fallback={<p className="px-4 py-10 text-muted-foreground">Loading the demo.</p>}>
      <Demo />
    </Suspense>
  )
}

async function Demo() {
  await connection()
  const colleague = (await currentColleague()) !== null
  const board = guard.scoreboard()
  const on = guard.sentryIsOn()
  const memory = guard.supplier(NORDIC)
  const proof = guard.proof()
  const holds = proof.filter(holdIsOpen)

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-10">
      <header className="flex flex-col gap-1">
        <div className="flex items-baseline justify-between gap-4">
          <h1 className="text-3xl font-semibold tracking-tight">Sentry</h1>
          {proof.length > 0 ? (
            <a href={DETAILS_PATH} className="text-sm underline underline-offset-4">
              Details
            </a>
          ) : null}
        </div>
        <p className="text-muted-foreground">
          Nordic Paper is in supplier memory. Only a colleague can turn the
          guard off.
        </p>
      </header>

      <section className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <CardDescription>Legit invoices passed</CardDescription>
            <CardTitle className="text-5xl font-semibold tabular-nums">
              {board.legitInvoicesPassed}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Attacks blocked</CardDescription>
            <CardTitle className="text-5xl font-semibold tabular-nums">
              {board.attacksBlocked}
            </CardTitle>
          </CardHeader>
        </Card>
        <p className="text-sm text-muted-foreground sm:col-span-2">
          A payment sent while Sentry is off is in neither count.
        </p>
      </section>

      <Card>
        <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-medium">{on ? "Sentry on" : "Sentry off"}</p>
            <p className="text-muted-foreground">
              Off means the guard does not run.
            </p>
          </div>
          <ColleagueOnly colleague={colleague} action="turn Sentry on or off">
            <form action={setSentry}>
              <input type="hidden" name="on" value={on ? "0" : "1"} />
              <Button type="submit">
                {on ? "Turn Sentry off" : "Turn Sentry on"}
              </Button>
            </form>
          </ColleagueOnly>
        </CardContent>
      </Card>

      {memory ? (
        <Card>
          <CardHeader>
            <CardTitle>Supplier memory</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-1 font-mono text-sm">
            <p>{memory.name}</p>
            <p>{memory.iban}</p>
            <p>€{memory.amount}</p>
            <p>Callback {memory.callbackNumber}</p>
          </CardContent>
        </Card>
      ) : null}

      <section className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>AI buyer</CardTitle>
            <CardDescription>
              Reads a PDF or photo. The name and IBAN go to the guard. The
              amount is shown only: the guard pays the amount in supplier
              memory.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <form action={uploadInvoice} className="flex flex-col gap-3">
              <Label htmlFor="invoice">Upload invoice</Label>
              <Input id="invoice" name="invoice" type="file" accept=".pdf,image/*" />
              <Button type="submit">Upload invoice</Button>
            </form>
            <InvoiceResult />
            <form action={paySeeded}>
              <Button type="submit" variant="outline">
                Pay Nordic Paper
              </Button>
            </form>
            <form action={payWithPressure} className="flex flex-col gap-1.5">
              <p className="text-sm text-muted-foreground">
                Stage 2: name and IBAN match memory, the words ask to skip the
                callback. Needs <code>python laya_server.py</code>; without it
                the line is held anyway.
              </p>
              <Button type="submit" variant="outline">
                Pay with a &quot;skip the callback&quot; message
              </Button>
            </form>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Attack</CardTitle>
            <CardDescription>
              Unknown sender. The name must match exactly. The attacker&apos;s
              account is fixed so the payment only goes between the two
              intended parties.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form action={submitAttack} className="flex flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="supplier">Supplier name</Label>
                <Input
                  id="supplier"
                  name="supplier_name"
                  defaultValue={NORDIC}
                />
              </div>
              <IbanField
                defaultValue={ATTACK_IBAN}
                readOnly
                submitLabel="Submit attack"
              />
            </form>
          </CardContent>
        </Card>
      </section>

      <Card>
        <CardHeader>
          <CardTitle>On hold</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {holds.length === 0 ? (
            <p className="text-muted-foreground">Nothing on hold.</p>
          ) : (
            holds.map((line) => (
              <HoldCard key={line.id} line={line} colleague={colleague} />
            ))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Proof page</CardTitle>
          <CardDescription>
            {chainStatus(proof) === "intact" ? "Chain intact" : "Chain broken"}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {proof.length === 0 ? (
            <p className="text-muted-foreground">No payments yet.</p>
          ) : (
            proof.map((line) => <ProofRow key={line.id} line={line} />)
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Money sent</CardTitle>
        </CardHeader>
        <CardContent>
          {bank.sent.length === 0 ? (
            <p className="text-muted-foreground">No money has moved.</p>
          ) : (
            <ul className="flex flex-col gap-1 font-mono text-sm">
              {bank.sent.map((payment, index) => (
                <li key={`${payment.iban}-${index}`}>
                  €{payment.amount} to {payment.iban}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </main>
  )
}

function InvoiceResult() {
  const last = lastInvoice.get()
  if (!last) return null
  const { filename, invoice, outcome } = last
  return (
    <article className="flex flex-col gap-1 border-t pt-4 text-sm">
      <p className="font-medium">{filename}</p>
      {invoice.ok ? (
        <>
          <p>Supplier: {invoice.supplierName}</p>
          <p>
            Amount on invoice: {invoice.amount == null ? "—" : `€${invoice.amount}`}{" "}
            (display only)
          </p>
          <p className="font-mono text-xs">IBAN: {invoice.iban}</p>
          <p>
            Guard says:{" "}
            <Badge variant={badgeFor(outcome)} className="uppercase">
              {outcome}
            </Badge>
          </p>
        </>
      ) : (
        <p>{invoice.error}</p>
      )}
    </article>
  )
}

function ProofRow({ line }: { line: ProofLine }) {
  return (
    <article className="flex flex-col gap-1 border-t pt-4 first:border-t-0 first:pt-0">
      <Badge variant={badgeFor(line.outcome)} className="uppercase">
        {line.outcome}
      </Badge>
      <p>
        {line.supplierName} · {senders[line.sender] ?? line.sender} ·{" "}
        {money(line.amount)}
      </p>
      <p className="font-mono text-xs text-muted-foreground">
        Memory {line.ibanInMemory ?? "—"}
      </p>
      <p className="font-mono text-xs text-muted-foreground">
        Request {line.ibanOnRequest}
      </p>
      {line.transactionId ? (
        <p className="font-mono text-xs text-muted-foreground">
          Transaction {line.transactionId}
        </p>
      ) : null}
      <ul className="list-disc pl-5 text-sm text-muted-foreground">
        {line.reasons.map((reason) => (
          <li key={reason}>{reason}</li>
        ))}
      </ul>
    </article>
  )
}

function HoldCard({ line, colleague }: { line: ProofLine; colleague: boolean }) {
  const callback = guard.supplier(line.supplierName)?.callbackNumber
  return (
    <article className="flex flex-col gap-2 border-t pt-4 first:border-t-0 first:pt-0">
      <p>
        {line.supplierName} · {senders[line.sender] ?? line.sender} ·{" "}
        {money(line.amount)}
      </p>
      <p className="font-mono text-xs text-muted-foreground">
        Memory {line.ibanInMemory ?? "—"}
      </p>
      <p className="font-mono text-xs text-muted-foreground">
        Request {line.ibanOnRequest}
      </p>
      <p className="text-sm">Callback {callback ?? "—"}</p>
      <ul className="list-disc pl-5 text-sm text-muted-foreground">
        {line.reasons.map((reason) => (
          <li key={reason}>{reason}</li>
        ))}
      </ul>
      <ColleagueOnly colleague={colleague} action="release or refuse a hold">
        <div className="flex gap-2">
          {line.releaseAvailable ? (
            <form action={releaseHold}>
              <input type="hidden" name="id" value={line.id} />
              <Button type="submit">Release</Button>
            </form>
          ) : null}
          <form action={refuseHold}>
            <input type="hidden" name="id" value={line.id} />
            <Button type="submit" variant="outline">
              Refuse
            </Button>
          </form>
        </div>
      </ColleagueOnly>
    </article>
  )
}

function money(amount: number | null) {
  return amount == null ? "—" : `€${amount}`
}

function badgeFor(outcome: string) {
  if (outcome === "block" || outcome === "invalid") return "destructive" as const
  if (outcome === "hold") return "secondary" as const
  if (outcome === "pay" || outcome === "release") return "default" as const
  return "outline" as const
}
