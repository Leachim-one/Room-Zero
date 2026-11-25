# BODY FORGE & CHESS LAB — PHASE R0 POST-MORTEM, INVENTORY, AUDIT & RECOVERY PLAN

**Status:** Phase R0 Complete — **STOPPED awaiting user confirmation before Phase R1**  
**Branch:** `feat/body-forge-v3`  
**Scope Audited:** Room Zero (`client/`, `server/`, `tools/exercise-studio/`), covering Symptoms **N1–N6** and Carry-Over Items **C1–C6**.

---

## Executive Summary

Previous deliveries relied on structural unit checks (`server/test/engineCalibration.test.js`, `server/test/progressionSimulation.test.js`, `server/test/workoutVoicePlayer.test.js`) and headless offline asset generation without end-to-end wiring checks, runtime DOM/viewport checks, or empirical visual/strength calibration. As a result:

1. **Disconnection Between Prototypes and Production Runtime:** `ProgressionEngine` (`server/src/services/progressionEngine.service.js`) and `movementLadders.js` pass unit simulation tests while being **100% unimported in production**, while `BodyForgeLevelBar` renders **hardcoded Level 3 dummy data** (`client/src/components/BodyForgeLevelBar.jsx:9-24`).
2. **Broken Calibration & Silent UCI Failures in Chess Lab:** `client/public/stockfish/stockfish.wasm` (`stockfish.js ^10.0.2`) does **not** support `UCI_LimitStrength` or `UCI_Elo`, silently ignoring Levels 10–20 configuration, while Levels 1–7 combine `depthCap: 1` / `Skill Level: 0` with **35% uniformly random legal moves** (`useStockfish.js:163-176`).
3. **Unbounded UI Overlaps, Missing Controls & Navigation Traps:** Unbounded media containers overflow fixed-height workout panels on mobile viewports, `AutomaticWorkoutPlayer.jsx` omits **Skip Rest**, Manual Workout Chamber asks RPE in two places and lacks live ETA, and `BodyweightPage.jsx:239-247` traps users in the exercise detail modal on Browser Back.
4. **3D Studio Asset & Voice Sync Defects:** The 3D baker (`tools/exercise-studio/`) shipped 69 grey mannequin MP4/WebP sets that violate foot/prop orientation (`wall_pushup`, `bulgarian_split_squat`, etc.), trigger static fallbacks or concurrency pauses in `<video>` cards, and suffer from stale state / transition closure bugs in `ExerciseFigure.jsx`, `ExerciseDetailModal.jsx`, and `AutomaticWorkoutPlayer.jsx:400-407`.

---

## 1. Root-Cause Post-Mortem (`N1–N6`, `C1–C6`)

### 1.1 Summary Matrix

