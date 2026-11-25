# Room Zero — Body Forge v3: Progression Simulation & Longitudinal Engine Report (Phase R4)

**Document Reference:** `SIMULATION_REPORT.md`  
**Branch:** `feat/body-forge-v3`  
**Evaluation Timestamp:** `2026-11-13T17:24:00Z`  
**Engine Invariant Standard:** Single Source of Truth (SSoT) Directed Acyclic Graph (DAG) covering all 69 Body Forge catalogue exercises.

---

## 1. Executive Summary & Verification Verdict

Phase R4 resolves **C3 ("There is no level bar for body training... and I cannot tell whether the system will evolve me to elite exercises. It must be real, not fake")** and eliminates fake level/rating seeding across Body Forge.

1. **All 69 Catalogue Exercises Unified in a Validated Acyclic DAG:**
   - Evaluated by `validateMovementDAG(all69Keys)`.
   - **Result:** `acyclic: true`, `totalDagNodes: 69`, `cycleNodes: []`, `missingPrereqRefs: []`, `orphanedCatalogueKeys: []`.
   - Every single exercise in the Body Forge catalogue (37 ladder rungs + 32 accessory/mobility links) is structurally connected to the progression graph.

2. **Every Elite Skill is Reachable from Level 1 (Zero Blocked Skill Trees):**
   - Simulated unassisted progression from novice Level 1 unlocks all 7 primary apex movements:
     - `one_arm_pushup` (Horizontal Push Lv 8)
     - `freestanding_handstand_hold` (Vertical Push Lv 5)
     - `supinated_inverted_row_elevated` (Horizontal Pull Lv 4)
     - `chin_up_strict` (Vertical Pull Lv 3)
     - `pistol_squat_progression` (Squat & Single-Leg Lv 5)
     - `single_leg_rdl` (Hinge & Glute Lv 5)
     - `dragon_flag_negatives` (Anterior Core & Compression Lv 7)
   - `unreachableEliteTargets: []`.

3. **Strict Biomechanical & Recovery Invariants:**
   - **Minimum Exposure/Time Gate:** Promotion strictly requires `verifiedExposuresOnRung >= 4` AND `timeOnRung >= 2 weeks`.
   - **Weekly Volume Growth Cap:** Prescribed weekly volume increments never exceed `+10%` per week (`maxWeeklyVolumeJumpPct <= 8.43%` across all simulated archetypes).
   - **Systemic & Cyclical Recovery:** 15% volume deloads trigger on Week 4 cycles (every 7-8 exposures) and upon extreme fatigue (`RPE >= 9.5`), shedding fatigue before re-testing.
   - **Zero Cheating / Honest Participation:** Follow-along `'unverified_as_prescribed'` sessions are strictly rejected from XP awards (`earnedXp: 0`), rung exposure credit (`0`), and promotion.
   - **Honest Placement Baseline:** Fresh uncalibrated users start at **Level 1 · Novice Initiate · 0 Total XP · 860 Body Forge Rating**. Combine calibration caps initial rungs to sub-elite levels (maximum Lv 4 on push/core, Lv 3 on pull/squat, Lv 2 on vertical push/hinge), requiring verified training to advance further.

---

## 2. 52-Week Longitudinal Athlete Simulations

We tested 6 representative virtual athlete archetypes over 52 consecutive weeks of discrete-event training. All archetypes passed zero skipped prerequisites, strict adherence to the `<= 10%` weekly volume growth cap, and zero unverified promotions.

| Athlete Archetype | Profile Description | 52-Wk Overall Level | Final Rating | Tier Name | Final XP | Promotions | Deloads | Elite Skills Unlocked | Max Wkly Vol Jump | Skipped Prereqs |
| :--- | :--- | :---: | :---: | :--- | :---: | :---: | :---: | :--- | :---: | :---: |
| **Consistent** | Trains 2x/wk per pattern @ controlled RPE 7.5, clean form | **Level 7** | **2,209** | Elite Crucible Titan | 27,605 | 23 | 98 | `wall_handstand_pushup`, `supinated_inverted_row_elevated`, `chin_up_strict`, `pistol_squat_progression`, `single_leg_rdl` | **8.43%** | **0** |
| **Intermittent** | Consistent 2x/wk but misses every 3rd week (travel/work) | **Level 6** | **1,867** | Master of Leverage | 18,080 | 14 | 70 | `chin_up_strict` | **7.96%** | **0** |
| **Plateau** | Stalls at moderate rungs due to high fatigue (RPE 9.5) & form breaks | **Level 3** | **1,301** | Crucible Athlete | 20,815 | 1 | 476 | *None (Held safely at base rungs)* | **8.43%** | **0** |
| **Injury / Layoff** | 6-week mid-year layoff (Wks 18–23) with cautious return | **Level 7** | **2,057** | Elite Crucible Titan | 24,000 | 19 | 91 | `supinated_inverted_row_elevated`, `chin_up_strict` | **8.43%** | **0** |
| **Advanced Starter** | Calibrated via Combine (28 pushups, 9 pullups, 35 squats, 95s plank) | **Level 7** | **2,390** | Elite Crucible Titan | 28,380 | 16 | 98 | `wall_handstand_pushup`, `freestanding_handstand_hold`, `supinated_inverted_row_elevated`, `chin_up_strict`, `pistol_squat_progression`, `single_leg_rdl`, `dragon_flag_negatives` | **8.37%** | **0** |
| **Unverified Only** | Follows along without logging manual set reps/RPE | **Level 1** | **860** | Novice Initiate | 0 | 0 | 0 | *None (Zero XP / Zero credit)* | **0.00%** | **0** |

