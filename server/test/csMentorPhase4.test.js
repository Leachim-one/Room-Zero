import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

import { env } from '../src/config/env.js';
import { User } from '../src/models/User.js';
import { CsMentorProfile } from '../src/models/CsMentorProfile.js';
import { CsTopicBreakdown } from '../src/models/CsTopicBreakdown.js';
import { CsRichProject } from '../src/models/CsRichProject.js';
import { CsBuildReview } from '../src/models/CsBuildReview.js';
import { CsQuest } from '../src/models/CsQuest.js';
import { CsOpportunity } from '../src/models/CsOpportunity.js';
import { CsDayLedger } from '../src/models/CsDayLedger.js';
import { ProgressEvent } from '../src/models/ProgressEvent.js';
import {
  getOrGenerateTopicBreakdown,
  generateRichProject,
  updateRichProjectProgress,
} from '../src/services/csBreakdownProjects.service.js';
import {
  encryptSecretToken,
  decryptSecretToken,
  parseGithubRepoUrl,
  scanTextForExposedSecrets,
  isSafePublicHttpUrl,
  inspectGithubRepository,
  checkLiveDeployedUrl,
  verifyBuildSubmission,
} from '../src/services/csBuildVerification.service.js';
import {
  syncAndListQuests,
  decideQuestStatus,
} from '../src/services/csQuests.service.js';