| ID | Symptom Reported | Verified Primary Root Cause (File & Lines) | Why Earlier Process Missed It | Preventive Control |
| :--- | :--- | :--- | :--- | :--- |
| **N1** | Exercise model/animation overlaps other panels | `BodyweightPage.jsx:1304-1310` (`h-[360px] sm:h-[400px]`, no `overflow-hidden`), `AutomaticWorkoutPlayer.jsx:684-691` (`h-[320px] sm:h-[380px]`, no `overflow-hidden`), `ExerciseFigure.jsx:119-125` (ignores `width`/`height` in full mode, no `contain: layout paint`), `ExerciseVideoStage.jsx:178` (`aspect-square max-w-[540px]` inside `max-w-[420px]`), `ExerciseMotionViewer.jsx:74` (`fixed inset-4 sm:inset-10 z-50`). On viewports `360px–639px`, an unconstrained square box taller than `320px/360px` spills vertically over sibling panels. | Desktop `1440px+` views masked vertical overflow; enlarged modal used fixed full-screen overlay; no Playwright bounding-box overlap test across `1920..360px`. | Enforce bounded CSS Grid media box (`aspect-ratio`, `overflow: hidden`, `contain: layout paint`, max-height CSS bounds) + Playwright intersection check (`rectA.bottom <= rectB.top`) at `1920, 1366, 1024, 768, 390, 360` px. |
| **N2** | No skip button when not tired | `AutomaticWorkoutPlayer.jsx:706-789` (State `REST`) literally declares `{/* THE ONLY WORKOUT CONTROL: +15s Rest Extension */}` (`handleExtendRest`, lines `443-460`) with zero skip control during `REST` or `SETUP_COUNTDOWN`. Manual `BodyweightPage.jsx:1457-1463` has `Skip Rest`, which only clears the timer interval without logging `restSkipped` or feeding progression difficulty. | Hands-free UX prioritized locking controls to a single `+15s` button without modelling the "ready early" athletic case. | Add "Skip rest" button jumping straight to the `10s` `Next: {exercise}` setup countdown, enforce minimum-rest config floor (`10s`), log `restSkipped` per set, and weight shortened rest as higher stimulus in progression. |
| **N3** | No exercise is animated; agreed 2D, no 3D | `ExerciseFigure.jsx:8-11, 70-126` and `ExerciseVideoStage.jsx:236-261` ship pre-baked 3D MP4 videos (`loop.mp4`) throttled by `VideoConcurrencyManager(6)` (`client/src/utils/videoConcurrency.js:10-90`) which pauses streams beyond 6 cards, omits `autoPlay` on compact cards (`ExerciseFigure.jsx:77-86`), silently swallows `.play()` errors (`.catch(() => {})`), and falls back to static `<img poster>` or START/PEAK stills under `prefers-reduced-motion` / `saveData`. Legacy 2D `ExerciseAnimator.jsx:1-765` is unused outside `PoseEditorPage.jsx:25`. | Visual QA inspected modal views or static frames (`poster.webp` / `start.webp` / `peak.webp`) rather than live catalogue scroll playback under concurrency and browser autoplay policies. | Eliminate 3D MP4 baker & `videoConcurrency.js`. Build deterministic 2D SVG illustrated human renderer driven by one shared `requestAnimationFrame` scheduler animating only visible/hovered cards via `IntersectionObserver` + Playwright pixel-diff motion check. |
| **N4** | 37 models broken (e.g., `wall_pushup` inverted toes, `bulgarian_split_squat` inverted chair/foot) | **Direct frame + code verification:** In `wall_pushup/peak.webp`, toes point away from the wall and heels face it because `exerciseSpecs.js:61-67` rotates pelvis (`pelvisYaw: Math.PI`) while `athleteRig.js:324-348` applies `footRotations` (`[-0.12, 0, 0]`) directly over world quaternion instead of transformed pelvis/tibia heading. In `bulgarian_split_squat/peak.webp`, the rear shin/foot penetrates/inverts inside the black bench because `validators.js:246-301` (`checkPropPenetration`) checks **only pelvis and hip (`leg.first`) against untransformed `PROP_SPECIFICATIONS.bench.pad.bounds`**, ignoring `propOffset`/`propRotation` (`exerciseSpecs.js:1226-1266`) and ignoring ankles/toes (`leg.end`). | `validators.js` omitted foot-heading-vs-tibia-normal checks and used raw origin prop AABBs without matrix transform or limb-segment collision tests; no human/agent visual review of every keyframe per exercise. | Enforce 2D MovementSpec validators in CI + `/dev/animation-qa`: foot vector away from heel along sole, prop orientation invariants, capsule-vs-prop clearance using world transforms, plus mandatory self-judged 0–5 rubric (`>= 4` on every axis in `ANIMATION_QA.json`). |
| **N5** | Chess side picker lacks Random option | `ChessPage.jsx:150` initializes `useState('white')` and `ChessPage.jsx:1467-1477` renders `{['white', 'black'].map(...)}` with no `'random'` button, no coin-toss reveal, no persisted preference, and no alternate-on-rematch state. | Minimal MVP selector only implemented binary color choice. | Add `'random'` (dice icon) option alongside White/Black, show drawn color announcement before first move, persist choice in local/profile settings, and support "Alternate colours on rematch". |
| **N6** | Chess bots too weak (even L1 "400" is sub-400) | `client/public/stockfish/stockfish.wasm` (`stockfish.js ^10.0.2`) supports `Skill Level` (`true`) but **does NOT support `UCI_LimitStrength` (`false`) or `UCI_Elo` (`false`)**. Yet `chessEngineConfig.js:37-47` & `useStockfish.js:55-58, 139-142` send `UCI_LimitStrength`/`UCI_Elo` for Levels 10–20 (silently ignored). For Levels 1–9 (`chessEngineConfig.js:28-36`), `depthCap: 1..5`, `Skill Level: 0..5`, and `useStockfish.js:163-176` pick a **uniformly random legal move** on `Math.random() < cfg.blunderRate` (35% at Level 1). No COOP/COEP headers exist in `vite.config.js` or `server/src/app.js`. | `server/test/engineCalibration.test.js:1-95` only asserts static config shapes/monotone numbers — zero engine capability probing and zero empirical bot-vs-bot round-robin tournaments. | Upgrade to latest Stockfish NNUE WASM (with optional COOP/COEP threading), verify supported UCI options dynamically, replace uniform-random blunders with MultiPV softmax temperature + realistic tactical oversight events, run `botCalibration.json` round-robins, and expose `ladderOffset` + anchor wizard. |
| **C1** | Voice said "pike push-up" while visual showed diamond push-up | **Four compounding flaws:** (1) `AutomaticWorkoutPlayer.jsx:400-407`: when `REST` finishes (`remainingMs <= 50`), it increments `setCurrentExIdx(prev => prev + 1)` AND synchronously calls `transitionToState(SET_ACTIVE, currentSetDurationSec)` in the same render closure where `currentEx` is still the **previous** exercise; (2) `ExerciseFigure.jsx:41-56` & `ExerciseDetailModal.jsx:30-52`: async `fetch('/media/exercises/${key}/manifest.json')` does not clear stale `manifest` when `key`/`exKey` changes; (3) `exerciseRegistry.js:4479-4486`: `resolveExerciseKey` uses 6-char substring matching; (4) `ExerciseAnimator.jsx:421` silently falls back to `standard_pushup`, `ExerciseMotionViewer.jsx:32-52` uses substring classification, and `BodyweightPage.jsx:524-541` (`handleLaunchVoiceWorkout`) omits catalogue injection present in `handleLaunchSession`. | `workoutVoicePlayer.test.js` only checked isolated helper text/functions, never mounting `AutomaticWorkoutPlayer` across state transitions or asserting DOM title == animation `data-exercise-id` == `speechSynthesis.speak` utterance. | Establish ONE immutable `Exercise` SSOT keyed by `id`; remove fuzzy/fallback asset mapping (missing asset = build fail + "Animation in production" placeholder); reset component state synchronously on `id` change; add full workout E2E spy test on `speechSynthesis.speak` + DOM attributes. |
| **C2** | Broken 3D mannequin / stick-figure visuals; replace with 2D human animation | `ExerciseFigure.jsx`, `ExerciseVideoStage.jsx`, and `client/public/media/exercises/*` (69 folders) all render grey 3D mannequins with joint/prop clipping (`wall_pushup`, `bulgarian_split_squat`, `mountain_climbers`, `hollow_body_hold`, `lsit_floor`, `lying_leg_raise`). Only `ExerciseAnimator.jsx` is 2D (`Figure2DSVG` stick/capsule geometry), only mounted on `PoseEditorPage.jsx:25`. | Baked 3D studio assets satisfied static file-existence checks while exhibiting anatomical inversions, floating, and floor/bench clipping in screenshots. | Replace all 69 3D mannequin assets & legacy stick SVGs with Drillis & Contini proportioned 2D illustrated human SVGs + FK/2-bone IK + signed movement validators + 0–5 rubric (`ANIMATION_QA.json`). |
| **C3** | No real body level bar; unclear if system evolves user to elite exercises | `BodyweightPage.jsx:786` mounts `<BodyForgeLevelBar />` **with zero props**, so `BodyForgeLevelBar.jsx:9-24` renders a **hardcoded dummy Level 3 / 1240 XP profile**. Backend `ProgressionEngine` (`progressionEngine.service.js`) & `movementLadders.js` are **100% dead code** (never imported in runtime). Real runtime progression is split between `BodyweightState` (`1..4` cap, promotes solely on 3 sessions where `allTargetsHit && overallRPE <= 8`, counting unverified follow-along auto-filled sessions) and `programGenerator.service.js:339-550` (`program.schedule` swaps on 2x `'too_easy'`). | `progressionSimulation.test.js` tested `ProgressionEngine` in isolation while the UI rendered mock fallback props and API routes called `bodyweight.service.js` instead. | Wire unified DAG ProgressionEngine into MongoDB persistence (`ProgressionEvent` audit log), forbid unverified sessions from promoting, gate tiers by mastery standards + min 2 weeks / 4 exposures, expose real `/progression` API to `BodyForgeLevelBar` + Skill Tree UI, and run 52-week virtual athlete simulations. |
| **C4** | Exertion asked in two places (per-set RPE 6–10 and session RPE 1–10) | `BodyweightPage.jsx:262-263, 1402-1424, 1468-1499` captures **both** `setRpe` (`6..10` per set) and `overallRpe` (`1..10` per session), yet `bodyweight.service.js:476` feeds only `overallRPE` into `evaluateWorkoutAdaptation` and **ignores per-set RPE**! `AutomaticWorkoutPlayer.jsx:859-885` collects only `overallRpe` (`1..10`), and `PostWorkoutFeedbackModal.jsx:44-59, 274-295` prompts `overallRPE` a third time. | Incremental features layered per-set RPE, session RPE, and feedback modal independently without aligning progression consumption or UX friction. | Adopt clean two-tier exertion model: (1) Per-set = reps/seconds only (prefilled, editable); (2) Per-exercise = ONE 1–10 anchored effort rating + optional "form broke down" toggle after final set; (3) Per-session = ONE overall RPE prefilled by duration-weighted mean (`Foster load = RPE * minutes`), explained in UI help; migrate legacy logs. |
| **C5** | Opening exercise from Catalogue strands user (no back button / broken navigation) | `BodyweightPage.jsx:239-247` sets `selectedDetailExercise` when URL param `exerciseKey` is present, **but omits an `else { setSelectedDetailExercise(null); }` branch** — so Browser Back (`popstate`) to `/bodyweight/catalogue` leaves `ExerciseDetailModal` trapped open! Meanwhile, `BodyweightPage.jsx:1812-1822` passes `onOpenDetail` to `<ExerciseFigure compact />`, which `ExerciseFigure.jsx:12-21` **completely ignores**. Detail UI is a portal overlay (`z-50`) rather than a route restoring filters, scroll, search, or chain prev/next. | Manual desktop clicks on the modal's internal close button worked, masking broken Browser Back (`popstate`) and dead card thumbnail click handlers. | Make `/bodyweight/catalogue/:exerciseId` a true route view with contextual back button (`Back to Catalogue` / `Back to Weekly Split` / `Back to Workout`), working `Esc` & Browser Back, filter/sort/search/scroll/focus restoration, and chain Prev/Next stepping. |
| **C6** | No estimated duration, start/finish time, or live recalibration on rest changes | `AutomaticWorkoutPlayer.jsx:111-163, 578-590` computes a basic ETA (`Started X · Est. finish Y`), but **fails to use guaranteed set rests** (`setMeta.restSec || defaultRestSec`), runs only inside the voice player, and lacks a segment timeline. Manual Workout Chamber (`BodyweightPage.jsx:1237-1534`) has **zero ETA / finish time / recalibration**. `WeeklyProgramPlanner.jsx:234` & `BodyweightPage.jsx:968` show hardcoded static `targetDurationMin` (`30`/`45`/`15`). `PreWorkoutSetupModal.jsx:93` uses crude `totalSets * 2.2` without planned start time or `Africa/Lagos` / 12h–24h formatting. | Voice player added a partial live-clock banner while Manual Chamber, Pre-Workout modal, and Planner cards were left untouched. | Build deterministic shared duration engine (`sum(reps * tempo or hold) + rests + transitions * userCalibrationFactor`), timestamp-driven driftless live recalculation on `+15s` / Skip Rest with delta badge, planned start time + `Africa/Lagos` locale formatting, and Planner card badges. |

---

## 2. Complete Inventory & Exercise Mapping

### 2.1 Full 69-Exercise Inventory (Database Seeds, Registry, Media & Status)

