import test from 'node:test';
import assert from 'node:assert/strict';

import {
  isWithinQuietHours,
  findAdaptiveAlternatives,
  filterSessionForQuietMode,
} from '../../client/src/services/exerciseAlternatives.js';
import { EXERCISE_REGISTRY } from '../../client/src/config/exerciseRegistry.js';

test('TG8-01: Quiet Mode + Compact space excludes high-noise/high-impact exercises and includes plain why', () => {
  const res = findAdaptiveAlternatives(
    'skater_jumps',
    { reason: 'too_noisy', quietMode: true, spaceAvailable: 'compact' },
    EXERCISE_REGISTRY
  );
  assert.ok(res.alternatives.length > 0, 'Expected at least 1 silent compact alternative for skater_jumps');
  for (const alt of res.alternatives) {
    assert.equal(alt.noiseLevel, 'silent', `${alt.key} must be silent`);
    assert.ok(alt.impact === 'none' || alt.impact === 'low', `${alt.key} must have low/no impact`);
    assert.equal(alt.spaceNeeded, 'compact', `${alt.key} must fit compact space`);
    assert.ok(alt.why && alt.why.length > 12, 'Alternative must include a plain-language why');
  }
  assert.equal(res.alternatives.some((a) => a.key === 'burpee_no_pushup'), false);
});

test('TG8-02: Missing pullup bar equipment recommends zero-equipment pulling/biceps alternatives', () => {
  const res = findAdaptiveAlternatives(
    'chin_up_strict',
    { reason: 'missing_equipment', availableEquipment: 'none', quietMode: true },
    EXERCISE_REGISTRY
  );
  assert.ok(res.alternatives.length > 0, 'Expected zero-equipment pull/biceps alternatives');
  for (const alt of res.alternatives) {
    assert.deepEqual(alt.equipment, ['none'], `${alt.key} should require zero equipment`);
  }
});

test('TG8-03: Impossible constraint set returns honest empty result with regression_or_skip fallback', () => {
  const res = findAdaptiveAlternatives(
    'burpee_no_pushup',
    {
      reason: 'short_on_time',
      quietMode: true,
      spaceAvailable: 'compact',
      availableEquipment: 'none',
      maxDurationMin: 0.05, // 3 seconds impossible threshold
    },
    EXERCISE_REGISTRY
  );
  assert.equal(res.alternatives.length, 0);
  assert.ok(res.honestEmptyReason);
  assert.equal(res.fallbackAction, 'regression_or_skip');
});

test('TG8-04: Overnight Quiet Hours local clock check and session pre-filter work accurately', () => {
  const quietCfg = { enabled: true, start: '22:00', end: '07:00' };
  const nightTime = new Date(2026, 10, 16, 23, 30, 0);
  const dayTime = new Date(2026, 10, 16, 14, 0, 0);
  assert.equal(isWithinQuietHours(nightTime, quietCfg), true);
  assert.equal(isWithinQuietHours(dayTime, quietCfg), false);

  const filtered = filterSessionForQuietMode(
    [
      { exerciseKey: 'skater_jumps', name: 'Lateral Plyometric Skater Jumps', sets: [{ targetReps: 10 }] },
      { exerciseKey: 'wall_pushup', name: 'Wall Push-Up', sets: [{ targetReps: 12 }] },
    ],
    { quietMode: true, spaceAvailable: 'compact' },
    EXERCISE_REGISTRY
  );
  assert.equal(filtered.swappedCount, 1);
  assert.equal(filtered.exercises[0].swappedFrom, 'skater_jumps');
  assert.notEqual(filtered.exercises[0].exerciseKey, 'skater_jumps');
  assert.equal(filtered.exercises[1].exerciseKey, 'wall_pushup');
});