describe('CS-P4: Breakdown Engine, Rich Projects, Build Verifier & Career Quests', () => {
  let testUser;

  before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(env.MONGODB_URI);
    }
    testUser = await User.create({
      name: 'CS P4 Tester',
      email: `tg16_p4_unit_${Date.now()}@roomzero.test`,
      password: 'TestPassword123!',
      timezone: 'Africa/Lagos',
    });
  });

  after(async () => {
    if (testUser?._id) {
      await Promise.all([
        CsTopicBreakdown.deleteMany({ userId: testUser._id }),
        CsRichProject.deleteMany({ userId: testUser._id }),
        CsBuildReview.deleteMany({ userId: testUser._id }),
        CsQuest.deleteMany({ userId: testUser._id }),
        CsOpportunity.deleteMany({ userId: testUser._id }),
        CsDayLedger.deleteMany({ userId: testUser._id }),
        ProgressEvent.deleteMany({ userId: testUser._id }),
        CsMentorProfile.deleteMany({ userId: testUser._id }),
        User.deleteOne({ _id: testUser._id }),
      ]);
    }
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });

  test('CS-P4-01: GitHub secret scanner, PAT AES-256-GCM encryption, and SSRF URL guard', () => {
    const token = 'github_pat_example1234567890abcdef';
    const enc = encryptSecretToken(token);
    assert.ok(enc.includes(':'));
    assert.notEqual(enc, token);
    assert.equal(decryptSecretToken(enc), token);

    const parsed = parseGithubRepoUrl('https://github.com/vercel/next.js.git');
    assert.deepEqual(parsed, { owner: 'vercel', repo: 'next.js', fullName: 'vercel/next.js' });
    assert.equal(parseGithubRepoUrl('https://evil.com/vercel/next.js'), null);

    const leaks = scanTextForExposedSecrets(
      'const key = "sk_live_51RealExposedSecretKeyHere12345";\nconst db = "mongodb+srv://admin:SuperSecretPass@cluster0.abc.mongodb.net/prod";',
      'config.js'
    );
    assert.ok(leaks.length >= 2);
    assert.deepEqual(
      scanTextForExposedSecrets('STRIPE_KEY=your_stripe_key_here', '.env.example'),
      []
    );

    assert.equal(isSafePublicHttpUrl('https://my-app.vercel.app'), true);
    assert.equal(isSafePublicHttpUrl('http://127.0.0.1:5000'), false);
    assert.equal(isSafePublicHttpUrl('http://169.254.169.254/latest/meta-data'), false);
    assert.equal(isSafePublicHttpUrl('file:///etc/passwd'), false);
  });

  test('CS-P4-02: GitHub Inspector & Live URL checker report real access vs honest 404 failure cleanly', async () => {
    const mockGithubFetch = async (url) => {
      if (url.endsWith('/repos/demo/private-app')) {
        return { ok: false, status: 404, json: async () => ({ message: 'Not Found' }) };
      }
      if (url.endsWith('/repos/demo/good-app')) {
        return { ok: true, status: 200, json: async () => ({ default_branch: 'main', stargazers_count: 2, language: 'JavaScript' }) };
      }
      if (url.includes('/commits')) {
        return { ok: true, status: 200, json: async () => [{ sha: 'abc123456', commit: { message: 'feat: initial webhook handler', author: { date: '2026-11-17T10:00:00Z' } } }] };
      }
      if (url.includes('/git/trees/')) {
        return { ok: true, status: 200, json: async () => ({ tree: [{ type: 'blob', path: 'README.md' }, { type: 'blob', path: 'server/test/app.test.js' }] }) };
      }
      if (url.includes('/readme')) {
        return { ok: true, status: 200, json: async () => ({ content: Buffer.from('# Good App\nVerified documentation exceeding eighty characters in length for clarity and test audit.').toString('base64') }) };
      }
      return { ok: false, status: 404 };
    };

    const failRepo = await inspectGithubRepository('https://github.com/demo/private-app', { fetchFn: mockGithubFetch });
    assert.equal(failRepo.accessible, false);
    assert.match(failRepo.reason, /private|not found/i);

    const okRepo = await inspectGithubRepository('https://github.com/demo/good-app', { fetchFn: mockGithubFetch });
    assert.equal(okRepo.accessible, true);
    assert.equal(okRepo.commitsChecked, 1);
    assert.equal(okRepo.readmePresent, true);
    assert.equal(okRepo.testFilesDetected.length, 1);

    const liveOk = await checkLiveDeployedUrl('https://demo.example.com', {
      fetchFn: async () => ({ status: 200, text: async () => '<html><title>Paystack SaaS</title><body><div id="root"></div></body></html>' }),
    });
    assert.equal(liveOk.reachable, true);
    assert.equal(liveOk.pageTitle, 'Paystack SaaS');
  });

  test('CS-P4-03: Topic breakdown caching, multi-topic project builder, honest Build Verifier, and Adopted->Quest sync', async () => {
    // 1. Breakdown Engine caches cleanly
    const b1 = await getOrGenerateTopicBreakdown(
      testUser._id,
      { topicId: 't_var_let', topicTitle: 'var vs let vs const — block scope', levelId: 'l0' },
      'Africa/Lagos'
    );
    assert.ok(b1.breakdown.howItWorks);
    assert.ok(b1.breakdown.whenToUse.length > 0);
    assert.ok(b1.breakdown.whenNotToUse.length > 0);
    assert.ok(b1.breakdown.practiceExercises.length > 0);

    const b2 = await getOrGenerateTopicBreakdown(
      testUser._id,
      { topicId: 't_var_let', topicTitle: 'var vs let vs const — block scope' },
      'Africa/Lagos'
    );
    assert.equal(b2.fromCache, true);

    // 2. Small single-topic generates combined multi-topic rich project with all fields & timeline
    const projRes = await generateRichProject(
      testUser._id,
      { topicId: 't_var_let', topicTitle: 'var vs let vs const' },
      'Africa/Lagos'
    );
    assert.equal(projRes.project.isCombinedMultiTopic, true);
    assert.ok(projRes.project.milestones.length >= 3);
    assert.ok(projRes.project.acceptanceCriteria.length >= 2);
    assert.ok(projRes.project.folderStructure.length > 10);

    const updRes = await updateRichProjectProgress(
      testUser._id,
      projRes.project._id,
      {
        status: 'in_progress',
        milestoneId: projRes.project.milestones[0].id,
        done: true,
        timelineEntry: { summary: 'Built schema and CLI validator', hoursSpent: 2 },
      },
      'Africa/Lagos'
    );
    assert.equal(updRes.project.status, 'in_progress');
    assert.equal(updRes.project.dailyTimeline.length, 1);

    // 3. Build Verifier NEVER claims verification on inaccessible/notes-only evidence
    const reviewRes = await verifyBuildSubmission(
      testUser._id,
      {
        richProjectId: projRes.project._id,
        projectTitle: projRes.project.title,
        notes: 'Finished coding locally',
      },
      {},
      'Africa/Lagos'
    );
    assert.equal(reviewRes.review.verdict.status, 'needs_work');
    assert.ok(reviewRes.review.verdict.unverifiableLimitations.length >= 1);

    // 4. Adopted Opportunity (3.5) auto-syncs into Active Quests (3.10)
    await CsOpportunity.create({
      userId: testUser._id,
      title: 'Paystack Checkout Helper for Clinics',
      normalizedTitle: 'paystack checkout helper for clinics',
      status: 'adopted',
      verdictReasoning: 'Directly aligned with Horizon 1 Earn.',
      adoptedActionSteps: ['Build MVP webhook receipt generator', 'Pitch 3 Lagos clinics'],
    });

    const questsRes = await syncAndListQuests(testUser._id, 'Africa/Lagos');
    assert.ok(questsRes.activeQuests.some((q) => q.category === 'portfolio'));
    assert.ok(questsRes.activeQuests.some((q) => q.category === 'selling'));
    const oppQuest = questsRes.activeQuests.find((q) => q.category === 'adopted_opportunity');
    assert.ok(oppQuest, 'Adopted opportunity must auto-appear as an executable Quest');

    const completed = await decideQuestStatus(
      testUser._id,
      oppQuest._id,
      { action: 'complete', proofNote: 'Sent 3 demos' },
      'Africa/Lagos'
    );
    assert.equal(completed.quest.status, 'completed');
  });
});
