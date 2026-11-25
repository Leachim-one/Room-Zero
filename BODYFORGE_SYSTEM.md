# Body Forge & Chess Lab — System Architecture (`BODYFORGE_SYSTEM.md`)

**Branch:** `feat/body-forge-v3`  
**Stack:** MongoDB / Express / React / Node (MERN, MVC), Stockfish WASM in Web Workers, 2D SVG Kinematics Engine  
**Status:** Verified End-to-End across **N1–N6** and **C1–C6**

---

## 1. System Overview & Architectural Boundaries

Body Forge is Room Zero's adaptive bodyweight strength and calisthenics platform integrated alongside the Adaptive Crucible Chess Lab. Following the Phase R0 post-mortem (`BODYFORGE_POSTMORTEM.md`), every subsystem adheres to **Single Source of Truth (SSoT)** registries, bounded layout containers, kinematic self-validation, and empirical progression gates.

```
client/
├── src/config/exerciseRegistry.js      # Immutable 69-exercise SSoT (IDs, cues, tempo, muscles, animations)
├── src/animation2d/                    # 2D Illustrated SVG Human Rig, FK/IK solver, Props, Validators
│   ├── rigProportions.js               # Drillis & Contini anthropometric proportions
│   ├── kinematicsSolver.js             # FK + 2-bone analytical IK & plantar foot-orientation solver
│   ├── propGeometries.js               # Canonical upright props (bench, chair, wall, table, doorframe)
│   ├── validators.js                   # Bone-length, ROM, penetration, contact, foot, CoM, pair checks
│   ├── scheduler.js                    # Shared requestAnimationFrame + IntersectionObserver visibility pause
│   └── specs/                          # All 69 parametric MovementSpec definitions
├── src/components/ExerciseFigure.jsx   # Bounded 2D SVG viewport (`contain: layout paint`, `overflow: hidden`)
├── src/components/workout/
│   ├── AutomaticWorkoutPlayer.jsx      # Hands-free voice player (SSoT, Skip Rest, +15s, ETA recalibration)
│   └── PreWorkoutSetupModal.jsx        # Quick/Detailed RPE mode & voice setup
├── src/components/BodyForgeLevelBar.jsx# Real DAG-derived level bar (Level 1 / 860 Rating baseline)
├── src/config/chessEngineConfig.js     # 20-level Stockfish UCI strength calibration
└── src/hooks/useStockfish.js           # Web Worker UCI lifecycle & search control

server/
├── src/config/movementLadders.js       # Unified 69-node acyclic movement DAG across 7 patterns
├── src/services/progressionEngine.service.js # Mastery gates (>=4 exposures, >=2 wks, 10% cap, deload)
├── src/services/progressionLedger.service.js # ProgressionEvent immutable audit log & Danger Zone reset
└── src/utils/exertionMigration.js      # Two-tier exertion & Foster Training Load calculator
```

---

## 2. Exercise Identity Single Source of Truth (`C1`)

- **Immutable Registry (`client/src/config/exerciseRegistry.js`):** Every exercise is keyed by an immutable string ID (`pike_pushup`, `diamond_pushup`, `bulgarian_split_squat`, etc.).
- **Zero Fuzzy Fallback:** Substring/fuzzy matching and fallback animations are prohibited. Missing specs fail CI builds and display an explicit `"Animation in production"` placeholder rather than rendering the wrong exercise.
- **Synchronous UI & Audio Coupling:** Both `ExerciseFigure` (stamped with `data-exercise-id={id}`) and `voiceAudioService` read directly from the resolved active step object at trigger time, preventing off-by-one or stale-closure mismatches (`C1`: `"pike push-up"` speaking while showing `"diamond push-up"`).

---

## 3. 2D Illustrated Human Animation Standard (`N3`, `N4`, `C2`)

### 3.1 Anthropometric Proportions (`rigProportions.js`)
Modeled using standard Drillis & Contini anatomical ratios relative to standing height $H$:
- Head: `0.13H` | Upper Arm: `0.186H` | Forearm: `0.146H` | Hand: `0.108H`
- Thigh: `0.245H` | Shank: `0.246H` | Foot Length: `0.152H`
- Shoulder Width: `0.259H` | Hip Width: `0.191H`

### 3.2 Hierarchical Rig, Depth Layering & Kinematics
- **Hierarchy:** Pelvis root $\rightarrow$ 3-segment spine $\rightarrow$ head, paired shoulders/arms, and paired hips/legs with near/far depth separation.
- **Tapered Styling:** Illustrated human body rendered with athletic top, shorts, hands, feet, soft floor shadows, and overlaid muscle highlights (primary bright, secondary dimmed). Stick figures and 3D WebGL meshes are strictly excluded.
- **Solvers:** Forward Kinematics (FK) evaluates authored joint angles; analytical 2-bone Inverse Kinematics (IK) pins hands and feet cleanly onto floor or prop contact surfaces.

