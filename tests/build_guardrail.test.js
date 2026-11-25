import fs from 'fs';
import path from 'path';
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';
import { EXERCISE_REGISTRY, resolveExerciseKey } from '../client/src/config/exerciseRegistry.js';
import { MOVEMENT_SPECS_2D, R2_GOLDEN_IDS, getMovementSpec2D } from '../client/src/animation2d/specs/index.js';
import { validateMovementSpec, validateExercisePairDiscrimination } from '../client/src/animation2d/validators.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '../');

describe('Production Bundle Leak Guardrail & 2D SSOT Verification', () => {
  const distDir = path.join(rootDir, 'client/dist');

  test('Legacy 3D media & studio directories are decommissioned and absent', () => {
    assert.equal(fs.existsSync(path.join(rootDir, 'client/public/media/exercises')), false);
    assert.equal(fs.existsSync(path.join(rootDir, 'tools/exercise-studio')), false);
    assert.equal(fs.existsSync(path.join(rootDir, 'client/src/utils/videoConcurrency.js')), false);
  });

  test('Client production bundle has zero Three.js / studio / /media/exercises leaks', () => {
    execSync('npm --prefix client run build', { cwd: rootDir, stdio: 'pipe' });
    assert.equal(fs.existsSync(distDir), true);

    const jsFiles = [];
    function scanDir(dir) {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) scanDir(full);
        else if (entry.name.endsWith('.js') || entry.name.endsWith('.mjs')) jsFiles.push(full);
      }
    }
    scanDir(distDir);
    assert.ok(jsFiles.length > 0);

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
        assert.equal(content.includes(token), false, `Forbidden token "${token}" in ${path.basename(file)}`);
      }
    }
  });

  test('EXERCISE_REGISTRY SSOT contains 69 exercises with strict identity resolution and <=18 word steps', () => {
    const keys = Object.keys(EXERCISE_REGISTRY);
    assert.equal(keys.length, 69);

    assert.equal(resolveExerciseKey('pike'), null); // substring no longer matches arbitrarily
    assert.equal(resolveExerciseKey('pushup'), null);
    assert.equal(resolveExerciseKey('pike_pushup'), 'pike_pushup');
    assert.equal(resolveExerciseKey('Pike Push-Up'), 'pike_pushup');
    assert.equal(getMovementSpec2D('unauthored_exercise_xyz'), null);

    for (const key of keys) {
      const ex = EXERCISE_REGISTRY[key];
      assert.equal(ex.key || key, key);
      assert.ok(Array.isArray(ex.steps) && ex.steps.length >= 3, `Steps missing for ${key}`);
      for (const step of ex.steps) {
        const wordCount = step.trim().split(/\s+/).filter(Boolean).length;
        assert.ok(wordCount <= 18, `Step exceeds 18 words for ${key}`);
      }
    }
  });

  test('All 69 catalogue exercises have 2D specs passing kinematic, collision, and pair checks', () => {
    assert.equal(R2_GOLDEN_IDS.length, 7);
    const keys = Object.keys(EXERCISE_REGISTRY);
    assert.equal(keys.length, 69);
    for (const id of keys) {
      const spec = getMovementSpec2D(id);
      assert.ok(spec, `Missing 2D spec for "${id}"`);
      const res = validateMovementSpec(spec);
      assert.equal(res.valid, true, `${id} failed validation: ${res.issues.join('; ')}`);
    }
    const pair = validateExercisePairDiscrimination(
      MOVEMENT_SPECS_2D.pike_pushup,
      MOVEMENT_SPECS_2D.diamond_pushup
    );
    assert.equal(pair.valid, true, pair.issues.join('; '));
  });
});
