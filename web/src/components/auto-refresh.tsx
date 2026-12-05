"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"

/** Re-reads the server page every few seconds so the room sees phones' results. */
export function AutoRefresh({ seconds = 4 }: { seconds?: number }) {
  const router = useRouter()
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh()
    }, seconds * 1000)
    return () => clearInterval(timer)
  }, [router, seconds])
  return null
}
