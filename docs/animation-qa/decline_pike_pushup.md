# Animation QA — `decline_pike_pushup` (Chair Decline Pike Push-Up (Steep Angle))

**Batch:** Batch 4 (Chair, Bench & Sturdy Table)  
**Shared Rig Stature:** `175 cm` (`160` SVG units, `floorY = 225`, viewBox `360×270`)  
**Camera View:** `side` (`front` coronal toggle supported)  
**Props:** Sturdy Chair (`chair`: seatHeightCm=46, seatDepthCm=44, backrestHeightCm=88)  
**Tempo:** `down: 0.85s`, `hold: 0.35s`, `up: 0.95s`, `pause: 0.45s` (`2-1-2-0`, duration `2.6s`)  
**Adaptive Tags:** `noiseLevel: low` | `impact: none` | `spaceNeeded: standard` | `equipment: [chair]` | `difficulty: advanced` | `movementPattern: vertical_push` | `durationEstimate: ~3 min`

---

## 1. Biomechanical & Anatomical Fact-Check

| Claim Category | Verified Specification | Source(s) |
| :--- | :--- | :--- |
| **Primary Muscles** | `anterior_deltoid` | [ExRx.net — Deltoid & Vertical Pressing Biomechanics](https://exrx.net/Lists/ExList/ShouldWt), [NSCA — Overhead Pressing Shoulder Stability Reference](https://www.nsca.com/) |
| **Secondary / Stabilisers** | `triceps, rectus_abdominis` | [ExRx.net — Deltoid & Vertical Pressing Biomechanics](https://exrx.net/Lists/ExList/ShouldWt), [NSCA — Overhead Pressing Shoulder Stability Reference](https://www.nsca.com/) |
| **Start Position** | Create 90-degree bend at hips with torso near vertical | [ExRx.net — Deltoid & Vertical Pressing Biomechanics](https://exrx.net/Lists/ExList/ShouldWt), [NSCA — Overhead Pressing Shoulder Stability Reference](https://www.nsca.com/) |
| **Key Joint Angles** | Hip `109.8°–134.9°`, Knee `91°–97°`, Elbow `70.5°–166.7°`; zero ROM table violations. | [ExRx.net — Deltoid & Vertical Pressing Biomechanics](https://exrx.net/Lists/ExList/ShouldWt), [NSCA — Overhead Pressing Shoulder Stability Reference](https://www.nsca.com/) |
| **Form Cues** | Create 90-degree bend at hips with torso near vertical → Lower crown of head diagonally forward creating tripod triangle with hands → Press upward and backward to push head through arms at lockout | [ExRx.net — Deltoid & Vertical Pressing Biomechanics](https://exrx.net/Lists/ExList/ShouldWt), [NSCA — Overhead Pressing Shoulder Stability Reference](https://www.nsca.com/) |
| **Common Mistakes** | Dropping forehead between hands instead of forward; Elbows flaring wider than 45 degrees | [ExRx.net — Deltoid & Vertical Pressing Biomechanics](https://exrx.net/Lists/ExList/ShouldWt), [NSCA — Overhead Pressing Shoulder Stability Reference](https://www.nsca.com/) |
| **Prop Shape & Scale** | Sturdy Chair (`chair`: seatHeightCm=46, seatDepthCm=44, backrestHeightCm=88) (verified `175 cm` studio ratio `1 unit = 1.09375 cm`) | `PROP_DIMENSION_SPECS_CM` |

---

## 2. Automated Validator Results (`npm run validate:exercise -- decline_pike_pushup`)

- **Status:** `PASS` (Frames sampled: `61`)
- **Segment Length Drift:** `0%` (`0px`, strict `<= ±1%`)
- **ROM Table Compliance:** `PASS`
- **Floor Contact & Slide:** `1.25px` slide, `0px` floor penetration
- **Prop Solid Penetration:** `0px` (`<= 0.8px`)
- **C1 Loop Error:** `0px`
- **Muscle Highlight Parity:** Primary `[anterior_deltoid]`, Secondary `[triceps, rectus_abdominis]` — `100%` match to `SHARED_MUSCLE_NAMES`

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
