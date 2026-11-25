import fs from 'fs';
import path from 'path';
import assert from 'assert';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';
import { EXERCISE_REGISTRY, resolveExerciseKey } from '../client/src/config/exerciseRegistry.js';
import { MOVEMENT_SPECS_2D, R2_GOLDEN_IDS, getMovementSpec2D } from '../client/src/animation2d/specs/index.js';
import { validateMovementSpec, validateExercisePairDiscrimination } from '../client/src/animation2d/validators.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '../');
const distDir = path.join(rootDir, 'client/dist');

console.log('======================================================');
console.log('🧪 RUNNING PRODUCTION BUNDLE LEAK GUARDRAIL TEST');
console.log('======================================================');

// 0. Ensure deprecated 3D assets & baker tools are completely removed
assert.strictEqual(
  fs.existsSync(path.join(rootDir, 'client/public/media/exercises')),
  false,
  'Legacy client/public/media/exercises must remain decommissioned'
);
assert.strictEqual(
  fs.existsSync(path.join(rootDir, 'tools/exercise-studio')),
  false,
  'Legacy tools/exercise-studio must remain decommissioned'
);
assert.strictEqual(
  fs.existsSync(path.join(rootDir, 'client/src/utils/videoConcurrency.js')),
  false,
  'Legacy VideoConcurrencyManager must remain decommissioned'
);

// 1. Build client
console.log('Executing "npm --prefix client run build"...');
execSync('npm --prefix client run build', { cwd: rootDir, stdio: 'inherit' });
assert.ok(fs.existsSync(distDir), 'client/dist directory must exist');

// 2. Scan bundle for forbidden tokens
const jsFiles = [];
function scanDir(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) scanDir(full);
    else if (entry.name.endsWith('.js') || entry.name.endsWith('.mjs')) jsFiles.push(full);
  }
}
scanDir(distDir);
assert.ok(jsFiles.length > 0, 'client/dist must contain javascript bundles');

const forbiddenTokens = [
  'GLTFLoader',
  'SkeletonUtils',
  'exercise-studio',
  'male_base_mesh',
  'athlete.glb',
  'tools/exercise-studio',
  '/media/exercises/',
  'VideoConcurrencyManager',
];

for (const file of jsFiles) {
  const content = fs.readFileSync(file, 'utf8');
  for (const token of forbiddenTokens) {
    assert.strictEqual(
      content.includes(token),
      false,
      `LEAK DETECTED: Found forbidden token "${token}" in production bundle: ${path.basename(file)}`
    );
  }
}
console.log('✅ PASS: Zero bytes of Three.js / studio / legacy /media/exercises leaked into client/dist.');

console.log('\n======================================================');
console.log('🧪 VERIFYING IDENTITY SSOT & GOLDEN 2D SPECS');
console.log('======================================================');

const exerciseKeys = Object.keys(EXERCISE_REGISTRY);
assert.strictEqual(exerciseKeys.length, 69, 'Catalogue must contain exactly 69 exercises');

// Strict SSOT invariants (C1 prevention)
assert.strictEqual(resolveExerciseKey('pushup'), null, 'Substring match must never return an exercise');
assert.strictEqual(resolveExerciseKey('pike_pushup'), 'pike_pushup');
assert.strictEqual(resolveExerciseKey('diamond_pushup'), 'diamond_pushup');
assert.strictEqual(getMovementSpec2D('missing_exercise_key'), null, 'Missing 2D spec must return null');

for (const key of exerciseKeys) {
  const ex = EXERCISE_REGISTRY[key];
  assert.ok(Array.isArray(ex.steps) && ex.steps.length >= 3, `Steps missing for ${key}`);
  for (let s = 0; s < ex.steps.length; s++) {
    const wordCount = ex.steps[s].trim().split(/\s+/).filter(Boolean).length;
    assert.ok(
      wordCount <= 18,
      `Step ${s + 1} of ${key} exceeds 18 words (${wordCount} words): "${ex.steps[s]}"`
    );
  }
}

assert.strictEqual(R2_GOLDEN_IDS.length, 7, 'Golden 2D specs count must remain 7');
for (const id of exerciseKeys) {
  const spec = getMovementSpec2D(id);
  assert.ok(spec, `Missing 2D MovementSpec for catalogue exercise "${id}"`);
  const res = validateMovementSpec(spec);
  assert.ok(res.valid, `2D validation failed for ${id}: ${res.issues.join(' | ')}`);
}

const pairCheck = validateExercisePairDiscrimination(
  MOVEMENT_SPECS_2D.pike_pushup,
  MOVEMENT_SPECS_2D.diamond_pushup
);
assert.ok(pairCheck.valid, `Pair check failed: ${pairCheck.issues.join(' | ')}`);

console.log(`✅ PASS: All ${exerciseKeys.length} SSOT records valid, 0 Three.js/media leaks, and 69/69 2D specs validated!`);
