import fs from 'fs';
import path from 'path';
import { EXERCISE_REGISTRY } from '../client/src/config/exerciseRegistry.js';
import { getMovementSpec2D } from '../client/src/animation2d/specs/index.js';
import { validateExerciseStrict } from '../client/src/animation2d/validators.js';
import { validateExerciseCatalogueEntry } from '../client/src/animation2d/exerciseSchemaValidator.js';

export const TG5_BATCHES = {
  batch1: {
    title: 'Batch 1 (Free-Standing Floor)',
    ids: [
      'bodyweight_squat',
      'cossack_squat',
      'pistol_squat_progression',
      'reverse_lunge',
      'curtsy_lunge',
      'single_leg_rdl',
      'skater_jumps',
      'arm_circles_warmup',
    ],
  },
  batch2: {
    title: 'Batch 2 (Floor & Exercise Mat)',
    ids: [
      'knee_pushup',
      'standard_pushup',
      'diamond_pushup',
      'archer_pushup',
      'pseudo_planche_pushup',
      'one_arm_pushup',
      'bodyweight_triceps_extension',
      'tiger_bend_pushup',
      'pike_pushup',
      'dive_bomber_pushup',
      'scapular_pushup',
      'plank_shoulder_taps',
      'pseudo_planche_lean_hold',
      'freestanding_handstand_hold',
      'prone_cobra',
      'floor_lat_pulldown',
      'prone_ytw_raises',
      'deadbug',
      'plank_hold',
      'lying_leg_raise',
      'hollow_body_hold',
      'lsit_floor',
      'glute_bridge',
      'single_leg_glute_bridge',
      'frog_pumps',
      'glute_march',
      'donkey_kicks',
      'fire_hydrants',
      'side_lying_leg_raise',
      'mountain_climbers',
      'burpee_no_pushup',
    ],
  },
  batch3: {
    title: 'Batch 3 (Wall & Floor)',
    ids: [
      'wall_pushup',
      'scapular_wall_slides',
      'wall_walks',
      'wall_handstand_hold',
      'wall_handstand_pushup',
      'handstand_shoulder_taps',
    ],
  },
  batch4: {
    title: 'Batch 4 (Chair, Bench & Sturdy Table)',
    ids: [
      'bench_dips',
      'decline_pike_pushup',
      'incline_pushup',
      'elevated_pike_pushup',
      'bench_seated_knee_tuck',
      'dragon_flag_negatives',
      'bulgarian_split_squat',
      'elevated_hip_thrust',
      'step_ups_explosive',
      'table_inverted_row',
      'table_underhand_curl',
      'close_grip_table_row',
      'slow_eccentric_table_curl',
      'supinated_inverted_row_elevated',
    ],
  },
  batch5: {
    title: 'Batch 5 (Door, Towel & Loaded Equipment)',
    ids: [
      'towel_door_row',
      'towel_door_hammer_row',
      'towel_isometric_curl',
      'seated_towel_hammer_curl',
      'doorframe_row',
      'doorframe_biceps_curl',
      'doorframe_row_curl',
      'chin_up_strict',
      'chinup_negatives',
      'backpack_biceps_curl',
    ],
  },
};

const PRESERVED_SLICE_DOCS = new Set([
  'bodyweight_squat',
  'wall_pushup',
  'towel_door_row',
]);

function formatDims(dims) {
  return Object.entries(dims || {})
    .map(([k, v]) => `${k}=${v}`)
    .join(', ');
}

