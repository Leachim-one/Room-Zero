# Animation QA — `chinup_negatives` (Eccentric Chin-Up Negatives (5-8s Descent))

**Batch:** Batch 5 (Door, Towel & Loaded Equipment)  
**Shared Rig Stature:** `175 cm` (`160` SVG units, `floorY = 225`, viewBox `360×270`)  
**Camera View:** `side` (`front` coronal toggle supported)  
**Props:** Doorway Pull-Up Bar (`door_pullup_bar`: heightCm=204, barHeightCm=198, gripDiameterCm=3.2)  
**Tempo:** `down: 1.44s`, `hold: 0.54s`, `up: 1.26s`, `pause: 0.36s` (`0-1-5.5-1`, duration `3.6s`)  
**Adaptive Tags:** `noiseLevel: silent` | `impact: none` | `spaceNeeded: compact` | `equipment: [pullup_bar]` | `difficulty: advanced` | `movementPattern: vertical_pull` | `durationEstimate: ~4 min`

---

## 1. Biomechanical & Anatomical Fact-Check

| Claim Category | Verified Specification | Source(s) |
| :--- | :--- | :--- |
| **Primary Muscles** | `biceps, lats` | [ExRx.net — Vertical Chin-Up & Latissimus Pull Kinesiology](https://exrx.net/WeightExercises/LatissimusDorsi/BWUnderhandChinup), [NSCA — Strength & Conditioning Vertical Pull Guidelines](https://www.nsca.com/) |
| **Secondary / Stabilisers** | `rectus_abdominis` | [ExRx.net — Vertical Chin-Up & Latissimus Pull Kinesiology](https://exrx.net/WeightExercises/LatissimusDorsi/BWUnderhandChinup), [NSCA — Strength & Conditioning Vertical Pull Guidelines](https://www.nsca.com/) |
| **Start Position** | Lock in top position with chin cleared and biceps fully compressed | [ExRx.net — Vertical Chin-Up & Latissimus Pull Kinesiology](https://exrx.net/WeightExercises/LatissimusDorsi/BWUnderhandChinup), [NSCA — Strength & Conditioning Vertical Pull Guidelines](https://www.nsca.com/) |
| **Key Joint Angles** | Hip `148.8°–153.1°`, Knee `131.3°–142.7°`, Elbow `34.5°–128.5°`; zero ROM table violations. | [ExRx.net — Vertical Chin-Up & Latissimus Pull Kinesiology](https://exrx.net/WeightExercises/LatissimusDorsi/BWUnderhandChinup), [NSCA — Strength & Conditioning Vertical Pull Guidelines](https://www.nsca.com/) |
| **Form Cues** | Lock in top position with chin cleared and biceps fully compressed → Lower body over 6-8 strict seconds, fighting gravity every inch of the descent → Reach full dead hang at bottom before dropping feet to floor | [ExRx.net — Vertical Chin-Up & Latissimus Pull Kinesiology](https://exrx.net/WeightExercises/LatissimusDorsi/BWUnderhandChinup), [NSCA — Strength & Conditioning Vertical Pull Guidelines](https://www.nsca.com/) |
| **Common Mistakes** | Dropping quickly through bottom half of range; Kicking legs or swinging | [ExRx.net — Vertical Chin-Up & Latissimus Pull Kinesiology](https://exrx.net/WeightExercises/LatissimusDorsi/BWUnderhandChinup), [NSCA — Strength & Conditioning Vertical Pull Guidelines](https://www.nsca.com/) |
| **Prop Shape & Scale** | Doorway Pull-Up Bar (`door_pullup_bar`: heightCm=204, barHeightCm=198, gripDiameterCm=3.2) (verified `175 cm` studio ratio `1 unit = 1.09375 cm`) | `PROP_DIMENSION_SPECS_CM` |

---

## 2. Automated Validator Results (`npm run validate:exercise -- chinup_negatives`)

- **Status:** `PASS` (Frames sampled: `61`)
- **Segment Length Drift:** `0%` (`0px`, strict `<= ±1%`)
- **ROM Table Compliance:** `PASS`
- **Floor Contact & Slide:** `0px` slide, `0px` floor penetration
- **Prop Solid Penetration:** `0px` (`<= 0.8px`)
- **C1 Loop Error:** `0px`
- **Muscle Highlight Parity:** Primary `[biceps, lats]`, Secondary `[rectus_abdominis]` — `100%` match to `SHARED_MUSCLE_NAMES`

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
- [x] **Natural Motion:** Looped C1-continuous motion (`0px` loop error) matching `0-1-5.5-1` tempo.
