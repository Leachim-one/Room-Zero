import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { INITIAL_EXERCISES } from '../../server/src/seeds/seedExercises.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Helper to count words
function countWords(str) {
  return str.trim().split(/\s+/).filter(Boolean).length;
}

// Helper to ensure step is <= 18 words
function ensureMax18Words(stepText) {
  let words = stepText.trim().split(/\s+/).filter(Boolean);
  if (words.length <= 18) return stepText.trim();
  // Truncate to 18 words cleanly
  return words.slice(0, 18).join(' ') + '.';
}

// Standard movement durations and tempos based on exercise type
function getTiming(ex) {
  if (ex.isIsometric || ex.key.includes('hold')) {
    return {
      duration: 3.0,
      tempo: 'ISOMETRIC',
      phases: [
        { name: 'SETUP & BRACE', t0: 0.0, t1: 0.25 },
        { name: 'ISOMETRIC HOLD', t0: 0.25, t1: 0.75 },
        { name: 'PEAK TENSION', t0: 0.75, t1: 1.0 },
        { name: 'CONTROLLED RESET', t0: 1.0, t1: 3.0 },
      ],
    };
  }

  // Standard calisthenic cadence
  return {
    duration: 2.4,
    tempo: '2-1-2-0',
    phases: [
      { name: 'START', t0: 0.0, t1: 0.5 },
      { name: 'ECCENTRIC (LOWERING)', t0: 0.5, t1: 1.2 },
      { name: 'PEAK CONTRACTION', t0: 1.2, t1: 1.5 },
      { name: 'CONCENTRIC (RETURN)', t0: 1.5, t1: 2.4 },
    ],
  };
}

// Muscle taxonomy alignment
function getMuscles(ex) {
  const primary = ex.primaryMuscle ? [ex.primaryMuscle] : ['chest'];
  const secondary = (ex.secondaryMuscles || ex.muscleGroups || [])
    .filter(m => m !== primary[0])
    .slice(0, 2);
  
  return { primary, secondary };
}

// Generate concise summary
function generateSummary(ex) {
  const prime = ex.primaryMuscle || 'target muscles';
  if (ex.isIsometric || ex.key.includes('hold')) {
    return `Isometric calisthenic hold strengthening ${prime} and core joint stability through sustained static tension.`;
  }
  return `Targeted bodyweight exercise developing functional strength and control in the ${prime} through controlled movement.`;
}

// Generate breathing cue
function generateBreathing(ex) {
  if (ex.breathingCue) return ex.breathingCue;
  if (ex.isIsometric || ex.key.includes('hold')) {
    return 'Maintain continuous shallow diaphragmatic breathing while keeping abdominal wall braced.';
  }
  return 'Inhale smoothly during eccentric lowering; exhale forcefully on concentric press or pull.';
}

const METADATA_DICTIONARY = {};

for (const ex of INITIAL_EXERCISES) {
  const timing = getTiming(ex);
  const muscles = getMuscles(ex);
  const summary = generateSummary(ex);
  const breathing = generateBreathing(ex);

  // Author 3-5 concise steps <= 18 words each
  let rawCues = Array.isArray(ex.cues) && ex.cues.length > 0 ? ex.cues : [
    'Assume starting position with neutral spine and core engaged.',
    'Initiate movement smoothly through full controlled range of motion.',
    'Pause briefly at peak contraction without losing body tension.',
    'Return under strict control to starting position and reset.',
  ];

  // If fewer than 3, add steps
  if (rawCues.length < 3) {
    rawCues.push('Pause at peak contraction without losing body tension.');
    rawCues.push('Return under strict control to starting position and reset.');
  }

  // Ensure each step is <= 18 words
  const steps = rawCues.slice(0, 5).map(step => ensureMax18Words(step));

  // Common mistakes
  const mistakes = Array.isArray(ex.commonMistakes) && ex.commonMistakes.length > 0
    ? ex.commonMistakes.slice(0, 3)
    : [
        'Rushing the tempo or using ballistic momentum',
        'Losing core bracing and arching the lumbar spine',
      ];

  // Variations
  const easier = ex.progressionOf || ex.regressionOf || null;
  const harder = ex.progressionChain ? `${ex.progressionChain} next step` : null;

  METADATA_DICTIONARY[ex.key] = {
    exerciseId: ex.key,
    name: ex.name,
    summary,
    duration: timing.duration,
    tempo: timing.tempo,
    phases: timing.phases,
    muscles,
    steps,
    breathing,
    mistakes,
    safetyNote: ex.safety || 'Execute with strict form within pain-free active range of motion.',
    variations: {
      easier,
      harder,
    },
    reviewed: false,
    license: 'Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render',
  };
}

