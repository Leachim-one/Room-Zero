# Body Forge 2D Animation Coverage Report (Phase R3)

- **Branch:** `feat/body-forge-v3`
- **SSOT Registry Count:** 69 / 69 (`100%`)
- **Validator Pass Count:** 69 / 69 (25 samples/cycle per spec)
- **QA Evidence:** [ANIMATION_QA.json](file:///C:/Users/ojiom/Desktop/White%20Room/ANIMATION_QA.json)
- **QA Gallery Route:** `/dev/animation-qa` (`Catalogue Specs Passing: 69 / 69`)

## 1. Named Defect Fixes Verified

- **N4 (`xxvi`) — `wall_pushup`:** Replaced broken toe orientation and wall intersection with explicit forward toe projection (`expectedFootForward: [1, 0]`, `nearFootAngleRad: degToRad(68)`) facing right toward upright wall (`x: 220`, `wall_face`) and palms contacting `wall_face` with `0 px` solid penetration.
- **N4 (`xxxvi`) — `bulgarian_split_squat`:** Upright bench pad atop steel legs (`props.js`), rear instep resting cleanly on `bench_top`, front sneaker flat on `floor_mat`, rear knee clearing bench and floor (`0 px` penetration).
- **Additional Extended Props Added:** Upright `table` (`table_top` / `table_underside` solids + apron + legs) and `doorframe` (jamb + trim + optional `pullup_bar`), plus dynamic `propLinks` (towels/straps) and `handProp` (`backpack`) rendered inside bounded `<Exercise2DStage />` SVGs.

## 2. Full 69-Exercise Coverage Matrix

| # | ID | Exercise Name | Primary Muscle(s) | N4 Ref | Props | Drift (px) | Floor/Solid Pen (px) | Loop (px) | QA Status |
|---:|---|---|---|---|---|---:|---:|---:|---|
| 1 | `wall_pushup` | Wall Push-Up | pectoralis_major | xxvi | wall | 0 | 0 / 0 | 0 | PASS |
| 2 | `incline_pushup` | Incline Push-Up (Counter / Bench) | pectoralis_major | — | bench | 0 | 0 / 0 | 0 | PASS |
| 3 | `knee_pushup` | Knee Push-Up | chest | — | floor_mat | 0 | 0 / 0 | 0 | PASS |
| 4 | `standard_pushup` | Standard Military Push-Up | chest | — | floor_mat | 0 | 0 / 0 | 0 | PASS |
| 5 | `diamond_pushup` | Diamond Close-Grip Push-Up | chest | — | floor_mat | 0 | 0 / 0 | 0 | PASS |
| 6 | `archer_pushup` | Archer Push-Up | chest | — | floor_mat | 0 | 0 / 0 | 0 | PASS |
| 7 | `pseudo_planche_pushup` | Pseudo-Planche Push-Up | chest | — | floor_mat | 0 | 0 / 0 | 0 | PASS |
| 8 | `one_arm_pushup` | One-Arm Push-Up Progression | chest | — | floor_mat | 0 | 0 / 0 | 0 | PASS |
| 9 | `bench_dips` | Chair / Edge Dips | triceps | — | chair | 0 | 0.8 / 0 | 0 | PASS |
| 10 | `bodyweight_triceps_extension` | Floor / Table Triceps Extension | triceps | xxxvii | floor_mat | 0 | 0 / 0 | 0 | PASS |
| 11 | `tiger_bend_pushup` | Tiger Bend Push-Up | triceps | — | floor_mat | 0 | 0 / 0 | 0 | PASS |
| 12 | `pike_pushup` | Floor Pike Push-Up | shoulders | — | floor_mat | 0 | 0 / 0 | 0 | PASS |
| 13 | `elevated_pike_pushup` | Feet-Elevated Pike Push-Up | shoulders | — | bench | 0 | 0 / 0 | 0 | PASS |
| 14 | `wall_handstand_hold` | Wall Handstand Hold | shoulders | xxx | wall | 0 | 0 / 0 | 0 | PASS |
| 15 | `wall_handstand_pushup` | Wall Handstand Push-Up | shoulders | xxxi | wall | 0 | 0 / 0 | 0 | PASS |
| 16 | `doorframe_row` | Doorframe Calisthenic Row | back | — | doorframe | 0 | 0 / 0 | 0 | PASS |
| 17 | `prone_cobra` | Prone Cobra & Scapular Squeeze | back | xxii | floor_mat | 0 | 0 / 0 | 0 | PASS |
| 18 | `floor_lat_pulldown` | Floor Prone Lat Slide | back | xxiii | floor_mat | 0 | 0 / 0 | 0 | PASS |
| 19 | `table_inverted_row` | Table Inverted Row (Under Sturdy Table) | back | xxiv | table | 0 | 0 / 0 | 0 | PASS |
| 20 | `towel_door_row` | Towel-in-Door Horizontal Row | back | xxv | doorframe | 0 | 0 / 0 | 0 | PASS |
| 21 | `doorframe_biceps_curl` | Bodyweight Doorframe Biceps Curl | biceps | i | doorframe | 0 | 0 / 0 | 0 | PASS |
| 22 | `towel_isometric_curl` | Towel Maximal Biceps Isometric | biceps | iv | floor_mat | 0 | 0 / 0 | 0 | PASS |
| 23 | `deadbug` | Deadbug Spinal Neutral | abs | xii | floor_mat | 0 | 0 / 0 | 0 | PASS |
| 24 | `bench_seated_knee_tuck` | Seated Bench Knee Tuck (In-and-Outs) | rectus_abdominis | xiii | bench | 0 | 0 / 0 | 0 | PASS |
| 25 | `plank_hold` | Rigid Forearm Plank Hold | abs | xiv | floor_mat | 0 | 0 / 0 | 0 | PASS |
| 26 | `lying_leg_raise` | Lying Leg Raise with Hip Lift | abs | xv | floor_mat | 0 | 0 / 0 | 0 | PASS |
| 27 | `hollow_body_hold` | Gymnastic Hollow Body Hold | abs | — | floor_mat | 0 | 0 / 0 | 0 | PASS |
| 28 | `lsit_floor` | Floor L-Sit Progression | abs | — | floor_mat | 0 | 0 / 0 | 0 | PASS |
| 29 | `dragon_flag_negatives` | Dragon Flag Negatives | abs | — | floor_mat, bench | 0 | 0 / 0 | 0 | PASS |
| 30 | `bodyweight_squat` | Deep Bodyweight Squat | legs | — | floor_mat | 0 | 0 / 0 | 0 | PASS |
| 31 | `bulgarian_split_squat` | Bulgarian Split Squat (Rear Foot Elevated) | legs | xxxvi | floor_mat, bench | 0 | 0 / 0 | 0 | PASS |
| 32 | `cossack_squat` | Cossack Squat (Frontal Plane) | legs | — | floor_mat | 0 | 0 / 0 | 0 | PASS |
| 33 | `glute_bridge` | Glute Bridge with 2-Second Squeeze | glutes | xvii (confirm) | floor_mat | 0 | 0 / 0 | 0 | PASS |
| 34 | `single_leg_glute_bridge` | Single-Leg Elevated Glute Bridge | glutes | — | floor_mat | 0 | 0 / 0 | 0 | PASS |
| 35 | `pistol_squat_progression` | Pistol Squat (Single-Leg Full Squat) | legs | — | floor_mat | 0 | 0 / 0 | 0 | PASS |
| 36 | `mountain_climbers` | Pacing Mountain Climbers | conditioning | x | floor_mat | 0.796 | 0 / 0 | 0 | PASS |
| 37 | `burpee_no_pushup` | Calisthenic Burpee (Chest to Floor) | conditioning | xi | floor_mat | 0 | 0 / 0 | 0 | PASS |
| 38 | `scapular_pushup` | Scapular Push-Up (Protraction / Retraction) | shoulders | xxvii | floor_mat | 0 | 0 / 0 | 0 | PASS |
| 39 | `scapular_wall_slides` | Scapular Wall Slides (Goalpost to Overhead Y) | shoulders | — | wall | 0 | 0 / 0 | 0 | PASS |
| 40 | `arm_circles_warmup` | Calisthenic Dynamic Arm Circles | shoulders | xxxiv | floor_mat | 0 | 0 / 0 | 0 | PASS |
| 41 | `plank_shoulder_taps` | Alternating Plank Shoulder Taps | shoulders | — | floor_mat | 0 | 0 / 0 | 0 | PASS |
| 42 | `prone_ytw_raises` | Prone Floor Y-T-W Scapular Raises | shoulders | xxxv | floor_mat | 0 | 0 / 0 | 0 | PASS |
| 43 | `dive_bomber_pushup` | Dive-Bomber Dynamic Arc Push-Up | shoulders | — | floor_mat | 0 | 0 / 0 | 0 | PASS |
| 44 | `wall_walks` | Chest-to-Wall Handstand Walk | shoulders | xxviii | wall | 0 | 0 / 0 | 0 | PASS |
| 45 | `decline_pike_pushup` | Chair Decline Pike Push-Up (Steep Angle) | shoulders | xxix | chair | 0 | 0 / 0 | 0 | PASS |
| 46 | `handstand_shoulder_taps` | Wall Handstand Alternating Shoulder Taps | shoulders | xxxii | wall | 0 | 0 / 0 | 0 | PASS |
| 47 | `pseudo_planche_lean_hold` | Pseudo-Planche Isometric Lean | shoulders | — | floor_mat | 0 | 0 / 0 | 0 | PASS |
| 48 | `freestanding_handstand_hold` | Freestanding Handstand Balance Hold | shoulders | xxxiii | floor_mat | 0 | 0 / 0 | 0 | PASS |
| 49 | `frog_pumps` | Supine High-Rep Frog Pumps | glutes | xvi | floor_mat | 0 | 0 / 0 | 0 | PASS |
| 50 | `glute_march` | Alternating Glute Bridge March | glutes | xvii | floor_mat | 0 | 0 / 0 | 0 | PASS |
| 51 | `donkey_kicks` | Quadruped Donkey Kicks | glutes | xix | floor_mat | 0 | 0 / 0 | 0 | PASS |
| 52 | `fire_hydrants` | Quadruped Lateral Fire Hydrants | glutes | xx | floor_mat | 0 | 0 / 0 | 0 | PASS |
| 53 | `side_lying_leg_raise` | Side-Lying Leg Raise with Toe-Down | glutes | — | floor_mat | 0 | 0 / 0 | 0 | PASS |
| 54 | `reverse_lunge` | Strict Bodyweight Reverse Lunge | glutes | — | floor_mat | 0 | 0 / 0 | 0 | PASS |
| 55 | `curtsy_lunge` | Dynamic Curtsy Lunge (Rotational Hip Stability) | glutes | — | floor_mat | 0 | 0 / 0 | 0 | PASS |
| 56 | `elevated_hip_thrust` | Sofa / Bench Elevated Hip Thrust | glutes | xviii | bench | 0 | 0 / 0 | 0 | PASS |
| 57 | `single_leg_rdl` | Bodyweight Single-Leg Romanian Deadlift | glutes | — | floor_mat | 0 | 0 / 0 | 0 | PASS |
| 58 | `step_ups_explosive` | Explosive Single-Leg Step-Up Drive | glutes | — | bench | 0 | 0 / 0 | 0 | PASS |
| 59 | `skater_jumps` | Lateral Plyometric Skater Jumps | glutes | xxi | floor_mat | 0 | 0 / 0 | 0 | PASS |
| 60 | `seated_towel_hammer_curl` | Seated Foot-Looped Towel Hammer Curl | biceps | ii | chair | 0 | 0 / 0 | 0 | PASS |
| 61 | `doorframe_row_curl` | Doorframe Isometric Arm Flexion | biceps | iii | doorframe | 0 | 0 / 0 | 0 | PASS |
| 62 | `table_underhand_curl` | Sturdy Table Underhand Biceps Curl | biceps | vi | table | 0 | 0 / 0 | 0 | PASS |
| 63 | `close_grip_table_row` | Close-Grip Inverted Table Row | biceps | viii | table | 0 | 0 / 0 | 0 | PASS |
| 64 | `backpack_biceps_curl` | Loaded Backpack Concentric Biceps Curl | biceps | v | floor_mat | 0 | 0 / 0 | 0 | PASS |
| 65 | `slow_eccentric_table_curl` | 5-Second Slow Eccentric Inverted Curl | biceps | vii | table | 0 | 0 / 0 | 0 | PASS |
| 66 | `towel_door_hammer_row` | Towel-in-Door Neutral Grip Arm Curl | biceps | ix | doorframe | 0 | 0 / 0 | 0 | PASS |
| 67 | `supinated_inverted_row_elevated` | Feet-Elevated Underhand Table Row | biceps | extra pull confirm | table, bench | 0 | 0 / 0 | 0 | PASS |
| 68 | `chinup_negatives` | Eccentric Chin-Up Negatives (5-8s Descent) | biceps | — | doorframe | 0 | 0 / 0 | 0 | PASS |
| 69 | `chin_up_strict` | Strict Bodyweight Supinated Chin-Up | biceps | — | doorframe | 0 | 0 / 0 | 0 | PASS |

## 3. Visual Self-Judgement Polish Resolutions

During direct inspection of all 62 captured R3 5-frame QA strips (`tests/screenshots/r3/r3_*.png`), the following defects caught on initial pass were fixed and re-verified on re-captured strips:
1. **`dragon_flag_negatives`:** Shifted shoulder anchor clear of bench leg (`0 px` solid pen) and coupled ankle position along `trunkDeg` so negative descent holds a rigid straight body line.
2. **`elevated_hip_thrust`:** Repositioned forearms forward onto hips/lap instead of pointing behind the head.
3. **`bodyweight_squat`, `cossack_squat`, `reverse_lunge`, `curtsy_lunge`:** Corrected 2D IK `legBendSign` (`-1` for forward knee flexion) so front knees track cleanly over feet and rear lunge knee hovers above mat rather than kneeling.
4. **`prone_cobra`, `floor_lat_pulldown`, `prone_ytw_raises`:** Flattened extended legs along the mat and lowered elbow/wrist arcs into clean prone Y-T-W and scapular retraction paths.
