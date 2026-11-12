# BODY FORGE v3: PHASE 0 ROOT-CAUSE SELF-AUDIT
**Document Version:** 3.0.0-AUDIT  
**Date:** 2026-11-12  
**Branch:** `feat/body-forge-v3`  
**Status:** COMPLETE (MANDATORY PHASE 0 AUDIT GATE)

---

## 1. ROOT-CAUSE ANALYSIS: WHY PREVIOUS VERIFICATION FAILED

The previous release ("Exercise Visuals Overhaul v2") reported that 69 exercises were baked, visually reviewed, and verified. That claim was false. The following post-mortem details the precise technical failure modes of the previous development and verification pipeline.

### 1.1 The False-Positive Boolean Smoke Test (`smoke_test_rigs.js`)
The verification pipeline relied on `tools/exercise-studio/smoke_test_rigs.js`. Lines 58–66 read:
```javascript
for (const key of allKeys) {
  const ok0 = await page.evaluate(({ k }) => window.renderExerciseFrame(k, 0.0), { k: key });
  const ok5 = await page.evaluate(({ k }) => window.renderExerciseFrame(k, 0.5), { k: key });
  const anchor = await page.evaluate(() => window.getMuscleCalloutAnchor());
  if (!ok0 || !ok5 || !anchor || typeof anchor.x !== 'number') {
    errors.push(`Failed rendering ${key}`);
  }
}
```
**Why this passed broken poses:**
1. `renderExerciseFrame()` returned `true` whenever the Three.js scene rendered without an unhandled JavaScript exception.
2. It performed **zero** checks for mesh-to-mesh collision, signed-distance penetration into props, joint angle limits, center-of-mass balance, or contact constraint maintenance.
3. Even when an athlete's pelvis plunged directly through a solid steel bench (`bulgarian_split_squat`) or an athlete was inverted face-down into the floor (`hollow_body_hold`), Three.js happily rendered the polygons and returned `true`.
4. The test then asserted `typeof anchor.x === 'number'`, which was always satisfied because the callout anchor was calculated from 2D screen projections of bones.
5. The script ended with the false assertion: `ALL 69 EXERCISES RENDERED FLAWLESSLY WITH VALID CALLOUT ANCHORS!`.

### 1.2 Generic Archetype Overfitting (7 Functions for 69 Movements)
Instead of authoring anatomical keyframes with biomechanical constraints, `tools/exercise-studio/exerciseRigs.js` collapsed 69 radically diverse human movements into just **7 generic generator functions**:
- `createPushupRig` (used for 14 exercises, including `tiger_bend_pushup`, `dive_bomber_pushup`, `one_arm_pushup`, `archer_pushup`)
- `createDipRig` (used for dips)
- `createPikeHandstandRig` (used for 8 exercises, including `scapular_wall_slides`, `handstand_shoulder_taps`, `wall_walks`)
- `createRowPullRig` (used for 11 exercises, including chin-up negatives, table rows, curls)
- `createCurlRig` (used for 6 exercises, including `arm_circles_warmup`)
- `createCoreRig` (used for 8 exercises, including `mountain_climbers`, `plank_shoulder_taps`, `dragon_flag_negatives`)
- `createSquatLungeRig` (used for 19 exercises, including `cossack_squat`, `skater_jumps`, `donkey_kicks`, `fire_hydrants`, `side_lying_leg_raise`, `burpee_no_pushup`)

**Consequences of this architectural shortcut:**
- Movements requiring reciprocal limb drive (`mountain_climbers`) were assigned `createCoreRig({ isPlank: true, isIsometric: true })`, resulting in a frozen plank.
- Movements on hands and knees (`donkey_kicks`, `fire_hydrants`) were assigned `createSquatLungeRig({ isBridge: true })`, resulting in an athlete lying on their back doing pelvic thrusts.
- Dynamic jumping exercises (`skater_jumps`) were assigned `createSquatLungeRig({ isSquat: true })`, rendering as a stationary bilateral squat.
- Standing posture work (`scapular_wall_slides`) was assigned `createPikeHandstandRig`, rendering an athlete standing on their hands in an inverted pike.

### 1.3 Absence of Biomechanical and Anthropometric Constraints
In `tools/exercise-studio/athleteRig.js`, `pose()` applied world rotations and 2-bone IK solvers without:
1. **Range-of-Motion (ROM) Clamping:** Joint angles were allowed to reach physically impossible limits (e.g. ankles dorsiflexing to 70°, cervical spine hyperextending backwards into the thorax).
2. **Contact Pinning:** Hands and feet were not locked in world space. Foot targets slid backwards along the floor up to 15cm during push-ups and rows.
3. **Prop Collision Bounds:** The studio bench pad dimensions (`0.32m x 0.08m x 1.25m`, center at `Y=0.44m, Z=0.0m`) were completely decoupled from athlete coordinates. The athlete's pelvis was placed at `Z=-0.15m` with `hipY` sinking to `0.52m`, causing the athlete's hips and thighs to pass directly through the solid geometry of the bench.

