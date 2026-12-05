"use client"

import { useMemo, useRef } from "react"
import { Canvas, useFrame } from "@react-three/fiber"
import { Environment, Lightformer, RoundedBox } from "@react-three/drei"
import type { Group } from "three"

type Item = {
  kind: "coin" | "card"
  x: number
  y: number
  z: number
  speed: number
  spin: [number, number, number]
  rot: [number, number, number]
  scale: number
}

const TOP = 9
const BOTTOM = -9

function seeded(seed: number) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

function makeItems(): Item[] {
  const rand = seeded(42)
  return Array.from({ length: 26 }, (_, i) => {
    const kind = i % 5 === 0 ? "card" : "coin"
    return {
      kind,
      x: (rand() - 0.5) * 22,
      y: BOTTOM + rand() * (TOP - BOTTOM),
      z: -9 + rand() * 6,
      speed: 0.35 + rand() * 0.6,
      spin: [rand() * 1.2, rand() * 1.6, rand() * 0.8],
      rot: [rand() * Math.PI, rand() * Math.PI, rand() * Math.PI],
      scale: kind === "coin" ? 0.6 + rand() * 0.5 : 0.7 + rand() * 0.3,
    }
  })
}

function Falling({ item, still }: { item: Item; still: boolean }) {
  const ref = useRef<Group>(null)
  useFrame((_, delta) => {
    const g = ref.current
    if (!g || still) return
    const d = Math.min(delta, 0.05)
    g.position.y -= item.speed * d
    if (g.position.y < BOTTOM) g.position.y = TOP
    g.rotation.x += item.spin[0] * d
    g.rotation.y += item.spin[1] * d
    g.rotation.z += item.spin[2] * d
  })
  return (
    <group
      ref={ref}
      position={[item.x, item.y, item.z]}
      rotation={item.rot}
      scale={item.scale}
    >
      {item.kind === "coin" ? <Coin /> : <Card />}
    </group>
  )
}

function Coin() {
  return (
    <group rotation={[Math.PI / 2, 0, 0]}>
      <mesh>
        <cylinderGeometry args={[1, 1, 0.16, 48]} />
        <meshStandardMaterial color="#f7c331" metalness={0.75} roughness={0.28} emissive="#5a3a00" emissiveIntensity={0.25} />
      </mesh>
      <mesh position={[0, 0.085, 0]}>
        <cylinderGeometry args={[0.72, 0.72, 0.02, 48]} />
        <meshStandardMaterial color="#e8ab22" metalness={0.75} roughness={0.35} />
      </mesh>
      <mesh position={[0, -0.085, 0]}>
        <cylinderGeometry args={[0.72, 0.72, 0.02, 48]} />
        <meshStandardMaterial color="#e8ab22" metalness={0.75} roughness={0.35} />
      </mesh>
    </group>
  )
}

function Card() {
  return (
    <group>
      <RoundedBox args={[2.6, 1.64, 0.07]} radius={0.12} smoothness={4}>
        <meshStandardMaterial color="#2a2fd6" metalness={0.35} roughness={0.28} />
      </RoundedBox>
      <mesh position={[-0.8, 0.15, 0.04]}>
        <boxGeometry args={[0.46, 0.34, 0.02]} />
        <meshStandardMaterial color="#f7c331" metalness={0.75} roughness={0.28} />
      </mesh>
      <mesh position={[0.1, -0.45, 0.04]}>
        <boxGeometry args={[2, 0.08, 0.01]} />
        <meshStandardMaterial color="#c9ceff" roughness={0.6} />
      </mesh>
    </group>
  )
}

function Rig({ children }: { children: React.ReactNode }) {
  const ref = useRef<Group>(null)
  useFrame(({ pointer }, delta) => {
    const g = ref.current
    if (!g) return
    const k = Math.min(delta * 2, 1)
    g.rotation.y += (pointer.x * 0.25 - g.rotation.y) * k
    g.rotation.x += (-pointer.y * 0.15 - g.rotation.x) * k
  })
  return <group ref={ref}>{children}</group>
}

export function CoinsScene() {
  const items = useMemo(() => makeItems(), [])
  const still =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches

  return (
    <Canvas
      dpr={[1, 2]}
      camera={{ position: [0, 0, 12], fov: 45 }}
      gl={{ antialias: true, alpha: true }}
      aria-hidden
    >
      <ambientLight intensity={0.9} />
      <hemisphereLight args={["#ffffff", "#c9ceff", 1.2]} />
      <directionalLight position={[5, 8, 6]} intensity={1.4} />
      <Environment resolution={256}>
        <color attach="background" args={["#e9ebf5"]} />
        <Lightformer form="rect" intensity={3} position={[0, 5, 4]} scale={[10, 3, 1]} />
        <Lightformer form="rect" intensity={2} position={[0, -5, 4]} scale={[10, 3, 1]} />
        <Lightformer form="rect" intensity={2} color="#9aa2ff" position={[-6, 0, 2]} scale={[3, 8, 1]} />
        <Lightformer form="ring" intensity={2} color="#fff1c2" position={[6, -2, 3]} scale={3} />
      </Environment>
      <Rig>
        {items.map((item, i) => (
          <Falling key={i} item={item} still={still} />
        ))}
      </Rig>
    </Canvas>
  )
}
