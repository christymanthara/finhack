import type { ProofLine } from "./sentry"

export type TimelineStep = {
  kind: "held" | "released" | "refused" | "open"
  label: string
  at?: string
  by?: string
  recordId?: number
}

/**
 * What happened to a request the guard held, from the proof record alone:
 * held at a time, then refused or released at a time by someone, or still open.
 * A hold shows the whole story. The release or refuse line points back at its hold.
 */
export function holdTimeline(line: ProofLine, all: readonly ProofLine[]): TimelineStep[] {
  if (line.outcome === "hold") {
    const steps: TimelineStep[] = [
      {
        kind: "held",
        label: line.stage === 2 ? "Held by stage 2" : "Held",
        at: line.recordedAt,
        by: line.sender,
        recordId: line.id,
      },
    ]
    const closer = all.find((later) => later.resolves === line.id)
    if (!closer) {
      steps.push({ kind: "open", label: "Still waiting for a colleague" })
    } else {
      steps.push({
        kind: closer.outcome === "release" ? "released" : "refused",
        label: closer.outcome === "release" ? "Released, money sent" : "Refused, nothing sent",
        at: closer.recordedAt,
        by: closer.sender,
        recordId: closer.id,
      })
    }
    return steps
  }
  if ((line.outcome === "release" || line.outcome === "refuse") && line.resolves !== null) {
    const hold = all.find((earlier) => earlier.id === line.resolves)
    if (!hold) return []
    return [
      { kind: "held", label: `Hold #${hold.id}`, at: hold.recordedAt, by: hold.sender, recordId: hold.id },
      {
        kind: line.outcome === "release" ? "released" : "refused",
        label: line.outcome === "release" ? "Released" : "Refused",
        at: line.recordedAt,
        by: line.sender,
        recordId: line.id,
      },
    ]
  }
  return []
}
