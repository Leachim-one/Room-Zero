import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { connectDB } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import app from '../src/app.js';
import { User } from '../src/models/User.js';
import { ModulePreference } from '../src/modules/navigation/ModulePreference.model.js';
import { updateUserModuleFlag } from '../src/modules/navigation/moduleFlags.service.js';
const setModuleFlagForUser = (userId, flagKey, enabled) =>
  updateUserModuleFlag(userId, { flagKey, enabled });
import { migration003ConquestMetaAds } from '../src/modules/migrations/003_conquest_meta_ads.migration.js';
import { ConquestTrack } from '../src/modules/conquest/ConquestTrack.model.js';
import { TrackStep } from '../src/modules/conquest/TrackStep.model.js';
import { TrackCheckpoint } from '../src/modules/conquest/TrackCheckpoint.model.js';
import { ConquestDailyLog } from '../src/modules/conquest/ConquestDailyLog.model.js';
import { MetaAdsLead } from '../src/modules/conquest/MetaAdsLead.model.js';
import { MetaAdsTemplate } from '../src/modules/conquest/MetaAdsTemplate.model.js';
import { MetaAdsJob } from '../src/modules/conquest/MetaAdsJob.model.js';
import { MetaAdsPriceMenu } from '../src/modules/conquest/MetaAdsPriceMenu.model.js';
import { TrackCalendarEvent } from '../src/modules/conquest/TrackCalendarEvent.model.js';
import { TreasuryIncomeQueue } from '../src/modules/conquest/TreasuryIncomeQueue.model.js';
import { WhyAnchor } from '../src/modules/motivation/WhyAnchor.model.js';
import { MotivationMessage } from '../src/modules/motivation/MotivationMessage.model.js';
import { MotivationSetting } from '../src/modules/motivation/MotivationSetting.model.js';
import { MotivationDelivery } from '../src/modules/motivation/MotivationDelivery.model.js';
import {
  ensureUserConquestSeeded,
  addDaysToDateKey,
} from '../src/modules/conquest/conquest.service.js';

let server;
let baseUrl;
let testUser;
let testUser2;
let authToken;
let authToken2;

async function apiReq(method, path, { token = authToken, body = null } = {}) {
  const headers = {
    Authorization: `Bearer ${token}`,
  };
  if (body !== null) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== null ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, body: json, text };
}

before(async () => {
  await connectDB();
  await ConquestTrack.syncIndexes();

  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  baseUrl = `http://127.0.0.1:${addr.port}`;

  const suffix = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  testUser = await User.create({
    name: 'Michael',
    email: `conquest_p3_${suffix}@example.com`,
    password: 'TestPassword123!',
    timezone: 'Africa/Lagos',
    signupDate: new Date(),
  });
  testUser2 = await User.create({
    name: 'Michael Two',
    email: `conquest_p3_b_${suffix}@example.com`,
    password: 'TestPassword123!',
    timezone: 'Africa/Lagos',
    signupDate: new Date(),
  });

  authToken = jwt.sign({ userId: testUser._id.toString() }, env.JWT_SECRET, { expiresIn: '2h' });
  authToken2 = jwt.sign({ userId: testUser2._id.toString() }, env.JWT_SECRET, { expiresIn: '2h' });

  await setModuleFlagForUser(testUser._id, 'conquest', true);
  await setModuleFlagForUser(testUser2._id, 'conquest', true);
});

