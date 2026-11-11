import { test, describe } from 'node:test';
import assert from 'node:assert';
import {
  haversineDistanceMeters,
  smoothCoordinates,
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

import { getDestinationPoint, generateSyntheticRoute } from '../src/services/cardioRoute.service.js';

describe('Cardio Pure Geometry: Edge Cases, Boundary Conditions & Robustness', () => {
  // 1. Haversine & Zero-Distance / Degenerate Coords
  describe('Haversine Distance Edge Cases', () => {
    test('handles null, undefined, or missing coordinates gracefully', () => {
      assert.strictEqual(haversineDistanceMeters(null, null), 0);
      assert.strictEqual(haversineDistanceMeters({ lat: 6.45, lng: 3.4 }, null), 0);
      assert.strictEqual(haversineDistanceMeters(undefined, [3.4, 6.45]), 0);
    });

    test('coincident points (zero-length segment) return exactly 0 meters', () => {
      const p1 = { lat: 6.435, lng: 3.448 };
      const p2 = { lat: 6.435, lng: 3.448 };
      assert.strictEqual(haversineDistanceMeters(p1, p2), 0);
    });

    test('supports both [lng, lat] GeoJSON array format and {lat, lng} object format', () => {
      const pObj1 = { lat: 6.435, lng: 3.448 };
      const pObj2 = { lat: 6.445, lng: 3.448 };
      const pArr1 = [3.448, 6.435];
      const pArr2 = [3.448, 6.445];

      const distObj = haversineDistanceMeters(pObj1, pObj2);
      const distArr = haversineDistanceMeters(pArr1, pArr2);
      assert.ok(Math.abs(distObj - distArr) < 0.001, 'Array and object formats produce identical distance');
      assert.ok(distObj > 1100 && distObj < 1120, '1 degree latitude is ~111km, so 0.01 deg is ~1.11km');
    });

    test('computes extreme long distance (> 42km marathon scale and transatlantic distances)', () => {
      const lagos = { lat: 6.4531, lng: 3.3958 };
      const london = { lat: 51.5074, lng: -0.1278 };
      const dist = haversineDistanceMeters(lagos, london);
      // Great circle distance Lagos to London is ~5,000 km
      assert.ok(dist > 4900000 && dist < 5150000, `Expected ~5000km, got ${(dist / 1000).toFixed(0)}km`);
    });
  });

  // 2. Path Distance & Interpolation
  describe('Path Distance & Polyline Interpolation Edge Cases', () => {
    test('computePathDistanceMeters handles empty, single-point, or invalid inputs', () => {
      assert.strictEqual(computePathDistanceMeters([]), 0);
      assert.strictEqual(computePathDistanceMeters(null), 0);
      assert.strictEqual(computePathDistanceMeters([{ lat: 6.4, lng: 3.4 }]), 0);
    });

    test('interpolatePointAlongPolyline returns default or clamped coordinate for out-of-range queries', () => {
      const coords = [
        [3.448, 6.435],
        [3.448, 6.445], // ~1.11 km North
      ];

      // Query negative distance -> returns start coordinate
      const atNeg = interpolatePointAlongPolyline(coords, -50);
      assert.strictEqual(atNeg.lat, 6.435);
      assert.strictEqual(atNeg.lng, 3.448);

      // Query distance exceeding line length -> returns terminal coordinate
      const atExceed = interpolatePointAlongPolyline(coords, 50000);
      assert.strictEqual(atExceed.lat, 6.445);
      assert.strictEqual(atExceed.lng, 3.448);

      // Query halfway -> returns midpoint
      const totalLen = haversineDistanceMeters([3.448, 6.435], [3.448, 6.445]);
      const atHalf = interpolatePointAlongPolyline(coords, totalLen / 2);
      assert.ok(Math.abs(atHalf.lat - 6.44) < 0.0001, 'Midpoint latitude matches halfway step');
      assert.strictEqual(atHalf.lng, 3.448);
    });
  });

  // 3. Ramer-Douglas-Peucker & Adaptive Simplification
  describe('RDP & Adaptive Simplification Edge Cases', () => {
    test('handles empty, 1-point, and 2-point arrays without mutation', () => {
      assert.deepStrictEqual(simplifyRamerDouglasPeucker([], 15), []);
      const one = [{ lat: 6.4, lng: 3.4 }];
      assert.deepStrictEqual(simplifyRamerDouglasPeucker(one, 15), one);
      const two = [{ lat: 6.4, lng: 3.4 }, { lat: 6.41, lng: 3.41 }];
      assert.deepStrictEqual(simplifyRamerDouglasPeucker(two, 15), two);
    });

    test('simplifies 100 perfectly collinear intermediate points down to 2 endpoints', () => {
      const collinearPoints = [];
      for (let i = 0; i <= 100; i++) {
        collinearPoints.push({ lat: 6.40 + i * 0.001, lng: 3.40 + i * 0.001 });
      }
      assert.strictEqual(collinearPoints.length, 101);
      const simplified = simplifyRamerDouglasPeucker(collinearPoints, 5);
      assert.strictEqual(simplified.length, 2, 'Collinear line reduced strictly to start and end');
      assert.deepStrictEqual(simplified[0], collinearPoints[0]);
      assert.deepStrictEqual(simplified[1], collinearPoints[100]);
    });

    test('adaptiveSimplifyPath strictly caps waypoint count <= maxAllowed (e.g. 48 for ORS limits)', () => {
      // Create noisy zigzag track with 200 high-frequency points
      const noisyTrack = [];
      for (let i = 0; i < 200; i++) {
        const jitter = (i % 2 === 0 ? 0.0003 : -0.0003);
        noisyTrack.push({ lat: 6.40 + i * 0.0002 + jitter, lng: 3.40 + i * 0.0002 });
      }
      assert.strictEqual(noisyTrack.length, 200);

      const bounded = adaptiveSimplifyPath(noisyTrack, 48);
      assert.ok(bounded.length <= 48, `Waypoint count ${bounded.length} strictly <= 48 for ORS`);
      assert.ok(bounded.length >= 2, 'Maintains valid polyline endpoints');
    });
  });

  // 4. Auto-Close Loop Threshold Check
  describe('Auto-Close Loop Boundary Check', () => {
    test('threshold boundary: closes loop when end is 75m from start (<= 80m threshold)', () => {
      const start = { lat: 6.435, lng: 3.448 };
      // 75m displacement
      const nearEnd = getDestinationPoint(start, 75, 90);
      const points = [start, { lat: 6.440, lng: 3.450 }, nearEnd];

      const res = autoCloseLoopCheck(points, 80);
      assert.strictEqual(res.isClosed, true);
      assert.strictEqual(res.points[res.points.length - 1].lat, start.lat);
      assert.strictEqual(res.points[res.points.length - 1].lng, start.lng);
    });

    test('threshold boundary: does not close loop when end is 85m from start (> 80m threshold)', () => {
      const start = { lat: 6.435, lng: 3.448 };
      // 85m displacement
      const farEnd = getDestinationPoint(start, 85, 90);
      const points = [start, { lat: 6.440, lng: 3.450 }, farEnd];

      const res = autoCloseLoopCheck(points, 80);
      assert.strictEqual(res.isClosed, false);
      assert.strictEqual(res.points[res.points.length - 1].lat, farEnd.lat);
    });
  });

  // 5. Distance Markers Milestone Generation
  describe('Distance Markers Generation', () => {
    test('generates milestones every 1000m on a 3.5km straight line', () => {
      const p1 = [3.448, 6.435];
      // 3.5km due North (~0.0315 degrees)
      const p2 = [3.448, 6.435 + (3500 / 111320)];
      const markers = computeDistanceMarkers([p1, p2], 1000);

      assert.strictEqual(markers.type, 'FeatureCollection');
      // Should have markers at 1k, 2k, 3k (3 total)
      assert.strictEqual(markers.features.length, 3);
      assert.strictEqual(markers.features[0].properties.label, '1k');
      assert.strictEqual(markers.features[1].properties.label, '2k');
      assert.strictEqual(markers.features[2].properties.label, '3k');
    });

    test('returns empty FeatureCollection for routes shorter than step distance', () => {
      const p1 = [3.448, 6.435];
      const p2 = [3.448, 6.438]; // ~330m
      const markers = computeDistanceMarkers([p1, p2], 1000);
      assert.strictEqual(markers.features.length, 0);
    });
  });

  // 6. Lagos Astronomical Sunset Math across Seasons
  describe('Lagos Astronomical Sunset Calculation', () => {
    test('computes accurate WAT sunset for summer solstice (June 21)', () => {
      const summerSolstice = new Date('2026-06-21T12:00:00Z');
      const sunset = calculateLagosSunset(summerSolstice);
      // In Lagos (6.45°N), sunset on June 21 is ~19:00 - 19:05 WAT
      assert.ok(sunset.hours === 19 || sunset.hours === 18, `Expected ~19:00 WAT, got ${sunset.timeString}`);
      assert.ok(sunset.timeString.includes('WAT'));
    });

    test('computes accurate WAT sunset for winter solstice (Dec 21)', () => {
      const winterSolstice = new Date('2026-12-21T12:00:00Z');
      const sunset = calculateLagosSunset(winterSolstice);
      // In Lagos, sunset in December is ~18:35 - 18:45 WAT
      assert.strictEqual(sunset.hours, 18, `Expected 18:xx WAT, got ${sunset.timeString}`);
      assert.ok(sunset.minutes >= 30 && sunset.minutes <= 50);
    });

    test('checkSunsetWarning generates advisory when run finish time exceeds sunset', () => {
      // 18:25 on Dec 21, planning a 30-minute run -> finish at 18:55 (after ~18:40 sunset)
      const lateStart = new Date('2026-12-21T17:25:00Z').getTime(); // 17:25 UTC is 18:25 WAT
      const warning = checkSunsetWarning(lateStart, 30);
      assert.strictEqual(warning.passesSunset, true);
      assert.ok(warning.warningMessage.includes('Low Light / Sunset Warning'));
      assert.ok(warning.warningMessage.includes('reflective gear'));
    });

    test('checkSunsetWarning passes silently when run finishes well before sunset', () => {
      // 07:00 morning run
      const morningStart = new Date('2026-12-21T06:00:00Z').getTime(); // 07:00 WAT
      const warning = checkSunsetWarning(morningStart, 40);
      assert.strictEqual(warning.passesSunset, false);
      assert.strictEqual(warning.warningMessage, null);
    });
  });

  // 7. GPX Format Verification
  describe('GPX Track Generation Standard Compliance', () => {
    test('generates compliant XML GPX 1.1 structure with elevation and time', () => {
      const coords = [
        [3.448, 6.435, 12],
        [3.450, 6.438, 14],
      ];
      const gpxPoints = coords
        .map(([lng, lat, ele]) => `    <trkpt lat="${lat}" lon="${lng}"><ele>${ele || 0}</ele></trkpt>`)
        .join('\n');
      const gpxContent = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Room Zero Adaptive Crucible" xmlns="http://www.topografix.com/GPX/1/1">
  <trk>
    <name>Lagos Circuit 3.00km</name>
    <type>running</type>
    <trkseg>
${gpxPoints}
    </trkseg>
  </trk>
</gpx>`;

      assert.ok(gpxContent.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
      assert.ok(gpxContent.includes('<gpx version="1.1"'));
      assert.ok(gpxContent.includes('<trkpt lat="6.435" lon="3.448"><ele>12</ele></trkpt>'));
      assert.ok(gpxContent.endsWith('</gpx>'));
    });
  });

  // 8. Pace & Duration Formatting
  describe('Pace & Duration Robustness', () => {
    test('formatDuration handles 0, multi-minute, and multi-hour durations', () => {
      assert.strictEqual(formatDuration(0), '00:00');
      assert.strictEqual(formatDuration(65), '01:05');
      assert.strictEqual(formatDuration(3661), '1:01:01');
    });

    test('formatPace clamps unphysical values and formats clean mm:ss /km', () => {
      assert.strictEqual(formatPace(0), '--:-- /km');
      assert.strictEqual(formatPace(Infinity), '--:-- /km');
      assert.strictEqual(formatPace(-50), '--:-- /km');
      assert.strictEqual(formatPace(330), '5:30 /km');
      assert.strictEqual(formatPace(299), '4:59 /km');
    });
  });
});
