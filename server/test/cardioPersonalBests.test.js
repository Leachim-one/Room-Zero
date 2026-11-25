import { test, describe } from 'node:test';
import assert from 'node:assert';
import {
  findBestRollingWindowSec,
  downsampleTrack,
} from '../src/services/cardioRun.service.js';

describe('T4d: Cardio Personal Bests Rolling Window & Downsampling', () => {
  // Synthesize a 3 km track with 3 distinct segments:
  // Segment 1 (0 to 1km): slow warm-up (6:00/km -> 360s)
  // Segment 2 (1 to 2km): fast surge (4:30/km -> 270s)
  // Segment 3 (2 to 3km): moderate cruise (5:00/km -> 300s)
  const track = [];
  const startLat = 6.435;
  const startLng = 3.448;
  const metersPerDegLat = 111320;

  // Segment 1: 0 - 1000m in 360 seconds (10 points, 100m each)
  let currentTime = 1000000;
  let currentLat = startLat;
  track.push({ lat: currentLat, lng: startLng, timestamp: currentTime });

  for (let i = 1; i <= 10; i++) {
    currentLat += 100 / metersPerDegLat;
    currentTime += 36000; // 36s per 100m -> 360s/km
    track.push({ lat: currentLat, lng: startLng, timestamp: currentTime });
  }

  // Segment 2: 1000 - 2000m in 270 seconds (10 points, 27s per 100m)
  for (let i = 1; i <= 10; i++) {
    currentLat += 100 / metersPerDegLat;
    currentTime += 27000; // 27s per 100m -> 270s/km
    track.push({ lat: currentLat, lng: startLng, timestamp: currentTime });
  }

  // Segment 3: 2000 - 3100m in 330 seconds (11 points, 30s per 100m)
  for (let i = 1; i <= 11; i++) {
    currentLat += 100 / metersPerDegLat;
    currentTime += 30000; // 30s per 100m -> 300s/km
    track.push({ lat: currentLat, lng: startLng, timestamp: currentTime });
  }

  test('Rolling Window 1K: Accurately identifies fastest consecutive 1 km segment (Segment 2 surge)', () => {
    const best1kSec = findBestRollingWindowSec(track, 1000);
    assert.ok(best1kSec !== null, 'Found 1k window');
    // Segment 2 was 270 seconds. The rolling window should find ~270s (±3s interpolation)
    assert.ok(
      best1kSec >= 265 && best1kSec <= 275,
      `Expected fastest 1k to be ~270s, got ${best1kSec}s`
    );
  });

  test('Rolling Window 2K: Accurately computes fastest consecutive 2 km segment', () => {
    const best2kSec = findBestRollingWindowSec(track, 2000);
    assert.ok(best2kSec !== null, 'Found 2k window');
    // Segment 2 + Segment 3 = 270s + 300s = 570s
    // Segment 1 + Segment 2 = 360s + 270s = 630s
    // Best 2k should be ~570s
    assert.ok(
      best2kSec >= 560 && best2kSec <= 580,
      `Expected fastest 2k to be ~570s, got ${best2kSec}s`
    );
  });

  test('Rolling Window 3K: Computes full 3 km duration', () => {
    const best3kSec = findBestRollingWindowSec(track, 3000);
    assert.ok(best3kSec !== null, 'Found 3k window');
    // Total time = 360s + 270s + 300s = 930s
    assert.ok(
      best3kSec >= 920 && best3kSec <= 940,
      `Expected total 3k to be ~930s, got ${best3kSec}s`
    );
  });

  test('Rolling Window: Returns null if total track distance is less than target window', () => {
    const best5kSec = findBestRollingWindowSec(track, 5000);
    assert.strictEqual(best5kSec, null, 'Returns null when track is shorter than target');
  });

  test('Track Downsampling: Reduces large coordinate arrays while preserving endpoints', () => {
    const largeTrack = [];
    for (let i = 0; i < 500; i++) {
      largeTrack.push({ lat: 6.435 + i * 0.0001, lng: 3.448, timestamp: i * 1000 });
    }

    const downsampled = downsampleTrack(largeTrack, 100);
    assert.ok(downsampled.length <= 105, `Expected <= 105 points, got ${downsampled.length}`);
    assert.strictEqual(downsampled[0].lat, largeTrack[0].lat, 'First point preserved');
    assert.strictEqual(
      downsampled[downsampled.length - 1].lat,
      largeTrack[largeTrack.length - 1].lat,
      'Last point preserved'
    );
  });
});
