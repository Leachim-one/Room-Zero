# Room Zero — Architectural Decisions Log (`DECISIONS.md`)

All assumptions and architectural decisions made while planning and implementing `N1`–`N7` are recorded here in chronological order.

---

## Phase P0 Decisions (Audit & Plan)

### `D-01` — Single Authoritative Client Time Architecture (`N3`, `N7`, P1)
- **Decision:** Introduce one centralized `NowProvider` + `useNow(intervalMs)` hook backed by a single second/minute-aligned `setInterval`, synchronized against `GET /api/v1/time` via clock offset (`serverEpochMs - clientEpochMs`), and immediately resynced on `visibilitychange` / window `focus`. Format all displays via `Intl.DateTimeFormat` using user timezone (default `Africa/Lagos`).
- **Why:** Currently `CSPage.jsx` only runs a timer interval when `activeTimer?.status === 'running'`, leaving `CsTodayStrip` (`now.localTime12h`) and multiple page date derivations frozen on mount until refresh (`WritingPage.jsx`, `BodyweightPage.jsx`, `CalendarPage.jsx`, `DashboardPage.jsx`, `SettingsPage.jsx`).

### `D-02` — Unified Proactive Nudge Scheduler & Legacy Cleanup (`N1`, Red Badge `"2"`, P2)
- **Decision (pending user confirmation in P0 Q3):** Retire `startNotificationScheduler()` in `csNotifications.service.js` and keep `startProactiveNudgeScheduler()` (`csProactiveNudges.service.js`) as the single server scheduler. Fix the `transports = null` bug in `deliverDueScheduledNudgesForUser()` / `runProactiveNudgeSweep()` so `dispatchThroughProviders()` receives `{}` instead of `null`. Mark legacy orphaned `CsNotificationLog` docs read via dry-run + backed-up reversible migration and wire UI badge clearing to active actions + "Mark all read".
- **Why:** Running two schedulers created orphaned unread `CsNotificationLog` rows with no UI consumer while proactive nudges crashed silently with `TypeError: Cannot read properties of null (reading 'sendEmail')`.

### `D-03` — Optional Env Validation & Secret Hygiene (`N1`, P2)
- **Decision:** Add `TELEGRAM_BOT_TOKEN` and `APP_BASE_URL` to `server/src/config/env.js` (`zod` optional strings with safe defaults) and `.env.example` so Room Zero boots cleanly when unconfigured. Never expose raw tokens in client payloads, API responses, logs, or markdown diagnostics (redacted to presence, character length, and last 4 chars only).
- **Why:** Enforces operating rule: optional env keys validated at startup without breaking boot, and zero secrets in client or logs.

### `D-04` — Outbound-Only Telegram Scope (`N1`, P2)
- **Decision (pending P0 Q2):** Implement outbound delivery, verification, test button, bot deep-link, optional `getUpdates` "Find my chat ID" (only when no webhook is registered), quiet hours (`22:00`–`06:30 Africa/Lagos`), frequency caps, feature-toggle gating, retries/`429` handling, and per-nudge idempotency. Defer interactive two-way commands (`/status`, `/today`, `/start_timer`, `/stop_timer`) unless explicitly approved.
- **Why:** Matches P2 explicit scope rule.

### `D-05` — Feature Toggles Orthogonal to Progression Unlocks (`N2`, P3)
- **Decision:** Keep user feature toggles (server-stored per user in a dedicated preference schema/model, checked via `requireFeature(id)` -> `403 feature_disabled`) completely separate from crucible progression locks (`requireUnlocked` / `UNLOCK_ALL`). Omit `dashboard` and `calendar` completely from the toggle registry (no switch, no lock icon, server rejects attempts to disable them). Keep `settings` and logout unconditionally accessible. Derive top desktop nav, mobile bar, Dashboard cards/checklist, Stats tiles, Calendar filters/events, CS mentor tools, and notifications from the single config tree. Disabling never deletes user data; `Reset (Everything)` preserves toggles unless the user explicitly checks `"also reset settings"`.
- **Why:** Ensures "switching back on restores the whole system exactly as meant" without conflating progression unlocking with personal UI simplification.

### `D-06` — Reversible Merge of Writing into Languages (`N4`, P4)
- **Decision:** Merge the Writing studio into `LanguagesPage.jsx` under a segmented mode switcher (`Spelling`, `Dictation`, `Write`) alongside language selection (`French`, `English`, `Igbo` where applicable), redirect `/writing` -> `/languages?lang=fr&mode=write`, keep Writing under the unified `languages` reset scope (already grouped in `server/src/config/modules.js:204-285`), and keep existing `Attempt` (`french_writing`), `TrackState`, and `ProgressEvent` history intact via reversible backed-up migration. Default prompt category adds `"Raconte ta journée"` while preserving existing category prompts. Fix `bonjour` POS/plural defects using dictionary-backed validation and restrict `"conjugated forms accepted"` copy to verbs.
- **Why:** Preserves full user writing history, prevents broken bookmarks/links, and eliminates the 6 verified UI/matching defects.

### `D-07` — Chess Learn 4-Step Engine Loop & Offline Dataset (`N5`, P5)
- **Decision (pending P0 Q5):** Upgrade the 42 lessons across 7 modules (`server/src/config/chessLessons.js`) to `{ id, module, demo, text, challenge, mastery }`, running Stockfish exclusively in Web Workers for both seed-time verification (solvability + mate depth) and live `Do` challenge defence. Seed `lichess-org/chess-openings` locally on server after verifying CC0 licence rather than relying on external network calls during gameplay. Persist lesson mastery into the single existing Chess stats/profile model (`ChessProfile`) with backed-up migration of prior completion records.
- **Why:** Prevents unwinnable endgames, eliminates external runtime failures, and keeps `Learn`, `Profile`, `Puzzles`, and recommendations synchronized.

### `D-08` — Cardio Kilometre Pointers & Multi-Area Stress Coverage (`N6`, P6)
- **Decision:** Replace static overlap-forced distance markers (`CardioVectorMap.jsx:411-465`) with zoom-tier marker thinning (`1 km`, `2 km`, `5 km`), screen-space bounding-box collision filtering (`>= 48px` vs other markers, start/finish, direction chevrons, and live GPS puck), zoom-scaled sizing, loop start/finish merge, lateral offset / distinct outbound-return markers for out-and-back routes, and dynamic live km markers triggered during Free Run. Evaluate all 4 modes across Lagos zones (`Omole`, `Ojodu Berger`, `Ikeja GRA`, `Lekki`) and publish full telemetry in `CARDIO_TEST_REPORT.md`.
- **Why:** Directly resolves label stacking and hidden route geometry while testing real routing, noise filtering, persistence, and error recovery across modes.

---

## P0 User Confirmations & Scope Updates

### `D-09` — CS Track & Mentor Permanently Non-Toggleable (`Q1`, P3)
- **Decision:** Keep **CS Track** (and its Mentor sub-view) permanently enabled alongside **Dashboard** and **Calendar** with no toggle switch and no lock icon; Settings UI omits them from toggles and server `PUT /api/v1/settings/features` rejects any attempt to disable them.
- **Why:** Confirmed by user at P0 Question 1 (`"the cs should be kept, it shouldn't be toggled"`).

### `D-10` — Telegram Outbound-Only Scope (`Q2`, P2)
- **Decision:** Keep P2 focused strictly on making outbound Telegram delivery work reliably (bot/mentor nudges, test button, status check, chat ID detection helper, retries/rate limits) rather than adding interactive two-way bot commands.
- **Why:** Confirmed by user at P0 Question 2 (`"just make the system able to message me via telegram"`).

### `D-11` — Unified Scheduler & Legacy Badge Cleanup (`Q3`, P2)
- **Decision:** Retire the legacy `startNotificationScheduler()` loop in `server/src/server.js`, standardize on `startProactiveNudgeScheduler()`, run a dry-run + backed-up reversible migration marking orphaned legacy unread `CsNotificationLog` entries read (clearing the stuck red `"2"` CS badge), and add in-UI mark-all-read synchronization.
- **Why:** Approved by user at P0 Question 3 (`"do what is best about that aspect"`).

### `D-12` — Languages Compact Structure & Last-Used Tab (`Q4`, P4)
- **Decision:** Merge `/writing` into `/languages` as `Write` alongside `Spelling` and `Dictation`, redesign the Languages page into a cleaner, more compact structure, and persist/restore the user's last active language + mode as the default landing tab when navigating to `/languages` (while `/writing` redirects directly to `/languages?lang=fr&mode=write`).
- **Why:** Directed by user at P0 Question 4 (`"improve the structure in the language section, make the page much better, and more compact, i believe the default tab should land where you previously stopped at in whatever language you were learning"`).

### `D-13` — Local CC0 Opening Dataset (`Q5`, P5)
- **Decision:** Vendor and seed the CC0-licensed `lichess-org/chess-openings` dataset locally on the server for deterministic offline Chess Learn Opening Trainer variations and deviation explanations.
- **Why:** Approved by user at P0 Question 5 (`"yes that would be great actually"`).

### `D-14` — Cardio Production-Grade Routing & Free Run Map Focus (Item 6, P6)
- **Decision:** Prioritize deep map routing quality in P6: ensure **Loop Circuit** generates true multi-waypoint street-following walkable loops (not artificial circular loops), ensure all modes align start-to-end strictly along real walkable ways with well-spaced kilometer pointers, make **Free Run** track and animate the user's live GPS movement smoothly on the map, trace the traversed route, emit dynamic km markers as crossed, and allow saving adequate Free Run tracks as reusable named routes.
- **Why:** Explicit user requirement at P0 Item 6 (`"the loop circuit, it doesn't select actual ways, it just makes a circle... free run also, should be able to track your current location and move according to the way you move on the map and it can be saved as a route if adequate"`).

