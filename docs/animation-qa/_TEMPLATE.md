# Animation QA — `<exercise-id>` (`<Exercise Display Name>`)

**Batch:** Batch `<N>` (`<Prop Category>`)  
**Shared Rig Stature:** `175 cm` (`160` SVG units, `floorY = 225`, viewBox `360×270`)  
**Camera View:** `side` (`front` toggle supported)  
**Props:** `<Prop list with verified cm dimensions from PROP_DIMENSION_SPECS_CM>`  
**Tempo:** `down: <s>`, `hold: <s>`, `up: <s>`, `pause: <s>` (`notation`)  
**Adaptive Tags:** `noiseLevel: <silent|low|moderate|high>` | `impact: <none|low|high>` | `spaceNeeded: <compact|standard|open>` | `equipment: [<tags>]` | `difficulty: <level>` | `movementPattern: <pattern>` | `durationEstimate: <label>`

---

## 1. Biomechanical & Anatomical Fact-Check

| Claim Category | Verified Specification | Source(s) (`>= 2` Reputable URLs) |
| :--- | :--- | :--- |
| **Primary Muscles** | `<Shared 21-muscle canonical list>` | `[Source 1](https://...)`, `[Source 2](https://...)` |
| **Secondary / Stabilisers** | `<Shared 21-muscle canonical list>` | `[Source 1](https://...)` |
| **Start Position** | `<Joint setup & support contact points>` | `[Source 1](https://...)`, `[Source 2](https://...)` |
| **Key Joint Angles** | `<Start -> Peak ROM across hip, knee, ankle, elbow, wrist, spine>` | `[Source 2](https://...)` |
| **Form Cues** | `<Step-by-step execution cues>` | `[Source 1](https://...)` |
| **Common Mistakes** | `<Key form errors to avoid>` | `[Source 1](https://...)` |
| **Prop Shape & Scale** | `<Real-world cm specs & support/solid constraints>` | `PROP_DIMENSION_SPECS_CM` |

---

## 2. Automated Validator Results (`npm run validate:exercise -- <exercise-id>`)

- **Frames Sampled:** `61`
- **Segment Length Drift:** `0%` (`<= ±1%`)
- **ROM Table Compliance:** `PASS`
- **Floor Contact & Slide:** `0px` slide, `0px` sinking
- **Prop Solid Penetration:** `0px` (`<= 0.8px`)
- **C1 Loop Error:** `0px`
- **Muscle Highlight Parity:** `100%` match between `EXERCISE_REGISTRY` and `AnatomicalRig`

---

## 3. 13-Point Visual Inspection Checklist

- [ ] **Head & Neck:** Aligned symmetrically with spine; bald expressionless head with cranial/jaw planes and clean neck anchor.
- [ ] **Shoulders:** Level/oriented anatomically without scapular impingement or socket gaps.
- [ ] **Upper Arms & Elbows:** Smooth joint continuity; no hyperextension or circular rivet outline rings.
- [ ] **Forearms & Wrists:** Neutral alignment or safe dorsiflexion (`>= 70°` for pushing); zero twist.
- [ ] **Hands & Fingers:** Articulated `'open'`, `'flat_palm'`, or wrapped `'grip'` around props (`0` floating/clipping).
- [ ] **Torso & Spine:** 3-segment spine (`lumbar`, `thoracic`, `cervical`) matches cue curve cleanly.
- [ ] **Pelvis & Black Shorts:** Tailored athletic shorts contour with glute/hip cutaway active highlights when recruited.
- [ ] **Thighs & Knees:** Volumetric quads/hamstrings/adductors; knees track cleanly over toes without dark joint rings.
- [ ] **Shins & Ankles:** Sculpted calf/tibialis; smooth anatomical ankle transition.
- [ ] **Feet & 5 Toes:** Barefoot with all 5 defined toes and ball-of-foot hinge cleanly contacting floor/prop.
- [ ] **Depth Layering & Props:** Soft-grey props scaled to `175 cm` figure with proper behind/foreground layering and zero clipping.
- [ ] **Studio Backdrop & Contrast:** Pure white studio canvas (`#ffffff`) with ground contact shadow and contraction-pulsing red/orange muscles.
- [ ] **Natural Motion:** Smooth looped velocity curve matching `tempo`, `Start -> Mid/Peak -> End` contact sheet inspected.
