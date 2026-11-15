import test from 'node:test';
import assert from 'node:assert/strict';
import {
  haversineDistanceMetersBackend,
  measurePolylineMeters,
  computeCumulativeDistanceMarkers,
  decodePolyline,
  solveCalibratedLoopCircuit,
  routeViaFallbackChain,
  generateSyntheticRoute,
  generateCardioRoute,
} from '../src/services/cardioRoute.service.js';

const LAGOS_START = { lat: 6.5244, lng: 3.3792 };

function encodePolyline6(coords) {
  let lastLat = 0;
  let lastLng = 0;
  let output = '';

  const encodeValue = (num) => {
    let v = num < 0 ? ~(num << 1) : num << 1;
    let chunk = '';
    while (v >= 0x20) {
      chunk += String.fromCharCode((0x20 | (v & 0x1f)) + 63);
      v >>= 5;
    }
    chunk += String.fromCharCode(v + 63);
    return chunk;
  };

  for (const [lng, lat] of coords) {
    const latInt = Math.round(lat * 1e6);
    const lngInt = Math.round(lng * 1e6);
    output += encodeValue(latInt - lastLat);
    output += encodeValue(lngInt - lastLng);
    lastLat = latInt;
    lastLng = lngInt;
  }

  return output;
}

test('decodePolyline decodes Valhalla precision-6 polyline accurately', () => {
  const sampleCoords = [
    [3.3792, 6.5244],
    [3.3851, 6.5298],
    [3.3902, 6.5211],
  ];
  const encoded = encodePolyline6(sampleCoords);
  const decoded = decodePolyline(encoded, 6);

  assert.equal(decoded.length, sampleCoords.length);
  for (let i = 0; i < sampleCoords.length; i++) {
    assert.ok(Math.abs(decoded[i][0] - sampleCoords[i][0]) < 1e-5);
    assert.ok(Math.abs(decoded[i][1] - sampleCoords[i][1]) < 1e-5);
  }
});

test('routeViaFallbackChain enforces 4-tier OSRM -> Valhalla -> ORS -> Cached Circuit fallback order', async () => {
  const simpleCoords = [
    [3.3792, 6.5244],
    [3.3842, 6.5244],
    [3.3842, 6.5294],
    [3.3792, 6.5244],
  ];

  // Scenario A: OSRM fails -> Valhalla wins
  const valhallaWin = await routeViaFallbackChain({
    start: LAGOS_START,
    targetMeters: 3000,
    mode: 'loop',
    customProviders: {
      osrm: async () => {
        throw new Error('OSRM timeout');
      },
      valhalla: async () => ({
        coordinates: simpleCoords,
        distanceMeters: 2980,
        provider: 'valhalla-pedestrian',
        attribution: 'Valhalla + OSM',
      }),
      ors: async () => ({
        coordinates: simpleCoords,
        distanceMeters: 3000,
        provider: 'ors-foot',
      }),
    },
  });
  assert.equal(valhallaWin.provider, 'valhalla-pedestrian');
  assert.deepEqual(valhallaWin.fallbackChainTried, ['osrm-foot', 'valhalla-pedestrian']);

  // Scenario B: OSRM & Valhalla fail -> ORS wins
  const orsWin = await routeViaFallbackChain({
    start: LAGOS_START,
    targetMeters: 3000,
    mode: 'loop',
    customProviders: {
      osrm: async () => {
        throw new Error('OSRM 503');
      },
      valhalla: async () => {
        throw new Error('Valhalla 500');
      },
      ors: async () => ({
        coordinates: simpleCoords,
        distanceMeters: 3025,
        provider: 'ors-foot',
        attribution: 'openrouteservice.org',
      }),
    },
  });
  assert.equal(orsWin.provider, 'ors-foot');
  assert.deepEqual(orsWin.fallbackChainTried, ['osrm-foot', 'valhalla-pedestrian', 'ors-foot']);

  // Scenario C: All 3 upstream providers fail -> Cached Geodesic Circuit wins
  const cachedFallback = await routeViaFallbackChain({
    start: LAGOS_START,
    targetMeters: 5000,
    mode: 'loop',
    customProviders: {
      osrm: async () => {
        throw new Error('offline');
      },
      valhalla: async () => {
        throw new Error('offline');
      },
      ors: async () => {
        throw new Error('offline');
      },
    },
  });
  assert.equal(cachedFallback.provider, 'cached-circuit');
  assert.deepEqual(cachedFallback.fallbackChainTried, [
    'osrm-foot',
    'valhalla-pedestrian',
    'ors-foot',
    'cached-circuit',
  ]);
  assert.ok(cachedFallback.tolerancePercent <= 5.0);
});

test('solveCalibratedLoopCircuit converges within +-5% even with urban detour multiplier', async () => {
  const urbanDetourFactor = 1.48;
  const targetMeters = 5000;

  const solved = await solveCalibratedLoopCircuit({
    start: LAGOS_START,
    targetMeters,
    seed: 12,
    tolerancePercentLimit: 5.0,
    maxIterations: 5,
    routeWaypointsFn: async (coords) => {
      const straightPerimeter = measurePolylineMeters(coords);
      return {
        coordinates: coords,
        distanceMeters: Math.round(straightPerimeter * urbanDetourFactor),
        provider: 'mock-street-graph',
      };
    },
  });

  assert.ok(solved, 'Expected solved loop route');
  assert.ok(
    solved.tolerancePercent <= 5.0,
    `Expected tolerance <= 5.0%, got ${solved.tolerancePercent}%`
  );
  assert.ok(Math.abs(solved.distanceMeters - targetMeters) <= targetMeters * 0.05);
});

test('generateSyntheticRoute loops at 2km, 5km, and 10km stay within +-5% with accurate 1km markers', () => {
  for (const targetMeters of [2000, 5000, 10000]) {
    const route = generateSyntheticRoute({
      start: LAGOS_START,
      targetMeters,
      mode: 'loop',
      seed: 7,
    });

    assert.ok(
      route.tolerancePercent <= 5.0,
      `Target ${targetMeters}m exceeded +-5%: got ${route.distanceMeters}m (${route.tolerancePercent}%)`
    );
    const measured = measurePolylineMeters(route.geometry.coordinates);
    assert.ok(Math.abs(measured - route.distanceMeters) < 5);

    const expectedMarkerCount = Math.floor(measured / 1000);
    const markers = computeCumulativeDistanceMarkers(route.geometry.coordinates, 1000);
    assert.equal(markers.length, expectedMarkerCount);
    if (markers.length > 0) {
      assert.equal(markers[0].label, '1 km');
      assert.ok(haversineDistanceMetersBackend(route.geometry.coordinates[0], markers[0].coordinates) > 200);
    }
  }
});

test('generateCardioRoute serves TTL cache hit on identical repeat request', async () => {
  const first = await generateCardioRoute({
    start: { lat: 6.435, lng: 3.448 },
    targetMeters: 2500,
    mode: 'loop',
    seed: 99,
  });
  assert.equal(first.fromCache, undefined);

  const second = await generateCardioRoute({
    start: { lat: 6.435, lng: 3.448 },
    targetMeters: 2500,
    mode: 'loop',
    seed: 99,
  });
  assert.equal(second.fromCache, true);
  assert.deepEqual(second.fallbackChainTried, ['cache']);
});
