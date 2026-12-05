/**
 * The address a phone can open (#43). A code that points at localhost opens
 * nothing on a phone, so when the page itself was opened from localhost the
 * laptop's address on the room Wi-Fi stands in for it.
 */

import { networkInterfaces } from "node:os"

type Interfaces = ReturnType<typeof networkInterfaces>

const LOCAL = new Set(["localhost", "127.0.0.1", "::1", "[::1]", "0.0.0.0"])

export function lanAddress(interfaces: Interfaces = networkInterfaces()) {
  for (const list of Object.values(interfaces)) {
    for (const entry of list ?? []) {
      if (entry.family === "IPv4" && !entry.internal) return entry.address
    }
  }
  return null
}

/**
 * `host` is the Host header of the request ("localhost:3000"). Returns the
 * origin to put in a QR code, and whether a phone can reach it.
 */
export function phoneOrigin(
  host: string,
  proto: string,
  override = process.env.PUBLIC_BASE_URL,
  interfaces?: Interfaces,
): { origin: string; reachable: boolean } {
  if (override) return { origin: override.replace(/\/$/, ""), reachable: true }
  const [name, port] = host.startsWith("[")
    ? [host.slice(0, host.indexOf("]") + 1), host.split("]:")[1]]
    : host.split(":")
  if (!LOCAL.has(name)) return { origin: `${proto}://${host}`, reachable: true }
  const lan = lanAddress(interfaces)
  if (!lan) return { origin: `${proto}://${host}`, reachable: false }
  return { origin: `${proto}://${lan}${port ? `:${port}` : ""}`, reachable: true }
}
