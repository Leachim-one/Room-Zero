# Room Zero — Phase Q0 Audit & Implementation Plan (`R1`–`R12`)

**Status:** Phase Q0 Complete — **STOPPED awaiting user review, answers to the 5 open questions (Section 4), and approval to start Phase Q1.**  
**Code Changes Made in Q0:** None (read-only codebase inspection, live Groq model capability check, Body Forge Q0 screenshot baseline captures, `NOTES_AUDIT_R.md`, and `DECISIONS.md` `D-19`–`D-25`).  
**Baseline Runtime Verified:** Server `http://localhost:5000/api/v1/time` (`200 OK`), Client `http://localhost:5174` (`200 OK`), Q0 capture across 8 Body Forge tabs (`0` console errors, `0` page errors, `0` failed requests).

---

## 1. Executive Matrix & Item-by-Item Audit (`R1`–`R12`)

### R1 — Drills Notice Removal (`Phase Q1`)
- **Where it lives:** `client/src/pages/DrillPage.jsx` (`L2`, `L19`, `L205-216`, `L333-345`).
- **Current behaviour:** Always renders an inline banner below the track selector (`L333-345`): `"Drills is dedicated to non-language mental training. Looking for French or English spelling?"` with `<Link to="/languages">Go to Languages →</Link>`. Additionally, `L205-216` contains a dead legacy `Ctrl+Space` handler referencing undefined `speakFrenchWord` / `speakEnglishWord` for `french_spelling` / `english_spelling` tracks (no longer selectable in `DrillPage`).
- **Verified root cause:** Legacy post-language-migration signpost still hardcoded in JSX; uses `space-y-8` (`L258`) with only the header divider `pb-5` (`L260`), so removing `L333-345` must preserve balanced vertical spacing between the header row and the briefing card.
- **Planned change (`Q1`):** Remove the notice block (`L333-345`), remove unused `Link` and `Languages` imports (plus clean up or guard the dead `Ctrl+Space` branch), and verify responsive vertical gap on 1920px and 390px viewports.
- **Risks:** Low; ensure no E2E test relies on the removed banner text (check and update/retire any assertion specifically testing the notice if found in scope).
- **Tests:** Client/E2E assertion confirming notice is absent and top controls maintain clean alignment across dark/light `1920px` and `390px`.

---

### R2 — Unified Time Pressure Chip (`Phase Q1`)
- **Where it lives:**
  - Adaptation math & cap: `server/src/services/adaptiveEngine.js` (`L67-74`, `calculateTimePressure(timeScale) = Number((100 / timeScale).toFixed(1))`) and `server/src/config/engine.config.js` (`L8-11`, `MIN_TIME_SCALE: 0.5` → max `200%`, `MAX_TIME_SCALE: 1.2` → min `83.3%`, `INITIAL_TIME_SCALE: 1.0` → baseline `100%`).
  - Client display sites:
    - `client/src/pages/DrillPage.jsx:325-328` (`Pressure: {session.timePressurePct}%`)
    - `client/src/components/FrenchWritingStudio.jsx:443-452` (`Pressure: {promptData?.timePressurePct || 100}%`)
    - `client/src/components/LanguageSpellingAndSrs.jsx:292` (`{session.timePressurePct}% pressure`)
    - `client/src/pages/StatsPage.jsx:286-291` (`Pressure: <CountUp to={pressurePct} decimals={1} suffix="%" />`)
  - *(Note: `client/src/components/PressureGauge.jsx` displays aggregate `Pressure Index = Σ(Track Levels) + CS Quota` on `DashboardPage.jsx:233` & `StatsPage.jsx:165` — a separate concept from per-track clock tightness `timePressurePct`, though labeling must avoid confusion.)*
- **Current behaviour:** Shows bare percentage numbers (`100%`, `112%`, `200%`, `83.3%`) with no baseline anchor, no plain-language explanation, no tooltip, and no shared cap UI.
- **Verified root cause:** Missing shared UI component and plain-language formatter translating `timePressurePct` against the `100%` baseline and `200%` (`100 / MIN_TIME_SCALE`) cap.
- **Planned change (`Q1`):** Create shared `client/src/components/TimePressureChip.jsx` + `client/src/utils/timePressure.js` (also exporting config cap `200` synced with `ENGINE_CONFIG.ADAPTATION`):
  - Shows a `100%` baseline marker bar/tick alongside current percentage and configured max (`200%` cap).
  - Plain-language subtitle (`"Clock matches your baseline"`, `"Clock is 12% tighter than your baseline"`, `"Clock is 16.7% looser than your baseline"`).
  - Accessible hover/click/focus tooltip explaining the mechanic (`100% = baseline; >100% tightens the clock when accurate & fast; <100% eases the clock after struggles; capped at 200%`).
  - Roll out identically across `DrillPage`, `FrenchWritingStudio`, `LanguageSpellingAndSrs`, and `StatsPage` (`Track Adaptation Matrix`).
- **Risks:** Compact layout fit on narrow mobile headers (`LanguageSpellingAndSrs` and `StatsPage` cards); mitigate with `compact` variant for dense card rows + full inline pill/subtext where space allows.
- **Tests:** Unit tests covering below-baseline (`<100%`, looser), at-baseline (`100%`), above-baseline (`>100%`, tighter), and clamping/labeling at `200%` max cap, plus Playwright checks on Drills, Languages Writing/Spelling, and Stats.

---