---

## Phase P3 Decisions (Settings Feature Toggles)

### `D-15` — Progression Unlocks vs. User Feature Toggles & Cascade Semantics (`N2`, P3)
- **Orthogonal Security & Access Model:**
  - **Progression Unlocks (`requireUnlocked` / `UNLOCK_ALL`):** Governed by trainee day counter (`ENGINE_CONFIG.UNLOCK_SCHEDULE`, admin/test bypass when `UNLOCK_ALL=true` outside tests). Represents curriculum readiness.
  - **User Feature Toggles (`UserFeaturePreference` / `requireFeature`):** Governed strictly by user choice via `GET/PUT /api/v1/settings/features` and shared declarative registry (`server/src/config/featureRegistry.js`, `client/src/config/featureRegistry.js`). **NEVER bypassed by `UNLOCK_ALL` or `role === 'admin'`.**
- **Non-Toggleable Core (`NON_TOGGLEABLE_IDS`):** `dashboard`, `calendar`, `cs`, `cs.mentor`, `settings`, and `logout` never appear as switches or lock icons in Settings and are rejected with HTTP `400 non_toggleable_feature` on `PUT /api/v1/settings/features`.
- **Explicit vs. Effective Cascade Semantics:** Disabling a parent module (`languages`, `bodyweight`, `chess`) records only the parent in `disabledFeatureIds` while `computeEffectiveDisabledFeatures()` derives effective disabled descendants (`languages.*`, `bodyweight.*`, `chess.*`). Re-enabling the parent automatically restores previously enabled children while preserving any child explicitly disabled prior to parent disable. Enabling a child while its parent is off returns HTTP `400 parent_feature_disabled` unless `autoEnableParent: true` is supplied (used on deep-link recovery screens).
- **Non-Destructive Hiding & Reset Preservation:** Turning features off returns `403 feature_disabled` on module APIs and excludes disabled modules from Calendar, Stats, Dashboard cards/checklist/pressure sums, and Mentor context without mutating or deleting underlying training records. `Reset (Everything)` preserves `UserFeaturePreference` and local preferences by default unless `"Also reset settings"` (`resetSettings: true`) is explicitly checked.

---

## Phase P4 Decisions (Writing Merged into Languages + Compact Layout)

### `D-16` — Unified Languages Hub (`N4`, P4)
- **Navigation & Registry Collapse:** Removed standalone `writing` from top-level navigation (`7` top-level nav entries: Dashboard, CS Track, Drills, Languages, Body Forge, Chess Lab, Calendar) and moved French Writing Studio under `languages.write` (`parent: 'languages'`) across both `server/src/config/featureRegistry.js` and `client/src/config/featureRegistry.js`. Legacy `'writing'` aliases map transparently to `'languages.write'`. `/writing` renders a client redirect (`Navigate to="/languages?lang=fr&mode=write" replace />`), and `MINI_APPS` displays `5` launcher tiles with Writing unified inside Languages.
- **Compact Landing & Last-Used Tab Persistence:** `LanguagesPage` uses a single compact language switcher (`Igbo`, `Français`, `English`) paired with a contextual segmented sub-mode bar (`Write`, `Spelling & SRS`, `Dictation`, `Catalogue` for French; `Spelling & SRS`, `Catalogue` for English; `Shadowing`, `Drills`, `Bank`, `SRS` for Igbo). Last active `{ lang, frMode, enMode, igMode }` persists per user in `localStorage` (`rz_languages_last_state_<userId>`) and restores cleanly on return when no explicit URL query params override it.
- **"Raconte ta journée" Default, Tense Scaling & Backward-Compatible MinWords:** Added `daily_narration` (`"Raconte ta journée"`) prompts across levels 1–5 as the default writing mode (with existing topic categories selectable under `Topics`). Level-scaled tense guidance (`Présent` -> `Passé composé` -> `Imparfait + Passé composé` -> `Passé + Présent + Futur simple` -> `Conditionnel + Subjonctif`) augments `ENGINE_CONFIG.FRENCH_WRITING.LEVELS[1..5]` while preserving calibrated `minWords` (`15, 50, 120, 250, 400`).
- **Morphological Detection, POS Fix & SRS Integration:** `frenchMatching.js` (mirrored across server & client) tokenizes French apostrophe elisions (`l'`, `j'`, `d'`, `qu'`, etc.), regular/irregular conjugations, noun/adjective inflections, and compound forms; detects accent-insensitively while still surfacing missing-accent spelling corrections; normalizes invariable POS entries (`bonjour` -> `interjection` with no synthetic `bonjours`); and restricts `"conjugated forms accepted"` copy strictly to sets containing verbs. Exact displayed 3 words flow through `POST /api/v1/writing/submit` to rubric grading (`wordUsage`, `corrections`, `strengths`, `rewrite`), feeding `Attempt.errorPatterns` and queueing missed/misused/accent-errored words into `MissedWord` SM-2 SRS.
- **Preserved History & Migration:** Executed dry-run + JSON-backed reversible migration `server/src/scripts/migrateWritingIntoLanguages.js`, updating `Word`, seeding `"Raconte ta journée"` prompts, migrating `UserFeaturePreference` `'writing'` -> `'languages.write'`, and preserving existing `Attempt`, `TrackState` (`french_writing`), and `ProgressEvent` (`writing`) history untouched.

---

## Phase P5 Decisions (Chess Lab Learn Redesign)

### `D-17` â€” 4-Step Interactive Learn Loop, CC0 Opening Book, Generators & Unified Mastery (`N5`, P5)
- **Curriculum Expansion & Non-Breaking Schema Layer:** Retained all legacy fields on the 42 original lessons in `server/src/config/chessLessons.js`, added the 43rd lesson `mate_bodens_mate` (`Boden's Mate`), and overlaid structured `{ demo, text, challenge, mastery }` blueprints onto every lesson via `server/src/config/chessLessonBlueprints.js` (`text.summary <= 120` words).
- **Four-Step Pedagogical Loop:** Redesigned `ChessLessonPlayer.jsx` around **Watch -> Read -> Do -> Review**: `Watch` autoplays on lesson load while honoring `prefers-reduced-motion: reduce`; `Read` distills the concept with **Key Idea** and **Common Mistakes**; `Do` executes goal-based interactive challenges against Stockfish (`useLessonStockfish.js` with serialized `isready`/`readyok` queue) or the vendored CC0 Lichess opening dataset (`350` validated variations in `lichessOpeningsCC0.json`) with 3-tier hints, unlimited varied retries, and strict completion gating before `Review` unlocks.
- **Unified Mastery & Migration:** Mastery requires `requiredChallenges: 2` passes in `ChessProfile.lessonProgress` (`1.0` credit with `0–1` hints used, `0.5` credit with `2+` hints used), updating `completedLessons`, `masteredLessons`, `DayLog.checklist.chess`, and `ProgressEvent`. Executed reversible backed-up migration `server/src/scripts/migrateChessLessonProgress.js` without discarding prior user progress.

---

## Phase P6 Decisions (Body Forge Cardio Heavy Routing, Geodesy & Kilometre Pointers)

### `D-18` — Multi-Provider OSM Street Routing Failover, Collision-Cleared 2x DPR Canvas Km Pointers & Free Run Saved Routes (`N6`, `D-14`, P6)
- **Resilient Multi-Provider OSM Pedestrian Routing & Snapping (`server/src/services/cardioRoute.service.js`):**
  - Live routing executes a 4-provider pedestrian chain (`valhalla-pedestrian` -> `brouter-pedestrian` -> `osrm-foot` -> `ors-foot`) with a `5,000 ms` per-provider timeout, immediate fatal-error failover (`isProviderFatalError` on `AbortError`, `5xx`, `429`, or socket errors so unresponsive servers never burn retries across 6 compass sectors), and a `45 s` per-provider unhealthy cooldown circuit-breaker (bypassed when `customProviders` or mocked `fetchImpl` is injected in unit tests).
  - Road snapping (`snapCoordinatesToRoads`) uses `valhalla-locate` first (a single batch `POST` for up to 50 points in `~800 ms`), falling back to batched `osrm-nearest` and `ors-snap`.
  - Authoritative distance calculation measures the actual Haversine polyline length (`measurePolylineMeters`) whenever `coordinates.length > 4`, guaranteeing `0.00%` drift between displayed distance and drawn geometry.
- **Perimeter-Start Loop Calibration & Exact Trimmed Out-and-Back:**
  - `buildLoopWaypoints` places `start` strictly on the loop perimeter (`loopCenter` offset by `radius * elongation` along candidate sector bearing) rather than at the center of radial spokes, and `solveCalibratedLoopCircuit` evaluates compass sectors by combined distance error and `computeBacktrackingRatio`.
  - `solveCalibratedOutAndBack` routes along walkable streets and trims the outbound leg via `trimPolylineToDistance(coordinates, targetMeters / 2)` so the turnaround marker `T` sits at exact half-distance (`0.00%` target distance error across all 20 Lagos Out-and-Back matrix runs).
