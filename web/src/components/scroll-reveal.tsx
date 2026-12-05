"use client"

import { useEffect } from "react"

// Scroll reveals that work in every browser: a block below the fold waits
// hidden and rises into place the first time it enters the screen. It uses
// the Web Animations API, so it never writes to the DOM React hydrates and a
// server action's re-render leaves it alone. Blocks on screen at load are
// left as they are. Without scripting, or with reduced motion, nothing is
// hidden at all.

const SELECTOR = ".reveal, .reveal-side, .reveal-scale, .guide-step"
const EASE = "cubic-bezier(0.22, 1, 0.36, 1)"

function frames(el: Element): Keyframe[] {
  if (el.classList.contains("reveal-side")) {
    return [{ opacity: 0, transform: "translateX(-48px)" }, { opacity: 1, transform: "none" }]
  }
  if (el.classList.contains("reveal-scale")) {
    return [{ opacity: 0, transform: "translateY(48px) scale(0.92)" }, { opacity: 1, transform: "none" }]
  }
  return [{ opacity: 0, transform: "translateY(56px)" }, { opacity: 1, transform: "none" }]
}

// guide steps and other siblings of the same kind follow one another
function delay(el: Element): number {
  if (!el.classList.contains("guide-step")) return 0
  const index = Array.prototype.indexOf.call(el.parentElement?.children ?? [], el)
  return Math.max(index, 0) * 120
}

export function ScrollReveal() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return

    const seen = new WeakSet<Element>()
    const waiting = new Map<Element, Animation>()

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          const anim = waiting.get(entry.target)
          io.unobserve(entry.target)
          waiting.delete(entry.target)
          anim?.play()
        }
      },
      { rootMargin: "0px 0px -10% 0px", threshold: 0.05 },
    )

    const watch = (el: Element, onLoad: boolean) => {
      if (seen.has(el)) return
      seen.add(el)
      const below = el.getBoundingClientRect().top > window.innerHeight * 0.9
      if (onLoad && !below) return
      const anim = el.animate(frames(el), { duration: 900, delay: delay(el), easing: EASE, fill: "both" })
      anim.onfinish = () => anim.cancel()
      if (below) {
        anim.pause()
        waiting.set(el, anim)
        io.observe(el)
      }
    }

    document.querySelectorAll(SELECTOR).forEach((el) => watch(el, true))

    // blocks that arrive later (a client navigation, a new section)
    const mo = new MutationObserver((records) => {
      for (const r of records) {
        r.addedNodes.forEach((node) => {
          if (!(node instanceof Element)) return
          if (node.matches(SELECTOR)) watch(node, false)
          node.querySelectorAll(SELECTOR).forEach((el) => watch(el, false))
        })
      }
    })
    mo.observe(document.body, { childList: true, subtree: true })

    return () => {
      io.disconnect()
      mo.disconnect()
      waiting.forEach((anim) => anim.cancel())
      waiting.clear()
    }
  }, [])

  return null
}
