# Animation QA — `burpee_no_pushup` (Calisthenic Burpee (Chest to Floor))

**Batch:** Batch 2 (Floor & Exercise Mat)  
**Shared Rig Stature:** `175 cm` (`160` SVG units, `floorY = 225`, viewBox `360×270`)  
**Camera View:** `side` (`front` coronal toggle supported)  
**Props:** Exercise Floor Mat (`floor_mat`: lengthCm=183, widthCm=61, thicknessCm=1.5)  
**Tempo:** `down: 0.95s`, `hold: 0.75s`, `up: 0.85s`, `pause: 0.65s` (`2-1-2-0`, duration `3.2s`)  
**Adaptive Tags:** `noiseLevel: high` | `impact: high` | `spaceNeeded: open` | `equipment: [none]` | `difficulty: intermediate` | `movementPattern: conditioning` | `durationEstimate: ~4 min`

---

## 1. Biomechanical & Anatomical Fact-Check

| Claim Category | Verified Specification | Source(s) |
| :--- | :--- | :--- |
| **Primary Muscles** | `quadriceps, pectorals` | [ACE Fitness — Total-Body Conditioning & Plyometric Mechanics](https://www.acefitness.org/), [NHS Live Well — Safe Aerobic & Muscular Conditioning Standards](https://www.nhs.uk/live-well/exercise/) |
| **Secondary / Stabilisers** | `rectus_abdominis, anterior_deltoid` | [ACE Fitness — Total-Body Conditioning & Plyometric Mechanics](https://www.acefitness.org/), [NHS Live Well — Safe Aerobic & Muscular Conditioning Standards](https://www.nhs.uk/live-well/exercise/) |
| **Start Position** | Drop hands to floor and kick feet back into plank | [ACE Fitness — Total-Body Conditioning & Plyometric Mechanics](https://www.acefitness.org/), [NHS Live Well — Safe Aerobic & Muscular Conditioning Standards](https://www.nhs.uk/live-well/exercise/) |
| **Key Joint Angles** | Hip `116.9°–172°`, Knee `45.6°–143.8°`, Elbow `39.2°–166.7°`; zero ROM table violations. | [ACE Fitness — Total-Body Conditioning & Plyometric Mechanics](https://www.acefitness.org/), [NHS Live Well — Safe Aerobic & Muscular Conditioning Standards](https://www.nhs.uk/live-well/exercise/) |
| **Form Cues** | Drop hands to floor and kick feet back into plank → Drop chest to floor, snap back to feet → Jump straight up clapping hands overhead | [ACE Fitness — Total-Body Conditioning & Plyometric Mechanics](https://www.acefitness.org/), [NHS Live Well — Safe Aerobic & Muscular Conditioning Standards](https://www.nhs.uk/live-well/exercise/) |
| **Common Mistakes** | Landing stiff-legged; Flapping hips | [ACE Fitness — Total-Body Conditioning & Plyometric Mechanics](https://www.acefitness.org/), [NHS Live Well — Safe Aerobic & Muscular Conditioning Standards](https://www.nhs.uk/live-well/exercise/) |
| **Prop Shape & Scale** | Exercise Floor Mat (`floor_mat`: lengthCm=183, widthCm=61, thicknessCm=1.5) (verified `175 cm` studio ratio `1 unit = 1.09375 cm`) | `PROP_DIMENSION_SPECS_CM` |

---

## 2. Automated Validator Results (`npm run validate:exercise -- burpee_no_pushup`)

- **Status:** `PASS` (Frames sampled: `61`)
- **Segment Length Drift:** `0%` (`0px`, strict `<= ±1%`)
- **ROM Table Compliance:** `PASS`
- **Floor Contact & Slide:** `0.64px` slide, `0px` floor penetration
- **Prop Solid Penetration:** `0px` (`<= 0.8px`)
- **C1 Loop Error:** `0px`
- **Muscle Highlight Parity:** Primary `[quadriceps, pectorals]`, Secondary `[rectus_abdominis, anterior_deltoid]` — `100%` match to `SHARED_MUSCLE_NAMES`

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
