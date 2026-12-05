"use client"

import { useEffect, useState } from "react"
import { AnimatePresence, motion } from "motion/react"

const DURATION = 1400

export function Preloader() {
  const [count, setCount] = useState(0)
  const [done, setDone] = useState(false)

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    const start = performance.now()
    let frame = 0
    const tick = (now: number) => {
      const t = reduce ? 1 : Math.min((now - start) / DURATION, 1)
      setCount(Math.round(100 * (1 - Math.pow(1 - t, 3))))
      if (t < 1) frame = requestAnimationFrame(tick)
      else setTimeout(() => setDone(true), 180)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [])

  return (
    <AnimatePresence>
      {done ? null : (
        <motion.div
          key="preloader"
          className="fixed inset-0 z-50 flex items-end justify-between bg-black p-6 text-white sm:p-10"
          exit={{ y: "-100%" }}
          transition={{ duration: 0.8, ease: [0.76, 0, 0.24, 1] }}
        >
          <p className="max-w-[16ch] text-lg text-white/60">
            Checking the bank details before anyone gets paid
          </p>
          <span className="text-[22vw] leading-[0.8] font-semibold tabular-nums sm:text-[14vw]">
            {String(count).padStart(3, "0")}
          </span>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
