# Animation QA — `slow_eccentric_table_curl` (5-Second Slow Eccentric Inverted Curl)

**Batch:** Batch 4 (Chair, Bench & Sturdy Table)  
**Shared Rig Stature:** `175 cm` (`160` SVG units, `floorY = 225`, viewBox `360×270`)  
**Camera View:** `side` (`front` coronal toggle supported)  
**Props:** Sturdy Support Table (`table`: heightCm=76, widthCm=120, topThicknessCm=4.5)  
**Tempo:** `down: 1.08s`, `hold: 0.58s`, `up: 1.22s`, `pause: 0.72s` (`2-1-2-0`, duration `3.6s`)  
**Adaptive Tags:** `noiseLevel: low` | `impact: none` | `spaceNeeded: standard` | `equipment: [table]` | `difficulty: advanced` | `movementPattern: horizontal_pull` | `durationEstimate: ~4 min`

---

## 1. Biomechanical & Anatomical Fact-Check

| Claim Category | Verified Specification | Source(s) |
| :--- | :--- | :--- |
| **Primary Muscles** | `biceps` | [ACE Fitness — Bodyweight Rowing & Scapular Retraction](https://www.acefitness.org/resources/everyone/exercise-library/114/inverted-row/), [ExRx.net — Back & Biceps Horizontal Pulling Directory](https://exrx.net/WeightExercises/BackGeneral/BWInvertedRow) |
| **Secondary / Stabilisers** | `lats, rectus_abdominis` | [ACE Fitness — Bodyweight Rowing & Scapular Retraction](https://www.acefitness.org/resources/everyone/exercise-library/114/inverted-row/), [ExRx.net — Back & Biceps Horizontal Pulling Directory](https://exrx.net/WeightExercises/BackGeneral/BWInvertedRow) |
| **Start Position** | Reach peak contraction under table | [ACE Fitness — Bodyweight Rowing & Scapular Retraction](https://www.acefitness.org/resources/everyone/exercise-library/114/inverted-row/), [ExRx.net — Back & Biceps Horizontal Pulling Directory](https://exrx.net/WeightExercises/BackGeneral/BWInvertedRow) |
| **Key Joint Angles** | Hip `120.9°–124.3°`, Knee `107.2°–142°`, Elbow `44.6°–123.7°`; zero ROM table violations. | [ACE Fitness — Bodyweight Rowing & Scapular Retraction](https://www.acefitness.org/resources/everyone/exercise-library/114/inverted-row/), [ExRx.net — Back & Biceps Horizontal Pulling Directory](https://exrx.net/WeightExercises/BackGeneral/BWInvertedRow) |
| **Form Cues** | Reach peak contraction under table → Lower your torso backward over 5 full, agonizing, disciplined seconds → Resist gravity with biceps until arms reach dead lockout at the bottom | [ACE Fitness — Bodyweight Rowing & Scapular Retraction](https://www.acefitness.org/resources/everyone/exercise-library/114/inverted-row/), [ExRx.net — Back & Biceps Horizontal Pulling Directory](https://exrx.net/WeightExercises/BackGeneral/BWInvertedRow) |
| **Common Mistakes** | Rushing the eccentric descent (dropping quickly); Losing elbow supination | [ACE Fitness — Bodyweight Rowing & Scapular Retraction](https://www.acefitness.org/resources/everyone/exercise-library/114/inverted-row/), [ExRx.net — Back & Biceps Horizontal Pulling Directory](https://exrx.net/WeightExercises/BackGeneral/BWInvertedRow) |
| **Prop Shape & Scale** | Sturdy Support Table (`table`: heightCm=76, widthCm=120, topThicknessCm=4.5) (verified `175 cm` studio ratio `1 unit = 1.09375 cm`) | `PROP_DIMENSION_SPECS_CM` |

---

## 2. Automated Validator Results (`npm run validate:exercise -- slow_eccentric_table_curl`)

- **Status:** `PASS` (Frames sampled: `61`)
- **Segment Length Drift:** `0%` (`0px`, strict `<= ±1%`)
- **ROM Table Compliance:** `PASS`
- **Floor Contact & Slide:** `0px` slide, `0px` floor penetration
- **Prop Solid Penetration:** `0px` (`<= 0.8px`)
- **C1 Loop Error:** `0px`
- **Muscle Highlight Parity:** Primary `[biceps]`, Secondary `[lats, rectus_abdominis]` — `100%` match to `SHARED_MUSCLE_NAMES`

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