### R3 — Body Forge Declutter & Modernization (`Phase Q2`; Catalogue Excluded)
- **Where it lives:** `client/src/pages/BodyweightPage.jsx` (`3,653` lines; `L124-187` `TAB_SECTIONS`, `L1434-1960` header, level bar, tab nav, banners, Weekly Split), `client/src/components/BodyForgeLevelBar.jsx`, `client/src/components/program/WeeklyProgramPlanner.jsx`, `client/src/components/wellbeing/WellbeingHistoryCard.jsx`, `client/src/components/cardio/CardioShell.jsx`.
- **Current behaviour:** Every Body Forge tab permanently renders: (1) top page header + `Daily Check-In` / `I Feel Down` buttons, (2) full 7-card `BodyForgeLevelBar`, and (3) amber `"Safety & Biomechanical Guardrail"` box. Weekly Split adds a `Trajectory` strip (whose `"Inspect PRs & Volume →"` button at `L1753` calls nonexistent `handleTabSwitch('stats')`!), `Today's Assignment`, `WeeklyProgramPlanner` (header + `10` muscle coverage tiles + `7`-day schedule grid with repeated `"Cardio: Aerobic Flush"` footers + `Weekly Crucible Review` mentor/drill quotes), a **duplicate** `"Internship Schedule Matrix (Lagos Protocol)"` (`L1862-1919`), and a 9-tile `"Select Muscle-Group Focus Program"` (`L1921-1957`). On Cardio (`bf_cardio_dark_1920.png`), stacked headers/banners push the map below the fold at `1920×1080`. On Progress (`bf_progress_dark_1920.png`), `analytics?.personalRecords?.length === 0` leaves the PRs card empty when `personalRecords` is undefined.
- **Verified root cause:** Sequential additive feature growth across prior milestones (`BF`, `R4`, `TG7`–`TG9`, `W1`) appended banners, cards, and headers without consolidating IA, removing duplicated widgets, or scoping shared headers by tab.
- **Planned change (`Q2`):**
  - Consolidate into cleaner IA (`Today`, `Workout Chamber`, `Catalogue` [untouched], `Cardio`, `Progress & Skills` [PRs + link to `/bodyweight/skills`], `Body & Me` [Profile & Goals, Fuel & Macros, Wellbeing] — or crisp grouped rail with compact summary strip instead of repeating the 7-card `BodyForgeLevelBar` on every tab).
  - Compact single safety pill/popover replacing the repeated full-width amber banner; move duplicate `Daily Check-In` / `I Feel Down` out of persistent global header onto `Today` / `Wellbeing`; fix `handleTabSwitch` → `changeViewMode('stats')`; fix `!analytics?.personalRecords?.length` in Progress.
  - Ensure top header nav fits cleanly at `1280px`, `1366px`, and `1536px` with all feature toggles ON and zero horizontal overflow, while respecting feature toggles cleanly.
- **Risks:** Existing E2E specs may reference specific `data-testid` attributes (`daily-checkin-btn`, `regenerate-program-btn`, `weekly-split-tab-btn`, etc.) — preserve stable `data-testid`s on relocated controls or keep test compatibility aliases where appropriate; NEVER alter Catalogue (`L3077-3520`) or Workout Chamber hands-free flow (`AutomaticWorkoutPlayer`).
- **Tests:** Overflow checks across `1280/1366/1536/1920/390px`, feature-toggle checks (`cardio`, `fuel`, `wellbeing`), catalogue & hands-free flow regression assertions.

---

### R4 — Body Forge Cardio Map Full-Screen Mode (`Phase Q2`)
- **Where it lives:** `client/src/components/cardio/CardioVectorMap.jsx` (`L307`, `L1335-1341`, `L1797-2145`), `client/src/components/cardio/CardioShell.jsx` (`L231-256`, `L1444-1565`), `client/src/components/cardio/CardioLiveScreen.jsx` (`L228-251`, `L969-1020`).
- **Current behaviour & verified defects:**
  1. **Broken CSS pseudo-fullscreen (`CardioVectorMap.jsx:1806-1810`):** Toggling `isFullscreen` appends `fixed inset-4 ... h-[calc(100vh-2rem)]` on top of existing `relative w-full`, causing `2rem` horizontal overflow, `100vh` mobile browser chrome clipping, no React portal out of sticky parent stacking contexts, no Fullscreen API integration, no `Escape` key or browser back (`popstate`) exit, and no safe-area insets.
  2. **Button collision in Live Screen (`CardioLiveScreen.jsx:987-1001` vs `CardioVectorMap.jsx:2011-2022`):** Both render an `absolute top-4 right-4 z-20` button, colliding visually over `cardio-recenter-btn`.
  3. **Scrub bar active during live tracking (`CardioVectorMap.jsx:2090-2120`):** `cardio-route-scrub-bar` renders during `CardioLiveScreen` runs over the bottom telemetry area.
  4. **Split Wake Lock ownership (`CardioShell.jsx:231-256` vs `CardioLiveScreen.jsx:228-251` vs `voiceAudioService.js:400-452`):** Competing wake-lock handlers without single-owner lifecycle across fullscreen/orientation changes.
- **Planned change (`Q2`):**
  - Implement immersive Fullscreen controller using Fullscreen API (`requestFullscreen` / `exitFullscreen` / `fullscreenchange`) where supported + seamless CSS `fixed inset-0 w-screen h-[100dvh]` safe-area-padded portal/overlay fallback when Fullscreen API is unavailable or inside sub-viewports.
  - Handle `Escape` key, browser Back (`history.pushState` / `popstate`), orientation change (`orientationchange` + `ResizeObserver`), and synchronous `map.resize()` + dynamic km pointer recalculation across enter/exit without interrupting GPS tracking, route geometry, or voice audio.
  - Render compact live overlay HUD in full-screen (covered/total km, pace, elapsed time, next km countdown) and unified controls (recentre, follow toggle, pause/resume, finish, prominent Exit Fullscreen button), removing button collision and hiding scrub bar during live runs.
- **Risks:** MapLibre WebGL context preservation when reparenting (NEVER unmount `CardioVectorMap` or move its DOM node via portal! Keep the SAME DOM subtree in place via CSS `fixed inset-0 z-[100]` overlay or requestFullscreen on its direct container so WebGL canvas state never resets).
- **Tests:** Playwright E2E toggling Fullscreen before and **during** an active simulated GPS run, verifying telemetry updates uninterrupted, map canvas fills viewport, `Esc`/exit button restores normal dimensions cleanly, zero resize distortion or console errors.

---

### R5 — Body Forge "Me" Pages Audit & Optimization (`Phase Q2`)
- **Where it lives:**
  - Profile & Photos: `client/src/components/profile/*` (`6` components), `server/src/services/bodyweightProfile.service.js`, `server/src/models/BodyForgeProfile.js`, `BodyForgePhoto.js`, `server/src/config/timelineConfig.js`, `server/src/middleware/privatePhotoUpload.middleware.js`, `server/src/utils/stripExif.js`.
  - Fuel & Macros: `client/src/components/nutrition/*` (`7` components), `server/src/services/nutrition.service.js`, `server/src/models/DailyNutritionLog.js`, `server/src/config/nutritionConfig.js`.
  - Wellbeing: `client/src/components/wellbeing/*` (`3` components), `server/src/services/wellbeing.service.js`, `server/src/models/WellbeingLog.js`, `server/src/config/wellbeingConfig.js`.