*Source Counts Verified:* `seedExercises.js` (**37**), `newT3Exercises.js` (**32**), Union Total (**69**), `EXERCISE_REGISTRY` (**69**), `client/public/media/exercises/*` (**69** dirs, all contain `loop.mp4`, `poster.webp`, `start.webp`, `peak.webp`, `manifest.json`), `EXERCISE_SPECS` (**69**), legacy 2D `EXERCISE_ANIMATIONS` (**68** — missing `bench_seated_knee_tuck`). Also note `BodyweightPage.jsx:1732, 1745` falsely hardcodes `"36 Animated Rig Models"` / `"Search 36 exercises…"`.

| # | `id` | `displayName` | `pattern` | `muscle` | `tier` | `step` | `equipment` | Legacy 2D Asset (`exerciseAnimations.js`) | Current 3D Asset (`media/exercises/`) | Status (Post-R0 Audit) |
| :-: | :--- | :--- | :--- | :--- | :--- | :-: | :--- | :--- | :--- | :--- |
| 1 | `wall_pushup` | Wall Push-Up | `horizontal_push` | chest | `beginner` | 1 | `none` | Present (stick/SVG) | `wall_pushup/*` (`85 KB`) | **DEFECTIVE (R3 xxvi)** — inverted toes away from wall; replace with 2D |
| 2 | `incline_pushup` | Incline Push-Up (Counter / Bench) | `horizontal_push` | chest | `beginner` | 2 | `none` | Present | `incline_pushup/*` (`69 KB`) | Replace with 2D animated human (R3 follow-on batch) |
| 3 | `knee_pushup` | Knee Push-Up | `horizontal_push` | chest | `beginner` | 3 | `none` | Present | `knee_pushup/*` (`71 KB`) | Replace with 2D animated human (R3 follow-on batch) |
| 4 | `standard_pushup` | Standard Military Push-Up | `horizontal_push` | chest | `intermediate` | 4 | `none` | Present (also unsafe fallback target) | `standard_pushup/*` (`63 KB`) | Replace with 2D; remove fallback usage (R2/R3 follow-on) |
| 5 | `diamond_pushup` | Diamond Close-Grip Push-Up | `horizontal_push` | chest | `intermediate` | 5 | `none` | Present | `diamond_pushup/*` (`61 KB`) | **GOLDEN PAIR (R2)** — verify vs `pike_pushup` signature |
| 6 | `archer_pushup` | Archer Push-Up | `horizontal_push` | chest | `advanced` | 6 | `none` | Present | `archer_pushup/*` (`102 KB`) | Replace with 2D animated human (R3 follow-on batch) |
| 7 | `pseudo_planche_pushup` | Pseudo-Planche Push-Up | `horizontal_push` | chest | `advanced` | 7 | `none` | Present | `pseudo_planche_pushup/*` (`75 KB`) | Replace with 2D animated human (R3 follow-on batch) |
| 8 | `one_arm_pushup` | One-Arm Push-Up Progression | `horizontal_push` | chest | `elite` | 8 | `none` | Present | `one_arm_pushup/*` (`55 KB`) | Replace with 2D animated human (R3 follow-on batch) |
| 9 | `bench_dips` | Chair / Edge Dips | `triceps_chain` | triceps | `beginner` | 1 | `none` | Present | `bench_dips/*` (`93 KB`) | Replace with 2D animated human (R3 follow-on batch) |
| 10 | `bodyweight_triceps_extension` | Floor / Table Triceps Extension | `triceps_chain` | triceps | `intermediate` | 2 | `none` | Present | `bodyweight_triceps_extension/*` (`61 KB`) | **QUEUED R3 (xxxvii)** — replace with 2D |
| 11 | `tiger_bend_pushup` | Tiger Bend Push-Up | `triceps_chain` | triceps | `elite` | 3 | `none` | Present | `tiger_bend_pushup/*` (`74 KB`) | Replace with 2D animated human (R3 follow-on batch) |
| 12 | `pike_pushup` | Floor Pike Push-Up | `vertical_push` | shoulders | `beginner` | 1 | `none` | Present | `pike_pushup/*` (`62 KB`) | **GOLDEN PAIR (R2)** — hip angle `<= 100 deg` vs `diamond_pushup` |
| 13 | `elevated_pike_pushup` | Feet-Elevated Pike Push-Up | `vertical_push` | shoulders | `intermediate` | 2 | `none` | Present | `elevated_pike_pushup/*` (`105 KB`) | Replace with 2D animated human (R3 follow-on batch) |
| 14 | `wall_handstand_hold` | Wall Handstand Hold | `vertical_push` | shoulders | `advanced` | 3 | `none` | Present | `wall_handstand_hold/*` (`40 KB`) | **QUEUED R3 (xxx)** — replace with 2D isometric |
| 15 | `wall_handstand_pushup` | Wall Handstand Push-Up | `vertical_push` | shoulders | `elite` | 4 | `none` | Present | `wall_handstand_pushup/*` (`48 KB`) | **QUEUED R3 (xxxi)** — replace with 2D |
| 16 | `doorframe_row` | Doorframe Calisthenic Row | `horizontal_pull` | back | `beginner` | 1 | `none` | Present | `doorframe_row/*` (`99 KB`) | Replace with 2D animated human (R3 follow-on batch) |
| 17 | `prone_cobra` | Prone Cobra & Scapular Squeeze | `pull_chain` | back | `beginner` | 2 | `none` | Present | `prone_cobra/*` (`48 KB`) | **QUEUED R3 (xxii)** — replace with 2D |
| 18 | `floor_lat_pulldown` | Floor Prone Lat Slide | `pull_chain` | back | `intermediate` | 3 | `none` | Present | `floor_lat_pulldown/*` (`49 KB`) | **QUEUED R3 (xxiii)** — replace with 2D |
| 19 | `table_inverted_row` | Table Inverted Row (Under Sturdy Table) | `horizontal_pull` | back | `intermediate` | 3 | `optional` | Present | `table_inverted_row/*` (`88 KB`) | **QUEUED R3 (xxiv)** — verify vs `supinated_inverted_row_elevated` |
| 20 | `towel_door_row` | Towel-in-Door Horizontal Row | `horizontal_pull` | back | `advanced` | 2 | `optional` | Present | `towel_door_row/*` (`84 KB`) | **QUEUED R3 (xxv)** — replace with 2D |
| 21 | `doorframe_biceps_curl` | Bodyweight Doorframe Biceps Curl | `biceps_chain` | biceps | `beginner` | 1 | `none` | Present | `doorframe_biceps_curl/*` (`76 KB`) | **QUEUED R3 (i)** — replace with 2D |
| 22 | `towel_isometric_curl` | Towel Maximal Biceps Isometric | `biceps_chain` | biceps | `intermediate` | 4 | `optional` | Present | `towel_isometric_curl/*` (`50 KB`) | **QUEUED R3 (iv)** — replace with 2D isometric |
| 23 | `deadbug` | Deadbug Spinal Neutral | `anterior_core` | abs | `beginner` | 2 | `none` | Present | `deadbug/*` (`56 KB`) | **QUEUED R3 (xii)** — replace with 2D |
| 24 | `bench_seated_knee_tuck` | Seated Bench Knee Tuck (In-and-Outs) | `anterior_core` | abs | `beginner` | 3 | `optional` | **MISSING in 2D config** | `bench_seated_knee_tuck/*` (`75 KB`) | **QUEUED R3 (xiii)** — missing 2D entry; add in 2D SVG |
| 25 | `plank_hold` | Rigid Forearm Plank Hold | `anterior_core` | abs | `beginner` | 1 | `none` | Present | `plank_hold/*` (`44 KB`) | **QUEUED R3 (xiv)** — replace with 2D isometric |
| 26 | `lying_leg_raise` | Lying Leg Raise with Hip Lift | `anterior_core` | abs | `intermediate` | 4 | `none` | Present | `lying_leg_raise/*` (`101 KB`) | **GOLDEN & R3 (xv)** — user screenshot shows broken leg angle/curling |
| 27 | `hollow_body_hold` | Gymnastic Hollow Body Hold | `anterior_core` | abs | `intermediate` | 5 | `none` | Present | `hollow_body_hold/*` (`106 KB`) | **GOLDEN EXAMPLE (R2)** — screenshot shows distorted supine/hands-behind-head |
| 28 | `lsit_floor` | Floor L-Sit Progression | `anterior_core` | abs | `advanced` | 6 | `none` | Present | `lsit_floor/*` (`64 KB`) | **GOLDEN EXAMPLE (R2)** — convert to true L-sit ladder |
| 29 | `dragon_flag_negatives` | Dragon Flag Negatives | `anterior_core` | abs | `elite` | 7 | `optional` | Present | `dragon_flag_negatives/*` (`166 KB`) | Replace with 2D animated human (R3 follow-on batch) |
| 30 | `bodyweight_squat` | Deep Bodyweight Squat | `squat_single_leg` | legs | `beginner` | 1 | `none` | Present | `bodyweight_squat/*` (`94 KB`) | Replace with 2D animated human (R3 follow-on batch) |
| 31 | `bulgarian_split_squat` | Bulgarian Split Squat (Rear Foot Elevated) | `squat_single_leg` | legs | `intermediate` | 3 | `none` | Present | `bulgarian_split_squat/*` (`97 KB`) | **DEFECTIVE GOLDEN & R3 (xxxvi)** — screenshot & bake show bench clipping legs/foot |
| 32 | `cossack_squat` | Cossack Squat (Frontal Plane) | `squat_chain` | legs | `intermediate` | 3 | `none` | Present | `cossack_squat/*` (`96 KB`) | Replace with 2D animated human (front view recommended) |
| 33 | `glute_bridge` | Glute Bridge with 2-Second Squeeze | `hinge_glute` | glutes | `beginner` | 1 | `none` | Present | `glute_bridge/*` (`70 KB`) | Separate exercise from `glute_march` (confirm R3 xvii mapping) |
| 34 | `single_leg_glute_bridge` | Single-Leg Elevated Glute Bridge | `hinge_glute` | glutes | `intermediate` | 3 | `none` | Present | `single_leg_glute_bridge/*` (`75 KB`) | Replace with 2D animated human (R3 follow-on batch) |
| 35 | `pistol_squat_progression` | Pistol Squat (Single-Leg Full Squat) | `squat_single_leg` | legs | `elite` | 5 | `none` | Present | `pistol_squat_progression/*` (`98 KB`) | Replace with 2D animated human (R3 follow-on batch) |
| 36 | `mountain_climbers` | Pacing Mountain Climbers | `conditioning_chain` | conditioning | `beginner` | 1 | `none` | Present | `mountain_climbers/*` (`81 KB`) | **GOLDEN & R3 (x)** — screenshot shows lounging non-plank figure |
| 37 | `burpee_no_pushup` | Calisthenic Burpee (Chest to Floor) | `conditioning_chain` | conditioning | `intermediate` | 2 | `none` | Present | `burpee_no_pushup/*` (`105 KB`) | **QUEUED R3 (xi)** — multi-phase + flight phase |
| 38 | `scapular_pushup` | Scapular Push-Up (Protraction / Retraction) | `shoulders_chain` | shoulders | `beginner` | 1 | `none` | Present | `scapular_pushup/*` (`49 KB`) | **QUEUED R3 (xxvii)** — locked elbows, scapular glide |
| 39 | `scapular_wall_slides` | Scapular Wall Slides (Goalpost to Overhead Y) | `shoulders_chain` | shoulders | `beginner` | 2 | `none` | Present | `scapular_wall_slides/*` (`52 KB`) | Replace with 2D animated human (R3 follow-on batch) |
| 40 | `arm_circles_warmup` | Calisthenic Dynamic Arm Circles | `shoulders_stability_chain` | shoulders | `beginner` | 1 | `none` | Present | `arm_circles_warmup/*` (`72 KB`) | **QUEUED R3 (xxxiv)** — replace with 2D |
| 41 | `plank_shoulder_taps` | Alternating Plank Shoulder Taps | `shoulders_stability_chain` | shoulders | `intermediate` | 2 | `none` | Present | `plank_shoulder_taps/*` (`82 KB`) | Replace with 2D animated human (R3 follow-on batch) |
| 42 | `prone_ytw_raises` | Prone Floor Y-T-W Scapular Raises | `shoulders_stability_chain` | shoulders | `intermediate` | 3 | `none` | Present | `prone_ytw_raises/*` (`35 KB`) | **QUEUED R3 (xxxv)** — replace with 2D |
| 43 | `dive_bomber_pushup` | Dive-Bomber Dynamic Arc Push-Up | `shoulders_stability_chain` | shoulders | `intermediate` | 4 | `none` | Present | `dive_bomber_pushup/*` (`131 KB`) | Replace with 2D animated human (R3 follow-on batch) |
| 44 | `wall_walks` | Chest-to-Wall Handstand Walk | `shoulders_chain` | shoulders | `advanced` | 5 | `none` | Present | `wall_walks/*` (`83 KB`) | **QUEUED R3 (xxviii)** — chest facing wall |
| 45 | `decline_pike_pushup` | Chair Decline Pike Push-Up (Steep Angle) | `shoulders_chain` | shoulders | `advanced` | 6 | `optional` | Present | `decline_pike_pushup/*` (`79 KB`) | **QUEUED R3 (xxix)** — upright chair, hips high |
| 46 | `handstand_shoulder_taps` | Wall Handstand Alternating Shoulder Taps | `shoulders_chain` | shoulders | `elite` | 9 | `none` | Present | `handstand_shoulder_taps/*` (`58 KB`) | **QUEUED R3 (xxxii)** — replace with 2D |
| 47 | `pseudo_planche_lean_hold` | Pseudo-Planche Isometric Lean | `shoulders_stability_chain` | shoulders | `elite` | 5 | `none` | Present | `pseudo_planche_lean_hold/*` (`73 KB`) | Replace with 2D animated human (R3 follow-on batch) |
| 48 | `freestanding_handstand_hold` | Freestanding Handstand Balance Hold | `vertical_push` | shoulders | `elite` | 5 | `none` | Present | `freestanding_handstand_hold/*` (`43 KB`) | **QUEUED R3 (xxxiii)** — balance micro-corrections |
| 49 | `frog_pumps` | Supine High-Rep Frog Pumps | `hinge_glute` | glutes | `beginner` | 2 | `none` | Present | `frog_pumps/*` (`72 KB`) | **QUEUED R3 (xvi)** — replace with 2D |
| 50 | `glute_march` | Alternating Glute Bridge March | `glutes_chain` | glutes | `beginner` | 3 | `none` | Present | `glute_march/*` (`96 KB`) | **QUEUED R3 (xvii)** — alternating knee march |
| 51 | `donkey_kicks` | Quadruped Donkey Kicks | `glutes_unilateral_chain` | glutes | `beginner` | 1 | `none` | Present | `donkey_kicks/*` (`38 KB`) | **QUEUED R3 (xix)** — replace with 2D |
| 52 | `fire_hydrants` | Quadruped Lateral Fire Hydrants | `glutes_unilateral_chain` | glutes | `intermediate` | 2 | `none` | Present | `fire_hydrants/*` (`41 KB`) | **QUEUED R3 (xx)** — neutral spine/pelvis |
| 53 | `side_lying_leg_raise` | Side-Lying Leg Raise with Toe-Down | `glutes_unilateral_chain` | glutes | `intermediate` | 3 | `none` | Present | `side_lying_leg_raise/*` (`66 KB`) | Replace with 2D animated human (R3 follow-on batch) |
| 54 | `reverse_lunge` | Strict Bodyweight Reverse Lunge | `squat_single_leg` | glutes | `intermediate` | 2 | `none` | Present | `reverse_lunge/*` (`83 KB`) | Replace with 2D animated human (R3 follow-on batch) |
| 55 | `curtsy_lunge` | Dynamic Curtsy Lunge (Rotational Hip Stability) | `glutes_unilateral_chain` | glutes | `advanced` | 5 | `none` | Present | `curtsy_lunge/*` (`77 KB`) | Replace with 2D animated human (R3 follow-on batch) |
| 56 | `elevated_hip_thrust` | Sofa / Bench Elevated Hip Thrust | `hinge_glute` | glutes | `advanced` | 4 | `improvised` | Present | `elevated_hip_thrust/*` (`82 KB`) | **QUEUED R3 (xviii)** — upper back on bench edge |
| 57 | `single_leg_rdl` | Bodyweight Single-Leg Romanian Deadlift | `hinge_glute` | glutes | `advanced` | 5 | `none` | Present | `single_leg_rdl/*` (`73 KB`) | Replace with 2D animated human (R3 follow-on batch) |
| 58 | `step_ups_explosive` | Explosive Single-Leg Step-Up Drive | `squat_single_leg` | glutes | `elite` | 4 | `improvised` | Present | `step_ups_explosive/*` (`103 KB`) | Replace with 2D animated human (R3 follow-on batch) |
| 59 | `skater_jumps` | Lateral Plyometric Skater Jumps | `glutes_unilateral_chain` | glutes | `elite` | 7 | `none` | Present | `skater_jumps/*` (`95 KB`) | **QUEUED R3 (xxi)** — front view + flight phase |
| 60 | `seated_towel_hammer_curl` | Seated Foot-Looped Towel Hammer Curl | `biceps_chain` | biceps | `beginner` | 2 | `optional` | Present | `seated_towel_hammer_curl/*` (`77 KB`) | **QUEUED R3 (ii)** — foot loop + taut towel |
| 61 | `doorframe_row_curl` | Doorframe Isometric Arm Flexion | `vertical_pull` | biceps | `beginner` | 1 | `none` | Present | `doorframe_row_curl/*` (`87 KB`) | **QUEUED R3 (iii)** — doorframe anchor + isometric |
| 62 | `table_underhand_curl` | Sturdy Table Underhand Biceps Curl | `biceps_chain` | biceps | `intermediate` | 6 | `improvised` | Present | `table_underhand_curl/*` (`86 KB`) | **QUEUED R3 (vi)** — underhand table grip |
| 63 | `close_grip_table_row` | Close-Grip Inverted Table Row | `biceps_pull_chain` | biceps | `intermediate` | 1 | `improvised` | Present | `close_grip_table_row/*` (`86 KB`) | **QUEUED R3 (viii)** — table anchor + close grip |
| 64 | `backpack_biceps_curl` | Loaded Backpack Concentric Biceps Curl | `biceps_chain` | biceps | `intermediate` | 5 | `improvised` | Present | `backpack_biceps_curl/*` (`59 KB`) | **QUEUED R3 (v)** — backpack handle grip |
| 65 | `slow_eccentric_table_curl` | 5-Second Slow Eccentric Inverted Curl | `biceps_chain` | biceps | `advanced` | 7 | `improvised` | Present | `slow_eccentric_table_curl/*` (`84 KB`) | **QUEUED R3 (vii)** — 5s eccentric tempo curve |
| 66 | `towel_door_hammer_row` | Towel-in-Door Neutral Grip Arm Curl | `biceps_pull_chain` | biceps | `advanced` | 2 | `optional` | Present | `towel_door_hammer_row/*` (`85 KB`) | **QUEUED R3 (ix)** — neutral grip + door towel |
| 67 | `supinated_inverted_row_elevated` | Feet-Elevated Underhand Table Row | `horizontal_pull` | biceps | `advanced` | 4 | `improvised` | Present | `supinated_inverted_row_elevated/*` (`77 KB`) | Separate from `table_inverted_row` (flag in R3 xxiv check) |
| 68 | `chinup_negatives` | Eccentric Chin-Up Negatives (5-8s Descent) | `vertical_pull` | biceps | `elite` | 2 | `optional` | Present | `chinup_negatives/*` (`181 KB`) | Replace with 2D animated human (R3 follow-on batch) |
| 69 | `chin_up_strict` | Strict Bodyweight Supinated Chin-Up | `vertical_pull` | biceps | `elite` | 3 | `optional` | Present | `chin_up_strict/*` (`105 KB`) | Replace with 2D animated human (R3 follow-on batch) |

