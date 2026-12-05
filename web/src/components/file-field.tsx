"use client"

import { useEffect, useRef, useState } from "react"

/**
 * The invoice picker, in English whatever the browser's language: the
 * native input is visually hidden but still focusable and labelled, and the
 * chosen file's name shows beside the button. Upload stays off until a file
 * is chosen. When the form resets after its action, the name clears too.
 */
export function FileField({ id, name, accept }: { id: string; name: string; accept: string }) {
  const [file, setFile] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const form = input.current?.form
    if (!form) return
    const clear = () => setFile(null)
    form.addEventListener("reset", clear)
    return () => form.removeEventListener("reset", clear)
  }, [])
  return (
    <>
      <div className="file-pick flex flex-wrap items-center gap-3">
        <label htmlFor={id} className="btn btn--ghost btn--sm cursor-pointer">
          Choose file
        </label>
        <input
          ref={input}
          id={id}
          name={name}
          type="file"
          accept={accept}
          className="sr-only"
          onChange={(event) => setFile(event.target.files?.[0]?.name ?? null)}
        />
        <span className="min-w-0 truncate text-sm text-ink-2" aria-live="polite">
          {file ?? "No file chosen"}
        </span>
      </div>
      <button type="submit" className="btn self-start" disabled={!file}>
        Upload and pay
      </button>
    </>
  )
}
