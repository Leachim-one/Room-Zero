import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBearingDeg,
  getZoomTierStepKm,
  computeZoomScaledMarkerStyle,
  computeExactKmPoints,
  computeDirectionChevrons,
  layoutKmPointersForViewport,
} from '../src/utils/cardioKmMarkers.js';

// Deterministic linear web-mercator-like screen projection around Lagos (6.45N, 3.45E)
const makeProjector = (originLng = 3.45, originLat = 6.45, zoom = 15) => {
  const pxPerMeter = 0.032 * Math.pow(2, zoom - 11); // ~0.512 px/m at zoom 15
  const cosLat = Math.cos((originLat * Math.PI) / 180);
  const metersPerDegLat = 111320;
  const metersPerDegLng = 111320 * cosLat;
  return (lngLat) => {
    const [lng, lat] = Array.isArray(lngLat) ? lngLat : [lngLat.lng, lngLat.lat];
    return {
      x: 450 + (lng - originLng) * metersPerDegLng * pxPerMeter,
      y: 350 - (lat - originLat) * metersPerDegLat * pxPerMeter,
    };
  };
};

// Build a clean rectangular street loop of target approx length (in meters)
const makeLoopCoords = (originLng = 3.45, originLat = 6.45, sideMeters = 2500) => {
  const dLat = sideMeters / 111320;
  const dLng = sideMeters / (111320 * Math.cos((originLat * Math.PI) / 180));
  const corners = [
    [originLng, originLat],
    [originLng + dLng, originLat],
    [originLng + dLng, originLat + dLat],
    [originLng, originLat + dLat],
    [originLng, originLat],
  ];
  const pts = [];
  for (let i = 0; i < corners.length - 1; i++) {
    for (let s = 0; s < 10; s++) {
      pts.push([
        corners[i][0] + (s / 10) * (corners[i + 1][0] - corners[i][0]),
        corners[i][1] + (s / 10) * (corners[i + 1][1] - corners[i][1]),
      ]);
    }
  }
  pts.push(corners[corners.length - 1]);
  return pts;
};

// Build exact straight-then-turn Out & Back route (5 km East then 5 km West = 10 km total)
const makeOutAndBackCoords = (originLng = 3.45, originLat = 6.45, oneWayMeters = 5000) => {
  const dLng = oneWayMeters / (111320 * Math.cos((originLat * Math.PI) / 180));
  const outbound = [];
  for (let i = 0; i <= 20; i++) {
    outbound.push([originLng + (i / 20) * dLng, originLat]);
  }
  const turnaroundIndex = outbound.length - 1;
  const ret = outbound.slice(0, -1).reverse();
  return {
    coords: [...outbound, ...ret],
    turnaroundIndex,
    turnaroundPoint: outbound[turnaroundIndex],
  };
};

