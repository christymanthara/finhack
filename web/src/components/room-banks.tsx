import { QrCode } from "@/components/qr-code"
import { BANKS, visitPath, type RoomBank } from "@/lib/banks"
import { balanceOf, bank as sentryLedger, guard, openBank, visitors } from "@/lib/demo"
import { formatEuro, groupIban } from "@/lib/format"

/** The two room banks side by side, each with the code a phone scans (#24, #43). */
export function RoomBanks({ origin, reachable }: { origin: string; reachable: boolean }) {
  return (
    <section id="room" aria-labelledby="room-title" className="reveal flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h2 id="room-title" className="text-2xl">Two banks, two codes</h2>
        <p className="text-muted">
          Scan a code to open one account at that bank. The same payment requests run at both, so
          the room can compare the bank with the guard to the bank without it.
        </p>
      </div>
      {!reachable ? (
        <p role="alert" className="text-error">
          This laptop has no network address, so a phone cannot reach these codes. Join the room
          Wi-Fi, or set PUBLIC_BASE_URL.
        </p>
      ) : null}
      <div className="grid gap-6 lg:grid-cols-2">
        {BANKS.map((bank) => (
          <BankCard key={bank.id} bank={bank} origin={origin} />
        ))}
      </div>
      <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-ink-2">
        <li>The AI buyer pays Nordic Paper at the IBAN in supplier memory. The guard pays.</li>
        <li>Everyone sends their own IBAN as Nordic Paper&apos;s new bank. The guard holds each one.</li>
        <li>One IBAN is on the scam list. That request is a block.</li>
        <li>A colleague turns Sentry off and one person sends again. The money goes out.</li>
        <li>A colleague refuses a hold. Supplier memory stays on Nordic Paper.</li>
      </ol>
    </section>
  )
}

function BankCard({ bank, origin }: { bank: RoomBank; origin: string }) {
  const url = origin + visitPath(bank.id)
  const on = bank.sentry && guard.sentryIsOn()
  const accounts = visitors.at(bank.id)
  const ledger = bank.sentry ? sentryLedger : openBank
  const sent = ledger.sent.reduce((sum, payment) => sum + payment.amount, 0)
  return (
    <article className="panel flex flex-col gap-5" aria-label={bank.name}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-display text-xl font-medium">{bank.name}</h3>
        <span className={`status-pill ${on ? "status-pill--on" : "status-pill--off"}`}>
          <span className="status-pill__dot" aria-hidden />
          {on ? "Sentry on" : "Sentry off"}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-5">
        <QrCode url={url} label={`QR code for ${bank.name}`} />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <a href={visitPath(bank.id)} className="link num text-sm [overflow-wrap:anywhere]">{url}</a>
          <p className="text-sm text-muted">
            {accounts.length} {accounts.length === 1 ? "account" : "accounts"} opened ·{" "}
            <span className="num">{formatEuro(sent)}</span> sent
          </p>
        </div>
      </div>
      {accounts.length > 0 ? (
        <ul className="divide-y divide-rule border-y border-rule">
          {accounts.map((account) => (
            <li key={account.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2 text-sm">
              <span>{account.label}</span>
              <span className="num text-muted">{groupIban(account.iban)}</span>
              <span className="num">{formatEuro(balanceOf(account.iban))}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">No account opened yet.</p>
      )}
    </article>
  )
}
