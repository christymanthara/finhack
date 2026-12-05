# Colleague login (#16)

Only a colleague turns Sentry on or off, releases a hold or refuses one (`GLOSSARY.md`, ADR 0004). The web app now knows who that is. A colleague logs in on the server, and the Sentry switch, Release and Refuse work only for that session. The AI buyer, the attack form and anyone without a session cannot use them. The decision is ADR 0011.

## Run it

```bash
cd web
npm run dev        # or: npm run build && npm start
```

On the first page load, the terminal that runs the server prints the password:

```
  Sentry colleague password for this run: k7pm-3xvt-p9hw
  Set COLLEAGUE_PASSWORD to choose your own.
```

That password changes on every restart. To keep one, put it in `web/.env.local`:

```
COLLEAGUE_PASSWORD=pick-a-long-one
```

Open `/login` (Log in in the header), enter any work email and the colleague password, and you land on `/demo` as a colleague. `/signup` does the same and also puts your company name in the header.

## Who sees what on /demo

| | Without a colleague session (a judge's phone) | Logged-in colleague |
| --- | --- | --- |
| Sentry switch | "Only a colleague can turn Sentry on or off" and a link to log in | Turn Sentry off or on |
| A hold, stage 1 or stage 2 (#18) | Every field and every reason, then "Only a colleague can release or refuse a hold" | Release (when the supplier was found) and Refuse |
| Attack form | Works, sender `unknown` | Works, sender still `unknown` |
| AI buyer (upload, Pay Nordic Paper) | Works, sender `ai_buyer` | Works, sender still `ai_buyer` |
| Header | Log in | Company name or email, and Log out |

## How the server enforces it

1. `logInColleague` (`web/src/app/colleague-actions.ts`) compares the password with the colleague password in constant time. The right one starts a session and sets the cookie `sentry_colleague`: a random 32-byte token, httpOnly, SameSite=Lax, twelve hours. The password is never stored in the browser.
2. `setSentry`, `releaseHold` and `refuseHold` (`web/src/app/actions.ts`) get their sender from that cookie with `senderAtColleagueDoor()` (`web/src/lib/colleague-session.ts`): `colleague` for a live session, otherwise `unknown`. They hand it to the guard, which already ignores everyone but a colleague (`web/src/lib/sentry.ts`). Then a non-colleague is sent to `/login`.
3. Hiding the buttons is only for the screen. A phone that replays the form post with no cookie or a forged one changes nothing.
4. Log out ends the session on the server too, so the old cookie stops working.
5. `submitAttack` always uses `unknown`, and the AI buyer actions always use `ai_buyer`. A colleague's session does not change those doors (ADR 0002).

The session logic is in `web/src/lib/colleague-door.ts`. It has no Next.js imports, so the tests call it directly.

## Tests

`cd web && npm test` runs them all.

- `src/lib/colleague-door.test.ts`: no session, a forged token, a wrong password, a logged-out session and a session older than twelve hours are all `unknown`; only a live session is `colleague`. The AI buyer and unknown cannot switch, release or refuse, and a colleague can. A stage-2 hold from Laya-Finance (#18) needs the same colleague session to be released.
- `src/app/actions.test.ts`: the real server actions, with a cookie jar in place of Next's request APIs. Without a session, or with a forged cookie, the switch, Release and Refuse change nothing and redirect to `/login`. A colleague switches, releases and refuses. After logout the old cookie is `unknown`. For a colleague, the attack form stays `unknown` and the AI buyer stays `ai_buyer`.
- `src/lib/sentry.test.ts` gains three tests from the Python suite: only a colleague can turn Sentry on or off, an unknown sender cannot release a hold, and the AI buyer and unknown cannot refuse a hold.
- The Python tests, `test_the_ai_buyer_cannot_*` among them, are unchanged.

Checked by hand against `next start`, with plain HTTP requests in place of a phone: with no cookie or a forged one, the posts for the switch, Release and Refuse were redirected to `/login` and changed nothing. A wrong password set no cookie. The right one set an httpOnly cookie. That colleague turned Sentry off and on, released one hold (the money moved) and refused another, and the proof page shows both with sender Colleague. After logout, the old cookie could not switch.

## Limits

- Sessions are in memory, like the guard. A restart logs everyone out, and the printed password changes unless `COLLEAGUE_PASSWORD` is set.
- The cookie is not marked Secure, because the demo runs over plain http on localhost and the room Wi-Fi. Behind HTTPS, set `secure: true` in `logInColleague`.
- The demo company has one shared colleague password. There are no per-person accounts and no password reset. The email only names who is logged in.
- The proof page records the sender `colleague`, not which colleague.
- The Python prototype is unchanged: `demo.py` still passes `colleague` on its `/sentry`, `/release` and `/refuse` routes (ADR 0009).