- **Verified defects (24 total discovered in Q0 audit):**
  - *Profile & Photos (`1–10`):*
    1. Relative `/api/v1/bodyweight/profile/photos/:id/file` `streamUrl` fails on port `5174` in dev (`vite.config.js` lacks `/api` proxy, while `<img>` bypasses `axios` baseURL `localhost:5000`).
    2. Severe Imperial corruption in `OnboardingWizardModal.jsx:74-264` (displays/submits raw inches/lbs directly to metric cm/kg validation without conversion).
    3. Imperial display bugs in `ProfileGoalsTab.jsx:202` (`{profile.height} in`), `TimelineEstimatorView.jsx:74-102` (`lbs/wk` label on `kg/wk` numbers & `kg/wk` on `'tier-progression'`), `WeightLogChart.jsx:310` (`max="400"` unscaled).
    4. `PhotoGallerySlider.jsx:103-169` Before/After slider leaves images unblurred by default and squishes left image via `width: 100%` inside `${sliderPos}%` clip wrapper (`compareCurrentId` unused).
    5. `stripExif.js:58, 139-142` keeps JPEG IPTC (`0xED`) & COM (`0xFE`) and strips WebP `EXIF` without updating `XMP `/`VP8X` `0x08` bit; upload ext trusts `req.file.originalname`.
    6. Underweight BMI < 18.5 check is warning-only — still computes deficit weight-loss weeks/targets.
    7. `deleteWeightLog` never resets `profile.weight` to newest remaining entry; dead `WorkoutSession.countDocuments` query on every profile read.
    8. `<ProfileGoalsTab />` mounted without `onProfileUpdated` in `BodyweightPage.jsx:3535`.
    9. No body measurement fields (`waist`, `chest`, `shoulders`, `upperArm`, `thigh`) on `BodyForgeProfile` yet (also needed for R8).
    10. `WeightLogChart.jsx:195-217` X-axis labels overlap when >10 logs exist.
  - *Fuel & Macros (`11–17`):*
    11. `NutritionFuelTab.jsx:218-224` `"Add to Plate"` ignores `foodId`, switches tabs, and triggers fake toast while loading hardcoded Jollof + Suya default plate.
    12. Switching sub-tabs unmounts `FoodGraderCard`, discarding unsaved plates.
    13. `DailyNutritionLog` snapshots stale macro targets for the whole day even if profile changes; `adherenceScore` mutated in memory without `.save()`.
    14. `calculateMacroTargets` applies `-400 kcal` deficit even when `targetBmi < 18.5`; `FOOD_DISTRESS_RESPONSE` (`nutritionConfig.js:92`) is unused/unwired.
    15. Opening `FoodLoggerCard` double-fetches `/nutrition/foods`, searches un-debounced on every keystroke, and multi-item plate logging fires N sequential POSTs + toast flood.
    16. Client date selectors default to UTC `new Date().toISOString().split('T')[0]` instead of `Africa/Lagos` local date.
    17. `WaterTrackerCard` reset button clears intake immediately with no undo/confirmation.
  - *Wellbeing (`18–24`):*
    18. **CRITICAL:** `wellbeing.service.js:180` calls `activeProgram.adaptationsApplied.unshift(...)`, throwing `TypeError` silently because `BodyweightProgram.js` has no `adaptationsApplied` field (`weeklyReview.changesApplied` is the real schema field) — so wellbeing fatigue check-ins NEVER adapt the active program.
    19. **CRITICAL:** Selecting `"Mild"` pain sets `painReported: true`, and `wellbeing.service.js:96` sets `isSharpPain = painReported || painSeverity === 'sharp'`, always triggering `mandatory_rest` and making `else if (isMildPain)` (`L108`) unreachable.
    20. **CRITICAL:** `DailyCheckInModal.jsx:27-38` sends `back`/`core`/`legs` `painLocation` values rejected by `WellbeingLog.js:64-79` enum (`wrists, shoulders, elbows, lower_back, knees, ankles, neck, hips, chest, none`).
    21. **CRITICAL:** `wellbeing.service.js:280-283` queries `.sort({ date: 1 }).limit(safeDays)` (oldest N instead of newest N!) and `WellbeingHistoryCard.jsx:111` reverses them, drawing history charts right-to-left.
    22. Deleting a wellbeing log removes the list item without recomputing summary averages.
    23. `DailyCheckInModal` stays mounted across open/close cycles so `useState` never re-hydrates when `todayCheckIn` arrives; `stress` and `sorenessSeverity` lack UI inputs (`HIGH_STRESS_THRESHOLD`, `MILD_SORENESS`, `PERSISTENT_LOW_MOOD_DAYS` unused).
    24. `CRISIS_KEYWORDS` misses straight apostrophe `"can't go on"` and over-triggers on generic `'hopeless'`; `FeelDownModal.jsx:115-138` hardcodes different helplines than server `localHelplines` and reads nonexistent `safetyResponse.medicalDisclaimer`.
- **Planned change (`Q2`):** Fix all 24 defects (keep canonical metric values in DB with clean client/server conversion, add Vite `/api` proxy or full base URL + blob/auth-safe photo stream, wire `FOOD_DISTRESS_RESPONSE`, fix wellbeing schema/pain/sorting/crisis paths, lift/memoize Fuel plate state, debounce search, add undo/toast clarity, lazy split heavy views), then run comprehensive matrix and publish **`ME_PAGES_TEST_REPORT.md`**.

---

### R6 — Skill Tree & Movement Ladders Sub-Page (`Phase Q2`)
- **Where it lives:** `client/src/components/BodyForgeLevelBar.jsx` (`L208-553` modal inside `animate-fade-in` tree), `client/src/pages/BodyweightPage.jsx` (`L1487`, `App.jsx:120-129` `/bodyweight/:tab`), `server/src/config/movementLadders.js`, `server/src/services/progressionEngine.service.js`.
- **Current behaviour & verified root causes:**
  - Modal renders inline without a React Portal inside `BodyweightPage.jsx`'s `animate-fade-in` wrapper on a ~4000px page (`bf_skill_tree_modal_dark_1920.png` shows dimmed viewport backdrop with modal dialog centered off-screen!).
  - No deep-linkable URL, no browser Back support, no interactive DAG graph view (only vertical cards per pattern + flat Ledger tab), no pan/zoom canvas for large DAG graphs.
