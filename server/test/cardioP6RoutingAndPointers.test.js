import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import { CardioRoute } from '../src/models/CardioRoute.js';
import { resetUserAccountScope } from '../src/config/modules.js';
import {
  buildLoopWaypoints,
  trimPolylineToDistance,
  computeBacktrackingRatio,
  computeTurnsMetrics,
  solveCalibratedLoopCircuit,
  solveCalibratedOutAndBack,
  routeViaFallbackChain,
  measurePolylineMeters,
  haversineDistanceMetersBackend,
  saveUserCardioRoute,
  getUserSavedCardioRoutes,
  deleteUserSavedCardioRoute,
  fetchBrouterRoute,
  resetProviderHealthState,
} from '../src/services/cardioRoute.service.js';

describe('Phase P6: Cardio Production Routing, Quality Metrics & Saved Routes CRUD', () => {
  const omoleStart = { lat: 6.6335, lng: 3.3687 };

  test('buildLoopWaypoints places start strictly on perimeter with enclosed non-degenerate polygon', () => {
    const wps = buildLoopWaypoints({
      start: omoleStart,
      radiusMeters: 600,
      pointsCount: 5,
      seed: 42,
      bearingDeg: 60,
    });

    assert.strictEqual(wps.length, 6);
    assert.strictEqual(wps[0][0], omoleStart.lng);
    assert.strictEqual(wps[0][1], omoleStart.lat);
    assert.strictEqual(wps[wps.length - 1][0], omoleStart.lng);
    assert.strictEqual(wps[wps.length - 1][1], omoleStart.lat);

    const interior = wps.slice(0, -1);
    const centroid = [
      interior.reduce((s, p) => s + p[0], 0) / interior.length,
      interior.reduce((s, p) => s + p[1], 0) / interior.length,
    ];
    const startToCentroid = haversineDistanceMetersBackend([omoleStart.lng, omoleStart.lat], centroid);
    assert.ok(startToCentroid > 350, `Expected perimeter start > 350m from centroid, got ${startToCentroid}m`);

    // Signed shoelace area in deg^2 must be clearly positive (non-collinear)
    let shoelace = 0;
    for (let i = 0; i < wps.length - 1; i++) {
      shoelace += wps[i][0] * wps[i + 1][1] - wps[i + 1][0] * wps[i][1];
    }
    assert.ok(Math.abs(shoelace) > 1e-7, 'Loop waypoints must enclose non-zero area');
  });

  test('trimPolylineToDistance cuts polyline to exact cumulative meters with interpolation', () => {
    const line = [
      [3.3687, 6.6335],
      [3.3687, 6.6435], // ~1113 m North
      [3.3787, 6.6435], // ~1105 m East
    ];
    const total = measurePolylineMeters(line);
    assert.ok(total > 2100);

    const trimmed = trimPolylineToDistance(line, 1500);
    assert.ok(Math.abs(trimmed.distanceMeters - 1500) <= 5, `Trimmed distance was ${trimmed.distanceMeters}m`);
    assert.ok(trimmed.endPoint[0] > 3.3687 && trimmed.endPoint[1] > 6.643);
  });

  test('computeBacktrackingRatio distinguishes clean loops (< 0.05) from immediate reversals', () => {
    const squareLoop = [
      [3.368, 6.633],
      [3.374, 6.633],
      [3.374, 6.639],
      [3.368, 6.639],
      [3.368, 6.633],
    ];
    const btLoop = computeBacktrackingRatio(squareLoop);
    assert.ok(btLoop < 0.05, `Expected clean loop backtracking < 0.05, got ${btLoop}`);

    const outBackTrace = [
      [3.368, 6.633],
      [3.371, 6.633],
      [3.374, 6.633],
      [3.377, 6.633],
      [3.380, 6.633],
      [3.377, 6.633],
      [3.374, 6.633],
      [3.371, 6.633],
      [3.368, 6.633],
    ];
    const btOutBack = computeBacktrackingRatio(outBackTrace);
    assert.ok(btOutBack >= 0.35, `Expected doubled path backtracking >= 0.35, got ${btOutBack}`);
  });

  test('computeTurnsMetrics counts 90-degree turns accurately', () => {
    const lShape = [
      [3.368, 6.633],
      [3.373, 6.633], // ~550m East
      [3.373, 6.638], // ~550m North (90 deg turn)
    ];
    const m = computeTurnsMetrics(lShape);
    assert.strictEqual(m.turnsCount, 1);
    assert.ok(m.turnsPerKm > 0.7 && m.turnsPerKm < 1.2);
  });

  test('solveCalibratedLoopCircuit calibrates within 5% target using mocked street router', async () => {
    const mockStreetRouter = async (waypoints) => {
      // Simulate Manhattan grid detour factor of ~1.28x over polygon edges with 20 interpolated points
      const dense = [];
      for (let i = 0; i < waypoints.length - 1; i++) {
        const a = waypoints[i];
        const b = waypoints[i + 1];
        const mid = [b[0], a[1]]; // Manhattan L-corner along street grid
        dense.push(a, mid, b);
      }
      const dist = Math.round(measurePolylineMeters(dense));
      return {
        coordinates: dense,
        distanceMeters: dist,
        providerDistanceMeters: dist,
        streetNames: ['Aromire St', 'Adubifa St'],
        maneuverCount: 8,
        provider: 'mock-osm',
        attribution: 'Mock OSM',
      };
    };

    const res = await solveCalibratedLoopCircuit({
      start: omoleStart,
      targetMeters: 5000,
      seed: 17,
      routeWaypointsFn: mockStreetRouter,
      maxIterations: 4,
      tolerancePercentLimit: 5,
    });

    assert.ok(res);
    assert.ok(res.tolerancePercent <= 5, `Loop tolerance was ${res.tolerancePercent}%`);
    assert.ok(res.backtrackingRatio < 0.25);
  });

  test('solveCalibratedOutAndBack trims outbound leg strictly to targetMeters / 2', async () => {
    const mockStreetOut = async ([startCoord, destCoord]) => {
      // Build Manhattan L-street one-way leg + densified points
      const corner = [destCoord[0], startCoord[1]];
      const pts = [];
      for (let t = 0; t <= 10; t++) {
        pts.push([
          startCoord[0] + (t / 10) * (corner[0] - startCoord[0]),
          startCoord[1],
        ]);
      }
      for (let t = 1; t <= 10; t++) {
        pts.push([
          corner[0],
          corner[1] + (t / 10) * (destCoord[1] - corner[1]),
        ]);
      }
      const dist = Math.round(measurePolylineMeters(pts));
      return {
        coordinates: pts,
        distanceMeters: dist,
        providerDistanceMeters: dist,
        streetNames: ['Allen Ave'],
        maneuverCount: 2,
        provider: 'mock-osm',
        attribution: 'Mock OSM',
      };
    };

    const res = await solveCalibratedOutAndBack({
      start: omoleStart,
      targetMeters: 5000,
      seed: 9,
      routeWaypointsFn: mockStreetOut,
    });

    assert.ok(res);
    assert.ok(Math.abs(res.distanceMeters - 5000) <= 50, `Expected ~5000m, got ${res.distanceMeters}`);
    assert.ok(Array.isArray(res.turnaroundPoint));
    assert.ok(res.turnaroundIndex > 0 && res.turnaroundIndex < res.coordinates.length - 1);
  });

  test('routeViaFallbackChain propagates honest 503 & 429 errors when all live providers fail', async () => {
    await assert.rejects(
      async () => {
        await routeViaFallbackChain({
          start: omoleStart,
          targetMeters: 3000,
          mode: 'loop',
          allowSyntheticFallback: false,
          customProviders: {
            osrm: async () => {
              throw new Error('OSRM down');
            },
            valhalla: async () => {
              throw new Error('Valhalla down');
            },
            ors: async () => {
              throw new Error('ORS down');
            },
          },
        });
      },
      (err) => {
        assert.strictEqual(err.statusCode, 503);
        assert.ok(err.message.includes('Free Run'));
        return true;
      }
    );

    await assert.rejects(
      async () => {
        await routeViaFallbackChain({
          start: omoleStart,
          targetMeters: 3000,
          mode: 'loop',
          customProviders: {
            osrm: async () => {
              const e = new Error('OSRM Foot HTTP 429');
              e.httpStatus = 429;
              e.retryAfter = 18;
              throw e;
            },
            valhalla: async () => {
              const e = new Error('Valhalla HTTP 429');
              e.httpStatus = 429;
              e.retryAfter = 22;
              throw e;
            },
          },
        });
      },
      (err) => {
        assert.strictEqual(err.statusCode, 429);
        assert.ok(Number.isFinite(err.retryAfter));
        return true;
      }
    );
  });

  test('fetchBrouterRoute strips 3D elevation coordinates and rejects ORS GeoJSON missing BRouter signature', async () => {
    const brouterPayload = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {
            creator: 'BRouter-1.7.11-beta',
            'track-length': '2150',
            'total-time': '1240',
            messages: [
              ['Longitude', 'Latitude', 'Elevation', 'Distance', 'WayTags'],
              ['3368700', '6633500', '40', '450', 'highway=residential name=Aromire Ave'],
              ['3371000', '6635000', '42', '600', 'highway=footway'],
            ],
          },
          geometry: {
            type: 'LineString',
            coordinates: [
              [3.3687, 6.6335, 40],
              [3.3698, 6.6345, 41],
              [3.371, 6.636, 42],
              [3.372, 6.6375, 43],
              [3.373, 6.6388, 44],
            ],
          },
        },
      ],
    };

    const parsed = await fetchBrouterRoute(
      [
        [3.3687, 6.6335],
        [3.373, 6.6388],
      ],
      {
        fetchImpl: async () => ({
          ok: true,
          status: 200,
          json: async () => brouterPayload,
        }),
      }
    );

    assert.strictEqual(parsed.provider, 'brouter-pedestrian');
    assert.strictEqual(parsed.coordinates.length, 5);
    assert.strictEqual(parsed.coordinates[0].length, 2);
    assert.strictEqual(parsed.providerDistanceMeters, 2150);
    assert.strictEqual(parsed.durationSec, 1240);
    assert.ok(parsed.streetNames.includes('Aromire Ave'));
    assert.ok(parsed.streetNames.includes('osm:footway'));

    await assert.rejects(
      async () => {
        await fetchBrouterRoute(
          [
            [3.3687, 6.6335],
            [3.373, 6.6388],
          ],
          {
            fetchImpl: async () => ({
              ok: true,
              status: 200,
              json: async () => ({
                type: 'FeatureCollection',
                features: [
                  {
                    type: 'Feature',
                    properties: { summary: { distance: 2950 } },
                    geometry: {
                      type: 'LineString',
                      coordinates: [
                        [3.448, 6.435],
                        [3.45, 6.437],
                      ],
                    },
                  },
                ],
              }),
            }),
          }
        );
      },
      (err) => err.message.includes('Not a BRouter GeoJSON response')
    );
  });

  test('solveCalibratedLoopCircuit propagates AbortError immediately without burning retries across 6 sectors', async () => {
    resetProviderHealthState();
    let callCount = 0;
    await assert.rejects(
      async () => {
        await solveCalibratedLoopCircuit({
          start: omoleStart,
          targetMeters: 5000,
          seed: 42,
          routeWaypointsFn: async () => {
            callCount += 1;
            const err = new Error('The operation was aborted due to timeout');
            err.name = 'AbortError';
            throw err;
          },
        });
      },
      (err) => err.name === 'AbortError'
    );
    assert.strictEqual(callCount, 1, `Expected 1 call before fast failover, got ${callCount}`);
  });

  let isDbConnected = false;
  const mockUserId = new mongoose.Types.ObjectId();

  before(async () => {
    try {
      if (mongoose.connection.readyState === 0 && env.MONGODB_URI) {
        await mongoose.connect(env.MONGODB_URI);
      }
      isDbConnected = mongoose.connection.readyState === 1;
    } catch {}
  });

  after(async () => {
    if (isDbConnected) {
      await CardioRoute.deleteMany({ user: mockUserId });
      await mongoose.disconnect();
    }
  });

  test('CardioRoute saved routes CRUD: rejects Free Run < 300m, saves >= 300m, and wipes on bodyweight reset', async () => {
    if (!isDbConnected) return;

    try {
      // 1. Short Free Run (< 300m) rejected cleanly
      await assert.rejects(
        async () => {
          await saveUserCardioRoute({
            userId: mockUserId,
            payload: {
              name: 'Too Short Walk',
              mode: 'free',
              geometry: {
                type: 'LineString',
                coordinates: [
                  [3.3687, 6.6335],
                  [3.3687, 6.6340],
                  [3.3687, 6.6344], // ~100m
                ],
              },
            },
          });
        },
        (err) => {
          assert.strictEqual(err.statusCode, 400);
          return true;
        }
      );

      // 2. Adequate Free Run (>= 300m) persists & lists cleanly
      const validSaved = await saveUserCardioRoute({
        userId: mockUserId,
        payload: {
          name: 'Omole Evening 1.1km Free Track',
          mode: 'free',
          geometry: {
            type: 'LineString',
            coordinates: [
              [3.3687, 6.6335],
              [3.3687, 6.6385],
              [3.3735, 6.6385], // ~1.08 km
            ],
          },
        },
      });
      assert.ok(validSaved.distanceMeters >= 1000);
      assert.strictEqual(validSaved.mode, 'free');

      const listed = await getUserSavedCardioRoutes(mockUserId);
      assert.strictEqual(listed.length, 1);
      assert.strictEqual(listed[0].name, 'Omole Evening 1.1km Free Track');

      // 3. Delete single route works
      const del = await deleteUserSavedCardioRoute(mockUserId, validSaved.id);
      assert.strictEqual(del.deleted, true);
      assert.strictEqual((await getUserSavedCardioRoutes(mockUserId)).length, 0);

      // 4. Recreate and confirm resetUserAccountScope({ scope: 'bodyweight' }) wipes CardioRoute
      await saveUserCardioRoute({
        userId: mockUserId,
        payload: {
          name: 'Reset Scope Check Route',
          mode: 'free',
          geometry: {
            type: 'LineString',
            coordinates: [
              [3.3687, 6.6335],
              [3.3687, 6.6385],
              [3.3735, 6.6385],
            ],
          },
        },
      });
      assert.strictEqual(await CardioRoute.countDocuments({ user: mockUserId }), 1);
      await resetUserAccountScope({ userId: mockUserId, scope: 'bodyweight' });
      assert.strictEqual(await CardioRoute.countDocuments({ user: mockUserId }), 0);
    } finally {
      await CardioRoute.deleteMany({ user: mockUserId });
    }
  });
});
