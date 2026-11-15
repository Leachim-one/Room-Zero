import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeWallClockTimers,
  buildRunCheckpoint,
  restoreRunCheckpoint,
  filterGpsFix,
  TRACKING_CONFIG,
} from '../../client/src/utils/cardioTrackingUtils.js';

test('computeWallClockTimers stays exact across simulated 5-minute background sleep and pause windows', () => {
  const T0 = 1_700_000_000_000;

  // Scenario A: 5-minute background suspension with no pauses -> zero lost seconds
  const awake = computeWallClockTimers({
    startedAtEpochMs: T0,
    nowEpochMs: T0 + 300_000,
    accumulatedPausedMs: 0,
    activePauseStartedAtMs: null,
  });
  assert.equal(awake.elapsedSec, 300);
  assert.equal(awake.movingSec, 300);

  // Scenario B: 45s prior pause + currently paused for 30s at T0 + 210s -> moving = 135s
  const pausedNow = computeWallClockTimers({
    startedAtEpochMs: T0,
    nowEpochMs: T0 + 210_000,
    accumulatedPausedMs: 45_000,
    activePauseStartedAtMs: T0 + 180_000,
  });
  assert.equal(pausedNow.elapsedSec, 210);
  assert.equal(pausedNow.movingSec, 135);
  assert.equal(pausedNow.totalPausedMs, 75_000);

  // Scenario C: Frozen upon finish epoch even if clock reads 10 minutes later
  const finished = computeWallClockTimers({
    startedAtEpochMs: T0,
    nowEpochMs: T0 + 600_000,
    accumulatedPausedMs: 10_000,
    activePauseStartedAtMs: null,
    stoppedAtEpochMs: T0 + 120_000,
  });
  assert.equal(finished.elapsedSec, 120);
  assert.equal(finished.movingSec, 110);
});

test('buildRunCheckpoint & restoreRunCheckpoint support roundtrip recovery and enforce safety limits', () => {
  const T0 = 1_700_000_000_000;
  const manyPoints = Array.from({ length: 420 }, (_, idx) => ({
    lat: 6.435 + idx * 0.0001,
    lng: 3.448,
    timestamp: T0 + idx * 1000,
  }));

  const raw = buildRunCheckpoint({
    savedAtEpochMs: T0 + 60_000,
    startedAtEpochMs: T0,
    accumulatedPausedMs: 5_000,
    activePauseStartedAtMs: null,
    status: 'running',
    currentCoords: [6.44, 3.448],
    coveredMeters: 1240,
    trackPoints: manyPoints,
    splits: [{ km: 1, splitTimeSec: 310 }],
    mode: 'loop',
    targetDistanceMeters: 3000,
    isSimulated: true,
  });

  // Restore 90s later
  const restored = restoreRunCheckpoint(raw, 12 * 3600 * 1000, T0 + 90_000);
  assert.ok(restored);
  assert.equal(restored.coveredMeters, 1240);
  assert.equal(restored.trackPoints.length, 300, 'Should bound restored breadcrumbs cleanly to 300');
  assert.equal(restored.timers.elapsedSec, 90);
  assert.equal(restored.timers.movingSec, 85);

  // Expired (> 12h) returns null
  assert.equal(restoreRunCheckpoint(raw, 12 * 3600 * 1000, T0 + 13 * 3600 * 1000), null);

  // Finished status returns null
  const finishedRaw = buildRunCheckpoint({ startedAtEpochMs: T0, status: 'finished' });
  assert.equal(restoreRunCheckpoint(finishedRaw), null);

  // Malformed JSON returns null
  assert.equal(restoreRunCheckpoint('{bad-json'), null);
});

test('filterGpsFix filters coarse accuracy, stationary drift, and impossible speed spikes', () => {
  const baseTime = 1_700_000_000_000;
  const prevFix = { lat: 6.435, lng: 3.448, accuracy: 10, timestamp: baseTime };

  // Coarse accuracy (> MAX_ACCURACY_METERS)
  const coarse = filterGpsFix({
    prevFix,
    newFix: {
      lat: 6.4355,
      lng: 3.448,
      accuracy: TRACKING_CONFIG.MAX_ACCURACY_METERS + 50,
      timestamp: baseTime + 5000,
    },
  });
  assert.equal(coarse.valid, false);

  // Stationary jitter (< 5m)
  const jitter = filterGpsFix({
    prevFix,
    newFix: { lat: 6.43501, lng: 3.44801, accuracy: 8, timestamp: baseTime + 4000 },
  });
  assert.equal(jitter.valid, false);
  assert.equal(jitter.isStationaryDrift, true);

  // Realistic ~20m run stride in 5 seconds (~4 m/s)
  const validStep = filterGpsFix({
    prevFix,
    newFix: { lat: 6.43518, lng: 3.448, accuracy: 8, timestamp: baseTime + 5000 },
  });
  assert.equal(validStep.valid, true);
  assert.ok(validStep.distanceDelta > 15 && validStep.distanceDelta < 25);

  // Teleport speed spike (> 200m in 2 seconds)
  const teleport = filterGpsFix({
    prevFix,
    newFix: { lat: 6.44, lng: 3.448, accuracy: 8, timestamp: baseTime + 2000 },
  });
  assert.equal(teleport.valid, false);
});