after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  const userIds = [testUser?._id, testUser2?._id].filter(Boolean);
  if (userIds.length > 0) {
    await Promise.all([
      ConquestTrack.deleteMany({ userId: { $in: userIds } }),
      TrackStep.deleteMany({ userId: { $in: userIds } }),
      TrackCheckpoint.deleteMany({ userId: { $in: userIds } }),
      ConquestDailyLog.deleteMany({ userId: { $in: userIds } }),
      MetaAdsLead.deleteMany({ userId: { $in: userIds } }),
      MetaAdsTemplate.deleteMany({ userId: { $in: userIds } }),
      MetaAdsJob.deleteMany({ userId: { $in: userIds } }),
      MetaAdsPriceMenu.deleteMany({ userId: { $in: userIds } }),
      TrackCalendarEvent.deleteMany({ userId: { $in: userIds } }),
      TreasuryIncomeQueue.deleteMany({ userId: { $in: userIds } }),
      WhyAnchor.deleteMany({ userId: { $in: userIds } }),
      MotivationMessage.deleteMany({ userId: { $in: userIds } }),
      MotivationSetting.deleteMany({ userId: { $in: userIds } }),
      MotivationDelivery.deleteMany({ userId: { $in: userIds } }),
      ModulePreference.deleteMany({ userId: { $in: userIds } }),
      User.deleteMany({ _id: { $in: userIds } }),
    ]);
  }
  await mongoose.disconnect();
});

test('P3-01: Reversible migration 003 up() and down() on isolated prefix', async () => {
  const prefix = `test_mig003_${Date.now()}_`;
  const db = mongoose.connection.db;

  const upRes = await migration003ConquestMetaAds.up(db, { prefix });
  assert.equal(upRes.collections.length, 10);

  const colsAfterUp = (await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name);
  for (const colName of upRes.collections) {
    assert.ok(colsAfterUp.includes(colName), `Expected collection ${colName} to exist after up()`);
  }

  // Verify partial unique exclusive-track index exists on prefixed tracks collection
  const indexes = await db.collection(`${prefix}tracks`).indexes();
  const exclusiveIdx = indexes.find((i) => i.name === 'one_active_exclusive_track_per_user');
  assert.ok(exclusiveIdx, 'Expected partial unique index one_active_exclusive_track_per_user');
  assert.equal(exclusiveIdx.unique, true);

  const downRes = await migration003ConquestMetaAds.down(db, { prefix });
  assert.equal(downRes.dropped.length, 10);

  const colsAfterDown = (await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name);
  for (const colName of upRes.collections) {
    assert.ok(!colsAfterDown.includes(colName), `Expected ${colName} dropped after down()`);
  }
});

test('P3-02: Seeding & strict exclusive-track invariant (DB partial unique index + API 409)', async () => {
  const res = await apiReq('GET', '/api/v1/conquest/overview');
  assert.equal(res.status, 200);
  const data = res.body.data;
  assert.equal(data.primaryCs.readOnly, true);
  assert.equal(data.primaryCs.route, '/cs');

  const meta = data.tracks.find((t) => t.slug === 'meta_ai_ads');
  const perfume = data.tracks.find((t) => t.slug === 'perfume_ecommerce');
  assert.ok(meta, 'Meta AI Ads track seeded');
  assert.ok(perfume, 'Perfume E-commerce track seeded');
  assert.equal(meta.status, 'active');
  assert.equal(perfume.status, 'locked');
  assert.equal(meta.phases.length, 5);
  assert.equal(meta.checkpoints.length, 5);
  assert.equal(perfume.phases.length, 6);
  assert.equal(data.pinnedRules.length, 10);
  assert.equal(data.funnel.planningAssumption.label, 'Planning assumption, not data');
  assert.equal(data.priceMenu.fxRateNgnPerUsd, 1400);

  // Templates seeded empty with placeholder hints
  assert.ok(data.templates.length >= 6);
  for (const tpl of data.templates) {
    assert.equal(tpl.content, '');
    assert.ok(tpl.placeholderHint.length > 10);
  }

  // Attempting to accept Perfume while Meta AI Ads is still active must fail (409)
  const badAccept = await apiReq('POST', `/api/v1/conquest/tracks/${perfume._id}/accept`, {
    body: {},
  });
  assert.equal(badAccept.status, 409);

  // Even forcing directly at MongoDB level must throw duplicate key error (E11000)
  await assert.rejects(
    async () => {
      await ConquestTrack.updateOne(
        { _id: perfume._id, userId: testUser._id },
        { $set: { status: 'active' } }
      );
    },
    (err) => err?.code === 11000
  );
});