---

### 2.2 Visual Assets, Renderers & Consumer Map

| Category | Path / Component | Role & State Observed |
| :--- | :--- | :--- |
| **Pre-baked 3D Media** | `client/public/media/exercises/<id>/` (69 folders) | Contains Three.js baked `loop.mp4`, `poster.webp`, `start.webp`, `peak.webp`, `manifest.json` (plus `quarter.webp` / `three_quarter.webp` in newer builds). To be removed in R2/R3 and replaced by 2D specs. |
| **Offline 3D Baker** | `tools/exercise-studio/{exerciseSpecs.js, athleteRig.js, validators.js, extraProps.js, acceptanceProfiles.js, anatomy.js}` | Three.js offline baker that produced broken `wall_pushup` & `bulgarian_split_squat` poses due to missing transformed prop-AABB bounds and missing foot heading checks. |
| **Primary Figure Wrapper** | `client/src/components/ExerciseFigure.jsx` | Renders `<video>` via `globalVideoManager` (compact) or `ExerciseVideoStage` (full); drops `onOpenDetail` prop, drops `width`/`height` in full view, omits `setManifest(null)` reset on `key` change. |
| **Detail Stage Renderer** | `client/src/components/exercise/ExerciseVideoStage.jsx` | `aspect-square max-w-[540px]` stage with `"3D"` badge, static fallback stills under `prefers-reduced-motion` / `saveData`, and silent `.play().catch(() => {})`. |
| **Concurrency Throttler** | `client/src/utils/videoConcurrency.js` | `VideoConcurrencyManager(6)` pauses catalogue videos past 6 simultaneous elements via `IntersectionObserver`. |
| **Legacy 2D Stick SVG** | `client/src/components/ExerciseAnimator.jsx` + `client/src/config/exerciseAnimations.js` | `Figure2DSVG` stick/capsule SVG (`68` entries, missing `bench_seated_knee_tuck`), silently defaults missing keys to `standard_pushup`, currently only imported by `PoseEditorPage.jsx:25`. |
| **Legacy CSS Viewer** | `client/src/components/ExerciseMotionViewer.jsx` | Unused legacy viewer with substring matcher (`pike` / `diamond_pushup`) and `fixed inset-4 z-50` overlay. |
| **Consumer — Catalogue** | `client/src/pages/BodyweightPage.jsx:1732-1870` | Hardcodes `"36 Animated Rig Models"`, passes unwired `onOpenDetail` to `ExerciseFigure`. |
| **Consumer — Exercise Detail** | `client/src/components/ExerciseDetailModal.jsx` + `BodyweightPage.jsx:239-247` | Modal overlay missing `else setSelectedDetailExercise(null)` on URL clearing and missing `setManifest(null)` on `exKey` change. |
| **Consumer — Manual Chamber** | `client/src/pages/BodyweightPage.jsx:1237-1534` | Fixed-height container without `overflow-hidden`, dual RPE controls, no ETA. |
| **Consumer — Voice Player** | `client/src/components/workout/AutomaticWorkoutPlayer.jsx` | Missing Skip Rest, stale closure transition bug (`400-407`), no per-exercise effort, silent `'yes'` survey defaults. |
| **Consumer — Swapper** | `client/src/components/ExerciseSwapModal.jsx` | Renders `ExerciseFigure` compact previews in alternative-exercise drawer. |
| **Consumer — Weekly Planner** | `client/src/components/program/WeeklyProgramPlanner.jsx` | Text-only workout day cards with static `targetDurationMin`; no visual thumbnail or detail navigation link. |
| **Consumer — Pose Editor** | `client/src/pages/PoseEditorPage.jsx` | Internal studio debug view (`ExerciseAnimator` / `Figure2DSVG`). |

