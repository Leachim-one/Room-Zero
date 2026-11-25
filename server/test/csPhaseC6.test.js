import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';

import app from '../src/app.js';
import { env } from '../src/config/env.js';
import { MODULE_REGISTRY } from '../src/config/modules.js';
import { User } from '../src/models/User.js';
import { CsMentorProfile } from '../src/models/CsMentorProfile.js';
import { CsFriendNote } from '../src/models/CsFriendNote.js';
import { CsPlanVersion } from '../src/models/CsPlanVersion.js';
import { CsMentorThread } from '../src/models/CsMentorThread.js';
import { CsMentorMessage } from '../src/models/CsMentorMessage.js';
import { CsStageProgress } from '../src/models/CsStageProgress.js';
import {
  buildCareerAssessment,
  evaluateProactiveCareerCheckInTrigger,
  maybeEmitProactiveCareerCheckIn,
  detectFriendNoteRedFlags,
  evaluateAndSaveFriendNote,
  incorporateFriendNoteIntoPlan,
  proposeAdjacentPathPlan,
} from '../src/services/csCareerCounsellor.service.js';
import { executeMentorTool } from '../src/services/csMentorTools.service.js';
import { getCsShellBootstrap } from '../src/services/csMentorChat.service.js';

describe('CS-C6: Career Counsellor in Chat & Friend Advice Evaluation', () => {
  const createdUserIds = [];
  let server = null;
  let csBaseUrl = '';
  let rootApiUrl = '';

  async function makeUser(tag) {
    const u = await User.create({
      name: `C6 ${tag}`,
      email: `cs_c6_${tag}_${Date.now()}_${Math.floor(Math.random() * 1000)}@roomzero.test`,
      password: 'TestPassword123!',
      timezone: 'Africa/Lagos',
    });
    createdUserIds.push(u._id);
    return u;
  }

  before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(env.MONGODB_URI);
    }
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    rootApiUrl = `http://127.0.0.1:${addr.port}/api/v1`;
    csBaseUrl = `${rootApiUrl}/cs-mentor`;
  });

  after(async () => {
    for (const uid of createdUserIds) {
      await MODULE_REGISTRY.cs.reset(uid);
      await User.deleteOne({ _id: uid });
    }
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });

  test('C6-01: AI-era assessment dates claims cleanly, states unknowns, lists 5 adjacent paths & enforces source provenance', async () => {
    const user = await makeUser('assessment');
    const frozenNow = '2026-11-20T12:15:00Z';

    // 1. Live search returns verified URLs
    const liveRes = await buildCareerAssessment({
      userId: user._id,
      user,
      concern: 'AI improves every month — will it replace full-stack developers?',
      explicitNow: frozenNow,
      useLiveSearch: true,
      searchFn: async () => ({
        results: [
          {
            title: 'Stack Overflow Developer Survey',
            url: 'https://survey.stackoverflow.co/2025/ai',
            snippet: 'AI adoption is high while debugging and architecture remain essential.',
            provider: 'web',
          },
        ],
      }),
    });

    assert.equal(liveRes.card.type, 'paths_and_earning');
    assert.equal(liveRes.card.asOfDate, '2026-11-20');
    assert.equal(liveRes.card.knowledgeSource, 'live_search');
    assert.match(liveRes.card.knowledgeLabel, /As of 2026-11-20/i);
    assert.equal(liveRes.card.sources.length, 1);
    assert.equal(liveRes.card.sources[0].url, 'https://survey.stackoverflow.co/2025/ai');
    assert.ok(liveRes.card.whatIDoNotKnow.length >= 2);
    assert.equal(liveRes.card.adjacentPaths.length, 5);
    assert.ok(liveRes.card.earningRoutes.length >= 5);
    assert.ok(liveRes.card.disclaimers.some((d) => /No income guarantees/i.test(d)));
    // On Stage 1, small-business websites (minStageOrder 8) are marked not ready yet
    const smbRoute = liveRes.card.earningRoutes.find((r) => r.key === 'small_business_sites');
    assert.equal(smbRoute.stageReady, false);

    // 2. Live search unavailable/empty -> general_knowledge with zero fabricated URLs
    const offlineRes = await buildCareerAssessment({
      userId: user._id,
      user,
      concern: 'Will AI replace me?',
      explicitNow: frozenNow,
      useLiveSearch: true,
      searchFn: async () => {
        throw new Error('Network offline');
      },
    });
    assert.equal(offlineRes.card.knowledgeSource, 'general_knowledge');
    assert.match(offlineRes.card.knowledgeLabel, /General engineering knowledge/i);
    assert.deepEqual(offlineRes.card.sources, []);
  });

  test('C6-02: Proactive career check-in triggers automatically in chat without creating plan mutations, respects 14d cooldown & opt-out', async () => {
    const user = await makeUser('proactive');
    const bootstrap1 = await getCsShellBootstrap(user._id, user);
    const planCountBefore = await CsPlanVersion.countDocuments({ userId: user._id });

    // Default beginner onboarding should NOT auto-fire fear trigger yet
    assert.equal(bootstrap1.proactiveCareerCheckIn, null);

    // Trigger Condition A: User voiced AI fear in onboarding profile
    await CsMentorProfile.updateOne(
      { userId: user._id },
      {
        $set: {
          onboardingCompleted: true,
          'onboarding.fears': 'Afraid AI improves every month and makes beginners obsolete',
        },
      }
    );

    const bootstrap2 = await getCsShellBootstrap(user._id, user);
    assert.equal(bootstrap2.proactiveCareerCheckIn?.sent, true);
    assert.equal(bootstrap2.proactiveCareerCheckIn?.reason, 'fear_in_onboarding');
    assert.ok(
      bootstrap2.messages.some((m) =>
        (m.cards || []).some((c) => c.type === 'paths_and_earning' && c.proactiveReason === 'fear_in_onboarding')
      )
    );
    // Proactive check-in never mutates study plans
    assert.equal(await CsPlanVersion.countDocuments({ userId: user._id }), planCountBefore);

    // Re-calling immediately respects 14-day cooldown
    const cooldownRes = await maybeEmitProactiveCareerCheckIn(user._id, user, bootstrap2.stateSnapshot);
    assert.equal(cooldownRes.sent, false);
    assert.equal(cooldownRes.reason, 'cooldown');

    // Pure trigger checks: opt-out blocks even after cooldown expires
    const optedOutProfile = {
      onboardingCompleted: true,
      onboarding: { fears: 'scared of AI' },
      careerCounsellorState: { proactiveOptOut: true },
    };
    const optRes = evaluateProactiveCareerCheckInTrigger(optedOutProfile, bootstrap2.stateSnapshot, {
      epochMs: Date.now(),
    });
    assert.equal(optRes.shouldSend, false);
    assert.equal(optRes.reason, 'opt_out');

    // Time cadence check (>= 4 days elapsed) without prior proactive message
    const cadenceRes = evaluateProactiveCareerCheckInTrigger(
      { onboardingCompleted: false, onboarding: { fears: '' }, careerCounsellorState: {} },
      { stages: [], currentStage: { daysElapsed: 4 } },
      { epochMs: Date.now() }
    );
    assert.equal(cadenceRes.shouldSend, true);
    assert.equal(cadenceRes.reason, 'time_cadence');
  });

  test('C6-03: Friend notes screen scams, distractors & stage readiness and propose Plan Card ONLY when relevant_now', async () => {
    const user = await makeUser('friends');
    const bootstrap = await getCsShellBootstrap(user._id, user);
    const threadId = bootstrap.primaryThread._id;
    const baselinePlanCount = await CsPlanVersion.countDocuments({ userId: user._id });

    // Direct red flag detector unit assertions
    assert.equal(
      detectFriendNoteRedFlags('Pay ₦10,000 registration fee and bring 2 people for guaranteed daily payout').isRedFlag,
      true
    );

    // 1. Get-rich-quick / Ponzi scam via Mentor tool -> red_flag_scam, zero plan creation
    const scamTool = await executeMentorTool({
      userId: user._id,
      user,
      threadId,
      toolName: 'add_friend_note',
      rawArgs: {
        noteText: 'My friend told me to join a guaranteed 50% weekly forex ROI signal group — deposit N50k today!',
        sourceLabel: 'Childhood Friend',
      },
      timezone: 'Africa/Lagos',
    });
    assert.equal(scamTool.ok, true);
    assert.equal(scamTool.card.verdict, 'red_flag_scam');
    assert.ok(scamTool.card.redFlags.length >= 1);
    assert.equal(scamTool.data.proposedPlan, null);
    assert.equal(await CsPlanVersion.countDocuments({ userId: user._id }), baselinePlanCount);

    await assert.rejects(
      () => incorporateFriendNoteIntoPlan(user._id, scamTool.data.friendNote._id, { timezone: 'Africa/Lagos' }),
      /Red-flag or off-track advice cannot be incorporated/i
    );

    // 2. Off-track speculation / distraction -> off_track, zero plan creation
    const offTrackRes = await evaluateAndSaveFriendNote({
      userId: user._id,
      user,
      noteText: 'Quit coding JS and buy memecoins + do day trading instead',
      sourceLabel: 'Roommate',
      threadId,
      useLlm: false,
    });
    assert.equal(offTrackRes.friendNote.relevanceVerdict, 'off_track');
    assert.equal(offTrackRes.proposedPlan, null);
    assert.equal(await CsPlanVersion.countDocuments({ userId: user._id }), baselinePlanCount);

    await assert.rejects(
      () => incorporateFriendNoteIntoPlan(user._id, offTrackRes.friendNote._id, { timezone: 'Africa/Lagos' }),
      /Red-flag or off-track advice cannot be incorporated/i
    );

    // 3. Legitimate Stage 8+ freelance Paystack advice while user is on Stage 1 -> save_for_later
    const earlyRes = await evaluateAndSaveFriendNote({
      userId: user._id,
      user,
      noteText: 'Start charging Lagos SMEs to build full-stack Paystack booking dashboards as a freelancer',
      sourceLabel: 'Senior Dev',
      threadId,
      useLlm: false,
    });
    assert.equal(earlyRes.friendNote.relevanceVerdict, 'save_for_later');
    assert.match(earlyRes.friendNote.unlockStageHint, /Stage 8/i);
    assert.equal(earlyRes.proposedPlan, null);
    assert.equal(await CsPlanVersion.countDocuments({ userId: user._id }), baselinePlanCount);

    // 4. Legitimate Stage 1 beginner JS + GitHub practice tip -> relevant_now & proposes CsPlanVersion
    const alignedRes = await evaluateAndSaveFriendNote({
      userId: user._id,
      user,
      noteText: 'Write 3 small JavaScript variable exercises every morning and push a clean README to GitHub daily',
      sourceLabel: 'Mentor Buddy',
      threadId,
      useLlm: false,
    });
    assert.equal(alignedRes.friendNote.relevanceVerdict, 'relevant_now');
    assert.ok(alignedRes.proposedPlan);
    assert.equal(alignedRes.proposedPlan.status, 'proposed');
    assert.equal(
      String(alignedRes.friendNote.incorporatedIntoPlanVersionId),
      String(alignedRes.proposedPlan._id)
    );
    assert.equal(alignedRes.card.incorporatedIntoPlan, true);
    assert.ok(alignedRes.planCard);

    // 5. Same Paystack freelance tip BECOMES relevant_now once learner advances to Stage 8!
    await CsStageProgress.updateOne(
      { userId: user._id, stageId: 's1_js_vars' },
      { $set: { status: 'passed' } }
    );
    await CsStageProgress.updateOne(
      { userId: user._id, stageId: 's8_js_dom' },
      { $set: { status: 'active' } }
    );
    const stage8Res = await evaluateAndSaveFriendNote({
      userId: user._id,
      user,
      noteText: 'Offer fixed-scope Paystack web dashboards to local clinics on Upwork',
      sourceLabel: 'Senior Dev',
      threadId,
      useLlm: false,
    });
    assert.equal(stage8Res.friendNote.relevanceVerdict, 'relevant_now');
    assert.ok(stage8Res.proposedPlan);
  });

  test('C6-04: Proposing adjacent path updates career focus & proposes plan without mutating basics; Reset wipes CsFriendNote', async () => {
    const user = await makeUser('reset');
    await getCsShellBootstrap(user._id, user);

    await evaluateAndSaveFriendNote({
      userId: user._id,
      user,
      noteText: 'Practice console.log and const/let variable scripts daily on GitHub',
      useLlm: false,
    });

    const branchRes = await proposeAdjacentPathPlan(user._id, {
      pathKey: 'cloud_devops',
      timezone: 'Africa/Lagos',
    });
    assert.equal(branchRes.preferredBranchFocus, 'cloud_devops');
    assert.equal(branchRes.plan.status, 'proposed');
    assert.match(branchRes.plan.summary, /Cloud & DevOps/i);
    assert.ok(branchRes.message);

    const prof = await CsMentorProfile.findOne({ userId: user._id }).lean();
    assert.equal(prof.careerCounsellorState.preferredBranchFocus, 'cloud_devops');

    assert.ok((await CsFriendNote.countDocuments({ userId: user._id })) >= 1);

    await MODULE_REGISTRY.cs.reset(user._id);

    assert.equal(await CsFriendNote.countDocuments({ userId: user._id }), 0);
    assert.equal(await CsPlanVersion.countDocuments({ userId: user._id }), 0);
    assert.equal(await CsMentorMessage.countDocuments({ userId: user._id }), 0);
    assert.equal(await CsMentorThread.countDocuments({ userId: user._id }), 0);
    assert.equal(await CsMentorProfile.countDocuments({ userId: user._id }), 0);
  });

  test('C6-05: HTTP API contracts for /career/* endpoints & /account/export includes friendNotes', async () => {
    const user = await makeUser('http');
    const token = jwt.sign({ userId: String(user._id) }, env.JWT_SECRET, { expiresIn: '1h' });
    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    };

    await getCsShellBootstrap(user._id, user);

    // 1. GET /career/assessment
    const assRes = await fetch(`${csBaseUrl}/career/assessment?useLiveSearch=false`, { headers });
    assert.equal(assRes.status, 200);
    const assBody = await assRes.json();
    assert.equal(assBody.data.card.type, 'paths_and_earning');
    assert.equal(assBody.data.card.adjacentPaths.length, 5);

    // 2. POST /career/friend-notes/evaluate (legitimate Stage 1 note -> relevant_now)
    const evalRes = await fetch(`${csBaseUrl}/career/friend-notes/evaluate`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        noteText: 'Practice small JavaScript functions and write clean README notes on GitHub daily',
        sourceLabel: 'Classmate',
        useLlm: false,
      }),
    });
    assert.equal(evalRes.status, 201);
    const evalBody = await evalRes.json();
    assert.equal(evalBody.data.friendNote.relevanceVerdict, 'relevant_now');
    const savedNoteId = evalBody.data.friendNote._id;

    // 3. GET /career/friend-notes
    const listRes = await fetch(`${csBaseUrl}/career/friend-notes`, { headers });
    assert.equal(listRes.status, 200);
    const listBody = await listRes.json();
    assert.equal(listBody.data.notes.length, 1);

    // 4. POST /career/friend-notes/:noteId/incorporate (legitimate note returns 201; scam returns 400)
    const incRes = await fetch(`${csBaseUrl}/career/friend-notes/${savedNoteId}/incorporate`, {
      method: 'POST',
      headers,
    });
    assert.equal(incRes.status, 201);

    const scamEval = await fetch(`${csBaseUrl}/career/friend-notes/evaluate`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        noteText: 'Double your money with guaranteed forex signal ROI',
        sourceLabel: 'Stranger',
        useLlm: false,
      }),
    });
    const scamBody = await scamEval.json();
    const scamIncRes = await fetch(
      `${csBaseUrl}/career/friend-notes/${scamBody.data.friendNote._id}/incorporate`,
      { method: 'POST', headers }
    );
    assert.equal(scamIncRes.status, 400);

    // 5. POST /career/propose-path & PATCH /career/settings & POST /career/proactive-checkin
    const branchRes = await fetch(`${csBaseUrl}/career/propose-path`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ pathKey: 'appsec_security' }),
    });
    assert.equal(branchRes.status, 201);

    const checkinRes = await fetch(`${csBaseUrl}/career/proactive-checkin`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ force: true, useLiveSearch: false }),
    });
    assert.equal(checkinRes.status, 200);
    const checkinBody = await checkinRes.json();
    assert.equal(checkinBody.data.sent, true);

    const setRes = await fetch(`${csBaseUrl}/career/settings`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ proactiveOptOut: true }),
    });
    assert.equal(setRes.status, 200);
    const setBody = await setRes.json();
    assert.equal(setBody.data.careerCounsellorState.proactiveOptOut, true);

    // 6. GET /account/export includes friendNotes
    const expRes = await fetch(`${rootApiUrl}/account/export`, { headers });
    assert.equal(expRes.status, 200);
    const expBody = await expRes.json();
    assert.ok(Array.isArray(expBody.data.csMentor.friendNotes));
    assert.equal(expBody.data.csMentor.friendNotes.length, 2);
  });
});