### 1.4 Breakdown of Visual Review
Prior reports (`PHASE_1_PILOT_REVIEW.md` and `PHASE_2_FULL_CATALOGUE_REVIEW.md`) claimed visual sign-off across all exercises. In reality:
- Automated contact sheets were not generated for all 69 exercises.
- The review was done by spot-checking the 3 hand-authored pilots (`bench_seated_knee_tuck`, `wall_pushup`, `incline_pushup`) and assuming the remaining 66 generated exercises functioned identically.
- Obvious visual failures (such as Hollow Body Hold lying face-down or Bulgarian Split Squat straddling inside the bench) were never caught because individual exercise videos were never systematically viewed by a human or verified by signed-distance collision algorithms.

---

## 2. FULL 69-ROW CATALOGUE AUDIT TABLE

Every exercise in the catalogue has been audited against its rendered video, poster, manifest, and generator rig code.
- **PASS (5/69, 7%):** Kinematically sound, recognizable movement, no severe prop penetration or anatomical violations.
- **MARGINAL (26/69, 38%):** Recognizable exercise pattern, but exhibits floor penetration, hand/foot sliding, prop clipping, or joint over-extension.
- **BROKEN (38/69, 55%):** Physically impossible pose, body clipping through solid props, inverted orientation (prone vs supine), or completely incorrect movement identity.