---

### 2.3 Confirmation Table: 37 User-Listed Exercises (`i`–`xxxvii`) -> Exact IDs

> [!IMPORTANT]
> Please review entries **xvii** and **xxiv** below for confirmation before R3 begins:
> - **xvii** ("`Glute Bridge alternating glute bridge Ma...`") appears to combine the prefix of `glute_bridge` (*Glute Bridge with 2-Second Squeeze*) and `glute_march` (*Alternating Glute Bridge March*). Should **xvii** map strictly to `glute_march` (and cover `glute_bridge` in the follow-on glute batch), or repair both together?
> - **xxiv** ("`Table inverted row ...`") maps cleanly to `table_inverted_row` (*Table Inverted Row (Under Sturdy Table)*), while `supinated_inverted_row_elevated` (*Feet-Elevated Underhand Table Row*) is a separate advanced variant.

| # | User Truncated Name (`R3`) | Mapped `exerciseId` | Exact `displayName` in Catalogue | Mapping Confidence & Notes |
| :-: | :--- | :--- | :--- | :--- |
| `i` | `bodyweight doorframe biceps...` | `doorframe_biceps_curl` | Bodyweight Doorframe Biceps Curl | Exact match |
| `ii` | `Seated foot-looped Towel ha...` | `seated_towel_hammer_curl` | Seated Foot-Looped Towel Hammer Curl | Exact match |
| `iii` | `Doorframe Isometric Arm fle...` | `doorframe_row_curl` | Doorframe Isometric Arm Flexion | Exact match |
| `iv` | `Towel maximal Biceps Isomet...` | `towel_isometric_curl` | Towel Maximal Biceps Isometric | Exact match |
| `v` | `Loaded backpack Concentric...` | `backpack_biceps_curl` | Loaded Backpack Concentric Biceps Curl | Exact match |
| `vi` | `Sturdy Table underhand Bicep...` | `table_underhand_curl` | Sturdy Table Underhand Biceps Curl | Exact match |
| `vii` | `5-Second Slow Eccentric Inv...` | `slow_eccentric_table_curl` | 5-Second Slow Eccentric Inverted Curl | Exact match |
| `viii` | `Close-grip inverted Table r...` | `close_grip_table_row` | Close-Grip Inverted Table Row | Exact match |
| `ix` | `Towel in door neutral grip...` | `towel_door_hammer_row` | Towel-in-Door Neutral Grip Arm Curl | Exact match |
| `x` | `Pacing mountain climbers` | `mountain_climbers` | Pacing Mountain Climbers | Exact match (also R2 Golden Example) |
| `xi` | `Calisthenic Burpees` | `burpee_no_pushup` | Calisthenic Burpee (Chest to Floor) | Exact match |
| `xii` | `Deadbug Spinal neutral...` | `deadbug` | Deadbug Spinal Neutral | Exact match |
| `xiii` | `Seated bench Knee Tuck...` | `bench_seated_knee_tuck` | Seated Bench Knee Tuck (In-and-Outs) | Exact match (also missing legacy 2D config) |
| `xiv` | `Rigid Forearm plank Hold...` | `plank_hold` | Rigid Forearm Plank Hold | Exact match |
| `xv` | `Lying leg raise with hip lift` | `lying_leg_raise` | Lying Leg Raise with Hip Lift | Exact match (also R2 Golden Example) |
| `xvi` | `Supine high-rep frog pumps` | `frog_pumps` | Supine High-Rep Frog Pumps | Exact match |
| `xvii` | `Glute Bridge alternating glute bridge Ma...` | `glute_march` *(confirm vs `glute_bridge`)* | Alternating Glute Bridge March *(vs Glute Bridge with 2-Second Squeeze)* | **Confirm ambiguity:** prefix matches both `glute_bridge` & `glute_march` |
| `xviii` | `Sofa/Bench elevated hip thrust` | `elevated_hip_thrust` | Sofa / Bench Elevated Hip Thrust | Exact match |
| `xix` | `Quadruped Donkey Kicks` | `donkey_kicks` | Quadruped Donkey Kicks | Exact match |
| `xx` | `Quadruped lateral fire hydrant` | `fire_hydrants` | Quadruped Lateral Fire Hydrants | Exact match |
| `xxi` | `Lateral plyometric Skater Jump` | `skater_jumps` | Lateral Plyometric Skater Jumps | Exact match |
| `xxii` | `Prone Cobra and Scapular Squ...` | `prone_cobra` | Prone Cobra & Scapular Squeeze | Exact match |
| `xxiii` | `Floor prone lat slide` | `floor_lat_pulldown` | Floor Prone Lat Slide | Exact match |
| `xxiv` | `Table inverted row ...` | `table_inverted_row` *(check `supinated_inverted_row_elevated`)* | Table Inverted Row (Under Sturdy Table) | Exact match (`supinated_inverted_row_elevated` also checked in pull family) |
| `xxv` | `Towel-in-Door horizontal...` | `towel_door_row` | Towel-in-Door Horizontal Row | Exact match |
| `xxvi` | `Wall push up (toes are inverted)` | `wall_pushup` | Wall Push-Up | Exact match (inverted-toe defect visually verified) |
| `xxvii` | `Scapular push up` | `scapular_pushup` | Scapular Push-Up (Protraction / Retraction) | Exact match |
| `xxviii` | `Chest to wall handstand walk...` | `wall_walks` | Chest-to-Wall Handstand Walk | Exact match |
| `xxix` | `Chair decline pike push up` | `decline_pike_pushup` | Chair Decline Pike Push-Up (Steep Angle) | Exact match |
| `xxx` | `Wall handstand hold` | `wall_handstand_hold` | Wall Handstand Hold | Exact match |
| `xxxi` | `Wall handstand push up` | `wall_handstand_pushup` | Wall Handstand Push-Up | Exact match |
| `xxxii` | `Wall handstand alternating...` | `handstand_shoulder_taps` | Wall Handstand Alternating Shoulder Taps | Exact match |
| `xxxiii` | `Freestanding handstand Bala...` | `freestanding_handstand_hold` | Freestanding Handstand Balance Hold | Exact match |
| `xxxiv` | `Calisthenic Dynamic Arm Cir...` | `arm_circles_warmup` | Calisthenic Dynamic Arm Circles | Exact match |
| `xxxv` | `Prone floor Y-T-W Scapular...` | `prone_ytw_raises` | Prone Floor Y-T-W Scapular Raises | Exact match |
| `xxxvi` | `Bulgarian Split Squat (chair inverted)` | `bulgarian_split_squat` | Bulgarian Split Squat (Rear Foot Elevated) | Exact match (bench clipping & R2 Golden Example) |
| `xxxvii` | `Floor / Table Triceps extension` | `bodyweight_triceps_extension` | Floor / Table Triceps Extension | Exact match |

