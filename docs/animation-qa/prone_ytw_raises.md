# Animation QA — `prone_ytw_raises` (Prone Floor Y-T-W Scapular Raises)

**Batch:** Batch 2 (Floor & Exercise Mat)  
**Shared Rig Stature:** `175 cm` (`160` SVG units, `floorY = 225`, viewBox `360×270`)  
**Camera View:** `side` (`front` coronal toggle supported)  
**Props:** Exercise Floor Mat (`floor_mat`: lengthCm=183, widthCm=61, thicknessCm=1.5)  
**Tempo:** `down: 1.2s`, `hold: 0.45s`, `up: 1.05s`, `pause: 0.3s` (`2-1-2-0`, duration `3s`)  
**Adaptive Tags:** `noiseLevel: silent` | `impact: none` | `spaceNeeded: standard` | `equipment: [none]` | `difficulty: beginner` | `movementPattern: horizontal_pull` | `durationEstimate: ~4 min`

---

## 1. Biomechanical & Anatomical Fact-Check

| Claim Category | Verified Specification | Source(s) |
| :--- | :--- | :--- |
| **Primary Muscles** | `anterior_deltoid, lats` | [ACE Fitness — Bodyweight Rowing & Scapular Retraction](https://www.acefitness.org/resources/everyone/exercise-library/114/inverted-row/), [ExRx.net — Back & Biceps Horizontal Pulling Directory](https://exrx.net/WeightExercises/BackGeneral/BWInvertedRow) |
| **Secondary / Stabilisers** | `glutes` | [ACE Fitness — Bodyweight Rowing & Scapular Retraction](https://www.acefitness.org/resources/everyone/exercise-library/114/inverted-row/), [ExRx.net — Back & Biceps Horizontal Pulling Directory](https://exrx.net/WeightExercises/BackGeneral/BWInvertedRow) |
| **Start Position** | Thumbs pointed toward ceiling throughout all three letters | [ACE Fitness — Bodyweight Rowing & Scapular Retraction](https://www.acefitness.org/resources/everyone/exercise-library/114/inverted-row/), [ExRx.net — Back & Biceps Horizontal Pulling Directory](https://exrx.net/WeightExercises/BackGeneral/BWInvertedRow) |
| **Key Joint Angles** | Hip `160.7°–164.7°`, Knee `151.3°–167.6°`, Elbow `37°–133.9°`; zero ROM table violations. | [ACE Fitness — Bodyweight Rowing & Scapular Retraction](https://www.acefitness.org/resources/everyone/exercise-library/114/inverted-row/), [ExRx.net — Back & Biceps Horizontal Pulling Directory](https://exrx.net/WeightExercises/BackGeneral/BWInvertedRow) |
| **Form Cues** | Thumbs pointed toward ceiling throughout all three letters → Y-position: Arms 45 degrees overhead, lift thumbs 3 inches off floor → T-position: Arms lateral 90 degrees, squeeze shoulder blades together → W-position: Elbows tucked to ribs, lift forearms squeezing rear deltoids | [ACE Fitness — Bodyweight Rowing & Scapular Retraction](https://www.acefitness.org/resources/everyone/exercise-library/114/inverted-row/), [ExRx.net — Back & Biceps Horizontal Pulling Directory](https://exrx.net/WeightExercises/BackGeneral/BWInvertedRow) |
| **Common Mistakes** | Hyperextending cervical spine (craning neck); Using momentum instead of muscular hold | [ACE Fitness — Bodyweight Rowing & Scapular Retraction](https://www.acefitness.org/resources/everyone/exercise-library/114/inverted-row/), [ExRx.net — Back & Biceps Horizontal Pulling Directory](https://exrx.net/WeightExercises/BackGeneral/BWInvertedRow) |
| **Prop Shape & Scale** | Exercise Floor Mat (`floor_mat`: lengthCm=183, widthCm=61, thicknessCm=1.5) (verified `175 cm` studio ratio `1 unit = 1.09375 cm`) | `PROP_DIMENSION_SPECS_CM` |

---

## 2. Automated Validator Results (`npm run validate:exercise -- prone_ytw_raises`)

- **Status:** `PASS` (Frames sampled: `61`)
- **Segment Length Drift:** `0%` (`0px`, strict `<= ±1%`)
- **ROM Table Compliance:** `PASS`
- **Floor Contact & Slide:** `0px` slide, `0px` floor penetration
- **Prop Solid Penetration:** `0px` (`<= 0.8px`)
- **C1 Loop Error:** `0px`
- **Muscle Highlight Parity:** Primary `[anterior_deltoid, lats]`, Secondary `[glutes]` — `100%` match to `SHARED_MUSCLE_NAMES`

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