- **Planned change (`Q2`):**
  - Replace modal cleanly with dedicated full sub-page `/bodyweight/skills` (supporting `?view=ladders|tree|ledger&pattern=...`), reachable from `BodyForgeLevelBar`, Body Forge nav (`Progress & Skills`), and direct URL/bookmark/browser Back.
  - Build two core views + Ledger:
    - **Ladders:** per-pattern ladder with current node, next node, exposure/week counters toward promotion, and click-to-inspect exercise detail.
    - **Tree:** interactive SVG/HTML DAG progression graph supporting mouse drag pan + zoom controls + touch pinch/pan, keyboard arrow/tab traversal, locked / available / current / mastered node states, cross-pattern dependency edges, and exact missing prerequisites badge.
- **Tests:** State tests across locked/available/current/mastered + exact missing prerequisite messages, deep-link + browser back E2E, mobile `390px` zero overflow, large graph render check.

---

### R7 & R8 — Trainer Brain & Body Forge Telegram (`Q5` for R7, `Q6` for R8)
- **Where it lives:**
  - Program generation & coach: `server/src/services/programGenerator.service.js`, `server/src/config/programGeneratorConfig.js`, `server/src/services/bodyweight.service.js` (`L23-101` `WEEKLY_SPLIT_TEMPLATE`), `server/src/config/movementLadders.js` (`L677-697`), `server/src/services/bodyForgeCoach.service.js`, `server/src/models/BodyweightProgram.js`, `client/src/components/program/WeeklyProgramPlanner.jsx`.
  - Profile & AI: `server/src/models/BodyForgeProfile.js`, `server/src/services/groqService.js` + live Groq account models.
- **Verified root causes of defects (R8):**
  1. **Exact root cause of `triceps: 2 sets (NEGLECTED)` (`bf_weekly_dark_1920.png`):**
     - `WEEKLY_SPLIT_TEMPLATE` (`bodyweight.service.js:23-101`) uses a **1x/week bro-split** (`chest`, `back`, `legs`, `shoulders`, `abs`, `conditioning`, `rest`) with **zero `triceps`, `biceps`, or `glutes` primary days**.
     - `programGenerator.service.js:188-203` queries only `{ muscleGroups: day.muscleGroup }` and **completely ignores `day.secondaryMuscle`**.
     - All direct triceps ladder rungs (`bench_dips`, `bodyweight_triceps_extension`, `tiger_bend_pushup` in `movementLadders.js:677-697`) require `horizontal_push` Lv 2–5, so beginners fail `arePrerequisitesMet`.
     - `calculateWeeklyMuscleCoverage` (`L68-70`) credits only `+1` flat set per `chest` exercise (`2` chest exercises = `2` sets!) and credits **`0` triceps sets** for overhead pressing (`pike_pushup` / `elevated_pike_pushup` / `wall_handstand_pushup`).
  2. **1x/week frequency & low `OPTIMAL_MIN_SETS: 6`:** Suboptimal for hypertrophy compared to evidence-based >=2x/wk frequency and progressive weekly hard sets.
  3. **Ignored user parameters:** `profile.daysPerWeek`, `minutesPerSession`, and `focusAreas` (`'arms'`/`'glutes'`) have zero effect on day structure/selection; internship days (`Mon/Wed/Fri`) are hardcoded and only trim cardio to 10m; only `4` of `8` injury locations are filtered (and `safeExercises.length < 2` falls back to unfiltered exercises!); `WeeklyProgramPlanner.jsx:29-34` ignores saved `combineResults`.
  4. **Zero measurements / body model / closed loop & NO Groq Vision model:** `BodyForgeProfile.js` has no measurements (`waist`, `chest`, `shoulders`, `upperArm`, `thigh`); live query of `groq.models.list()` against the configured `GROQ_API_KEY` returned **11 active models** (`allam-2-7b`, `canopylabs/orpheus-arabic-saudi`, `canopylabs/orpheus-v1-english`, `meta-llama/llama-prompt-guard-2-22m`, `meta-llama/llama-prompt-guard-2-86m`, `openai/gpt-oss-120b`, `openai/gpt-oss-20b`, `openai/gpt-oss-safeguard-20b`, `qwen/qwen3.8-27b`, `whisper-large-v3`, `whisper-large-v3-turbo`) — **ZERO vision-capable models currently active**.
- **Planned change (`Q5` for R7, `Q6` for R8):**
  - `Q5` (`R7`): Body Forge Telegram service (morning workout with sets/reps/holds & rest timers, pre-workout nudge, post-workout 2-tap debrief, missed-exercise alert + safe 10%-capped make-up) — **zero** in-app chatbot added to Body Forge.
  - `Q6` (`R8`): Config-driven `"Lean Athletic"` 3-milestone target archetype (proportions, shoulder-to-waist ratio, muscle priorities, healthy leanness floor, explicit genetic/proportion disclaimer, **never** estimating BF% or rating/comparing bodies); monthly body measurements + optional per-photo vision analysis (pending Q1 answer on vision provider); gap-score priority system auto-selecting **full-body >=2x/wk** sessions (`8–10` → `12–20` weekly hard sets/group scaled by level & RIR 1–3, push/pull balance, progressive variation/tempo/pause/unilateral overload, Mon/Wed/Fri condensed internship protocol, deloads, 10%/wk cap); `HYPERTROPHY_AUDIT.md` + invariant tests; closed-loop stall detection (3–4 wks) + weekly Telegram trainer reviews.

---