- **Zero-Glyph 2x DPR Canvas Kilometre Pointers & Tier 4 Offline Canvas (`client/src/utils/cardioKmMarkers.js`, `client/src/components/cardio/CardioVectorMap.jsx`):**
  - `layoutKmPointersForViewport` thins markers by zoom tier (`1 km` at `zoom >= 14.2`, `2 km` at `12.5..14.2`, `5 km` at `< 12.5`), offsets pills orthogonally (`24..27 px`) beside the route polyline with anchor dots and leader lines so the route line is never covered, separates Out-and-Back outbound (`visualSide: +1`, orange border) and return (`visualSide: -1`, `↩` cyan border) pills to opposite sides of the street, merges Loop/co-located start and finish into one `S/F` badge, and enforces `>= 48 px` screen-space collision clearance against peers and obstacles (`>= 44 px` for direction chevrons).
  - Pills and chevrons render via 2x DPR HTML5 Canvas `ImageData` sprites (`map.addImage(..., { pixelRatio: 2 })`), removing all dependency on external PBF font glyph servers and enabling a 4th resilience tier (`createOfflineFallbackStyle` in `cardioMapConfig.js`) that keeps route geometry, km pointers, chevrons, and live GPS tracking operational even when all vector and raster tile servers are unreachable.
- **Free Run Live Tracking & Save-as-Route Persistence (`CardioLiveScreen.jsx`, `CardioSummaryModal.jsx`, `CardioRoute.js`):**
  - `filterGpsFix` rejects coarse accuracy (`> 50 m`), out-of-order/duplicate timestamps (`timeDeltaSec <= 0`), velocity spikes (`> 9 m/s`), and stationary micro-drift (`< 2 m`). Free Run emits dynamic km pointers as each kilometre is crossed, announces goal completion without auto-stopping, and allows saving tracks covering `>= 300 m` across `>= 3` GPS fixes to MongoDB `CardioRoute` via `GET/POST/DELETE /api/v1/cardio/saved-routes` (registered under `bodyweight` and `everything` reset scopes in `server/src/config/modules.js`).

---

## Phase Q0 Decisions (`R1`–`R12` Audit & Architecture Plan)

### `D-19` — Drills Cleanup & Unified Time Pressure Presentation (`R1`, `R2`, Q1)
- **Decision:** Remove the standalone `"looking for French or English spelling"` signpost (and dead `Ctrl+Space` spelling handler) from `DrillPage.jsx` while preserving spacing. Build one reusable `TimePressureChip` component synced with `ENGINE_CONFIG.ADAPTATION` (`100%` baseline marker, `200%` configured max cap, plain-language subtitle `"Clock is X% tighter/looser than your baseline"`, and explanatory tooltip) and deploy it uniformly across `DrillPage`, `FrenchWritingStudio`, `LanguageSpellingAndSrs`, and `StatsPage`. Keep `PressureGauge` strictly labeled for aggregate crucible Pressure Index (`Σ levels + CS quota`).
- **Why:** Eliminates legacy migration noise and makes adaptive clock pressure self-explanatory and consistent everywhere it appears.

### `D-20` — Body Forge IA Declutter, Fullscreen Map & `/bodyweight/skills` Sub-Page (`R3`, `R4`, `R6`, Q2)
- **Decision:** Keep Body Forge `Catalogue` and `Workout Chamber` hands-free flow completely untouched. Declutter Body Forge tabs by scoping full banners (`BodyForgeLevelBar`, `Safety`, `Cardio Privacy`) via compact summary chips/disclosures so cardio map and primary actions sit above the fold at `1920x1080`, consolidating redundant `Me` / `Progress` navigation without breaking existing URL slugs (`/bodyweight/profile`, `/fuel`, `/wellbeing`, `/weekly`, `/cardio`, `/progress`, `/catalogue`), fixing the broken `handleTabSwitch('stats')` reference and `personalRecords?.length === 0` blank card bug, replacing the inline unportaled Skill Tree modal with a deep-linkable `/bodyweight/skills` sub-page (`Ladders`, interactive pan/zoom DAG `Tree`, `Ledger`), and keeping `CardioVectorMap` mounted in place across Fullscreen API + `100dvh` safe-area fallback toggles so MapLibre WebGL and GPS state never reset.
- **Why:** Fixes viewport clipping, modal off-screen centering (`bf_skill_tree_modal_dark_1920.png`), overlay collisions, and heavy tab clutter without removing user data or features.

### `D-21` — Body Forge "Me" Pages Metric Canonical Storage & Safety Fixes (`R5`, Q2)
- **Decision:** Store all heights, weights, and circumference measurements canonically in metric (`cm`/`kg`) in MongoDB, converting strictly at display/input boundaries (fixing `OnboardingWizardModal`, `ProfileGoalsTab`, `TimelineEstimatorView`, `WeightLogChart` Imperial corruption); load private photos cleanly in dev and prod (adding Vite `/api` proxy / authenticated URL resolution) while enforcing blur-by-default inside Before/After comparisons and complete JPEG (`APP1`/`APP13`/`COM`) + WebP (`EXIF`/`XMP`) metadata stripping; lift/persist active meal plate state across Fuel sub-tabs; wire `FOOD_DISTRESS_RESPONSE` and true underweight target pausing; and repair all 4 critical Wellbeing defects (`activeProgram.weeklyReview.changesApplied` target, `Mild` vs `Sharp` pain routing, matching `painLocation` enums, and descending sort for newest-N check-in history).
- **Why:** Resolves clinical safety blockers, unit corruption, and broken UI state flows verified during the Q0 audit.

### `D-22` — Chess Lab Visual Normalization, Expanded Original Masters & Slate-Blue Default Board Theme (`R9`, Q3)
- **Decision:** Keep Chess Lab `Learn` (`ChessLessonPlayer.jsx`) layout and functional behaviour completely untouched. Normalize spacing, radii (`rounded-2xl` / `rounded-xl`), dark surface palette, and explicit button tokens across `Play`, `Masters`, `Puzzles`, `My Style`, `History`, `Your Leaks`, and `Profile`; fix `chess.controller.js` `recordGame` to forward `opponentId`/`opponentName`/assist counts; expand `Masters` across Legends, World Champions, Modern Professionals, and Rising Stars with original SVG cartoon portraits (`48px` & `160px`, zero photo tracing, `"inspired by"` disclaimer); and add a per-user `Board Theme` picker (10+ themes with Slate Blue `#cbd5e1` / `#475569` first as default, applied across `Play`/`Puzzles`/`Review`, plus opt-in toggle if the user chooses to apply it to `Learn`).
- **Why:** Delivers Chess.com-level polish, working Master W/D/L telemetry, and customizable high-contrast board visuals without altering game/lesson mechanics.

### `D-23` — Unified Telegram Platform V2 (`R11`, Q4)
- **Decision:** Extend `telegram.service.js` via a central composer enforcing consistent module source headers (`Body Forge`, `Calendar`, `Chess Lab`, `CS Track`), quiet hours (`22:00-06:30 Africa/Lagos`), daily caps, and feature toggles. Support configurable `TELEGRAM_MODE=polling|webhook` (`polling` default locally, secret-token header for webhook), strict chat-id authorization on every update & callback, unified tool-calling + inline keyboards (`Done`, `Snooze`, `Skip`, `Stop Ring`), honest `"Ring mode"` escalating repeated alerts (plus phone notification-sound guidance & optional third-party Android automation notes), and a structured 120–220 word Groq Encouragement Composer with deterministic supportive fallback.
- **Why:** Makes Room Zero bi-directionally interactive from Telegram across every module while preserving privacy, honesty about OS alarm constraints, and notification discipline.

### `D-24` — Calendar Event & Reminder Additions + Body Forge Trainer Dispatch (`R10`, `R7`, Q5)
- **Decision:** Preserve Calendar's existing UI/behaviour strictly (additions only). Add `CalendarEvent` & `CalendarReminder` models (registered in `server/src/config/modules.js`), per-event multi-offset reminders (default 1 day before, channels `in-app | telegram | both`, Ring mode), templates (`Document Expiry`, `Birthday`, `Religious/Catholic`, `Custom`), deterministic Computus moveable feasts + configurable Nigeria **CBCN 4 Holy Days of Obligation**, Telegram natural-language creation with confirmation card, and a persistent restart-safe catch-up scheduler. Build Body Forge morning session, pre-workout, post-workout 2-tap debrief, and missed-exercise Telegram messages without adding any in-app chatbot to Body Forge.
- **Why:** Eliminates missed life/religious/training commitments through reliable server scheduling and authentic human-style trainer follow-ups.

### `D-25` — Hypertrophy Trainer Brain, Groq Model Capability Alignment & 4-Candidate Free Voice Lab (`R8`, `R12`, Q6–Q7)
- **Decision:** Replace the 1x/week bro-split in `programGenerator.service.js` (which left `triceps` at 2 sets/week) with an evidence-based full-body >=2x/week hypertrophy engine driven by configured `"Lean Athletic"` 3-milestone proportion targets, monthly body measurements, gap priority scoring, Mon/Wed/Fri internship session condensing, and invariant audit tests (`HYPERTROPHY_AUDIT.md`). Document and handle via Q1 the verified live Groq capability gap (no vision model returned by `groq.models.list()`, whereas `canopylabs/orpheus-v1-english` TTS **is** active). For R12 Voices (`Q7`), benchmark 4 free TTS candidates (Natural/Neural OS/Edge voices, local WASM `kokoro-js` [Apache-2.0], local WASM Piper [MIT], Groq `canopylabs/orpheus-v1-english`) in a Settings Voice Lab blind A/B page and play pre-rendered static workout cues on the Web Audio clock so `w1GoldenScriptAndDrift` timing remains exact.
- **Why:** Grounds both physical programming and speech synthesis in measured physiology, verified free model capabilities, and exact audio clock determinism.

---

## Q0 User Confirmations & Scope Updates

### `D-26` — Optional Gemini Free Tier Vision Only; Groq Unchanged (`Q1 Answer`, `Q6`)
- **Decision:** Wire optional free-tier Gemini vision (`GEMINI_API_KEY`, Zod-optional) strictly for per-photo physique visual observations in Phase Q6; keep Groq unchanged across all existing chat, mentor, grading, trainer text, and TTS pipelines.
- **Why:** Confirmed by user at Q0 Question 1 (`"use the gemini free tier then, but it would only be for visual stuff, groq would continue doing what it has always been doing"`).

