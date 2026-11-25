import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';

import app from '../src/app.js';
import { env } from '../src/config/env.js';
import { CS_USER_SCOPED_MODELS, MODULE_REGISTRY } from '../src/config/modules.js';
import {
  DEFAULT_PORTFOLIO_STANDARD,
  resolveUserPortfolioStandard,
} from '../src/config/csPortfolioStandard.js';
import { User } from '../src/models/User.js';
import { CsPortfolioReview } from '../src/models/CsPortfolioReview.js';
import {
  isBlockedIpAddress,
  isSafePublicHostnameSyntax,
  validateUrlWithDns,
  safeFetchPortfolioUrl,
} from '../src/services/auditFetcher.service.js';
import {
  parseGithubTargetUrl,
  inspectGithubTarget,
  computeDeterministicPortfolioChecklist,
  runPortfolioReview,
  getPortfolioOverviewForUser,
  updatePortfolioStandardOverride,
} from '../src/services/csPortfolio.service.js';
import { executeMentorTool } from '../src/services/csMentorTools.service.js';

describe('CS-C5: Portfolio Guidance, Config-Driven Standard, Hardened SSRF & Evidence-Based Review', () => {
  const createdUserIds = [];
  let server = null;
  let baseUrl = '';

  async function makeUser(tag) {
    const u = await User.create({
      name: `C5 ${tag}`,
      email: `cs_c5_${tag}_${Date.now()}_${Math.floor(Math.random() * 1000)}@roomzero.test`,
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
    baseUrl = `http://127.0.0.1:${addr.port}/api/v1/cs-mentor`;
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

  test('C5-01: Hardened SSRF guard blocks IPv4/IPv6 private, loopback, IMDS, CGNAT, DNS rebinding & 302 redirects to internal IPs', async () => {
    // 1. Direct IPv4 and IPv6 literal checks
    const blockedIps = [
      '0.0.0.0',
      '127.0.0.1',
      '127.255.255.254',
      '10.0.0.1',
      '172.16.0.1',
      '172.31.255.1',
      '192.168.1.5',
      '169.254.169.254',
      '100.64.0.5',
      '::1',
      '[::1]',
      '::',
      'fc00::1',
      'fd12:3456:789a::1',
      'fe80::1',
      '::ffff:127.0.0.1',
      '::ffff:10.0.0.1',
      '::ffff:169.254.169.254',
      '::ffff:7f00:1',
    ];
    for (const ip of blockedIps) {
      assert.equal(isBlockedIpAddress(ip), true, `Expected ${ip} to be blocked`);
    }

    assert.equal(isBlockedIpAddress('93.184.216.34'), false);
    assert.equal(isBlockedIpAddress('2606:2800:220:1:248:1893:25c8:1946'), false);

    assert.equal(isSafePublicHostnameSyntax('http://localhost:5000'), false);
    assert.equal(isSafePublicHostnameSyntax('http://[::ffff:127.0.0.1]/admin'), false);
    assert.equal(isSafePublicHostnameSyntax('http://user:pass@example.com'), false);
    assert.equal(isSafePublicHostnameSyntax('file:///etc/passwd'), false);
    assert.equal(isSafePublicHostnameSyntax('https://my-app.vercel.app'), true);

    // 2. DNS Rebinding protection via lookupFn
    const rebindingLookup = async (host) => {
      if (host === 'rebind.attacker.example') {
        return [{ address: '93.184.216.34', family: 4 }, { address: '127.0.0.1', family: 4 }];
      }
      if (host === 'imds.attacker.example') {
        return [{ address: '::ffff:169.254.169.254', family: 6 }];
      }
      return [{ address: '93.184.216.34', family: 4 }];
    };

    const rebindCheck = await validateUrlWithDns('https://rebind.attacker.example/app', {
      lookupFn: rebindingLookup,
    });
    assert.equal(rebindCheck.safe, false);
    assert.ok(rebindCheck.reason.includes('127.0.0.1'));

    const imdsCheck = await validateUrlWithDns('https://imds.attacker.example/meta', {
      lookupFn: rebindingLookup,
    });
    assert.equal(imdsCheck.safe, false);

    // 3. Manual redirect validation: public URL redirecting (302) to 169.254.169.254 must stop BEFORE 2nd fetch!
    let fetchCalls = 0;
    const redirectFetch = async (url, opts) => {
      fetchCalls++;
      assert.equal(opts.redirect, 'manual', 'Must use redirect: manual');
      if (url === 'https://safe-entry.example.com/') {
        return {
          status: 302,
          headers: new Map([['location', 'http://169.254.169.254/latest/meta-data/iam']]),
          text: async () => '',
        };
      }
      throw new Error(`SSRF FAILURE: Second fetch should never execute for ${url}`);
    };

    const redirRes = await safeFetchPortfolioUrl('https://safe-entry.example.com/', {
      fetchFn: redirectFetch,
      lookupFn: rebindingLookup,
    });
    assert.equal(fetchCalls, 1, 'Must never send HTTP request to blocked redirect target');
    assert.equal(redirRes.reachable, false);
    assert.equal(redirRes.blockedBySsrf, true);
    assert.equal(redirRes.redirectChain.length, 1);

    // 4. Clean public URL with 1 safe redirect succeeds
    const cleanRedirectFetch = async (url) => {
      if (url === 'https://app.example.com/') {
        return {
          status: 301,
          headers: new Map([['location', 'https://www.app.example.com/home']]),
          text: async () => '',
        };
      }
      return {
        status: 200,
        headers: new Map([['content-type', 'text/html']]),
        text: async () => '<html><head><title>Lagos Logistics App</title></head><body><div id="root">Working app</div></body></html>',
      };
    };

    const okRes = await safeFetchPortfolioUrl('https://app.example.com/', {
      fetchFn: cleanRedirectFetch,
      lookupFn: rebindingLookup,
    });
    assert.equal(okRes.reachable, true);
    assert.equal(okRes.blockedBySsrf, false);
    assert.equal(okRes.pageTitle, 'Lagos Logistics App');
    assert.equal(okRes.redirectChain.length, 1);
  });

  test('C5-02: GitHub URL parser & Profile/Repo evidence collector aggregate repos, README, commits, tests, CI & secrets', async () => {
    assert.deepEqual(parseGithubTargetUrl('https://github.com/octocat'), {
      targetType: 'profile',
      username: 'octocat',
      owner: 'octocat',
      repo: null,
      fullName: 'octocat',
    });
    assert.deepEqual(parseGithubTargetUrl('https://github.com/octocat/hello-world.git'), {
      targetType: 'repo',
      username: 'octocat',
      owner: 'octocat',
      repo: 'hello-world',
      fullName: 'octocat/hello-world',
    });
    assert.equal(parseGithubTargetUrl('https://github.com/settings'), null);
    assert.equal(parseGithubTargetUrl('https://github.com/explore'), null);
    assert.equal(parseGithubTargetUrl('https://gitlab.com/octocat/repo'), null);

    const readmeBody = Buffer.from(
      '# Lagos Danfo API\n\nSolves commuter fare estimation across Lagos routes.\n\n## Architecture & Trade-offs\nChose Express + SQLite for fast local caching.\n\n## Getting Started\nRun `npm install` and `npm start` on localhost:3000.\n'
    ).toString('base64');

    const mockGhFetch = async (url) => {
      if (url.endsWith('/users/chidi-dev')) {
        return { ok: true, status: 200, json: async () => ({ login: 'chidi-dev', public_repos: 2, bio: 'Backend Dev' }) };
      }
      if (url.includes('/users/chidi-dev/repos')) {
        return {
          ok: true,
          status: 200,
          json: async () => [
            { name: 'danfo-api', fork: false, language: 'JavaScript', stargazers_count: 4, owner: { login: 'chidi-dev' } },
            { name: 'forked-toy', fork: true, language: 'HTML', stargazers_count: 0, owner: { login: 'chidi-dev' } },
          ],
        };
      }
      if (url.endsWith('/repos/chidi-dev/danfo-api')) {
        return { ok: true, status: 200, json: async () => ({ default_branch: 'main', stargazers_count: 4, language: 'JavaScript' }) };
      }
      if (url.includes('/commits')) {
        return {
          ok: true,
          status: 200,
          json: async () => [
            { sha: '111aaaa', commit: { message: 'feat: add zone fare calculation endpoint' } },
            { sha: '222bbbb', commit: { message: 'test: add unit tests for peak hour multiplier' } },
            { sha: '333cccc', commit: { message: 'docs: write architecture trade-offs and setup guide' } },
          ],
        };
      }
      if (url.includes('/git/trees/')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            tree: [
              { type: 'blob', path: 'README.md' },
              { type: 'blob', path: 'src/index.js' },
              { type: 'blob', path: 'tests/fare.test.js' },
              { type: 'blob', path: '.github/workflows/ci.yml' },
            ],
          }),
        };
      }
      if (url.includes('/readme')) {
        return { ok: true, status: 200, json: async () => ({ content: readmeBody }) };
      }
      if (url.includes('/languages')) {
        return { ok: true, status: 200, json: async () => ({ JavaScript: 14500 }) };
      }
      if (url.includes('/contents/')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            size: 120,
            content: Buffer.from('export const calcFare = (z) => z * 200;').toString('base64'),
          }),
        };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    };

    const profileEv = await inspectGithubTarget('https://github.com/chidi-dev', {
      fetchFn: mockGhFetch,
    });
    assert.equal(profileEv.accessible, true);
    assert.equal(profileEv.targetType, 'profile');
    assert.equal(profileEv.originalReposCount, 1);
    assert.equal(profileEv.inspectedReposCount, 1);
    assert.equal(profileEv.commitsChecked, 3);
    assert.equal(profileEv.meaningfulCommitRatio, 1);
    assert.equal(profileEv.testFilesDetected.length, 1);
    assert.equal(profileEv.ciWorkflowsDetected.length, 1);
    assert.equal(profileEv.secretLeaks.length, 0);
  });

  test('C5-03: Deterministic checklist scores strong repo as Ready, hard-fails secret leaks, and refuses 404 + SSRF without flattery', () => {
    const std = resolveUserPortfolioStandard();

    // Case A: Strong verified repo + live demo -> Ready for Portfolio (100/100)
    const strong = computeDeterministicPortfolioChecklist({
      targetType: 'repo',
      standard: std,
      githubEvidence: {
        attempted: true,
        accessible: true,
        repoFullName: 'chidi-dev/danfo-api',
        readmePresent: true,
        readmeLength: 620,
        hasSetupInstructions: true,
        hasCaseStudySignals: true,
        commitsChecked: 5,
        meaningfulCommitRatio: 0.8,
        testFilesDetected: ['tests/fare.test.js'],
        ciWorkflowsDetected: ['.github/workflows/ci.yml'],
        secretLeaks: [],
      },
      liveEvidence: {
        attempted: true,
        reachable: true,
        blockedBySsrf: false,
        httpStatus: 200,
        bodyBytes: 1840,
        pageTitle: 'Danfo Fare API',
        hasContentOrRoot: true,
      },
    });
    assert.equal(strong.deterministicScore, 100);
    assert.equal(strong.isGoodYet, true);
    assert.equal(strong.verdictLabel, 'Ready for Portfolio');

    // Case B: Identical strong repo EXCEPT a leaked Stripe key / .env file -> hard-fails isGoodYet = false
    const leaked = computeDeterministicPortfolioChecklist({
      targetType: 'repo',
      standard: std,
      githubEvidence: {
        attempted: true,
        accessible: true,
        repoFullName: 'chidi-dev/danfo-api',
        readmePresent: true,
        readmeLength: 620,
        hasSetupInstructions: true,
        hasCaseStudySignals: true,
        commitsChecked: 5,
        meaningfulCommitRatio: 0.8,
        testFilesDetected: ['tests/fare.test.js'],
        ciWorkflowsDetected: ['.github/workflows/ci.yml'],
        secretLeaks: ['Sensitive .env file committed: .env'],
      },
      liveEvidence: {
        attempted: true,
        reachable: true,
        blockedBySsrf: false,
        httpStatus: 200,
        bodyBytes: 1840,
        hasContentOrRoot: true,
      },
    });
    assert.equal(leaked.isGoodYet, false);
    assert.ok(leaked.whatsMissing.some((m) => m.includes('SECRET LEAK')));

    // Case C: 404 repo + SSRF blocked live URL -> score <= 20, Not Ready Yet, 3 concrete actions
    const weak = computeDeterministicPortfolioChecklist({
      targetType: 'repo',
      standard: std,
      githubEvidence: {
        attempted: true,
        accessible: false,
        httpStatus: 404,
        reason: 'Repository not found.',
        secretLeaks: [],
      },
      liveEvidence: {
        attempted: true,
        reachable: false,
        blockedBySsrf: true,
        blockReason: 'Blocked direct IP target (127.0.0.1)',
      },
    });
    assert.ok(weak.deterministicScore <= 20);
    assert.equal(weak.isGoodYet, false);
    assert.equal(weak.verdictLabel, 'Not Ready Yet');
    assert.equal(weak.nextThreeActions.length, 3);
  });

  test('C5-04: Tunable Portfolio Standard (5 -> 3 builds), progress tracking & Reset Registry wipes CsPortfolioReview', async () => {
    const user = await makeUser('standard_reset');
    assert.equal(DEFAULT_PORTFOLIO_STANDARD.totalTargetCount, 5);
    assert.equal(CS_USER_SCOPED_MODELS.some((m) => m.key === 'CsPortfolioReview'), true);

    // Switch to 3-build Horizon-1 lean standard with 80% threshold
    const tuned = await updatePortfolioStandardOverride(user._id, {
      targetMode: 'horizon1_lean',
      passingScoreThreshold: 80,
    });
    assert.equal(tuned.standard.targetMode, 'horizon1_lean');
    assert.equal(tuned.standard.totalTargetCount, 3);
    assert.equal(tuned.standard.archetypes.length, 3);
    assert.equal(tuned.standard.passingScoreThreshold, 80);

    // Run a review with mocked fetch that passes >= 80
    const readmeBody = Buffer.from(
      '# Personal Portfolio Site\n\nSolves showcasing verified engineering projects with live links, architecture summaries, and automated test badges for Lagos & global clients.\n\n## Architecture & Trade-offs\nChose a static Vite + Tailwind build deployed on Vercel edge CDN to keep initial load under 500ms.\n\n## Getting Started & Setup\nRun `npm install` and `npm run build` locally on localhost:5173.\n'
    ).toString('base64');

    const mockPassFetch = async (url) => {
      if (url.startsWith('https://chidi.vercel.app')) {
        return {
          status: 200,
          headers: new Map([['content-type', 'text/html']]),
          text: async () => '<html><head><title>Chidi Portfolio</title></head><body><div id="root">Portfolio content</div></body></html>',
        };
      }
      if (url.endsWith('/repos/chidi/site')) {
        return { ok: true, status: 200, json: async () => ({ default_branch: 'main', stargazers_count: 1, language: 'JavaScript' }) };
      }
      if (url.includes('/commits')) {
        return {
          ok: true,
          status: 200,
          json: async () => [
            { sha: 'a1', commit: { message: 'feat: build responsive portfolio hero section' } },
            { sha: 'b2', commit: { message: 'test: add Playwright smoke check for project links' } },
          ],
        };
      }
      if (url.includes('/git/trees/')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            tree: [
              { type: 'blob', path: 'README.md' },
              { type: 'blob', path: 'tests/site.spec.js' },
              { type: 'blob', path: '.github/workflows/deploy.yml' },
            ],
          }),
        };
      }
      if (url.includes('/readme')) {
        return { ok: true, status: 200, json: async () => ({ content: readmeBody }) };
      }
      return { ok: true, status: 200, json: async () => ({ JavaScript: 5000 }) };
    };

    const reviewRes = await runPortfolioReview(
      user._id,
      {
        targetType: 'repo',
        archetypeKey: 'personal_site',
        projectTitle: 'Chidi Personal Site',
        githubUrl: 'https://github.com/chidi/site',
        liveUrl: 'https://chidi.vercel.app',
        useLlm: false,
      },
      {
        fetchFn: mockPassFetch,
        lookupFn: async () => [{ address: '76.76.21.21', family: 4 }],
      }
    );

    assert.equal(reviewRes.review.isGoodYet, true);
    assert.equal(reviewRes.review.deterministicScore, 100);
    assert.equal(reviewRes.progress.verifiedCount, 1);
    assert.equal(reviewRes.progress.totalTargetCount, 3);

    const overview = await getPortfolioOverviewForUser(user._id);
    assert.equal(overview.reviews.length, 1);
    assert.equal(
      overview.progress.archetypeStatus.find((a) => a.key === 'personal_site')?.status,
      'verified'
    );

    // Reset (CS) must wipe CsPortfolioReview completely
    await MODULE_REGISTRY.cs.reset(user._id);
    const remaining = await CsPortfolioReview.countDocuments({ userId: user._id });
    assert.equal(remaining, 0);
  });

  test('C5-05: Mentor tool request_portfolio_review emits enriched PortfolioReviewCard', async () => {
    const user = await makeUser('tool');

    const toolRes = await executeMentorTool({
      userId: user._id,
      user,
      toolName: 'request_portfolio_review',
      rawArgs: {
        projectTitle: 'Localhost Test App',
        liveUrl: 'http://127.0.0.1:5000',
        notes: 'Testing SSRF refusal via tool',
      },
      timezone: 'Africa/Lagos',
    });

    assert.equal(toolRes.ok, true);
    assert.equal(toolRes.card?.type, 'portfolio_review');
    assert.equal(toolRes.card?.isGoodYet, false);
    assert.equal(toolRes.card?.verdictLabel, 'Not Ready Yet');
    assert.ok(Array.isArray(toolRes.card?.checklist));
    assert.equal(toolRes.card?.nextThreeActions?.length, 3);
  });

  test('C5-06: HTTP API contracts work end-to-end for /portfolio/overview, /portfolio/standard, /portfolio/review & /portfolio/reviews', async () => {
    const user = await makeUser('http');
    const token = jwt.sign({ userId: user._id.toString() }, env.JWT_SECRET, { expiresIn: '1h' });
    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    };

    // 1. GET /portfolio/overview
    const ovRes = await fetch(`${baseUrl}/portfolio/overview`, { headers });
    assert.equal(ovRes.status, 200);
    const ovJson = await ovRes.json();
    assert.equal(ovJson.data?.standard?.totalTargetCount, 5);
    assert.equal(ovJson.data?.standard?.passingScoreThreshold, 75);

    // 2. PATCH /portfolio/standard -> switch to horizon1_lean (3 builds)
    const patchRes = await fetch(`${baseUrl}/portfolio/standard`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ targetMode: 'horizon1_lean', passingScoreThreshold: 78 }),
    });
    assert.equal(patchRes.status, 200);
    const patchJson = await patchRes.json();
    assert.equal(patchJson.data?.standard?.totalTargetCount, 3);
    assert.equal(patchJson.data?.standard?.passingScoreThreshold, 78);

    // 3. POST /portfolio/review with SSRF liveUrl -> returns 201 with honest Not Ready Yet & SSRF block
    const revRes = await fetch(`${baseUrl}/portfolio/review`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        targetType: 'repo',
        archetypeKey: 'personal_site',
        projectTitle: 'Draft Portfolio Site',
        liveUrl: 'http://127.0.0.1:5000',
        notes: 'Checking SSRF live URL rejection',
        useLlm: false,
      }),
    });
    assert.equal(revRes.status, 201);
    const revJson = await revRes.json();
    assert.equal(revJson.data?.review?.isGoodYet, false);
    assert.equal(revJson.data?.review?.evidenceSnapshot?.live?.blockedBySsrf, true);
    assert.equal(revJson.data?.review?.nextThreeActions?.length, 3);

    // 4. GET /portfolio/reviews
    const listRes = await fetch(`${baseUrl}/portfolio/reviews`, { headers });
    assert.equal(listRes.status, 200);
    const listJson = await listRes.json();
    assert.equal(listJson.data?.reviews?.length, 1);
  });
});
