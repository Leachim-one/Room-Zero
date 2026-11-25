import { test, describe, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';

import app from '../src/app.js';
import { env } from '../src/config/env.js';
import { MODULE_REGISTRY, resetUserAccountScope } from '../src/config/modules.js';
import { User } from '../src/models/User.js';
import { UserFeaturePreference } from '../src/models/UserFeaturePreference.js';
import { TrackState } from '../src/models/TrackState.js';
import { Attempt } from '../src/models/Attempt.js';
import { ProgressEvent } from '../src/models/ProgressEvent.js';
import { DayLog } from '../src/models/DayLog.js';

describe('Phase P3: Settings Feature Toggles (N2)', () => {
  const createdUserIds = [];
  let server = null;
  let rootApiUrl = '';

  async function makeUser(tag, extra = {}) {
    const u = await User.create({
      name: `P3 ${tag}`,
      email: `p3_feat_${tag}_${Date.now()}_${Math.floor(Math.random() * 1000)}@roomzero.test`,
      password: 'TestPassword123!',
      timezone: 'Africa/Lagos',
      signupDate: new Date(Date.now() - 30 * 86400000),
      ...extra,
    });
    createdUserIds.push(u._id);
    return u;
  }

  function makeToken(userId) {
    return jwt.sign({ userId: String(userId) }, env.JWT_SECRET, { expiresIn: '2h' });
  }

  async function apiCall(token, endpoint, { method = 'GET', body } = {}) {
    const res = await fetch(`${rootApiUrl}${endpoint}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    return { status: res.status, json: JSON.parse(text) };
  }

  before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(env.MONGODB_URI);
    }
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    rootApiUrl = `http://127.0.0.1:${addr.port}/api/v1`;
  });

  afterEach(async () => {
    await UserFeaturePreference.deleteMany({ userId: { $in: createdUserIds } }).catch(() => {});
  });

  after(async () => {
    for (const uid of createdUserIds) {
      await MODULE_REGISTRY.cs.reset(uid).catch(() => {});
      await resetUserAccountScope({ userId: uid, scope: 'everything', resetSettings: true }).catch(
        () => {}
      );
      await User.deleteOne({ _id: uid }).catch(() => {});
    }
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await mongoose.disconnect();
  });

  test('P3-01: Rejects disabling non-toggleable core items and unknown IDs with HTTP 400', async () => {
    const user = await makeUser('non_toggleable');
    const token = makeToken(user._id);

    const initial = await apiCall(token, '/settings/features');
    assert.equal(initial.status, 200);
    assert.deepEqual(initial.json.data.disabledFeatureIds, []);
    assert.ok(initial.json.data.registry.every((f) => !['dashboard', 'calendar', 'cs', 'settings', 'logout'].includes(f.id)));

    for (const coreId of ['dashboard', 'calendar', 'cs', 'cs.mentor', 'settings', 'logout']) {
      const singleRes = await apiCall(token, '/settings/features', {
        method: 'PUT',
        body: { featureId: coreId, enabled: false },
      });
      assert.equal(singleRes.status, 400, `Expected 400 disabling ${coreId}`);
      assert.equal(singleRes.json.code, 'non_toggleable_feature');

      const bulkRes = await apiCall(token, '/settings/features', {
        method: 'PUT',
        body: { disabledFeatureIds: [coreId] },
      });
      assert.equal(bulkRes.status, 400);
      assert.equal(bulkRes.json.code, 'non_toggleable_feature');
    }

    const unknownRes = await apiCall(token, '/settings/features', {
      method: 'PUT',
      body: { featureId: 'nonexistent.module', enabled: false },
    });
    assert.equal(unknownRes.status, 400);
    assert.equal(unknownRes.json.code, 'unknown_feature');
  });

  test('P3-02: Enforces parent/child cascade, rejects orphaned child enable, and restores children cleanly', async () => {
    const user = await makeUser('cascade');
    const token = makeToken(user._id);

    // Explicitly disable languages.english first, then disable parent languages
    let res = await apiCall(token, '/settings/features', {
      method: 'PUT',
      body: { featureId: 'languages.english', enabled: false },
    });
    assert.equal(res.status, 200);

    res = await apiCall(token, '/settings/features', {
      method: 'PUT',
      body: { featureId: 'languages', enabled: false },
    });
    assert.equal(res.status, 200);
    assert.deepEqual(res.json.data.disabledFeatureIds, ['languages', 'languages.english']);
    assert.deepEqual(res.json.data.effectiveDisabledFeatureIds, [
      'languages',
      'languages.english',
      'languages.french',
      'languages.igbo',
      'languages.write',
    ]);
    assert.ok(res.json.data.featureTimestamps['languages']);
    assert.ok(res.json.data.featureTimestamps['languages.igbo']);

    // Enabling child without parent fails unless autoEnableParent: true
    const blockedEnable = await apiCall(token, '/settings/features', {
      method: 'PUT',
      body: { featureId: 'languages.igbo', enabled: true },
    });
    assert.equal(blockedEnable.status, 400);
    assert.equal(blockedEnable.json.code, 'parent_feature_disabled');

    // Re-enabling parent restores igbo & french automatically while preserving explicitly disabled english
    const restoredParent = await apiCall(token, '/settings/features', {
      method: 'PUT',
      body: { featureId: 'languages', enabled: true },
    });
    assert.equal(restoredParent.status, 200);
    assert.deepEqual(restoredParent.json.data.disabledFeatureIds, ['languages.english']);
    assert.deepEqual(restoredParent.json.data.effectiveDisabledFeatureIds, ['languages.english']);
  });

  test('P3-03: requireFeature blocks disabled module routes with 403 feature_disabled (orthogonal to admin/UNLOCK_ALL)', async () => {
    const adminUser = await makeUser('admin_guards', { role: 'admin' });
    const token = makeToken(adminUser._id);

    // Disable drills & bodyweight.cardio & chess.learn & languages.write & languages.igbo
    const put = await apiCall(token, '/settings/features', {
      method: 'PUT',
      body: {
        disabledFeatureIds: [
          'drills',
          'bodyweight.cardio',
          'chess.learn',
          'languages.write',
          'languages.igbo',
        ],
      },
    });
    assert.equal(put.status, 200);

    const expectedBlocked = [
      ['/drills/maths/start', 'POST', {}, 'drills'],
      ['/languages/igbo/items', 'GET', undefined, 'languages.igbo'],
      ['/writing/prompt', 'GET', undefined, 'languages.write'],
      ['/cardio/runs', 'GET', undefined, 'bodyweight.cardio'],
      ['/chess/lessons', 'GET', undefined, 'chess.learn'],
    ];

    for (const [ep, method, body, fid] of expectedBlocked) {
      const r = await apiCall(token, ep, { method, body });
      assert.equal(r.status, 403, `Expected 403 on ${ep}`);
      assert.equal(r.json.code, 'feature_disabled');
      assert.equal(r.json.featureId, fid);
    }

    // Sub-isolation: Drills off does NOT block French spelling under Languages, nor Bodyweight schedule when only Cardio is off, nor Chess Puzzles when only Learn is off
    const frenchDrill = await apiCall(token, '/drills/french_spelling/start', {
      method: 'POST',
      body: {},
    });
    assert.notEqual(frenchDrill.status, 403);

    const bwSched = await apiCall(token, '/bodyweight/schedule');
    assert.equal(bwSched.status, 200);

    const chessPuzzles = await apiCall(token, '/chess/puzzles/next');
    assert.equal(chessPuzzles.status, 200);

    // State still exposes curriculum unlocks untouched alongside feature preferences
    const stateRes = await apiCall(token, '/state');
    assert.equal(stateRes.status, 200);
    assert.ok(stateRes.json.data.state.unlockedTracks.includes('maths'));
    assert.ok(stateRes.json.data.state.effectiveDisabledFeatureIds.includes('drills'));
  });

  test('P3-04: Toggle OFF then ON is non-destructive and restores exact DB state, Stats, and Calendar', async () => {
    const user = await makeUser('roundtrip');
    const token = makeToken(user._id);
    const uid = user._id;

    await TrackState.create([
      { userId: uid, track: 'maths', level: 4, timeScale: 0.9 },
      { userId: uid, track: 'french_writing', level: 2, timeScale: 1.0 },
    ]);
    await Attempt.create({
      userId: uid,
      track: 'maths',
      level: 4,
      timeScale: 0.9,
      questions: [],
      status: 'completed',
      accuracy: 0.9,
      outcome: 'up',
      submittedAt: new Date('2026-11-20T12:00:00Z'),
    });
    await ProgressEvent.create([
      {
        userId: uid,
        module: 'drills',
        page: '/drills',
        kind: 'session_completed',
        date: new Date('2026-11-20T12:05:00Z'),
        localDate: '2026-11-20',
        durationSec: 180,
        passed: true,
        score: 90,
      },
      {
        userId: uid,
        module: 'chess',
        page: '/chess',
        kind: 'session_completed',
        date: new Date('2026-11-20T13:00:00Z'),
        localDate: '2026-11-20',
        durationSec: 600,
        passed: true,
      },
    ]);
    await DayLog.create({
      userId: uid,
      date: '2026-11-20',
      dayNumber: 5,
      checklist: { bodyweight: true, chess: true, biology: false },
    });

    const snapshotDb = async () => ({
      tracks: await TrackState.find({ userId: uid }).sort({ track: 1 }).lean(),
      attempts: await Attempt.find({ userId: uid }).lean(),
      events: await ProgressEvent.find({ userId: uid }).sort({ date: 1 }).lean(),
      dayLogs: await DayLog.find({ userId: uid }).lean(),
    });

    const dbBefore = await snapshotDb();
    const statsBefore = (await apiCall(token, '/stats')).json.data;
    const calBefore = (await apiCall(token, '/progress/calendar?from=2026-11-01&to=2026-11-21')).json.data;
    const sumBefore = (await apiCall(token, '/progress/summary')).json.data;

    assert.equal(statsBefore.crucibleMetrics.totalSessionsCompleted, 1);
    assert.equal(calBefore.totalEvents, 2);
    assert.equal(sumBefore.totalEvents, 2);

    // Turn off Drills & Chess
    const putOff = await apiCall(token, '/settings/features', {
      method: 'PUT',
      body: { disabledFeatureIds: ['drills', 'chess'] },
    });
    assert.equal(putOff.status, 200);

    // DB records remain untouched while APIs filter out disabled modules
    const dbWhileOff = await snapshotDb();
    assert.deepEqual(dbWhileOff, dbBefore);

    const statsWhileOff = (await apiCall(token, '/stats')).json.data;
    const calWhileOff = (await apiCall(token, '/progress/calendar?from=2026-11-01&to=2026-11-21')).json.data;
    const sumWhileOff = (await apiCall(token, '/progress/summary')).json.data;

    assert.equal(statsWhileOff.chess, null);
    assert.equal(statsWhileOff.crucibleMetrics.totalSessionsCompleted, 0);
    assert.equal(calWhileOff.totalEvents, 0);
    assert.equal(sumWhileOff.totalEvents, 0);

    // Turn everything back ON
    const putOn = await apiCall(token, '/settings/features', {
      method: 'PUT',
      body: { disabledFeatureIds: [] },
    });
    assert.equal(putOn.status, 200);

    const dbAfter = await snapshotDb();
    const statsAfter = (await apiCall(token, '/stats')).json.data;
    const calAfter = (await apiCall(token, '/progress/calendar?from=2026-11-01&to=2026-11-21')).json.data;
    const sumAfter = (await apiCall(token, '/progress/summary')).json.data;

    assert.deepEqual(dbAfter, dbBefore);
    assert.deepEqual(statsAfter, statsBefore);
    assert.deepEqual(calAfter, calBefore);
    assert.deepEqual(sumAfter, sumBefore);
  });

  test('P3-05: Reset Everything preserves feature toggles unless resetSettings: true', async () => {
    const user = await makeUser('reset_preserve');
    const token = makeToken(user._id);

    const putSet = await apiCall(token, '/settings/features', {
      method: 'PUT',
      body: { disabledFeatureIds: ['drills', 'chess.puzzles'] },
    });
    assert.equal(putSet.status, 200);

    // Default Reset Everything keeps toggles intact
    const resetKeep = await apiCall(token, '/account/reset', {
      method: 'POST',
      body: { scope: 'everything', confirmation: 'RESET' },
    });
    assert.equal(resetKeep.status, 200);
    assert.equal(resetKeep.json.data.deletedCounts.UserFeaturePreference, 'Preserved');

    const prefsAfterKeep = await apiCall(token, '/settings/features');
    assert.deepEqual(prefsAfterKeep.json.data.disabledFeatureIds, ['chess.puzzles', 'drills']);

    // Opt-in resetSettings: true clears toggles back to default all-on
    const resetClear = await apiCall(token, '/account/reset', {
      method: 'POST',
      body: { scope: 'everything', confirmation: 'RESET', resetSettings: true },
    });
    assert.equal(resetClear.status, 200);
    assert.equal(resetClear.json.data.deletedCounts.UserFeaturePreference, 1);

    const prefsAfterClear = await apiCall(token, '/settings/features');
    assert.deepEqual(prefsAfterClear.json.data.disabledFeatureIds, []);
  });
});