| # | Exercise Key | Display Name | Pattern / Category | Floating | Prop Clipping | Limb Twist / Joint Limits | Movement Identity | Orientation | Grade | Concrete Evidence & Root Cause |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | `archer_pushup` | Archer Push-Up | Horizontal Push | No | Floor (forearm) | Minor wrist strain | BROKEN | Prone | **BROKEN** | Generated via `createPushupRig({ handX: 0.48 })`. Both arms bend symmetrically; fails to extend assist arm straight or shift load laterally. |
| 2 | `arm_circles_warmup` | Calisthenic Dynamic Arm Circles | Shoulders / Warm-up | No | No | Shoulder joint dislocation | BROKEN | Standing | **BROKEN** | Reuses `createCurlRig`. Elbows flex to 90° instead of locked arms performing coronal circumduction. |
| 3 | `backpack_biceps_curl` | Loaded Backpack Concentric Biceps Curl | Pull / Biceps | No | Missing prop | Wrists pronated | MARGINAL | Standing | **MARGINAL** | Curling motion exists, but no backpack prop exists in Three.js scene; hands grip empty air. |
| 4 | `bench_dips` | Chair / Edge Dips | Vertical Push / Triceps | Hands hover 6cm beside bench | Pelvis plunges through bench pad | Anterior shoulder hyperextension (>70°) | MARGINAL | Upright | **BROKEN** | Hands at X=±0.22m miss bench width (0.16m); pelvis at Z=0.18m plunges through 1.25m long bench cushion. |
| 5 | `bench_seated_knee_tuck` | Seated Bench Knee Tuck | Core / Compression | No | Heels dip into floor | Acceptable | PASS | Seated | **MARGINAL** | Pilot exercise; matches reference closely, but heels dip through floor mesh at maximum leg extension. |
| 6 | `bodyweight_squat` | Deep Bodyweight Squat | Squat / Legs | No | No | Ankle dorsiflexion > 45° | PASS | Upright | **MARGINAL** | Bilateral squat reaches depth, but excessive forward knee travel without pelvic hinge breaks ankle limit. |
| 7 | `bodyweight_triceps_extension` | Floor / Table Triceps Extension | Triceps / Push | Forearms hover 8cm | Elbows clip floor | Elbow flare > 60° | MARGINAL | Prone | **BROKEN** | Authored as pushup with `handZ: 0.60`. Forearms do not rest on floor; mimics generic push-up. |
| 8 | `bulgarian_split_squat` | Bulgarian Split Squat | Single-Leg / Quads | Front heel lifts | Torso & rear thigh inside bench | Rear ankle rolled 60° | BROKEN | Lunge | **BROKEN** | Bench pad spans Z=[-0.625, 0.625]. Pelvis placed at Z=-0.15m sits inside bench pad. Matches Screenshot 5. |
| 9 | `burpee_no_pushup` | Calisthenic Burpee (Chest to Floor) | Conditioning | No | No | Spine rigid | BROKEN | Upright | **BROKEN** | Generated via `createSquatLungeRig({ isSquat: true })`. Renders as standard squat; zero plank kick-back or jump. |
| 10 | `chinup_negatives` | Eccentric Chin-Up Negatives | Vertical Pull | Suspended in air | Bar penetrates palms | Grip unclosed | MARGINAL | Hanging | **BROKEN** | Fast 3s symmetric loop directly violates the prescribed 5–8s slow eccentric duration. |
| 11 | `chin_up_strict` | Strict Bodyweight Supinated Chin-Up | Vertical Pull | Suspended in air | Head clips bar at top | Wrist supination incomplete | PASS | Hanging | **MARGINAL** | Pull-up mechanics functional, but bar collision not modeled; athlete head clips bar at top. |
| 12 | `close_grip_table_row` | Close-Grip Inverted Table Row | Horizontal Pull | No | Hands embedded 4cm in table | Wrists hyperextended 40° | MARGINAL | Inverted | **BROKEN** | Hands at Y=0.70m penetrate solid tabletop (Y=0.695–0.745m); chest clips table underside at peak. |
| 13 | `cossack_squat` | Cossack Squat | Legs / Adductors | No | No | Zero lateral leg extension | BROKEN | Upright | **BROKEN** | Generated via `createSquatLungeRig({ isSquat: true })`. Both legs squat symmetrically; zero frontal plane shift. |
| 14 | `curtsy_lunge` | Dynamic Curtsy Lunge | Single-Leg / Glutes | No | Rear knee clips lead calf | Hip internal rotation exceeds limit | BROKEN | Lunge | **BROKEN** | Straight reverse lunge; rear leg does not cross over behind lead leg. |
| 15 | `deadbug` | Deadbug Spinal Neutral | Core / Anti-Extension | No | Elbows clip floor | Cervical hyperextension | BROKEN | Supine | **BROKEN** | Reuses bilateral leg raise rig; both legs raise simultaneously while hands stay pinned to floor. |
| 16 | `decline_pike_pushup` | Chair Decline Pike Push-Up | Vertical Push | Toes float above chair | Head penetrates floor 6cm | Elbow flare > 70° | MARGINAL | Inverted | **BROKEN** | Hip at Y=1.18m; descent drives crown of head to Y=-0.06m, plunging through solid floor. |
| 17 | `diamond_pushup` | Diamond Close-Grip Push-Up | Chest / Triceps | No | Chest brushes floor | Radial wrist strain | MARGINAL | Prone | **MARGINAL** | Hands placed close at X=0.08m, but fingers point straight ahead [0,0,1] instead of 45° inward diamond. |
| 18 | `dive_bomber_pushup` | Dive-Bomber Dynamic Arc Push-Up | Push / Shoulders | No | Pelvis penetrates floor | Lumbar spine locked rigid | BROKEN | Prone | **BROKEN** | Modeled as static pushup with `handZ: 0.28`. Completely lacks the downward dog to upward cobra swoop. |
| 19 | `donkey_kicks` | Quadruped Donkey Kicks | Glutes / Hips | Shoulders float | No | Spine inverted | BROKEN | Supine (Wrong) | **BROKEN** | Generated via `createSquatLungeRig({ isBridge: true })`. Athlete lies on back doing bridges instead of hands and knees! |
| 20 | `doorframe_biceps_curl` | Bodyweight Doorframe Biceps Curl | Biceps / Pull | Feet slide 12cm | Hand penetrates doorframe | Wrist pronated | MARGINAL | Standing | **MARGINAL** | Doorframe is a zero-thickness wall plane; hands penetrate mesh; feet slide along floor. |
| 21 | `doorframe_row` | Doorframe Calisthenic Row | Upper Back / Pull | Feet slide 15cm | Fingers clip wall edge | Elbow path unnatural | PASS | Standing | **MARGINAL** | Row lean is recognizable, but feet slide across floor violating contact constraint. |
| 22 | `doorframe_row_curl` | Doorframe Isometric Arm Flexion | Biceps / Pull | Feet slide | Hands clip wall | Wrist strain | MARGINAL | Standing | **MARGINAL** | Reuses curl rig against wall; static lean with small sine tremor. |
| 23 | `dragon_flag_negatives` | Dragon Flag Negatives | Core / Advanced | Pelvis floats | Legs clip bench cushion | Lumbar hyper-arched | BROKEN | Prone (Wrong) | **BROKEN** | Authored as `createCoreRig({ prop: 'bench', isHollow: true })`. Renders face-down with legs clipping bench. |
| 24 | `elevated_hip_thrust` | Sofa / Bench Elevated Hip Thrust | Glutes / Hips | Torso floats | Pelvis plunges through bench frame | Cervical hyperextension | BROKEN | Supine | **BROKEN** | Floor bridge placed on bench. Hips at Y=0.12m drop directly through the 0.44m high bench structure. |
| 25 | `elevated_pike_pushup` | Feet-Elevated Pike Push-Up | Shoulders / Vertical Push | Toes hover above pad | Head penetrates floor 4cm | Elbow flare > 75° | PASS | Inverted | **MARGINAL** | Inverted mechanics recognizable, but head penetrates floor plane at bottom of press. |
| 26 | `fire_hydrants` | Quadruped Lateral Fire Hydrants | Glutes / Abductors | No | No | No hip abduction | BROKEN | Supine (Wrong) | **BROKEN** | Generated as supine floor glute bridge. Figure lies on back doing pelvic thrusts instead of quadruped abduction. |
| 27 | `floor_lat_pulldown` | Floor Prone Lat Slide | Lats / Back | No | Hands penetrate floor plane | Lumbar hyperextended | PASS | Prone | **MARGINAL** | Prone slide pattern is correct, but hands penetrate floor mesh by 3cm. |
| 28 | `freestanding_handstand_hold` | Freestanding Handstand Hold | Skill / Shoulders | Hands slide | No | Banana back (hyperlordosis) | PASS | Inverted | **MARGINAL** | Center of mass falls behind wrist plane; balance polygon unsatisfied; excessive lumbar extension. |
| 29 | `frog_pumps` | Glute Frog Pumps | Glutes / Posterior | No | No | Feet parallel, knees straight | BROKEN | Supine | **BROKEN** | Generated as standard bridge; completely lacks bottoms-of-feet contact and flared frog knees. |
| 30 | `glute_bridge` | Glute Bridge | Glutes / Posterior | No | Lumbar brushes floor | Minor foot misalignment | PASS | Supine | **PASS** | Bilateral floor bridge raises hips cleanly to lockout. |
| 31 | `glute_march` | Glute Bridge March | Glutes / Core | No | No | Zero marching motion | BROKEN | Supine | **BROKEN** | Static bilateral bridge; neither foot lifts off the ground to march. |
| 32 | `handstand_shoulder_taps` | Handstand Shoulder Taps | Shoulders / Core | Toes clip wall | Both hands glued to floor | No lateral weight transfer | BROKEN | Inverted | **BROKEN** | Authored as `createPikeHandstandRig({ isPushup: true })`. Performs handstand pushups; zero shoulder taps. |
| 33 | `hollow_body_hold` | Gymnastic Hollow Body Hold | Core / Abs | Chest lifted in air | Pelvis penetrates floor | Hands behind head | BROKEN | Prone (Wrong) | **BROKEN** | Matches Screenshot 2/3. Lean is -1.45 rad, pitching figure onto stomach. Lower back is not on floor. |
| 34 | `incline_pushup` | Incline Push-Up (Counter / Bench) | Chest / Push | Hands hover 3cm above pad | Feet slide on floor | Elbow flare > 55° | PASS | Incline | **MARGINAL** | Hand-authored pilot; pushup mechanics clear, but hands float slightly above bench cushion. |
| 35 | `knee_pushup` | Knee Push-Up | Chest / Beginner Push | Feet hover in rigid curl | Knees penetrate floor 4cm | Lumbar sag | PASS | Incline | **MARGINAL** | Knee pivot slides 8cm along floor during descent; knees penetrate floor mesh. |
| 36 | `lsit_floor` | Floor L-Sit Hold | Core / Compression | Hips resting on floor | Heels rest on floor | Elbows limp and bent | BROKEN | Seated | **BROKEN** | Matches Screenshot 2/3. Hips at Y=0.24m rest flat on floor; elbows bent; fails to lift body. |
| 37 | `lying_leg_raise` | Lying Leg Raise with Hip Lift | Core / Abs | Upper torso arched | Heels drop through floor | Knees bent 45°, legs crossed | BROKEN | Supine (Twisted) | **BROKEN** | Matches Screenshot 4. Pelvis twists laterally, knees bend, legs cross unnaturally. |
| 38 | `mountain_climbers` | Pacing Mountain Climbers | Conditioning / Core | Hips floating, feet detached | Hands not flat | Leg kicked sideways | BROKEN | Broken freeze | **BROKEN** | Matches Screenshot 1. Generated as isometric plank; figure looks lounging/broken with zero running cadence. |
| 39 | `one_arm_pushup` | One-Arm Push-Up | Chest / Advanced Push | Working hand slides | Shoulder penetrates floor | Torso rotated 50°; feet narrow | MARGINAL | Prone (Unstable) | **BROKEN** | Feet placed 28cm apart; center of mass falls far outside support polygon; physically impossible balance. |
| 40 | `pike_pushup` | Pike Push-Up | Shoulders / Vertical Push | Heels lifted | Forehead penetrates floor 5cm | Hip angle 115° (too open) | PASS | Inverted | **MARGINAL** | Recognizable pike press, but head clips floor plane and hips are not sufficiently flexed. |
| 41 | `pistol_squat_progression` | Pistol Squat Progression | Single-Leg / Advanced | Working heel lifts 10cm | Non-working leg passes through floor | Knee valgus collapse | MARGINAL | Squat | **BROKEN** | Non-working leg target placed below Y=0; foot and shin pass straight through solid floor mesh. |
| 42 | `plank_hold` | Standard Forearm Plank | Core / Isometric | No | Forearms clip floor 2cm | Lumbar lordosis | PASS | Prone | **PASS** | Stable forearm plank hold; spine maintained with minor forearm mesh penetration. |
| 43 | `plank_shoulder_taps` | Alternating Plank Shoulder Taps | Core / Anti-Rotation | No | Both hands glued to floor | Zero weight transfer | BROKEN | Prone | **BROKEN** | Authored as isometric plank; both hands stay pinned to ground; zero taps performed. |
| 44 | `prone_cobra` | Prone Cobra & Scapular Squeeze | Upper Back / Posture | No | Feet clip floor | Cervical hyperextension | PASS | Prone | **PASS** | Prone spinal extension and scapular retraction function cleanly. |
| 45 | `prone_ytw_raises` | Prone Floor Y-T-W Scapular Raises | Upper Back / Shoulders | No | Hands clip floor | Arm paths abrupt | MARGINAL | Prone | **MARGINAL** | Arms raise up and down, but lacks clear differentiation into distinct Y, T, and W positions. |
| 46 | `pseudo_planche_lean_hold` | Pseudo-Planche Isometric Lean | Shoulders / Planche | No | Floor (hands) | Wrists hyperextended without turnout | MARGINAL | Prone | **MARGINAL** | Shoulders only lean 4cm forward; lacks substantial planche protraction and forward shoulder angle. |
| 47 | `pseudo_planche_pushup` | Pseudo-Planche Push-Up | Chest / Shoulders | No | Nose penetrates floor | Wrists strained | MARGINAL | Prone | **MARGINAL** | Hands placed back at waist, but lack of forward shoulder lean causes unnatural elbow flare. |
| 48 | `reverse_lunge` | Strict Bodyweight Reverse Lunge | Single-Leg / Legs | Front heel lifts | Rear knee slams 6cm into floor | Pelvic tilt asymmetric | PASS | Lunge | **MARGINAL** | Lunge pattern clear, but rear knee drops to Y=0.02m, penetrating floor plane. |
| 49 | `scapular_pushup` | Scapular Push-Up | Shoulders / Scapular | No | Chest brushes floor | Elbows flex 35° (should be locked) | MARGINAL | Prone | **BROKEN** | Elbows bend during movement; fails the definition of a locked-arm scapular push-up. |
| 50 | `scapular_wall_slides` | Scapular Wall Slides | Upper Back / Mobility | Torso floats in air | Hands clip wall | Athlete bent in pike position | BROKEN | Inverted Pike (Wrong) | **BROKEN** | Generated via `createPikeHandstandRig({ prop: 'wall' })`. Athlete stands on hands in a pike instead of back against wall! |
| 51 | `seated_towel_hammer_curl` | Seated Foot-Looped Towel Hammer Curl | Biceps / Forearms | No | Legs plunge through bench pad | Missing towel prop | MARGINAL | Seated | **BROKEN** | Athlete thighs and calves clip through solid bench; hands curl empty air with no towel. |
| 52 | `side_lying_leg_raise` | Side-Lying Leg Raise with Toe-Down | Glutes / Abductors | Shoulders float | No | Lying on back | BROKEN | Supine (Wrong) | **BROKEN** | Generated as supine glute bridge. Athlete lies on back doing hip thrusts instead of side-lying leg raise! |
| 53 | `single_leg_glute_bridge` | Single-Leg Elevated Glute Bridge | Glutes / Posterior | No | Lumbar clips floor | Elevated leg limp and bent | PASS | Supine | **MARGINAL** | Hips raise on one leg, but non-working leg wobbles and drops below working knee line. |
| 54 | `single_leg_rdl` | Bodyweight Single-Leg Romanian Deadlift | Hamstrings / Glutes | Support foot slides | Torso clips support leg | Knee flexes 90° (lunge, not hinge) | BROKEN | Lunge | **BROKEN** | Reuses lunge generator; bends knee into deep lunge instead of performing a posterior hip hinge. |
| 55 | `skater_jumps` | Lateral Plyometric Skater Jumps | Conditioning / Plyo | No | No | Stance symmetric | BROKEN | Upright | **BROKEN** | Generated as bilateral deep squat; zero jumping, zero lateral movement. |
| 56 | `slow_eccentric_table_curl` | 5-Second Slow Eccentric Inverted Curl | Biceps / Pull | No | Hands inside tabletop wood | Wrists hyperextended | MARGINAL | Inverted | **BROKEN** | Hands embedded in table; 3s fast symmetric loop ignores 5-second slow eccentric tempo. |
| 57 | `standard_pushup` | Standard Military Push-Up | Chest / Push | No | Chest lightly brushes floor | Elbow flare 55° | PASS | Prone | **PASS** | Baseline push-up functions cleanly; rigid plank maintained. |
| 58 | `step_ups_explosive` | Explosive Single-Leg Step-Up Drive | Legs / Single-Leg | Foot hovers | Rear leg plunges through bench pad | Knee tracking skewed | BROKEN | Lunge | **BROKEN** | Reuses lunge rig; rear leg plunges through bench structure instead of athlete stepping onto bench. |
| 59 | `supinated_inverted_row_elevated` | Feet-Elevated Underhand Table Row | Back / Biceps | Feet float in mid-air | Hands clip tabletop | Forearms not supinated | MARGINAL | Inverted | **BROKEN** | Feet placed at Y=0.48m in empty air without any supporting chair or bench prop. |
| 60 | `table_inverted_row` | Table Inverted Row | Upper Back / Pull | No | Hands embedded 3cm in tabletop | Hands flat on table edge | PASS | Inverted | **MARGINAL** | Inverted row recognized, but hands penetrate solid tabletop and chest hits table underside. |
| 61 | `table_underhand_curl` | Sturdy Table Underhand Biceps Curl | Biceps / Pull | No | Hands penetrate table wood | Elbows flare outward | PASS | Inverted | **MARGINAL** | Motion represents inverted curl, but hand clipping with tabletop mesh is persistent. |
| 62 | `tiger_bend_pushup` | Tiger Bend Push-Up | Triceps / Advanced Push | Hands hover 8cm | Elbows clip floor | Zero forearm rock | BROKEN | Prone | **BROKEN** | Generic push-up with high hands; completely lacks the elbow-extension forearm rock. |
| 63 | `towel_door_hammer_row` | Towel-in-Door Neutral Grip Arm Curl | Back / Forearms | Feet slide 12cm | Hands penetrate wall | Neutral grip acceptable | PASS | Standing | **MARGINAL** | Standing towel row kinematics clean except for foot sliding along floor plane. |
| 64 | `towel_door_row` | Towel-in-Door Horizontal Row | Upper Back / Pull | Feet slide 15cm | Fingers penetrate wall | Elbow path clean | PASS | Standing | **MARGINAL** | Kinematics are sound, but feet slide across floor violating friction pin. |
| 65 | `towel_isometric_curl` | Towel Maximal Biceps Isometric | Biceps / Isometric | No | No | Hands grip invisible towel | PASS | Standing | **PASS** | Standing isometric curl hold functions cleanly. |
| 66 | `wall_handstand_hold` | Wall Handstand Hold | Shoulders / Skill | No | Heels penetrate wall 5cm | Lumbar hyper-arched | PASS | Inverted | **MARGINAL** | Handstand against wall recognized, but heels clip 5cm through wall plane at Z=0. |
| 67 | `wall_handstand_pushup` | Wall Handstand Push-Up | Shoulders / Vertical Push | No | Head penetrates floor 6cm; heels clip wall | Elbow flare > 75° | PASS | Inverted | **MARGINAL** | Handstand push-up mechanics present, but crown of head penetrates floor at bottom. |
| 68 | `wall_pushup` | Wall Push-Up | Chest / Beginner Push | Feet slide 10cm | Palms penetrate wall 2cm | Elbow flare 45° | PASS | Standing | **MARGINAL** | Hand-authored pilot; clear mechanics, but feet slide on floor and palms penetrate wall. |
| 69 | `wall_walks` | Chest-to-Wall Handstand Walk | Shoulders / Skill | No | Toes penetrate wall | Zero walking cycle | BROKEN | Inverted | **BROKEN** | Authored as static vertical handstand hold; zero walking steps up wall or back on floor. |

