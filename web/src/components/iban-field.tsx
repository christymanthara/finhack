"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ibanProblem } from "@/lib/iban"

/** The IBAN input and submit button, with a live format check. */
export function IbanField({
  defaultValue,
  readOnly,
  submitLabel,
}: {
  defaultValue: string
  readOnly?: boolean
  submitLabel: string
}) {
  const [value, setValue] = useState(defaultValue)
  const problem = ibanProblem(value)
  return (
    <>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="iban">IBAN</Label>
        <Input
          id="iban"
          name="iban"
          value={value}
          readOnly={readOnly}
          autoComplete="off"
          onChange={(event) => setValue(event.target.value)}
          className="font-mono"
        />
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {value ? (problem ?? "Format looks right.") : ""}
        </p>
      </div>
      <Button type="submit" className="self-start" disabled={problem !== null}>
        {submitLabel}
      </Button>
    </>
  )
}