### R9 — Chess Lab Beautify, Masters Expansion & Board Themes (`Phase Q3`; Learn Untouched)
- **Where it lives:** `client/src/pages/ChessPage.jsx` (8 tabs: `Play`, `Masters`, `Puzzles`, `Learn`, `My Style`, `History`, `Your Leaks`, `Profile`), `client/src/components/chess/ChessCharacterModal.jsx`, `client/src/config/chessEngineConfig.js`, `client/src/components/ChessPuzzleTrainer.jsx`, `client/src/components/ChessGameReview.jsx`, `client/src/components/ChessStyleViewer.jsx`, `client/src/index.css:254-1095`, `server/src/controllers/chess.controller.js`. *(Strictly hands-off `Learn`: `ChessLessonPlayer.jsx`.)*
- **Verified defects & current state:**
  1. **Styling inconsistencies:** Undefined `.btn`, `.btn-primary`, `.btn-outline`, `.btn-ghost`, `.btn-xs` classes in `ChessPage`, `ChessCharacterModal`, `ChessPuzzleTrainer`, `ChessGameReview`; mismatched container widths/margins (`mx-3` on Review/Analysis banner), mixed card radii (`6px`–`16px`) and dark colors (`#0f172a` vs `#0c1220` vs `slate-900/*`); unboxed overflowing raw `<table>`s in `History` & `Your Leaks`; `ProfilePanel` (`L2286`) still hardcodes `/ 42` lessons instead of `43`; unused legacy CSS classes in `index.css`; `ChessPuzzleTrainer.jsx:953-987` always renders debug block in dev mode.
  2. **Masters roster & backend bug:** Only 3 GMs (`carlsen`, `nakamura`, `caruana`), **0 avatars** (only `<Crown>` / `<Bot>` icons); `server/src/controllers/chess.controller.js:152, 172-184, 210-226` drops `opponentId`, `opponentName`, `hintsUsed`, `takebacksUsed`, `evalAssistUsed` sent by `ChessPage.jsx` when calling `recordGame(...)`, so `characterStats` / `botStars` never record Master results!
  3. **Board themes:** Only `ChessLessonPlayer.jsx:1372-1373` sets the slate-blue squares (`#cbd5e1` / `#475569`). `Play`, `Puzzles`, and `Review` default to brown `#F0D9B5` / `#B58863` with no user theme setting.
- **Planned change (`Q3`):**
  - Unify spacing/padding/radii/buttons cleanly while leaving `Learn` layout & behaviour untouched and functional board sizes preserved.
  - Expand `Masters` across 4 categories (`Legends`, `World Champions`, `Modern Professionals`, `Rising Stars` — e.g. Capablanca, Tal, Fischer, Kasparov, Judit Polgar, Vishy Anand, Magnus Carlsen, Hikaru Nakamura, Fabiano Caruana, Ding Liren, Alireza Firouzja, Gukesh D, Praggnanandhaa, Nodirbek Abdusattorov) with **original inline/modular cartoon SVG avatars** (styled consistently like Chess.com bots, legible at `48px` and `160px`, zero copyrighted photo tracing, `"inspired by"` disclaimer), calibrated bot-ladder strength + style params + signature openings, and fix `chess.controller.js` to persist `opponentId`/`opponentName`/assists.
  - Add per-user `Board Theme` picker (`Play` + `Puzzles` + `Review`, optional `"Apply to Learn too"` toggle off by default so `Learn` stays slate-blue unless opted in): **10+ curated board themes** with **Slate Blue (`#cbd5e1` / `#475569`) FIRST as default** (Classic Green, Walnut Wood, Marble, Slate Grey, Purple, Midnight, Ice, Sand, High Contrast + Classic Brown), contrast-verified coordinates/highlights/legal-move dots/arrows on every theme, plus optional 2–3 SVG piece styles with verified licences.

---

### R10 — Calendar Reminders, Catholic Calendar & Telegram Alerts (`Phase Q5`)
- **Where it lives:** `client/src/pages/CalendarPage.jsx` (read-only), `server/src/services/progressEvents.service.js`, `server/src/models/ProgressEvent.js`, `DayLog.js`, `CsDayLedger.js`, `PersonalLifeEntry.js`, `server/src/config/modules.js`, `server/src/routes/index.js`.
- **Current behaviour:** Read-only activity heatmap & CS Day Ledger viewer; **zero** scheduled future events, recurrence rules, document/birthday/Catholic templates, or reminder scheduler. (Live web search confirmed **Catholic Bishops' Conference of Nigeria [CBCN]** officially designates **4 Holy Days of Obligation** outside Sundays — *Christmas Day Dec 25, Ascension Thursday [+39d after Easter], Assumption of Mary Aug 15, All Saints' Day Nov 1* — while Ash Wednesday, Palm Sunday, Good Friday, Easter Sunday, Corpus Christi, Immaculate Conception, etc. are major liturgical/moveable observances configurable as opt-in subscriptions.)
- **Planned change (`Q5`):**
  - Keep Calendar's existing visual look and activity views completely intact (**additions only**).
  - Add `CalendarEvent` & `CalendarReminder` Mongoose models + reset registry entries (`server/src/config/modules.js`) + `/api/v1/calendar/*` MVC CRUD/subscriptions.
  - Add `"Reminders"` section to event creator/editor (default **1 day before**, multiple per-event offsets `[months, weeks, days, hours before, custom]`, per-event channel `in-app | telegram | both`, Ring mode toggle, categories/templates: `Document Expiry` [e.g. Passport 6m/3m/1m/1wk], `Birthday` [yearly], `Religious / Catholic`, `Custom`).
  - Deterministic Gregorian **Computus** engine computing moveable feasts + fixed/CBCN Holy Days & opt-in observance subscriptions; natural-language Telegram event creation with confirmation card; `Africa/Lagos` persisted idempotent scheduler with startup catch-up and `[Calendar]` source headers.

---

