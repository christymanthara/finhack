// One word per outcome, and the signal it takes: periwinkle is done,
// apricot is waiting, error is stopped.
export const outcomes: Record<string, { label: string; tone: "done" | "open" | "stop" | "quiet" }> = {
  pay: { label: "Paid", tone: "done" },
  release: { label: "Released", tone: "done" },
  hold: { label: "Held", tone: "open" },
  block: { label: "Blocked", tone: "stop" },
  refuse: { label: "Refused", tone: "stop" },
  invalid: { label: "Invalid IBAN", tone: "stop" },
  no_supplier: { label: "Unknown supplier", tone: "open" },
  sentry_off: { label: "Paid, Sentry off", tone: "quiet" },
}
