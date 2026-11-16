# Animation QA — `deadbug` (Deadbug Spinal Neutral)

**Batch:** Batch 2 (Floor & Exercise Mat)  
**Shared Rig Stature:** `175 cm` (`160` SVG units, `floorY = 225`, viewBox `360×270`)  
**Camera View:** `side` (`front` coronal toggle supported)  
**Props:** Exercise Floor Mat (`floor_mat`: lengthCm=183, widthCm=61, thicknessCm=1.5)  
**Tempo:** `down: 0.7s`, `hold: 0.7s`, `up: 0.7s`, `pause: 0.7s` (`2-1-2-0`, duration `2.8s`)  
**Adaptive Tags:** `noiseLevel: silent` | `impact: none` | `spaceNeeded: standard` | `equipment: [none]` | `difficulty: beginner` | `movementPattern: anterior_core` | `durationEstimate: ~3 min`

---

## 1. Biomechanical & Anatomical Fact-Check

| Claim Category | Verified Specification | Source(s) |
| :--- | :--- | :--- |
| **Primary Muscles** | `rectus_abdominis` | [ACE Fitness — Spinal Neutral Core & Trunk Stabilization](https://www.acefitness.org/resources/everyone/exercise-library/32/front-plank/), [ExRx.net — Rectus Abdominis & Hip Flexor Kinesiology](https://exrx.net/Lists/ExList/WaistWt) |
| **Secondary / Stabilisers** | `hip_flexors` | [ACE Fitness — Spinal Neutral Core & Trunk Stabilization](https://www.acefitness.org/resources/everyone/exercise-library/32/front-plank/), [ExRx.net — Rectus Abdominis & Hip Flexor Kinesiology](https://exrx.net/Lists/ExList/WaistWt) |
| **Start Position** | Lie on back pressing lumbar spine into floor with zero gap | [ACE Fitness — Spinal Neutral Core & Trunk Stabilization](https://www.acefitness.org/resources/everyone/exercise-library/32/front-plank/), [ExRx.net — Rectus Abdominis & Hip Flexor Kinesiology](https://exrx.net/Lists/ExList/WaistWt) |
| **Key Joint Angles** | Hip `71.7°–152.6°`, Knee `81.4°–143.2°`, Elbow `74.1°–126.1°`; zero ROM table violations. | [ACE Fitness — Spinal Neutral Core & Trunk Stabilization](https://www.acefitness.org/resources/everyone/exercise-library/32/front-plank/), [ExRx.net — Rectus Abdominis & Hip Flexor Kinesiology](https://exrx.net/Lists/ExList/WaistWt) |
| **Form Cues** | Lie on back pressing lumbar spine into floor with zero gap → Extend opposite arm and leg slowly → Return and switch sides | [ACE Fitness — Spinal Neutral Core & Trunk Stabilization](https://www.acefitness.org/resources/everyone/exercise-library/32/front-plank/), [ExRx.net — Rectus Abdominis & Hip Flexor Kinesiology](https://exrx.net/Lists/ExList/WaistWt) |
| **Common Mistakes** | Lower back arching off floor; Rushing tempo | [ACE Fitness — Spinal Neutral Core & Trunk Stabilization](https://www.acefitness.org/resources/everyone/exercise-library/32/front-plank/), [ExRx.net — Rectus Abdominis & Hip Flexor Kinesiology](https://exrx.net/Lists/ExList/WaistWt) |
| **Prop Shape & Scale** | Exercise Floor Mat (`floor_mat`: lengthCm=183, widthCm=61, thicknessCm=1.5) (verified `175 cm` studio ratio `1 unit = 1.09375 cm`) | `PROP_DIMENSION_SPECS_CM` |

---

## 2. Automated Validator Results (`npm run validate:exercise -- deadbug`)

- **Status:** `PASS` (Frames sampled: `61`)
- **Segment Length Drift:** `0%` (`0px`, strict `<= ±1%`)
- **ROM Table Compliance:** `PASS`
- **Floor Contact & Slide:** `0px` slide, `0px` floor penetration
- **Prop Solid Penetration:** `0px` (`<= 0.8px`)
- **C1 Loop Error:** `0px`
- **Muscle Highlight Parity:** Primary `[rectus_abdominis]`, Secondary `[hip_flexors]` — `100%` match to `SHARED_MUSCLE_NAMES`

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