---

## 3. Progression Logic Audit (`C3`)

### 3.1 Findings: Fake UI Data, Dead Engine, and Disconnected Mutation Paths

1. **Frontend Level Bar is Fake:** `BodyweightPage.jsx:786` renders `<BodyForgeLevelBar />` with no `ratingData` prop. Inside `client/src/components/BodyForgeLevelBar.jsx:9-24`, default state falls back to a **hardcoded static object**:
   `{ overallLevel: 3, tier: 'Crucible Athlete', rating: 1240, totalXp: 860, progressPercent: 65, breakdown: { horizontal_push: 4, ... } }`.
2. **Written Ladder Engine is Dead Code:** `server/src/services/progressionEngine.service.js` (`ProgressionEngine`) and `server/src/config/movementLadders.js` (7 ladders) are **never imported anywhere** in `server/src/` controllers, routes, or services. Passing tests in `server/test/progressionSimulation.test.js` only exercise this orphaned module.
3. **What Actually Runs in Production (Split & Shallow):**
   - **Path A (`bodyweight.service.js` + `BodyweightState.js`):** Tracks an integer `level` (`1..4`: `1=beginner, 2=intermediate, 3=advanced, 4=elite` at `BodyweightState.js:29-35`, `bodyweight.service.js:164, 318`). `evaluateWorkoutAdaptation` (`310-382`) promotes `level + 1` per muscle group simply after `3` consecutive sessions where `allTargetsHit && overallRPE <= 8`. It **ignores per-set RPE** (`476`), ignores prerequisite DAGs, enforces no minimum exposure weeks, and **accepts unverified follow-along voice sessions** where `AutomaticWorkoutPlayer.jsx:504-543` pre-defaults every exercise to `'yes'` (`79`) and stamps `overallRpe` onto every set!
   - **Path B (`programGenerator.service.js:169-192, 339-550`):** Weekly Split generation runs `Exercise.find({ muscleGroups: day.muscleGroup, tier: currentTier })` and slices the top 3; buckets with fewer than target exercises fall back across tiers. `applyPostWorkoutFeedback` swaps individual exercises inside `program.schedule` after `2x 'too_easy'` without syncing `BodyweightState.level`, while `recordWorkoutSession` mutates `BodyweightState.level` without updating `program.schedule`.
