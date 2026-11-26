# Room Zero — Comprehensive UI Audit (`UI_AUDIT.md`)

**Phase:** D1 — Pre-Redesign Audit (Zero changes made to production pages)  
**Branch:** `design/redesign`  
**Audit Harness:** Playwright (`scripts/runUiAuditD1.mjs` + `scripts/fixD1KeyCaptures.mjs`), dedicated non-destructive user `ui.audit.d1@roomzero.local`  
**Viewports Covered:** `360×740`, `390×844`, `430×932`, `768×1024`, `1440×900` (Dark + Light on every screen)  
**Total Audited Views:** `410` (`41 screens/states × 5 viewports × 2 themes`)  
**Raw Telemetry:** [d1-audit-metrics.json](file:///c:/Users/ojiom/Desktop/White%20Room/reports/d1-audit-metrics.json) · [d1-key-measurements.json](file:///c:/Users/ojiom/Desktop/White%20Room/reports/d1-key-measurements.json)

---

## 1. Global Audit Summary (Automated Detector Across All 410 Views)

| Audit Check | Failing Views / `410` | Root Cause Summary |
| :--- | :--- | :--- |
| **Touch Targets `< 44×44 px`** | **`410 / 410` (`100%`)** | Mobile bottom-nav links (`h-14` split across 7 destinations), language pills, pagination, accent keys (`28×28 px`), level pills (`29×25 px`), Skill Tree tabs (`28 px` tall), and header icon buttons fall below the `44×44 px` minimum. |
| **Typography `< 12 px`** | **`400 / 410` (`97.6%`)** | Global overuse of `text-[9px]` (bottom nav, TimePressure ticks), `text-[10px]` (eyebrows, badges, header subtitle), and `text-[11px]` across metadata/chips. |
| **WCAG 2.2 Contrast Failures (`< 4.5:1` / `< 3.0:1`)** | **`403 / 410` (`98.3%`)** | Muted `slate-400`/`slate-500` text against navy/slate cards on Dark and pale slate on Light; plus white-text-on-light-canvas failure inside `/chess` (`.chess-lab`). |
| **Developer Jargon & AI Tells** | **`250 / 410` (`61.0%`)** | Monospace uppercase strings with `"//"` (`MODULE 03 // POLYGLOT LAB`, `MODULE 04 // BODY FORGE`, `AEROBIC CONDITIONING // GPS TELEMETRY`), `Skill Tree (DAG)`, `XP Ledger`, emoji inside functional buttons (`⚡`, `🎧`, `✍️`, `📖`), neon rainbow button colors. |
| **Clipped / Overflowing Tab Strips** | **`148 / 410` (`36.1%`)** | Body Forge 8-tab strip (`O1`), CS 4-tab strip (`O8`), and Chess Masters tab strip overflow their container cleanly without non-truncating visible cues or overflow menus (`overflow-x-hidden` hides scrollbar/affordance on CS strip). |
| **Bottom Navigation Occlusion Risk** | **`8` mobile sheet/tall scroll views** | Fixed `h-14` (`56 px`) bottom bar with `7` crammed destinations (`DASH CS DRILLS LANG FORGE CHESS CAL`), zero `env(safe-area-inset-bottom)` handling (`O10`), and modal/drawer tails colliding near viewport bottom (`cs-preferences`). |
| **Map Overlay Collisions (`O4`)** | **`3` measured pairwise intersections (`11,242 px²` total overlap)** | Confirmed on `bodyforge-cardio-locking-route` at `390×844` (detail measurements in `d1-key-measurements.json`). |

*(Note: Document-level `scrollWidth > innerWidth` reported `0` only because pages apply `overflow-x-hidden` on inner wrappers—which masks overflow by **silently clipping** inputs, tab items, and filter rows rather than letting content reflow cleanly.)*

---

## 2. Exact Root-Cause Mapping for `O1`–`O10` (Measured at `390×844` Dark)

| ID | Observed Symptom | Exact File & Lines | Measured Before Metrics (`390×844`) | Before Capture |
| :--- | :--- | :--- | :--- | :--- |
| **O1** | Body Forge tab strip cuts off `"Catalogue"` / `"Cardio"` at right edge without clear progression affordance | `client/src/pages/BodyweightPage.jsx:1558-1595` | Tab strip `scrollWidth > clientWidth` clipped behind narrow `w-6` fade mask; `PRs & Volume`, `Profile & Goals`, `Fuel & Macros`, `Wellbeing` hidden off-screen. | [dark-bodyforge-weekly.png](file:///c:/Users/ojiom/Desktop/White%20Room/design-previews/before/390x844/dark-bodyforge-weekly.png) |
| **O2** | Skill Tree `"Back to Body Forge"` sits beside heading, squeezing title & summary; sub-tabs cramped with dev jargon | `client/src/components/SkillTreePage.jsx:366-461` | Back button (`182×34 px`) squeezes `h2` (`Skill Tree & Movement Ladders`) to **`120 px` width × `84 px` height (`3 lines`)**; sub-tabs are **`28 px` tall** and use jargon `Skill Tree (DAG)` & `XP Ledger`. | [dark-bodyforge-skills-ladders.png](file:///c:/Users/ojiom/Desktop/White%20Room/design-previews/before/390x844/dark-bodyforge-skills-ladders.png) |
| **O3** | Catalogue search placeholder cut off (`"Search 69 exercise"`), uneven selects, off-screen filter chips, stark white box on cards | `client/src/pages/BodyweightPage.jsx:3261-3430` | `catalogue-search-input` uses fixed `w-44` (`176 px`), clipping `"Search 69 exercises…"`; 3 selects wrap at uneven flex-basis widths; filter chips clip right; `<Exercise2DStage>` sits inside bright box on dark cards. | [dark-bodyforge-catalogue.png](file:///c:/Users/ojiom/Desktop/White%20Room/design-previews/before/390x844/dark-bodyforge-catalogue.png) |
| **O4** | Cardio map HUD covers map; right controls crowd route edge; `"LOCKING GPS, ACCURACY 160M"` overlaps distance scrubber; warning overlaps lower edge & attribution | `client/src/components/cardio/CardioShell.jsx:1573-1662`, `client/src/components/cardio/CardioVectorMap.jsx:2124-2282` | **`cardio-route-scrub-bar` × `gps-status-pill` overlap = `230×30 px` (`6,900 px²`)**; **`cardio-route-scrub-bar` × `cardio-coarse-gps-advisory` = `322×11 px` (`3,542 px²`)**; **`cardio-coarse-gps-advisory` × `attribution` = `160×5 px` (`800 px²`)**. | [dark-bodyforge-cardio-locking-route.png](file:///c:/Users/ojiom/Desktop/White%20Room/design-previews/before/390x844/dark-bodyforge-cardio-locking-route.png) |
| **O5** | Road Safety card places title beside `"Got it, Stay Alert"` button (`5` lines) & uses `//` monospace uppercase | `client/src/components/cardio/CardioShell.jsx:2288-2312` | Heading (`Practical Road Safety // Lagos Road Work`) squeezed to **`86 px` width × `100 px` height (~`5 lines`)** on `390px` viewport. | [dark-bodyforge-cardio-safety.png](file:///c:/Users/ojiom/Desktop/White%20Room/design-previews/before/390x844/dark-bodyforge-cardio-safety.png) |
| **O6** | French dictation wraps 12 accents `10 + 2`, mismatched audio buttons, tiny `L1–L5` pills, heavy English block | `client/src/pages/LanguagesPage.jsx:1665-1850` | Accent keys: **`[10, 2]`** rows inside **`28×28 px`** buttons; Audio buttons **`177×34`**, **`168×34`**, **`73×34`** (`3` different widths/heights); **`L1–L5` are `29×25 px`**; no sticky primary action. | [dark-languages-french-dictation-story.png](file:///c:/Users/ojiom/Desktop/White%20Room/design-previews/before/390x844/dark-languages-french-dictation-story.png) |
| **O7** | Languages mode tabs wrap unevenly (`2 + 2`); `"Cached Offline Mode"` crowds boxed `TimePressureChip` | `client/src/pages/LanguagesPage.jsx:775-835`, `client/src/components/LanguageSpellingAndSrs.jsx:280-310`, `TimePressureChip.jsx:79-166` | French mode switcher breaks 4 tabs into 2 uneven rows on `390px`; `TimePressureChip` uses `9px`/`10px`/`11px` mono labels inside a tiny boxed card. | [dark-languages-write.png](file:///c:/Users/ojiom/Desktop/White%20Room/design-previews/before/390x844/dark-languages-write.png) |
| **O8** | CS Mentor cuts off `"Opportunities"`, truncates stage title & `"Next:"` with ellipses, crowds chips above chat | `client/src/components/cs/CsTodayStrip.jsx:62-180` | `cs-nav-opportunities` clipped (`Opportu…` at `390px`); Stage title & `Next:` truncated with `truncate max-w-[260px]`; 5+ stacked pills/chrome eat vertical height before chat starts. | [dark-cs-mentor.png](file:///c:/Users/ojiom/Desktop/White%20Room/design-previews/before/390x844/dark-cs-mentor.png) |
| **O9** | Global tiny grey text (`9–11px`), mixed button hues/radii (purple, sky, orange, emerald, rose, white), `MODULE 0X //` prefixes | `client/src/index.css`, `Pages/*` | All 400 non-auth audited views contain `< 12 px` text; contrast failures average `8–15` elements per screen (`slate-400`/`500` on `#0c1220`). | [dark-dashboard.png](file:///c:/Users/ojiom/Desktop/White%20Room/design-previews/before/390x844/dark-dashboard.png) |
| **O10** | Fixed 7-item bottom nav (`9px` mono) + missing safe-area inset + tight scroll padding | `client/src/layouts/RootLayout.jsx:101-166` | 7 items squeezed into `h-14` (`56px`, width `~55px`, label `9px`), zero `env(safe-area-inset-bottom)`, occludes bottom content inside sheets/short scroll tails (`cs-preferences` detected overlap). | [dark-dashboard.png](file:///c:/Users/ojiom/Desktop/White%20Room/design-previews/before/390x844/dark-dashboard.png) |

---

## 3. Additional Critical Defects Uncovered by D1 Visual & DOM Inspection

1. **`.chess-lab` Dark Mode Inversion Contrast Bug (`ChessPage.jsx` / `index.css`):**
   - Visual inspection of [dark-chess-play.png](file:///c:/Users/ojiom/Desktop/White%20Room/design-previews/before/390x844/dark-chess-play.png) revealed that `/chess` renders a bright light-grey surface even in **Dark Mode**, while `<AppHeader />` brand title `"ROOM ZERO"`, `"Chess Lab"`, `"MASTERS"`, `"PUZZLES"`, `"LEARN"` render in **white/pale-slate text** — making header and sub-navigation nearly unreadable (`~1.1–1.4:1` contrast!).
2. **`Room Zero` Dark Header Glitch on Scroll (`dark-bodyforge-cardio-locking-route.png`):**
   - Look at the top-left of `dark-bodyforge-cardio-locking-route.png`: `"ROOM ZERO"` lost contrast against the sticky dark translucent header (`backdrop-blur-md bg-[#090d16]/85`) because light-mode dark ink leaked into the logo title span on state transition.
3. **Auth Screens (`LoginPage.jsx`, `RegisterPage.jsx`):**
   - Dev-themed terminal labels (`"TRAINEE EMAIL"`, `"PASSPHRASE"`, `"ENTER CRUICBLE"`), `14px` text inputs (triggering iOS Safari zoom on focus), `< 44px` button/toggle hit height (`5`–`7` small targets).
4. **Calendar (`CalendarPage.jsx`) & Settings (`SettingsPage.jsx`):**
   - Calendar renders `Progress Ledger` eyebrow badge, `CS Ledger search: "When di` truncated placeholder (`390px`), `9` rainbow module pills wrapping across 3 rows, and small `28–36px` icon controls.
   - Settings mixes sky/rose/indigo/emerald cards and switches (`h-6 w-11` toggles `< 44px` tap region).
5. **Crucible Pressure Index & TimePressureChip (`DashboardPage.jsx`, `CrucibleIndexCard.jsx`, `DrillPage.jsx`):**
   - Semicircular neon gradient SVG arc labeled `NOMINAL` (`PressureGauge.jsx`), `What is this?` wraps onto row 2 on `390px`, `TimePressureChip` uses `9px` min/max scale labels and competes next to `"Cached Offline Mode"` inside `LanguageSpellingAndSrs`.

---

## 4. Page-by-Page Defect Matrix (`360px / 390px / 430px / 768px / 1440px`)

| Area | Key Screens Audited | Primary Visual & Responsiveness Issues to Resolve in D2/D3 |
| :--- | :--- | :--- |
| **Global Shell & Auth** | `auth-login`, `auth-register`, `RootLayout`, `AppHeader` | `9px` bottom nav labels, 7 items squeezed on `360/390px`, missing `safe-area-inset-bottom`, `14px` inputs (iOS zoom risk), terminal jargon on Sign In. |
| **Dashboard** | `dashboard` (Dark & Light) | `10px` grey eyebrows, multiple nested equal-weight bordered cards, neon gradient arc gauge (`NOMINAL`), two competing accent hues (sky CTA + orange badge). |
| **CS Track** | `cs-mentor`, `cs-roadmap`, `cs-build`, `cs-opportunities`, `cs-preferences` | Clipped `"Opportunities"` tab (`O8`), truncated stage title & `Next:` action, heavy chrome stacking above chat, multi-color chips, bottom-nav overlap inside sheet (`cs-preferences`). |
| **Drills & Languages** | `drills`, `languages-igbo`, `languages-french-*`, `languages-write`, `languages-catalogue`, `languages-english` | Uneven mode wrapping (`O7`), emoji tab icons, cramped `TimePressureChip`, broken Dictation mobile hierarchy & `10+2` `28px` accent keys (`O6`). |
| **Body Forge & Skill Tree** | `bodyforge-weekly`, `workout`, `catalogue`, `catalogue-detail`, `skills-*`, `prs`, `profile`, `fuel`, `wellbeing`, `checkin-modal` | Clipped tab strip (`O1`), indigo/rose/orange button clash, truncated catalogue search & jagged selects (`O3`), blank light canvas on dark cards, squeezed `120px` Skill Tree title & `(DAG)`/`Ledger` jargon (`O2`). |
| **Cardio & Vector Map** | `cardio-idle`, `cardio-locking-route`, `cardio-running`, `cardio-safety` | `3` active overlay intersections (`11,242 px²`) between scrubber, GPS pill, coarse warning & attribution (`O4`); `5-line` squeezed Road Safety heading (`O5`). |
| **Chess Lab** | `chess-play`, `puzzles`, `learn`, `masters`, `style`, `history`, `leaks`, `profile` | Dark mode white-canvas inversion ruining contrast on title & tabs; clipped Masters tab strip; `14` truncated strings on mobile Masters view; inconsistent sub-card styling. |
| **Calendar & Settings** | `calendar`, `calendar-event-modal`, `settings` | Rainbow module filter pills, truncated CS search placeholder, small switches/buttons (`< 44px`), uppercase monospace labels (`O9`). |
