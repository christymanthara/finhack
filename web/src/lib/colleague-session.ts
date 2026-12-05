import { cookies } from "next/headers"
import { connection } from "next/server"
import { ColleagueDoor, colleaguePassword } from "@/lib/colleague-door"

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

/** `colleague` for a request with a live colleague session, otherwise `unknown`. */
export async function senderAtColleagueDoor() {
  const token = await sessionToken()
  return colleagueDoor().sender(token)
}

/** The logged-in colleague, for screens. Read it inside a Suspense boundary. */
export async function currentColleague() {
  const token = await sessionToken()
  // the session check reads the clock; say this render is per request, or
  // Next stops on Date.now() while it prerenders the page
  await connection()
  return colleagueDoor().colleague(token)
}