test('P3-03: Completing Meta AI Ads creates Ready alert without auto-starting; Defer keeps Ready; Accept activates & creates Calendar events', async () => {
  const overview1 = await apiReq('GET', '/api/v1/conquest/overview');
  const meta = overview1.body.data.tracks.find((t) => t.slug === 'meta_ai_ads');
  const perfume = overview1.body.data.tracks.find((t) => t.slug === 'perfume_ecommerce');

  // Verify zero Perfume calendar events exist before Accept
  const preCal = await TrackCalendarEvent.countDocuments({
    userId: testUser._id,
    trackId: perfume._id,
  });
  assert.equal(preCal, 0);

  // Manual completion requires confirmed: true
  const unconfirmed = await apiReq('POST', `/api/v1/conquest/tracks/${meta._id}/complete`, {
    body: { confirmed: false },
  });
  assert.equal(unconfirmed.status, 400);

  // Confirmed manual completion marks Meta AI Ads done & sets Perfume to 'ready' with alert
  const completedRes = await apiReq('POST', `/api/v1/conquest/tracks/${meta._id}/complete`, {
    body: { confirmed: true },
  });
  assert.equal(completedRes.status, 200);
  assert.equal(completedRes.body.data.completedTrack.status, 'done');
  assert.equal(completedRes.body.data.nextReadyTrack.status, 'ready');
  assert.equal(
    completedRes.body.data.alert.message,
    'Perfume E-commerce is ready. Accept to start?'
  );

  // Perfume MUST NOT be active and MUST NOT have calendar events yet
  const perfumeAfterComplete = await ConquestTrack.findById(perfume._id).lean();
  assert.equal(perfumeAfterComplete.status, 'ready');
  assert.equal(
    await TrackCalendarEvent.countDocuments({ userId: testUser._id, trackId: perfume._id }),
    0
  );

  // "Not yet" (defer) keeps Perfume 'ready' and dismisses banner without scheduling
  const deferRes = await apiReq('POST', `/api/v1/conquest/tracks/${perfume._id}/defer`, {
    body: {},
  });
  assert.equal(deferRes.status, 200);
  assert.equal(deferRes.body.data.track.status, 'ready');
  assert.equal(deferRes.body.data.track.alertPending.active, false);
  assert.equal(
    await TrackCalendarEvent.countDocuments({ userId: testUser._id, trackId: perfume._id }),
    0
  );

  // Clicking Accept activates Perfume E-commerce and creates all its Tracks calendar events
  const acceptRes = await apiReq('POST', `/api/v1/conquest/tracks/${perfume._id}/accept`, {
    body: { startDate: '2027-01-05' },
  });
  assert.equal(acceptRes.status, 200);
  assert.equal(acceptRes.body.data.track.status, 'active');
  assert.ok(acceptRes.body.data.scheduledStepsCount >= 20);

  const perfumeCalEvents = await TrackCalendarEvent.find({
    userId: testUser._id,
    trackId: perfume._id,
  }).lean();
  assert.ok(perfumeCalEvents.length >= 20);
  assert.ok(perfumeCalEvents.every((ev) => ev.category === 'Tracks'));
  assert.ok(perfumeCalEvents.some((ev) => ev.date === '2027-01-06')); // offsetDays: 1
});

