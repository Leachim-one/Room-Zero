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
  M8_USER_SUPPLIED_HUSTLES,
  UNVERIFIED_M8_TAG,
  VERDICT_VALUES,
  CERTAINTY_VALUES,
} from '../src/config/careerRubricConfig.js';
import {
  evaluateAllM8SideHustles,
  evaluateOpportunityWithRubric,
  LINKEDIN_SCRAPE_DISCLOSURE,
} from '../src/services/csCareerNavigator.service.js';

let server;
let baseUrl;
let testUser;
let authToken;

before(async () => {
  await connectDB();
  testUser = await User.create({
    email: `career-a3-${Date.now()}@roomzero.local`,
    password: 'HashedPassword123!',
    name: 'Michael Career A3',
    role: 'admin',
    timezone: 'Africa/Lagos',
    isVerified: true,
  });
  authToken = jwt.sign({ userId: testUser._id.toString() }, env.JWT_SECRET, { expiresIn: '2h' });

  server = app.listen(0);
  const addr = server.address();
  baseUrl = `http://127.0.0.1:${addr.port}/api/v1`;
});

after(async () => {
  if (server) await new Promise((r) => server.close(r));
  if (testUser?._id) {
    await MODULE_REGISTRY.cs.reset(testUser._id).catch(() => {});
    await User.deleteOne({ _id: testUser._id }).catch(() => {});
  }
  await mongoose.disconnect().catch(() => {});
});

test('1. M8 rubric evaluates ALL 11 user-supplied side hustles with exact provenance tag, certainty & verdict', () => {
  assert.equal(M8_USER_SUPPLIED_HUSTLES.length, 11);
  const evals = evaluateAllM8SideHustles();
  assert.equal(evals.length, 11);

  const expectedTitles = [
    'AI meta ads studio',
    'AI design studio',
    'finding clients for AI services',
    'newsletter operator',
    'AI content creator',
    'AI SEO and platform ranking',
    'AI ghostwriting',
    'growth operator',
    'Instagram content agency',
    'clipping as a service',
    'human voice studio',
  ];

  for (const title of expectedTitles) {
    const found = evals.find((e) => e.title.toLowerCase() === title.toLowerCase());
    assert.ok(found, `Missing M8 side hustle evaluation for "${title}"`);
    assert.equal(found.sourceTag, UNVERIFIED_M8_TAG);
    assert.ok(VERDICT_VALUES.includes(found.verdict));
    assert.ok(CERTAINTY_VALUES.includes(found.certainty));
    assert.ok(found.totalScore >= 0 && found.totalScore <= 100);
    assert.equal(found.breakdown.length, 6);
  }

  // Core engineering paths must outscore hype hustles like clipping
  const mernEval = evaluateOpportunityWithRubric({ title: 'Core JavaScript + MERN Full-Stack Engineering' });
  const clipEval = evals.find((e) => e.id === 'm8_clipping_as_a_service');
  assert.equal(mernEval.verdict, 'Learn now');
  assert.equal(clipEval.verdict, 'Do not do');
  assert.ok(mernEval.totalScore > clipEval.totalScore + 40);

  // Unknown / opaque ideas surface Unknown certainty instead of fake confidence
  const weirdEval = evaluateOpportunityWithRubric({ title: 'Mystery Alpha Drops Grid' });
  assert.equal(weirdEval.certainty, 'Unknown');
});

test('2. HTTP API: GET /career-navigator and POST /career-navigator/evaluate return structured M8, Focus/Skip/Next & 5-yr scenarios', async () => {
  const navRes = await fetch(`${baseUrl}/cs-mentor/career-navigator`, {
    headers: { Authorization: `Bearer ${authToken}` },
  });
  assert.equal(navRes.status, 200);
  const navJson = await navRes.json();
  const nav = navJson.data.navigator;

  assert.equal(nav.m8Evaluations.length, 11);
  assert.ok(nav.whatToFocusNow.length >= 1);
  assert.ok(nav.whatToSkip.length >= 5);
  assert.ok(nav.nextWeeksPlan.length >= 3);
  assert.ok(nav.fiveYearView.scenarios.length === 3);
  assert.ok(nav.fiveYearView.asOfDate);

  const evalRes = await fetch(`${baseUrl}/cs-mentor/career-navigator/evaluate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
    body: JSON.stringify({ title: 'Guaranteed forex profit bot passive income overnight' }),
  });
  assert.equal(evalRes.status, 200);
  const evalJson = await evalRes.json();
  assert.equal(evalJson.data.evaluation.verdict, 'Do not do');
  assert.equal(evalJson.data.evaluation.certainty, 'High');
});

test('3. M12 LinkedIn Assisted Review saves URL link-only, discloses scraping impossibility & produces prioritized fixes/rewrites', async () => {
  // Link-only submission must succeed cleanly with honest disclosure
  const linkOnlyRes = await fetch(`${baseUrl}/cs-mentor/linkedin-review`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
    body: JSON.stringify({
      linkedinUrl: 'https://www.linkedin.com/in/oji-michael-dev',
      skipLlm: true,
    }),
  });
  assert.equal(linkOnlyRes.status, 200);
  const linkJson = (await linkOnlyRes.json()).data.review;
  assert.equal(linkJson.savedUrl, 'https://www.linkedin.com/in/oji-michael-dev');
  assert.equal(linkJson.automaticCheckBlocked, true);
  assert.equal(linkJson.scrapingDisclosure, LINKEDIN_SCRAPE_DISCLOSURE);
  assert.equal(linkJson.hasProfileContent, false);

  // Pasted sections produce prioritized fixes + tailored rewrites without inventing claims
  const pastedRes = await fetch(`${baseUrl}/cs-mentor/linkedin-review`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
    body: JSON.stringify({
      linkedinUrl: 'https://www.linkedin.com/in/oji-michael-dev',
      headline: 'Aspiring developer looking for opportunities',
      about: 'Hardworking student eager to learn.',
      skills: 'HTML, CSS',
      skipLlm: true,
    }),
  });
  assert.equal(pastedRes.status, 200);
  const pastedJson = (await pastedRes.json()).data.review;
  assert.equal(pastedJson.hasProfileContent, true);
  assert.ok(pastedJson.prioritizedFixes.some((f) => /B\.Sc\.|Education|Github|Skills/i.test(`${f.section} ${f.issue}`)));
  assert.ok(/B\.Sc\. Computer Science/i.test(pastedJson.rewrites.headline));
  assert.ok(/EN\/FR|English and French/i.test(pastedJson.rewrites.about));

  // Invalid non-LinkedIn URL is rejected cleanly
  const badUrlRes = await fetch(`${baseUrl}/cs-mentor/linkedin-review`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
    body: JSON.stringify({ linkedinUrl: 'https://evil.example.com/in/user' }),
  });
  assert.equal(badUrlRes.status, 400);
});
