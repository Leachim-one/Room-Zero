import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { connectDB } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import app from '../src/app.js';
import { User } from '../src/models/User.js';
import { MODULE_REGISTRY } from '../src/config/modules.js';
import {
  WORLD_STANDARDS_REFERENCES,
  STAGE_TIER_BUILD_CHECKLISTS,
  BUILD_RUBRIC_CRITERIA,
} from '../src/config/csBuildStandards.js';
import {
  parseGithubOwnerRepo,
  scoreBuildEvidenceWithRubric,
  inspectGithubRepository,
} from '../src/services/csBuildRubric.service.js';

let server;
let baseUrl;
let testUser;
let authToken;

before(async () => {
  await connectDB();
  testUser = await User.create({
    email: `build-a4-${Date.now()}@roomzero.local`,
    password: 'HashedPassword123!',
    name: 'Michael Build A4',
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

test('1. World build standards config covers Twelve-Factor, OWASP, WCAG 2.1 AA, Conventional Commits and weighted 100pt rubric', () => {
  assert.ok(WORLD_STANDARDS_REFERENCES.some((s) => /Twelve-Factor/i.test(s.name)));
  assert.ok(WORLD_STANDARDS_REFERENCES.some((s) => /OWASP/i.test(s.name)));
  assert.ok(WORLD_STANDARDS_REFERENCES.some((s) => /WCAG/i.test(s.name)));
  assert.ok(WORLD_STANDARDS_REFERENCES.some((s) => /Conventional Commits/i.test(s.name)));

  const totalWeight = BUILD_RUBRIC_CRITERIA.reduce((sum, c) => sum + c.weight, 0);
  assert.equal(totalWeight, 100);
  assert.equal(STAGE_TIER_BUILD_CHECKLISTS.length, 3);

  const highScore = scoreBuildEvidenceWithRubric({
    readmeLength: 600,
    hasSetupInstructions: true,
    hasTests: true,
    hasCi: true,
    hasGitignore: true,
    hasCommittedEnvLeak: false,
    commitCount: 6,
    cleanCommitMessages: true,
    hasLiveDemo: true,
    hasSecurityOrA11yNotes: true,
  });
  assert.equal(highScore.totalScore, 100);
  assert.equal(highScore.band, 'Portfolio-Ready');

  const envLeakScore = scoreBuildEvidenceWithRubric({
    readmeLength: 100,
    hasCommittedEnvLeak: true,
  });
  assert.equal(envLeakScore.band, 'Needs Foundation Work');
  assert.ok(envLeakScore.topGaps.some((g) => /SECURITY ISSUE/i.test(g)));
});

test('2. inspectGithubRepository inspects mocked public repo evidence cleanly and handles rate-limit/404 gracefully', async () => {
  assert.deepEqual(parseGithubOwnerRepo('https://github.com/octocat/hello-world.git'), {
    owner: 'octocat',
    repo: 'hello-world',
    htmlUrl: 'https://github.com/octocat/hello-world',
  });
  assert.equal(parseGithubOwnerRepo('https://evil.com/octocat/hello-world'), null);

  const mockGoodFetch = async (url) => {
    const jsonRes = (data, status = 200) => ({
      ok: status >= 200 && status < 300,
      status,
      text: async () => JSON.stringify(data),
    });
    if (url.endsWith('/repos/oji/mern-tracker')) {
      return jsonRes({
        full_name: 'oji/mern-tracker',
        homepage: 'https://mern-tracker.example.com',
        default_branch: 'main',
        stargazers_count: 4,
        license: { spdx_id: 'MIT' },
      });
    }
    if (url.endsWith('/readme')) {
      const md = '# MERN Tracker\n\n## Install\nRun `npm install && npm test`. Uses Zod validation and responsive WCAG contrast.\n'.repeat(4);
      return jsonRes({ content: Buffer.from(md).toString('base64'), encoding: 'base64' });
    }
    if (url.endsWith('/contents')) {
      return jsonRes([{ name: '.gitignore' }, { name: '.env.example' }, { name: 'test' }, { name: 'package.json' }]);
    }
    if (url.includes('/commits')) {
      return jsonRes([
        { commit: { message: 'feat: add zod validation for timer routes' } },
        { commit: { message: 'test: verify integration API edge cases' } },
        { commit: { message: 'docs: add local setup instructions' } },
      ]);
    }
    if (url.endsWith('/languages')) {
      return jsonRes({ JavaScript: 24000, CSS: 3000 });
    }
    if (url.endsWith('/.github/workflows')) {
      return jsonRes([{ name: 'ci.yml' }]);
    }
    return jsonRes({}, 404);
  };

  const inspected = await inspectGithubRepository('https://github.com/oji/mern-tracker', {
    fetchImpl: mockGoodFetch,
  });
  assert.equal(inspected.inspected, true);
  assert.equal(inspected.rubric.totalScore, 100);
  assert.equal(inspected.rubric.band, 'Portfolio-Ready');

  // Simulated 403 rate limit must degrade honestly instead of crashing
  const rateLimited = await inspectGithubRepository('https://github.com/oji/mern-tracker', {
    fetchImpl: async () => ({ ok: false, status: 403, text: async () => '{}' }),
  });
  assert.equal(rateLimited.inspected, false);
  assert.ok(/rate limit/i.test(rateLimited.reason));
});

test('3. HTTP API: GET /build/standards returns readiness meter & POST /build/inspect-repo rejects invalid non-GitHub URLs', async () => {
  const stdRes = await fetch(`${baseUrl}/cs-mentor/build/standards`, {
    headers: { Authorization: `Bearer ${authToken}` },
  });
  assert.equal(stdRes.status, 200);
  const stdJson = await stdRes.json();
  const std = stdJson.data.standards;
  assert.equal(typeof std.readinessMeter.readinessPct, 'number');
  assert.ok(std.currentTier.items.length >= 3);
  assert.equal(std.beginnerGuide.length, 5);
  assert.ok(std.standardsReferences.length >= 4);

  const badRepoRes = await fetch(`${baseUrl}/cs-mentor/build/inspect-repo`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
    body: JSON.stringify({ repoUrl: 'http://127.0.0.1:5000/internal' }),
  });
  assert.equal(badRepoRes.status, 400);
});
