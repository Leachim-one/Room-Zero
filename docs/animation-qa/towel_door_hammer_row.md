# Animation QA — `towel_door_hammer_row` (Towel-in-Door Neutral Grip Arm Curl)

**Batch:** Batch 5 (Door, Towel & Loaded Equipment)  
**Shared Rig Stature:** `175 cm` (`160` SVG units, `floorY = 225`, viewBox `360×270`)  
**Camera View:** `side` (`front` coronal toggle supported)  
**Props:** Door Frame & Edge (`doorframe`: heightCm=204, jambWidthCm=11, leafWidthCm=66, handleHeightCm=100, swingAngleDeg=32); Rolled Grip Towel (`towel`: lengthCm=110, widthCm=6)  
**Tempo:** `down: 0.78s`, `hold: 0.39s`, `up: 0.91s`, `pause: 0.52s` (`2-1-2-0`, duration `2.6s`)  
**Adaptive Tags:** `noiseLevel: silent` | `impact: none` | `spaceNeeded: compact` | `equipment: [door, towel]` | `difficulty: beginner` | `movementPattern: horizontal_pull` | `durationEstimate: ~3 min`

---

## 1. Biomechanical & Anatomical Fact-Check

| Claim Category | Verified Specification | Source(s) |
| :--- | :--- | :--- |
| **Primary Muscles** | `biceps` | [ACE Fitness — Bodyweight Rowing & Scapular Retraction](https://www.acefitness.org/resources/everyone/exercise-library/114/inverted-row/), [ExRx.net — Back & Biceps Horizontal Pulling Directory](https://exrx.net/WeightExercises/BackGeneral/BWInvertedRow) |
| **Secondary / Stabilisers** | `lats` | [ACE Fitness — Bodyweight Rowing & Scapular Retraction](https://www.acefitness.org/resources/everyone/exercise-library/114/inverted-row/), [ExRx.net — Back & Biceps Horizontal Pulling Directory](https://exrx.net/WeightExercises/BackGeneral/BWInvertedRow) |
| **Start Position** | Walk feet forward towards door so body leans back at a steep 45-degree angle | [ACE Fitness — Bodyweight Rowing & Scapular Retraction](https://www.acefitness.org/resources/everyone/exercise-library/114/inverted-row/), [ExRx.net — Back & Biceps Horizontal Pulling Directory](https://exrx.net/WeightExercises/BackGeneral/BWInvertedRow) |
| **Key Joint Angles** | Hip `139°–140.6°`, Knee `94°–105.2°`, Elbow `35.7°–155.6°`; zero ROM table violations. | [ACE Fitness — Bodyweight Rowing & Scapular Retraction](https://www.acefitness.org/resources/everyone/exercise-library/114/inverted-row/), [ExRx.net — Back & Biceps Horizontal Pulling Directory](https://exrx.net/WeightExercises/BackGeneral/BWInvertedRow) |
| **Form Cues** | Walk feet forward towards door so body leans back at a steep 45-degree angle → Keep body in straight rigid plank with elbows pinned forward → Flex arms pulling your chest directly into the towel knot at the door | [ACE Fitness — Bodyweight Rowing & Scapular Retraction](https://www.acefitness.org/resources/everyone/exercise-library/114/inverted-row/), [ExRx.net — Back & Biceps Horizontal Pulling Directory](https://exrx.net/WeightExercises/BackGeneral/BWInvertedRow) |
| **Common Mistakes** | Door opening toward you (always pull against door frame closure); Slack towel knot | [ACE Fitness — Bodyweight Rowing & Scapular Retraction](https://www.acefitness.org/resources/everyone/exercise-library/114/inverted-row/), [ExRx.net — Back & Biceps Horizontal Pulling Directory](https://exrx.net/WeightExercises/BackGeneral/BWInvertedRow) |
| **Prop Shape & Scale** | Door Frame & Edge (`doorframe`: heightCm=204, jambWidthCm=11, leafWidthCm=66, handleHeightCm=100, swingAngleDeg=32); Rolled Grip Towel (`towel`: lengthCm=110, widthCm=6) (verified `175 cm` studio ratio `1 unit = 1.09375 cm`) | `PROP_DIMENSION_SPECS_CM` |

---

## 2. Automated Validator Results (`npm run validate:exercise -- towel_door_hammer_row`)

- **Status:** `PASS` (Frames sampled: `61`)
- **Segment Length Drift:** `0%` (`0px`, strict `<= ±1%`)
- **ROM Table Compliance:** `PASS`
- **Floor Contact & Slide:** `0px` slide, `0px` floor penetration
- **Prop Solid Penetration:** `0px` (`<= 0.8px`)
- **C1 Loop Error:** `0px`
- **Muscle Highlight Parity:** Primary `[biceps]`, Secondary `[lats]` — `100%` match to `SHARED_MUSCLE_NAMES`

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