---

## 3. Movement Ladders & Cross-Pattern DAG Graph Structure

Each pattern is constructed with explicit progressive overload rungs and cross-pattern prerequisites:

### 1. Horizontal Push (`horizontal_push`)
- **Lv 1:** Wall Push-Up (`wall_pushup`) — *Entry: 8 reps, Mastery: 15 reps*
- **Lv 2:** Incline Push-Up (`incline_pushup`) — *Prereq: Wall Push-Up*
- **Lv 3:** Knee Push-Up (`knee_pushup`) — *Prereq: Incline Push-Up*
- **Lv 4:** Standard Push-Up (`standard_pushup`) — *Prereqs: Knee Push-Up + Plank Hold (Core Lv 1)*
- **Lv 5:** Diamond Push-Up (`diamond_pushup`) — *Prereq: Standard Push-Up*
- **Lv 6:** Archer Push-Up (`archer_pushup`) — *Prereqs: Diamond Push-Up + Bench Seated Knee Tuck (Core Lv 3)*
- **Lv 7:** Pseudo Planche Push-Up (`pseudo_planche_pushup`) — *Prereqs: Archer Push-Up + Lying Leg Raise (Core Lv 4)*
- **Lv 8 (Elite):** One-Arm Push-Up (`one_arm_pushup`) — *Prereqs: Pseudo Planche Push-Up + Hollow Body Hold (Core Lv 5)*

### 2. Vertical Push (`vertical_push`)
- **Lv 1:** Floor Pike Push-Up (`pike_pushup`) — *Entry: 6 reps, Mastery: 12 reps*
- **Lv 2:** Elevated Pike Push-Up (`elevated_pike_pushup`) — *Prereqs: Pike Push-Up + Knee Push-Up (H-Push Lv 3)*
- **Lv 3:** Wall Handstand Hold (`wall_handstand_hold`) — *Prereqs: Elevated Pike Push-Up + Bench Seated Knee Tuck (Core Lv 3)*
- **Lv 4 (Elite):** Wall Handstand Push-Up (`wall_handstand_pushup`) — *Prereqs: Wall Handstand Hold + Lying Leg Raise (Core Lv 4)*
- **Lv 5 (Elite):** Freestanding Handstand Hold (`freestanding_handstand_hold`) — *Prereqs: Wall Handstand Push-Up + Hollow Body Hold (Core Lv 5)*

### 3. Horizontal Pull (`horizontal_pull`)
- **Lv 1:** Doorframe Row (`doorframe_row`) — *Entry: 8 reps, Mastery: 15 reps*
- **Lv 2:** Towel Door Row (`towel_door_row`) — *Prereq: Doorframe Row*
- **Lv 3:** Table Inverted Row (`table_inverted_row`) — *Prereq: Towel Door Row*
- **Lv 4 (Elite):** Feet-Elevated Inverted Row (`supinated_inverted_row_elevated`) — *Prereqs: Table Inverted Row + Bench Seated Knee Tuck (Core Lv 3)*

### 4. Vertical Pull (`vertical_pull`)
- **Lv 1:** Doorframe Row-to-Curl (`doorframe_row_curl`) — *Entry: 8 reps, Mastery: 15 reps*
- **Lv 2:** Eccentric Chin-Up Negatives (`chinup_negatives`) — *Prereqs: Doorframe Row-to-Curl + Towel Door Row (H-Pull Lv 2)*
- **Lv 3 (Elite):** Strict Bodyweight Chin-Up (`chin_up_strict`) — *Prereqs: Chin-Up Negatives + Table Inverted Row (H-Pull Lv 3)*

