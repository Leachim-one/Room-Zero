# Workout Chamber Regression — Phase W0 Forensic Audit

**Audit Commit (Current HEAD):** `56d6084` (`TG10`)  
**Last Known Good Hands-Free Flow Commit (`A`):** `b443bcd` / `8cdc10a` (with `AutomaticWorkoutPlayer.jsx` + `PreWorkoutSetupModal.jsx` + `workoutVoiceConfig.js`)  
**Regression Introducing Commit (`B`):** `3efd5cc` (`TG9: guided workout start with voice on by default, countdown, captions, and quiet mode`)

---

## 1. Regression Comparison Table (`Behaviour | Before | Now | Target | Root Cause`)

| Behaviour | Before (`b443bcd` / `8cdc10a`) | Now (`56d6084` HEAD) | Target (`C` — Golden Script & Spec) | Exact Root Cause (File & Line) |
| :--- | :--- | :--- | :--- | :--- |
| **Guided Start Entry Point (Weekly Split)** | `launch-voice-player-btn` ("Voice Player") called `handleLaunchVoiceWorkout()`, opening `PreWorkoutSetupModal` → setting `isHandsFreeActive(true)` → mounting `AutomaticWorkoutPlayer`. | `3efd5cc` deleted `launch-voice-player-btn` and wired `chamber-guided-start-btn` ("Guided Start") to `handleLaunchSession()`, opening the **manual** logging chamber (`isHandsFreeActive = false`). | Single **Guided Start** launches the hands-free timeline-driven Workout Chamber directly (with pre-workout quick audio/voice calibration or instant start) without requiring manual per-set taps. | `client/src/pages/BodyweightPage.jsx` lines `1693–1710` (replaced `handleLaunchVoiceWorkout` with `handleLaunchSession`). |
| **Guided Start Inside Workout Chamber** | `switch-to-voice-player-btn` opened `PreWorkoutSetupModal` to enter `AutomaticWorkoutPlayer`. | `chamber-guided-start-btn` calls `startGuidedSequence()`, which runs 4 `setTimeout`s (`0ms`, `1400ms`, `2200ms`, `3000ms`, `3800ms`) and stops in `ACTIVE_CUES` waiting forever on manual `Log Set`. | Pressing **Guided Start** once drives the entire workout timeline (`SETUP_COUNTDOWN` → `SET_ACTIVE` → `REST` → `NEXT_COUNTDOWN` → `DONE`) autonomously using absolute timestamps. | `client/src/pages/BodyweightPage.jsx` lines `774–821` (`startGuidedSequence`) and lines `2052–2060`; `AutomaticWorkoutPlayer.jsx` lines `3446–3472` became orphaned (`showPreWorkoutModal` has zero UI triggers). |
| **First-Exercise Intro Speech** | Spoke `Starting {program}. First exercise: {spokenName}.` (`"Starting Body Forge // CHEST BEGINNER..."` with slashes/all-caps) then `10`, `5,4,3,2,1`, `Go!`. | `buildGuidedExerciseScript()` speaks one long paragraph containing clinical muscle lists, setup sentence, and target sets/reps BEFORE telling the exercise countdown: `"Starting Doorframe Calisthenic Row. Primary muscles: lats. Secondary: biceps, rectus abdominis. Setup: ... Target: 3 sets of 15 reps."` | Whitelisted Golden Script only: `"Guided workout starting."` → `"First exercise: {spokenName}."` → first get-ready countdown (`"10"`, then `"5"`, `"4"`, `"3"`, `"2"`, `"1"` with soft ticks) → `"Go."` | `client/src/config/workoutVoiceConfig.js` lines `115–137` (`buildGuidedExerciseScript`); `BodyweightPage.jsx` lines `795–820` (`800ms` timeouts + async `unlockAudio()` calling `cancel()` mid-sentence!). |
| **Unlock Audio Queue Clobbering** | `PreWorkoutSetupModal` awaited `unlockAudio()` BEFORE starting `AutomaticWorkoutPlayer`, so `" "` silent unlock finished before real speech began. | `startGuidedSequence()` calls `voiceAudioService.unlockAudio()` (no `await`) immediately followed by `speakStep(script.intro)`. Because WebAudio resume yields a microtask, `unlockAudio()` executes `window.speechSynthesis.cancel(); speak(" ");` ~`540ms` AFTER `script.intro` starts — **cancelling the intro mid-sentence!** | Unlock audio safely before scheduling the first utterance, never cancelling already-started workout speech with a blank `" "` utterance. | `client/src/services/voiceAudioService.js` lines `46–66` (`unlockAudio()`) + `client/src/pages/BodyweightPage.jsx` lines `777, 800`. |
| **Active Set / Hold Counting & Tempo** | `AutomaticWorkoutPlayer` auto-advanced via `rAF` + absolute `stateEndTime`, spoke `"Halfway."`, `"Last three."`; `repByRepVoice` defaulted `false` so individual reps (`1, 2, 3...`) were muted by default. | `startGuidedSequence()` never tracks reps or advances sets; `t4` speaks `"Begin! Follow 1.2-0.5-1.7-0 tempo — controlled lower."` (reading raw hyphenated decimal tempo literal!). Progression blocked on `Log Set` click (`handleCompleteSet`). | Auto-advance reps/holds on timeline; speak each rep number (`"1"`, `"2"`, `"3"`, or every 5th + last 3 when tempo `< 1.5s`), finish with `"{n}. Set complete."` Holds speak `"Hold"` → `"ten seconds"` → `"five seconds"` → `"3, 2, 1"` → `"Done."` | `client/src/pages/BodyweightPage.jsx` lines `816–819, 1087–1135, 2218`; `workoutVoiceConfig.js` lines `72, 130`; `AutomaticWorkoutPlayer.jsx` lines `325–357`. |
| **Rest Duration Wording & Transition Countdown** | `AutomaticWorkoutPlayer` called `formatDurationForVoice(60)` → `"1 minute"` (digit `"1"`), then at `10s` left announced `"Next: ..."` + `5,4,3,2,1` → `"Go!"` | Rest only starts when user clicks `Log Set`; speaks `"Set complete. Rest 60 seconds."` (raw digits `"60"`); never announces next exercise or transitions to next set on its own. | Speak natural word durations (`"Rest sixty seconds."`, `"Rest ninety seconds."`, `"Rest two minutes."`); stay silent during rest ring; announce `"Next: {spokenName}."` (or `"Next: set k of n, {spokenName}."`) so `"5, 4, 3, 2, 1"` countdown (configurable `3–15s`, default `5s`) ends right at `"Go."` | `client/src/pages/BodyweightPage.jsx` lines `1037–1042` (`startRestTimer`); `client/src/config/workoutVoiceConfig.js` lines `100–108, 136`; `AutomaticWorkoutPlayer.jsx` lines `422–496`. |
| **Non-Blocking Logging & Completion** | `AutomaticWorkoutPlayer` had non-blocking `Quick-Log Strip` during rest and End-of-Workout `Quick Review (<=30s)` flagging untouched sets `unverified_as_prescribed`. | Blocked completely inside manual chamber until user taps `Log Set` per set and clicks `Finish & Commit Workout`. | Non-blocking quick-log strip during rest + Coach/Stepper adjustment (`actualReps` never clamped) + `unverified_as_prescribed` default + End-of-Workout Review/Summary (`"Workout complete. Congratulations."`). Manual mode optional opt-in toggle OFF by default. | `client/src/pages/BodyweightPage.jsx` lines `2200–2255`; `AutomaticWorkoutPlayer.jsx` lines `960–1255`. |

