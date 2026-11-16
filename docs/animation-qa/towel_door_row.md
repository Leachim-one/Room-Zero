# Animation QA — `towel_door_row` (Towel-in-Door Horizontal Row)

**Batch:** Vertical Slice #3 (Door + Hinged Door Leaf + Lever Handle + Catenary Towel + Floor)  
**Shared Rig Stature:** `175 cm` (`160` SVG units, `floorY = 225`, viewBox `360×270`)  
**Props:**  
- `doorframe` (`side: 'left'`, `x: 76`, `width: 14`, hinged leaf swung `32°` open with recessed door panels, steel hinges, lever handle at `y=130` ~`100 cm`)  
- `towel` (wrapped around door handle anchor `[90, 128]`, `restLength = 46`, catenary sag & fold solver `towelPhysics.js` transitioning from slack-lean `0.74` to taut concentric tension `0.99`)  
- `floor` (clean studio ground datum `y=225`)  
**Tempo:** `down: 1.0s`, `hold: 0.4s`, `up: 1.0s`, `pause: 0.4s` (`duration: 2.8s`)  

---

## 1. Biomechanical & Anatomical Fact-Check

| Claim Category | Verified Specification | Source(s) |
| :--- | :--- | :--- |
| **Primary Muscles** | `lats`, `rhomboids_mid_back`, `biceps` (shoulder extension/adduction, scapular retraction, elbow flexion) | [ACE Fitness — Inverted Row Mechanics](https://www.acefitness.org/resources/everyone/exercise-library/114/inverted-row/), [ExRx.net — Bodyweight Row](https://exrx.net/WeightExercises/BackGeneral/BWInvertedRow) |
| **Secondary / Stabilisers** | `posterior_deltoid`, `forearms`, `erector_spinae`, `rectus_abdominis` | [ExRx.net — Bodyweight Row](https://exrx.net/WeightExercises/BackGeneral/BWInvertedRow), [PMC — Scapulohumeral Rowing EMG](https://pmc.ncbi.nlm.nih.gov/articles/PMC449729/) |
| **Start Position** | Face hinged door (`faceDir: -1`); feet planted flat near door base (`x=112`); wrap both hands cleanly around gripped towel (`handPose: 'grip'`); lean back onto extended arms with neutral lumbar/thoracic plank line (`~-56°`). | [ACE Fitness — Inverted Row Mechanics](https://www.acefitness.org/resources/everyone/exercise-library/114/inverted-row/) |
| **Key Joint Angles** | Concentric pull draws sternum forward toward fixed towel anchor (`shoulder` glides forward toward `146`, `trunkDeg` `-56° -> -73°`) while elbows tuck cleanly beside/behind ribs (`armBendSign: -1`) and wrists remain neutral (`~155°`) gripping taut towel. Knees track forward toward toes (`legBendSign: 1`). | [ExRx.net — Bodyweight Row](https://exrx.net/WeightExercises/BackGeneral/BWInvertedRow) |
| **Form Cues** | Keep shoulder blades depressed and pull elbows tight to sides; squeeze mid-back at peak hold (`0.4s`); control eccentric lean-back without shrugging or jerking hips. | [ACE Fitness — Inverted Row Mechanics](https://www.acefitness.org/resources/everyone/exercise-library/114/inverted-row/) |
| **Common Mistakes** | Lower back arching/sagging, shrugging upper traps during pull, feet slipping on floor, or bending wrists excessively. | [PMC — Scapulohumeral Rowing EMG](https://pmc.ncbi.nlm.nih.gov/articles/PMC449729/) |
| **Prop Shape & Scale** | Standard `204 cm` interior door frame with hinged paneled leaf and `100 cm` lever handle; folded cotton bath towel (`~110 cm`) draped smoothly from door knot into wrapped fingers without clipping door leaf/jamb. | Internal architectural datum |

---

## 2. Automated Validator Results (`npm run validate:exercise -- towel_door_row`)

- **Frames Sampled:** `61`
- **Segment Length Drift:** `0%` (`<= ±1%`)
- **ROM Table Compliance:** Pass (`elbow: 47.7°–149.5°`, `hip: 164°–171°`, `knee: 138.3°–161.3°`, neutral pulling `wrist`, `spine`)
- **Floor Contact & Slide:** `0px` slide, `0px` sinking (`nearFoot` planted at `footX = 112` & `farFoot` planted pointing left toward door base)
- **Prop Solid Penetration:** `0px` (`<= 0.8px` vs door jamb solid)
- **C1 Loop Error:** `0px`
- **Muscle Highlight Parity:** Primary `[lats, rhomboids_mid_back, biceps]`, Secondary `[posterior_deltoid, forearms, erector_spinae, rectus_abdominis]`

---

## 3. Visual Inspection Checklist (Pre- & Post-Render)

- [x] **Head & Neck:** Aligned symmetrically with inclined plank posture; bald head planes clean.
- [x] **Elbows, Wrists & Grip Hands:** Elbows retract downward/backward beside torso; wrapped `'grip'` hands hold towel end naturally with thumb opposition.
- [x] **Towel Physics & Door Prop:** Door frame, hinged paneled leaf, hinges, and lever handle clearly recognizable in soft-grey studio style; towel shows natural folds, knot, draped tail, and tightens cleanly under pull tension.
- [x] **Feet & 5 Toes:** Barefoot 5-toe feet planted securely near door base pointing left (`faceDir = -1`), knees tracking cleanly over toes.
