# The colleague logs in on the server

A colleague is a logged-in person at the company, and only a colleague turns Sentry on or off, releases a hold or refuses one (0004). Before issue #16 the web app passed `colleague` to the guard for every switch, Release and Refuse, and its login lived only in the browser's localStorage. Any phone that opened `/demo` could turn the guard off or release its own attack.

The colleague door is now a session on the server (0002). `/login` and `/signup` send a work email and the colleague password to a server action. The right password starts a session: a random token in the httpOnly cookie `sentry_colleague`, valid for twelve hours. The switch, Release and Refuse read that cookie on every request. A live session is sender `colleague`. No cookie, a forged one, or an ended one is `unknown`, so the guard ignores it. Hiding the buttons is only for the screen.

The colleague password is `COLLEAGUE_PASSWORD` when it is set. Otherwise the server makes a random one and prints it in its terminal on the first request, so a room of phones cannot become colleagues by signing up. There are no visitor accounts: anyone who is not a colleague uses the attack form, which needs no login.

The path still sets the sender. The attack form is always `unknown`, and the AI buyer's upload and pay buttons are always `ai_buyer`, even in a colleague's browser. The AI buyer is built from submit only (0010), so it cannot reach the colleague door.

Sessions live in the server process, like the guard (0009). A restart ends them, and a page left open sends the colleague to `/login`. The Python prototype is not changed: `demo.py` still passes `colleague` on its switch, release and refuse routes (0009).

**The presenter.** Whoever shows the demo opens it on the laptop at `localhost`, and a request whose Host is `localhost`, `127.0.0.1` or `[::1]` is a colleague with no login (`isPresenterHost` in `colleague-session.ts`). Phones reach the app by the laptop's network address, so they never match and still need the colleague password. If the presenter opens the demo by the network address instead, the login applies.
