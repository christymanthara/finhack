"use client"

import { useEffect, useRef } from "react"

// The guard's state as one 3D object: the Sentry shield with its check.
// Sentry on: the shield is whole, periwinkle, the check in place. Sentry off:
// the two halves part, turn apricot and the check drops away. It sways
// slowly, leans toward the pointer and turns as the page scrolls. Colours
// come from the CSS tokens; with reduced motion it renders once per state.

function tokenColor(name: string): [number, number, number] {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  const ctx = document.createElement("canvas").getContext("2d")
  if (!ctx || !value) return [0.5, 0.5, 0.6]
  ctx.fillStyle = value
  ctx.fillRect(0, 0, 1, 1)
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data
  return [r / 255, g / 255, b / 255]
}

export function StatusShield({ on }: { on: boolean }) {
  const host = useRef<HTMLDivElement>(null)
  const state = useRef({ on, redraw: () => {} })

  useEffect(() => {
    state.current.on = on
    state.current.redraw()
  }, [on])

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
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
      renderer.toneMapping = THREE.ACESFilmicToneMapping
      renderer.toneMappingExposure = 0.95
      renderer.outputColorSpace = THREE.SRGBColorSpace
      renderer.domElement.setAttribute("aria-hidden", "true")
      el.appendChild(renderer.domElement)

      const scene = new THREE.Scene()
      const pmrem = new THREE.PMREMGenerator(renderer)
      const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
      scene.environment = envTex
      const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100)
      camera.position.set(0, 0, 11)
      const key = new THREE.DirectionalLight(0xffffff, 1.6)
      key.position.set(3, 5, 6)
      scene.add(key)

      const srgb = (rgb: [number, number, number]) => new THREE.Color().setRGB(...rgb, THREE.SRGBColorSpace)
      const onColor = srgb(tokenColor("--color-accent"))
      const offColor = srgb(tokenColor("--color-accent-2"))

      const shellMat = new THREE.MeshPhysicalMaterial({
        color: (state.current.on ? onColor : offColor).clone(),
        roughness: 0.3,
        metalness: 0.05,
        clearcoat: 0.8,
        clearcoatRoughness: 0.12,
        envMapIntensity: 0.3,
      })
      const checkMat = new THREE.MeshPhysicalMaterial({
        color: srgb(tokenColor("--color-accent-ink")),
        roughness: 0.2,
        clearcoat: 1,
      })

      // the logo's shield, in its 24-unit grid, split down the middle;
      // SVG y runs down, so it is flipped and centred on the shield
      const cx = 12
      const cy = 11.75
      const p = (x: number, y: number) => new THREE.Vector2(x - cx, cy - y)
      const half = (side: 1 | -1) => {
        const s = new THREE.Shape()
        const a = p(12, 3)
        s.moveTo(a.x, a.y)
        const b = p(12 - 7 * side, 6)
        s.lineTo(b.x, b.y)
        const c = p(12 - 7 * side, 11)
        s.lineTo(c.x, c.y)
        const c1 = p(12 - 7 * side, 15.4)
        const c2 = p(12 - 4 * side, 19.2)
        const d = p(12, 20.5)
        s.bezierCurveTo(c1.x, c1.y, c2.x, c2.y, d.x, d.y)
        s.lineTo(a.x, a.y)
        return s
      }
      const extrude = { depth: 1.6, bevelEnabled: true, bevelThickness: 0.5, bevelSize: 0.45, bevelSegments: 8, curveSegments: 32 }
      const leftGeo = new THREE.ExtrudeGeometry(half(1), extrude)
      const rightGeo = new THREE.ExtrudeGeometry(half(-1), extrude)
      leftGeo.translate(0, 0, -0.8)
      rightGeo.translate(0, 0, -0.8)

      const checkPath = new THREE.CurvePath<InstanceType<typeof THREE.Vector3>>()
      const v = (x: number, y: number) => {
        const q = p(x, y)
        return new THREE.Vector3(q.x, q.y, 1.45)
      }
      checkPath.add(new THREE.LineCurve3(v(8.6, 11.9), v(11, 14.3)))
      checkPath.add(new THREE.LineCurve3(v(11, 14.3), v(15.6, 9.6)))
      const checkGeo = new THREE.TubeGeometry(checkPath, 48, 0.62, 16, false)
      const capGeo = new THREE.SphereGeometry(0.62, 24, 24)

      const shield = new THREE.Group()
      shield.scale.setScalar(0.2)
      scene.add(shield)
      const left = new THREE.Mesh(leftGeo, shellMat)
      const right = new THREE.Mesh(rightGeo, shellMat)
      const check = new THREE.Group()
      check.add(new THREE.Mesh(checkGeo, checkMat))
      for (const [x, y] of [[8.6, 11.9], [11, 14.3], [15.6, 9.6]] as const) {
        const cap = new THREE.Mesh(capGeo, checkMat)
        cap.position.copy(v(x, y))
        check.add(cap)
      }
      shield.add(left, right, check)

      let tiltX = 0
      let tiltY = 0
      let scroll = 0
      const onPointer = (e: PointerEvent) => {
        const rect = el.getBoundingClientRect()
        tiltY = ((e.clientX - rect.left) / rect.width - 0.5) * 0.5
        tiltX = ((e.clientY - rect.top) / rect.height - 0.5) * 0.35
      }
      const onScroll = () => {
        scroll = Math.min(window.scrollY / Math.max(window.innerHeight, 1), 1.5)
      }
      if (!reduce) {
        window.addEventListener("pointermove", onPointer, { passive: true })
        window.addEventListener("scroll", onScroll, { passive: true })
      }

      const resize = () => {
        const w = el.clientWidth
        const h = el.clientHeight
        if (!w || !h) return
        renderer.setSize(w, h, false)
        camera.aspect = w / h
        camera.updateProjectionMatrix()
        renderer.render(scene, camera)
      }
      resize()
      const ro = new ResizeObserver(resize)
      ro.observe(el)

      let open = state.current.on ? 0 : 1
      let last = performance.now()
      const pose = (t: number, instant: boolean) => {
        const dt = Math.min((t - last) / 1000, 0.05)
        last = t
        const target = state.current.on ? 0 : 1
        open = instant ? target : open + (target - open) * Math.min(dt * 3.2, 1)
        shellMat.color.lerpColors(onColor, offColor, open)

        // the halves part and turn outward; the check drops and shrinks
        left.position.x = -open * 2.6
        right.position.x = open * 2.6
        left.rotation.y = -open * 0.5
        right.rotation.y = open * 0.5
        left.rotation.z = open * 0.12
        right.rotation.z = -open * 0.12
        check.position.y = -open * 5
        check.scale.setScalar(Math.max(1 - open * 1.1, 0.0001))

        const sway = instant ? 0 : Math.sin(t * 0.0005) * 0.22
        shield.rotation.y += (tiltY + sway + scroll * 1.1 - shield.rotation.y) * (instant ? 1 : 0.06)
        shield.rotation.x += (tiltX - scroll * 0.25 - shield.rotation.x) * (instant ? 1 : 0.06)
        shield.position.y = instant ? 0 : Math.sin(t * 0.0009) * 0.08
        renderer.render(scene, camera)
      }

      let raf = 0
      let running = false
      const loop = (t: number) => {
        pose(t, false)
        raf = requestAnimationFrame(loop)
      }
      const start = () => {
        if (running || reduce) return
        running = true
        last = performance.now()
        raf = requestAnimationFrame(loop)
      }
      const pause = () => {
        running = false
        cancelAnimationFrame(raf)
      }
      pose(performance.now(), true)
      el.dataset.ready = "true"
      state.current.redraw = () => {
        if (reduce) pose(performance.now(), true)
      }

      const io = new IntersectionObserver(([entry]) => (entry.isIntersecting ? start() : pause()))
      io.observe(el)

      cleanup = () => {
        pause()
        state.current.redraw = () => {}
        io.disconnect()
        ro.disconnect()
        window.removeEventListener("pointermove", onPointer)
        window.removeEventListener("scroll", onScroll)
        ;[leftGeo, rightGeo, checkGeo, capGeo].forEach((g) => g.dispose())
        ;[shellMat, checkMat].forEach((m) => m.dispose())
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
  }, [])

  return (
    <div
      ref={host}
      className="status-orbs relative mx-auto h-[170px] w-full max-w-[380px] sm:h-[220px] lg:h-[320px]"
      aria-hidden
    />
  )
}
