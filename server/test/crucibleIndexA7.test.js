import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { connectDB } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import app from '../src/app.js';
import { User } from '../src/models/User.js';
import { MODULE_REGISTRY } from '../src/config/modules.js';
import { CRUCIBLE_MODULE_DEFINITIONS } from '../src/config/crucibleIndexConfig.js';
import { computeCrucibleIndexFromSignals } from '../src/services/crucibleIndex.service.js';

let server;
let baseUrl;
let testUser;
let authToken;

before(async () => {
  await connectDB();
  testUser = await User.create({
    email: `crucible-a7-${Date.now()}@roomzero.local`,
    password: 'HashedPassword123!',
    name: 'Michael A7',
    role: 'admin',
    timezone: 'Africa/Lagos',
    isVerified: true,
  });
  authToken = jwt.sign({ userId: testUser._id.toString() }, env.JWT_SECRET, { expiresIn: '2h' });
  server = app.listen(0);
  baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
});

after(async () => {
  if (server) await new Promise((r) => server.close(r));
  if (testUser?._id) {
    await MODULE_REGISTRY.cs.reset(testUser._id).catch(() => {});
    await User.deleteOne({ _id: testUser._id }).catch(() => {});
  }
  await mongoose.disconnect().catch(() => {});
});

test('1. Crucible Index config weights sum cleanly to 1.00 and renormalize to 100% when toggleable modules are disabled', () => {
  const sum = CRUCIBLE_MODULE_DEFINITIONS.reduce((acc, d) => acc + d.baseWeight, 0);
  assert.ok(Math.abs(sum - 1) < 1e-6);

  // With chess and drills turned OFF, remaining weights (cs 0.28 + lang 0.16 + bf 0.16 + cal 0.12 = 0.72) must renormalize!
  const res = computeCrucibleIndexFromSignals({
    moduleScores: { cs: 80, drills: 100, languages: 60, bodyweight: 70, chess: 95, calendar: 50 },
    disabledFeatureIds: ['chess', 'drills'],
  });
  assert.equal(res.activeModulesCount, 4);
  assert.ok(!res.breakdown.some((b) => b.key === 'chess' || b.key === 'drills'));
  const normSum = res.breakdown.reduce((acc, b) => acc + b.normalizedWeightPct, 0);
  assert.ok(normSum >= 98 && normSum <= 102);
  // Expected: (80*0.28 + 60*0.16 + 70*0.16 + 50*0.12)/0.72 = (22.4+9.6+11.2+6)/0.72 = 49.2/0.72 = 68
  assert.equal(res.score, 68);
  assert.equal(res.band, 'high');
});

test('2. Band thresholds & recovery-aware guardrail never advise adding pressure when sleep < 7h or fatigue logged', () => {
  assert.equal(computeCrucibleIndexFromSignals({ moduleScores: { cs: 20, drills: 20, languages: 20, bodyweight: 20, chess: 20, calendar: 20 } }).band, 'underloaded');
  assert.equal(computeCrucibleIndexFromSignals({ moduleScores: { cs: 50, drills: 50, languages: 50, bodyweight: 50, chess: 50, calendar: 50 } }).band, 'balanced');
  assert.equal(computeCrucibleIndexFromSignals({ moduleScores: { cs: 75, drills: 75, languages: 75, bodyweight: 75, chess: 75, calendar: 75 } }).band, 'high');
  assert.equal(computeCrucibleIndexFromSignals({ moduleScores: { cs: 90, drills: 90, languages: 90, bodyweight: 90, chess: 90, calendar: 90 } }).band, 'overload');

  // Sleep 5h triggers recovery guardrail unconditionally!
  const tiredRes = computeCrucibleIndexFromSignals({
    moduleScores: { cs: 30, drills: 30, languages: 30, bodyweight: 30, chess: 30, calendar: 30 },
    wellbeing: { sleepHours: 5.2, sorenessLevel: 8, mood: 'exhausted' },
  });
  assert.equal(tiredRes.recoveryGuardrailActive, true);
  assert.equal(tiredRes.neverAdviseMorePressure, true);
  assert.match(tiredRes.advice, /do NOT add extra pressure/i);
});

test('3. HTTP API: GET /api/v1/state/crucible-index returns real composite index, breakdown, and cross-module today plan', async () => {
  const res = await fetch(`${baseUrl}/state/crucible-index`, {
    headers: { Authorization: `Bearer ${authToken}` },
  });
  assert.equal(res.status, 200);
  const data = (await res.json()).data;
  assert.ok(typeof data.index.score === 'number' && data.index.score >= 0 && data.index.score <= 100);
  assert.ok(Array.isArray(data.index.breakdown) && data.index.breakdown.length >= 2);
  assert.ok(Array.isArray(data.todayPlan) && data.todayPlan.some((t) => t.moduleKey === 'cs'));
  assert.ok(data.now?.localTime12h);
});