### 3.3 Canonical Prop Engine & Named Defect Resolutions (`N4`)
- **Props:** `chair` (seat surface upright), `bench` (top pad upright), `table`, `wall`, `doorframe`, `backpack`, `towel`.
- **Wall Push-Up (`wall_pushup`):** Fixed inverted toes—feet rest cleanly on the ground with toes pointing forward *toward* the right wall face (`toes.x > heel.x`), palms flush against the wall plane.
- **Bulgarian Split Squat (`bulgarian_split_squat`):** Fixed inverted chair/foot relationship—chair renders upright with seat above floor; rear foot's dorsal instep rests *on top* of the chair seat without intersecting the backrest or floor.

### 3.4 Automated Kinematic Validators & Performance
- **CI Gates (`ANIMATION_QA.json`, 69/69 PASS):** Verifies constant bone lengths, anatomical joint ROM bounds, $\ge 1$ stable ground/prop contact (outside explicit flight phases), zero capsule penetration, plantar foot orientation, CoM balance, loop continuity, and pairwise exercise discrimination (e.g., `pike_pushup` hip angle $\le 100^\circ$ vs `diamond_pushup` plank alignment).
- **Performance:** A single shared `requestAnimationFrame` scheduler drives all animated SVGs, using `IntersectionObserver` to automatically pause offscreen cards in the Catalogue. Respects `prefers-reduced-motion` by displaying side-by-side start and peak frames.

---

## 4. UI Containment, Controls & Navigation (`N1`, `N2`, `C4`, `C5`, `C6`)

1. **Bounded Media Box (`N1`):** Media stages use fixed aspect ratio containers (`aspect-square`), `overflow: hidden`, and `contain: layout paint` inside CSS Grid wrappers, preventing panel overlaps across `1920px`, `1366px`, `1024px`, `768px`, `390px`, and `360px` viewports.
2. **Rest Skip & Minimum Floor (`N2`):** `Skip rest` transitions directly to the `10s` `"Next: {exercise}"` setup countdown. Enforces a `10s` `MIN_REST_FLOOR_SEC`. Shortened rest logs `restSkipped: true` and increases effective exertion strain (`+0.5 RPE`) in progression evaluation rather than treating skipping as easier.
3. **Two-Tier Exertion Model (`C4`):**
   - **Per-Set:** Reps or hold seconds only (prefilled and editable).
   - **Per-Exercise:** Single `1–10` anchored effort rating after the exercise's final set + optional `"Form broke down"` flag.
   - **Per-Session:** Single session RPE prefilled from the duration-weighted mean of exercise ratings. **Foster Training Load** = $\text{Session RPE} \times \text{Duration (minutes)}$ (`AU`).
4. **Route-Based Detail View & Contextual Back (`C5`):** `/bodyweight/catalogue/:exerciseId` supports deep-linking, progression chain Next/Prev buttons, contextual `"Back to Catalogue" / "Back to Weekly Split" / "Back to Workout"`, `Esc` key, and Browser Back while preserving filters, search, sort order, scroll position, and focus.
5. **Live Recalibrating ETA (`C6`):** Timestamp-based countdown (`Date.now()` anchored via `requestAnimationFrame` + background interval fallback) projects live finish time (`Started HH:MM · Est. finish HH:MM`). Pressing `+15s` or `Skip rest` updates the projected finish time and displays a live `+{N}s Recalibrated` indicator.

---

## 5. Unified DAG Progression Engine (`C3`)

- **7 Pattern Ladders (`movementLadders.js`):** 69 exercises form a verified acyclic DAG culminating in all 7 elite targets (`one_arm_pushup`, `wall_handstand_pushup`, `freestanding_handstand_hold`, `pistol_squat_progression`, `dragon_flag_negatives`, `chin_up_strict`, `archer_inverted_row`).
- **Safety Invariants:**
  - Fresh accounts start honestly at **Level 1 (`Novice Initiate`, `860` Rating, `0 Total XP`)**.
  - Unverified (`unverified_as_prescribed`) follow-along sessions earn **zero** exposure credit or promotion.
  - Promotion requires mastery metrics alongside $\ge 4$ verified exposures and $\ge 2$ weeks minimum dwell time per rung, plus cross-pattern dependency locks.
  - Enforces $\le 10\%$ weekly volume progression cap and automatic Week-4 deloads.
  - Backed by immutable `ProgressionEvent` entries and reversible cleanly via Settings $\rightarrow$ Danger Zone (`bodyweight` reset).

---

## 6. Adaptive Crucible Chess Lab (`N5`, `N6`)

- **Three-Way Side Selector (`N5`):** Setup supports `⬜ White`, `⬛ Black`, and `🎲 Random` (`selectedSide` persisted in `localStorage`). On match start, Random stochastically resolves White/Black, aligns board orientation (`setBoardFlipped(effectiveColor === 'black')`), and initiates Stockfish's opening move when Black is assigned.
- **Calibrated Engine Strength (`N6`):** Eliminates artificial uniform random blunders (`blunderRate: 0.00` across all 20 tiers). Levels 1–9 run 3–11 ply searches; Levels 10–20 run `UCI_LimitStrength` across 1320–2400 Elo up to 24 plies and 3500ms movetime. Full table documented in [CHESS_BOTS.md](file:///C:/Users/ojiom/Desktop/White%20Room/CHESS_BOTS.md).
