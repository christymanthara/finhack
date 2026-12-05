import { useId } from "react"
import { cn } from "cn"

export type CanaryMood = "idle" | "pay" | "hold" | "block"

const OUTLINE = "#6b4205"

/**
 * Sentry's mascot: a canary, the early warning that sings when an IBAN changes.
 * Big round head on a small body, thick outline, soft shading.
 * hold: raises a wing like a hand ("stop") and sings an alarm.
 * pay: happy eyes and a check. block: stern, with a red alarm ring.
 */
export function Canary({
  mood = "idle",
  className,
  title = "Sentry canary",
}: {
  mood?: CanaryMood
  className?: string
  title?: string
}) {
  const id = useId().replace(/:/g, "")
  const stern = mood === "hold" || mood === "block"
  const g = (name: string) => `url(#${name}-${id})`

  return (
    <svg
      viewBox="0 0 120 135"
      role="img"
      aria-label={title}
      data-mood={mood}
      className={cn("canary overflow-visible", className)}
    >
      <defs>
        <radialGradient id={`head-${id}`} cx="36%" cy="28%" r="78%">
          <stop offset="0%" stopColor="#fff6a8" />
          <stop offset="50%" stopColor="#fcd23a" />
          <stop offset="100%" stopColor="#e09d06" />
        </radialGradient>
        <radialGradient id={`body-${id}`} cx="40%" cy="20%" r="85%">
          <stop offset="0%" stopColor="#fde47a" />
          <stop offset="60%" stopColor="#f6bf1c" />
          <stop offset="100%" stopColor="#d58e05" />
        </radialGradient>
        <radialGradient id={`belly-${id}`} cx="50%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#fffdf0" />
          <stop offset="100%" stopColor="#fde68a" />
        </radialGradient>
        <linearGradient id={`wing-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fcd34d" />
          <stop offset="100%" stopColor="#cf8a04" />
        </linearGradient>
        <linearGradient id={`scarf-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#5b6cff" />
          <stop offset="100%" stopColor="#2a2fd6" />
        </linearGradient>
        <linearGradient id={`beak-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fdba74" />
          <stop offset="100%" stopColor="#ea580c" />
        </linearGradient>
      </defs>

      {/* ground shadow */}
      <ellipse cx="60" cy="129" rx="26" ry="4" fill="#000" opacity="0.18" />

      {mood === "block" ? (
        <circle
          className="canary-ring"
          cx="60"
          cy="70"
          r="60"
          fill="none"
          stroke="#ef4444"
          strokeWidth="3.5"
        />
      ) : null}

      {mood === "hold" ? (
        <g className="canary-notes" fill="#f5b400" stroke="#f5b400">
          <path d="M98 22 v-14 l9 -3 v14" strokeWidth="2.4" fill="none" />
          <circle cx="96" cy="23" r="3.4" stroke="none" />
          <circle cx="105" cy="20" r="3.4" stroke="none" />
          <path d="M111 40 v-11" strokeWidth="2.4" />
          <circle cx="109" cy="41" r="3" stroke="none" />
        </g>
      ) : null}

      {mood === "pay" ? (
        <g>
          <circle cx="103" cy="20" r="11" fill="#10b981" stroke={OUTLINE} strokeWidth="2.5" />
          <path
            d="M98 20 l4 4 l7 -8"
            stroke="#fff"
            strokeWidth="3"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      ) : null}

      <g className="canary-body">
        {/* feet */}
        <g fill={g("beak")} stroke={OUTLINE} strokeWidth="2.5">
          <ellipse cx="50" cy="122" rx="8" ry="4.5" />
          <ellipse cx="70" cy="122" rx="8" ry="4.5" />
        </g>

        {/* tail feathers */}
        <path
          d="M38 106 L14 120 L20 107 L8 103 L34 95 Z"
          fill={g("wing")}
          stroke={OUTLINE}
          strokeWidth="2.5"
          strokeLinejoin="round"
        />

        {/* right wing, behind the body */}
        <g className="canary-wing canary-wing-right">
          <ellipse
            cx="88"
            cy="99"
            rx="9"
            ry="15"
            transform="rotate(-22 88 99)"
            fill={g("wing")}
            stroke={OUTLINE}
            strokeWidth="2.8"
          />
        </g>
        {mood === "hold" ? null : (
          <ellipse
            cx="32"
            cy="99"
            rx="9"
            ry="15"
            transform="rotate(22 32 99)"
            fill={g("wing")}
            stroke={OUTLINE}
            strokeWidth="2.8"
          />
        )}

        {/* body */}
        <ellipse
          cx="60"
          cy="99"
          rx="28"
          ry="25"
          fill={g("body")}
          stroke={OUTLINE}
          strokeWidth="3"
        />
        <ellipse cx="60" cy="106" rx="17" ry="14" fill={g("belly")} />

        {/* tuft */}
        <path
          d="M52 24 C47 9 56 2 60 11 C62 0 73 2 68 15 C75 8 82 15 71 24 Z"
          fill={g("head")}
          stroke={OUTLINE}
          strokeWidth="3"
          strokeLinejoin="round"
        />

        {/* head */}
        <circle
          cx="60"
          cy="52"
          r="33"
          fill={g("head")}
          stroke={OUTLINE}
          strokeWidth="3"
        />
        <ellipse
          cx="45"
          cy="32"
          rx="10"
          ry="5"
          transform="rotate(-32 45 32)"
          fill="#fff"
          opacity="0.6"
        />

        {/* scarf with a shield pin */}
        <path
          d="M33 77 Q60 91 87 77 L86 86 Q60 100 34 86 Z"
          fill={g("scarf")}
          stroke={OUTLINE}
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <path
          d="M76 87 L84 103 L74 100 L70 106 L68 90 Z"
          fill={g("scarf")}
          stroke={OUTLINE}
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <path
          d="M60 88 L67 91 L66 97 Q63 102 60 103 Q57 102 54 97 L53 91 Z"
          fill="#f8fafc"
          stroke={OUTLINE}
          strokeWidth="2"
          strokeLinejoin="round"
        />

        {/* blush */}
        <ellipse cx="38" cy="62" rx="6" ry="3.6" fill="#fb7185" opacity="0.55" />
        <ellipse cx="82" cy="62" rx="6" ry="3.6" fill="#fb7185" opacity="0.55" />

        {/* eyes */}
        {mood === "pay" ? (
          <g stroke="#1c1917" strokeWidth="3.5" fill="none" strokeLinecap="round">
            <path d="M40 52 Q47 43 54 52" />
            <path d="M66 52 Q73 43 80 52" />
          </g>
        ) : (
          <g className="canary-eyes">
            <ellipse cx="47" cy="50" rx="7" ry="8" fill="#1c1917" />
            <ellipse cx="73" cy="50" rx="7" ry="8" fill="#1c1917" />
            <circle cx="49.5" cy="46.5" r="2.7" fill="#fff" />
            <circle cx="75.5" cy="46.5" r="2.7" fill="#fff" />
            <circle cx="44.5" cy="54" r="1.2" fill="#fff" />
            <circle cx="70.5" cy="54" r="1.2" fill="#fff" />
          </g>
        )}
        {stern ? (
          <g stroke="#1c1917" strokeWidth="3.2" strokeLinecap="round">
            <path d="M38 37 L53 41" />
            <path d="M82 37 L67 41" />
          </g>
        ) : null}

        {/* beak: open when it sings the alarm */}
        {mood === "hold" ? (
          <g fill={g("beak")} stroke={OUTLINE} strokeWidth="2" strokeLinejoin="round">
            <path d="M53 58 Q60 52 67 58 Q60 61 53 58 Z" />
            <path d="M54 62 Q60 60 66 62 Q60 70 54 62 Z" />
          </g>
        ) : (
          <path
            d="M53 58 Q60 52 67 58 Q60 67 53 58 Z"
            fill={g("beak")}
            stroke={OUTLINE}
            strokeWidth="2"
            strokeLinejoin="round"
          />
        )}

        {mood === "hold" ? (
          <g className="canary-wing canary-wing-stop">
            <path
              d="M38 104 C26 94 9 78 9 60 Q9 53 15 54 Q16 47 21 49 Q24 43 28 48 Q34 47 33 54 C32 68 38 84 46 96 Z"
              fill={g("wing")}
              stroke={OUTLINE}
              strokeWidth="2.8"
              strokeLinejoin="round"
            />
            <path
              d="M16 56 L19 68 M22 51 L24 66 M28 51 L28 66"
              stroke={OUTLINE}
              strokeWidth="1.8"
              strokeLinecap="round"
              opacity="0.55"
            />
            <path
              d="M2 52 h-5 M2 62 h-7 M3 72 h-5"
              stroke="#f5b400"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
          </g>
        ) : null}
      </g>
    </svg>
  )
}
