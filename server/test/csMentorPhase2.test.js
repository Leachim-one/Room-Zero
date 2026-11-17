import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

import { env } from '../src/config/env.js';
import { User } from '../src/models/User.js';
import { CurriculumLevel } from '../src/models/CurriculumLevel.js';
import { CsDirectionPlan } from '../src/models/CsDirectionPlan.js';
import { CsCurriculumAudit, CsCurriculumSuggestion } from '../src/models/CsCurriculumSuggestion.js';
import { CsCurriculumOverride } from '../src/models/CsCurriculumOverride.js';
import { CsOpportunity } from '../src/models/CsOpportunity.js';
import { CsDecisionJournal } from '../src/models/CsDecisionJournal.js';
import { CsMentorProfile } from '../src/models/CsMentorProfile.js';
import { CsDayLedger } from '../src/models/CsDayLedger.js';
import { getCurrentCurriculumState } from '../src/services/curriculum.service.js';
import {
  acceptDirectionPlan,
  decideCurriculumSuggestion,
} from '../src/services/csDirectionAudit.service.js';
import {
  screenIllegalOrScamOpportunity,
  evaluateOpportunity,
} from '../src/services/csOpportunity.service.js';

describe('CS-P2: Phase 2 Unit & Integration Suite', () => {
  let userA;
  let userB;

  before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(env.MONGODB_URI);
    }
    const ts = Date.now();
    userA = await User.create({
      name: 'CS P2 User A',
      email: `tg16_p2_unit_a_${ts}@roomzero.test`,
      password: 'TestPassword123!',
      timezone: 'Africa/Lagos',
    });
    userB = await User.create({
      name: 'CS P2 User B',
      email: `tg16_p2_unit_b_${ts}@roomzero.test`,
      password: 'TestPassword123!',
      timezone: 'Africa/Lagos',
    });
  });

  after(async () => {
    const ids = [userA?._id, userB?._id].filter(Boolean);
    if (ids.length > 0) {
      await Promise.all([
        CsDirectionPlan.deleteMany({ userId: { $in: ids } }),
        CsCurriculumAudit.deleteMany({ userId: { $in: ids } }),
        CsCurriculumSuggestion.deleteMany({ userId: { $in: ids } }),
        CsCurriculumOverride.deleteMany({ userId: { $in: ids } }),
        CsOpportunity.deleteMany({ userId: { $in: ids } }),
        CsDecisionJournal.deleteMany({ userId: { $in: ids } }),
        CsMentorProfile.deleteMany({ userId: { $in: ids } }),
        CsDayLedger.deleteMany({ userId: { $in: ids } }),
        User.deleteMany({ _id: { $in: ids } }),
      ]);
    }
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });

  test('CS-P2-01: screenIllegalOrScamOpportunity blocks Ponzi/ROI/carding/bot-farm schemes and allows legit software work', () => {
    const ponzi = screenIllegalOrScamOpportunity(
      'Guaranteed 20% daily crypto ROI VIP Ponzi',
      'Double your money overnight with zero work',
      '$1,000/day'
    );
    assert.equal(ponzi.isIllegalOrScam, true);
    assert.ok(ponzi.flags.length > 0);
    assert.match(ponzi.explanation, /Automatic DROP/i);

    const carding = screenIllegalOrScamOpportunity(
      'Carding and bypass KYC tutorial',
      'Get fast cash via stolen card',
      'Unlimited'
    );
    assert.equal(carding.isIllegalOrScam, true);

    const botFarm = screenIllegalOrScamOpportunity(
      'Automated YouTube view bot farm',
      'Sell fake engagement',
      '$200/week'
    );
    assert.equal(botFarm.isIllegalOrScam, true);

    const legitSaaS = screenIllegalOrScamOpportunity(
      'B2B Invoicing SaaS with Paystack Webhooks',
      'Help Nigerian SMEs send verified invoices and receive card/bank transfers online',
      '$500-$2,000/mo estimate'
    );
    assert.equal(legitSaaS.isIllegalOrScam, false);
    assert.deepEqual(legitSaaS.flags, []);
  });

  test('CS-P2-02: Curriculum Audit Accept/Reject applies per-user CsCurriculumOverride without mutating global CurriculumLevel', async () => {
    const baseLevel = await CurriculumLevel.findOne().sort({ order: 1 }).lean();
    assert.ok(baseLevel, 'Expected at least one global CurriculumLevel document');
    const originalTopicCount = (baseLevel.topics || []).length;

    const audit = await CsCurriculumAudit.create({
      userId: userA._id,
      directionPlanSummary: 'Full-stack MERN + Payment Webhooks',
      overallVerdict: 'Strong backbone; add payment webhook security.',
      fitsHorizon1Backbone: true,
      strengths: ['MERN sequence'],
      missing: ['Payment webhooks'],
      outdated: [],
      wrongOrder: [],
    });

    const adoptedTopicText = `Verified Webhook Security P2_${Date.now()}`;
    const [sugAccept, sugReject] = await CsCurriculumSuggestion.create([
      {
        userId: userA._id,
        auditId: audit._id,
        actionType: 'add_topic',
        levelId: baseLevel.levelId,
        levelTitle: baseLevel.title,
        title: adoptedTopicText,
        rationale: 'Essential for Horizon 1 monetization.',
        payload: { topicText: adoptedTopicText, tags: ['fintech', 'horizon1'] },
      },
      {
        userId: userA._id,
        auditId: audit._id,
        actionType: 'add_topic',
        levelId: baseLevel.levelId,
        levelTitle: baseLevel.title,
        title: 'Ignored Suggestion Topic',
        rationale: 'User can reject any change safely.',
        payload: { topicText: 'Should Never Appear' },
      },
    ]);

    const acceptedRes = await decideCurriculumSuggestion(userA._id, sugAccept._id, 'accept', 'Africa/Lagos');
    assert.equal(acceptedRes.suggestion.status, 'accepted');

    const rejectedRes = await decideCurriculumSuggestion(userA._id, sugReject._id, 'reject', 'Africa/Lagos');
    assert.equal(rejectedRes.suggestion.status, 'rejected');

    // Global CurriculumLevel must remain strictly unmodified
    const globalAfter = await CurriculumLevel.findOne({ levelId: baseLevel.levelId }).lean();
    assert.equal((globalAfter.topics || []).length, originalTopicCount);

    // User A sees +1 topic via per-user override; User B remains unaffected
    const [stateA, stateB] = await Promise.all([
      getCurrentCurriculumState(userA._id, 'Africa/Lagos'),
      getCurrentCurriculumState(userB._id, 'Africa/Lagos'),
    ]);
    const levelA = stateA.levelsOverview.find((l) => l.levelId === baseLevel.levelId);
    const levelB = stateB.levelsOverview.find((l) => l.levelId === baseLevel.levelId);

    assert.equal(levelA.totalTopics, originalTopicCount + 1);
    assert.equal(levelB.totalTopics, originalTopicCount);

    const journals = await CsDecisionJournal.find({ userId: userA._id, category: 'curriculum_change' }).lean();
    assert.equal(journals.length, 2);
  });

  test('CS-P2-03: Opportunity Gatekeeper auto-DROPs scams, detects prior-drop duplicates, and acceptDirectionPlan updates profile', async () => {
    const first = await evaluateOpportunity({
      userId: userA._id,
      user: userA,
      title: 'Guaranteed 20% daily crypto ROI VIP Ponzi',
      description: 'Double your money with guaranteed daily profit',
      claimedIncome: '$1,000/day',
    });

    assert.equal(first.opportunity.status, 'dropped');
    assert.equal(first.opportunity.ethicalScamCheck.isIllegalOrScam, true);
    assert.equal(first.priorDropReminder, null);
    assert.equal(first.decisionJournalEntry.verdict, 'DROPPED');

    // Repeating a matching previously DROPPED idea triggers priorDropReminder
    const second = await evaluateOpportunity({
      userId: userA._id,
      user: userA,
      title: 'Guaranteed 20% daily crypto ROI VIP Ponzi scheme',
      description: 'Guaranteed profit group',
      claimedIncome: '$1,000/day',
    });

    assert.equal(second.opportunity.status, 'dropped');
    assert.ok(second.priorDropReminder, 'Expected priorDropReminder when re-submitting a previously dropped idea');
    assert.match(second.priorDropReminder.title, /Ponzi/i);

    // Confirming a direction plan marks it active and syncs CsMentorProfile + Decision Journal
    const planDoc = await CsDirectionPlan.create({
      userId: userA._id,
      status: 'proposed',
      primaryPath: {
        name: 'AI-Enabled Full-Stack & Fintech Engineer',
        thesis: 'Ship web products and payment integrations cleanly.',
        whyItFitsYou: 'Converts MERN foundation to remote revenue.',
        remoteGlobalFit: 'Global remote TypeScript + Node product demand.',
        nigeriaAfricaContext: 'Strong SME payment gateway and SaaS leverage.',
        aiEraDurability: 'End-to-end architecture + AI integration remains durable.',
      },
      backupPath: {
        name: 'Cloud-Backed Payment Infrastructure Engineer',
        thesis: 'Focus on backend APIs, webhooks, and cloud infra.',
        whenToPivot: 'If backend gigs close faster after 90 days.',
      },
      aiAgentsDirectAnswer: 'Learn full-stack fundamentals first, then integrate practical LLM tool calling on top.',
      curriculumBackboneVerdict: {
        fitsHorizon1: true,
        honestVerdict: 'Strong MERN foundation; add payments & deploy earlier.',
      },
      threeHorizons: {
        horizon1Earn: { objective: 'Earn first remote client income within 6 months' },
        horizon2Own: { objective: 'Launch owned B2B SaaS asset' },
        horizon3Scale: { objective: 'Scale remote product team from Nigeria' },
      },
    });

    const activated = await acceptDirectionPlan(userA._id, planDoc._id, 'Africa/Lagos');
    assert.equal(activated.status, 'active');

    const profile = await CsMentorProfile.findOne({ userId: userA._id }).lean();
    assert.equal(profile.chosenDirection.primaryPath, 'AI-Enabled Full-Stack & Fintech Engineer');
  });
});
