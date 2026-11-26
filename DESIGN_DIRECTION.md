# Room Zero — Visual Redesign Direction (`DESIGN_DIRECTION.md`)

**Phase:** D0 — Research & Design Direction (Pre-Approval Stage; zero modifications to production pages)  
**Branch:** `design/redesign`  
**Theme Coverage:** Dark (Default) & Light, both tuned to WCAG 2.2 Level AA

---

## 1. Executive Summary & Chosen Direction: **"Warm Studio Utility"**

Room Zero brings together serious personal craft across five disciplines: software engineering (`CS Track`), language mastery (`Languages`: Igbo, French, English), cognitive agility (`Drills`), strength & outdoor running (`Body Forge` & `Cardio`), and strategy (`Chess Lab`), all anchored by `Dashboard` and `Calendar`. Currently, the interface broadcasts **"generic dark-navy AI dashboard"** (`#070a12` canvas, flat slate boxes, purple/cyan/orange/emerald/rose pill sprawl, `MODULE 04 //` monospace eyebrows, side-by-side header collisions on narrow viewports, and bottom-bar overlap at `390px`).

Our chosen direction — **Warm Studio Utility** — treats Room Zero like a calm, high-craft physical training notebook paired with crisp precision instruments:

1. **Warm Tinted Neutrals Over Cold Navy / Pure Black:** Dark mode shifts from cold navy `#070a12` to warm graphite (`#121110` canvas, `#1A1917` surface, `#23211E` elevated), reducing halation and visual fatigue while framing content like dark charcoal paper. Light mode uses warm alabaster stone (`#F7F5F0` canvas, `#FFFFFF` paper card, `#EFECE6` elevated), avoiding sterile hospital white.
2. **One Confident Brand Accent Derived From Room Zero Orange:** We refine Room Zero's existing orange mark into `#F26B21` (Dark primary action fill with `#14110F` ink, `6.18:1`) / `#FF8E4D` (Dark text-accent, `7.72:1`) and `#C2410C` (Light primary fill with `#FFFFFF` ink, `5.18:1`) / `#B83D0B` (Light text-accent, `5.66:1`). Semantic colors (`success`, `warning`, `danger`, `info`) are strictly reserved for status meaning — never decorative rainbows.
3. **Typography Leads, Containers Whisper:** Hierarchy comes from fluid `clamp()` scale contrast (`Plus Jakarta Sans` headings paired with `Inter` body text and `JetBrains Mono` strictly for tabular clocks, timers, coordinates, and code) and whitespace/hairline dividers rather than nesting bordered boxes inside bordered boxes.
4. **Honest Plain Language:** Remove terminal theatrics (`MODULE 04 //`, `SAFETY PROTOCOL //`, `Skill Tree (DAG)`, `XP Ledger`, `Crucible Auto-Completed`) in favour of clear human speech while preserving core brand nouns (`Room Zero`, `Body Forge`, `Chess Lab`, `Crucible Pressure Index`).
5. **Intrinsic, Non-Overlapping Mobile Layout (`320px–1440px`):** Stacked page headers instead of side-by-side squeezing (`O2`, `O5`), edge-faded scrollable tab strips / overflow controls (`O1`, `O7`, `O8`), explicit map overlay padding + bottom sheets (`O4`), `44×44 px` minimum touch targets (`O6`), `12 px` minimum type floor everywhere (`O9`, `O10`), `16 px` mobile inputs to prevent iOS Safari auto-zoom, and safe-area-aware bottom navigation padding (`O10`).

---

## 2. Authoritative Standards & Mobile Guidance Reviewed

