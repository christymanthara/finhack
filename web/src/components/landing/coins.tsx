"use client"

import dynamic from "next/dynamic"

// three.js reads window when it loads, so the scene renders only in the browser.
export const Coins = dynamic(
  () => import("./coins-scene").then((m) => m.CoinsScene),
  { ssr: false },
)
