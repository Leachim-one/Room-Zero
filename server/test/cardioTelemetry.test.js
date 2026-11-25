import { test, describe } from 'node:test';
import assert from 'node:assert';
import {
  findBestRollingWindowSec,
  downsampleTrack,
} from '../src/services/cardioRun.service.js';

// Earth radius for Haversine
const R = 6371000;
const haversineMeters = (p1, p2) => {
  if (!p1 || !p2) return 0;
  const dLat = ((p2.lat - p1.lat) * Math.PI) / 180;
  const dLng = ((p2.lng - p1.lng) * Math.PI) / 180;
  const φ1 = (p1.lat * Math.PI) / 180;
  const φ2 = (p2.lat * Math.PI) / 180;

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};

// Noise filter logic matching client tracking utils
const filterGpsFix = ({ prevFix, newFix }) => {
  if (!newFix) return { valid: false, reason: 'null_fix' };
  if (newFix.accuracy && newFix.accuracy > 25) {
    return { valid: false, reason: 'low_accuracy', accuracy: newFix.accuracy };
  }
  if (!prevFix) {
    return { valid: true, smoothedFix: newFix, distanceDelta: 0 };
  }

  const distMeters = haversineMeters(prevFix, newFix);
  const timeDeltaSec = (newFix.timestamp - prevFix.timestamp) / 1000;

  if (timeDeltaSec <= 0) return { valid: false, reason: 'invalid_timestamp' };

  const speedMetersPerSec = distMeters / timeDeltaSec;
  if (speedMetersPerSec > 9.0) {
    return { valid: false, reason: 'teleport_jump', speedMetersPerSec };
  }

  if (distMeters < 2.0) {
    return { valid: false, isStationaryDrift: true, distanceDelta: 0 };
  }

  return {
    valid: true,
    smoothedFix: newFix,
    distanceDelta: distMeters,
    speedMetersPerSec,
  };
};

describe('T4e: Cardio Telemetry, Noise Filter, Haversine & Splits', () => {
  test('Haversine Distance: Computes accurate metric distance between known GPS coordinates', () => {
    // Lagos coordinates: Victoria Island to Lekki Toll Gate (~3.15 km)
    const p1 = { lat: 6.4281, lng: 3.4219 };
    const p2 = { lat: 6.4390, lng: 3.4475 };
    const dist = haversineMeters(p1, p2);

    assert.ok(dist >= 3000 && dist <= 3300, `Expected ~3150m, got ${dist.toFixed(1)}m`);
  });

  test('Noise Filter: Discards fixes with low accuracy (> 25m)', () => {
    const prev = { lat: 6.435, lng: 3.448, timestamp: Date.now() };
    const lowAccuracyFix = { lat: 6.4352, lng: 3.4482, accuracy: 35, timestamp: Date.now() + 1000 };

    const res = filterGpsFix({ prevFix: prev, newFix: lowAccuracyFix });
    assert.strictEqual(res.valid, false);
    assert.strictEqual(res.reason, 'low_accuracy');
  });

  test('Noise Filter: Discards unrealistic GPS teleport jumps (> 9 m/s or 32.4 km/h)', () => {
    const prev = { lat: 6.435, lng: 3.448, timestamp: 100000 };
    // 500m jump in 2 seconds = 250 m/s
    const teleportFix = { lat: 6.4395, lng: 3.448, accuracy: 8, timestamp: 102000 };

    const res = filterGpsFix({ prevFix: prev, newFix: teleportFix });
    assert.strictEqual(res.valid, false);
    assert.strictEqual(res.reason, 'teleport_jump');
  });

  test('Noise Filter: Squelches micro-drift when stationary (< 2m)', () => {
    const prev = { lat: 6.435, lng: 3.448, timestamp: 100000 };
    // 0.8 meter micro-jitter
    const jitterFix = { lat: 6.435007, lng: 3.448002, accuracy: 5, timestamp: 103000 };

    const res = filterGpsFix({ prevFix: prev, newFix: jitterFix });
    assert.strictEqual(res.valid, false);
    assert.strictEqual(res.isStationaryDrift, true);
  });

  test('Noise Filter: Accepts legitimate running fixes (~3.5 m/s, good accuracy)', () => {
    const prev = { lat: 6.435, lng: 3.448, timestamp: 100000 };
    // 10.5 meters in 3.0s = 3.5 m/s (12.6 km/h brisk running pace)
    const legitFix = { lat: 6.435094, lng: 3.448, accuracy: 6, timestamp: 103000 };

    const res = filterGpsFix({ prevFix: prev, newFix: legitFix });
    assert.strictEqual(res.valid, true);
    assert.ok(res.distanceDelta >= 10 && res.distanceDelta <= 11);
    assert.ok(res.speedMetersPerSec >= 3.4 && res.speedMetersPerSec <= 3.6);
  });

  test('Kilometre Split Tracking: Accurately segments track into 1k intervals with residual split', () => {
    // Simulate a 2.35 km run
    const splits = [];
    let accumulatedMeters = 0;
    let movingSec = 0;
    let lastSplitTimeSec = 0;

    // Simulate 235 steps of 10m each
    for (let i = 1; i <= 235; i++) {
      accumulatedMeters += 10;
      movingSec += 3; // 3s per 10m -> 300s/km (5:00/km pace)

      const currentKm = Math.floor(accumulatedMeters / 1000);
      if (currentKm > splits.length) {
        const splitTime = movingSec - lastSplitTimeSec;
        lastSplitTimeSec = movingSec;
        splits.push({
          km: currentKm,
          splitTimeSec: splitTime,
          splitPaceSecPerKm: splitTime,
          cumulativeDistanceMeters: currentKm * 1000,
        });
      }
    }

    // Residual distance (> 50m)
    const completedKmDist = splits.length * 1000;
    const residualDist = accumulatedMeters - completedKmDist;
    if (residualDist >= 50) {
      const residualTime = movingSec - lastSplitTimeSec;
      const residualPace = Math.round(residualTime / (residualDist / 1000));
      splits.push({
        km: splits.length + 1,
        splitTimeSec: residualTime,
        splitPaceSecPerKm: residualPace,
        cumulativeDistanceMeters: accumulatedMeters,
        isPartial: true,
      });
    }

    assert.strictEqual(splits.length, 3, 'Should have 2 full splits + 1 partial split');
    assert.strictEqual(splits[0].km, 1);
    assert.strictEqual(splits[0].splitTimeSec, 300);
    assert.strictEqual(splits[1].km, 2);
    assert.strictEqual(splits[1].splitTimeSec, 300);
    assert.strictEqual(splits[2].km, 3);
    assert.strictEqual(splits[2].isPartial, true);
    assert.strictEqual(splits[2].cumulativeDistanceMeters, 2350);
  });
});