"use client"

import { useEffect, useRef } from "react"
import { Canary, type CanaryMood } from "@/components/canary"

/** The canary's eyes follow the pointer. */
export function TrackingCanary({
  mood,
  className,
}: {
  mood: CanaryMood
  className?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const onMove = (e: PointerEvent) => {
      const eyes = el.querySelector<SVGGElement>(".canary-eyes")
      if (!eyes) return
      const box = el.getBoundingClientRect()
      const dx = e.clientX - (box.left + box.width / 2)
      const dy = e.clientY - (box.top + box.height * 0.38)
      const len = Math.hypot(dx, dy) || 1
      const r = 2.4
      eyes.style.transform = `translate(${(dx / len) * r}px, ${(dy / len) * r}px)`
    }
    window.addEventListener("pointermove", onMove)
    return () => window.removeEventListener("pointermove", onMove)
  }, [])
  return (
    <div ref={ref} className={className}>
      <Canary mood={mood} className="h-full w-full" />
    </div>
  )
}
