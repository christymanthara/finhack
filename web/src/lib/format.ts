/** Display helpers shared by the landing and the demo screen. */

const euro = new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR" })

/** "€1,000.00", or a dash when the amount is unknown. */
export function formatEuro(amount: number | null | undefined) {
  return amount == null ? "–" : euro.format(amount)
}

/** An IBAN in groups of four, as banks print it. */
export function groupIban(iban: string | null | undefined) {
  return iban ? iban.replace(/\s+/g, "").replace(/(.{4})/g, "$1 ").trim() : "–"
}