---

## 3. ROOT CAUSE ANALYSIS: ISSUES A THROUGH H

### Issue A: Unnatural, Broken Body Postures (Screenshots 1–5)
- **Hollow Body Hold (Screenshot 2/3):** In `exerciseRigs.js`, `createCoreRig` set `lean = -1.45`. In Three.js, rotation about the X axis by negative angles pitches the torso forward/downward. For an upright bind pose, pitch forward by -83° rotates the athlete onto their stomach (**prone**). Because `pose()` lacked an anatomical orientation constraint (supine vs prone), the athlete was baked face-down like a skydiver instead of face-up on their lower back.
- **L-Sit Progression (Screenshot 2/3):** `createCoreRig` set `hipY = 0.24`. In the athlete rig, a pelvis height of 0.24m corresponds to the glutes resting directly on the ground. A true L-sit requires scapular depression (pectoralis minor, lower trapezius) and triceps lockout to lift the pelvis to `Y ≈ 0.38m`, with knees locked in extension (0° flexion) and hip flexors holding thighs parallel to floor.
- **Mountain Climbers (Screenshot 1):** Generated as `createCoreRig({ isPlank: true, isIsometric: true })`. Feet were pinned at `Z = -0.95m` with a tiny sine wobble. No alternating sagittal knee drive or reciprocating hip flexion was ever authored.
- **Lying Leg Raise (Screenshot 4):** Legs raised using an unconstrained 2-bone IK solver with mid-air knee targets at `knees = [[-0.12, footY*0.55, footZ*0.55], ...]`. This caused the two legs to converge, knees to buckle at 45°, and pelvis to tilt laterally.
- **Bulgarian Split Squat (Screenshot 5):** The studio bench pad was created with dimensions `width: 0.32m, height: 0.08m, length: 1.25m` centered at `(0, 0.44, 0)`. The athlete rig placed the hips at `Z = lerp(0, -0.15, descent)`. The entire athlete was placed inside the bench pad bounding box `[-0.16..0.16, 0.40..0.48, -0.625..0.625]`. The athlete literally straddled and sat inside the bench foam.

