# Body Forge — 20-Exercise Animation & Biomechanics Fix Report

## Summary

All **20 targeted Body Forge exercise animations** (`TARGET_20_KEYS` in `tools/exercise-studio/acceptanceProfiles.js`) were audited against multi-source biomechanics references, corrected in `tools/exercise-studio/exerciseSpecs.js` (leaving the other 49 catalogue exercises and all exercise IDs/names untouched), verified `20/20 ALL CHECKS PASSED` across automated kinematic/contact/loop/angle checks (`verify_20.js --all`), visually inspected across multi-view grids and regenerated contact sheets, and re-baked into `client/public/media/exercises/<key>/`.

- **Reference Notes**: [EXERCISE_REFERENCE_NOTES.md](./EXERCISE_REFERENCE_NOTES.md)
- **Before Contact Sheets**: [`docs/exercise-20-fix/before/`](./exercise-20-fix/before/)
- **After Contact Sheets**: [`docs/exercise-20-fix/after/`](./exercise-20-fix/after/)
- **Multi-View Verification Grids & Metrics**: [`docs/exercise-20-fix/verify/`](./exercise-20-fix/verify/)

---

## 20-Exercise Verification Table (Post-Fix Observed Results)

| # | Key & Exercise | Duration / Tempo | Worst Floor Y (`minY`) | Max Contact Slide (m) | Max Bone Dev (%) | Loop Seam (`poseΔ / velJump`) | Status |
|---|---|---|---|---|---|---|---|
| 1 | `supinated_inverted_row_elevated` — Feet-Elevated Underhand Table Row | `3.6s` / `1-1-1.6-0` | `0.0611m` | `0.0039m` (`handR/L`), `0m` (`footR/L`) | `0%` | `0m / 0` | **PASS** |
| 2 | `chinup_negatives` — Eccentric Chin-Up Negatives | `7.5s` / `0-1-5.5-1` | `0.0819m` | `0.0035m` (`handR/L`) | `0%` | `0m / 0` | **PASS** |
| 3 | `chin_up_strict` — Strict Bodyweight Supinated Pull-Up | `4.5s` / `1.5-1-2-0` | `0.0819m` | `0.0035m` (`handR/L`) | `0%` | `0m / 0` | **PASS** |
| 4 | `lying_leg_raise` — Lying Leg Raise with Hip Lift | `4.0s` / `1.5-0.5-2-0` | `0.0150m` | `0.0097m` (`handR/L`) | `0%` | `0m / 0` | **PASS** |
| 5 | `hollow_body_hold` — Gymnastic Hollow Body Hold | `6.0s` / `ISOMETRIC` | `0.0235m` | `N/A (no pinned hands/feet)` | `0%` | `0m / 0` | **PASS** |
| 6 | `dragon_flag_negatives` — Dragon Flag Negatives | `7.0s` / `1.5-0.5-4.5-0.5` | `0.2448m` | `0m` (`handR/L`) | `0%` | `0m / 0` | **PASS** |
| 7 | `glute_march` — Alternating Glute Bridge March | `4.4s` / `ALTERNATING` | `-0.0118m` | `0m` (`handR/L`) | `0%` | `0m / 0` | **PASS** |
| 8 | `side_lying_leg_raise` — Side-Lying Leg Raise, Toe Down | `3.2s` / `1-0.5-1.7-0` | `-0.0118m` | `N/A (side-lying ground contact)` | `0%` | `0m / 0` | **PASS** |
| 9 | `step_ups_explosive` — Explosive Single-Leg Step-Up Drive | `3.6s` / `1-0.4-1.8-0.4` | `0.0547m` | `0m` (`footL`) | `0%` | `0m / 0` | **PASS** |
| 10 | `doorframe_row` — Doorframe Calisthenic Row | `3.4s` / `1.2-0.5-1.7-0` | `-0.0005m` | `0.0195m` (`handR/L`), `0m` (`footR/L`) | `0%` | `0m / 0` | **PASS** |
| 11 | `wall_pushup` — Wall Push-Up | `3.0s` / `1.5-0.3-1.2-0` | `0.0266m` | `0.0113m` (`handR/L`), `0.0057m` (`footR/L`) | `0%` | `0m / 0` | **PASS** |
| 12 | `knee_pushup` — Knee Push-Up | `3.2s` / `1.8-0.3-1.1-0` | `0.0020m` | `0.0221m` (`handR/L`) | `0%` | `0m / 0` | **PASS** |
| 13 | `archer_pushup` — Archer Push-Up | `4.8s` / `ALTERNATING` | `-0.0031m` | `0.0260m` (`handR/L`), `0.0273m` (`footR/L`) | `0%` | `0m / 0` | **PASS** |
| 14 | `pseudo_planche_pushup` — Pseudo Planche Push-Up | `3.5s` / `2-0.3-1.2-0` | `-0.0127m` | `0.0123m` (`handR/L`), `0m` (`footR/L`) | `0%` | `0m / 0` | **PASS** |
| 15 | `elevated_pike_pushup` — Feet-Elevated Pike Push-Up | `3.5s` / `2-0.3-1.2-0` | `0.0100m` | `0.0234m` (`handR/L`), `0m` (`footR/L`) | `0%` | `0m / 0` | **PASS** |
| 16 | `bench_dips` — Chair / Edge Dips | `3.4s` / `1.8-0.3-1.3-0` | `0.0326m` | `0.0128m` (`handR/L`), `0m` (`footR/L`) | `0%` | `0m / 0` | **PASS** |
| 17 | `tiger_bend_pushup` — Tiger Bend Push-Up | `3.6s` / `1.8-0.4-1.4-0` | `-0.0031m` | `0m` (`footR/L`) | `0%` | `0m / 0` | **PASS** |
| 18 | `plank_shoulder_taps` — Alternating Plank Shoulder Tap | `4.4s` / `ALTERNATING` | `-0.0031m` | `0m` (`footR/L`) | `0%` | `0m / 0` | **PASS** |
| 19 | `dive_bomber_pushup` — Dive Bomber (Arc) Push-Up | `4.5s` / `2-0.5-2-0` | `-0.0119m` | `0.0041m` (`handR/L`), `0.0071m` (`footR/L`) | `0.485%` | `0m / 0` | **PASS** |
| 20 | `pseudo_planche_lean_hold` — Pseudo Planche Isometric Lean | `6.0s` / `ISOMETRIC` | `-0.0127m` | `0.0072m` (`handR/L`), `0m` (`footR/L`) | `0%` | `0m / 0.01` | **PASS** |

