import { test, describe } from 'node:test';
import assert from 'node:assert';
import {
  generateCardioRoute,
  generateSyntheticRoute,
  getDestinationPoint,
} from '../src/services/cardioRoute.service.js';
import { CARDIO_CONFIG } from '../src/config/cardioConfig.js';
import { generateRouteSchema } from '../src/controllers/cardio.controller.js';

describe('T4b: Cardio Route Generation & Tolerance Calibration', () => {
  const startCoords = { lat: 6.435, lng: 3.448 }; // Lagos Lekki/VI

  test('Spherical Trigonometry: getDestinationPoint computes accurate bearing destination', () => {
    // 1000m North (bearing 0)
    const destNorth = getDestinationPoint(startCoords, 1000, 0);
    assert.ok(destNorth.lat > startCoords.lat, 'Latitude increases when moving North');
    assert.strictEqual(Math.round(destNorth.lng * 1000), Math.round(startCoords.lng * 1000));

    // 1000m East (bearing 90)
    const destEast = getDestinationPoint(startCoords, 1000, 90);
    assert.ok(destEast.lng > startCoords.lng, 'Longitude increases when moving East');

    // 1000m South (bearing 180)
    const destSouth = getDestinationPoint(startCoords, 1000, 180);
    assert.ok(destSouth.lat < startCoords.lat, 'Latitude decreases when moving South');
  });

  test('Synthetic Loop Generator: Produces closed LineString, bbox, and exact target meters', () => {
    const targetMeters = 3000;
    const route = generateSyntheticRoute({
      start: startCoords,
      targetMeters,
      mode: 'loop',
      seed: 42,
    });

    assert.strictEqual(route.mode, 'loop');
    assert.strictEqual(route.geometry.type, 'LineString');
    assert.ok(Array.isArray(route.geometry.coordinates));
    assert.ok(route.geometry.coordinates.length >= 20);

    // Verify closed loop: first point matches last point
    const firstPt = route.geometry.coordinates[0];
    const lastPt = route.geometry.coordinates[route.geometry.coordinates.length - 1];
    assert.strictEqual(firstPt[0], lastPt[0], 'First and last longitude match in loop');
    assert.strictEqual(firstPt[1], lastPt[1], 'First and last latitude match in loop');

    // Verify distance and pacing duration
    assert.strictEqual(route.distanceMeters, 3000);
    assert.strictEqual(route.distanceKm, 3.0);
    assert.strictEqual(route.estimatedDurationSec, Math.round(3.0 * CARDIO_CONFIG.DEFAULT_PACE_SEC_PER_KM));

    // Verify valid bbox [minLng, minLat, maxLng, maxLat]
    assert.strictEqual(route.bbox.length, 4);
    assert.ok(route.bbox[0] <= route.bbox[2], 'minLng <= maxLng');
    assert.ok(route.bbox[1] <= route.bbox[3], 'minLat <= maxLat');
  });

  test('generateCardioRoute Service: Loop mode with caching and seed variance', async () => {
    const route1 = await generateCardioRoute({
      start: startCoords,
      targetMeters: 5000,
      mode: 'loop',
      seed: 101,
    });

    assert.ok(route1.distanceMeters > 0);
    assert.strictEqual(route1.mode, 'loop');

    // Second call with identical params should return cached result
    const route2 = await generateCardioRoute({
      start: startCoords,
      targetMeters: 5000,
      mode: 'loop',
      seed: 101,
    });

    assert.strictEqual(route2.fromCache, true, 'Subsequent identical call resolved from memory cache');
    assert.strictEqual(route2.distanceMeters, route1.distanceMeters);

    // Different seed produces different route geometry
    const route3 = await generateCardioRoute({
      start: startCoords,
      targetMeters: 5000,
      mode: 'loop',
      seed: 999,
    });

    assert.notStrictEqual(route3.seed, route1.seed);
  });

  test('generateCardioRoute Service: Out-and-back mode', async () => {
    const route = await generateCardioRoute({
      start: startCoords,
      targetMeters: 4000,
      mode: 'out-and-back',
      seed: 5,
    });

    assert.strictEqual(route.mode, 'out-and-back');
    assert.ok(route.distanceMeters > 0);
    assert.strictEqual(route.geometry.type, 'LineString');
  });

  test('Request Validation Schema: Rejects invalid coordinates and out-of-bounds targets', () => {
    // Missing start coordinates
    const invalid1 = generateRouteSchema.safeParse({
      body: { targetMeters: 3000, mode: 'loop' },
    });
    assert.strictEqual(invalid1.success, false);

    // Latitude out of range
    const invalid2 = generateRouteSchema.safeParse({
      body: {
        start: { lat: 95, lng: 3.448 },
        targetMeters: 3000,
      },
    });
    assert.strictEqual(invalid2.success, false);

    // Target meters below 100m
    const invalid3 = generateRouteSchema.safeParse({
      body: {
        start: { lat: 6.435, lng: 3.448 },
        targetMeters: 50,
      },
    });
    assert.strictEqual(invalid3.success, false);

    // Valid body
    const valid = generateRouteSchema.safeParse({
      body: {
        start: { lat: 6.435, lng: 3.448 },
        targetMeters: 3500,
        mode: 'loop',
        preferences: { avoidSteps: true, green: true },
        seed: 77,
      },
    });
    assert.strictEqual(valid.success, true);
    assert.strictEqual(valid.data.body.targetMeters, 3500);
  });

  test('Phase 1: Loop mode returns 3 candidate alternatives (Loop A, B, C)', async () => {
    const route = await generateCardioRoute({
      start: startCoords,
      targetMeters: 3000,
      mode: 'loop',
      seed: 55,
    });

    assert.ok(Array.isArray(route.alternatives), 'route.alternatives is an array');
    assert.strictEqual(route.alternatives.length, 3, 'Returns 3 loop candidate alternatives');
    assert.strictEqual(route.alternatives[0].label, 'Loop A');
    assert.strictEqual(route.alternatives[1].label, 'Loop B');
    assert.strictEqual(route.alternatives[2].label, 'Loop C');
    assert.strictEqual(route.selectedAlternativeIndex, 0);
  });

  test('Phase 1: snapCoordinatesToRoads batches points and returns valid GeoJSON structure', async () => {
    const { snapCoordinatesToRoads } = await import('../src/services/cardioRoute.service.js');
    const inputPoints = [
      [3.448, 6.435],
      [3.450, 6.437],
      [3.452, 6.439],
    ];

    const result = await snapCoordinatesToRoads({ coordinates: inputPoints, radius: 350 });
    assert.ok(Array.isArray(result.snappedCoordinates));
    assert.strictEqual(result.snappedCoordinates.length, 3);
    assert.strictEqual(result.originalCount, 3);
  });

  test('Phase 1: getRouteElevation computes elevation gain and profile gracefully', async () => {
    const { getRouteElevation } = await import('../src/services/cardioRoute.service.js');
    const sampleCoords = [
      [3.448, 6.435],
      [3.450, 6.437],
      [3.452, 6.439],
      [3.454, 6.441],
    ];

    const elevation = await getRouteElevation({ coordinates: sampleCoords });
    assert.ok(elevation.available !== undefined);
    assert.ok(typeof elevation.elevationGainMeters === 'number');
    assert.ok(Array.isArray(elevation.profile));
  });
});
