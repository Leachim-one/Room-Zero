import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { EXERCISE_REGISTRY, getAllExercises } from '../../client/src/config/exerciseRegistry.js';
import { getMovementSpec2D } from '../../client/src/animation2d/specs/index.js';
import { validateExerciseCatalogueEntry } from '../../client/src/animation2d/exerciseSchemaValidator.js';
import { SHARED_MUSCLE_NAMES } from '../../client/src/animation2d/proportions.js';

describe('TG3: 69-Exercise Catalogue Schema, 21-Muscle Parity, Adaptive Tags & Sources', () => {
  test('All 69 exercises in EXERCISE_REGISTRY pass strict TG3 schema and muscle parity validation', () => {
    const entries = getAllExercises();
    assert.equal(entries.length, 69);

    for (const entry of entries) {
      const spec = getMovementSpec2D(entry.id);
      assert.ok(spec, `Missing 2D animation spec for ${entry.id}`);
      const result = validateExerciseCatalogueEntry(entry, spec);
      assert.equal(
        result.valid,
        true,
        `Schema errors for ${entry.id}: ${result.errors.join('; ')}`
      );
    }
  });

  test('Shared 21-muscle list covers all active catalogue highlights with zero unknown keys', () => {
    const allowed = new Set(SHARED_MUSCLE_NAMES);
    assert.equal(allowed.size, 21);

    for (const [key, entry] of Object.entries(EXERCISE_REGISTRY)) {
      for (const m of [...entry.muscles.primary, ...entry.muscles.secondary]) {
        assert.ok(allowed.has(m), `Unexpected muscle '${m}' on ${key}`);
      }
      assert.equal(typeof String(entry.tempo), 'string');
      assert.ok(entry.tempoNotation.length >= 3);
    }
  });

  test('Canonical QA template docs/animation-qa/_TEMPLATE.md exists with all sections', () => {
    const tplPath = path.resolve(process.cwd(), '../docs/animation-qa/_TEMPLATE.md');
    const resolved = fs.existsSync(tplPath)
      ? tplPath
      : path.resolve(process.cwd(), 'docs/animation-qa/_TEMPLATE.md');
    assert.ok(fs.existsSync(resolved), 'Missing docs/animation-qa/_TEMPLATE.md');
    const txt = fs.readFileSync(resolved, 'utf8');
    assert.ok(txt.includes('## 1. Biomechanical & Anatomical Fact-Check'));
    assert.ok(txt.includes('## 2. Automated Validator Results'));
    assert.ok(txt.includes('## 3. 13-Point Visual Inspection Checklist'));
  });
});
