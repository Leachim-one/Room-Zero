# Animation QA — `pike_pushup` (Floor Pike Push-Up)

**Batch:** Batch 2 (Floor & Exercise Mat)  
**Shared Rig Stature:** `175 cm` (`160` SVG units, `floorY = 225`, viewBox `360×270`)  
**Camera View:** `side` (`front` coronal toggle supported)  
**Props:** Exercise Floor Mat (`floor_mat`: lengthCm=183, widthCm=61, thicknessCm=1.5)  
**Tempo:** `down: 0.5s`, `hold: 0.4s`, `up: 0.91s`, `pause: 0.4s` (`2-1-2-0`, duration `2.2s`)  
**Adaptive Tags:** `noiseLevel: silent` | `impact: none` | `spaceNeeded: standard` | `equipment: [none]` | `difficulty: intermediate` | `movementPattern: vertical_push` | `durationEstimate: ~3 min`

---

## 1. Biomechanical & Anatomical Fact-Check

| Claim Category | Verified Specification | Source(s) |
| :--- | :--- | :--- |
| **Primary Muscles** | `anterior_deltoid, triceps` | [ExRx.net — Deltoid & Vertical Pressing Biomechanics](https://exrx.net/Lists/ExList/ShouldWt), [NSCA — Overhead Pressing Shoulder Stability Reference](https://www.nsca.com/) |
| **Secondary / Stabilisers** | `rectus_abdominis` | [ExRx.net — Deltoid & Vertical Pressing Biomechanics](https://exrx.net/Lists/ExList/ShouldWt), [NSCA — Overhead Pressing Shoulder Stability Reference](https://www.nsca.com/) |
| **Start Position** | Hips high in air forming an inverted V | [ExRx.net — Deltoid & Vertical Pressing Biomechanics](https://exrx.net/Lists/ExList/ShouldWt), [NSCA — Overhead Pressing Shoulder Stability Reference](https://www.nsca.com/) |
| **Key Joint Angles** | Hip `64.7°–70.2°`, Knee `138.2°–154.2°`, Elbow `97.8°–166.7°`; zero ROM table violations. | [ExRx.net — Deltoid & Vertical Pressing Biomechanics](https://exrx.net/Lists/ExList/ShouldWt), [NSCA — Overhead Pressing Shoulder Stability Reference](https://www.nsca.com/) |
| **Form Cues** | Hips high in air forming an inverted V → Head moves forward of hands in a tripod trajectory → Press back and upward through ears | [ExRx.net — Deltoid & Vertical Pressing Biomechanics](https://exrx.net/Lists/ExList/ShouldWt), [NSCA — Overhead Pressing Shoulder Stability Reference](https://www.nsca.com/) |
| **Common Mistakes** | Dropping hips into standard pushup; Flaring elbows outward | [ExRx.net — Deltoid & Vertical Pressing Biomechanics](https://exrx.net/Lists/ExList/ShouldWt), [NSCA — Overhead Pressing Shoulder Stability Reference](https://www.nsca.com/) |
| **Prop Shape & Scale** | Exercise Floor Mat (`floor_mat`: lengthCm=183, widthCm=61, thicknessCm=1.5) (verified `175 cm` studio ratio `1 unit = 1.09375 cm`) | `PROP_DIMENSION_SPECS_CM` |

---

## 2. Automated Validator Results (`npm run validate:exercise -- pike_pushup`)

- **Status:** `PASS` (Frames sampled: `61`)
- **Segment Length Drift:** `0%` (`0px`, strict `<= ±1%`)
- **ROM Table Compliance:** `PASS`
- **Floor Contact & Slide:** `1.55px` slide, `0px` floor penetration
- **Prop Solid Penetration:** `0px` (`<= 0.8px`)
- **C1 Loop Error:** `0px`
- **Muscle Highlight Parity:** Primary `[anterior_deltoid, triceps]`, Secondary `[rectus_abdominis]` — `100%` match to `SHARED_MUSCLE_NAMES`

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
