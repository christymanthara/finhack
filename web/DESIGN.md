# Design: Sentry

The locked system for Sentry's web UI. Every Hallmark run reads this first and every page shares it. Change it on purpose; the file is the rule. Built for #21 (landing) and #22 (shared header); see #27 for the Hallmark rule.

## System
- Genre: modern-minimal
- Shape of the first page: Narrative Workflow, hero posture Stage (copy left, product right)
- Theme: Dusk (Hallmark v2.0.0), adapted: no hero photograph, a three.js sphere field instead
- Axes: dark/grotesk-sans/cool · posture: committed
- Reference the owner liked: slash.com (solid near-black, one light on the product), lusion.co (glossy 3D spheres)

## Tokens
`src/app/tokens.css` is the source of truth; `src/app/globals.css` maps shadcn names onto it. The roles:
```css
:root {
  --color-paper: oklch(17.5% 0.014 268);  --color-paper-2: oklch(21% 0.016 268);  --color-paper-3: oklch(25% 0.017 268);
  --color-ink: oklch(96% 0.006 75);  --color-ink-2: oklch(85% 0.010 262);  --color-muted: oklch(70% 0.016 262);  --color-rule: oklch(30% 0.016 266);
  --color-accent: oklch(77% 0.10 274);  --color-accent-ink: oklch(19% 0.035 274);  --color-accent-hi: oklch(84% 0.085 274);  --color-focus: oklch(80% 0.10 274);
  --color-accent-2: oklch(83% 0.095 62);  /* apricot: held, waiting, owed */
  --font-display: "Wix Madefor Display";  --font-body: "Wix Madefor Text";  --font-mono: "Geist Mono";
  --radius-card: 18px;  --radius-inner: 10px;  --radius-pill: 999px;  --shadow-card: see tokens.css;
}
```
- Two signals, two jobs: periwinkle (`accent`) is done, matched, on, focused, and the primary action. Apricot (`accent-2`) is held, unknown, waiting. Never a third signal colour, never a large fill of either.
- Never write a literal colour or font outside `tokens.css`. In the 3D scene, colours are read from these tokens at runtime.
- Do not add shadcn `@theme inline` entries named `--color-accent`, `--color-muted` or `--color-card`: they override Dusk (this hid every button once).
- Hallmark's image-slot CSS uses `[data-photo-slot]`, never `[data-slot]` (shadcn puts `data-slot` on every component).

## Type
- Display: Wix Madefor Display 500, tracking -0.022em, line-height ~1.04, sentence case. Hero head `clamp(2.5rem, 4.4vw, 4.75rem)`, at most 7 words.
- Body: Wix Madefor Text 400/500, 16px or more; leads in `ink-2`, secondary lines in `muted`.
- Figures: `tabular-nums`; cents in `muted` at the same size (`€1,000.00`). IBANs grouped by four.
- Labels: body face, a step smaller, sentence case. No eyebrows, no tracked capitals, no middle-dot strings.

## Surfaces
- Every band is slate (`paper`); the proof band steps to `paper-2`. Header is solid `paper` with a hairline `rule`.
- Product in smoked glass (`.glass`: blur, lit top edge, `shadow-card`), never glass on glass.
- Lists and tallies are ruled rows, never a grid of stat tiles.

## Controls
- Primary: `.btn`, periwinkle pill, `accent-ink` text, 48px (44px `.btn--sm`), no wrap. One per view where possible.
- Secondary: `.btn--ghost`, light at 6% with a 1px inner line, same radius and height.
- On a fraud decision the safe action leads: "Block payment" is primary, "Release after call" is secondary.
- Focus: `focus` ring, appears instantly. Disabled: `paper-3` fill, `muted` text, `cursor: progress`.
- Fields: `.field`, 48px, `paper-2`, `rule` border, error states via `aria-invalid`.

## Imagery
- No photographs, no drawn illustrations, no mascot. The product (the guard preview card) is the picture.
- Hero 3D (`components/landing/hero-orbs.tsx`, three.js): a cluster of glossy spheres behind the card (periwinkle, bone, graphite, one apricot = the held payment) plus small drifters at the screen edges, never over the text. Spheres move away from the pointer, scatter and rise on scroll, pause off screen.

## Motion
- Character: calm. `transform` and `opacity` only, never `transition: all`.
- Hero: guard rows rise once, the held dot breathes, spheres drift.
- Scroll (CSS scroll-driven, `globals.css`): `.hero-away`, `.card-away`, `.reveal`, `.reveal-side`, `.reveal-scale`. Content is visible by default where unsupported.
- `prefers-reduced-motion: reduce`: everything still, spheres settle once.

## Voice
Calm and exact: what ran, what is held, what is left. One vocabulary: statuses Paid / Held / Blocked, actions Block payment / Release payment. Synthetic data only; never invent a metric, quote or logo. External facts are cited and linked where they appear: the Quistello €8,600 case (Prima Mantova), FBI IC3 2025 (BEC $3.046B), AFP 2026 (76%), ECB Verification of Payee and Regulation (EU) 2024/886. Pricing is shown only as a labelled hypothesis (#47).

## Exports
`src/app/tokens.css` and `src/app/base.css` (scaffolded by Hallmark), classes in `src/app/globals.css`, shared chrome in `components/site-header.tsx` and `components/site-footer.tsx`.