### Issue B: Static Cards / Absence of Animation
- In `client/src/components/ExerciseFigure.jsx` (line 44):
  ```jsx
  if (has3D && compact) {
    return (
      <div className="...">
        <img src={`/media/exercises/${key}/poster.webp`} ... />
        <div className="...">3D</div>
      </div>
    );
  }
  ```
  Whenever `compact={true}` was passed (which is used on **every single card** in the Catalogue, Exercise Swap Modal, and Weekly Split preview), `ExerciseFigure` rendered **only a static `<img>` tag**.
- There was zero `<video>` element on catalogue cards.
- Furthermore, no concurrency limiter existed to throttle playing video streams, which would cause mobile browsers to drop frames or block autoplay.

### Issue C: Voice and Visual Mismatch (Pike Push-Up vs. Diamond Push-Up)
The reported mismatch ("AI announces Pike Push-Up while picture shows Diamond Push-Up") was traced through the entire data flow:
1. `server/src/services/programGenerator.service.js` emits workout exercises with key `exerciseKey` (e.g. `exerciseKey: "pike_pushup"`, `name: "Pike Push-Up"`).
2. `AutomaticWorkoutPlayer.jsx` mounts:
   ```jsx
   <ExerciseFigure
     key={`${currentEx?.exerciseKey}_${currentSetIdx}`}
     exercise={currentEx}
     exerciseId={currentEx?.exerciseKey}
     className="w-full h-full"
   />
   ```
