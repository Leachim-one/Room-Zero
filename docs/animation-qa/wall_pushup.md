# Animation QA — `wall_pushup` (Wall Push-Up)

**Batch:** Vertical Slice #2 (Wall + Floor Prop)  
**Shared Rig Stature:** `175 cm` (`160` SVG units, `floorY = 225`, viewBox `360×270`)  
**Props:** Soft-grey vertical studio `wall` (`x = 268`, `width = 68`, height `~224 cm`), continuous `floor` line (`y = 225`)  
**Tempo:** `down: 1.0s`, `hold: 0.4s`, `up: 1.0s`, `pause: 0.4s` (`duration: 2.8s`)  

---

## 1. Biomechanical & Anatomical Fact-Check

| Claim Category | Verified Specification | Source(s) |
| :--- | :--- | :--- |
| **Primary Muscles** | `pectorals`, `triceps`, `anterior_deltoid` (horizontal shoulder adduction & elbow extension) | [ExRx.net — Wall Push-Up](https://exrx.net/WeightExercises/PectoralSternal/BWWallPushup), [ACE Fitness — 5-Step Push-Up Progression](https://www.acefitness.org/resources/everyone/blog/7722/build-upper-body-strength-with-this-5-step-push-up-progression/) |
| **Secondary / Stabilisers** | `rectus_abdominis`, `rhomboids_mid_back`, `calves` | [ExRx.net — Wall Push-Up](https://exrx.net/WeightExercises/PectoralSternal/BWWallPushup), [NHS — Strength Exercises](https://www.nhs.uk/live-well/exercise/strength-and-flexibility-exercises/how-to-improve-your-strength-and-flexibility/) |
| **Start Position** | Stand roughly arm's length back facing the wall; place flat open palms on the wall surface slightly below shoulder level, torso in a rigid straight line (`~-76°`), feet planted facing toward wall. | [ACE Fitness — 5-Step Push-Up Progression](https://www.acefitness.org/resources/everyone/blog/7722/build-upper-body-strength-with-this-5-step-push-up-progression/), [NHS — Strength Exercises](https://www.nhs.uk/live-well/exercise/strength-and-flexibility-exercises/how-to-improve-your-strength-and-flexibility/) |
| **Key Joint Angles** | Elbows tuck slightly downward (~`45°` torso-to-humerus, zero flared elbows above ears); wrists maintain healthy `90°–135°` dorsiflexion with flat fingers pointing upward (`-88°`); toes dorsiflex cleanly via ball-of-foot hinge (`toeHingeDeg = -8°`) keeping all 5 toes flat on floor. | [ExRx.net — Wall Push-Up](https://exrx.net/WeightExercises/PectoralSternal/BWWallPushup) |
| **Form Cues** | Keep body rigid from ankles to ears; slowly lower chest toward wall with controlled 1.0s eccentric; press smoothly back to lockout without shrugging shoulders. | [NHS — Strength Exercises](https://www.nhs.uk/live-well/exercise/strength-and-flexibility-exercises/how-to-improve-your-strength-and-flexibility/) |
| **Common Mistakes** | Flaring elbows out to `90°`, hyperextending lower back (hip sag), or hands slipping/penetrating wall plane. | [ACE Fitness — Push-Up Guide](https://www.acefitness.org/resources/everyone/exercise-library/41/push-up/) |
| **Prop Shape & Scale** | Broad soft-grey structural interior wall panel (`224 cm` tall with plinth baseboard and contact edge at `x = 268`, width `68`); scaled accurately to `175 cm` trainee. | Internal architectural datum |

---

## 2. Automated Validator Results (`npm run validate:exercise -- wall_pushup`)

- **Frames Sampled:** `61`
- **Segment Length Drift:** `0%` (strict `<= ±1%`)
- **ROM Table Compliance:** Pass (`elbow: 47.2°–158.3°`, `hip: 164.7°–169.9°`, `knee: 146.5°–160°`, plus fixed `95°–130°` push-up wrist dorsiflexion within `[70°, 180°]`)
- **Floor & Wall Contact:** `0px` ground slide, `0px` solid wall penetration (`<= 0.8px`), `nearPalm` & `farPalm` strictly flush at wall face `x = 264..268`
- **C1 Loop Error:** `0px`
- **Muscle Highlight Parity:** Primary `[pectorals, triceps, anterior_deltoid]`, Secondary `[rectus_abdominis, rhomboids_mid_back, calves]`

---

## 3. Visual Inspection Checklist (Pre- & Post-Render)

- [x] **Head & Neck:** Aligned cleanly with straight torso plank (`headAngle = trunkDeg + 6°`); zero cranial twist.
- [x] **Elbows, Wrists & Palms:** Elbows flex smoothly downward/backward without upward shoulder shrug; flat open palms press cleanly against the soft-grey wall surface.
- [x] **Spine & Pelvis:** Rigid neutral core line in both top lockout and bottom chest-to-wall lean.
- [x] **Feet & 5 Toes:** Barefoot 5-toe feet point strictly toward the wall (`faceDir = 1`) and use the ball-of-foot hinge cleanly.
- [x] **Prop Scaling & Depth:** Soft-grey wall panel proportional to `175 cm` figure; zero penetration or floating.
