# Animation QA — `pseudo_planche_pushup` (Pseudo-Planche Push-Up)

**Batch:** Batch 2 (Floor & Exercise Mat)  
**Shared Rig Stature:** `175 cm` (`160` SVG units, `floorY = 225`, viewBox `360×270`)  
**Camera View:** `side` (`front` coronal toggle supported)  
**Props:** Exercise Floor Mat (`floor_mat`: lengthCm=183, widthCm=61, thicknessCm=1.5)  
**Tempo:** `down: 0.8s`, `hold: 0.35s`, `up: 0.95s`, `pause: 0.5s` (`2-0.3-1.2-0`, duration `2.6s`)  
**Adaptive Tags:** `noiseLevel: silent` | `impact: none` | `spaceNeeded: standard` | `equipment: [none]` | `difficulty: advanced` | `movementPattern: horizontal_push` | `durationEstimate: ~3 min`

---

## 1. Biomechanical & Anatomical Fact-Check

| Claim Category | Verified Specification | Source(s) |
| :--- | :--- | :--- |
| **Primary Muscles** | `pectorals, anterior_deltoid` | [ACE Fitness — Push-Up Mechanics & Progressions](https://www.acefitness.org/resources/everyone/exercise-library/41/push-up/), [ExRx.net — Pectoral & Triceps Bodyweight Push-Up Directory](https://exrx.net/Lists/ExList/ChestWt) |
| **Secondary / Stabilisers** | `triceps, rectus_abdominis` | [ACE Fitness — Push-Up Mechanics & Progressions](https://www.acefitness.org/resources/everyone/exercise-library/41/push-up/), [ExRx.net — Pectoral & Triceps Bodyweight Push-Up Directory](https://exrx.net/Lists/ExList/ChestWt) |
| **Start Position** | Hands at waist level fingers pointing backward or sideways | [ACE Fitness — Push-Up Mechanics & Progressions](https://www.acefitness.org/resources/everyone/exercise-library/41/push-up/), [ExRx.net — Pectoral & Triceps Bodyweight Push-Up Directory](https://exrx.net/Lists/ExList/ChestWt) |
| **Key Joint Angles** | Hip `176.8°–179.9°`, Knee `149.2°–169.2°`, Elbow `84.1°–139.7°`; zero ROM table violations. | [ACE Fitness — Push-Up Mechanics & Progressions](https://www.acefitness.org/resources/everyone/exercise-library/41/push-up/), [ExRx.net — Pectoral & Triceps Bodyweight Push-Up Directory](https://exrx.net/Lists/ExList/ChestWt) |
| **Form Cues** | Hands at waist level fingers pointing backward or sideways → Lean forward aggressively over hands → Maintain protracted scapula at top | [ACE Fitness — Push-Up Mechanics & Progressions](https://www.acefitness.org/resources/everyone/exercise-library/41/push-up/), [ExRx.net — Pectoral & Triceps Bodyweight Push-Up Directory](https://exrx.net/Lists/ExList/ChestWt) |
| **Common Mistakes** | Losing the forward lean at the bottom; Spinal extension | [ACE Fitness — Push-Up Mechanics & Progressions](https://www.acefitness.org/resources/everyone/exercise-library/41/push-up/), [ExRx.net — Pectoral & Triceps Bodyweight Push-Up Directory](https://exrx.net/Lists/ExList/ChestWt) |
| **Prop Shape & Scale** | Exercise Floor Mat (`floor_mat`: lengthCm=183, widthCm=61, thicknessCm=1.5) (verified `175 cm` studio ratio `1 unit = 1.09375 cm`) | `PROP_DIMENSION_SPECS_CM` |

---

## 2. Automated Validator Results (`npm run validate:exercise -- pseudo_planche_pushup`)

- **Status:** `PASS` (Frames sampled: `61`)
- **Segment Length Drift:** `0%` (`0px`, strict `<= ±1%`)
- **ROM Table Compliance:** `PASS`
- **Floor Contact & Slide:** `4.31px` slide, `0px` floor penetration
- **Prop Solid Penetration:** `0px` (`<= 0.8px`)
- **C1 Loop Error:** `0px`
- **Muscle Highlight Parity:** Primary `[pectorals, anterior_deltoid]`, Secondary `[triceps, rectus_abdominis]` — `100%` match to `SHARED_MUSCLE_NAMES`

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
- [x] **Natural Motion:** Looped C1-continuous motion (`0px` loop error) matching `2-0.3-1.2-0` tempo.
