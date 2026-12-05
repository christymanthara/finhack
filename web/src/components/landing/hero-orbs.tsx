"use client"

import { useEffect, useRef } from "react"

// Glossy spheres across the hero. A cluster gathers behind the invoice card
// (the apricot one is the held payment); smaller spheres drift around the
// edges of the screen, above and below the text, never on it. Spheres move
// away from the pointer, and as the page scrolls they scatter and rise.
// Colours come from the CSS tokens. With reduced motion everything settles
// once and stays still.
//
// As a backdrop (on /demo) there is no cluster: every sphere wanders slowly
// across the whole fixed screen behind the page, scrolling stirs them, and
// while the guard is on the periwinkle spheres glow apricot.

type Ball = {
  r: number
  p: [number, number, number]
  v: [number, number, number]
  // a drifter has a home, as fractions of the visible width and height
  home?: [number, number, number]
  phase: number
}

// Homes kept clear of the text column. Wide: text sits at x -0.40..-0.02,
// y -0.28..0.22. Narrow: text fills the top of the hero.
const WIDE_HOMES: [number, number, number][] = [
  [-0.44, 0.38, -1], [-0.27, 0.42, -2.5], [-0.1, 0.36, 0], [0.04, 0.44, -3],
  [-0.46, -0.38, 0], [-0.3, -0.43, -2], [-0.12, -0.4, -1], [0.02, -0.2, -2],
  [0.03, 0.12, -4], [0.47, -0.42, -1], [0.48, 0.1, -2], [-0.49, 0.02, -3],
]
const NARROW_HOMES: [number, number, number][] = [
  [-0.56, 0.36, -3], [0.56, 0.44, -3], [0.55, 0.1, -2], [-0.55, -0.02, -2],
  [-0.44, -0.24, -1], [0.46, -0.3, -2], [-0.38, -0.46, 0], [0.36, -0.46, -1],
]

function tokenColor(name: string): [number, number, number] {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  const ctx = document.createElement("canvas").getContext("2d")
  if (!ctx || !value) return [0.5, 0.5, 0.6]
  ctx.fillStyle = value
  ctx.fillRect(0, 0, 1, 1)
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data
  return [r / 255, g / 255, b / 255]
}