test('P3-04: Checking all required steps auto-completes exclusive track -> Ready alert (no auto-start) + Motivation triggers', async () => {
  await ensureUserConquestSeeded(testUser2._id);
  const meta2 = await ConquestTrack.findOne({ userId: testUser2._id, slug: 'meta_ai_ads' });
  const requiredSteps = await TrackStep.find({
    userId: testUser2._id,
    track_id: meta2._id,
    required: true,
  }).sort({ phase: 1, position: 1 });

  // Mark all except the last required step done directly, then check the final step via API
  const allButLastIds = requiredSteps.slice(0, -1).map((s) => s._id);
  await TrackStep.updateMany({ _id: { $in: allButLastIds } }, { $set: { done_at: new Date() } });

  const lastStep = requiredSteps[requiredSteps.length - 1];
  const stepRes = await apiReq('PATCH', `/api/v1/conquest/steps/${lastStep._id}`, {
    token: authToken2,
    body: { done: true, evidence_note: 'Final numbers logged' },
  });

  assert.equal(stepRes.status, 200);
  assert.equal(stepRes.body.data.trackCompletion.completedTrack.status, 'done');
  assert.equal(stepRes.body.data.trackCompletion.nextReadyTrack.status, 'ready');
  assert.equal(
    stepRes.body.data.trackCompletion.alert.message,
    'Perfume E-commerce is ready. Accept to start?'
  );

  // Checkpoint missed fires comeback motivation trigger
  const cp1 = await TrackCheckpoint.findOne({
    userId: testUser2._id,
    track_id: meta2._id,
    phase: 1,
  });
  const cpRes = await apiReq('PATCH', `/api/v1/conquest/checkpoints/${cp1._id}`, {
    token: authToken2,
    body: { status: 'missed', actual: '1 sample finished, 35 leads' },
  });
  assert.equal(cpRes.status, 200);
  assert.equal(cpRes.body.data.checkpoint.status, 'missed');

  const motDeliveries = await MotivationDelivery.find({ userId: testUser2._id }).lean();
  assert.ok(motDeliveries.length >= 1, 'Expected Motivation Engine deliveries on Conquest triggers');
});

test('P3-05: Lead pipeline -> messaged creates Day 3 & Day 7 follow-ups on Calendar + CSV round-trip', async () => {
  const createRes = await apiReq('POST', '/api/v1/conquest/leads', {
    body: {
      business: 'Lagos Glow Skincare',
      niche: 'Boutique',
      channel: 'Instagram',
      observation: 'Running video ad with no captions or customer review proof',
      status: 'found',
    },
  });
  assert.equal(createRes.status, 201);
  const lead = createRes.body.data.lead;
  assert.equal(lead.followups.length, 0);

  // Move lead to 'messaged' with explicit date_messaged
  const msgDate = '2026-12-05';
  const patchRes = await apiReq('PATCH', `/api/v1/conquest/leads/${lead._id}`, {
    body: { status: 'messaged', date_messaged: msgDate },
  });
  assert.equal(patchRes.status, 200);
  const updatedLead = patchRes.body.data.lead;
  assert.equal(updatedLead.followups.length, 2);
  assert.equal(updatedLead.followups[0].dayOffset, 3);
  assert.equal(updatedLead.followups[0].dueDate, addDaysToDateKey(msgDate, 3)); // 2026-12-08
  assert.equal(updatedLead.followups[1].dayOffset, 7);
  assert.equal(updatedLead.followups[1].dueDate, addDaysToDateKey(msgDate, 7)); // 2026-12-12

  // Verify both Day 3 and Day 7 follow-ups appear in Calendar API under category 'Tracks'
  const calRes = await apiReq(
    'GET',
    '/api/v1/conquest/calendar?from=2026-12-01&to=2026-12-31'
  );
  assert.equal(calRes.status, 200);
  const events = calRes.body.data.events;
  const f3 = events.find((e) => e.kind === 'followup_day3' && e.date === '2026-12-08');
  const f7 = events.find((e) => e.kind === 'followup_day7' && e.date === '2026-12-12');
  assert.ok(f3, 'Day 3 follow-up present on Calendar');
  assert.ok(f7, 'Day 7 follow-up present on Calendar');
  assert.equal(f3.category, 'Tracks');
  assert.equal(f7.category, 'Tracks');

  // Export CSV and re-import into user 2
  const exportRes = await apiReq('GET', '/api/v1/conquest/leads/export.csv');
  assert.equal(exportRes.status, 200);
  assert.ok(exportRes.text.includes('Lagos Glow Skincare'));

  const importRes = await apiReq('POST', '/api/v1/conquest/leads/import', {
    token: authToken2,
    body: { csv: exportRes.text },
  });
  assert.equal(importRes.status, 201);
  assert.equal(importRes.body.data.importedCount, 1);
  assert.equal(importRes.body.data.leads[0].followups.length, 2);
});