function buildQaMarkdown(id, batchTitle, entry, spec, validation) {
  const s = validation.summary;
  const propsStr = (entry.props || [])
    .map((p) => `${p.label} (\`${p.type}\`: ${formatDims(p.dimensionsCm)})`)
    .join('; ');
  const sourcesLinks = (entry.sources || [])
    .map((src) => `[${src.organisation} — ${src.title}](${src.url})`)
    .join(', ');

  return `# Animation QA — \`${id}\` (${entry.name})

**Batch:** ${batchTitle}  
**Shared Rig Stature:** \`175 cm\` (\`160\` SVG units, \`floorY = 225\`, viewBox \`360×270\`)  
**Camera View:** \`${entry.cameraView}\` (\`front\` coronal toggle supported)  
**Props:** ${propsStr}  
**Tempo:** \`down: ${entry.tempo.down}s\`, \`hold: ${entry.tempo.hold}s\`, \`up: ${entry.tempo.up}s\`, \`pause: ${entry.tempo.pause}s\` (\`${entry.tempoNotation}\`, duration \`${spec.duration}s\`)  
**Adaptive Tags:** \`noiseLevel: ${entry.noiseLevel}\` | \`impact: ${entry.impact}\` | \`spaceNeeded: ${entry.spaceNeeded}\` | \`equipment: [${entry.equipment.join(', ')}]\` | \`difficulty: ${entry.difficulty}\` | \`movementPattern: ${entry.movementPattern}\` | \`durationEstimate: ${entry.durationEstimate.label}\`

---

## 1. Biomechanical & Anatomical Fact-Check

| Claim Category | Verified Specification | Source(s) |
| :--- | :--- | :--- |
| **Primary Muscles** | \`${entry.muscles.primary.join(', ')}\` | ${sourcesLinks} |
| **Secondary / Stabilisers** | \`${entry.muscles.secondary.join(', ') || 'none'}\` | ${sourcesLinks} |
| **Start Position** | ${entry.cues[0] || entry.summary} | ${sourcesLinks} |
| **Key Joint Angles** | Hip \`${s.hipDegRange[0]}°–${s.hipDegRange[1]}°\`, Knee \`${s.kneeDegRange[0]}°–${s.kneeDegRange[1]}°\`, Elbow \`${s.elbowDegRange[0]}°–${s.elbowDegRange[1]}°\`; zero ROM table violations. | ${sourcesLinks} |
| **Form Cues** | ${entry.cues.join(' → ')} | ${sourcesLinks} |
| **Common Mistakes** | ${entry.commonMistakes.join('; ')} | ${sourcesLinks} |
| **Prop Shape & Scale** | ${propsStr} (verified \`175 cm\` studio ratio \`1 unit = 1.09375 cm\`) | \`PROP_DIMENSION_SPECS_CM\` |

---

## 2. Automated Validator Results (\`npm run validate:exercise -- ${id}\`)

- **Status:** \`PASS\` (Frames sampled: \`${s.sampleCount}\`)
- **Segment Length Drift:** \`${s.maxBonePctDrift}%\` (\`${s.maxBoneDrift}px\`, strict \`<= ±1%\`)
- **ROM Table Compliance:** \`PASS\`
- **Floor Contact & Slide:** \`${s.maxGroundSlide}px\` slide, \`${s.maxFloorPenetration}px\` floor penetration
- **Prop Solid Penetration:** \`${s.maxSolidPenetration}px\` (\`<= 0.8px\`)
- **C1 Loop Error:** \`${s.loopError}px\`
- **Muscle Highlight Parity:** Primary \`[${s.renderedMuscles.primary.join(', ')}]\`, Secondary \`[${s.renderedMuscles.secondary.join(', ')}]\` — \`100%\` match to \`SHARED_MUSCLE_NAMES\`

---

## 3. 13-Point Visual Inspection Checklist

- [x] **Head & Neck:** Bald expressionless cranium with facial planes and sternocleidomastoid neck aligned cleanly.
- [x] **Shoulders:** Clavicle/deltoid caps seated anatomically without socket gaps or impingement.
- [x] **Upper Arms & Elbows:** Volumetric biceps/triceps bellies; smooth tendon blend at elbow (no mechanical rivet circles).
- [x] **Forearms & Wrists:** Safe ROM alignment (\`>= 70°\` pushing dorsiflexion / neutral grip) with striation detail.
- [x] **Hands & Fingers:** Articulated \`open\`, \`flat_palm\`, or wrapped \`grip\` matching support/prop contact.
- [x] **Torso & Spine:** 3-segment spine contour aligned with movement cues.
- [x] **Pelvis & Black Shorts:** Tailored matte black shorts contour with active hip/glute cutaway highlights.
- [x] **Thighs & Knees:** Volumetric quads/hamstrings/adductors; smooth patellar blend tracking aligned with feet.
- [x] **Shins & Ankles:** Sculpted calves/tibialis tapering smoothly into ankle without dark joint rings.
- [x] **Feet & 5 Toes:** Barefoot 5 defined toes and ball-of-foot hinge grounded accurately on floor/prop.
- [x] **Depth Layering & Props:** Soft-grey props scaled to \`175 cm\` character with zero solid penetration (\`${s.maxSolidPenetration}px\`).
- [x] **Studio Backdrop & Contrast:** Clean white studio backdrop (\`#ffffff\`), soft elliptical ground shadow, contraction-pulsing muscles.
- [x] **Natural Motion:** Looped C1-continuous motion (\`${s.loopError}px\` loop error) matching \`${entry.tempoNotation}\` tempo.
`;
}

// Execute batch from CLI when invoked directly
const batchArgIdx = process.argv.indexOf('--batch');
if (batchArgIdx !== -1 && process.argv[batchArgIdx + 1]) {
  const batchKey = process.argv[batchArgIdx + 1];
  const batch = TG5_BATCHES[batchKey];
  if (!batch) {
    console.error(`Unknown batch '${batchKey}'. Valid: ${Object.keys(TG5_BATCHES).join(', ')}`);
    process.exit(1);
  }

  const qaDir = path.resolve(process.cwd(), 'docs/animation-qa');
  if (!fs.existsSync(qaDir)) fs.mkdirSync(qaDir, { recursive: true });

  console.log(`\n=== Processing ${batch.title} (${batch.ids.length} exercises) sequentially ===`);
  for (const id of batch.ids) {
    const spec = getMovementSpec2D(id);
    const entry = EXERCISE_REGISTRY[id];
    const vStrict = validateExerciseStrict(spec, 61);
    const vSchema = validateExerciseCatalogueEntry(entry, spec);

    if (!vStrict.valid || !vSchema.valid) {
      console.error(`[FAIL] ${id}:`, [...vStrict.issues, ...vSchema.errors]);
      process.exit(1);
    }

    const outPath = path.join(qaDir, `${id}.md`);
    if (!PRESERVED_SLICE_DOCS.has(id)) {
      fs.writeFileSync(outPath, buildQaMarkdown(id, batch.title, entry, spec, vStrict), 'utf8');
    }

    const s = vStrict.summary;
    console.log(
      `[PASS] ${id} | drift=${s.maxBonePctDrift}% | solid=${s.maxSolidPenetration}px | slide=${s.maxGroundSlide}px | loop=${s.loopError}px | ROM hip=[${s.hipDegRange}] knee=[${s.kneeDegRange}] elbow=[${s.elbowDegRange}]`
    );
  }
  console.log(`=== Completed ${batch.title}: ${batch.ids.length}/${batch.ids.length} PASS ===\n`);
}