4. **Are Elite Exercises Reachable?** Technically `level = 4` (`elite`) can be reached quickly by clicking through 3 unverified hands-free sessions at `overallRPE <= 8` (`9` days or even fewer), bypassing intermediate/advanced motor prerequisites completely — or blocked unpredictably when a muscle bucket lacks matching tier entries or `program.schedule` falls out of sync with `BodyweightState`.

### 3.2 Progression Architecture vs Dead Code Flowchart

```mermaid
flowchart TD
    UI["BodyweightPage.jsx (line 786)"] -->|No ratingData prop| Bar["BodyForgeLevelBar.jsx (Hardcoded Level 3, 1240 Rating)"]
    Voice["AutomaticWorkoutPlayer.jsx (Unverified 'yes' defaults)"] -->|submitSession| API["bodyweight.controller.js -> recordWorkoutSession"]
    Manual["Manual Workout Chamber (Dual RPE)"] -->|submitSession| API
    API -->|Ignores set.rpe| Adapt["bodyweight.service.js (evaluateWorkoutAdaptation)"]
    Adapt -->|3x allTargetsHit & overallRPE <= 8| State["BodyweightState (level 1..4 per muscle)"]
    Feedback["PostWorkoutFeedbackModal.jsx"] -->|2x too_easy| ProgSwap["programGenerator.service.js (Mutates program.schedule only)"]
    State -.->|Not synced with swaps| ProgSwap
    Orphan1["progressionEngine.service.js (DEAD CODE)"] -.->|Never imported in runtime| SimTest["progressionSimulation.test.js (Isolated unit test)"]
    Orphan2["movementLadders.js (DEAD CODE)"] -.->|Never imported in runtime| Orphan1
```

### 3.3 Verdict
**FAIL.** The user-visible level bar displays fake mock data; the structured 7-ladder engine is completely disconnected dead code; and the live backend runs two uncoordinated heuristics that ignore per-exercise effort, allow unverified follow-along clicks to trigger promotions, and lack audit trails (`ProgressionEvent`) or prerequisite DAG enforcement.

---

## 4. Chess Lab Bot Strength & Side-Pick Trace (`N5`, `N6`)

### 4.1 Verified Engine Build & Browser Isolation Layer
- **Package & Worker Assets:** `client/package.json` depends on `"stockfish.js": "^10.0.2"` (Emscripten/ddugovic classic non-NNUE build). `client/src/hooks/useStockfish.js:76` spawns `new Worker('/stockfish/stockfish.js')` backed by:
  - `client/public/stockfish/stockfish.js` (`1,579,948` bytes)
  - `client/public/stockfish/stockfish.wasm` (`558,861` bytes)
  - `client/public/stockfish/stockfish.wasm.js` (`96,597` bytes)
- **Threading / Cross-Origin Isolation:** Neither `client/vite.config.js:1-15` nor `server/src/app.js:1-81` sets `Cross-Origin-Opener-Policy: same-origin` or `Cross-Origin-Embedder-Policy: require-corp`, preventing multi-threaded WASM (`SharedArrayBuffer`) if upgrading to Stockfish NNUE multi-thread builds.

### 4.2 Verified UCI Option Failures & Strength Limiter Model

Inspecting `stockfish.wasm` directly proved the following UCI option availability:
- `Skill Level`: **SUPPORTED (`true`)**
- `UCI_LimitStrength`: **UNSUPPORTED (`false`)**
- `UCI_Elo`: **UNSUPPORTED (`false`)**

Yet `client/src/config/chessEngineConfig.js` and `client/src/hooks/useStockfish.js` behave as follows:

| Ladder Band | Configured Settings (`chessEngineConfig.js`) | Actual Engine Effect (`useStockfish.js`) | Result vs Target Strength |
| :--- | :--- | :--- | :--- |
| **Levels 1–9** (`lines 28-36`) | `skillLevel: 0..5`, `depthCap: 1..5`, `movetimeCap: 200..700ms`, plus Levels 1–7 `blunderRate: 0.35 -> 0.04` | Before querying Stockfish (`useStockfish.js:163-176`), if `Math.random() < cfg.blunderRate`, picks a **uniformly random legal move** from `chess.js` legal moves (`legalMoves[Math.floor(Math.random() * legalMoves.length)]`). At Level 1 (~"400"), 35% of turns are random legal moves (moving queens onto en-prise squares or shuffling corner rooks) stacked on 1-ply depth + `Skill Level 0`. | **Severely sub-400:** Unhuman garbage blunders instead of recognizable ~400 human tactical misses; zero challenge. |
| **Levels 10–20** (`lines 37-47`) | `uciElo: 1320..2400`, `depthCap`, `movetimeCap` | `useStockfish.js:55-58, 139-142` sends `setoption name UCI_LimitStrength value true` and `setoption name UCI_Elo value <N>` — **both silently ignored** by Stockfish 10 WASM (`No such option:`), causing upper bots to collapse to uncapped or poorly differentiated `Skill Level 20` bounded only by movetime/depth. | **Uncalibrated upper ladder:** Intended `1320..2400` curve does not execute on the shipped WASM binary. |

### 4.3 Side Picker (`N5`) & Calibration Evidence Trace
- **Side Picker:** `ChessPage.jsx:150` uses `useState('white')`; `ChessPage.jsx:1467-1477` maps `{['white', 'black'].map(...)}`. No `'random'` mode, no color-draw animation/reveal, no "Alternate on rematch" option.
- **Calibration Evidence:** Only `server/test/engineCalibration.test.js:1-95` exists, validating array length (`20` entries) and numeric field bounds in `chessEngineConfig.js`. **Zero round-robin engine matches**, zero `UCI_Elo` anchor tests, and no `botCalibration.json` file exist anywhere in the repo.

---

## 5. Proposed Recovery Architecture (`R1–R7`), Test Strategy & Open Questions

### 5.1 Phase Architecture Roadmap (`R1–R7`)

