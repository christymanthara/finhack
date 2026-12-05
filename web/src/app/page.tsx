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
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  paySeeded,
  refuseHold,
  releaseHold,
  setSentry,
  submitAttack,
} from "@/app/actions"
import { getState, type Hold, type ProofLine } from "@/lib/guard"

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
  const state = await getState()
  if (!state) {
    return (
      <main className="mx-auto flex w-full max-w-5xl flex-col gap-2 px-4 py-10">
        <h1 className="text-3xl font-semibold tracking-tight">Sentry</h1>
        <p className="text-muted-foreground">
          The guard is not running. Start it from the repo root with{" "}
          <code>python demo.py</code>, then reload this page.
        </p>
      </main>
    )
  }
  const board = state.scoreboard
  const on = state.sentryOn
  const memory = state.supplier
  const proof = state.proof
  const holds = state.holds
  const attackerIban = state.attackerIban
  const supplierName = state.supplierName
  const moneySent = state.moneySent

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-10">
      <header className="flex flex-col gap-1">
        <h1 className="text-3xl font-semibold tracking-tight">Sentry</h1>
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
      </section>

      <Card>
        <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-medium">{on ? "Sentry on" : "Sentry off"}</p>
            <p className="text-muted-foreground">
              Off means the guard does not run.
            </p>
          </div>
          <form action={setSentry}>
            <input type="hidden" name="on" value={on ? "0" : "1"} />
            <Button type="submit">
              {on ? "Turn Sentry off" : "Turn Sentry on"}
            </Button>
          </form>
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
              Pay the seeded invoice. The IBAN and the name match memory.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form action={paySeeded}>
              <Button type="submit">Pay Nordic Paper</Button>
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
                  defaultValue={supplierName}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="iban">IBAN</Label>
                <Input
                  id="iban"
                  name="iban"
                  defaultValue={attackerIban}
                  readOnly
                  className="font-mono"
                />
              </div>
              <Button type="submit" className="self-start">
                Submit attack
              </Button>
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
            holds.map((line) => <HoldCard key={line.id} line={line} />)
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Proof page</CardTitle>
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
          {moneySent.length === 0 ? (
            <p className="text-muted-foreground">No money has moved.</p>
          ) : (
            <ul className="flex flex-col gap-1 font-mono text-sm">
              {moneySent.map((payment, index) => (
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
      <ul className="list-disc pl-5 text-sm text-muted-foreground">
        {line.reasons.map((reason) => (
          <li key={reason}>{reason}</li>
        ))}
      </ul>
    </article>
  )
}

function HoldCard({ line }: { line: Hold }) {
  const callback = line.callbackNumber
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
