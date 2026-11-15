import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import app from '../src/app.js';
import { env } from '../src/config/env.js';
import { User } from '../src/models/User.js';
import { ProgressEvent } from '../src/models/ProgressEvent.js';
import {
  toLocalDateString,
  computeStreaksFromDates,
} from '../src/services/progressEvents.service.js';

describe('TG0: Progress Events Foundation', () => {
  let server;
  let baseUrl;
  let testUser;
  let authToken;

  before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(env.MONGODB_URI);
    }
    testUser = await User.create({
      name: 'TG0 Progress Tester',
      email: `tg0_progress_${Date.now()}@roomzero.test`,
      password: 'TestPassword123!',
      timezone: 'Africa/Lagos',
    });
    authToken = jwt.sign({ userId: testUser._id }, env.JWT_SECRET, { expiresIn: '1h' });

    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    if (testUser?._id) {
      await ProgressEvent.deleteMany({ userId: testUser._id });
      await User.deleteOne({ _id: testUser._id });
    }
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });

  async function apiRequest(path, options = {}) {
    const res = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
        ...(options.headers || {}),
      },
    });
    const json = await res.json();
    return { status: res.status, json };
  }

  test('buckets 23:30 and 00:30 local events accurately in Africa/Lagos (UTC+1)', () => {
    // 22:30 UTC is 23:30 Africa/Lagos on Nov 15
    assert.strictEqual(toLocalDateString('2026-11-15T22:30:00Z', 'Africa/Lagos'), '2026-11-15');
    // 23:30 UTC is 00:30 Africa/Lagos on Nov 16
    assert.strictEqual(toLocalDateString('2026-11-15T23:30:00Z', 'Africa/Lagos'), '2026-11-16');
  });

  test('valid event stored via POST /api/progress/events', async () => {
    const { status, json } = await apiRequest('/api/progress/events', {
      method: 'POST',
      body: JSON.stringify({
        module: 'chess',
        page: '/chess',
        kind: 'session_completed',
        date: '2026-11-14T15:00:00Z',
        durationSec: 420,
        passed: true,
        score: 88,
        metrics: { elo: 445, stars: 3 },
        meta: { opponent: 'Level 2 Bot' },
        dedupeKey: `tg0-valid-${Date.now()}`,
      }),
    });

    assert.strictEqual(status, 201);
    assert.strictEqual(json.success, true);
    assert.strictEqual(json.deduped, false);
    assert.strictEqual(json.data.event.module, 'chess');
    assert.strictEqual(json.data.event.localDate, '2026-11-14');
    assert.strictEqual(json.data.event.metrics.stars, 3);
  });

  test('rejects invalid module or kind with 400', async () => {
    const badModule = await apiRequest('/api/progress/events', {
      method: 'POST',
      body: JSON.stringify({
        module: 'biology_fake',
        page: '/fake',
        kind: 'session_completed',
      }),
    });
    assert.strictEqual(badModule.status, 400);

    const badKind = await apiRequest('/api/progress/events', {
      method: 'POST',
      body: JSON.stringify({
        module: 'cs',
        page: '/cs',
        kind: 'invalid_kind',
      }),
    });
    assert.strictEqual(badKind.status, 400);
  });

  test('ignores duplicate dedupeKey idempotently', async () => {
    const dedupeKey = `tg0-dedupe-${Date.now()}`;
    const first = await apiRequest('/api/v1/progress/events', {
      method: 'POST',
      body: JSON.stringify({
        module: 'bodyweight',
        page: '/bodyweight',
        kind: 'session_completed',
        date: '2026-11-15T22:30:00Z', // 23:30 Africa/Lagos on Nov 15
        durationSec: 1200,
        passed: true,
        score: 95,
        metrics: { reps: 45 },
        dedupeKey,
      }),
    });
    assert.strictEqual(first.status, 201);
    assert.strictEqual(first.json.deduped, false);

    const second = await apiRequest('/api/v1/progress/events', {
      method: 'POST',
      body: JSON.stringify({
        module: 'bodyweight',
        page: '/bodyweight',
        kind: 'session_completed',
        date: '2026-11-15T22:30:00Z',
        durationSec: 1200,
        passed: true,
        score: 95,
        metrics: { reps: 45 },
        dedupeKey,
      }),
    });
    assert.strictEqual(second.status, 200);
    assert.strictEqual(second.json.deduped, true);

    const dbCount = await ProgressEvent.countDocuments({ userId: testUser._id, dedupeKey });
    assert.strictEqual(dbCount, 1);
  });

  test('summary and calendar aggregate seeded events with 23:30 / 00:30 Africa/Lagos boundary and module filter', async () => {
    // 00:30 Africa/Lagos on Nov 16
    await apiRequest('/api/progress/events', {
      method: 'POST',
      body: JSON.stringify({
        module: 'cardio',
        page: '/bodyweight?tab=cardio',
        kind: 'session_completed',
        date: '2026-11-15T23:30:00Z', // 00:30 Africa/Lagos -> Nov 16
        durationSec: 1800,
        passed: true,
        score: 100,
        metrics: { distanceKm: 5.02 },
        dedupeKey: `tg0-midnight-after-${Date.now()}`,
      }),
    });

    const summaryRes = await apiRequest('/api/progress/summary');
    assert.strictEqual(summaryRes.status, 200);
    const summary = summaryRes.json.data;
    assert.strictEqual(summary.totalEvents, 3);
    assert.strictEqual(summary.modules.chess.completedSessions, 1);
    assert.strictEqual(summary.modules.chess.latestMetrics.elo, 445);
    assert.strictEqual(summary.modules.bodyweight.completedSessions, 1);
    assert.strictEqual(summary.modules.cardio.completedSessions, 1);
    assert.strictEqual(summary.modules.cardio.latestMetrics.distanceKm, 5.02);

    const calAll = await apiRequest(
      '/api/progress/calendar?from=2026-11-14&to=2026-11-16'
    );
    assert.strictEqual(calAll.status, 200);
    assert.strictEqual(calAll.json.data.days['2026-11-15'].count, 1);
    assert.deepStrictEqual(calAll.json.data.days['2026-11-15'].modules, ['bodyweight']);
    assert.strictEqual(calAll.json.data.days['2026-11-16'].count, 1);
    assert.deepStrictEqual(calAll.json.data.days['2026-11-16'].modules, ['cardio']);

    // Filtered by module=cardio
    const calCardio = await apiRequest(
      '/api/progress/calendar?from=2026-11-14&to=2026-11-16&module=cardio'
    );
    assert.strictEqual(calCardio.status, 200);
    assert.strictEqual(calCardio.json.data.totalEvents, 1);
    assert.strictEqual(calCardio.json.data.days['2026-11-15'], undefined);
    assert.strictEqual(calCardio.json.data.days['2026-11-16'].count, 1);
  });

  test('computeStreaksFromDates calculates streaks accurately across gaps', () => {
    const streaks = computeStreaksFromDates(
      ['2026-11-10', '2026-11-11', '2026-11-12', '2026-11-14', '2026-11-15'],
      '2026-11-15'
    );
    assert.strictEqual(streaks.currentStreak, 2);
    assert.strictEqual(streaks.longestStreak, 3);
    assert.strictEqual(streaks.totalActiveDays, 5);
  });
});