3. `ExerciseFigure.jsx` defines its props as:
   ```javascript
   export default function ExerciseFigure({ exercise, exerciseKey, animData, ... }) {
     const key = exerciseKey || exercise?.key || exercise?.exerciseId;
   ```
   Notice that `AutomaticWorkoutPlayer` passed `exerciseId`, but `ExerciseFigure` expects `exerciseKey`! And `currentEx` only had `currentEx.exerciseKey`, neither `currentEx.key` nor `currentEx.exerciseId`!
4. Therefore, `key` evaluated to **`undefined`**.
5. `fetch('/media/exercises/undefined/manifest.json')` returned a 404 error.
6. `ExerciseFigure` fell through to its legacy 2D fallback: `<ExerciseAnimator exercise={exercise} exerciseId={key} />`.
7. In `client/src/components/ExerciseAnimator.jsx` line 421:
   ```javascript
   const exKey = exercise?.key || exerciseId || (typeof exercise === 'string' ? exercise : null);
   const animData = useMemo(() => {
     return propAnimData || (exKey ? EXERCISE_ANIMATIONS[exKey] : null) || EXERCISE_ANIMATIONS['standard_pushup'];
   }, [propAnimData, exKey]);
   ```
   Because `exKey` was `null`, it fell back to **`EXERCISE_ANIMATIONS['standard_pushup']`** (or close-grip diamond push-up variant depending on hand placement)!