---

## 2. Live Dev Speech Log (Run on Current HEAD `56d6084`)

Captured via non-destructive Playwright instrument (`scratch/w0_speech_probe.mjs`, fresh trainee account purged after capture):
1. Clicked **`Guided Start`** on **Weekly Split** (`chamber-guided-start-btn`):
   - `AutomaticWorkoutPlayer` mounted count (`[data-testid="automatic-workout-player"]`): **`0`**
   - Utterances spoken after 2,000 ms wait: **`0`** (note: `speechSynthesis.cancel` ran at `6224ms` on unmount/init, zero speech played!)
2. Clicked **`Guided Start`** inside **Workout Chamber**, waited `5,500 ms` with ZERO other clicks, then clicked manual `Log Set 1`:

| Elapsed (ms) | Event | DOM State (`guided-phase-badge`) | Caller Source | Exact Text / Problem Flagged |
| :--- | :--- | :--- | :--- | :--- |
| `12,601` | `cancel` | `UNKNOWN` | `voiceAudioService.js` | Cancelled prior queue |
| `12,604` | `speak` | `IDLE/MANUAL` | `VoiceAudioService.speak` (`voiceAudioService.js:171`) | **`"Starting Doorframe Calisthenic Row. Primary muscles: lats. Secondary: biceps, rectus abdominis. Setup: Grip sturdy doorframe with both hands at chest height Target: 3 sets of 15 reps."`** ← **[WEIRD #1]** Long taxonomy + missing period + `"3 sets of 15 reps"` digits + non-`spokenName` title. |
| `13,141` | `cancel` | `Guided Phase: INTRO` | `speechSynthesis.cancel` | Async `unlockAudio()` aborted `INTRO` **537 ms after it started!** |
| `13,142` | `speak` | `Guided Phase: INTRO` | `VoiceAudioService.unlockAudio` (`voiceAudioService.js:58`) | **`" "`** ← **[WEIRD #2]** Blank string spoke AFTER `INTRO`, silencing `INTRO`! |
| `14,006` | `speak` | `Guided Phase: INTRO` | `VoiceAudioService.speak` (`voiceAudioService.js:171`) | `"3"` (800 ms spacing instead of 1000 ms; `10, 5, 4` skipped!) |
| `14,804` | `speak` | `Guided Phase: COUNTDOWN` | `VoiceAudioService.speak` (`voiceAudioService.js:171`) | `"2"` (`798 ms` delta — `setTimeout` drift!) |
| `15,606` | `speak` | `Guided Phase: COUNTDOWN` | `VoiceAudioService.speak` (`voiceAudioService.js:171`) | `"1"` (`802 ms` delta!) |
| `16,414` | `speak` | `Guided Phase: COUNTDOWN` | `VoiceAudioService.speak` (`voiceAudioService.js:171`) | **`"Begin! Follow 1.2-0.5-1.7-0 tempo — controlled lower."`** ← **[WEIRD #3]** Speaks literal punctuation/hyphenated decimal `"1.2-0.5-1.7-0 tempo"` + em-dash! |
| *(+5,500 ms idle)* | *(no event)* | `GUIDED PHASE: ACTIVE_CUES` | — | **STALLED!** `Set 1: Target 15 · Pending` never progresses, never counts reps `1..15`, never starts rest. |
| `18,285` *(after manual `Log Set 1` click)* | `speak` | `Guided Phase: ACTIVE_CUES` | `VoiceAudioService.speak` (`voiceAudioService.js:171`) | **`"Set complete. Rest 60 seconds."`** ← **[WEIRD #4]** Only fires after manual button tap, uses numeric `"60"` instead of `"sixty seconds"`, and NEVER announces `"Next: ..."` or `"5, 4, 3, 2, 1"` automatically. |

---

## 3. Inventory of Confirmed Positive Improvements (`K1`–`K8`, Kept & Preserved)

| ID | Feature / Improvement Added | Exact Location | Visual / Verification Reference |
| :--- | :--- | :--- | :--- |
| **K1** | **Canvas 2D Anatomical Rig (69/69 PASS, `60 fps`), `Side`/`Front` Views & Scaled Prop Library (`12` props)** | `client/src/animation2d/*`, `client/src/components/exercise/Exercise2DStage.jsx` | `tests/e2e/tg1_vertical_slice.spec.js`, `tg5FullCatalogueQA.test.js` |
| **K2** | **Catalogue Muscle Chips, Prop Chips, Interactive Muscle Isolation & Reputable Biomechanics Sources** | `client/src/config/exerciseRegistry.js`, `ExerciseDetailModal.jsx`, `ExerciseDescriptionBlock.jsx`, `BodyweightPage.jsx` | `screenshots/tg4_catalogue/tg4_detail_1440px.png` |
| **K3** | **Independent `targetReps`/`actualReps` & `targetHoldSec`/`actualHoldSec` Logging (Zero Clamping, Steppers, Validation & Undo)** | `WorkoutSession.js`, `exertionMigration.js`, `bodyweight.service.js`, `BodyweightPage.jsx`, `AutomaticWorkoutPlayer.jsx` | `screenshots/tg6_reps/tg6_reps_logging_390px.png` |
| **K4** | **Deterministic Workout Coach Engine & Live Coach Card (`workout-coach-card`, plain-language `"why"`)** | `bodyForgeCoachConfig.js`, `bodyForgeCoach.service.js`, `bodyForgeCoachClient.js`, `BodyweightPage.jsx` | `server/test/tg7WorkoutCoach.test.js` (`6/6` pass) |
| **K5** | **Session Context Bar (`Quiet Mode`, `Space`, `Equipment`) + `"Can't do this right now"` Smart Swap Modal** | `exerciseAlternatives.js`, `ExerciseSwapModal.jsx`, `BodyweightPage.jsx` | `screenshots/tg8_adaptive/tg8_adaptive_swap_390px.png` |
| **K6** | **Body Forge Quiet Hours Settings (`22:00–07:00`), Voice ON by Default, Live Captions Banner (`guided-voice-captions`), Mute & Captions Toggles** | `SettingsPage.jsx`, `PreferencesContext.jsx`, `workoutVoiceConfig.js`, `BodyweightPage.jsx` | `screenshots/tg9_voice/tg9_guided_voice_390px.png` |
| **K7** | **Concurrent `getActiveProgram` Idempotency Fix (Eliminates StrictMode `409 Conflict`)** | `server/src/services/programGenerator.service.js:352–387` | `tests/e2e/tg9_guided_voice.spec.js` (`0` console errors) |
| **K8** | **Granular `ProgressEvent` Telemetry (`session_completed`, `level_change`, `attempt` swaps)** | `server/src/services/bodyweight.service.js:808–877` | `tests/e2e/tg10_full_regression.spec.js` |

### Before vs After Screenshots Inspected
- **Before (Hands-Free Flow Working in `bf2`):** [01_pre_workout_voice_modal.png](file:///C:/Users/ojiom/Desktop/White%20Room/tests/screenshots/bf2/01_pre_workout_voice_modal.png), [02_player_setup_countdown.png](file:///C:/Users/ojiom/Desktop/White%20Room/tests/screenshots/bf2/02_player_setup_countdown.png), [03_player_set_active.png](file:///C:/Users/ojiom/Desktop/White%20Room/tests/screenshots/bf2/03_player_set_active.png), [05_player_rest_countdown.png](file:///C:/Users/ojiom/Desktop/White%20Room/tests/screenshots/bf2/05_player_rest_countdown.png)
- **Now (Regressed `56d6084` — Weekly Split + Manual Chamber + Weird Speech Intro):** [w0_now_weekly_split.png](file:///C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/w0_audit/w0_now_weekly_split.png), [w0_now_workout_chamber.png](file:///C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/w0_audit/w0_now_workout_chamber.png), [w0_now_after_manual_log_set.png](file:///C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/w0_audit/w0_now_after_manual_log_set.png)

---

## 4. Proposed Three-Way Merge Plan (`A` Last Good + `B` Current Improvements + `C` Target Golden Script)

Notice how **zero** code needs to be reverted blindly — we merge all three cleanly across small, testable phases after your approval:

### Phase W1: Pure Timeline, Whitelisted Speech Formatter & Voice Reliability (`Speech` + `Timeline` Layer)
1. **Number/Duration-to-Words & Sanitizer Formatter (`client/src/utils/speechFormatter.js`):**
   - Converts durations cleanly (`60` → `"sixty seconds"`, `90` → `"ninety seconds"`, `120` → `"two minutes"`, `135` → `"two minutes and fifteen seconds"`), counts (`3x12` → `"three sets of twelve"`, `"RPE"` → `"effort"`), and strips all symbols, markdown, emoji, hyphens/decimals, and IDs.
2. **Whitelisted Golden Script Builder (`client/src/config/workoutVoiceConfig.js`):**
   - Replaces the verbose paragraph `buildGuidedExerciseScript()` with strict template builders matching the exact **Golden Script**:
     - Intro: `"Guided workout starting."` → `"First exercise: {spokenName}."` → first countdown `10`, then `5, 4, 3, 2, 1`, `"Go."`
     - Active Reps: count each rep number at its animation count point (`"1"`, `"2"`, `"3"`..., or every 5th + last 3 when tempo `< 1.5s`), final rep `"{n}. Set complete."`
     - Active Holds: `"Hold"` → `"ten seconds"` → `"five seconds"` → `"3"`, `"2"`, `"1"` → `"Done."`
     - Rest: `"Rest {durationWords}."` (e.g. `"Rest sixty seconds."`), silent during countdown, followed by `"Next: {spokenName}."` (or `"Next: set {k} of {n}, {spokenName}."`) scheduled right before the `5, 4, 3, 2, 1` transition countdown (configurable `3–15s`, default `5s`) ending cleanly at `"Go."`
     - End: `"Workout complete. Congratulations."`
   - Supports **Verbosity** (`minimal` default = exact golden script; `standard` adds exercise count & minutes; `coach` adds one optional short cue from `exercise.cues[0]` after rep 3 when enabled).
3. **`VoiceAudioService` Fixes (`client/src/services/voiceAudioService.js`):**
   - Wait for `voiceschanged` cleanly on init, persist chosen `voiceURI`, `rate`, `volume`, `repByRepVoice: true` (default ON per target script!), countdown lengths (`firstSetupSec: 10`, `transitionCountdownSec: 5`), `verbosity: 'minimal'`, `cuesEnabled: false`, `beepsEnabled: true`, and `wakeLockEnabled: true`.
   - Fix `unlockAudio()` so it NEVER cancels active workout speech with a delayed `" "` utterance; drop stale queued lines on late callbacks without delaying the visual/timeline engine; wire live captions listener with zero `aria-live` double-speech.

#### Phase W1 Completion Status & Verification Evidence
- **Delivered Files:**
  - `client/src/utils/speechFormatter.js` (new): pure `numberToWords`, `formatDurationWords` (`< 120s` in seconds, `>= 120s` in minutes + seconds), `formatRepsSetsWords`, `sanitizeSpeechText` (strips markdown, emojis, symbols, tempo clusters, internal IDs, `"60s"`/`"3x12"` tokens, replaces `"RPE"` → `"effort"`).
  - `client/src/config/workoutVoiceConfig.js` (updated): `DEFAULT_GUIDED_SETTINGS`, Golden Script formatters (`formatStartScript`, `formatNextAnnouncement`, `formatRepCue`, `formatHoldCue`, `formatRestAnnouncement`, `formatCompleteScript`, `getCleanSpokenExerciseName`), strict `buildGuidedExerciseScript`, `resolveGuidedAudioState` preserved for Quiet Mode (`K6`).
  - `client/src/utils/workoutTimeline.js` (new): pure pre-computed segment timeline engine (`buildWorkoutTimeline`, `recomputeTimelineAfterRestChange`, `getActiveSegmentAtTime`, `buildScheduledCues`, `collectTimelineAudioCues`) with `< 1500ms` fast-tempo rep stepping (`5, 10, last 3`) and `> 1800ms` background-sleep stale-line dropping.
  - `client/src/services/voiceAudioService.js` (upgraded): persisted `bf_guided_settings_v1` + `bf_voice_enabled` sync, `voiceschanged` URI selection, non-cancelling `unlockAudio()` guard, WakeLock `wakeLockDesired` visibility re-acquire fix, `speechLog` ring buffer (`getSpeechLog()`), `playCueBeep()`.
  - `server/test/w1GoldenScriptAndDrift.test.js` (new) + `server/test/tg9GuidedVoiceStart.test.js` (`TG9-02` updated to assert clean Golden Script intro).
- **Verified Checkpoints:**
  - `node --test server/test/w1GoldenScriptAndDrift.test.js server/test/tg9GuidedVoiceStart.test.js server/test/tg8AdaptiveAlternatives.test.js server/test/tg7WorkoutCoach.test.js server/test/tg6RepsLogging.test.js` → **20/20 passed, 0 failed, 0 skipped**.
  - `npm --prefix client run build` → **exit code 0** (`1812 modules transformed`, built in `20.53s`).

### Phase W2: Restore & Upgrade Autonomous `AutomaticWorkoutPlayer` + Pre-Compute Timeline (`F1`, `F3`, `F4`)
1. **Re-wire `Guided Start` (`BodyweightPage.jsx`):**
   - Both Weekly Split `"Guided Start"` and Workout Chamber `"Guided Start"` launch the true autonomous hands-free `AutomaticWorkoutPlayer` (via quick calibration modal or one-tap Guided Start using saved preferences; Manual `"Log each set myself"` remains an optional opt-in toggle **OFF by default** so `K3` steppers/undo remain available if desired!).
2. **Keep `K4`, `K5`, `K6`, `K3` Inside Hands-Free Player:**
   - Inside `AutomaticWorkoutPlayer` (`2m`-readable **glanceable P1 layout**):
     - Large exercise title (`data-exercise-id` == `getExercise(key).name` == `spokenName`), `Set x of y`, giant rep counter / countdown ring, distinct theme-safe state colors (`get-ready`, `work`, `rest`), bounded Canvas 2D anatomical animation (`ExerciseFigure` in `aspect-square overflow-hidden`), live Captions bar (`guided-voice-captions`), `"Next up"` card, overall progress bar & live ETA.
     - Optional non-blocking helpers ONLY: `+15s rest` (existing limits), `Skip rest` (jumps to transition countdown, never below floor), `Mute`/`Volume`, `Quick-Log` non-blocking rep/effort strip during rest (`actualReps` independent of `targetReps`), `"Can't do this right now"` constraint swap (`K5`) + Coach Badge (`K4`), Quiet Mode (`K6`) captions+vibration, and press-and-hold `Emergency Stop`. Zero Pause / Next / Skip-exercise buttons!
3. **Reliability (`P1`/`P2`):**
   - Absolute timestamp pre-computed segment timeline with background/throttle resync (recomputing on `+15s rest` or `Skip rest` without replaying stale speech), `localStorage` session checkpointing + `"Resume workout?"` prompt after reload/crash, settings sheet inside Setup/Settings, WebAudio sound design (`tick`, `Go`, `Set complete`), and `navigator.vibrate` haptics.

#### Phase W2 Completion Status & Verification Evidence
- **Delivered Files:**
  - `client/src/components/workout/AutomaticWorkoutPlayer.jsx` (rebuilt): timeline-driven autonomous player (`SETUP_COUNTDOWN` → `SET_ACTIVE` → `REST` → `DONE`/`STOPPED_EARLY`), `visibilitychange` background resync, `localStorage` checkpointing (`WORKOUT_CHECKPOINT_KEY`), 2m-glanceable theme-safe UI with bounded Canvas 2D `ExerciseFigure`, live captions (`guided-voice-captions`), `+15s Rest`, `Skip rest`, Quiet Mode (`K6`) mute/haptics toggle, mid-rest adaptive `"Can't do next exercise"` swap (`K5`), non-blocking `Quick-Log`, 2s hold `Emergency Stop`, and `DONE` independent volume steppers (`TG6`).
  - `client/src/components/workout/PreWorkoutSetupModal.jsx` (upgraded): persisted voice URI/rate/volume, `firstSetupSec` (`5s`/`10s`/`15s`), `transitionCountdownSec` (`3s`–`15s`), verbosity (`Minimal`/`Standard`/`Coach`), `Rep-by-Rep Voice` (default ON), optional form cues (default OFF), Wake Lock toggle, and `Manual Set Logging Opt-In` (default OFF).
  - `client/src/pages/BodyweightPage.jsx` (rewired): Weekly Split `Guided Start` (`chamber-guided-start-btn`) unlocks audio and launches `AutomaticWorkoutPlayer` directly in one tap (keeping secondary `Voice Settings` button `guided-settings-btn`, manual mode opt-in via `switch-to-manual-btn`, `"Resume interrupted workout?"` banner `resume-workout-banner`, and legacy split buttons `launch-voice-player-btn` / `switch-to-voice-player-btn` removed).
  - `client/src/utils/workoutTimeline.js` (tuned): adjusted short-setup guard (`firstSetupSec <= 6`) so quick setup windows still speak `3, 2, 1`.
- **Verified Checkpoints:**
  - `node --test server/test/w1GoldenScriptAndDrift.test.js server/test/tg9GuidedVoiceStart.test.js server/test/tg8AdaptiveAlternatives.test.js server/test/tg7WorkoutCoach.test.js server/test/tg6RepsLogging.test.js` → **20/20 passed, 0 failed, 0 skipped**.
  - `npm --prefix client run build` → **exit code 0** (`1813 modules transformed`, built in `5.07s`).
  - Live Playwright W2 smoke probe (`w2_setup_modal.png`, `w2_get_ready.png`, `w2_work_active.png`, `w2_emergency_stop.png`): confirmed one-tap `Guided Start` launched `SETUP_COUNTDOWN` (`GET READY`), auto-advanced hands-free to `SET_ACTIVE` (`WORK` · `"Go."` · `Doorframe Calisthenic Row` matching `[data-exercise-id="doorframe_row"]` & rep ticker), and 2s Emergency Stop transitioned to `STOPPED_EARLY`; test user purged cleanly (`Purged test users: 1, related docs: 3`).

### Phase W3: Verification Suite (`Fake Timers + Drift + Consistency + E2E Guided Hands-Free`)
- **Delivered Files:**
  - `server/test/w3IdentityConsistency.test.js` (new): validates canonical `resolveExerciseKey`, `getExercise().name`, sanitized `getCleanSpokenExerciseName`, timeline `[data-exercise-id]` binding, and Golden Script `"Guided workout started..."` phrasing across all SSOT catalogue exercises (`W3-01`).
  - `tests/e2e/w3_guided_handsfree.spec.js` (new): virtual-clock Playwright E2E test at `390x844` verifying one-tap `Guided Start` → zero-tap progression across all sets & exercises to `DONE`, `+15s Rest` extension, `Skip rest` countdown transition, browser `page.reload()` interrupted session recovery banner (`resume-workout-banner`), zero horizontal overflow, clean sanitized speech log, and zero console errors.
  - `tests/e2e/tg9_guided_voice.spec.js` (updated): asserts restored one-tap `Guided Start` → autonomous `GET READY` → `WORK` transition, Golden Script utterances, live captions, and Quiet Mode muting.
  - `client/src/pages/BodyweightPage.jsx` (updated): placed interrupted workout recovery banner above the view switcher (`planner` and `player`) and kept Chamber tab browse-first (`handsFree: false`) while Weekly Split & Chamber `Guided Start` launch `AutomaticWorkoutPlayer` immediately (`handsFree: true`).
- **Final Verification Checkpoints (all run after final edit):**
  - `node --test server/test/w1GoldenScriptAndDrift.test.js server/test/w3IdentityConsistency.test.js server/test/tg9GuidedVoiceStart.test.js server/test/tg8AdaptiveAlternatives.test.js server/test/tg7WorkoutCoach.test.js server/test/tg6RepsLogging.test.js` → **21/21 passed, 0 failed, 0 skipped** (`1175.69ms`).
  - `npm --prefix client run build` → **exit code 0** (`1813 modules transformed`, built in `5.53s`).
  - `npx playwright test --workers=1 tests/e2e/w3_guided_handsfree.spec.js tests/e2e/tg9_guided_voice.spec.js tests/e2e/tg10_full_regression.spec.js` → **3/3 passed (2.1m)**, zero console errors, all K1–K8 viewports (`360/390/768/1440px`) passing; all ephemeral test users purged cleanly (`Purged test users: 3, related docs: 9`).