### 5. Squat & Single-Leg (`squat_single_leg`)
- **Lv 1:** Bodyweight Air Squat (`bodyweight_squat`) — *Entry: 12 reps, Mastery: 18 reps*
- **Lv 2:** Reverse Lunge (`reverse_lunge`) — *Prereq: Bodyweight Air Squat*
- **Lv 3:** Bulgarian Split Squat (`bulgarian_split_squat`) — *Prereq: Reverse Lunge*
- **Lv 4:** Explosive Step-Ups (`step_ups_explosive`) — *Prereqs: Bulgarian Split Squat + Frog Pumps (Hinge Lv 2)*
- **Lv 5 (Elite):** Pistol Squat Progression (`pistol_squat_progression`) — *Prereqs: Explosive Step-Ups + Lying Leg Raise (Core Lv 4)*

### 6. Hinge & Posterior Chain (`hinge_glute`)
- **Lv 1:** Glute Bridge (`glute_bridge`) — *Entry: 12 reps, Mastery: 20 reps*
- **Lv 2:** Frog Pumps (`frog_pumps`) — *Prereq: Glute Bridge*
- **Lv 3:** Single-Leg Glute Bridge (`single_leg_glute_bridge`) — *Prereq: Frog Pumps*
- **Lv 4:** Elevated Hip Thrust (`elevated_hip_thrust`) — *Prereq: Single-Leg Glute Bridge*
- **Lv 5 (Elite):** Single-Leg Romanian Deadlift (`single_leg_rdl`) — *Prereqs: Elevated Hip Thrust + Reverse Lunge (Squat Lv 2)*

### 7. Anterior Core & Compression (`anterior_core`)
- **Lv 1:** Plank Hold (`plank_hold`) — *Entry: 25s, Mastery: 45s*
- **Lv 2:** Deadbug (`deadbug`) — *Prereq: Plank Hold*
- **Lv 3:** Bench Seated Knee Tuck (`bench_seated_knee_tuck`) — *Prereq: Deadbug*
- **Lv 4:** Lying Leg Raise with Hip Lift (`lying_leg_raise`) — *Prereq: Bench Seated Knee Tuck*
- **Lv 5:** Gymnastic Hollow Body Hold (`hollow_body_hold`) — *Prereq: Lying Leg Raise*
- **Lv 6:** Floor L-Sit Progression (`lsit_floor`) — *Prereqs: Hollow Body Hold + Standard Push-Up (H-Push Lv 4)*
- **Lv 7 (Elite):** Dragon Flag Negatives (`dragon_flag_negatives`) — *Prereqs: Floor L-Sit + Table Inverted Row (H-Pull Lv 3)*

---

## 4. Safety & Biomechanical Guardrails

```mermaid
flowchart TD
    A["Session Submitted"] --> B{"Verification Status"}
    B -- "unverified_as_prescribed" --> C["Record UNVERIFIED_HELD Event<br/>0 XP · 0 Exposure Credit · Held on Rung"]
    B -- "verified (per-set logged)" --> D["Record EVALUATED Event<br/>+35 XP · +1 Verified Exposure"]
    D --> E{"High Fatigue (RPE >= 9.5)<br/>OR 4-Wk Deload Due?"}
    E -- "Yes" --> F["DELOADED Event<br/>Volume -15% · Reset Exposure Count"]
    E -- "No" --> G{"Consecutive Struggle<br/>or Severe Form Breakdown?"}
    G -- "Yes" --> H["REGRESSED Event<br/>Consolidate back to Level - 1"]
    G -- "No" --> I{"Mastery Met & RPE <= 8.0?"}
    I -- "No" --> J["Micro-progress volume <= 10%/week"]
    I -- "Yes" --> K{"Exposures >= 4 AND<br/>Time on Rung >= 2 Wks?"}
    K -- "No" --> L["Durability Gate: Continue training current rung"]
    K -- "Yes" --> M{"Cross-Pattern DAG<br/>Prerequisites Met?"}
    M -- "No" --> N["PREREQUISITE_BLOCKED Event<br/>Hold until base patterns catch up"]
    M -- "Yes" --> O["PROMOTED Event<br/>Unlock Next Rung · Update Program Schedule"]
```

---

## 5. Persistence, API & Danger Zone Reset

- **Database Schemas:** Registered `ProgressionState` and `ProgressionEvent` under `MODULE_REGISTRY.bodyweight.models`.
- **API Endpoints:**
  - `GET /api/v1/bodyweight/progression`: Delivers live ratings, pattern rungs, exposures, active deload flags, unlocked skills, and recent events.
  - `POST /api/v1/bodyweight/progression/calibrate`: Allows manual combine testing or recalculating placement from clean historical sets.
- **Account Scope Wipe:** Verified `MODULE_REGISTRY.bodyweight.reset(userId)` and `resetUserAccountScope('everything', userId)` completely purge `ProgressionState` and `ProgressionEvent`, reverting the account honestly to **Level 1 · Novice Initiate · 0 XP · 860 BF Rating**.
