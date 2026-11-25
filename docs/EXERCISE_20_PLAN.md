# Exercise Animation Fix Plan (20 Target Exercises)

**Branch:** `feat/body-forge-v3`  
**Scope Lock:** Strictly the 20 target exercises only. Zero changes to the remaining 49 exercises, IDs, or names.

---

## Step 0 — Architecture Summary

### End-to-End Pipeline
1. **3D Studio Scene (`tools/exercise-studio/studio.js` + `studio.html`)**
   - Loads `Athlete` from `athleteRig.js` (Drillis & Contini proportions for `H = 1.82m`, two-bone IK via `solveTwoBone` in `athleteRig.js`, GLTF character mesh + bone rig).
   - Manages environment props (`propsLibrary` in `studio.js`, currently `bench`, `wall`, `table`, `bar` matching `PROP_SPECIFICATIONS` in `anatomy.js`). Missing props for the 20: `doorframe`, `box`/`step`, and composite props (e.g. `table` + `box` for feet-elevated row, `bar` + `box` for eccentric chin-up setup).
   - Exposes `window.renderExerciseFrame(key, t)`, `window.initExerciseValidation(key)`, `window.validateFrame(t, i, total)`, `window.validateCycle()`.
2. **Rig & Keyframe Specifications (`tools/exercise-studio/exerciseSpecs.js` + `exerciseRigs.js`)**
   - `exerciseRigs.js` wraps each `EXERCISE_SPECS[key]` entry (`prop`, `cameraPreset`, `orientation`, `pinnedContacts`, `isIsometric`, `animate(athlete, t)`).
   - Today, nearly all non-isometric exercises use a generic `t <= 0.5 ? t * 2 : (1 - t) * 2` symmetrical curve with hardcoded `2.4s` (`2-1-2-0`) duration regardless of real rep tempo (e.g. 5–8 s negatives, dive-bomber sweep vs reverse, archer unilateral shifts, plank alternating taps, or multi-stage tiger bend transitions).
   - `athleteRig.js` `pose()` currently supports `hips`, `lean` (world X pitch), `knees`, `feet`, `hands`, `poles`, plus `pelvisTilt`, `trunkFlexion`, `neckFlexion`, `flatHands`, `grip`, `footRotations`, `handRotations`, `flatToes`. Adding optional pelvis roll/yaw (`pelvisRoll`, `pelvisYaw`) or clean lateral framing will support side-lying leg raise, archer weight shift, and shoulder-tap anti-rotation cleanly without breaking existing specs.
3. **Metadata & Runtime UI (`tools/exercise-studio/exerciseMetadata.js`, `bake_exercise.js`, `client/src/config/exerciseRegistry.js`, `ExerciseVideoStage.jsx`)**
   - `bake_exercise.js` serves `studio.html` on `127.0.0.1:8989`, drives Playwright Chromium across `totalFrames = Math.round(meta.duration * 15)` frames at 15fps, runs `BiomechanicalValidator`, encodes `client/public/media/exercises/<key>/loop.mp4`, `.webp` stills, `manifest.json`, and saves contact sheets in `docs/exercise-gallery/sheets/<key>.png` + reports in `docs/exercise-gallery/reports/<key>.json`.
   - `ExerciseVideoStage.jsx` reads `manifest.duration`, `manifest.tempo`, and `manifest.phases` dynamically from `manifest.json`. `exerciseRegistry.js` mirrors `duration`, `tempo`, and `phases` per key and must stay synced for the 20 keys (without altering names/IDs/other 49).
   - Production `client/dist` contains zero Three.js/WebGL code (enforced by existing build/leak guardrail tests).

### Baseline Defects Found Across the 20 Before Starting
- All 18 non-isometric exercises in `exerciseMetadata.js` are stamped with `duration: 2.4, tempo: "2-1-2-0"`, failing the real tempo/timing specs (e.g., 5–8s chin-up & dragon flag negatives, L/R alternating shoulder taps & glute march, pause holds).
- Props `doorframe`, `box`/`step`, and elevated footrest (`table` + `box`/`bench`) do not exist in `studio.js` / `anatomy.js` (`doorframe_row` currently uses `wall`; `step_ups_explosive` uses `bench`; `supinated_inverted_row_elevated` only uses `table`).
- `validators.js` never checks bone-length invariance (`verifyBoneLengthInvariance` is imported but unused), interior joint angle spec bands, loop velocity continuity, L/R bilateral symmetry, or tempo alignment.
- Baseline BEFORE contact sheets for all 20 have been archived to `docs/exercise-20-fix/before/<key>.png`.

---

## Task List & Implementation Plan

### Step 1 — Verification Tooling & Extended Diagnostics
1. **Debug Overlay in `studio.js`**:
   - Add `window.setDebugOverlay(enabled)` (defaults to `false` so production bakes are unaffected) drawing a crisp HTML/Canvas HUD + 3D markers:
     - Live interior joint angles (L/R elbow, shoulder, hip, knee, ankle, plus pelvis tilt & spine angle)
     - Contact points (`foot_L`, `foot_R`, `hand_L`, `hand_R`) with floor/prop reference planes/wireframes
     - Center-of-Mass (CoM) weighted segment marker + vertical ground projection onto `y = 0`
   - Add `window.renderExerciseView(key, t, viewMode)` supporting `'default'`, `'side'`, `'front'`, `'threeQuarter'` (auto-centered around athlete bounds for clear orthogonal inspection).
   - Add `window.getJointMetrics(key, t)` returning exact 3D joint positions, bone lengths, interior angles, contact distances, and CoM projection.
