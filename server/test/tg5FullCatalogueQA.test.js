import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { EXERCISE_REGISTRY } from '../../client/src/config/exerciseRegistry.js';
import { MOVEMENT_SPECS_2D } from '../../client/src/animation2d/specs/index.js';
import { validateExerciseStrict } from '../../client/src/animation2d/validators.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../..');
const QA_DOCS_DIR = path.join(ROOT_DIR, 'docs', 'animation-qa');

test('TG5-01: All 69 exercises in EXERCISE_REGISTRY have valid strict 2D specs (69/69 PASS)', () => {
  const entries = Object.values(EXERCISE_REGISTRY);
  assert.equal(entries.length, 69, `Expected 69 exercises in EXERCISE_REGISTRY, got ${entries.length}`);
  for (const ex of entries) {
    const spec = MOVEMENT_SPECS_2D[ex.key];
    assert.ok(spec, `Missing 2D movement spec for ${ex.key}`);
    const result = validateExerciseStrict(spec, 61);
    assert.equal(
      result.valid,
      true,
      `Strict validation failed for ${ex.key}: ${result.issues.join('; ')}`,
    );
  }
});

test('TG5-02: All 69 exercises have QA markdown docs with PASS status and >= 2 https:// sources', () => {
  const entries = Object.values(EXERCISE_REGISTRY);
  assert.equal(entries.length, 69);
  for (const ex of entries) {
    const qaPath = path.join(QA_DOCS_DIR, `${ex.key}.md`);
    assert.ok(fs.existsSync(qaPath), `Missing QA doc: docs/animation-qa/${ex.key}.md`);
    const content = fs.readFileSync(qaPath, 'utf8');
    assert.match(content, /\bPASS\b/i, `Expected PASS status in ${ex.key}.md`);
    assert.doesNotMatch(content, /\*\*Status:\*\*\s*`FAIL`/i, `Unexpected FAIL status in ${ex.key}.md`);
    const urls = content.match(/https:\/\/[^\s)]+/g) || [];
    const uniqueUrls = new Set(urls);
    assert.ok(
      uniqueUrls.size >= 2,
      `Expected >= 2 unique https:// sources in ${ex.key}.md, found ${uniqueUrls.size}`,
    );
  }
});
