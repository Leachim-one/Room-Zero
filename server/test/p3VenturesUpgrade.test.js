import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { connectDB } from '../src/config/db.js';
import { User } from '../src/models/User.js';
import { ConquestTrack } from '../src/modules/conquest/ConquestTrack.model.js';
import { TrackStep } from '../src/modules/conquest/TrackStep.model.js';
import { TrackCheckpoint } from '../src/modules/conquest/TrackCheckpoint.model.js';
import { VentureChapter } from '../src/modules/conquest/VentureChapter.model.js';
import { TrackCalendarEvent } from '../src/modules/conquest/TrackCalendarEvent.model.js';
import { MetaAdsTemplate } from '../src/modules/conquest/MetaAdsTemplate.model.js';
import { MetaAdsPriceMenu } from '../src/modules/conquest/MetaAdsPriceMenu.model.js';
import { ensureUserConquestSeeded } from '../src/modules/conquest/conquest.service.js';
import {
  ensureVentureChaptersSeeded,
  computeVentureCapacity,
  evaluateFunnelRule8,
  rebaseTrackPlan,
  pauseAndSwitchExclusiveTrack,
  draftChapterWithAi,
  getVentureExtensionsPayload,
} from '../src/modules/conquest/ventureExtensions.service.js';

let testUser;

before(async () => {
  await connectDB();
  testUser = await User.create({
    name: 'Michael P3',
    email: `p3_vent_${Date.now()}_${Math.floor(Math.random() * 10000)}@roomzero.test`,
    password: 'TestPassword123!',
    timezone: 'Africa/Lagos',
    signupDate: new Date(),
  });
});

after(async () => {
  if (testUser?._id) {
    await Promise.all([
      ConquestTrack.deleteMany({ userId: testUser._id }),
      TrackStep.deleteMany({ userId: testUser._id }),
      TrackCheckpoint.deleteMany({ userId: testUser._id }),
      VentureChapter.deleteMany({ userId: testUser._id }),
      TrackCalendarEvent.deleteMany({ userId: testUser._id }),
      MetaAdsTemplate.deleteMany({ userId: testUser._id }),
      MetaAdsPriceMenu.deleteMany({ userId: testUser._id }),
      User.deleteOne({ _id: testUser._id }),
    ]);
  }
  await mongoose.disconnect();
});

describe('P3 Ventures Upgrade (Rebase, Capacity, 14-Chapter PDF Structure, Pause-Switch & Research)', () => {
  test('14-chapter PDF structure seeds Ch 1-3 imported and Ch 4-14 marked Not in source PDF + labelled AI draft', async () => {
    const chapters = await ensureVentureChaptersSeeded(testUser._id);
    assert.equal(chapters.length, 14);
    assert.equal(chapters[0].sourceStatus, 'imported_from_source');
    assert.equal(chapters[2].sourceStatus, 'imported_from_source');
    assert.equal(chapters[3].sourceStatus, 'not_in_source_pdf');
    assert.equal(chapters[13].sourceStatus, 'not_in_source_pdf');

    const drafted = await draftChapterWithAi(testUser._id, chapters[3]._id);
    assert.equal(drafted.sourceStatus, 'ai_drafted_needs_review');
    assert.match(drafted.aiDisclaimer, /NOT from the source PDF/i);
    assert.equal(drafted.reviewedByUser, false);
  });

  test('Capacity guard warns when total weekly hours exceed healthy cap & Rule 8 detects low reply rate', () => {
    const overloaded = computeVentureCapacity({
      internshipHoursPerWeek: 35,
      csHoursPerWeek: 15,
      languagesHoursPerWeek: 5,
      workoutsHoursPerWeek: 5,
      ventureHoursPerWeek: 14,
    });
    assert.equal(overloaded.overloaded, true);
    assert.ok(overloaded.excessHours > 0);
    assert.equal(overloaded.threeNonNegotiables.length, 3);

    const okCap = computeVentureCapacity({
      internshipHoursPerWeek: 20,
      csHoursPerWeek: 10,
      languagesHoursPerWeek: 3,
      workoutsHoursPerWeek: 4,
      ventureHoursPerWeek: 12,
    });
    assert.equal(okCap.overloaded, false);

    const rule8 = evaluateFunnelRule8({ messages: 80, replies: 1 });
    assert.equal(rule8.triggered, true);
    assert.match(rule8.guidance, /Rule 8 triggered/i);
  });

  test('Rebase Plan shifts incomplete dates to real start date & syncs Calendar Tracks events', async () => {
    const tracks = await ensureUserConquestSeeded(testUser._id);
    const meta = tracks.find((t) => t.slug === 'meta_ai_ads');

    const res = await rebaseTrackPlan(testUser._id, meta._id, { newStartDate: '2026-12-01' });
    assert.equal(res.originalBase, '2026-11-28');
    assert.equal(res.deltaDays, 3);
    assert.ok(res.stepsRebased >= 25);
    assert.equal(res.checkpointsRebased, 5);

    const firstStep = await TrackStep.findOne({
      userId: testUser._id,
      track_id: meta._id,
      seedKey: 'meta_p1_s1',
    }).lean();
    assert.equal(firstStep.due_date, '2026-12-01');

    const calEv = await TrackCalendarEvent.findOne({
      userId: testUser._id,
      sourceKey: `step:${firstStep._id}`,
    }).lean();
    assert.equal(calEv.date, '2026-12-01');
  });

  test('Pause-and-Switch requires explicit momentum-loss confirmation and maintains 1-active-exclusive invariant', async () => {
    const tracks = await ConquestTrack.find({ userId: testUser._id }).lean();
    const perfume = tracks.find((t) => t.slug === 'perfume_ecommerce');

    await assert.rejects(
      () => pauseAndSwitchExclusiveTrack(testUser._id, perfume._id, { confirmedMomentumLoss: false }),
      /momentum/i
    );

    const switched = await pauseAndSwitchExclusiveTrack(testUser._id, perfume._id, {
      confirmedMomentumLoss: true,
    });
    assert.equal(switched.activeTrack.slug, 'perfume_ecommerce');
    assert.equal(switched.activeTrack.status, 'active');
    assert.equal(switched.pausedTrack.slug, 'meta_ai_ads');
    assert.equal(switched.pausedTrack.status, 'ready');

    const activeExclusives = await ConquestTrack.find({
      userId: testUser._id,
      kind: 'exclusive',
      status: 'active',
    }).lean();
    assert.equal(activeExclusives.length, 1);

    const ext = await getVentureExtensionsPayload(testUser._id);
    assert.ok(ext.perfumeResearch.sections.some((s) => /NAFDAC/i.test(s.summary)));
  });
});
