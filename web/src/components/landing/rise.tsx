"use client"

import { motion, useReducedMotion } from "motion/react"

/** Lines that rise into place once, after the preloader lifts. */
export function Rise({
  lines,
  className,
  delay = 1.55,
}: {
  lines: string[]
  className?: string
  delay?: number
}) {
  const reduce = useReducedMotion()
  return (
    <span className={className}>
      {lines.map((line, i) => (
        <span key={line} className="block overflow-hidden pb-[0.08em]">
          <motion.span
            className="block"
            initial={reduce ? false : { y: "105%" }}
            animate={{ y: 0 }}
            transition={{
              duration: 0.9,
              delay: delay + i * 0.09,
              ease: [0.22, 1, 0.36, 1],
            }}
          >
            {line}
          </motion.span>
        </span>
      ))}
    </span>
  )
}