export function HeroOrbs({ backdrop = false, warm = false }: { backdrop?: boolean; warm?: boolean }) {
  const host = useRef<HTMLDivElement>(null)
  const state = useRef({ warm, redraw: () => {} })

  useEffect(() => {
    state.current.warm = warm
    state.current.redraw()
  }, [warm])

  useEffect(() => {
    const el = host.current
    if (!el) return
    let stop = false
    let cleanup = () => {}

    ;(async () => {
      const THREE = await import("three")
      const { RoomEnvironment } = await import("three/examples/jsm/environments/RoomEnvironment.js")
      if (stop) return

      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      let renderer: InstanceType<typeof THREE.WebGLRenderer>
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" })
      } catch {
        return
      }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, backdrop ? 1.5 : 2))
      renderer.toneMapping = THREE.ACESFilmicToneMapping
      renderer.toneMappingExposure = 1.1
      renderer.outputColorSpace = THREE.SRGBColorSpace
      renderer.domElement.setAttribute("aria-hidden", "true")
      el.appendChild(renderer.domElement)

      const scene = new THREE.Scene()
      const pmrem = new THREE.PMREMGenerator(renderer)
      const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
      scene.environment = envTex

      const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100)
      camera.position.set(0, 0, 22)

      const key = new THREE.DirectionalLight(0xffffff, 1.4)
      key.position.set(4, 8, 6)
      scene.add(key)
      const rim = new THREE.DirectionalLight(
        new THREE.Color().setRGB(...tokenColor("--color-accent"), THREE.SRGBColorSpace),
        2.2,
      )
      rim.position.set(-6, -2, -4)
      scene.add(rim)

      const mat = (rgb: [number, number, number], rough: number, metal: number) =>
        new THREE.MeshPhysicalMaterial({
          color: new THREE.Color().setRGB(...rgb, THREE.SRGBColorSpace),
          roughness: rough,
          metalness: metal,
          clearcoat: 1,
          clearcoatRoughness: 0.08,
        })
      const slate = mat(tokenColor("--color-paper-3"), 0.25, 0.6)
      const periwinkle = mat(tokenColor("--color-accent"), 0.22, 0)
      const bone = mat(tokenColor("--color-ink"), 0.12, 0)
      const apricot = mat(tokenColor("--color-accent-2"), 0.15, 0.05)
      const calm = periwinkle.color.clone()
      const warn = apricot.color.clone()
      let heat = state.current.warm ? 1 : 0
      periwinkle.color.lerpColors(calm, warn, heat)
      const geo = new THREE.SphereGeometry(1, backdrop ? 40 : 64, backdrop ? 40 : 64)

      let seed = 7
      const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
      const balls: Ball[] = []
      const meshes: InstanceType<typeof THREE.Mesh>[] = []
      const add = (
        material: InstanceType<typeof THREE.MeshPhysicalMaterial>,
        r: number,
        home?: [number, number, number],
      ) => {
        const m = new THREE.Mesh(geo, material)
        m.scale.setScalar(r)
        scene.add(m)
        meshes.push(m)
        balls.push({
          r,
          p: [(rand() - 0.5) * 10, (rand() - 0.5) * 8, (rand() - 0.5) * 3],
          v: [0, 0, 0],
          home,
          phase: rand() * Math.PI * 2,
        })
      }

      // the cluster behind the card; as a backdrop these get homes of their
      // own all over the screen instead
      const roam = (): [number, number, number] => [(rand() - 0.5) * 0.75, (rand() - 0.5) * 0.75, -1 - rand() * 4]
      const cluster = [periwinkle, bone, slate, periwinkle, bone, periwinkle, slate, bone, periwinkle, bone, slate, periwinkle, bone, periwinkle, slate, bone]
      cluster.forEach((m) => (backdrop ? add(m, 0.3 + rand() * 0.6, roam()) : add(m, 0.35 + rand() * 0.8)))
      add(apricot, backdrop ? 0.7 : 0.85, backdrop ? roam() : undefined)

      // drifters across the rest of the screen
      const wideAtStart = el.clientWidth >= 1024
      const homes = wideAtStart ? WIDE_HOMES : NARROW_HOMES
      const drifterMats = [bone, periwinkle, slate, bone, periwinkle, slate]
      homes.forEach((h, i) => add(drifterMats[i % drifterMats.length], 0.22 + rand() * 0.42, h))

      const center = new THREE.Vector3()
      const pointer = new THREE.Vector3(999, 999, 0)
      let visibleW = 10
      let visibleH = 10
      let scroll = 0

      const resize = () => {
        const w = el.clientWidth
        const h = el.clientHeight
        if (!w || !h) return
        renderer.setSize(w, h, false)
        camera.aspect = w / h
        camera.updateProjectionMatrix()
        visibleH = 2 * Math.tan((camera.fov * Math.PI) / 360) * camera.position.z
        visibleW = visibleH * camera.aspect
        const wide = w >= 1024
        center.set(wide ? visibleW * 0.3 : visibleW * 0.22, wide ? visibleH * 0.2 : -visibleH * 0.16, -2)
      }
      resize()
      const ro = new ResizeObserver(resize)
      ro.observe(el)

      const onPointer = (e: PointerEvent) => {
        const rect = el.getBoundingClientRect()
        const x = (e.clientX - rect.left) / rect.width - 0.5
        const y = (e.clientY - rect.top) / rect.height - 0.5
        pointer.set(x * visibleW, -y * visibleH, 0)
      }
      const onLeave = () => pointer.set(999, 999, 0)
      // as a backdrop the spheres fade out on the way down the page, so the
      // text further down has a clean ground: full until 15% of the page,
      // gone by 55%, and not drawn at all once gone
      let fade = 1
      const onScroll = () => {
        const h = el.clientHeight || 1
        scroll = backdrop ? Math.max(window.scrollY / h, 0) : Math.min(Math.max(window.scrollY / h, 0), 1)
        if (!backdrop) return
        const room = Math.max(document.documentElement.scrollHeight - window.innerHeight, 1)
        const k = Math.min(Math.max((window.scrollY / room - 0.15) / 0.4, 0), 1)
        fade = 1 - k * k * (3 - 2 * k)
        renderer.domElement.style.opacity = String(fade)
      }
      if (!reduce) {
        window.addEventListener("pointermove", onPointer, { passive: true })
        document.addEventListener("pointerleave", onLeave)
      }
      if (!reduce || backdrop) window.addEventListener("scroll", onScroll, { passive: true })

      const step = (t: number) => {
        heat += ((state.current.warm ? 1 : 0) - heat) * 0.05
        periwinkle.color.lerpColors(calm, warn, heat)
        // the hero's cluster drifts and is carried up as the page scrolls
        const cx = center.x + Math.sin(t * 0.0003) * 0.4
        const cy = center.y + Math.cos(t * 0.00025) * 0.3 + scroll * visibleH * 0.35
        for (const b of balls) {
          if (b.home && backdrop) {
            // every sphere wanders its own slow loop across the screen, and
            // scrolling stirs the loops
            const speed = 0.00006 + (b.phase / (Math.PI * 2)) * 0.00007
            const hx =
              (b.home[0] + Math.sin(t * speed + b.phase) * 0.2 + Math.sin(scroll * 1.3 + b.phase) * 0.07) * visibleW
            const hy =
              (b.home[1] + Math.cos(t * speed * 1.3 + b.phase * 1.7) * 0.2 + Math.cos(scroll * 1.1 + b.phase) * 0.09) * visibleH
            b.v[0] += (hx - b.p[0]) * 0.002
            b.v[1] += (hy - b.p[1]) * 0.002
            b.v[2] += (b.home[2] - b.p[2]) * 0.002
          } else if (b.home) {
            // drifters float around their homes and rise faster than the page
            const spread = 1 + scroll * 0.35
            const hx = b.home[0] * visibleW * spread + Math.sin(t * 0.0004 + b.phase) * 0.35
            const hy = b.home[1] * visibleH * spread + Math.cos(t * 0.00035 + b.phase) * 0.3 + scroll * visibleH * 0.6
            b.v[0] += (hx - b.p[0]) * 0.002
            b.v[1] += (hy - b.p[1]) * 0.002
            b.v[2] += (b.home[2] - b.p[2]) * 0.002
          } else {
            b.v[0] += (cx - b.p[0]) * 0.0011
            b.v[1] += (cy - b.p[1]) * 0.0011
            b.v[2] += (center.z - b.p[2]) * 0.0016
            // scrolling scatters the hero's cluster outward
            if (scroll > 0.01) {
              b.v[0] += (b.p[0] - cx) * 0.003 * scroll
              b.v[1] += (b.p[1] - cy) * 0.003 * scroll
            }
          }
          const dx = b.p[0] - pointer.x
          const dy = b.p[1] - pointer.y
          const d = Math.hypot(dx, dy)
          const reach = 2.6 + b.r
          if (d < reach && d > 0.001) {
            const f = ((reach - d) / reach) * 0.05
            b.v[0] += (dx / d) * f
            b.v[1] += (dy / d) * f
          }
        }
        for (let i = 0; i < balls.length; i++) {
          for (let j = i + 1; j < balls.length; j++) {
            const a = balls[i]
            const b = balls[j]
            const dx = b.p[0] - a.p[0]
            const dy = b.p[1] - a.p[1]
            const dz = b.p[2] - a.p[2]
            const d = Math.hypot(dx, dy, dz) || 0.001
            const min = a.r + b.r + 0.04
            if (d < min) {
              const push = (min - d) / 2
              const nx = dx / d
              const ny = dy / d
              const nz = dz / d
              a.p[0] -= nx * push; a.p[1] -= ny * push; a.p[2] -= nz * push
              b.p[0] += nx * push; b.p[1] += ny * push; b.p[2] += nz * push
            }
          }
        }
        balls.forEach((b, i) => {
          for (let k = 0; k < 3; k++) {
            b.v[k] *= 0.9
            b.p[k] += b.v[k]
          }
          meshes[i].position.set(b.p[0], b.p[1], b.p[2])
        })
      }

      let raf = 0
      let running = false
      const loop = (t: number) => {
        step(t)
        if (fade > 0) renderer.render(scene, camera)
        raf = requestAnimationFrame(loop)
      }
      const start = () => {
        if (running || reduce) return
        running = true
        raf = requestAnimationFrame(loop)
      }
      const pause = () => {
        running = false
        cancelAnimationFrame(raf)
      }

      onScroll()
      for (let i = 0; i < 400; i++) step(0)
      renderer.render(scene, camera)
      el.dataset.ready = "true"
      state.current.redraw = () => {
        if (!reduce) return
        heat = state.current.warm ? 1 : 0
        step(0)
        renderer.render(scene, camera)
      }

      const io = new IntersectionObserver(([entry]) => (entry.isIntersecting ? start() : pause()))
      io.observe(el)

      cleanup = () => {
        pause()
        state.current.redraw = () => {}
        io.disconnect()
        ro.disconnect()
        window.removeEventListener("pointermove", onPointer)
        document.removeEventListener("pointerleave", onLeave)
        window.removeEventListener("scroll", onScroll)
        geo.dispose()
        ;[slate, periwinkle, bone, apricot].forEach((m) => m.dispose())
        envTex.dispose()
        pmrem.dispose()
        renderer.dispose()
        renderer.domElement.remove()
      }
    })()

    return () => {
      stop = true
      cleanup()
    }
  }, [backdrop])

  return (
    <div
      ref={host}
      className={backdrop ? "hero-orbs hero-orbs--backdrop -z-10" : "hero-orbs absolute inset-0 -z-10"}
      aria-hidden
    />
  )
}