describe('Phase P6: Kilometre Pointer Placement, Zoom Thinning & 48px Spacing Math', () => {
  test('computeBearingDeg returns expected cardinal bearings', () => {
    const north = computeBearingDeg([3.45, 6.45], [3.45, 6.46]);
    const east = computeBearingDeg([3.45, 6.45], [3.46, 6.45]);
    const south = computeBearingDeg([3.45, 6.46], [3.45, 6.45]);
    const west = computeBearingDeg([3.46, 6.45], [3.45, 6.45]);

    assert.ok(north < 2 || north > 358);
    assert.ok(Math.abs(east - 90) < 2);
    assert.ok(Math.abs(south - 180) < 2);
    assert.ok(Math.abs(west - 270) < 2);
  });

  test('getZoomTierStepKm thins pointers (1 km -> 2 km -> 5 km) as zoom decreases', () => {
    assert.strictEqual(getZoomTierStepKm(15.5, 10), 1);
    assert.strictEqual(getZoomTierStepKm(14.3, 21.1), 1);
    assert.strictEqual(getZoomTierStepKm(13.2, 3.0), 1);
    assert.strictEqual(getZoomTierStepKm(13.2, 10.0), 2);
    assert.strictEqual(getZoomTierStepKm(11.9, 10.0), 5);
    assert.strictEqual(getZoomTierStepKm(11.9, 21.1), 5);
  });

  test('computeZoomScaledMarkerStyle scales pill/dot/chevron size cleanly with zoom', () => {
    const low = computeZoomScaledMarkerStyle(11.5);
    const mid = computeZoomScaledMarkerStyle(14.5);
    const high = computeZoomScaledMarkerStyle(17.0);

    assert.ok(low.scale < mid.scale && mid.scale < high.scale);
    assert.ok(low.dotRadius < mid.dotRadius && mid.dotRadius < high.dotRadius);
    assert.ok(low.chevronScale < mid.chevronScale && mid.chevronScale < high.chevronScale);
  });

  test('out-and-back assigns opposite sides for outbound vs return markers and suppresses turnaround overlap', () => {
    const { coords, turnaroundIndex } = makeOutAndBackCoords(3.45, 6.45, 5000);
    const points = computeExactKmPoints(coords, {
      mode: 'out-and-back',
      turnaroundIndex,
      stepMeters: 1000,
    });

    // Outbound 1..4 km, skip 5 km turnaround, Return 6..9 km -> 8 markers
    const outbound = points.filter((p) => p.leg === 'outbound');
    const ret = points.filter((p) => p.leg === 'return');
    assert.strictEqual(outbound.length, 4);
    assert.strictEqual(ret.length, 4);
    assert.ok(points.every((p) => p.km !== 5 && p.km !== 10), 'Turnaround 5k and finish 10k suppressed');
    assert.ok(outbound.every((p) => p.visualSide === 1));
    assert.ok(ret.every((p) => p.visualSide === -1));

    // Layout at zoom 15.5 ensures outbound (north-going/south-offset) and return sit on opposite sides and >= 48px apart
    const projectFn = makeProjector(3.475, 6.45, 15.5);
    const layout = layoutKmPointersForViewport({
      candidates: points,
      chevrons: computeDirectionChevrons(coords, { zoom: 15.5, mode: 'out-and-back', turnaroundIndex }),
      projectFn,
      zoom: 15.5,
      totalDistanceKm: 10,
      obstacles: [
        { kind: 'start-finish', coordinates: coords[0] },
        { kind: 'turnaround', coordinates: coords[turnaroundIndex] },
      ],
      minSpacingPx: 48,
      chevronClearancePx: 44,
    });

    assert.strictEqual(layout.metrics.allClear48px, true);
    assert.ok((layout.metrics.minPairwisePx ?? 999) >= 48);
    assert.ok((layout.metrics.minObstaclePx ?? 999) >= 48);
    assert.ok((layout.metrics.minChevronKmPx ?? 999) >= 44);
    const out1 = layout.visibleMarkers.find((m) => m.km === 1);
    const ret9 = layout.visibleMarkers.find((m) => m.km === 9);
    assert.ok(out1 && ret9, 'Outbound 1km and Return 9km both visible on opposite sides');
    assert.notStrictEqual(
      Math.sign(out1.labelPx.y - out1.anchorPx.y),
      Math.sign(ret9.labelPx.y - ret9.anchorPx.y),
      'Out-and-back return pill must offset to opposite Y side of East-West line'
    );
  });

  test('layoutKmPointersForViewport enforces >= 48px spacing across zooms 11.8, 13.4, 15.0, 16.5 for Loop, Custom & Free Run', () => {
    const loopCoords = makeLoopCoords(3.45, 6.45, 2500); // ~10 km loop
    const customCoords = loopCoords.slice(0, 26); // ~6.25 km custom open path
    const freeBreadcrumbs = loopCoords.slice(0, 12); // ~2.75 km Free Run live trail

    const modes = [
      { mode: 'loop', coords: loopCoords, totalKm: 10, obstacles: [{ kind: 'start-finish', coordinates: loopCoords[0] }] },
      {
        mode: 'custom',
        coords: customCoords,
        totalKm: 6.25,
        obstacles: [
          { kind: 'start', coordinates: customCoords[0] },
          { kind: 'finish', coordinates: customCoords[customCoords.length - 1] },
        ],
      },
      {
        mode: 'free',
        coords: freeBreadcrumbs,
        totalKm: 2.75,
        obstacles: [
          { kind: 'start', coordinates: freeBreadcrumbs[0] },
          { kind: 'live-puck', coordinates: freeBreadcrumbs[freeBreadcrumbs.length - 1] },
        ],
      },
    ];

    for (const entry of modes) {
      for (const zoom of [11.8, 13.4, 15.0, 16.5]) {
        const candidates = computeExactKmPoints(entry.coords, { mode: entry.mode, stepMeters: 1000 });
        const chevrons = computeDirectionChevrons(entry.coords, { zoom, mode: entry.mode });
        const projectFn = makeProjector(3.46, 6.46, zoom);

        const layout = layoutKmPointersForViewport({
          candidates,
          chevrons,
          projectFn,
          zoom,
          totalDistanceKm: entry.totalKm,
          obstacles: entry.obstacles,
          minSpacingPx: 48,
          chevronClearancePx: 44,
        });

        assert.strictEqual(
          layout.metrics.allClear48px,
          true,
          `${entry.mode} @ zoom ${zoom} violated 48px clearance (pairwise=${layout.metrics.minPairwisePx}, obs=${layout.metrics.minObstaclePx})`
        );
        if (entry.mode === 'free' && zoom >= 14.5) {
          assert.ok(layout.visibleMarkers.length >= 2, `Expected 1k & 2k markers in live Free Run, got ${layout.visibleMarkers.length}`);
        }
      }
    }
  });
});