### `D-27` — Body Forge Declutter Scope Lock (`Q2 Answer`, `Q2`)
- **Decision:** Proceed with professional Body Forge declutter (grouping/simplifying clutter, fixing duplicate matrices, compact disclosures) while keeping **Catalogue** strictly unchanged and **Workout Chamber** hands-free flow intact (light structural/visual polish only where needed without changing its hands-free flow).
- **Why:** Confirmed by user at Q0 Question 2.

### `D-28` — Calendar Catholic & Muslim Observances, Excluding Novelty Days (`Q3 Answer`, `Q5`)
- **Decision:** Support viewing and subscribing to official Nigeria CBCN 4 Holy Days of Obligation, major Catholic feasts, and major Muslim festivals (so the user can congratulate friends), while strictly excluding novelty/internet days (e.g., Dogs Day, Cat Day) from notifications; provide an optional Calendar reset scope in Settings -> Danger Zone.
- **Why:** Confirmed by user at Q0 Question 3.

### `D-29` — Telegram Default Polling/Webhook & Intent Auto-Routing (`Q4 Answer`, `Q4`)
- **Decision:** Set `TELEGRAM_MODE=polling` as default for local development (`webhook` + secret token for prod), and auto-route free-text Telegram messages across CS Mentor, Body Forge Trainer, and Calendar using unified intent/tool-calling with explicit `/cs`, `/forge`, `/cal` overrides.
- **Why:** Confirmed by user at Q0 Question 4.

### `D-30` — 4-Candidate Voice Lab & Optional Telegram OGG/Opus Voice Notes (`Q5 Answer`, `Q7`)
- **Decision:** Evaluate all 4 free TTS candidates (OS/Edge Natural voices, `kokoro-js`, Piper WASM, Groq `canopylabs/orpheus-v1-english`) in Settings Voice Lab and support optional Telegram OGG/Opus encouragement voice notes behind an explicit toggle.
- **Why:** Confirmed by user at Q0 Question 5.

---

## Phase Q2 Implementation Record (`R3`, `R4`, `R5`, `R6`)

- **Executed Scope (`D-20`, `D-21`, `D-27`):**
  - Completed `R3` Body Forge UI declutter while keeping the `Catalogue` (`BodyweightPage.jsx`) and hands-free `Workout Chamber` (`AutomaticWorkoutPlayer`) functionally untouched; moved MapLibre above the fold and folded secondary banners/matrixes into clean disclosures.
  - Delivered `R4` in-place Fullscreen Cardio Map (`CardioVectorMap.jsx`, `CardioLiveScreen.jsx`, `CardioShell.jsx`) with Fullscreen API + `100dvh` fixed-overlay fallback, preserving MapLibre WebGL/GPS state and closing cleanly on button click, `Escape`, or browser Back (`popstate`).
  - Audited and repaired `R5` "Me" pages (`ProfileGoalsTab`, `NutritionFuelTab`, `Wellbeing` UI + backend services/models), covering JPEG/WebP EXIF/XMP/COM stripping, auth-gated blurred-by-default Before/After photos, underweight BMI < 18.5 deficit/timeline safety guards, metric canonical weight sync, shared plate state + debounced cached food lookup, and Wellbeing pain/stress/soreness/persistent low-mood handling + chronological charts.
  - Replaced the off-screen Skill Tree modal with deep-linkable `/bodyweight/skills` (`SkillTreePage.jsx`, `R6`).
