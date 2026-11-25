# Body Forge Hypertrophy Trainer Brain & Physique Proportion Audit (`HYPERTROPHY_AUDIT.md`)

## 1. Verified Root Causes of the Legacy `triceps: 2 sets (NEGLECTED)` Defect (`R8`)

During the Phase Q0 audit (`bf_weekly_dark_1920.png`), `TRICEPS` displayed `2 sets (NEGLECTED)` on newly generated programs due to four compounding defects:

1. **1x/Week Single-Muscle Bro-Split (`WEEKLY_SPLIT_TEMPLATE`):**
   - Each training day queried `{ muscleGroups: day.muscleGroup }` only (`Monday = chest`, `Tuesday = back`, `Wednesday = legs`, `Thursday = shoulders`, `Friday = abs`, `Saturday = conditioning`) and ignored `day.secondaryMuscle`.
   - Zero days trained `triceps`, `biceps`, or `glutes` directly.
2. **DAG Accessory Prerequisite Lockout for Level 1 Beginners:**
   - All direct triceps movements in `ACCESSORY_DAG_LINKS` (`bench_dips` Lv 2, `bodyweight_triceps_extension` Lv 4, `tiger_bend_pushup` Lv 5) required `horizontal_push` Level >= 2, leaving Level 1 beginners with `0` direct triceps exercises.
3. **Under-Counted Multi-Joint Synergist Sets (`calculateWeeklyMuscleCoverage`):**
   - `calculateWeeklyMuscleCoverage` credited `+1` triceps set per chest exercise (`2` chest exercises = `2` triceps sets total) and `0` triceps sets for overhead shoulder pressing (`pike_pushup`, `elevated_pike_pushup`, `wall_handstand_pushup`).
4. **Incomplete Injury Filtering:**
   - Only `4` of the `8` profile injury locations (`wrists`, `shoulders`, `knees`, `lower_back`) were checked, and when `safeExercises.length < 2`, the generator fell back to unfiltered `availableExercises`.

---

## 2. Upgraded Full-Body / Hybrid `>= 2x/Week` Microcycle Architecture

In [programGenerator.service.js](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/services/programGenerator.service.js) and [programGeneratorConfig.js](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/config/programGeneratorConfig.js), the system automatically selects muscle groups and builds coordinated multi-pattern sessions while preserving the Mon/Wed/Fri `30–35 min` condensed internship schedule and mandatory Sunday rest:

| Day | Session Type & Duration | Coordinated Movement Slots | Weekly Role |
| --- | --- | --- | --- |
| **Monday** | Push Overload (`30 min`, Internship) | `chest`, `triceps`, `shoulders`, `abs` | Horizontal push + direct elbow extension + anterior/lateral deltoid + hollow core |
| **Tuesday** | Posterior Chain & Vertical Pull (`45 min`) | `back`, `biceps`, `legs`, `glutes` | Lat width + elbow flexion + quad squat + hip extension |
| **Wednesday** | Lower Athletic & V-Taper (`35 min`, Internship) | `legs`, `glutes`, `shoulders`, `triceps` | Unilateral/bilateral leg drive + glute bridge/hinge + overhead delts + triceps |
| **Thursday** | Overhead Stability & Upper Density (`45 min`) | `shoulders`, `chest`, `back`, `biceps` | Pike/handstand pressing + upper chest + horizontal row + biceps |
| **Friday** | Core & Upper Aesthetic Density (`30 min`, Internship) | `abs`, `chest`, `back`, `triceps` | Anterior/rotational core + chest/lat pairing + triceps lockouts |
| **Saturday** | Work Capacity & Lower/Arm Finisher (`40 min`) | `conditioning`, `legs`, `glutes`, `biceps` | Metabolic conditioning + lower-body endurance + biceps finisher |
| **Sunday** | Mandatory Active Rest & Mobility (`15 min`) | `rest` (`mobilityBlock` + gentle walk) | Connective tissue decompression & CNS recovery |

### Verified Weekly Set & Frequency Distribution (Baseline Level 1 Beginner, `superhuman` / `lean_athletic`)

