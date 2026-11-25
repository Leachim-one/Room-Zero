import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  TIME_PRESSURE_CONFIG,
  describeTimePressure,
  formatPressureValue,
} from '../src/utils/timePressure.js';

describe('R2 Shared TimePressure Formatter & Bounds', () => {
  test('at baseline (100%) reports baseline state, subtitle, and 100% baseline position', () => {
    const res = describeTimePressure(100);
    assert.equal(res.value, 100);
    assert.equal(res.formattedValue, '100');
    assert.equal(res.state, 'baseline');
    assert.equal(res.deltaFromBaseline, 0);
    assert.equal(res.subtitle, 'Clock is at your baseline');
    assert.equal(res.maxPct, TIME_PRESSURE_CONFIG.DEFAULT_MAX_PCT);
    assert.equal(res.baselinePct, 100);
    assert.equal(res.barPercent, res.baselineBarPercent);
    assert.equal(res.isCapped, false);
    assert.match(res.tooltip, /100% baseline/);
    assert.match(res.tooltip, /Capped at 200%/);
  });

  test('above baseline (112%) reports tighter clock subtitle and delta', () => {
    const res = describeTimePressure(112);
    assert.equal(res.value, 112);
    assert.equal(res.state, 'tighter');
    assert.equal(res.deltaFromBaseline, 12);
    assert.equal(res.subtitle, 'Clock is 12% tighter than your baseline');
    assert.equal(res.shortLabel, '+12% tighter');
    assert.ok(res.barPercent > res.baselineBarPercent);
    assert.equal(res.isAtMax, false);
  });

  test('below baseline (83.3%) reports looser clock subtitle and emerald-side position', () => {
    const res = describeTimePressure(83.3);
    assert.equal(res.value, 83.3);
    assert.equal(res.formattedValue, '83.3');
    assert.equal(res.state, 'looser');
    assert.equal(res.deltaFromBaseline, -16.7);
    assert.equal(res.subtitle, 'Clock is 16.7% looser than your baseline');
    assert.equal(res.shortLabel, '-16.7% looser');
    assert.ok(res.barPercent < res.baselineBarPercent);
  });

  test('enforces configured maximum cap (default 200%) and custom cap', () => {
    const atDefaultMax = describeTimePressure(200);
    assert.equal(atDefaultMax.value, 200);
    assert.equal(atDefaultMax.isAtMax, true);
    assert.equal(atDefaultMax.isCapped, false);
    assert.equal(atDefaultMax.barPercent, 100);
    assert.equal(
      atDefaultMax.subtitle,
      'Clock is 100% tighter than your baseline (max 200%)'
    );

    const overCap = describeTimePressure(260);
    assert.equal(overCap.value, 200);
    assert.equal(overCap.rawValue, 260);
    assert.equal(overCap.isCapped, true);
    assert.equal(overCap.isAtMax, true);
    assert.equal(
      overCap.subtitle,
      'Clock is 100% tighter than your baseline (max 200%)'
    );

    const customCap = describeTimePressure(180, 150);
    assert.equal(customCap.value, 150);
    assert.equal(customCap.maxPct, 150);
    assert.equal(customCap.isCapped, true);
    assert.match(customCap.tooltip, /Capped at 150%/);
  });

  test('handles invalid/empty inputs gracefully as 100% baseline', () => {
    assert.equal(describeTimePressure(null).value, 100);
    assert.equal(describeTimePressure(undefined).value, 100);
    assert.equal(describeTimePressure(0).value, 100);
    assert.equal(describeTimePressure(-10).value, 100);
    assert.equal(formatPressureValue(105.0), '105');
    assert.equal(formatPressureValue(105.3), '105.3');
  });
});
