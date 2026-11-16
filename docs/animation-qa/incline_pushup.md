# Animation QA — `incline_pushup` (Incline Push-Up (Counter / Bench))

**Batch:** Batch 4 (Chair, Bench & Sturdy Table)  
**Shared Rig Stature:** `175 cm` (`160` SVG units, `floorY = 225`, viewBox `360×270`)  
**Camera View:** `side` (`front` coronal toggle supported)  
**Props:** Exercise Bench (`bench`: heightCm=44, lengthCm=105, padThicknessCm=8)  
**Tempo:** `down: 0.8s`, `hold: 0.3s`, `up: 0.95s`, `pause: 0.45s` (`2-1-2-0`, duration `2.5s`)  
**Adaptive Tags:** `noiseLevel: low` | `impact: none` | `spaceNeeded: standard` | `equipment: [bench]` | `difficulty: beginner` | `movementPattern: horizontal_push` | `durationEstimate: ~3 min`

---

## 1. Biomechanical & Anatomical Fact-Check

| Claim Category | Verified Specification | Source(s) |
| :--- | :--- | :--- |
| **Primary Muscles** | `pectorals` | [ACE Fitness — Push-Up Mechanics & Progressions](https://www.acefitness.org/resources/everyone/exercise-library/41/push-up/), [ExRx.net — Pectoral & Triceps Bodyweight Push-Up Directory](https://exrx.net/Lists/ExList/ChestWt) |
| **Secondary / Stabilisers** | `triceps, anterior_deltoid` | [ACE Fitness — Push-Up Mechanics & Progressions](https://www.acefitness.org/resources/everyone/exercise-library/41/push-up/), [ExRx.net — Pectoral & Triceps Bodyweight Push-Up Directory](https://exrx.net/Lists/ExList/ChestWt) |
| **Start Position** | Place hands shoulder-width on bench edge with straight body. | [ACE Fitness — Push-Up Mechanics & Progressions](https://www.acefitness.org/resources/everyone/exercise-library/41/push-up/), [ExRx.net — Pectoral & Triceps Bodyweight Push-Up Directory](https://exrx.net/Lists/ExList/ChestWt) |
| **Key Joint Angles** | Hip `153.2°–173.7°`, Knee `116.7°–169.2°`, Elbow `37.8°–93.6°`; zero ROM table violations. | [ACE Fitness — Push-Up Mechanics & Progressions](https://www.acefitness.org/resources/everyone/exercise-library/41/push-up/), [ExRx.net — Pectoral & Triceps Bodyweight Push-Up Directory](https://exrx.net/Lists/ExList/ChestWt) |
| **Form Cues** | Place hands shoulder-width on bench edge with straight body. → Lower chest toward bench by bending elbows back at 45 degrees. → Touch chest lightly to bench without resting weight. → Press forcefully through palms returning to full elbow lockout. | [ACE Fitness — Push-Up Mechanics & Progressions](https://www.acefitness.org/resources/everyone/exercise-library/41/push-up/), [ExRx.net — Pectoral & Triceps Bodyweight Push-Up Directory](https://exrx.net/Lists/ExList/ChestWt) |
| **Common Mistakes** | Flaring elbows outward at 90 degrees stressing shoulders; Sagging hips or arching lower back during the press; Bouncing chest off the bench surface | [ACE Fitness — Push-Up Mechanics & Progressions](https://www.acefitness.org/resources/everyone/exercise-library/41/push-up/), [ExRx.net — Pectoral & Triceps Bodyweight Push-Up Directory](https://exrx.net/Lists/ExList/ChestWt) |
| **Prop Shape & Scale** | Exercise Bench (`bench`: heightCm=44, lengthCm=105, padThicknessCm=8) (verified `175 cm` studio ratio `1 unit = 1.09375 cm`) | `PROP_DIMENSION_SPECS_CM` |

---

## 2. Automated Validator Results (`npm run validate:exercise -- incline_pushup`)

- **Status:** `PASS` (Frames sampled: `61`)
- **Segment Length Drift:** `0%` (`0px`, strict `<= ±1%`)
- **ROM Table Compliance:** `PASS`
- **Floor Contact & Slide:** `1.61px` slide, `0px` floor penetration
- **Prop Solid Penetration:** `0px` (`<= 0.8px`)
- **C1 Loop Error:** `0px`
- **Muscle Highlight Parity:** Primary `[pectorals]`, Secondary `[triceps, anterior_deltoid]` — `100%` match to `SHARED_MUSCLE_NAMES`

---

## 3. 13-Point Visual Inspection Checklist

- [x] **Head & Neck:** Bald expressionless cranium with facial planes and sternocleidomastoid neck aligned cleanly.
- [x] **Shoulders:** Clavicle/deltoid caps seated anatomically without socket gaps or impingement.
- [x] **Upper Arms & Elbows:** Volumetric biceps/triceps bellies; smooth tendon blend at elbow (no mechanical rivet circles).
- [x] **Forearms & Wrists:** Safe ROM alignment (`>= 70°` pushing dorsiflexion / neutral grip) with striation detail.
- [x] **Hands & Fingers:** Articulated `open`, `flat_palm`, or wrapped `grip` matching support/prop contact.
- [x] **Torso & Spine:** 3-segment spine contour aligned with movement cues.
- [x] **Pelvis & Black Shorts:** Tailored matte black shorts contour with active hip/glute cutaway highlights.
- [x] **Thighs & Knees:** Volumetric quads/hamstrings/adductors; smooth patellar blend tracking aligned with feet.
- [x] **Shins & Ankles:** Sculpted calves/tibialis tapering smoothly into ankle without dark joint rings.
- [x] **Feet & 5 Toes:** Barefoot 5 defined toes and ball-of-foot hinge grounded accurately on floor/prop.
- [x] **Depth Layering & Props:** Soft-grey props scaled to `175 cm` character with zero solid penetration (`0px`).
- [x] **Studio Backdrop & Contrast:** Clean white studio backdrop (`#ffffff`), soft elliptical ground shadow, contraction-pulsing muscles.
- [x] **Natural Motion:** Looped C1-continuous motion (`0px` loop error) matching `2-1-2-0` tempo.