| Muscle Group | Direct + Synergist Weekly Sets | Weekly Frequency | Coverage Status |
| --- | --- | --- | --- |
| **Chest** | `9` sets | `3x / week` (Mon, Thu, Fri) | `OPTIMAL` |
| **Back** | `9` sets | `3x / week` (Tue, Thu, Fri) | `OPTIMAL` |
| **Shoulders** | `12` sets (`9` direct + `3` push synergist) | `3x / week` (Mon, Wed, Thu) | `OPTIMAL` |
| **Triceps** | `15` sets (`9` direct + `6` press synergist) | `3x / week` direct (Mon, Wed, Fri) | `OPTIMAL` |
| **Biceps** | `12` sets (`9` direct + `3` pull synergist) | `3x / week` direct (Tue, Thu, Sat) | `OPTIMAL` |
| **Legs** | `9` sets | `3x / week` (Tue, Wed, Sat) | `OPTIMAL` |
| **Glutes** | `12` sets (`9` direct + `3` leg synergist) | `3x / week` (Tue, Wed, Sat) | `OPTIMAL` |
| **Abs / Core** | `9` sets | `3x / week` (Mon, Thu, Fri) | `OPTIMAL` |
| **Conditioning** | `21` sets (`3` direct + `6×3` cardio blocks) | `6x / week` | `OPTIMAL` |
| **Mobility** | `15` sets (`6×2` daily + `3` Sunday rest) | `7x / week` | `OPTIMAL` |

- **Neglected Muscle Groups:** `0` (`overallCoverageScore: 100%`).
- **Tempo & RIR Prescription:** `3-1-2-0` hypertrophy tempo (`3s` eccentric, `1s` stretch pause, `2s` concentric) at `1–2` Reps in Reserve (RIR).

---

## 3. Lean Athletic 3-Milestone Proportion Engine ([physiqueArchetypes.js](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/config/physiqueArchetypes.js))

Modeled on a lean, athletic, V-taper build (low body fat with visible abdominal control, broad deltoids and lats, defined upper chest and arms without excessive bulk):

| Milestone | Shoulders : Waist | Chest : Waist | Upper Arm : Waist | Thigh : Waist | Primary Training Emphasis |
| --- | --- | --- | --- | --- | --- |
| **1. Structural Posture & Core Control** | `1.35` | `1.18` | `0.40` | `0.64` | Scapular depression/protraction, hollow-body tension, `>=2x/wk` full-body base |
| **2. V-Taper Deltoid, Lat & Upper-Chest Expansion** | `1.44` | `1.25` | `0.43` | `0.66` | Pike/elevated pike overhead pressing, wide/archer pulling, incline chest + arm volume |
| **3. Lean Defined Athletic Symmetry** | `1.52` | `1.32` | `0.46` | `0.68` | High-tension leverage progressions, unilateral control, balanced upper/lower definition |

---

## 4. Safety, Privacy & Clinical Invariants

1. **8-Joint Contraindication Matrix (`INJURY_CONTRAINDICATIONS`):**
   - Strictly filters `wrists`, `shoulders`, `elbows`, `lower_back`, `knees`, `ankles`, `neck`, and `hips` without ever falling back to unfiltered exercises.
2. **10% Weekly Volume Growth Cap & 4-Week Deload Cadence:**
   - Week-over-week working sets are capped at `<= 10%` growth (`VOLUME_GROWTH_WEEKLY_CAP_PERCENT: 10`), with automatic `-15%` volume deloads every `16` sessions.
3. **Healthy Leanness Floor (`PHYSIQUE_SAFETY_FLOOR`):**
   - Enforces `BMI >= 18.5` and `Waist-to-Height >= 0.40`. If a trainee's weight or waist ratio drops below this clinical floor, deficit and waist-reduction recommendations are paused in favor of nourishing maintenance/surplus intake.
4. **No Body-Fat `%` Estimation, No Body Comparisons & Per-Photo Opt-In (`geminiVision.service.js`):**
   - Photos remain private in auth-gated storage, EXIF-stripped, blurred by default, and deleted on account reset.
   - Visual observations run **only** when `photo.allowGroqAnalysis === true` on that specific photo, use the optional Gemini Free-Tier Vision API (`GEMINI_API_KEY`) with a deterministic trainer fallback (leaving Groq unchanged for all text/mentor/grading/TTS tasks), and strip any numeric body-fat `%` or rating text.
