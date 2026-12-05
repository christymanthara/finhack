"use client"

import { useEffect, useRef } from "react"

// A minimal 3D mark of the guard's state: a glossy core inside a thin ring,
// two small spheres orbiting it. Sentry on: periwinkle, the ring closed and
// level, the orbit tight. Sentry off: apricot, the ring tilts open and the
// orbit drifts wide. It leans toward the pointer. Colours come from the CSS
// tokens; with reduced motion it renders once and stays still.

function tokenColor(name: string): [number, number, number] {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  const ctx = document.createElement("canvas").getContext("2d")
  if (!ctx || !value) return [0.5, 0.5, 0.6]
  ctx.fillStyle = value
  ctx.fillRect(0, 0, 1, 1)
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data
  return [r / 255, g / 255, b / 255]
}

export function StatusOrbs({ on }: { on: boolean }) {
  const host = useRef<HTMLDivElement>(null)
  const state = useRef({ on })

  useEffect(() => {
    state.current.on = on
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
      renderer.toneMappingExposure = 1.1
      renderer.outputColorSpace = THREE.SRGBColorSpace
      renderer.domElement.setAttribute("aria-hidden", "true")
      el.appendChild(renderer.domElement)

      const scene = new THREE.Scene()
      const pmrem = new THREE.PMREMGenerator(renderer)
      const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
      scene.environment = envTex
      const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100)
      camera.position.set(0, 0, 9)
      const key = new THREE.DirectionalLight(0xffffff, 1.3)
      key.position.set(3, 5, 4)
      scene.add(key)

      const srgb = (rgb: [number, number, number]) => new THREE.Color().setRGB(...rgb, THREE.SRGBColorSpace)
      const onColor = srgb(tokenColor("--color-accent"))
      const offColor = srgb(tokenColor("--color-accent-2"))

      const coreMat = new THREE.MeshPhysicalMaterial({
        color: (state.current.on ? onColor : offColor).clone(),
        roughness: 0.32,
        clearcoat: 0.6,
        clearcoatRoughness: 0.1,
        envMapIntensity: 0.45,
      })
      const ringMat = new THREE.MeshPhysicalMaterial({
        color: srgb(tokenColor("--color-ink")),
        roughness: 0.2,
        metalness: 0.9,
        clearcoat: 1,
      })
      const boneMat = new THREE.MeshPhysicalMaterial({ color: srgb(tokenColor("--color-ink")), roughness: 0.12, clearcoat: 1 })
      const slateMat = new THREE.MeshPhysicalMaterial({ color: srgb(tokenColor("--color-paper-3")), roughness: 0.25, metalness: 0.6, clearcoat: 1 })

      const sphere = new THREE.SphereGeometry(1, 64, 64)
      const torus = new THREE.TorusGeometry(1.75, 0.035, 24, 160)

      const group = new THREE.Group()
      scene.add(group)
      const core = new THREE.Mesh(sphere, coreMat)
      group.add(core)
      const ring = new THREE.Mesh(torus, ringMat)
      group.add(ring)
      const satA = new THREE.Mesh(sphere, boneMat)
      satA.scale.setScalar(0.22)
      const satB = new THREE.Mesh(sphere, slateMat)
      satB.scale.setScalar(0.16)
      group.add(satA, satB)

      let tiltX = 0
      let tiltY = 0
      const onPointer = (e: PointerEvent) => {
        const rect = el.getBoundingClientRect()
        tiltY = ((e.clientX - rect.left) / rect.width - 0.5) * 0.6
        tiltX = ((e.clientY - rect.top) / rect.height - 0.5) * 0.4
      }
      if (!reduce) window.addEventListener("pointermove", onPointer, { passive: true })

      const resize = () => {
        const w = el.clientWidth
        const h = el.clientHeight
        if (!w || !h) return
        renderer.setSize(w, h, false)
        camera.aspect = w / h
        camera.updateProjectionMatrix()
      }
      resize()
      const ro = new ResizeObserver(resize)
      ro.observe(el)

      // eased values that follow the on/off state
      let open = state.current.on ? 0 : 1
      let angle = 0
      let last = performance.now()
      const draw = (t: number) => {
        const dt = Math.min((t - last) / 1000, 0.05)
        last = t
        const target = state.current.on ? 0 : 1
        open += (target - open) * Math.min(dt * 3, 1)
        coreMat.color.lerpColors(onColor, offColor, open)

        angle += dt * (0.9 - open * 0.55)
        const radius = 1.75 + open * 0.9
        satA.position.set(Math.cos(angle) * radius, Math.sin(angle * 1.3) * 0.35, Math.sin(angle) * radius)
        satB.position.set(Math.cos(angle * 0.7 + 2.4) * (radius + 0.3), Math.cos(angle) * 0.5, Math.sin(angle * 0.7 + 2.4) * (radius + 0.3))

        ring.rotation.x = Math.PI / 2 - 0.35 + open * 0.9 + Math.sin(t * 0.0006) * 0.04
        ring.rotation.y = open * 0.5
        ring.scale.setScalar(1 + open * 0.12)
        core.scale.setScalar(1 + Math.sin(t * 0.0012) * 0.015)

        group.rotation.x += (tiltX - group.rotation.x) * 0.05
        group.rotation.y += (tiltY - group.rotation.y) * 0.05
        renderer.render(scene, camera)
      }

      let raf = 0
      let running = false
      const loop = (t: number) => {
        draw(t)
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
      draw(performance.now())
      el.dataset.ready = "true"
      // in reduced motion, still redraw when the state changes
      const watch = reduce
        ? window.setInterval(() => {
            open = state.current.on ? 0 : 1
            draw(performance.now())
          }, 500)
        : 0

      const io = new IntersectionObserver(([entry]) => (entry.isIntersecting ? start() : pause()))
      io.observe(el)

      cleanup = () => {
        pause()
        window.clearInterval(watch)
        io.disconnect()
        ro.disconnect()
        window.removeEventListener("pointermove", onPointer)
        sphere.dispose()
        torus.dispose()
        ;[coreMat, ringMat, boneMat, slateMat].forEach((m) => m.dispose())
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
      className="status-orbs relative mx-auto h-[150px] w-full max-w-[380px] sm:h-[200px] lg:h-[300px]"
      aria-hidden
    />
  )
}