2. **Per-Exercise Acceptance Validator & Multi-View Runner (`tools/exercise-studio/verify_20.js`)**:
   - Reads phase timing specs (normalized times for `start`, `mid-concentric`, `peak`, `mid-eccentric`, `end`) and anatomical joint angle bounds per exercise.
   - Captures `docs/exercise-20-fix/verify/<key>_grid.png` showing 5 phases (`start`, `mid-concentric`, `peak`, `mid-eccentric`, `end`) across `side`, `front`, and `3/4` views WITH debug overlay enabled.
   - Runs automated checks:
     - Constant bone lengths (±1% tolerance relative to neutral rig)
     - Contact sliding (`<= 0.03m` drift during pinned phases)
     - Floor & prop clipping (`>= -0.015m` floor, prop SDF tolerance)
     - Interior joint angles within authored spec bands across key phases
     - Seamless loop: pose continuity (`<= 0.02m` max joint delta between `t=0` and `t=1`) and velocity continuity (finite-difference velocity match at `t=0+` vs `t=1-`)
     - Tempo/duration check against `exerciseMetadata.js` & prompt cadence
     - L/R symmetry check (mirror invariance for bilateral phases)

### Step 2 — Per-Exercise Loop (1 through 20, max 5 iterations each)
Order:
1. `supinated_inverted_row_elevated` (Feet-Elevated Underhand Table Row)
2. `chinup_negatives` (Eccentric Chin-Up Negatives)
3. `chin_up_strict` (Strict Bodyweight Supinated Pull-Up)
4. `lying_leg_raise` (Lying Leg Raise with Hip Lift)
5. `hollow_body_hold` (Gymnastic Hollow Body Hold)
6. `dragon_flag_negatives` (Dragon Flag Negatives)
7. `glute_march` (Alternating Glute Bridge March)
8. `side_lying_leg_raise` (Side-Lying Leg Raise, Toe Down)
9. `step_ups_explosive` (Explosive Single-Leg Step-Up Drive)
10. `doorframe_row` (Doorframe Calisthenic Row)
11. `wall_pushup` (Wall Push-Up)
12. `knee_pushup` (Knee Push-Up)
13. `archer_pushup` (Archer Push-Up)
14. `pseudo_planche_pushup` (Pseudo Planche Push-Up)
15. `elevated_pike_pushup` (Feet-Elevated Pike Push-Up)
16. `bench_dips` (Chair / Edge Dips)
17. `tiger_bend_pushup` (Tiger Bend Push-Up)
18. `plank_shoulder_taps` (Alternating Plank Shoulder Tap)
19. `dive_bomber_pushup` (Dive Bomber (Arc) Push-Up)
20. `pseudo_planche_lean_hold` (Pseudo Planche Isometric Lean)

For each exercise:
1. **Research**: `search_web` ≥ 2 reputable sources (≥ 3 for #17 Tiger Bend Push-Up; verify #10 Doorframe Row); record biomechanics, cues, joint angles, faults, and sources in `docs/EXERCISE_REFERENCE_NOTES.md`.
2. **Diagnose**: Inspect BEFORE screenshot & baseline `verify_20.js` telemetry.
3. **Fix**: Add/attach accurate prop (`studio.js`/`anatomy.js`), update tempo & phases (`exerciseMetadata.js` + `exerciseRegistry.js`), implement data-driven keyed pose curve (`start` → `concentric`/`eccentric` → `peak` → `return`) with smooth easing (`smoothstep`/`cubic`), strict IK + contact locking, and anti-clipping/symmetry in `exerciseSpecs.js`.
4. **Verify**: Run `verify_20.js <key>`, inspect captured multi-view debug sheet with `read_file`, check all automated metrics.
5. **Score & Iterate** (up to 5 passes until all 9 Acceptance Checklist items pass or remaining blocking constraint documented).
6. **Bake & Log**: Run `node tools/exercise-studio/bake_exercise.js <key> --force`, copy `docs/exercise-gallery/sheets/<key>.png` to `docs/exercise-20-fix/after/<key>.png`, inspect baked contact sheet, log 2–3 line change summary.

### Step 3 — Regression & Final Deliverable
1. Rebuild gallery (`bake_exercise.js --gallery-only` or via smoke check) and run `node tools/exercise-studio/smoke_test_rigs.js` + spot-validate untouched exercises.
2. Run `npm --prefix client run build` + existing Vitest suites (`exerciseRegistry.test.js`, `eradicateStickFigures.test.js`, `durationEstimator.test.js`, and server `progressionSimulation.test.js`).
3. Write `docs/EXERCISE_20_FIX_REPORT.md` with the 7-column summary table and before/after links.