### R11 — Telegram Platform V2 (`Phase Q4`)
- **Where it lives:** `server/src/services/telegram.service.js`, `csProactiveNudges.service.js`, `csNotifications.service.js`, `csMentorChat.service.js` (`streamMentorReply` already Express-decoupled!), `csMentorTools.service.js` (18 Zod tools), `server/src/routes/telegram.routes.js` (`router.use(requireAuth)`), `server/src/models/CsNotificationSetting.js`, `TelegramDelivery.js`, `server/src/config/env.js`.
- **Verified gaps:** No outbound source-label composer, `telegram.routes.js` blocks unauthenticated Telegram webhook updates, no `getUpdates` background polling loop or persisted cursor, `sendMessage` lacks `reply_markup` inline keyboards, no `callback_query` handler, no Ring-mode escalation loop, no full-format AI Encouragement Composer, and Body Forge/Calendar tools are not yet wired into two-way bot tool-calling.
- **Planned change (`Q4`):**
  - Shared `telegramComposer.service.js` enforcing **source headers** (`Body Forge`, `Calendar`, `Chess Lab`, `CS Track`), per-source toggles, unified quiet hours (`22:00–06:30 Africa/Lagos`), daily caps, snooze, mute, and feature toggles.
  - Configurable `TELEGRAM_MODE=polling|webhook` (`polling` default locally with persisted `update_id` cursor; secret-token webhook for production), strict `configuredChatId` authorization on every message & callback, destructive action inline confirmation, and rate limits.
  - Slash commands (`/today`, `/plan`, `/workout`, `/events`, `/timer`, `/status`, `/mute`, `/help`) + free-text routed into unified mentor/trainer/calendar tool pipeline + inline keyboards (`Done`, `Snooze`, `Skip`, `Stop Ring`).
  - **Ring Mode (Honest Alarm Simulation):** Explicitly clarify in UI & audit that Telegram bots cannot trigger native Android/iOS alarms directly; implement `"Ring mode"` re-sending non-silent escalating alerts every `N` minutes up to `M` times until `Done`/`Snooze`, plus in-UI guide on setting custom loud Telegram notification tones & optional third-party Android automation.
  - **Encouragement Composer:** Groq persona composer (120–220 words with real streak/wins/struggles/events/time, non-cliché/non-guilting, capped 1–2/day, inline helpful feedback buttons, deterministic supportive path on low mood) + optional Q7 OGG/Opus voice note toggle.

---

### R12 — Human-Sounding Free Voices & Pre-Rendered Web Audio Clock (`Phase Q7`)
- **Where it lives:** `client/src/services/voiceAudioService.js` (`VoiceAudioService`), `client/src/config/workoutVoiceConfig.js`, `client/src/utils/workoutTimeline.js`, `client/src/utils/speechFormatter.js`, `client/src/components/workout/PreWorkoutSetupModal.jsx`, `client/src/pages/SettingsPage.jsx`, `client/src/context/PreferencesContext.jsx`, plus direct `speechSynthesis` bypasses in `LanguagesPage.jsx:409-481`, `LanguageDictionaryCatalogue.jsx:112-128`, `LanguageSpellingAndSrs.jsx:60-86`.
- **Verified root causes (Why Microsoft David Is Picked):**
  1. `voiceAudioService.js:173-183` sorts voices only by `en*` vs non-English with **zero Natural/Neural/Online ranking**.
  2. `PreWorkoutSetupModal.jsx:62-73` auto-picks the first `en` voice (`Microsoft David` on Windows Chrome) when `selectedVoiceURI` is empty.
  3. `preferences.voiceSpeed` (`SettingsPage.jsx:476`) is orphaned and never read by `voiceAudioService`; `bf_guided_settings_v1` is wiped on non-setting reset.
  4. **Live Groq capability discovery:** `groq.models.list()` confirms **`canopylabs/orpheus-v1-english` IS live** on the user's Groq account alongside Chat/Whisper models!
  5. Note on tests: `w1GoldenScriptAndDrift.test.js` (`4/4` authoritative golden-script + `<=200ms` drift) governs current W1 behavior; `workoutVoicePlayer.test.js` & `workoutVoicePlayer.spec.js` contain older pre-W1 copy assertions (preserved out of scope unless safely kept compatible).
- **Planned change (`Q7`):**
  - Build provider-agnostic `ttsLayer.js` + **Settings -> Voice Lab** card with per-context voice routing (Workout, Mentor, Trainer, Languages, Telegram voice notes), rate/pitch controls, and **Blind A/B Comparison Page** evaluating 4 free candidates:
    1. Ranked OS / Edge **Natural / Neural / Online** browser voices (0 MB download)
    2. **Kokoro WASM (`kokoro-js`, Apache-2.0)** browser neural engine (cached offline with download progress bar)
    3. **Piper WASM (MIT)** local neural voice fallback/candidate
    4. **Groq `canopylabs/orpheus-v1-english`** server TTS endpoint (proxied cleanly via backend with caching & rate-limit handling — zero client secrets; privacy disclosure)
  - Pre-render static golden-script phrases & exercise names into IndexedDB / Cache API and schedule playback onto the **Web Audio API clock** with loudness normalization + audio ducking so countdowns (`5..1..Go`), reps, holds, rest, and skip-rest stay frame-accurate without `w1GoldenScriptAndDrift` regressions; plus graceful `speechSynthesis` fallback and optional OGG/Opus Telegram voice-note encoding.

---

## 2. Body Forge Element-by-Element Inventory (`Catalogue Excluded`, `R3` / `R5` / `R6`)

