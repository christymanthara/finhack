"use server"

import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { SESSION_SECONDS } from "@/lib/colleague-door"
import { COLLEAGUE_COOKIE, colleagueDoor } from "@/lib/colleague-session"

export type ColleagueLogIn = { email: string; password: string; company?: string }

/** The colleague door's way in. Returns a message for the form, or null once logged in. */
export async function logInColleague(input: ColleagueLogIn): Promise<string | null> {
  const result = colleagueDoor().logIn(
    String(input?.email ?? "").slice(0, 300),
    String(input?.password ?? "").slice(0, 300),
    typeof input?.company === "string" ? input.company : undefined,
  )
  if ("error" in result) return result.error
  ;(await cookies()).set(COLLEAGUE_COOKIE, result.token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_SECONDS,
  })
  return null
}

export async function logOutColleague() {
  const store = await cookies()
  colleagueDoor().logOut(store.get(COLLEAGUE_COOKIE)?.value)
  store.delete(COLLEAGUE_COOKIE)
  redirect("/")
}