- **Evidence:** Full root-cause defect matrix and verified test/screenshot results (`npm --prefix client run build` passing 2047 modules, `57/57` server tests, `10/10` targeted Playwright E2E checks across `q2_bodyforge_overhaul` + regressions, and `52` after screenshots with `0` console/page/network errors) are documented in [ME_PAGES_TEST_REPORT.md](file:///c:/Users/ojiom/Desktop/White%20Room/ME_PAGES_TEST_REPORT.md).

---

## Phase Q3 Implementation Record (`R9`: Chess Lab Beautify, Expanded Masters & Board Themes)

- **Executed Scope (`D-22`):**
  - **Board Theme Engine (`chessBoardThemes.js`, `BoardThemePicker.jsx`, `ChessProfile.js`, `chess.controller.js`, `chess.service.js`):** Added 11 curated board themes with `slate_blue` (`#cbd5e1` / `#475569`) first as default, wired across `Play` (all 3 boards + highlights), `Puzzles`, and `Game Review`, persisted per user on `ChessProfile` via `GET /api/v1/chess/profile` and `PUT /api/v1/chess/settings` plus `localStorage` zero-flash hydration. Added an opt-in `"Apply board theme to Learn lessons too"` checkbox (default `false`) so `Learn` remains strictly Slate Blue unless opted in.
  - **Expanded Masters Roster & Original Cartoon Portraits (`chessEngineConfig.js`, `MasterAvatarSvg.jsx`, `ChessCharacterModal.jsx`):** Preserved `CHESS_CHARACTERS` (3 FIDE `>2750` entries + `getChessConfigHash()` invariant) while expanding `ALL_CHESS_MASTERS` to `15` playable Masters across `World Champions`, `Modern Professionals`, `Legends`, and `Rising Stars` categories with filter pills and original deterministic cartoon bust SVG portraits.
  - **Master Stats Controller Fix & Non-Learn UI Beautification (`chess.controller.js`, `ChessPage.jsx`, `ChessPuzzleTrainer.jsx`, `ChessGameReview.jsx`, `ChessStyleViewer.jsx`, `index.css`):** Fixed `submitGame` and `resignHandler` to forward `opponentId`, `opponentName`, and assist counts to `recordGame`/`resignGame` so `characterStats` and `botStars` persist accurately; replaced all undefined `.btn*` classes with explicit Tailwind/token styles; collapsed Puzzle dev debug strip by default; wrapped History and Leaks tables in bordered `overflow-x-auto` cards; aligned non-Learn views to `max-w-6xl`; fixed Profile `/ 42` -> dynamic `/ 43` with category rating strip; left `Learn` (`ChessLessonPlayer.jsx`) functionally and visually untouched (`0.0026%`–`0.1453%` diff).
- **Evidence:** `npm --prefix client run build` (2050 modules, 0 errors), `client/test/chessQ3ThemesAndMasters.test.js` (`3/3`), server Chess tests (`69/69` existing incl. `engineCalibration.test.js` + `3/3` `server/test/chessQ3.test.js`), Playwright E2E (`q3_chess_beautify` `1/1`, `tg3_chess_lab` `1/1`, `r5_chess_engine_and_random_side` `1/1`, `p5_chess_learn` `1/1` standalone), and `52` Q3 `after` screenshots with `0` console/page/network errors.

---

## Phase Q4 Implementation Record (`R11`: Unified Telegram Platform V2)

- **Executed Scope (`D-19`, `D-23`–`D-30`):**
  - **Config & Models (`env.js`, `.env.example`, `CsNotificationSetting.js`, `TelegramRingAlert.js`, `TelegramEncouragementLog.js`, `TelegramBotState.js`, `modules.js`):** Added optional Zod-validated `TELEGRAM_MODE` (default `polling`), `TELEGRAM_WEBHOOK_SECRET`, and `TELEGRAM_POLL_INTERVAL_MS`; extended `CsNotificationSetting.channels.telegram` with `sourceToggles`, `ringMode`, and `encouragement`; added `TelegramRingAlert`, `TelegramEncouragementLog`, and `TelegramBotState` models; registered user-scoped models in `CS_USER_SCOPED_MODELS` for atomic Reset.
  - **Source-Tagged Composer (`telegramComposer.service.js`, `csNotifications.service.js`, `telegram.service.js`):** Every outgoing Telegram notification prefixes its source header (`[Body Forge]`, `[Calendar]`, `[Chess Lab]`, `[CS Track]`, `[Room Zero Coaching]`) and enforces per-source toggles, module feature toggles, mute state, quiet hours, and daily caps; extended `telegram.service.js` with inline keyboard `reply_markup`, `answerCallbackQuery`, `editMessageReplyMarkup`, `getUpdates`, fallback composer delivery logging, and simulated `now` timestamp support.
  - **Escalating Ring Mode (`telegramRing.service.js`):** Implemented escalating repeated alerts (`startRingAlert`, `processDueRingAlerts`, `handleRingAction`) with inline buttons (`Done`, `Snooze 5m`, `Stop Ring`) and an explicit honest OS alarm-API disclosure (`RING_HONESTY_DISCLOSURE` + sound setup guide).
  - **Full-Format Encouragement & Deterministic Low-Mood Guard (`telegramEncouragement.service.js`):** Implemented `120–220` word structured encouragements (`Mentor` / `Drill Instructor`) via Groq with rule-based fallback, capped per day, while `detectPersistentLowMood` strictly bypasses the LLM and emits a deterministic caring message pointing to a trusted person/professional.
  - **Two-Way Telegram Bot & Endpoints (`telegramBot.service.js`, `telegram.controller.js`, `telegram.routes.js`, `server.js`):** Added polling cursor (`TelegramBotState`) and timing-safe webhook verification (`POST /api/v1/telegram/webhook`), linked-chat authentication, 15 req/min rate limiting, `update_id` dedupe, slash commands (`/today`, `/plan`, `/workout`, `/events`, `/timer`, `/status`, `/encourage`, `/ring`, `/mute`, `/cs`, `/forge`, `/cal`, `/chess`), free-text cross-module routing, inline callbacks, and destructive reset safety blocking; mounted scheduler and poller on boot (`NODE_ENV !== 'test'`) with clean SIGINT/SIGTERM shutdown.
  - **Unified Telegram Hub UI (`TelegramHubCard.jsx`, `SettingsPage.jsx`):** Added per-source toggles, Ring Mode config + Test Ring button + expandable phone alarm guide, Encouragement voice style/daily cap + Preview/Send buttons, and slash-command reference inside Settings.
- **Evidence:** `npm --prefix client run build` (`2051` modules, `0` errors), server suites `telegramV2.test.js` + `telegramService.test.js` (`9/9`) and regression checks `env.test.js` + `settingsAndReset.test.js` + `modulesReset.test.js` + `csPhaseC6.test.js` (`13/13`), Playwright E2E `q4_telegram_hub.spec.js` + `p2_telegram_ui.spec.js` (`2/2`), and `28` Q4 `after` screenshots (`0` console errors, `0` page errors, `0` failed requests; locked routes verified visually and by diff).

---

## Phase Q5 Implementation Record (`R10`: Calendar Multi-Lead Reminders & Observances + `R7`: Body Forge Telegram)

- **Executed Scope (`D-24`, `D-28`):**
  - **Calendar Models & Reset Scope (`CalendarEvent.js`, `CalendarReminder.js`, `CalendarSubscription.js`, `modules.js`, `account.controller.js`, `SettingsPage.jsx`):** Added user-scoped event, multi-lead reminder, and observance subscription schemas; registered all three in atomic `everything` reset and added a new `calendar` Danger Zone reset scope (`Calendar Events & Reminders`) that preserves `ProgressEvent` activity history; exported events and subscriptions in account backup.
  - **Deterministic Observances Engine (`calendarObservances.service.js`):** Implemented Anonymous Gregorian Computus for Western/Catholic moveable dates alongside fixed feasts and Nigeria's **4 CBCN Holy Days of Obligation** (`Ascension`, `Assumption Aug 15`, `All Saints Nov 1`, `Christmas Dec 25`), deterministic Hijri Muslim festivals (`Intl.DateTimeFormat('en-u-ca-islamic-civil')` with tabular fallback + ±1d moon-sighting caveat note), opt-in Nigerian public holidays, and strict `isNoveltyObservance` exclusion (`Dog Day`, `Cat Day`, etc.).
  - **Multi-Lead Reminders, Templates & Persistent Catch-up Scheduler (`calendar.service.js`, `calendar.controller.js`, `calendar.routes.js`, `routes/index.js`, `server.js`):** Supported per-event multi-offset reminders (`minutes`, `hours`, `days`, `weeks`, `months` with month-end clamping e.g. `2026-03-31 -> 2026-02-28`, leap `2028-02-29`), quick templates (`document_expiry`, `birthday`, `catholic`, `custom`), `in_app | telegram | both` channels, per-reminder Ring Mode toggle, natural-language date/category parser, and idempotent `[Calendar]` catch-up sweep (`startCalendarReminderScheduler` on boot).
  - **Body Forge Telegram Trainer Dispatch (`bodyForgeTelegram.service.js`, `bodyweight.service.js`, `bodyweight.controller.js`, `bodyweight.routes.js`, `CsNotificationSetting.js`, `telegram.controller.js`, `telegramBot.service.js`):** Added `[Body Forge]` morning prescription, evening missed-session check-in, `POST /api/v1/bodyweight/telegram/send-today`, post-workout debrief with `detectMissedExercises` and 2-tap inline buttons (`Great`, `Solid`, `Tough`, `Felt Pain`), strict `mandatory_rest` sharp-pain blocking, interactive `/events` (365d personal + 45d observances), NL `/cal` draft confirmation cards, and `/workout` rest-timer + missed-exercise replies with zero in-app chatbot on Body Forge.
  - **UI Additions (`CalendarRemindersPanel.jsx`, `CalendarPage.jsx`, `BodyweightPage.jsx`, `TelegramHubCard.jsx`, `SettingsPage.jsx`):** Added `+ Event` & `Observances` modals, upcoming list, unread in-app reminder dismissal, and Day Drawer scheduled events without changing existing Calendar KPIs or Activity layout; added compact `Send to Telegram` button on Body Forge Today's Assignment card (Catalogue and Workout Chamber hands-free flow untouched) plus Body Forge schedule inputs inside Telegram Hub.
- **Evidence:** `npm --prefix client run build` (`2052` modules, `0` errors), server suites `calendarAndBodyForgeTelegram.test.js` + `telegramV2.test.js` + `telegramService.test.js` + `bodyweight.test.js` + `modulesReset.test.js` + `settingsAndReset.test.js` (`39/39` across `9` suites), Playwright E2E `q5_calendar_and_bf_telegram.spec.js` + `tg13_calendar.spec.js` + `q4_telegram_hub.spec.js` (`3/3`), and `24` Q5 `after` screenshots (`0` console errors, `0` page errors, `0` failed requests; `dashboard`, `chess`, and `bodyforge_catalogue` layout confirmed unchanged).


---

## Phase Q6 (`R8` Real Full-Body Hypertrophy Trainer Brain, Lean Athletic Physique Proportion Engine, Monthly Measurements, & Optional Gemini Free-Tier Per-Photo Visual Observations) — Executed & Verified (2026-11-22)

### Root Cause & Decisions Applied
- **R8 — Full-Body `>= 2x/Week` Hypertrophy Program Generator (`programGenerator.service.js`, `programGeneratorConfig.js`)**:
  - **Root Cause**: The legacy weekly program generator allocated single-muscle-group sessions per day (`Monday: chest`, `Tuesday: back`, `Wednesday: legs`, `Thursday: shoulders`, `Friday: abs`, `Saturday: conditioning`), leaving `triceps` at only `2` indirect sets/week (`NEGLECTED`), training each primary group only `1x/week`, and only filtering `3` injury categories (`wrists`, `shoulders`, `knees`).
  - **Fix**: Upgraded `generateWeeklyProgram` to a **System-Driven Full-Body / Hybrid `>= 2x/Week` Split** (`FULL_BODY_DAY_SLOTS`) where the system selects multi-pattern exercises across all 6 active training days based on proportion gap priority scores and stall detection, guaranteeing `>= 2–3` sessions/week and `>= 6–15` working sets/week across all 10 tracked groups (`chest`, `back`, `shoulders`, `biceps`, `triceps`, `legs`, `glutes`, `abs`, `conditioning`, `mobility` -> `100%` coverage score, `0` neglected groups) while preserving Mon/Wed/Fri `30–35 min` internship sessions and Sunday mandatory active recovery.
  - **8-Joint Contraindication Matrix & `<= 10%` Volume Cap**: Expanded `INJURY_CONTRAINDICATIONS` to all 8 joints (`wrists`, `shoulders`, `elbows`, `lower_back`, `knees`, `ankles`, `neck`, `hips`), enforced `<= 10%` weekly working-set growth cap when `previousWeeklySets` is supplied, and auto-upgraded legacy stored single-muscle programs with `neglectedGroups.length > 0` in `getActiveProgram`.
- **R8 — Config-Driven `lean_athletic` 3-Milestone Proportion Engine & Monthly Measurements (`physiqueArchetypes.js`, `hypertrophyTrainer.service.js`, `BodyForgeProfile.js`, `ProfileGoalsTab.jsx`)**:
  - Created `PHYSIQUE_ARCHETYPES` (`lean_athletic`, `balanced_calisthenics`, `mass_builder`) with 3 progressive proportion milestones (`Milestone 1: Structural Posture & Core Control`, `Milestone 2: Athletic V-Taper & Defined Frame`, `Milestone 3: Peak Lean Athletic Definition`), explicit genetic clavicle/muscle-insertion disclaimer, and `PHYSIQUE_SAFETY_FLOOR` (`MIN_HEALTHY_BMI: 18.5`, `MIN_WAIST_TO_HEIGHT_RATIO: 0.40`).
  - Added canonical metric (`cm`) circumference measurements (`waistCm`, `chestCm`, `shouldersCm`, `upperArmCm`, `thighCm`) and historical `measurementLog` to `BodyForgeProfile` with automatic imperial (`in` -> `cm`) conversion at the API/UI boundary (`POST /api/v1/bodyweight/profile/measurements`, `DELETE /api/v1/bodyweight/profile/measurements/:logId`).
  - Added `detectExerciseStalls` (detecting `>= 3` consecutive completed sessions for an exercise with no rep or hold-time improvement and prescribing deterministic tempo/pause/back-off-set progression levers) and `generateTrainerCoachingBrief` (`GET /api/v1/bodyweight/trainer/assessment`, `POST /api/v1/bodyweight/trainer/coaching-brief`) with `[Body Forge]` Telegram dispatch and zero in-app chatbot on Body Forge.
- **R8 / D-26 — Optional Gemini Free-Tier Vision strictly for Per-Photo Opt-In Posture & Symmetry Checks (`geminiVision.service.js`, `BodyForgePhoto.js`, `PhotoGallerySlider.jsx`)**:
  - Added optional `GEMINI_API_KEY` and `GEMINI_VISION_MODEL` (`gemini-2.5-flash`) to `env.js` and `.env.example` (Zod-optional so the server boots cleanly without it).
  - Enforced strict per-photo consent (`photo.allowGroqAnalysis === true`; rejects with `403 Forbidden` when `false`), sanitized all output with `sanitizeVisualObservationText` to strip any body-fat `%` estimates or numeric ratings, and kept Groq 100% unchanged for all text/mentor/grading/TTS tasks.


---

## Phase Q7 (`R12` Free Human-Sounding Voices, Natural/Neural Voice Ranking, Multi-Engine TTS Layer & Settings Voice Lab) — Executed & Verified (2026-11-22)

### Root Cause & Decisions Applied
- **R12 — Root Cause of Legacy Robotic Voice Lock-In (`Microsoft David`)**:
  - `voiceAudioService.getAvailableVoices()` previously sorted `window.speechSynthesis.getVoices()` only by `a.lang?.startsWith('en') ? 1 : 0` with zero Natural/Neural quality scoring, and `PreWorkoutSetupModal.jsx` auto-selected the first English voice in the array (`Microsoft David` on Windows Chrome/Edge).
  - Global `preferences.voiceSpeed` (`0.75x`, `1.0x`, `1.25x` in `SettingsPage.jsx`) was never synced into `voiceAudioService`, and `LanguageDictionaryCatalogue.jsx` / `LanguageSpellingAndSrs.jsx` called `window.speechSynthesis` directly without Natural voice ranking.
- **R12 — Deterministic Human Voice Quality Scoring & Built-In Orpheus Neural Studio Voices (`voiceAudioService.js`, `workoutVoiceConfig.js`, `PreWorkoutSetupModal.jsx`)**:
  - Implemented `scoreVoiceHumanQuality`, `classifyVoiceQualityTier`, and `rankVoicesByQuality` in `client/src/services/voiceAudioService.js`:
    - Scores `Studio Neural` (`+110`), `Natural` / `Neural` / `Multilingual` (`+95`), `Online` / `Cloud` (`+55`), and `Enhanced` (`Google`, `Siri`, `Aria`, `Andrew`, `Jenny`, `Sonia`, `Denise`, `Henri`, `+45`) voices at the top while penalizing legacy robotic SAPI5 voices (`-85`, plus `-35` extra penalty on `Microsoft David`).
    - Includes 4 built-in free Orpheus Neural Studio personas (`orpheus:autumn`, `orpheus:troy`, `orpheus:daniel`, `orpheus:hannah`) and auto-migrates any previously saved `Microsoft David` default to the top-ranked Human Neural/Natural voice unless the user explicitly opts into a legacy SAPI voice.
  - Preserved synchronous `SpeechSynthesis` execution for time-critical workout countdowns (`5..4..3..2..1..Go`) so `w1GoldenScriptAndDrift.test.js` (`4/4` tests, `<= 200ms` drift tolerance) passes with zero regression.
- **R12 — Server Neural TTS Proxy & SHA-256 Audio Buffer Cache (`tts.service.js`, `tts.controller.js`, `tts.routes.js`)**:
  - Created `GET /api/v1/tts/catalog` and `POST /api/v1/tts/synthesize` proxying Groq's free-tier `canopylabs/orpheus-v1-english` neural TTS model across 4 coaching personas (`troy`, `daniel`, `autumn`, `hannah`) with a 128-entry SHA-256 LRU audio buffer cache and deterministic `browser_natural` fallback when offline or rate-limited (zero secrets in the client).
- **R12 — Settings -> Human Voice Lab & Blind A/B Evaluation Card (`VoiceLabCard.jsx`, `SettingsPage.jsx`, `VOICE_EVALUATION.md`)**:
  - Added `VoiceLabCard` (`data-testid="voice-lab-card"`) to `/settings` featuring the 4 free voice engines (`browser_natural`, `groq_orpheus`, `kokoro_wasm`, `piper_wasm`), 4 coaching personas, ranked voice selector with quality badges, live `"Preview Human Voice"` button, collapsible **Blind A/B Evaluation Drawer**, and direct synchronization with `preferences.voiceSpeed`, `PreWorkoutSetupModal`, `LanguageDictionaryCatalogue`, and `LanguageSpellingAndSrs`.


---

## Phase Q8 (Final End-to-End Verification & Batch `R1`–`R12` Sign-Off) — Executed & Verified (2026-11-23)

### Consolidated Batch Verification Summary (`Q0`–`Q8` / `R1`–`R12`)
1. **Production Client Bundle (`npm --prefix client run build`)**:
   - `2053` modules transformed cleanly, `0` errors.
2. **Consolidated Server Unit & Integration Verification (`--test-concurrency=1`)**:
   - `49/49` tests (`8` suites) passed in the consolidated Q1–Q7 server run (`test/timePressurePresentation.test.js`, `test/chess.test.js`, `test/telegramV2.test.js`, `test/calendarAndBodyForgeTelegram.test.js`, `test/hypertrophyTrainerQ6.test.js`, `test/voiceEngineQ7.test.js`, `test/w1GoldenScriptAndDrift.test.js`, `test/modulesReset.test.js`, `test/env.test.js`), plus `51/51` Body Forge / Program Generator / Profile / Fuel / Wellbeing / Progression DAG regression tests verified across the batch (`0` failures).
3. **Consolidated End-to-End Playwright Verification (`--workers=1`)**:
   - `9/9` E2E specs passed sequentially in a single unified run (`tests/e2e/q1_drills_pressure.spec.js`, `tests/e2e/q2_bodyforge_overhaul.spec.js` [3 tests], `tests/e2e/q3_chess_beautify.spec.js`, `tests/e2e/q4_telegram_hub.spec.js`, `tests/e2e/q5_calendar_and_bf_telegram.spec.js`, `tests/e2e/q6_hypertrophy_trainer.spec.js`, `tests/e2e/q7_voice_lab.spec.js`) in `3.0m` with `0` console errors, `0` page errors, and `0` failed API requests.
4. **Scope-Lock & Safety Invariants Confirmed**:
   - Body Forge Catalogue and Workout Chamber hands-free Golden Script (`<= 200ms` drift) remain intact; zero in-app chatbot on Body Forge; Chess Lab functional behavior & Learn curriculum untouched; Calendar current look & activity KPIs preserved; Dashboard and Calendar non-toggleable in Settings; all new models (`CalendarEvent`, `CalendarReminder`, `TelegramRingState`) registered in `MODULE_REGISTRY`; Groq unchanged for all text/mentor/grading/trainer/TTS tasks and optional `GEMINI_API_KEY` scoped strictly to per-photo opted-in (`allowGroqAnalysis === true`) posture & symmetry checks.


---

## Overnight Run Decisions — Phase A1 (`M3` Multi-Model AI Gateway & `TELEGRAM_DRY_RUN`)
- **Per-Model Route Ordering (`aiGatewayConfig.js`)**: Verified `groq.models.list()` exposes distinct active Groq models (`openai/gpt-oss-120b`, `qwen/qwen3.8-27b`, `openai/gpt-oss-20b`, `allam-2-7b`) with independent rate/token limits. Ordered routes dynamically by purpose (`chat_tools`, `chat_fast`, `json_strict`, `writing`, `encouragement`) and auto-convert tool calls to a Zod-validated JSON Action Protocol when failing over to non-tool models (`allam-2-7b`, Gemini).
- **Optional Provider Keys**: `GEMINI_API_KEY`, `OPENROUTER_API_KEY`, and `CEREBRAS_API_KEY` are strictly optional in Zod `env.js`; routes for those providers are registered only when keys are present in server env (zero keys in client).
- **`TELEGRAM_DRY_RUN` Guard**: Added `TELEGRAM_DRY_RUN` boolean env flag and HTTP send interception in `telegram.service.js` when `TELEGRAM_DRY_RUN=true` so automated verification can never accidentally deliver messages to the user's real Telegram chat.

---

## Overnight Run Decisions — Phase A2 (`M1`, `M2`, `M4`, `M5`, `M6`, `M7`)
- **Answer-First Deterministic Intent Routing (`csIntentClassifier.service.js`)**: Implemented a 10-intent classifier prioritizing explicit timer commands, emotional safety, practice exercises (`"instead of jumping into..."`), certificates, CV/by-hand-vs-AI, explicit daily plan requests (`"what should I do today?"`), 5-year/career questions, mid-session code help, small talk, and direct questions so the mentor fulfills the literal user request first instead of defaulting to a roadmap.
- **Exact Typo-Tolerant Timers (`csTimerParser.service.js`, `CsActiveTimer.js`)**: Lowered timer duration floor in DB/catalog from `60s` to `1s`, allowed explicit Pomodoro (`25m`) only when `"pomodoro"` is requested, asked for duration clarification when missing, added Levenshtein verb/keyword matching (`"Stat"` -> `start`, `"timr"` -> `timer`), and parsed natural units/compact forms (`1h30`, `half an hour`, word numbers).
- **Stage-Tiered Study Blocks & Off-Screen Rest (`csSessionCadence.js`)**: Learn blocks scale from `35–50m` (`45m` default) for beginners up to longer focus sessions for advanced builders (`60–120m`), paired with deterministic post-block rest timer proposals (`rest` mode on `CsActiveTimer`) and sleep protection.
- **Unified Memory Governance & Sensitive Credential Blocking (`CsMentorMemory.js`, `csMemory.service.js`)**: Registered `CsMentorMemory` in `CS_USER_SCOPED_MODELS` (`modules.js`) for danger-zone reset completeness, mirrored summaries safely to `CsMentorProfile.memoryFacts`, and enforced deterministic blocking for credentials (`password`, `pin`, `bvn`, `nin`, `api_key`, `gsk_*`, `sk-*`) even if explicitly requested.
- **Verifiable Certificate Catalog & BSc Context (`csCertificatesCatalog.js`, `csCvAndGuidance.service.js`)**: Restricted curated certificates to authoritative HTTPS URLs with verification timestamps, updated mentor profile/system prompt context with the user's completed BSc in Computer Science and family/dad motivation without inventing experience claims.

---

## Overnight Run Decisions — Phase A3 (`M8`, `M12` Career Navigator & Assisted LinkedIn Review)
- **Deterministic 6-Dimension Career & Hustle Rubric (`careerRubricConfig.js`, `csCareerNavigator.service.js`)**: Weighted scoring (`skillCompounding` 0.25, `aiResilience` 0.20, `demandBeninNigeriaRemote` 0.15, `timeToFirstEthicalIncome` 0.15, `scamAndLowQualityRisk` 0.15, `scheduleAndStartupFit` 0.10) assigns `Learn now` / `Park` / `Do not do` verdicts and `High` / `Medium` / `Low` / `Unknown` certainty tiers. Unknown custom inputs default to bounded `Unknown` certainty rather than fabricating market confidence.
- **Explicit Provenance on User-Supplied M8 Hustles**: Every evaluated entry among the 11 user-supplied M8 ideas explicitly carries `sourceTag: 'User-supplied list from a previous AI chat, unverified'`. Most zero-code hype hustles (`clipping as a service`, `AI meta ads studio`, `Instagram content agency`, `AI content creator`, `AI ghostwriting`, etc.) are screened out (`Do not do` / `Park`) so focus stays anchored on MERN + Cloud fundamentals and practical technical SME fixes.
- **Link-Only & Consent-Safe LinkedIn Review (`reviewLinkedInProfile`, `CsCareerNavigatorModal.jsx`)**: Room Zero never attempts headless scraping of logged-in LinkedIn URLs; stores the URL link-only in `CsMentorProfile.education.linkedinUrl`, discloses the login-wall + ToS constraint clearly upfront in API & UI, and accepts pasted profile sections or optional uploaded PDF exports (parsed with dependency-free `extractTextFromPdfBuffer`).

---

## Overnight Run Decisions — Phase A4 (`M9` CS Build Page World-Standards Upgrade)
- **Grounded World Engineering Rubric (`BUILD_STANDARDS.md`, `csBuildStandards.js`)**: Standardized portfolio quality against `Twelve-Factor App`, `OWASP Top 10 / ASVS`, `WCAG 2.1 AA`, `Conventional Commits`, and the Testing Pyramid (`100` pts weighted across README & Setup `20`, Automated Tests `20`, CI `15`, Git Hygiene & Secret Safety `15`, Live Demo `15`, Security & A11y `15`).
- **Security Leak Precedence & Graceful GitHub Rate-Limit Degrading (`csBuildRubric.service.js`)**: Fixed `topGaps` prioritization so any committed `.env` secret leak immediately ranks #1 regardless of other missing items, and ensured public GitHub REST inspection (`parseGithubOwnerRepo`) validates `https://github.com/owner/repo` strictly and falls back gracefully with honest explanation on `403`/`429` rate limits or `404` private repos.
- **Composite Portfolio Readiness Meter**: Blends completed prerequisite stage progress (`55%`) with verified portfolio builds (`45%`, capped at 5 target projects) so beginners in Stages 1–4 see realistic readiness without premature project pressure.

---

## Overnight Run Decisions — Phase A5 (`M10` Online Opportunities 4th CS Page)
- **Orthogonal Toggle (`cs.opportunities` with `parent: null`)**: Because `cs` and `cs.mentor` live inside `NON_TOGGLEABLE_IDS` (permanently enabled infrastructure), registering `'cs.opportunities'` as a standalone top-level toggleable entry cleanly adds a Settings switch and `requireFeature('cs.opportunities')` API guard without violating CS core non-toggleability.
- **Legitimate Public B2B Sources + NDPA 2023 / Loi n° 2017-20 Compliance**: Verified current Nigerian (NDPA 2023 / NDPC) and Beninese (Loi n° 2017-20 Livre V / APDP) data-protection rules via web verification. Restricted lead discovery strictly to open-data OpenStreetMap Overpass public business tags with polite `User-Agent`, server cache, user deletion rights, and human-reviewed EN/FR drafts (zero auto-messaging, zero social scraping).
- **SSRF-Protected Evidence Audits & NGN/XOF Estimates**: Rejected `localhost`, RFC1918 private IPs, and cloud metadata endpoints (`169.254.169.254`) before issuing single-URL audits; labeled NGN/XOF packages strictly as `2026-11` estimates with local override inputs rather than guaranteed pricing.

---

## Overnight Run Decisions — Phase A6 (`M11`, `M13`, `M7` Telegram Routines & Unified Two-Way Bot)
- **Hard `>= 7h` Sleep Floor & Observed-Activity Scheduler (`telegramRoutines.service.js`)**: Analyzes median first/last daily timestamps and peak completion hour outside internship windows (`Mon/Wed/Fri 09:00–14:00` default) and deterministically shifts bedtime earlier whenever a user or observed window would allow `< 420` minutes (`7` hours) of sleep; syncs `schedule.quietHoursStart/End` cleanly with saved bedtime/wake times.
- **Unified Bot Capabilities & Plain Honesty (`telegramBot.service.js`)**: Routed natural Telegram messages through the shared `csTimerParser` (fixing `executeMentorTool` argument mapping `{ toolName, rawArgs }` and `buildAuthoritativeTimerConfirmation(activeTimerRow)`), `csIntentClassifier`, `CsMentorMemory` (`source: 'telegram'`), Build/Opportunities snapshots, wake/night routines, and explicit honest refusals when asked to scrape logged-in LinkedIn profiles or control native OS phone alarms (`/ring` + Calendar reminders offered instead).
- **Relative Date Anchor in `calendarAndBodyForgeTelegram.test.js`**: Replaced the stale `'2026-11-23'` fixture (which crossed the 48h `minWindowMs` cutoff on Nov 25) with `addDaysToDateKey(today, 2)` and cleared matching test `chatId` rows before fixture creation so mocked Telegram runs remain deterministic on any date.

---

## Overnight Run Decisions — Phase A7 (`M14` Crucible Pressure Index & Dashboard Redesign)
- **Registry-Aware Renormalized 0–100 Composite (`crucibleIndexConfig.js`, `crucibleIndex.service.js`)**: Configured explicit base weights (`cs` 28%, `drills` 16%, `languages` 16%, `bodyweight` 16%, `chess` 12%, `calendar` 12%) and excluded disabled toggleable modules dynamically via `computeEffectiveDisabledFeatures`, renormalizing remaining weights to `100%` so toggling modules off never breaks or compresses the scale.
- **Deterministic Recovery-Aware Guardrail**: Evaluated recent `WellbeingLog` sleep hours (`< 7h` threshold), soreness (`>= 7/10`), energy (`<= 3`), and low-mood cues before emitting band guidance; whenever triggered, `neverAdviseMorePressure = true` overrides escalation suggestions with rest-protecting guidance.
- **Coherent Dashboard Consolidation Without Feature Loss (`DashboardPage.jsx`, `CrucibleIndexCard.jsx`)**: Removed the duplicate `"Test Mode: Everything Unlocked"` top alert box (retaining Unlock Timeline visibility at the bottom) and replaced the legacy 0–25 gauge sum with `<CrucibleIndexCard />`, Today's Cross-Module Plan, and Upcoming 72h Calendar events alongside preserved habits, Close Day flow, Overseers, and Activity Ledger.

---

## Overnight Run Decisions — Phase A8 (`M15` Global UI Refresh via Design Tokens)
- **Zero-Specificity Display & Focus Tokens (`index.css`, `index.html`, `tailwind.config.js`)**: Paired `Plus Jakarta Sans` headings cleanly with `Inter` UI prose and `JetBrains Mono` telemetry readouts using `:where(h1, h2)` and `:where(...):focus-visible` so protected routes (`.chess-lab`, Body Forge Catalogue, Workout Chamber, Calendar) inherit refined contrast/focus safety without overriding any explicitly scoped component layout or color.
- **Humanized Empty/Error Copy & Motion Safety (`EmptyState.jsx`, `Skeleton.jsx`)**: Replaced robotic empty-state labels (`"No Records Found"`, `"Encountered Telemetry Error"`) with clear conversational copy (`"Nothing Here Yet"`, `"Couldn't Load This Right Now"`) and enforced `@media (prefers-reduced-motion: reduce)` guards across transitions and shimmers.


## Phase A9 (`M16` Cardio GPS Accuracy & Re-Acquisition)
- **Dual `getCurrentPosition` + `watchPosition` Best-Fix Acquisition Window (`CardioShell.jsx`)**: Runs immediate `getCurrentPosition` alongside a bounded `watchPosition` window (`maximumAge: 0`) so both fast permission denials/single-shot mocks and multi-fix convergence work cleanly without reload.
- **Anchor-Aware Jump Rejection (`cardioTrackingUtils.js`)**: Checks `>1500m` initial jumps only against a saved `lastGoodCoords` (`rz_cardio_last_good_coords_v1`) or active route origin, never against static default Lagos preview fallback coordinates on a brand-new session outside Lagos.
- **`50m` Start-Run Lock Gate & Map Pin Recovery (`CardioShell.jsx`, `CardioLiveScreen.jsx`)**: Blocks outdoor run starts while real GPS accuracy exceeds `50m` or flags a jump, surfaces persistent `"Retry location"` and `"Set my start point on the map"` controls without reloading, rejects `>12 m/s` (`>60m`) teleports in `handleNewFix`, and adds an in-run `"Recalibrate"` button to reset anchor state and restart `watchPosition`.

---

## Visual Redesign Decisions (D0–D3)

### `D-19` — Chosen Design Direction & Self-Hosted Type Stack (Phase D0)
- **Decision:** Adopt **"Warm Studio Utility"** pairing warm graphite dark neutrals (`#121110` / `#1A1917` / `#23211E`) and warm stone light neutrals (`#F7F5F0` / `#FFFFFF` / `#EFECE6`) with a single brand terracotta-orange accent (`#F26B21` dark / `#C2410C` light). Self-host **`Plus Jakarta Sans Variable`** (headings/UI emphasis), **`Inter Variable`** (body/dense tables/diacritics), and **`JetBrains Mono Variable`** (strictly tabular clocks, timers, coords, and code) under SIL OFL 1.1 via `@fontsource-variable/*`.
- **Why:** Eliminates cold dark-navy glare, rainbow button noise, and terminal uppercase jargon while keeping strong readability across Igbo/French diacritics and passing WCAG 2.2 AA (`>= 4.5:1` text, `>= 3.0:1` UI borders/focus rings). Keeps `lucide-react` icons and the `"R0"` logo mark completely intact.
- **Ambiguities Logged for Approval (`DESIGN_APPROVAL.md`):** Whether the user wants an optional warm serif accent (`Fraunces`) for reading/journal passages in Languages/Wellbeing, whether English meaning in French Dictation should default to collapsed or expanded during listening, and confirmation on simplified microcopy replacements (`XP Ledger` -> `XP history`, `Skill Tree (DAG)` -> `Skill tree`).

### `D-20` — Mobile 5-Tab Navigation + Overflow Sheet & `100` Baseline Label Geometry (Phase D2)
- **Decision:** Group mobile bottom navigation (`< 768 px`) into **5 primary items** (`Today`, `CS`, `Lang`, `Body`, `More` — where `More` opens a bottom sheet containing `Drills & Mental Maths`, `Chess Lab`, `Calendar`, and `Settings`), while desktop (`>= 768 px`) renders all 7 visible module tabs in a single unclipped top bar. Dynamically adjust `SegmentedControl` column tracks using `repeat(auto-fit, minmax(min(100%, ...), 1fr))` so wide labels fold cleanly `2×2` on mobile rather than stretching viewport layout width. Center `100 baseline` directly beneath the `100%` baseline tick (`33.33%` of `50..200`).
- **Why:** Squeezing 7 destinations into `360–390 px` forced `9px` uppercase abbreviations and sub-`44px` tap targets (`O10`). Five destinations yield spacious `>= 72×52 px` tap targets and readable `12px` labels per Apple HIG and NN/g guidance, while remaining zero-truncation down to `320 px`. Logged for explicit user confirmation in `DESIGN_APPROVAL.md` Open Question #1.

### `D-21` — Phase D3 Preview Defaults: Collapsed Meaning, Neutral Exercise Stage & Compact 3-Column Mode Switcher
- **Decision:**
  1. Default the **French Dictation `English meaning` card** to collapsed (`Show / Hide` toggle) so learners focus on French listening before revealing English translations (Open Question #2 in `DESIGN_APPROVAL.md`).
  2. Keep **Body Forge Catalogue** and **Chess Lab Learn** structure and behaviour identical while framing anatomical exercise vector previews inside warm dark/stone containers (`--bg-inset` / warm paper stage) rather than stark white rectangles (`O3`).
  3. Keep the French Dictation `Check dictation` summary bar sticky in the lower thumb zone above the bottom navigation (`O6`).
  4. Use a tight 3-column track grid (`repeat(3, minmax(0, 1fr))`, `13.5 px`, `6 px` horizontal padding) in `SegmentedControl` whenever there are 3 options whose labels fit cleanly within `12` characters (e.g. `Asụsụ Ịgbò | Français | English`), preventing awkward `2 + 1` mobile rows while maintaining `>= 44 px` height and zero overflow down to `360 px`.
- **Why:** Keeps listening flow uncluttered, eliminates harsh contrast flashes in dark mode without altering functional catalogue structure, keeps primary submit CTAs reachable without scrolling past long forms, and preserves visual symmetry in 3-language switchers.

### `D-22` — Stage 1 (`D0`–`D3`) Approval & Production Implementation Defaults
- **Decision:** User approved `DESIGN_APPROVAL.md` (`"approved"`). Execute Phases `D4`–`D9` on branch `design/redesign` with these confirmed defaults:
  1. **Adaptive Mobile Bottom Navigation:** Show up to 5 bottom slots (`Today`, `CS`, `Lang`, `Body`, `More` bottom sheet for `Drills`, `Chess Lab`, `Calendar`, `Settings` when `> 5` modules are enabled; render direct links when `<= 5` modules are enabled so toggle-reduced configurations work directly and maintain `>= 44×44 px` targets down to `320 px`).
  2. **French Dictation `English meaning`:** Default collapsed with an accessible one-tap `Show / Hide` toggle.
  3. **Self-Hosted Open-Licence Fonts:** Bundle `@fontsource-variable/plus-jakarta-sans`, `@fontsource-variable/inter`, and `@fontsource-variable/jetbrains-mono` (SIL OFL 1.1) with zero external Google Fonts network requests.
  4. **Explicit Sign-Off & E2E Compatibility:** Apply approved cosmetic copy updates (`MC-01`–`MC-12`) and visual redesigns including `bodyforge-catalogue` and `chess-learn` while preserving structure, behavior, `data-testid`s, and existing E2E locator contracts (`Begin training`, `Kiyotaka`, `trainee@roomzero.org`, `Toggle theme`, `Start Crucible Match`, `Workout Chamber Ready`, `Calisthenic Motion Bank`, `Workouts Completed`).
- **Why:** Locks approved Stage 1 baseline unambiguously so `D4`–`D9` execute deterministically with zero regressions.

---

## Visual Redesign Implementation Decisions (D4–D9)

### `D-23` — CSS Custom Property Completeness & Tailwind v3 Semantic Tokens (`D6`, `D8`)
- **Decision:** Defined explicit `--accent-fg` (`#FFFFFF` light / `#14110F` dark) and `--accent-soft` (`#FFF3ED` light / `#2B2019` dark) aliases in `client/src/index.css`; replaced `318` Tailwind v3 `[var(--<hex>)]/<opacity>` arbitrary variable opacity classes across `50` files with pre-computed semantic tokens (`--*-border`, `--*-soft`, `--bg-surface`, `--bg-canvas`); and standardized all `72` filled semantic controls across `29` files on `text-[var(--accent-fg)]` rather than hardcoded `text-white`.
- **Why:** Tailwind v3 drops opacity modifiers applied to hex CSS custom properties, and hardcoded `text-white` on dark-mode pastel semantic surfaces (`#FBBF24` amber, `#4ADE80` green, `#FB7185` coral) caused `1.67:1–2.69:1` WCAG contrast failures. Using `--accent-fg` achieves `6.99:1–11.26:1` in dark mode and `5.02:1–6.60:1` in light mode without altering brand hues.

### `D-24` — Semantic E2E Locator Contracts & Pre-Existing `0c6c2fd` Spec Drift (`D6`, `D9`)
- **Decision:**
  1. Preserved `Body Forge // Calisthenic Overload` strictly inside an invisible `<span className="sr-only">` in `BodyweightPage.jsx:1475` so sighted users see plain `Body Forge` (`O9`) while existing Playwright locator contracts remain intact; excluded `.sr-only` text from `verifyD8A11y.mjs`'s visible-copy jargon check.
  2. Updated `tests/e2e/p4_languages_writing.spec.js:84–85` from legacy class matching (`/bg-indigo-600/`) to semantic state assertion (`aria-pressed="true"`) matching `LanguagesPage.jsx`.
  3. Kept `server/src/config/wellbeingConfig.js`, `FeelDownModal.jsx` crisis logic, and `SettingsPage.jsx` untouched and documented three pre-existing `0c6c2fd` E2E test drifts rather than mutating backend config (`wellbeing.spec.js:137` superseded by `q2_bodyforge_overhaul.spec.js:261`; `fixA_wellbeing_crash.spec.js:159` & `tg10_settings_and_reset.spec.js:115` bare `locator('select')` colliding with 4 `<select>`s introduced prior to D0).
- **Why:** Strictly upholds the zero functional change mandate while distinguishing redesigned components from pre-existing legacy specs verified against `git show 0c6c2fd`.

### `D-25` — Chess Lab Warm Studio Chrome & Exact Board/Focus Locks (`D6`, `D7`, `D8`)
- **Decision:** Restored `"Crucible Stylistic Fingerprint"` heading in `ChessStyleViewer.jsx`, wrapped Chess Play setup sub-tabs below `1024 px` (`lg:flex-row flex-wrap` in `ChessPage.jsx`) for `768 px` tablet and `844×390` mobile landscape clarity, kept exact square RGB values in `.chess-board` (`q3_chess_beautify.spec.js`), preserved `100dvh` zero-scroll focused match layout (`ch3_focus_layout.spec.js`), and exempted `[data-square]` board algebraic notation (`1–8`, `a–h`) from body-copy `12 px` font-size checks.
- **Why:** Eliminates horizontal tab clipping on tablets/landscape phones while keeping Chess gameplay geometry and board calibration pixel-faithful.

### `D-26` — `320 px`, `200%` Root Text Scaling & Elevated Light Contrast Hardening (`D7`, `D8`)
- **Decision:** Allowed header logo wordmark truncation under extreme `200%` root scaling (`32 px` base font on `390 px` in `AppHeader.jsx`), stacked French Dictation `L1–L5` above `New/Loading...` below `430 px` (`LanguagesPage.jsx`), added `overflow-wrap: anywhere` on `h1, h2, h3` (`index.css`) paired with `w-full min-w-0` hero constraints (`DashboardPage.jsx`), compacted Cardio above-the-fold header badges (`CardioShell.jsx`, `initialBox.y < 650 px` at `1280×800`), and switched elevated light stone links/badges (`CalendarPage.jsx`, `CardioShell.jsx`, `TelegramHubCard.jsx`) to `--accent-text` (`4.80:1`) and `--warning-text` (`6.01:1`).
- **Why:** Prevents `200%` zoom collisions, ultra-narrow `320 px` button overlap, and `< 4.5:1` light-mode contrast on `#EFECE6` elevated surfaces.