| Standard / Authority | Reference URL | Core Requirements Enforced in Room Zero |
| :--- | :--- | :--- |
| **Apple Human Interface Guidelines (iOS Layout & Typography)** | <https://developer.apple.com/design/human-interface-guidelines/> | Minimum **`44 × 44 pt` (`44 × 44 CSS px`)** hit targets (`O6`, `O10`); comfortable spacing between adjacent controls; Dynamic Type–friendly `16–17 px` body legibility; stacked title-below-back-link headers on narrow portrait phones (`O2`, `O5`); `env(safe-area-inset-bottom)` clearance above the Home Indicator (`O10`). |
| **Material Design 3 (Adaptive Navigation & Color Roles)** | <https://m3.material.io/> | Adaptive navigation pattern (persistent bottom nav with `<= 5–6` scannable items on compact screens transitioning to top bar / rail on `>= 768px`); **tonal surface steps** replacing heavy drop shadows and multi-border nesting; clear active indicator pill/state + semantic container/on-container color pairing. |
| **W3C WCAG 2.2 Level AA** | <https://www.w3.org/TR/WCAG22/> | **SC 1.4.3 Contrast (Minimum):** `>= 4.5:1` for normal text (`O9`), `>= 3.0:1` for large text (`>= 18pt` / `14pt bold`). **SC 1.4.11 Non-Text Contrast:** `>= 3.0:1` for input borders, focus rings, meter ticks, and state icons. **SC 1.4.10 Reflow:** zero 2D horizontal scrolling at `320 CSS px` and up to `200%–400%` zoom (`O1`, `O3`, `O8`). **SC 2.5.8 Target Size:** generous spacing + `>= 44×44 px` practical mobile hit boxes across keystrokes and tabs. |
| **Nielsen Norman Group (Mobile Navigation & Scannability)** | <https://www.nngroup.com/articles/mobile-navigation-patterns/> | Never use icon-only bottom navigation; keep bottom nav labels crisp, single-line, and readable (`>= 12 px` vs existing `9 px`, `O10`); place primary workflow actions in the **bottom thumb zone** (e.g., French Dictation submit CTA `O6`); prevent hidden tab truncation by signaling horizontal overflow visually (`O1`, `O8`). |

---

## 3. Reference Craft Study (9 Real-World Products)

*Principles borrowed conceptually only — zero third-party assets, copy, or brand styling copied.*

| # | Reference Product | Category | Verified URL | Visual / UX Principle Borrowed for Room Zero |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **Linear** | Productivity / Workspace | <https://linear.app/> | Quiet tonal surfaces separated by `1px` low-glare hairlines (`zero neon glow`), strict typographic hierarchy where secondary metadata steps cleanly down in lightness while staying `>= 4.5:1`, and one unmistakable primary CTA per screen. |
| 2 | **Things 3** | Productivity & Planning | <https://culturedcode.com/things/> | Replacing boxed-in cards-within-cards with open vertical rhythm, hairline list groups, and generous breathing room — ideal for **Dashboard Today Checklist**, **Calendar**, and **Settings**. |
| 3 | **Gentler Streak** | Wellbeing & Readiness | <https://gentlerstreak.com/> | Supportive, human, non-punitive language around daily effort and recovery; single horizontal scrolling pill rail that signals continuation cleanly; calm neutral + warm-terracotta palette polarity for **Dashboard Crucible Index**, **PressureMeter**, and **Body Forge Wellbeing**. |
| 4 | **Strong** | Strength Training | <https://www.strong.app/> | High-legibility mid-set layout designed for a resting or fatigued athlete: huge tabular rep/timer numerals, minimal chrome, crisp full-width `Next / Rest` thumb buttons — ideal for **Body Forge Workout Chamber** & **Drills**. |
| 5 | **Hevy** | Exercise Catalogue & Workout Log | <https://www.hevyapp.com/> | Clean illustrated anatomical exercise thumbnails framed on calm tinted neutral backgrounds (never harsh blank white squares on dark canvas, directly fixing `O3`) alongside compact tabular metadata (`Sets · Previous · Reps · Done`) — ideal for **Body Forge Catalogue** & **Weekly Split**. |
| 6 | **Strava** | Run Planning & Route Maps | <https://www.strava.com/> | Map canvas remains unobstructed (`>= 70%` viewport height on mobile); route options and split metrics live inside a collapsible/docked **bottom sheet** instead of floating cards scattered across the map (`O4`, `O5`). |
| 7 | **WorkOutDoors** | GPS Telemetry & Outdoor Maps | <http://www.workoutdoors.net/> | Crisp outdoor telemetry legibility and strict spatial separation between map edge controls, route geometry, GPS status banner, and attribution bar (`O4`). |
| 8 | **Lichess** | Strategy / Chess | <https://lichess.org/> | Distraction-free **fit-to-viewport chessboard** on mobile flanked by ultra-clean single-row player/clock strips and compact post-game tabs (`O10` & Chess fit-to-page preservation). |
| 9 | **Readlang** & **Babbel** | Language Learning | <https://readlang.com/> / <https://www.babbel.com/> | Warm reading canvas, compact audio transport controls with visible playback state, non-intrusive collapsible translation lookup, large multi-line response box, and evenly aligned `44×44 px` special-character keyboard above a sticky submit bar (`O6`, `O7`). |

---

## 4. Moodboard (Public References Captured in Phase D0)

