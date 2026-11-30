import { test, describe, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';

import app from '../src/app.js';
import { env } from '../src/config/env.js';
import { User } from '../src/models/User.js';
import { UserFeaturePreference } from '../src/models/UserFeaturePreference.js';
import { ModulePreference } from '../src/modules/navigation/ModulePreference.model.js';
import {
  MODULE_REGISTRY,
  getDefaultExpansionFlags,
  resolveNavItems,
} from '../src/modules/navigation/moduleRegistry.js';
import { requireModule } from '../src/modules/navigation/requireModule.middleware.js';
import { migration001ModulePreferences } from '../src/modules/migrations/001_module_preferences.migration.js';

describe('Phase 1 Server Navigation Registry, Migrations & Module Flags API', () => {
  const createdUserIds = [];
  let server = null;
  let rootApiUrl = '';

  async function makeUser(tag) {
    const u = await User.create({
      name: `Phase1 ${tag}`,
      email: `phase1_nav_${tag}_${Date.now()}_${Math.floor(Math.random() * 10000)}@roomzero.test`,
      password: 'TestPassword123!',
      timezone: 'Africa/Porto-Novo',
      signupDate: new Date(),
    });
    createdUserIds.push(u._id);
    return u;
  }

  function makeToken(userId) {
    return jwt.sign({ userId: String(userId) }, env.JWT_SECRET, { expiresIn: '2h' });
  }

  async function apiCall(token, endpoint, { method = 'GET', body } = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${rootApiUrl}${endpoint}`, {
      method,
      headers,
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
    if (createdUserIds.length > 0) {
      await Promise.all([
        ModulePreference.deleteMany({ userId: { $in: createdUserIds } }).catch(() => {}),
        UserFeaturePreference.deleteMany({ userId: { $in: createdUserIds } }).catch(() => {}),
      ]);
    }
  });

  after(async () => {
    if (createdUserIds.length > 0) {
      await Promise.all([
        ModulePreference.deleteMany({ userId: { $in: createdUserIds } }).catch(() => {}),
        UserFeaturePreference.deleteMany({ userId: { $in: createdUserIds } }).catch(() => {}),
        User.deleteMany({ _id: { $in: createdUserIds } }).catch(() => {}),
      ]);
    }
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await mongoose.disconnect();
  });

  test('P1-01: Exhaustive 512 toggle combinations keep Dashboard first, Calendar last, and Treasury immediately beside Calendar', () => {
    const existingToggles = ['drills', 'languages', 'bodyweight', 'chess'];
    const expansionToggles = [
      'module.conquest',
      'module.library',
      'module.scent_lab',
      'module.treasury',
      'languages.igbo',
    ];
    const total = 1 << (existingToggles.length + expansionToggles.length);

    for (let mask = 0; mask < total; mask += 1) {
      const existingDisabledIds = [];
      for (let i = 0; i < existingToggles.length; i += 1) {
        if (!(mask & (1 << i))) existingDisabledIds.push(existingToggles[i]);
      }
      const expansionFlags = {};
      for (let j = 0; j < expansionToggles.length; j += 1) {
        const key = expansionToggles[j];
        const enabled = Boolean(mask & (1 << (existingToggles.length + j)));
        if (key === 'languages.igbo') {
          if (!enabled) existingDisabledIds.push('languages.igbo');
        } else {
          expansionFlags[key] = enabled;
        }
      }
      const navIds = resolveNavItems(MODULE_REGISTRY, {
        existingDisabledIds,
        expansionFlags,
      }).map((m) => m.id);

      assert.equal(navIds[0], 'dashboard');
      assert.equal(navIds[navIds.length - 1], 'calendar');
      if (expansionFlags['module.treasury']) {
        assert.equal(navIds[navIds.length - 2], 'treasury');
      }
      assert.equal(navIds.includes('igbo_studio'), false);
    }
  });

  test('P1-02: Reversible migration 001 creates collection + unique index idempotently and drops cleanly on down()', async () => {
    const testColName = `test_module_preferences_${Date.now()}`;
    const db = mongoose.connection.db;

    try {
      const up1 = await migration001ModulePreferences.up(db, { collectionName: testColName });
      assert.equal(up1.created, true);

      const indexes = await db.collection(testColName).indexes();
      const userIdx = indexes.find(
        (idx) => idx?.key?.userId === 1 && idx.unique === true
      );
      assert.ok(userIdx, 'Unique userId index must exist after up()');
      assert.equal(userIdx.unique, true);

      // Idempotent second up()
      const up2 = await migration001ModulePreferences.up(db, { collectionName: testColName });
      assert.equal(up2.created, false);

      // Clean rollback
      const down1 = await migration001ModulePreferences.down(db, { collectionName: testColName });
      assert.equal(down1.dropped, true);

      const remaining = await db.listCollections({ name: testColName }, { nameOnly: true }).toArray();
      assert.equal(remaining.length, 0);
    } finally {
      await migration001ModulePreferences.down(db, { collectionName: testColName }).catch(() => {});
    }
  });

  test('P1-03: GET/PUT /api/v1/modules persists switches, enforces defaults, protects core items, and preserves existing /settings/features', async () => {
    const unauth = await apiCall(null, '/modules');
    assert.equal(unauth.status, 401);

    const user = await makeUser('api_flags');
    const token = makeToken(user._id);

    // 1. Default state: Library ON, Conquest/Treasury/Scent Lab OFF
    const initial = await apiCall(token, '/modules');
    assert.equal(initial.status, 200);
    assert.deepEqual(initial.json.data.flags, getDefaultExpansionFlags());
    assert.deepEqual(
      initial.json.data.navItems.map((m) => m.id),
      ['dashboard', 'cs', 'drills', 'languages', 'bodyweight', 'chess', 'library', 'calendar']
    );

    // Existing /settings/features contract remains untouched
    const legacyFeatures = await apiCall(token, '/settings/features');
    assert.equal(legacyFeatures.status, 200);
    assert.deepEqual(legacyFeatures.json.data.disabledFeatureIds, []);

    // 2. Enable Treasury -> sits immediately before Calendar
    const enableTreasury = await apiCall(token, '/modules/flags', {
      method: 'PUT',
      body: { flagKey: 'module.treasury', enabled: true },
    });
    assert.equal(enableTreasury.status, 200);
    const navWithTreasury = enableTreasury.json.data.navItems.map((m) => m.id);
    assert.equal(navWithTreasury[0], 'dashboard');
    assert.equal(navWithTreasury[navWithTreasury.length - 1], 'calendar');
    assert.equal(navWithTreasury[navWithTreasury.length - 2], 'treasury');

    // 3. Disable Library -> hidden from navbar and persisted across refetch
    const disableLibrary = await apiCall(token, '/modules/flags', {
      method: 'PUT',
      body: { flagKey: 'module.library', enabled: false },
    });
    assert.equal(disableLibrary.status, 200);
    assert.equal(disableLibrary.json.data.flags['module.library'], false);
    assert.equal(
      disableLibrary.json.data.navItems.some((m) => m.id === 'library'),
      false
    );

    const refetched = await apiCall(token, '/modules');
    assert.equal(refetched.json.data.flags['module.library'], false);
    assert.equal(refetched.json.data.flags['module.treasury'], true);

    // 4. Reject non-toggleable core items and unknown flags with 400
    for (const badKey of ['dashboard', 'calendar', 'cs', 'module.does_not_exist']) {
      const badRes = await apiCall(token, '/modules/flags', {
        method: 'PUT',
        body: { flagKey: badKey, enabled: false },
      });
      assert.equal(badRes.status, 400, `Expected 400 for ${badKey}`);
    }

    // 5. Zod validation rejects malformed payload
    const malformed = await apiCall(token, '/modules/flags', {
      method: 'PUT',
      body: { flagKey: 'module.library', enabled: 'yes' },
    });
    assert.equal(malformed.status, 400);
  });

  test('P1-04: requireModule middleware enforces 403 when disabled and passes when enabled', async () => {
    const user = await makeUser('middleware');
    const guard = requireModule('treasury');

    // Default: Treasury is OFF -> 403 module_disabled
    let capturedErr = null;
    await guard({ user }, {}, (err) => {
      capturedErr = err || null;
    });
    assert.ok(capturedErr, 'Expected ApiError when treasury is disabled');
    assert.equal(capturedErr.statusCode, 403);
    assert.equal(capturedErr.code, 'module_disabled');

    // Turn Treasury ON via API -> middleware calls next() cleanly
    const token = makeToken(user._id);
    await apiCall(token, '/modules/flags', {
      method: 'PUT',
      body: { flagKey: 'module.treasury', enabled: true },
    });

    capturedErr = 'NOT_CALLED';
    await guard({ user }, {}, (err) => {
      capturedErr = err || null;
    });
    assert.equal(capturedErr, null);
  });
});