test('P3-06: Jobs enforce Rule 4 (Balance paid before Release clean files) and feed Treasury income category Meta Ads', async () => {
  // Ensure Treasury is OFF first to verify queuing still captures payments cleanly
  await setModuleFlagForUser(testUser._id, 'treasury', false);

  const createJob = await apiReq('POST', '/api/v1/conquest/jobs', {
    body: {
      client: 'Lagos Glow Skincare',
      offer: 'Starter',
      price: 80000,
      currency: 'NGN',
      deliveryDate: '2026-12-19',
    },
  });
  assert.equal(createJob.status, 201);
  const job = createJob.body.data.job;
  assert.equal(job.depositDue, 40000);

  // Rule 4 gate: attempting to release clean files before balancePaid MUST return 400
  const blockedRelease = await apiReq('PATCH', `/api/v1/conquest/jobs/${job._id}`, {
    body: { cleanFilesReleased: true },
  });
  assert.equal(blockedRelease.status, 400);

  // Record 50% deposit -> lands in Treasury queue under category 'Meta Ads'
  const depRes = await apiReq('PATCH', `/api/v1/conquest/jobs/${job._id}`, {
    body: { depositReceived: true },
  });
  assert.equal(depRes.status, 200);
  assert.equal(depRes.body.data.job.depositReceived, true);

  const feedAfterDeposit = await apiReq('GET', '/api/v1/conquest/treasury-feed');
  assert.equal(feedAfterDeposit.status, 200);
  assert.equal(feedAfterDeposit.body.data.totalNaira, 40000);
  assert.equal(feedAfterDeposit.body.data.items[0].category, 'Meta Ads');
  assert.equal(feedAfterDeposit.body.data.items[0].paymentKind, 'deposit');
  assert.equal(feedAfterDeposit.body.data.items[0].status, 'queued');

  // Tick balancePaid -> unlocks cleanFilesReleased AND feeds remaining balance to Treasury
  const balAndRelease = await apiReq('PATCH', `/api/v1/conquest/jobs/${job._id}`, {
    body: { balancePaid: true, cleanFilesReleased: true },
  });
  assert.equal(balAndRelease.status, 200);
  assert.equal(balAndRelease.body.data.job.balancePaid, true);
  assert.equal(balAndRelease.body.data.job.cleanFilesReleased, true);

  const feedAfterBalance = await apiReq('GET', '/api/v1/conquest/treasury-feed');
  assert.equal(feedAfterBalance.status, 200);
  assert.equal(feedAfterBalance.body.data.totalNaira, 80000);
  assert.equal(feedAfterBalance.body.data.items.length, 2);
});

test('P3-07: Feature flag OFF blocks Conquest API with 403 while preserving data when turned back ON', async () => {
  await setModuleFlagForUser(testUser._id, 'conquest', false);

  const blocked = await apiReq('GET', '/api/v1/conquest/overview');
  assert.equal(blocked.status, 403);
  assert.equal(blocked.body.code, 'module_disabled');

  // Turning Conquest back ON keeps all previously saved leads & jobs intact
  await setModuleFlagForUser(testUser._id, 'conquest', true);
  const restored = await apiReq('GET', '/api/v1/conquest/overview');
  assert.equal(restored.status, 200);
  assert.ok(restored.body.data.leads.some((l) => l.business === 'Lagos Glow Skincare'));
  assert.ok(restored.body.data.jobs.some((j) => j.client === 'Lagos Glow Skincare'));
});
