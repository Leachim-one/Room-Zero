import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert';
import { generateCardioRoute } from '../src/services/cardioRoute.service.js';
import { CARDIO_CONFIG } from '../src/config/cardioConfig.js';
import { env } from '../src/config/env.js';

describe('T4e: OpenRouteService API Tolerance & Error Mapping', () => {
  const originalFetch = global.fetch;
  const originalApiKey = env.ORS_API_KEY;
  const startCoords = { lat: 6.435, lng: 3.448 };

  beforeEach(() => {
    env.ORS_API_KEY = 'mock_ors_key_for_testing_123';
  });

  afterEach(() => {
    global.fetch = originalFetch;
    env.ORS_API_KEY = originalApiKey;
  });

  test('Mocked ORS: Round-trip loop within 15% tolerance selects candidate immediately', async () => {
    const targetMeters = 3000;
    const mockActualDistance = 2950; // 1.6% diff (<15% tolerance)

    global.fetch = async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        type: 'FeatureCollection',
        bbox: [3.44, 6.43, 3.46, 6.45],
        features: [
          {
            type: 'Feature',
            properties: { summary: { distance: mockActualDistance } },
            geometry: {
              type: 'LineString',
              coordinates: [
                [3.448, 6.435],
                [3.450, 6.437],
                [3.448, 6.435],
              ],
            },
          },
        ],
      }),
    });

    const route = await generateCardioRoute({
      start: startCoords,
      targetMeters,
      mode: 'loop',
      seed: 88,
    });

    assert.strictEqual(route.distanceMeters, 2950);
    assert.strictEqual(route.distanceKm, 2.95);
    assert.ok(route.tolerancePercent < 15, `Tolerance was ${route.tolerancePercent}%`);
    assert.strictEqual(route.geometry.coordinates.length, 3);
  });

  test('Mocked ORS Error Mapping: 429 Rate Limit maps to clean user error', async () => {
    global.fetch = async () => ({
      ok: false,
      status: 429,
      text: async () => JSON.stringify({ error: { message: 'Rate limit exceeded' } }),
    });

    await assert.rejects(
      async () => {
        await generateCardioRoute({
          start: startCoords,
          targetMeters: 3000,
          mode: 'loop',
          seed: 42,
        });
      },
      (err) => {
        assert.strictEqual(err.statusCode, 429);
        assert.ok(err.message.includes('rate limit exceeded'));
        return true;
      }
    );
  });

  test('Mocked ORS Error Mapping: 500 Service Down maps to 503 service unavailable with Free Run fallback advice', async () => {
    global.fetch = async () => ({
      ok: false,
      status: 500,
      text: async () => 'Internal Server Error',
    });

    await assert.rejects(
      async () => {
        await generateCardioRoute({
          start: startCoords,
          targetMeters: 3000,
          mode: 'loop',
          seed: 42,
        });
      },
      (err) => {
        assert.strictEqual(err.statusCode, 503);
        assert.ok(err.message.includes('Free Run mode'));
        return true;
      }
    );
  });

  test('Mocked ORS Retry on Failed Seed: Automatically attempts next seed when first fails', async () => {
    let callCount = 0;
    global.fetch = async () => {
      callCount++;
      if (callCount === 1) {
        // First seed fails with 400
        return {
          ok: false,
          status: 400,
          text: async () => JSON.stringify({ error: { message: 'Could not find roundtrip' } }),
        };
      }
      // Second seed succeeds!
      return {
        ok: true,
        status: 200,
        json: async () => ({
          type: 'FeatureCollection',
          bbox: [3.44, 6.43, 3.46, 6.45],
          features: [
            {
              type: 'Feature',
              properties: { summary: { distance: 3050 } },
              geometry: {
                type: 'LineString',
                coordinates: [
                  [3.448, 6.435],
                  [3.451, 6.438],
                  [3.448, 6.435],
                ],
              },
            },
          ],
        }),
      };
    };

    const route = await generateCardioRoute({
      start: startCoords,
      targetMeters: 3000,
      mode: 'loop',
      seed: 10,
    });

    assert.ok(callCount >= 2, `Expected at least 2 fetch calls, got ${callCount}`);
    assert.strictEqual(route.distanceMeters, 3050);
  });

  test('Mocked ORS Error Mapping: Error 2010 maps to 350m walkable road error', async () => {
    global.fetch = async () => ({
      ok: false,
      status: 400,
      text: async () => JSON.stringify({ error: { code: 2010, message: 'Could not find point 0 within a radius of 350.0 meters.' } }),
    });

    await assert.rejects(
      async () => {
        await generateCardioRoute({
          start: startCoords,
          targetMeters: 3000,
          mode: 'loop',
          seed: 42,
        });
      },
      (err) => {
        assert.strictEqual(err.statusCode, 400);
        assert.ok(err.message.includes('350m from a walkable road'), `Got message: ${err.message}`);
        return true;
      }
    );
  });

  test('Mocked ORS Error Mapping: 429 captures Retry-After cooldown header', async () => {
    global.fetch = async () => ({
      ok: false,
      status: 429,
      headers: new Headers({ 'retry-after': '45' }),
      text: async () => JSON.stringify({ error: { message: 'Rate limit exceeded' } }),
    });

    await assert.rejects(
      async () => {
        await generateCardioRoute({
          start: startCoords,
          targetMeters: 3000,
          mode: 'loop',
          seed: 42,
        });
      },
      (err) => {
        assert.strictEqual(err.statusCode, 429);
        assert.strictEqual(err.retryAfter, 45, 'Captured retry-after header');
        return true;
      }
    );
  });
});