| Phase | Core Architectural Changes | Primary Targets |
| :--- | :--- | :--- |
| **R1 — UI Fixes (`N1, N2, C4, C5`)** | 1. CSS Grid bounded media stage (`aspect-ratio`, `overflow-hidden`, `contain: layout paint`) replacing overflowing/fixed viewer styles.<br>2. Add `Skip rest` button jumping to `10s` `Next: {ex}` setup countdown, minimum-rest `10s` floor, `restSkipped` logging.<br>3. Two-tier exertion UX: sets = reps/sec only; final-set non-blocking quick-log bar (1–10 anchored + form-broke-down flag); end-of-session mean-prefilled RPE + Foster load (`RPE * min`) + Quick/Detailed mode setting + legacy migration.<br>4. Convert `/bodyweight/catalogue/:exerciseId` to route view with contextual Back (`Catalogue` / `Weekly Split` / `Workout`), `Esc` & Browser Back state restoration, and prev/next ladder buttons. | `BodyweightPage.jsx`, `ExerciseFigure.jsx`, `ExerciseDetailModal.jsx`, `AutomaticWorkoutPlayer.jsx`, `PostWorkoutFeedbackModal.jsx`, `workoutVoiceConfig.js`, `BodyweightSession` schema |
| **R2 — Identity SSOT & 2D Human Standard (`N3, C1, C2`)** | 1. Immutable `id`-keyed SSOT record consumed directly at render/speak time; delete substring matching & fallback animation defaults; remove synchronous stale-closure bug in `AutomaticWorkoutPlayer.jsx:400-407`; missing asset fails CI & renders `"Animation in production"`.<br>2. Delete 3D Three.js baker assets & `VideoConcurrencyManager`; implement Drillis & Contini proportioned 2D illustrated human SVG rig (torso/shorts/top, tapered limbs, near/far depth layers, theme-aware shading, canonical props) + FK + 2-bone IK + `requestAnimationFrame` scheduler + `IntersectionObserver`.<br>3. Kinematic & collision validators in CI + `/dev/animation-qa` + `ANIMATION_QA.json` (0–5 rubric `>= 4` every axis) + signed movement assertions + **6 Golden Examples** (`mountain_climbers`, `hollow_body_hold`, `lsit_floor`, `lying_leg_raise`, `bulgarian_split_squat`, `pike_pushup` vs `diamond_pushup`). | `client/src/config/exerciseRegistry.js`, new `client/src/animation2d/*`, `PoseEditorPage.jsx`, `/dev/animation-qa`, `AutomaticWorkoutPlayer.jsx` |
| **R3 — All 37 Models + Catalogue Completion (`N4`)** | Author parametric `MovementSpec` families for `i`–`xxxvii` in required order (improvised pulling/biceps -> core/conditioning -> glutes -> back/shoulders -> legs -> triceps), self-judge every keyframe & filmstrip (`ANIMATION_COVERAGE.md`), then complete remaining 32 exercises for 100% coverage (`69/69`). | `client/src/animation2d/specs/*`, `ANIMATION_COVERAGE.md`, `ANIMATION_QA.json` |
| **R4 — DAG Progression Engine & Real Level Bar (`C3`)** | Replace dual heuristics & hardcoded UI with unified backend DAG across patterns reaching elite skills (`one_arm_pushup`, `wall_handstand_pushup`, `freestanding_handstand_hold`, `pistol_squat_progression`, `dragon_flag_negatives`, etc.): acyclic/reachability CI test, mastery standards (`e.g., 3x12 @ RPE <= 8` across 2 sessions), `>= 2 wks` & `>= 4 exposures` gate, 10% weekly cap, week-4 deload, unverified sessions excluded, `ProgressionEvent` ledger, real `BodyForgeLevelBar` + per-pattern ladder + Skill Tree lock/prerequisite UI + `SIMULATION_REPORT.md` (52-week virtual athletes). | `progressionEngine.service.js`, `movementLadders.js`, `bodyweight.service.js`, `programGenerator.service.js`, `BodyweightState.js`, `BodyForgeLevelBar.jsx` |
| **R5 — Duration & Live End Time (`C6`)** | Shared timeline calculator (`reps * tempo or hold + rests + transitions * bounded calibrationFactor`), user-configurable start time (`Africa/Lagos`, 12h/24h locale), timestamp-based zero-drift live clock with instant `+15s` / `Skip rest` delta pill, segment timeline, and Weekly Planner card durations. | Shared duration helper, `PreWorkoutSetupModal.jsx`, `AutomaticWorkoutPlayer.jsx`, `BodyweightPage.jsx`, `WeeklyProgramPlanner.jsx` |
| **R6 — Chess Lab Side Pick & Human-Like Ladder (`N5, N6`)** | 1. Side picker: White / Black / Random (dice + reveal + persisted pref + Alternate on rematch).<br>2. Upgrade WASM engine to latest **Stockfish NNUE WASM** (verify `UCI_LimitStrength` & `UCI_Elo` binary support; evaluate COOP/COEP multi-threading compatibility); replace uniform random blunders with MultiPV temperature sampling + human tactical oversight model + full-strength top tiers; generate `botCalibration.json` via bot-vs-bot round-robins + `UCI_Elo` `1320+` anchors; add `ladderOffset` + Chess.com anchor wizard; add "Start a new rating season" (`400`, high RD) & post-game 1-tap difficulty feedback ("recommend next" only, never mid-game changes). | `client/public/stockfish/*`, `vite.config.js` / `app.js`, `chessEngineConfig.js`, `useStockfish.js`, `ChessPage.jsx`, `chess.service.js`, `botCalibration.json` |
| **R7 — Final Verification** | Full unit + integration + Playwright E2E suite (desktop & `390px` mobile, CPU profiling on 30 visible/scrolled animated cards, accessibility audit, voice-title-SVG contract, ETA recalibration, progression & reset), plus `BODYFORGE_SYSTEM.md`, `CHESS_BOTS.md`, and final N1–N6 / C1–C6 sign-off table. | `server/test/*`, `client/e2e/*`, `BODYFORGE_SYSTEM.md`, `CHESS_BOTS.md` |

---

### 5.2 Comprehensive Verification & Test Strategy

- **Backend & Logic Tests (`node --test` / Vitest):**
  - Progression DAG invariants (acyclic, full reachability to elite nodes, zero dead-end exercises).
  - 52-week virtual athlete simulations (`consistent`, `intermittent`, `plateau`, `injury interruption`, `advanced starter`) verifying zero skipped nodes, zero unmet prerequisites, weekly volume `<= 10%`, and zero promotions from unverified sessions (`SIMULATION_REPORT.md`).
  - Duration estimator & fake-clock timestamp drift tests (`+15s`, `Skip rest`, `Africa/Lagos` 12h/24h boundaries).
- **Animation CI & Visual QA (`R2`–`R3`):**
  - Kinematic validators on all frames: constant limb bone lengths, ROM bounds, >=1 planted ground/prop contact outside declared flight frames, transformed capsule-vs-prop penetration, foot vector orientation away from heel, balance CoM check, loop `start === end` C1 continuity, and exercise-pair signature discriminators (`pike_pushup` hip angle `<= 100 deg` vs `diamond_pushup` straight plank).
  - Automated screenshot capture at `/dev/animation-qa` inspected frame-by-frame against the 0–5 rubric (`ANIMATION_QA.json`, `ANIMATION_COVERAGE.md`).
- **Chess Engine Verification (`R6`):**
  - Worker UCI handshake check confirming exact engine version & `UCI_Elo` support before games start.
  - CLI/Node Stockfish bot-vs-bot tournament script (`>= 40–100` games per adjacent rung + anchored `UCI_Elo` opponents) measuring empirical Elo intervals within tolerance in `botCalibration.json`.
- **End-to-End Playwright Suite (`R1, R5, R7`):**
  - Zero-overlap bounding-box assertions across `1920, 1366, 1024, 768, 390, 360` px in Catalogue, Detail route, Manual Chamber, and Hands-Free Player.
  - `speechSynthesis.speak` spy test verifying `utterance == title == data-exercise-id` through multi-exercise workout + rest skip + rest extend.
  - Catalogue filter/scroll/focus restoration after `/bodyweight/catalogue/:id` -> Back / `Esc`.

---

### 5.3 Open Questions (Maximum 5 — Requiring Your Confirmation Before Phase R1)

1. **Confirmation of 37-Exercise Ambiguous Prefixes (`xvii` & `xxiv`):** Should `xvii` (*"Glute Bridge alternating glute bridge Ma..."*) resolve specifically to `glute_march` (and repair `glute_bridge` right alongside or in the subsequent glute batch), and should `xxiv` (*"Table inverted row..."*) resolve to `table_inverted_row` while covering `supinated_inverted_row_elevated` in the same pull batch?
2. **Legacy 3D Media Asset Disposition:** Should R2 **delete** the existing `client/public/media/exercises/*` (69 folders of 3D MP4/WebP renders) and `tools/exercise-studio/` from git history going forward once the 2D SVG system and all 6 Golden Examples pass, or archive `tools/exercise-studio/` outside the bundle?
3. **COOP / COEP Cross-Origin Isolation Headers for Stockfish NNUE (`R6`):** Enabling `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` unlocks multi-threaded Stockfish NNUE WASM, but can block cross-origin assets/popups without CORP headers (e.g. external avatars or OAuth widgets). Are you comfortable enabling single-threaded Stockfish NNUE WASM as the safe default (or gating COOP/COEP only on the `/chess` route if multi-threading is desired)?
4. **Exertion Legacy Data Backfill (`R1` / `C4`):** Old workout sessions contain `set.rpe` (`6–10`) and `overallRPE` (`1–10`) without an explicit `exerciseEffort` field. Should the database migration derive each historical exercise's `exerciseEffort` from the max/last logged `set.rpe` (falling back to session `overallRPE` where per-set RPE was missing) and mark historical sessions `"verified"` if manually logged, while tagging past hands-free auto-logs `"unverified"` so progression starts cleanly from honest data?
5. **Progression Placement Calibration vs Fresh Reset (`R4` / `C3`):** Since the old `BodyweightState` only stored a coarse `1..4` tier per muscle group (potentially inflated by unverified auto-follow-along sessions), should Phase R4 seed initial DAG node placement strictly from verified manual set history (defaulting unverified/empty history to Step 1 `"one node below hardest clean lift"` via a quick optional onboarding placement check)?
