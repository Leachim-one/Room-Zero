import { test, describe } from 'node:test';
import assert from 'node:assert';
import {
  haversineDistanceMeters,
  filterGpsFix,
  computeDistanceToPolyline,
  computePathDistanceMeters,
  simplifyRamerDouglasPeucker,
  adaptiveSimplifyPath,
  autoCloseLoopCheck,
  computeDistanceMarkers,
  interpolatePointAlongPolyline,
  calculateLagosSunset,
  checkSunsetWarning,
  formatDuration,
  formatPace,
  computePaceSecPerKm,
} from '../../client/src/utils/cardioTrackingUtils.js';

describe('T4c: Cardio Live Tracking Geodesy, Noise Filters & Off-Route Math', () => {
  const p1 = { lat: 6.435, lng: 3.448 };
  const p2 = { lat: 6.436, lng: 3.448 }; // ~111 meters North

  test('Haversine Distance: accurately computes local displacement', () => {
    const dist = haversineDistanceMeters(p1, p2);
    assert.ok(dist >= 110 && dist <= 112, `Distance should be ~111m, got ${dist}`);
    assert.strictEqual(haversineDistanceMeters(p1, p1), 0);
  });

  test('Noise Filter: Discards fixes with accuracy > 50m (Phase 4 50m threshold)', () => {
    // 35m accuracy should now be accepted under the 50m threshold
    const fix35m = { lat: 6.4355, lng: 3.448, accuracy: 35, timestamp: 1000 };
    const res35 = filterGpsFix({ prevFix: null, newFix: fix35m });
    assert.strictEqual(res35.valid, true);

    // 55m accuracy should be rejected (> 50m threshold)
    const fix55m = { lat: 6.4355, lng: 3.448, accuracy: 55, timestamp: 1000 };
    const res55 = filterGpsFix({ prevFix: null, newFix: fix55m });
    assert.strictEqual(res55.valid, false);
    assert.ok(res55.reason.includes('Accuracy uncertainty too high'));
  });

  test('Noise Filter: Discards jumps exceeding 9 m/s velocity', () => {
    const prev = { lat: 6.435, lng: 3.448, accuracy: 5, timestamp: 1000 };
    // Move 111m in 2 seconds -> ~55.5 m/s (> 9 m/s jump)
    const jumpFix = { lat: 6.436, lng: 3.448, accuracy: 5, timestamp: 3000 };
    const res = filterGpsFix({ prevFix: prev, newFix: jumpFix });
    assert.strictEqual(res.valid, false);
    assert.ok(res.reason.includes('Implausible jump speed'));
  });

  test('Noise Filter: Discards micro-drift stationary jitter (< 2m)', () => {
    const prev = { lat: 6.435, lng: 3.448, accuracy: 5, timestamp: 1000 };
    // Tiny jitter of 0.8m
    const driftFix = { lat: 6.435005, lng: 3.448002, accuracy: 5, timestamp: 3000 };
    const res = filterGpsFix({ prevFix: prev, newFix: driftFix });
    assert.strictEqual(res.valid, false);
    assert.strictEqual(res.isStationaryDrift, true);
  });

  test('Noise Filter: Accepts realistic running motion (3.5 m/s, accuracy 8m)', () => {
    const prev = { lat: 6.435, lng: 3.448, accuracy: 8, timestamp: 1000 };
    // ~7 meters in 2 seconds -> 3.5 m/s (realistic ~4:45/km running cadence)
    const validFix = { lat: 6.435063, lng: 3.448, accuracy: 8, timestamp: 3000 };
    const res = filterGpsFix({ prevFix: prev, newFix: validFix });
    assert.strictEqual(res.valid, true);
    assert.ok(res.distanceDelta >= 6 && res.distanceDelta <= 8);
    assert.ok(res.smoothedFix);
  });

  test('Polyline Distance: Detects off-route deviations (> 50m)', () => {
    // Simple straight line path
    const path = [
      [3.448, 6.430],
      [3.448, 6.440],
    ]; // North-South line along lng 3.448

    // Point right on line
    const onLinePoint = { lat: 6.435, lng: 3.448 };
    const distOnLine = computeDistanceToPolyline(onLinePoint, path);
    assert.ok(distOnLine < 2, `Point on line should be ~0m away, got ${distOnLine}`);

    // Point 100m East (approx 0.0009 deg lng)
    const offLinePoint = { lat: 6.435, lng: 3.4489 };
    const distOffLine = computeDistanceToPolyline(offLinePoint, path);
    assert.ok(distOffLine >= 90 && distOffLine <= 110, `Off line point should be ~100m away, got ${distOffLine}`);
  });

  test('Pace & Duration Formatting', () => {
    assert.strictEqual(formatDuration(65), '01:05');
    assert.strictEqual(formatDuration(3665), '1:01:05');

    // 1000m in 300s -> 300s/km = 5:00 /km
    const paceSec = computePaceSecPerKm(1000, 300);
    assert.strictEqual(formatPace(paceSec), '5:00 /km');
  });

  test('Phase 2 Geometry: computePathDistanceMeters calculates total path metric length', () => {
    // 3 segments of ~111m each -> total ~333m
    const pts = [
      { lat: 6.435, lng: 3.448 },
      { lat: 6.436, lng: 3.448 },
      { lat: 6.437, lng: 3.448 },
      { lat: 6.438, lng: 3.448 },
    ];
    const totalDist = computePathDistanceMeters(pts);
    assert.ok(totalDist >= 330 && totalDist <= 336, `Expected ~333m, got ${totalDist}`);
  });

  test('Phase 2 Geometry: simplifyRamerDouglasPeucker simplifies colinear points', () => {
    // A straight line with 10 colinear points
    const points = [];
    for (let i = 0; i < 10; i++) {
      points.push({ lat: 6.435 + i * 0.001, lng: 3.448 });
    }
    const simplified = simplifyRamerDouglasPeucker(points, 10);
    assert.strictEqual(simplified.length, 2, 'Colinear line reduced strictly to start and end points');
  });

  test('Phase 2 Geometry: adaptiveSimplifyPath strictly bounds waypoint count <= 48 for ORS limits', () => {
    // Generate an organic 200-point path
    const points = [];
    for (let i = 0; i < 200; i++) {
      points.push({
        lat: 6.435 + (i * 0.0001) + 0.0002 * Math.sin(i / 5),
        lng: 3.448 + (i * 0.0001) + 0.0002 * Math.cos(i / 5),
      });
    }
    const simplified = adaptiveSimplifyPath(points, 40);
    assert.ok(simplified.length <= 48, `Expected <= 48 points for ORS limits, got ${simplified.length}`);
    assert.ok(simplified.length >= 10, `Expected at least 10 representative points, got ${simplified.length}`);
  });

  test('Phase 2 Geometry: autoCloseLoopCheck identifies loops within 80m and closes them', () => {
    const loopPoints = [
      { lat: 6.435, lng: 3.448 },
      { lat: 6.438, lng: 3.448 },
      { lat: 6.438, lng: 3.451 },
      { lat: 6.435, lng: 3.4482 }, // ~22m away from start
    ];
    const res = autoCloseLoopCheck(loopPoints, 80);
    assert.strictEqual(res.isClosed, true);
    assert.strictEqual(res.points[res.points.length - 1].lat, loopPoints[0].lat);
    assert.strictEqual(res.points[res.points.length - 1].lng, loopPoints[0].lng);

    // Open route
    const openPoints = [
      { lat: 6.435, lng: 3.448 },
      { lat: 6.445, lng: 3.448 }, // > 1 km away
    ];
    const openRes = autoCloseLoopCheck(openPoints, 80);
    assert.strictEqual(openRes.isClosed, false);
  });

  test('Phase 3 Vector Map: computeDistanceMarkers generates accurate GeoJSON milestones', () => {
    // Construct a ~3.3 km North-South path along lng 3.448
    // 0.01 deg lat ~ 1113 meters
    const lineCoords = [
      [3.448, 6.430], // Start
      [3.448, 6.460], // End ~3.33 km North
    ];

    // 1 km step markers for long route
    const milestones1k = computeDistanceMarkers(lineCoords, 1000);
    assert.strictEqual(milestones1k.type, 'FeatureCollection');
    assert.ok(milestones1k.features.length >= 3, `Expected at least 3 markers (1k, 2k, 3k), got ${milestones1k.features.length}`);
    assert.strictEqual(milestones1k.features[0].properties.label, '1k');
    assert.strictEqual(milestones1k.features[1].properties.label, '2k');
    assert.strictEqual(milestones1k.features[2].properties.label, '3k');
    assert.strictEqual(milestones1k.features[0].geometry.type, 'Point');
    assert.strictEqual(milestones1k.features[0].geometry.coordinates.length, 2);

    // 500m step markers for short route
    const milestones500m = computeDistanceMarkers(lineCoords, 500);
    assert.ok(milestones500m.features.length >= 6, `Expected at least 6 markers for 500m step, got ${milestones500m.features.length}`);
    assert.strictEqual(milestones500m.features[0].properties.label, '500m');
    assert.strictEqual(milestones500m.features[1].properties.label, '1k');
    assert.strictEqual(milestones500m.features[2].properties.label, '1.5k');

    // Edge cases
    assert.strictEqual(computeDistanceMarkers([]).features.length, 0);
    assert.strictEqual(computeDistanceMarkers([[3.448, 6.43]]).features.length, 0);
  });

  test('Phase 4: interpolatePointAlongPolyline returns accurate intermediate coords', () => {
    // 2-point line ~111m long
    const line = [
      [3.448, 6.435],
      [3.448, 6.436],
    ];

    // Distance 0 -> returns start
    const pStart = interpolatePointAlongPolyline(line, 0);
    assert.strictEqual(pStart.lat, 6.435);
    assert.strictEqual(pStart.lng, 3.448);

    // Distance halfway (~55.5m) -> midpoint
    const pMid = interpolatePointAlongPolyline(line, 55.5);
    assert.ok(Math.abs(pMid.lat - 6.4355) < 0.0001);
    assert.strictEqual(pMid.lng, 3.448);

    // Distance exceeding line length -> returns end point
    const pEnd = interpolatePointAlongPolyline(line, 200);
    assert.strictEqual(pEnd.lat, 6.436);
    assert.strictEqual(pEnd.lng, 3.448);
  });

  test('Phase 4: calculateLagosSunset returns accurate WAT sunset time', () => {
    // June 21 summer solstice
    const solstice = new Date(Date.UTC(2026, 5, 21, 12, 0, 0));
    const sunsetSolstice = calculateLagosSunset(solstice);
    assert.ok(sunsetSolstice.hours === 18 || sunsetSolstice.hours === 19);
    assert.ok(sunsetSolstice.timeString.includes('WAT'));

    // December 21 winter solstice
    const winter = new Date(Date.UTC(2026, 11, 21, 12, 0, 0));
    const sunsetWinter = calculateLagosSunset(winter);
    assert.ok(sunsetWinter.hours === 18 || sunsetWinter.hours === 19);
    assert.ok(sunsetWinter.timeString.includes('WAT'));
  });

  test('Phase 4: checkSunsetWarning flags runs finishing after sunset', () => {
    // Run starting at 18:45 WAT (17:45 UTC) for 30 minutes -> finishes ~19:15 WAT (after ~18:45 sunset)
    const lateEvening = new Date(Date.UTC(2026, 5, 21, 17, 45, 0)).getTime();
    const warnLate = checkSunsetWarning(lateEvening, 30);
    assert.strictEqual(warnLate.passesSunset, true);
    assert.ok(warnLate.warningMessage.includes('Low Light / Sunset Warning'));

    // Run starting at 07:00 WAT (06:00 UTC) for 30 minutes -> finishes well before sunset
    const morning = new Date(Date.UTC(2026, 5, 21, 6, 0, 0)).getTime();
    const warnMorning = checkSunsetWarning(morning, 30);
    assert.strictEqual(warnMorning.passesSunset, false);
    assert.strictEqual(warnMorning.warningMessage, null);
  });
});
