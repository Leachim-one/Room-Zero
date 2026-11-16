# Animation QA — `bodyweight_squat` (Deep Bodyweight Squat)

**Batch:** Vertical Slice #1 (Free-Standing Floor)  
**Shared Rig Stature:** `175 cm` (`160` SVG units, `floorY = 225`, viewBox `360×270`)  
**Props:** `floor` (clean white studio floor plane, width `360` SVG units)  
**Tempo:** `down: 1.1s`, `hold: 0.5s`, `up: 1.0s`, `pause: 0.4s` (`duration: 3.0s`)  

---

## 1. Biomechanical & Anatomical Fact-Check

| Claim Category | Verified Specification | Source(s) |
| :--- | :--- | :--- |
| **Primary Muscles** | `quadriceps`, `glutes` (gluteus maximus concentric hip extension & quadriceps knee extension) | [ACE Fitness — Bodyweight Squat](https://www.acefitness.org/resources/everyone/exercise-library/135/bodyweight-squat/), [ExRx.net — Bodyweight Squat](https://exrx.net/WeightExercises/Quadriceps/BWSquat) |
| **Secondary / Stabilisers** | `hamstrings`, `adductors`, `erector_spinae`, `rectus_abdominis`, `calves` | [ExRx.net — Bodyweight Squat](https://exrx.net/WeightExercises/Quadriceps/BWSquat), [NSCA — Squat Technique & Biomechanics](https://www.nsca.com/education/articles/kinetic-select/the-back-squat/) |
| **Start Position** | Upright standing posture, heels and all 5 toes planted shoulder-width, arms relaxed down before raising horizontally for anterior counterbalance. | [ACE Fitness — Bodyweight Squat](https://www.acefitness.org/resources/everyone/exercise-library/135/bodyweight-squat/) |
| **Key Joint Angles** | Knees flex smoothly from `~173°` standing down below parallel (`~56–70°` internal knee flexion); hips flex cleanly as glutes shift posteriorly; torso remains neutral (`~-89°` standing to `~-56°` hole, parallel to tibial shin angle). | [ExRx.net — Bodyweight Squat](https://exrx.net/WeightExercises/Quadriceps/BWSquat), [ACE Fitness — Bodyweight Squat](https://www.acefitness.org/resources/everyone/exercise-library/135/bodyweight-squat/) |
| **Form Cues** | Keep entire foot (heel, ball, and 5 toes) planted flat; track knees aligned over toes; brace core and lift arms straight ahead to counterbalance at bottom depth. | [ACE Fitness — Bodyweight Squat](https://www.acefitness.org/resources/everyone/exercise-library/135/bodyweight-squat/) |
| **Common Mistakes** | Heels rising off floor, dynamic knee valgus (caving inward), or lumbar rounding ("butt wink") at depth. | [ExRx.net — Bodyweight Squat](https://exrx.net/WeightExercises/Quadriceps/BWSquat) |
| **Prop Shape & Scale** | Bodyweight only; flat continuous floor line at reference `0 cm` datum. | Internal standard studio datum |

---

## 2. Automated Validator Results (`npm run validate:exercise -- bodyweight_squat`)

- **Frames Sampled:** `61`
- **Segment Length Drift:** `0%` (strict `<= ±1%`)
- **ROM Table Compliance:** Pass (`hip`, `knee`, `ankle`, `toeHinge`, `spineLumbar`, `spineThoracic`, `shoulder`, `elbow`, `wrist`)
- **Floor Contact & Slide:** `0px` slide, `0px` sinking (`nearFoot` & `farFoot` planted across 100% of cycle)
- **Prop Solid Penetration:** `0px` (`<= 0.8px`)
- **Canvas Framing:** Strictly within `360×270` at constant `175 cm` stature
- **C1 Loop Error:** `0px` (`t=0` matches `t=1`)
- **Muscle Highlight Parity:** Primary `[quadriceps, glutes]`, Secondary `[hamstrings, adductors, erector_spinae, rectus_abdominis, calves]` — exact match to `SHARED_MUSCLE_NAMES`.

---

## 3. Visual Inspection Checklist (Pre- & Post-Render)

- [x] **Head & Neck:** Bald expressionless head upright with sternocleidomastoid neck anchored cleanly into thorax.
- [x] **Shoulders, Arms, Wrists & Hands:** Shoulders level; open 5-finger articulated hands counterbalance naturally as hips descend.
- [x] **Spine & Pelvis:** 3-segment neutral spine without lumbar collapse; matte black shorts with translucent hip cutaway highlight when glutes fire.
- [x] **Knees, Ankles & 5 Toes:** Barefoot 5-toe feet stay flat on the floor line (`y=225`); knees track over toes.
- [x] **Clean White Studio & Shadow:** White backdrop with ground contact shadow centered under planted feet.