8. Meanwhile, the voice engine in `AutomaticWorkoutPlayer.jsx` line 174 read `currentEx.name`:
   ```javascript
   const line = interpolateVoiceString(WORKOUT_VOICE_CONFIG.voiceScript.start, {
     exercise: currentEx?.name || 'First Movement',
   });
   voiceAudioService.speak(line);
   ```
   The voice announced "Pike Push-Up", while the screen displayed a standard/diamond push-up stick figure!
9. On top of this, `client/public/sw.js` had a Cache-First strategy on `/media/exercises/` under `exercise-media-cache-v1`. Any corrupted or mis-baked asset stayed permanently cached in the browser.

### Issue D: Stick Figures Still Present Across the App
A full audit of `client/src` revealed stick figures actively imported and rendered in:
1. `client/src/components/ExerciseFigure.jsx` (fallback when manifest fails or loads).
2. `client/src/components/ExerciseDetailModal.jsx` (line 173 renders `<ExerciseAnimator>` whenever 3D manifest is absent).
3. `client/src/components/ExerciseAnimator.jsx` (entire 2D canvas/SVG stick mannequin engine).
4. `client/src/components/ExerciseMotionViewer.jsx` (stick-figure playback controller).
5. `client/src/components/ExerciseContactSheet.jsx` (stick-figure contact sheet generator).
6. `client/src/pages/PoseEditorPage.jsx` (stick-figure 2D angle tuner).
7. `client/src/config/exerciseAnimations.js` (8,769 lines of 2D stick vector definitions).
8. `client/src/config/newT3Animations.js` (32 stick vector animations).

