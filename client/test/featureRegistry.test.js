import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  NON_TOGGLEABLE_IDS,
  FEATURE_REGISTRY,
  getParentFeatureGroups,
  computeEffectiveDisabledFeatures,
  getVisibleNavItems,
  resolveFeatureForPath,
  resolveFeatureForBodyweightTab,
  getFeatureIdForCalendarModule,
} from '../src/config/featureRegistry.js';

describe('Phase P3 Client Feature Registry', () => {
  test('never includes Dashboard, Calendar, CS Track, Settings, or Logout in toggleable registry', () => {
    const ids = FEATURE_REGISTRY.map((f) => f.id);
    for (const coreId of NON_TOGGLEABLE_IDS) {
      assert.equal(ids.includes(coreId), false, `${coreId} must not be toggleable`);
    }
    const groups = getParentFeatureGroups();
    assert.deepEqual(
      groups.map((g) => g.id),
      ['drills', 'languages', 'bodyweight', 'chess']
    );
  });

  test('computes parent-to-child cascade and derives ordered navigation cleanly', () => {
    const effective = computeEffectiveDisabledFeatures(['languages', 'chess.learn']);
    assert.deepEqual(effective, [
      'chess.learn',
      'languages',
      'languages.english',
      'languages.french',
      'languages.igbo',
      'languages.write',
    ]);

    const visibleFull = getVisibleNavItems([]);
    assert.deepEqual(
      visibleFull.map((i) => i.key),
      ['dashboard', 'cs', 'drills', 'languages', 'bodyweight', 'chess', 'calendar']
    );

    const visibleReduced = getVisibleNavItems(['drills', 'chess']);
    assert.deepEqual(
      visibleReduced.map((i) => i.key),
      ['dashboard', 'cs', 'languages', 'bodyweight', 'calendar']
    );
  });

  test('resolves routes, bodyweight sub-tabs, and calendar modules accurately', () => {
    assert.equal(resolveFeatureForPath('/drills'), 'drills');
    assert.equal(resolveFeatureForPath('/writing'), 'languages.write');
    assert.equal(resolveFeatureForPath('/bodyweight/cardio'), 'bodyweight.cardio');
    assert.equal(resolveFeatureForPath('/bodyweight/fuel'), 'bodyweight.fuel');
    assert.equal(resolveFeatureForPath('/bodyweight/wellbeing'), 'bodyweight.wellbeing');
    assert.equal(resolveFeatureForPath('/bodyweight/workout'), 'bodyweight');
    assert.equal(resolveFeatureForPath('/calendar'), null);
    assert.equal(resolveFeatureForPath('/cs'), null);
    assert.equal(resolveFeatureForBodyweightTab('running'), 'bodyweight.cardio');
    assert.equal(getFeatureIdForCalendarModule('cardio'), 'bodyweight.cardio');
    assert.equal(getFeatureIdForCalendarModule('writing'), 'languages.write');
    assert.equal(getFeatureIdForCalendarModule('cs'), null);
  });
});