---

## Infrastructure & Framing Changes Included

- `tools/exercise-studio/extraProps.js`: Added modular `box` (plyo box `topY = 0.45m`) and `doorframe` props.
- `tools/exercise-studio/specHelpers.js`: Added `smoothQuintic`, `evalPhased` (zero-slope loop boundaries), and `solvePlankFromAnkle`.
- `tools/exercise-studio/validators.js`: Added explicit plyo `box` surface clearance handling (`PROP_SPECIFICATIONS.box.topY`) to eliminate false floating flags on `step_ups_explosive`.
- `tools/exercise-studio/debugOverlay.js`: Resolved `getFootTip` world toe bone positions before falling back to local rest-pose offsets.
- Per-exercise camera framing adjustments on `dragon_flag_negatives`, `doorframe_row`, `bench_dips`, `supinated_inverted_row_elevated`, and `step_ups_explosive` in `tools/exercise-studio/exerciseSpecs.js` after reviewing initial `after/` contact sheets so head, feet, hands, and props stay cleanly inside the frame.

---

## Regression, Build & Test Results

- **20-Exercise Biomechanical & Phase Suite** (`node tools/exercise-studio/verify_20.js --all`, run after final edit): **`20/20 PASS` (`ALL CHECKS PASSED`)**.
- **69-Exercise Studio Smoke Test** (`node tools/exercise-studio/smoke_test_rigs.js`, run after final edit): **`69/69 PASS` (`ALL 69 EXERCISES RENDERED FLAWLESSLY WITH VALID CALLOUT ANCHORS`)**.
- **Production Bundle Build & Guardrail** (`node tests/run_guardrail.js`, run after final edit): **`PASS`** — `vite build` succeeded (`1792` modules transformed), `0` bytes of `Three.js` / studio / `GLTFLoader` in `client/dist`, and all `69` media catalogue assets passed payload/size checks (`5.83 MB` total, `78 KB` avg `loop.mp4`, `8 KB` avg `poster.webp`).
- **Server Body Forge Unit & Integration Suite** (`cd server && node --test --test-force-exit test/exerciseAnimations.test.js test/bodyweight.test.js test/bodyweightProfile.test.js test/t3ExerciseBankIntegrity.test.js test/workoutVoicePlayer.test.js test/programGenerator.test.js test/progressionSimulation.test.js test/adaptiveEngine.test.js`):
  - **`66` passed / `4` pre-existing unrelated failures** across `13` suites:
    - `test/bodyweightProfile.test.js:205` (`72 !== 78`).
    - `test/exerciseAnimations.test.js` (`14`, `81`, `134`): legacy 2D SVG animation test checking `36 !== 69` catalogue size and untouched non-target exercises (`handstand_shoulder_taps`, `scapular_pushup`).
- **Client Test Suite**: `client/src` contains no `.test.*` unit test files (`Get-ChildItem client/src -Filter *.test.* -Recurse` returned none).
