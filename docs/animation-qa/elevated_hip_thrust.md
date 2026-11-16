# Animation QA — `elevated_hip_thrust` (Sofa / Bench Elevated Hip Thrust)

**Batch:** Batch 4 (Chair, Bench & Sturdy Table)  
**Shared Rig Stature:** `175 cm` (`160` SVG units, `floorY = 225`, viewBox `360×270`)  
**Camera View:** `side` (`front` coronal toggle supported)  
**Props:** Exercise Bench (`bench`: heightCm=44, lengthCm=105, padThicknessCm=8)  
**Tempo:** `down: 0.8s`, `hold: 0.5s`, `up: 0.8s`, `pause: 0.5s` (`2-1-2-0`, duration `2.6s`)  
**Adaptive Tags:** `noiseLevel: low` | `impact: none` | `spaceNeeded: standard` | `equipment: [bench]` | `difficulty: intermediate` | `movementPattern: hinge_glute` | `durationEstimate: ~3 min`

---

## 1. Biomechanical & Anatomical Fact-Check

| Claim Category | Verified Specification | Source(s) |
| :--- | :--- | :--- |
| **Primary Muscles** | `glutes` | [ACE Fitness — Hip Hinge & Glute Bridge Activation](https://www.acefitness.org/resources/everyone/exercise-library/49/glute-bridge/), [ExRx.net — Hip Extensor & Hamstring Directory](https://exrx.net/Lists/ExList/HipsWt) |
| **Secondary / Stabilisers** | `hamstrings, quadriceps` | [ACE Fitness — Hip Hinge & Glute Bridge Activation](https://www.acefitness.org/resources/everyone/exercise-library/49/glute-bridge/), [ExRx.net — Hip Extensor & Hamstring Directory](https://exrx.net/Lists/ExList/HipsWt) |
| **Start Position** | Sinks hips down toward floor to achieve deep pre-stretch across glutes | [ACE Fitness — Hip Hinge & Glute Bridge Activation](https://www.acefitness.org/resources/everyone/exercise-library/49/glute-bridge/), [ExRx.net — Hip Extensor & Hamstring Directory](https://exrx.net/Lists/ExList/HipsWt) |
| **Key Joint Angles** | Hip `129.3°–179.1°`, Knee `108.6°–137.8°`, Elbow `85.1°–91.6°`; zero ROM table violations. | [ACE Fitness — Hip Hinge & Glute Bridge Activation](https://www.acefitness.org/resources/everyone/exercise-library/49/glute-bridge/), [ExRx.net — Hip Extensor & Hamstring Directory](https://exrx.net/Lists/ExList/HipsWt) |
| **Form Cues** | Sinks hips down toward floor to achieve deep pre-stretch across glutes → Drive through heels, locking hips out horizontally with knees at 90 degrees → Keep chin tucked toward chest (do not hyperextend neck or gaze up) | [ACE Fitness — Hip Hinge & Glute Bridge Activation](https://www.acefitness.org/resources/everyone/exercise-library/49/glute-bridge/), [ExRx.net — Hip Extensor & Hamstring Directory](https://exrx.net/Lists/ExList/HipsWt) |
| **Common Mistakes** | Hyperextending lumbar spine at top; Pushing through toes instead of heels | [ACE Fitness — Hip Hinge & Glute Bridge Activation](https://www.acefitness.org/resources/everyone/exercise-library/49/glute-bridge/), [ExRx.net — Hip Extensor & Hamstring Directory](https://exrx.net/Lists/ExList/HipsWt) |
| **Prop Shape & Scale** | Exercise Bench (`bench`: heightCm=44, lengthCm=105, padThicknessCm=8) (verified `175 cm` studio ratio `1 unit = 1.09375 cm`) | `PROP_DIMENSION_SPECS_CM` |

---

## 2. Automated Validator Results (`npm run validate:exercise -- elevated_hip_thrust`)

- **Status:** `PASS` (Frames sampled: `61`)
- **Segment Length Drift:** `0%` (`0px`, strict `<= ±1%`)
- **ROM Table Compliance:** `PASS`
- **Floor Contact & Slide:** `0px` slide, `0px` floor penetration
- **Prop Solid Penetration:** `0px` (`<= 0.8px`)
- **C1 Loop Error:** `0px`
- **Muscle Highlight Parity:** Primary `[glutes]`, Secondary `[hamstrings, quadriceps]` — `100%` match to `SHARED_MUSCLE_NAMES`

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