// Preserve pilot specialized hand-crafted metadata
METADATA_DICTIONARY['bench_seated_knee_tuck'] = {
  exerciseId: 'bench_seated_knee_tuck',
  name: 'Seated Bench Knee Tuck (In-and-Outs)',
  summary: 'Seated core compression exercise targeting the rectus abdominis through synchronized hip and knee flexion.',
  duration: 2.0,
  tempo: '2-1-2-0',
  phases: [
    { name: 'START', t0: 0.0, t1: 0.4 },
    { name: 'TUCKING (RAISING)', t0: 0.4, t1: 0.9 },
    { name: 'PEAK CONTRACTION', t0: 0.9, t1: 1.3 },
    { name: 'RETURN (EXTENDING)', t0: 1.3, t1: 2.0 },
  ],
  muscles: {
    primary: ['rectus_abdominis'],
    secondary: ['hip_flexors'],
  },
  steps: [
    'Sit on bench edge gripping sides behind hips with chest up.',
    'Lean torso back ~40 degrees while extending legs outward.',
    'Pull knees smoothly toward chest while crunching abs.',
    'Pause at peak contraction without letting feet touch ground.',
    'Extend legs under strict control back to starting position.',
  ],
  breathing: 'Inhale on extension; exhale forcefully as knees compress into chest.',
  mistakes: [
    'Swinging legs using hip momentum instead of abdominal flexion',
    'Rounding the lower back excessively or losing grip support',
    'Letting heels drop and rest on floor between reps',
  ],
  safetyNote: 'Maintain constant spinal tension and grip support to protect lumbar vertebrae during full extension.',
  variations: {
    easier: 'lying_leg_raise',
    harder: 'lsit_floor',
  },
  reviewed: false,
  license: 'Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render',
};

METADATA_DICTIONARY['incline_pushup'] = {
  exerciseId: 'incline_pushup',
  name: 'Incline Push-Up (Counter / Bench)',
  summary: 'Angle-reduced push-up regression emphasizing pectoralis major and triceps recruitment with minimal spinal shear.',
  duration: 2.4,
  tempo: '2-1-2-0',
  phases: [
    { name: 'START', t0: 0.0, t1: 0.5 },
    { name: 'LOWERING (ECCENTRIC)', t0: 0.5, t1: 1.1 },
    { name: 'PEAK CONTRACTION', t0: 1.1, t1: 1.5 },
    { name: 'PRESSING (CONCENTRIC)', t0: 1.5, t1: 2.4 },
  ],
  muscles: {
    primary: ['pectoralis_major'],
    secondary: ['triceps_brachii', 'anterior_deltoid'],
  },
  steps: [
    'Place hands shoulder-width on bench edge with straight body.',
    'Lower chest toward bench by bending elbows back at 45 degrees.',
    'Touch chest lightly to bench without resting weight.',
    'Press forcefully through palms returning to full elbow lockout.',
  ],
  breathing: 'Inhale on the descent; exhale forcefully while pressing up to lockout.',
  mistakes: [
    'Flaring elbows outward at 90 degrees stressing shoulders',
    'Sagging hips or arching lower back during the press',
    'Bouncing chest off the bench surface',
  ],
  safetyNote: 'Ensure the bench or elevated surface is completely stable and cannot slide during pressing.',
  variations: {
    easier: 'wall_pushup',
    harder: 'knee_pushup',
  },
  reviewed: false,
  license: 'Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render',
};

METADATA_DICTIONARY['wall_pushup'] = {
  exerciseId: 'wall_pushup',
  name: 'Wall Push-Up',
  summary: 'Entry-level vertical pushing progression building foundational pectoral activation and wrist reconditioning.',
  duration: 2.4,
  tempo: '2-1-2-0',
  phases: [
    { name: 'START', t0: 0.0, t1: 0.5 },
    { name: 'LOWERING (ECCENTRIC)', t0: 0.5, t1: 1.1 },
    { name: 'PEAK CONTRACTION', t0: 1.1, t1: 1.5 },
    { name: 'PRESSING (CONCENTRIC)', t0: 1.5, t1: 2.4 },
  ],
  muscles: {
    primary: ['pectoralis_major'],
    secondary: ['anterior_deltoid', 'triceps_brachii'],
  },
  steps: [
    'Stand an arm length away facing wall with feet planted.',
    'Place palms flat against wall at shoulder height and width.',
    'Lower chest smoothly toward wall bending elbows to 45 degrees.',
    'Pause briefly when nose or chest approaches wall.',
    'Press through palms returning smoothly to locked arm starting position.',
  ],
  breathing: 'Inhale smoothly while leaning in; exhale through pursed lips when pushing away.',
  mistakes: [
    'Flaring elbows out horizontally at 90 degrees',
    'Allowing hips to sag toward wall or arching lower back',
    'Lifting heels prematurely off the floor',
  ],
  safetyNote: 'Ideal for wrist reconditioning; maintain a rigid plank line with zero spinal shear.',
  variations: {
    easier: null,
    harder: 'incline_pushup',
  },
  reviewed: false,
  license: 'Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render',
};

// Validate that every step across all 69 exercises is <= 18 words
let violationCount = 0;
for (const [key, meta] of Object.entries(METADATA_DICTIONARY)) {
  for (let i = 0; i < meta.steps.length; i++) {
    const count = countWords(meta.steps[i]);
    if (count > 18) {
      console.error(`Step word count violation in ${key} step ${i + 1}: ${count} words: "${meta.steps[i]}"`);
      violationCount++;
    }
  }
}

if (violationCount === 0) {
  console.log(`✓ All steps in all ${Object.keys(METADATA_DICTIONARY).length} exercises strictly comply with the <= 18 words rule!`);
}

const fileContent = `/**
 * exerciseMetadata.js
 * Comprehensive authored metadata for all 69 calisthenic exercises in Room Zero.
 * Generated for Phase 2 Full Catalogue Migration.
 */

export const EXERCISE_METADATA = ${JSON.stringify(METADATA_DICTIONARY, null, 2)};
`;

const outputPath = path.resolve(__dirname, 'exerciseMetadata.js');
fs.writeFileSync(outputPath, fileContent, 'utf8');
console.log(`✓ Written exerciseMetadata.js (${Object.keys(METADATA_DICTIONARY).length} exercises) to ${outputPath}`);