### Issue E: Progression Engine and Lack of Coaching / Level Bar
1. In `server/src/services/programGenerator.service.js`, progression only occurred if the user submitted `PostWorkoutFeedbackModal` and marked `difficulty === 'too_easy'` in **two consecutive workouts**.
2. It completely ignored set performance: actual reps achieved, hold seconds maintained, and per-set RPE. If a user did 3 sets of 20 pushups at RPE 6, but skipped the modal, the system never progressed them.
3. Movement patterns were fractured into ad-hoc strings (`pushup_chain`, `triceps_chain`, `shoulders_chain`, `pull_chain`, `core_chain`, `squat_chain`, `glutes_chain`).
4. Elite calisthenics movements (freestanding handstand push-up, one-arm push-up, planche progressions, front lever, pistol squat, strict L-sit) had broken prerequisites and were unreachable through earned progression.
5. There was zero global progression rating or level indicator (like the Chess module's ELO/level bar) to reflect user mastery.

### Issue F: Dual Exertion Inputs (6–10 vs. 1–10)
- In `AutomaticWorkoutPlayer.jsx`, users were prompted after each set for per-set RPE on a scale of **6 to 10** (Borg CR10 high-intensity band).
- In `PostWorkoutFeedbackModal.jsx`, users were prompted a second time for "Session Exertion" on a scale of **1 to 10**.
- Having two separate prompts with differing scales creates cognitive friction and user fatigue.
- **Architectural Decision:** Per-set RPE (1–10 standard scale) is the true granular signal for progressive overload. Post-workout session exertion will be **auto-calculated** as a volume-weighted average of set RPEs, pre-filled, and editable with an optional single tap.

### Issue G: Navigation / Back Button on Exercise Detail
- In `client/src/pages/BodyweightPage.jsx`, clicking an exercise opened `ExerciseDetailModal` via local React state (`selectedDetailExercise`).
- It was not tied to a URL route (e.g. `/bodyweight/catalogue/:exerciseKey`).
- Pressing the browser back button or mobile hardware back navigated away from the application or closed the tab entirely rather than returning to the catalogue.
- Catalogue search query, muscle filter, and scroll position were lost when navigating.

### Issue H: Session Duration Estimate and Live ETA Recalibration
- `AutomaticWorkoutPlayer.jsx` only displayed elapsed time and countdown for the current interval.
- There was zero total duration calculation (`warmup + Σ(sets × tempo duration) + Σ(rest) + cooldown`).
- There was zero clock-time projection ("Started 08:00 → Finishes ≈ 08:42").
- Pressing `+15s` rest extension did not recalibrate overall workout completion time.

---

## 4. HONEST GAP LIST (PRIOR CLAIMS VS. REALITY)

| Area | Prior Claim in v2 Review Reports | Ground Truth Observed in Phase 0 Audit |
|---|---|---|
| **Pose Naturalness** | "All 69 exercises rendered flawlessly with valid callout anchors" | **38 of 69 (55%) exercises are fundamentally broken** (athletes inside benches, face-down hollow holds, frozen mountain climbers, twisted leg contortions). |
| **Biomechanics** | "Biomechanical accuracy verified" | Joint limit table did not exist; collision detection did not exist; bone angles exceeded human limits by up to 50°. |
| **Animation Visibility** | "Replaced stick figures with realistic 3D animations across catalogue" | **Cards rendered only static `poster.webp`**; zero video played on catalogue cards. |
| **Stick Figures** | "Stick figures replaced" | `ExerciseAnimator` and `Figure2DSVG` remained active runtime fallbacks in modals, workout player, and pose editor. |
| **Identity Match** | "Voice and visual sync guaranteed" | Property key mismatch (`exerciseId` vs `exerciseKey`) caused workout player to fall back to standard pushup stick figure while voice spoke "Pike Push-Up". |
| **Coaching / Progression** | "Adaptive progression engine active" | Progression was a cosmetic 2-in-a-row modal check; zero set RPE integration; no movement pattern ladders; no Level Bar. |
| **Navigation** | "Intuitive detail modal" | No route, no Back to Catalogue breadcrumb, browser back broke out of page, state lost on return. |
| **Session ETA** | "Follow-along workout player complete" | Zero total duration projection; zero live recalibration when rest is extended. |

---

## 5. PHASE 0 GATE SIGN-OFF

- [x] Full root cause of previous false-positive smoke test documented.
- [x] Full 69-row catalogue audit table completed with concrete observations for every exercise.
- [x] Evidence-backed diagnostic completed for Issues A through H.
- [x] Gap list between v2 claims and reality recorded.

**Gate Status: PASSED.** Proceeding to Phase 1 (Biomechanical Pipeline, Kinematic Validators, and Re-baking Engine).
