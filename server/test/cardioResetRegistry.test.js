import { test, describe, before, after } from 'node:test';
import assert from 'node:assert';
import mongoose from 'mongoose';
import { MODULE_REGISTRY, resetUserAccountScope } from '../src/config/modules.js';
import { CardioRoute } from '../src/models/CardioRoute.js';
import { CardioRun } from '../src/models/CardioRun.js';
import { env } from '../src/config/env.js';

describe('T4e: Reset Registry Integration (Bodyweight & Everything)', () => {
  let isDbConnected = false;
  const mockUserId = new mongoose.Types.ObjectId();

  before(async () => {
    try {
      if (mongoose.connection.readyState === 0 && env.MONGODB_URI) {
        await mongoose.connect(env.MONGODB_URI);
      }
      isDbConnected = mongoose.connection.readyState === 1;
    } catch (e) {
      console.warn('DB connection skipped in reset registry test:', e.message);
    }
  });

  after(async () => {
    if (isDbConnected) {
      // Clean up mock user docs
      await CardioRoute.deleteMany({ user: mockUserId });
      await CardioRun.deleteMany({ user: mockUserId });
      await mongoose.disconnect();
    }
  });

  test('Module Registry Schema: Bodyweight module registers CardioRoute and CardioRun with user scope', () => {
    const bwConfig = MODULE_REGISTRY.bodyweight;
    assert.ok(bwConfig, 'bodyweight module exists in MODULE_REGISTRY');

    const routeModelEntry = bwConfig.models.find((m) => m.model === CardioRoute);
    const runModelEntry = bwConfig.models.find((m) => m.model === CardioRun);

    assert.ok(routeModelEntry, 'CardioRoute is registered under Bodyweight models');
    assert.strictEqual(routeModelEntry.userField, 'user', 'CardioRoute uses "user" field for ownership');

    assert.ok(runModelEntry, 'CardioRun is registered under Bodyweight models');
    assert.strictEqual(runModelEntry.userField, 'user', 'CardioRun uses "user" field for ownership');
  });

  test('Reset Execution: Bodyweight reset clears all CardioRoute and CardioRun documents for user', async () => {
    if (!isDbConnected) {
      return; // Skip DB execution if offline
    }

    // Seed mock route and run
    await CardioRoute.create({
      user: mockUserId,
      name: 'Lekki Test Circuit',
      distanceMeters: 3000,
      mode: 'loop',
      geometry: {
        type: 'LineString',
        coordinates: [
          [3.448, 6.435],
          [3.450, 6.437],
        ],
      },
      start: { lat: 6.435, lng: 3.448 },
    });

    await CardioRun.create({
      user: mockUserId,
      movingTimeSec: 600,
      elapsedTimeSec: 620,
      distanceMeters: 3000,
      avgPaceSecPerKm: 200,
      track: [{ lat: 6.435, lng: 3.448, timestamp: Date.now() }],
    });

    const routeCountBefore = await CardioRoute.countDocuments({ user: mockUserId });
    const runCountBefore = await CardioRun.countDocuments({ user: mockUserId });
    assert.strictEqual(routeCountBefore, 1);
    assert.strictEqual(runCountBefore, 1);

    // Execute Bodyweight Reset
    const resetResult = await MODULE_REGISTRY.bodyweight.reset(mockUserId);
    assert.ok(resetResult['Cardio Routes'] >= 1, 'Reported Cardio Routes deleted');
    assert.ok(resetResult['Cardio Runs'] >= 1, 'Reported Cardio Runs deleted');

    const routeCountAfter = await CardioRoute.countDocuments({ user: mockUserId });
    const runCountAfter = await CardioRun.countDocuments({ user: mockUserId });
    assert.strictEqual(routeCountAfter, 0, 'CardioRoute collection wiped for user');
    assert.strictEqual(runCountAfter, 0, 'CardioRun collection wiped for user');
  });
});