### Baseline Q0 Screenshots (`1920×1080` Dark, `0` Console/Page/Network Errors)
- Weekly Split: [bf_weekly_dark_1920.png](file:///C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/q0/bf_weekly_dark_1920.png)
- Skill Tree Modal (showing viewport backdrop bug): [bf_skill_tree_modal_dark_1920.png](file:///C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/q0/bf_skill_tree_modal_dark_1920.png)
- Workout Chamber: [bf_workout_dark_1920.png](file:///C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/q0/bf_workout_dark_1920.png)
- Cardio: [bf_cardio_dark_1920.png](file:///C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/q0/bf_cardio_dark_1920.png)
- PRs & Volume: [bf_progress_dark_1920.png](file:///C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/q0/bf_progress_dark_1920.png)
- Profile & Goals: [bf_profile_dark_1920.png](file:///C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/q0/bf_profile_dark_1920.png)
- Fuel & Macros: [bf_fuel_dark_1920.png](file:///C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/q0/bf_fuel_dark_1920.png)
- Wellbeing: [bf_wellbeing_dark_1920.png](file:///C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/q0/bf_wellbeing_dark_1920.png)

### Element Classification Table (`BodyweightPage.jsx` Tabs & Chrome)

| Area / Tab | Current Element | Proposed Action | Target Location in New IA | Rationale |
|---|---|---|---|---|
| **Global Header** | Title + Lagos internship paragraph (`L1437-1452`) | **Merge / Simplify** | Compact single-row page bar (`Body Forge` + subtle safety shield icon/popover) | Frees ~110px above-the-fold across every tab |
| **Global Header** | `Daily Check-In` & `I Feel Down` buttons (`L1455-1483`) | **Merge** | Keep compact Check-In status trigger on `Today` + inside `Wellbeing` | Eliminates duplicate Check-In/Feel Down buttons inside Wellbeing |
| **Global Strip** | Full 7-pattern `BodyForgeLevelBar` on every tab (`L1487-1492`) | **Merge / Move** | Show compact 1-line Level/Rating pill + link to `/bodyweight/skills` on sub-tabs; full pattern matrix on `Progress & Skills` / `Skills` sub-page | Prevents 7 truncated cards from consuming ~160px on Cardio/Fuel/Profile/Workout |
| **Global Banner** | Full-width amber `"Safety & Biomechanical Guardrail"` box on every tab (`L1584-1597`) | **Hide (Progressive Disclosure)** | Single compact `"Safety Protocol"` pill/expandable info tooltip + auto-expanded only on active pain/mandatory-rest alerts | Preserves safety guidance completely without permanent banner fatigue |
| **Side Rail** | 8 tabs across 3 sections (`Weekly Split`, `Workout Chamber`, `Catalogue`, `Cardio`, `PRs & Volume`, `Profile & Goals`, `Fuel & Macros`, `Wellbeing`) | **Merge (6 cleaner tabs + `/skills` route)** | `Today & Plan`, `Workout Chamber`, `Catalogue` (untouched), `Cardio`, `Progress & Skills`, `Body & Me` (`Profile & Goals` / `Fuel & Macros` / `Wellbeing` sub-switcher, all existing routes `/bodyweight/profile`, `/fuel`, `/wellbeing`, `/skills` still work!) | Cleaner top-level visual hierarchy with zero broken routes or lost features |
| **Weekly Split** | `Trajectory` banner (`L1723-1759`, broken `handleTabSwitch`) | **Fix & Merge** | Fold into `Today & Plan` top summary strip with fixed `changeViewMode('stats')` | Fixes runtime `ReferenceError` and reduces stacked strip count |
| **Weekly Split** | `Today's Assignment` card (`L1761-1851`) | **Keep (Primary Hero CTA)** | Top hero card on `Today & Plan` (1 primary CTA: `Guided Start` + settings icon) | Enforces "one primary action per view" |
| **Weekly Split** | `WeeklyProgramPlanner` header (`L64-118`) + `Weekly Crucible Review` (`WeeklyReviewCard`) | **Merge / Consolidate** | Combined clean Plan & Coverage card with compact Mentor/Drill brief toggle (`Hide` long static boilerplate behind drawer) | Cuts card count cleanly |
| **Weekly Split** | 7-day Grid card `"Cardio: Aerobic Flush"` repeating footer (`White Room unified athletic matrix...`) | **Remove Redundant Text** | Single clean cardio tag chip per day (`+10m Aerobic Flush`) | Removes identical 6x repeated filler copy inside day cards |
| **Weekly Split** | **Duplicate `"Internship Schedule Matrix (Lagos Protocol)"`** (`L1862-1919`) | **REMOVE** *(Approval Requested Q2)* | Removed (duplicate of 7-day grid directly above; day cards already show `Internship` badge & `Start` action) | Eliminates redundant & contradictory weekly strip (`MON Push` vs `7-Day Microcycle` above) |
| **Weekly Split** | **9-tile `"Select Muscle-Group Focus Program"`** (`L1921-1957`) | **Hide (Progressive Disclosure)** | Tucked inside collapsible `"Manual Focus Override"` accordion on `Today & Plan` (note `R8` asks system to build full-body plans automatically!) | Keeps custom override functional without dominating default view |
| **Workout Chamber** | Empty state + Active `AutomaticWorkoutPlayer` (`L1965-2808`) | **Keep Untouched** | `Workout Chamber` tab | Scope lock: Workout Chamber hands-free flow stays intact |
| **Catalogue** | Grid, search, filter, animation preview, `:exerciseKey` route (`L3077-3520`) | **Keep Untouched** | `Catalogue` tab | Strict scope lock: Catalogue untouched |
| **Cardio** | Static `"Privacy-First Road Work"` 3-box banner pushing map offscreen (`bf_cardio_dark_1920.png`) + Map + Planner | **Hide Banner Behind Chip + Full-Screen Button** | Compact `"Local GPS Privacy"` popover badge beside `GPS Ready` pill; map rises immediately above the fold at `1920px` + `R4` Fullscreen mode | Brings map immediately into the viewport on load while preserving full privacy disclosure |
| **PRs & Volume** | Summary metrics + Trajectory + PRs (`=== 0` bug!) + 30-day Volume + Recent Sessions + **New Link Card to Skill Tree Sub-Page** | **Keep & Fix** | `Progress & Skills` tab + `/bodyweight/skills` sub-page | Fixes blank PRs empty check (`!length`) and gives Skill Tree a proper home |
| **Profile & Goals** | Profile blueprint + Measurements (`R8`) + Timeline + Weight chart + Private Photo Vault (`L3533-3537`) | **Fix & Optimize (`R5`)** | `Body & Me -> Profile & Goals` (`/bodyweight/profile`) | Fixes Imperial conversion, dev photo URLs, blur/slider clip, EXIF stripping, X-axis spacing |
| **Fuel & Macros** | Meal Grader + Nigerian Food Directory + Daily Fuel Log + Supplements (`L3540-3544`) | **Fix & Optimize (`R5`)** | `Body & Me -> Fuel & Macros` (`/bodyweight/fuel`) | Fixes `"Add to Plate"`, preserves plate across tabs, debounces search, syncs targets & Lagos date |
| **Wellbeing** | History chart + Check-In + I Feel Down (`L3547-3555`) | **Fix & Optimize (`R5`)** | `Body & Me -> Wellbeing` (`/bodyweight/wellbeing`) | Fixes `adaptationsApplied` crash, Mild-pain escalation, `painLocation` enum, backwards chart, crisis keywords |

### Removal Proposal Table (Functional / Structural Items Requiring Q2 Approval)

| # | Item Proposed for Removal / Collapse | Location | Justification | Alternative Preserved? |
|---|---|---|---|---|
| **1** | **Duplicate `"Internship Schedule Matrix (Lagos Protocol)"`** | `BodyweightPage.jsx:1862-1919` | 100% redundant with the 7-day Microcycle Split directly above it and overflows its Sunday card highlight | Yes — every day's `Internship` badge, duration, and quick-start action remain on the main weekly grid |
| **2** | **Prominent 9-button `"Select Muscle-Group Focus Program"` grid -> Accordion** | `BodyweightPage.jsx:1921-1957` | Contradicts `R8` ("no need for me to pick groups" / system builds full-body plans) and adds clutter at page bottom | Yes — kept behind a compact `"Manual Muscle Override"` disclosure toggle |
| **3** | **Permanent full-width top banners (`Safety Guardrail`, `Privacy-First Road Work` 3-card block, `BodyForgeLevelBar` on unrelated tabs)** | `BodyweightPage.jsx:1487-1597`, `CardioShell.jsx` | Pushes primary map & content off-screen at `1920×1080` (`bf_cardio_dark_1920.png`) | Yes — 1-click popover/badge disclosures keep 100% of safety & privacy text accessible without blocking the viewport |
| **4** | **Repeated Day-Card Filler Text (`"White Room unified athletic matrix..."`)** | `WeeklyProgramPlanner.jsx` | Same marketing sentence repeated 6 times vertically per week | Yes — clean `+10m Aerobic Flush` badge conveys exact session work |

---

## 3. Additional Inventories (`Telegram`, `Calendar`, `Chess`, `TTS`, `Skill Tree`)

- **Telegram Current Stack (`R11`, `R7`):** `server/src/services/telegram.service.js` (`getMe`, `getWebhookInfo`, one-shot `getUpdates` only in `detectRecentChatId`, `sendMessage` via HTML without `reply_markup`), `CsNotificationSetting` (`channels.telegram`, `quietHoursStart/End`, `dailyCap`, `mutedUntil`, `lastDispatchedSlots`), `TelegramDelivery` idempotency (`{ userId, idempotencyKey }` unique), `startProactiveNudgeScheduler` (`60s` interval in `csProactiveNudges.service.js`), `telegram.routes.js` (`router.use(requireAuth)`), `streamMentorReply` + 18 tools in `csMentorTools.service.js`. Missing: source-header composer, polling daemon / public secret-token webhook, `callback_query` inline keyboard routing, Body Forge / Calendar tools, Ring mode loop, and Groq Encouragement Composer.
- **Calendar Data Model & Scheduler (`R10`):** `CalendarPage.jsx` is strictly read-only (`ProgressEvent` + `CsDayLedger` aggregated via `/api/v1/progress/calendar`). No `CalendarEvent`, `CalendarReminder`, recurrence, CBCN Catholic observability dataset, or reminder scheduler exists today. New models must be registered in `server/src/config/modules.js`.
- **Chess Lab Masters & Board (`R9`):** 8 tabs in `ChessPage.jsx`; undefined `.btn*` CSS classes; mixed radii/dark surfaces; raw overflowing HTML `<table>`s; `ProfilePanel` `/ 42` typo (`43` real lessons); 3 GMs (`carlsen`, `nakamura`, `caruana`) with 0 avatars; `chess.controller.js` omits `opponentId`/`opponentName`/assists in `recordGame`; only `ChessLessonPlayer.jsx` uses `#cbd5e1`/`#475569` slate-blue squares (`Play`/`Puzzles`/`Review` use brown `#F0D9B5`/`#B58863`); zero board-theme persistence exists.
- **TTS & Golden Script (`R12`):** `voiceAudioService.js` lacks Natural/Neural/Online voice ranking; `PreWorkoutSetupModal.jsx:62-73` locks onto `Microsoft David`; direct `window.speechSynthesis` bypasses exist in `LanguagesPage`, `LanguageDictionaryCatalogue`, `LanguageSpellingAndSrs`; `preferences.voiceSpeed` is orphaned; live Groq account exposes **`canopylabs/orpheus-v1-english`** (`whisper-large-v3` / `gpt-oss-120b` / `qwen3.8-27b`, 0 vision models); `w1GoldenScriptAndDrift.test.js` (`4/4` `<200ms` cue precision) is the authoritative timing contract.
- **Skill Tree Modal (`R6`):** `BodyForgeLevelBar.jsx:208-553` renders `progression-skill-tree-modal` inline without a React Portal inside `animate-fade-in`, causing viewport-centering failure (`bf_skill_tree_modal_dark_1920.png`), zero deep linking, and no interactive pan/zoom graph.

---

## 4. Open Questions for User Approval (**5 Questions Max**)

1. **`R8` Optional Photo Vision Provider:** Live inspection of `groq.models.list()` on your active API key returned `11` models and **zero active vision models** today. For Q6's optional per-photo physique observation, would you prefer to **(a)** defer AI photo vision until a vision model is active on Groq (shipping full measurement tracking, private photo vault, and manual self-assessment first), or **(b)** add an optional free-tier vision provider (e.g., Gemini free tier via `GEMINI_API_KEY`)?
2. **`R3` Body Forge Declutter & Removal Approvals:** Do you approve **(i)** grouping `Profile & Goals`, `Fuel & Macros`, and `Wellbeing` cleanly (`Body & Me` tab with direct sub-links `/bodyweight/profile`, `/fuel`, `/wellbeing` preserved), **(ii)** removing the duplicate bottom `"Internship Schedule Matrix"` card, and **(iii)** collapsing the 9 manual muscle-group picker cards + static privacy/safety boilerplate behind progressive disclosures while leaving **Catalogue** and **Workout Chamber** untouched?
3. **`R10` Calendar Catholic Observances & Reset Scope:** Should newly created accounts subscribe by default to Nigeria's official **4 CBCN Holy Days of Obligation** (Christmas Dec 25, Ascension Thursday, Assumption Aug 15, All Saints Nov 1) with other major Catholic observances (Ash Wednesday, Palm Sunday, Good Friday, Easter, Pentecost, Corpus Christi, Immaculate Conception, etc.) selectable individually, and should Settings -> Danger Zone include an optional `"Calendar Events & Reminders"` reset scope alongside `"Everything"`?
4. **`R11` Telegram Free-Text Routing Mode:** Should `TELEGRAM_MODE=polling` be the default for local development (zero tunnel setup) with `webhook` + secret token for production, and for free-text messages without a slash command (`/cs`, `/forge`, `/cal`), should the bot automatically route across CS Mentor, Body Forge Trainer, and Calendar using intent/tool-calling?
5. **`R12` Voice Lab & Telegram Voice Notes:** Since `canopylabs/orpheus-v1-english` is live on your Groq key alongside browser Natural/Edge voices and offline WASM engines (`kokoro-js`, Piper), do you also want Q7 to enable **optional Telegram OGG/Opus voice notes** for encouragement messages (behind an explicit Settings/Preferences toggle)?
