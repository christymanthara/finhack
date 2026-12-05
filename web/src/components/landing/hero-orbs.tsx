"use client"

import { useEffect, useRef } from "react"

// A cluster of glossy spheres behind the hero's invoice card. They gather
// toward one point and move away from the pointer. The one apricot sphere is
// the held payment. Colours come from the CSS tokens. With reduced motion the
// cluster settles once and stays still.

type Ball = { r: number; p: [number, number, number]; v: [number, number, number] }

function tokenColor(name: string): [number, number, number] {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  const ctx = document.createElement("canvas").getContext("2d")
  if (!ctx || !value) return [0.5, 0.5, 0.6]
  ctx.fillStyle = value
  ctx.fillRect(0, 0, 1, 1)
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data
  return [r / 255, g / 255, b / 255]
}

export function HeroOrbs() {
  const host = useRef<HTMLDivElement>(null)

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
      camera.position.set(0, 0, 22)

      const key = new THREE.DirectionalLight(0xffffff, 1.4)
      key.position.set(4, 8, 6)
      scene.add(key)
      const rim = new THREE.DirectionalLight(new THREE.Color().setRGB(...tokenColor("--color-accent"), THREE.SRGBColorSpace), 2.2)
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
      const geo = new THREE.SphereGeometry(1, 64, 64)

      const palette = [periwinkle, bone, slate, periwinkle, bone, periwinkle, slate, bone, periwinkle, bone, slate, periwinkle, bone, periwinkle, slate, bone, periwinkle, bone, slate, periwinkle, bone]
      let seed = 7
      const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
      const balls: Ball[] = []
      const meshes: InstanceType<typeof THREE.Mesh>[] = []
      const add = (material: InstanceType<typeof THREE.MeshPhysicalMaterial>, r: number) => {
        const m = new THREE.Mesh(geo, material)
        m.scale.setScalar(r)
        scene.add(m)
        meshes.push(m)
        balls.push({ r, p: [(rand() - 0.5) * 10, (rand() - 0.5) * 8, (rand() - 0.5) * 3], v: [0, 0, 0] })
      }
      palette.forEach((m) => add(m, 0.35 + rand() * 0.8))
      add(apricot, 0.85)

      const center = new THREE.Vector3()
      const pointer = new THREE.Vector3(999, 999, 0)
      let visibleW = 10
      let visibleH = 10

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
      if (!reduce) {
        window.addEventListener("pointermove", onPointer, { passive: true })
        document.addEventListener("pointerleave", onLeave)
      }

      const step = (t: number) => {
        const cx = center.x + Math.sin(t * 0.0003) * 0.4
        const cy = center.y + Math.cos(t * 0.00025) * 0.3
        for (const b of balls) {
          b.v[0] += (cx - b.p[0]) * 0.0011
          b.v[1] += (cy - b.p[1]) * 0.0011
          b.v[2] += (center.z - b.p[2]) * 0.0016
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
        renderer.render(scene, camera)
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

      for (let i = 0; i < 400; i++) step(0)
      renderer.render(scene, camera)
      el.dataset.ready = "true"

      const io = new IntersectionObserver(([entry]) => (entry.isIntersecting ? start() : pause()))
      io.observe(el)

      cleanup = () => {
        pause()
        io.disconnect()
        ro.disconnect()
        window.removeEventListener("pointermove", onPointer)
        document.removeEventListener("pointerleave", onLeave)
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
  }, [])

  return <div ref={host} className="hero-orbs absolute inset-0 -z-10" aria-hidden />
}