Fresh browser captures taken directly during Phase D0 verification (strictly skipping any origin protected by an anti-bot challenge — `lichess.org` returned Cloudflare challenge and was skipped cleanly per policy) reside under `design-previews/moodboard/`:

- [linear.png](file:///c:/Users/ojiom/Desktop/White Room/design-previews/moodboard/linear.png) — Dark tonal restraint & editorial contrast
- [things3.png](file:///c:/Users/ojiom/Desktop/White Room/design-previews/moodboard/things3.png) — Calm whitespace & single primary action discipline
- [gentlerstreak.png](file:///c:/Users/ojiom/Desktop/White Room/design-previews/moodboard/gentlerstreak.png) — Warm ivory surface, supportive copy, single horizontal rail & readable bottom bar
- [hevy.png](file:///c:/Users/ojiom/Desktop/White Room/design-previews/moodboard/hevy.png) — Clean workout log rows & neutral-framed anatomical thumbnails
- [strong.png](file:///c:/Users/ojiom/Desktop/White Room/design-previews/moodboard/strong.png) — Bold mid-workout typography & clarity
- [strava.png](file:///c:/Users/ojiom/Desktop/White Room/design-previews/moodboard/strava.png) — High-visibility orange CTA & mobile bottom-sheet map layering
- [workoutdoors.png](file:///c:/Users/ojiom/Desktop/White Room/design-previews/moodboard/workoutdoors.png) — Dedicated telemetry cells clear of the vector route canvas
- [readlang.png](file:///c:/Users/ojiom/Desktop/White Room/design-previews/moodboard/readlang.png) — Warm sepia paper & understated translation popover
- [babbel.png](file:///c:/Users/ojiom/Desktop/White Room/design-previews/moodboard/babbel.png) — Structured language module progression clarity
- [apple_hig.png](file:///c:/Users/ojiom/Desktop/White Room/design-previews/moodboard/apple_hig.png), [m3.png](file:///c:/Users/ojiom/Desktop/White Room/design-previews/moodboard/m3.png), [wcag22.png](file:///c:/Users/ojiom/Desktop/White Room/design-previews/moodboard/wcag22.png) — Standards baselines

---

## 5. "Less AI, More Human" Design Rules

### Strictly Banned (AI-Template Tells to Eliminate)
- **Zero** neon glows (`box-shadow: 0 0 20px rgba(...)`), gradient card borders, or glassmorphism blur cards over busy backgrounds.
- **Zero** terminal-style prefixes (`MODULE 04 //`, `SAFETY PROTOCOL //`, `LEVEL UP // ACCELERATED`, `[STATUS]`, italic tech slang).
- **Zero** micro-text below `12 px` (`9px`, `10px`, `11px` nav/chip labels eliminated).
- **Zero** nested equal-weight rounded boxes (`card inside card inside card`) — use whitespace, subtle surface tint, or `1px` dividers for secondary grouping.
- **Zero** multi-hue button roulette (purple `#7c3aed`, cyan `#06b6d4`, rose outline, emerald fill, white pill on dark) without strict semantic meaning.
- **Zero** decorative emojis used as functional icons (keep `lucide-react` icons exclusively, with consistent `1.75` stroke weight and clear `16/20 px` sizing).

### Enforced Human-Craft Rules
- **8 px Spatial Grid** (`4, 8, 12, 16, 24, 32, 48 px` steps; `16 px` minimum outer mobile gutter; `>= 16 px` section rhythm; `<= 68ch` reading measure on desktop prose).
- **Stacked Mobile Page Headers:** Back navigation and badges sit cleanly above full-width `24–30 px` headings (`O2`, `O5`) rather than squeezing into narrow flex siblings.
- **Purposeful Scroll Affordances:** Tab bars overflow horizontally with left/right surface gradient fades, automatic active-tab scrolling (`scrollIntoView`), or a clean `"More"` dropdown above 4–5 items (`O1`, `O7`, `O8`).
- **One Shared `PressureMeter`:** Unified linear meter across Dashboard/Drills/Languages/Write/Stats with baseline tick at `100%`, `50 / 100 baseline / 200` markers, plain-word status text, and accessible tooltips — zero gradient bars or glow.

---

## 6. Self-Hosted Typography & Palette Shortlist

### Typography Shortlist (100% Self-Hosted, SIL OFL 1.1, Zero External Font Requests in D4+)

| Role | Chosen Candidate | Fontsource Variable Package | Licence | Rationale & System Fallback Stack |
| :--- | :--- | :--- | :--- | :--- |
| **Headings & UI Emphasis (Primary)** | **Plus Jakarta Sans Variable** | `@fontsource-variable/plus-jakarta-sans` | **SIL OFL 1.1** (Free, commercial & embedded allowed) | Subtle geometric warmth with friendly open apertures; avoids stiff robotic tech-bro sans while staying compact on 360–390 px viewports. Fallback: `'Segoe UI', -apple-system, BlinkMacSystemFont, sans-serif`. |
| **Body & Dense Controls (Primary)** | **Inter Variable** | `@fontsource-variable/inter` | **SIL OFL 1.1** | Exceptional screen legibility down to `12–14 px`, optical sizing (`opsz`), clean diacritic coverage for French (`é è ê à ç ù î ô â ë ï œ`) and Igbo subdots (`ị ọ ụ ṅ`) + tone marks! Fallback: `system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`. |
| **Shortlisted Editorial Accent (Alt)** | **Fraunces Variable** *(evaluated, optional for reflective prompts only)* | `@fontsource-variable/fraunces` | **SIL OFL 1.1** | Warm soft serif with character for long-form reflection if desired; kept on shortlist pending D2 review so dense productivity views remain crisp. |
| **Timers / Clocks / Code ONLY** | **JetBrains Mono Variable** | `@fontsource-variable/jetbrains-mono` | **SIL OFL 1.1** | Used strictly for workout rest countdowns, Live Clock, GPS coords, and CS code snippets with `font-variant-numeric: tabular-nums` — **never** on labels, eyebrows, or nav items (`O9`). |

### Colour Palette Shortlist (WCAG 2.2 AA Contrast Pre-Verified)

| Token Role | Dark Theme (Default) | Dark Ratio vs Surface | Light Theme | Light Ratio vs Surface |
| :--- | :--- | :--- | :--- | :--- |
| `--bg-canvas` | `#121110` (Warm Charcoal) | — | `#F7F5F0` (Warm Alabaster) | — |
| `--bg-surface` | `#1A1917` (Studio Dark) | — | `#FFFFFF` (Clean Paper) | — |
| `--bg-elevated` | `#23211E` (Lifted Stone) | — | `#EFECE6` (Tinted Linen) | — |
| `--border-subtle` | `#322F2A` | Decorative hairline | `#E4DFD5` | Decorative hairline |
| `--border-strong` | `#7A736A` | **3.75:1** (`#1A1917`) / **3.43:1** (`#23211E`) — passes SC 1.4.11 | `#857E74` | **3.40:1** (`#EFECE6`) / **3.88:1** (`#FFF`) — passes SC 1.4.11 |
| `--text-primary` | `#F5F2EB` (Warm Chalk) | **15.71:1** (`#1A1917`) | `#1C1A17` (Espresso Ink) | **17.36:1** (`#FFFFFF`) |
| `--text-secondary` | `#C2BBB0` | **9.23:1** (`#1A1917`) | `#4E4942` | **8.91:1** (`#FFFFFF`) |
| `--text-muted` | `#9B9489` *(minimum text tone)* | **5.85:1** (`#1A1917`) / **5.35:1** (`#23211E`) — passes SC 1.4.3 | `#6B655D` *(minimum text tone)* | **5.76:1** (`#FFFFFF`) / **4.89:1** (`#EFECE6`) — passes SC 1.4.3 |
| `--accent` (CTA Fill) | `#F26B21` + Ink `#14110F` | **6.18:1** — passes SC 1.4.3 | `#C2410C` + Ink `#FFFFFF` | **5.18:1** — passes SC 1.4.3 |
| `--accent-text` | `#FF8E4D` | **7.72:1** (`#1A1917`) | `#B83D0B` | **5.66:1** (`#FFFFFF`) |
| `--focus-ring` | `#FF9E64` (`2px solid`) | **9.28:1** (`#121110`) | `#B83D0B` (`2px solid`) | **5.19:1** (`#F7F5F0`) |
| `--success` | `#4ADE80` (quiet emerald) | **10.08:1** (`#1A1917`) | `#15803D` | **5.02:1** (`#FFFFFF`) |
| `--warning` | `#FBBF24` (warm amber) | **10.52:1** (`#1A1917`) | `#92400E` | **7.09:1** (`#FFFFFF`) |
| `--danger` | `#FB7185` (muted coral) | **6.53:1** (`#1A1917`) | `#B91C1C` | **6.47:1** (`#FFFFFF`) |
| `--info` | `#60A5FA` (calm slate blue) | **6.91:1** (`#1A1917`) | `#1D4ED8` | **6.70:1** (`#FFFFFF`) |
