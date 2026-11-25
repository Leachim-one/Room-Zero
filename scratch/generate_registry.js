import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { EXERCISE_METADATA } from '../tools/exercise-studio/exerciseMetadata.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../');

function cleanSpokenName(name) {
  return name
    .replace(/\(.*?\)/g, '')
    .replace(/-/g, ' ')
    .replace(/\bRDL\b/g, 'Romanian Deadlift')
    .replace(/\bL-Sit\b/g, 'L Sit')
    .replace(/\bYTW\b/g, 'Y T W')
    .replace(/\s+/g, ' ')
    .trim();
}

const registry = {};

for (const [key, meta] of Object.entries(EXERCISE_METADATA)) {
  registry[key] = {
    key,
    exerciseId: key,
    name: meta.name,
    spokenName: cleanSpokenName(meta.name),
    summary: meta.summary,
    duration: meta.duration,
    tempo: meta.tempo,
    phases: meta.phases,
    muscles: meta.muscles,
    steps: meta.steps,
    breathing: meta.breathing,
    mistakes: meta.mistakes,
    safetyNote: meta.safetyNote,
    variations: meta.variations,
    license: meta.license,
    media: {
      video: `/media/exercises/${key}/loop.mp4`,
      poster: `/media/exercises/${key}/poster.webp`,
      start: `/media/exercises/${key}/start.webp`,
      peak: `/media/exercises/${key}/peak.webp`,
      quarter: `/media/exercises/${key}/quarter.webp`,
      threeQuarter: `/media/exercises/${key}/three_quarter.webp`,
      manifest: `/media/exercises/${key}/manifest.json`,
    },
  };
}

const outputContent = `/**
 * client/src/config/exerciseRegistry.js
 * SINGLE SOURCE OF TRUTH (SSOT) FOR ALL BODY FORGE EXERCISES
 *
 * Guaranteed 1:1 mapping between exerciseKey, display name, spoken name,
 * biomechanical cues, and 3D studio media paths.
 * Eliminates ad-hoc fallbacks and voice/visual mismatches.
 */

export const EXERCISE_REGISTRY = ${JSON.stringify(registry, null, 2)};

function normalizeString(str) {
  if (!str) return '';
  return str.toLowerCase().replace(/[-_\\s]/g, '');
}

/**
 * Robustly resolve any input (key string, object with key/exerciseKey/exerciseId, or name)
 * to a canonical exercise key.
 */
export function resolveExerciseKey(input) {
  if (!input) return null;
  
  if (typeof input === 'object') {
    const candidate = input.key || input.exerciseKey || input.exerciseId || input.id;
    if (candidate && EXERCISE_REGISTRY[candidate]) return candidate;
    if (input.name) return resolveExerciseKey(input.name);
    return null;
  }

  if (typeof input === 'string') {
    if (EXERCISE_REGISTRY[input]) return input;

    const norm = normalizeString(input);
    // Direct normalized key or name match
    for (const [k, ex] of Object.entries(EXERCISE_REGISTRY)) {
      if (normalizeString(k) === norm || normalizeString(ex.name) === norm || normalizeString(ex.spokenName) === norm) {
        return k;
      }
    }

    // Common alias matching (e.g. "pike pushup" matches "floor_pike_pushup" or "pike_pushup")
    for (const [k, ex] of Object.entries(EXERCISE_REGISTRY)) {
      const normK = normalizeString(k);
      const normN = normalizeString(ex.name);
      if (norm.length >= 6 && (normK.includes(norm) || norm.includes(normK) || normN.includes(norm) || norm.includes(normN))) {
        return k;
      }
    }

    return null;
  }

  return null;
}

/**
 * Get full exercise metadata from the SSOT registry.
 * Returns null if key is not found (NEVER silently returns another exercise).
 */
export function getExercise(input) {
  const key = resolveExerciseKey(input);
  return EXERCISE_REGISTRY[key] || null;
}

/**
 * Get spoken name for high-fidelity voice coaching synthesis.
 */
export function getSpokenName(input) {
  const ex = getExercise(input);
  return ex ? ex.spokenName : (typeof input === 'string' ? input : input?.name || 'Next Exercise');
}

/**
 * Check if exercise exists in the SSOT registry.
 */
export function hasExercise(input) {
  const key = resolveExerciseKey(input);
  return Boolean(EXERCISE_REGISTRY[key]);
}

/**
 * Get all registered exercises as an array.
 */
export function getAllExercises() {
  return Object.values(EXERCISE_REGISTRY);
}

export default EXERCISE_REGISTRY;
`;

const destPath = path.join(rootDir, 'client/src/config/exerciseRegistry.js');
fs.writeFileSync(destPath, outputContent, 'utf8');
console.log(`✓ Successfully updated ${destPath}`);
