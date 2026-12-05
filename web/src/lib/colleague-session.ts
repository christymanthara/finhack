import { cookies, headers } from "next/headers"
import { connection } from "next/server"
import { ColleagueDoor, colleaguePassword } from "@/lib/colleague-door"
import { COLLEAGUE } from "@/lib/sentry"

// Server-side glue between the request cookie and the colleague door. The
// cookie holds only a random session token; it is httpOnly, so page scripts
// cannot read it.

export const COLLEAGUE_COOKIE = "sentry_colleague"

const globalDoor = globalThis as unknown as { colleagueDoor?: ColleagueDoor }

/** One door per server process, made on first use so `next build` prints nothing. */
export function colleagueDoor() {
  if (!globalDoor.colleagueDoor) {
    const { password, generated } = colleaguePassword()
    if (generated) {
      console.info(
        `\n  Sentry colleague password for this run: ${password}\n` +
          "  Set COLLEAGUE_PASSWORD to choose your own.\n",
      )
    }
    globalDoor.colleagueDoor = new ColleagueDoor(password)
  }
  return globalDoor.colleagueDoor
}

// Read the cookie before touching the door: while `next build` prerenders,
// cookies() never resolves, so no door (and no password) is made at build time.
async function sessionToken() {
  return (await cookies()).get(COLLEAGUE_COOKIE)?.value
}

const LAPTOP_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"])

/** Whether a Host header is the laptop itself rather than an address a phone can reach. */
export function isPresenterHost(host: string | null | undefined) {
  if (!host) return false
  const name = host.startsWith("[") ? host.slice(0, host.indexOf("]") + 1) : host.split(":")[0]
  return LAPTOP_HOSTS.has(name.toLowerCase())
}

/**
 * The person showing the demo opens it on the laptop at localhost and acts as a
 * colleague with no login. A phone reaches the app by the laptop's network
 * address, so it never matches and still needs the colleague password (0011).
 */
async function atPresenterLaptop() {
  return isPresenterHost((await headers()).get("host"))
}

/** `colleague` for a request with a live colleague session, otherwise `unknown`. */
export async function senderAtColleagueDoor() {
  if (await atPresenterLaptop()) return COLLEAGUE
  const token = await sessionToken()
  return colleagueDoor().sender(token)
}

/** The logged-in colleague, for screens. Read it inside a Suspense boundary. */
export async function currentColleague(): Promise<{ email: string; company?: string | null; presenter?: true } | null> {
  if (await atPresenterLaptop()) {
    await connection()
    return { email: "Presenter", company: "Presenter", presenter: true }
  }
  const token = await sessionToken()
  // the session check reads the clock; say this render is per request, or
  // Next stops on Date.now() while it prerenders the page
  await connection()
  return colleagueDoor().colleague(token)
}
