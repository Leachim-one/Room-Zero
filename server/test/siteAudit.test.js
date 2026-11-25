import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { connectDB } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import app from '../src/app.js';
import { User } from '../src/models/User.js';
import { CsSiteAuditCache } from '../src/models/CsSiteAuditCache.js';
import { CsOpportunityLead } from '../src/models/CsOpportunityLead.js';
import { MODULE_REGISTRY, CS_USER_SCOPED_MODELS } from '../src/config/modules.js';
import {
  isPrivateOrReservedIp,
  validatePublicUrl,
  safeFetchPublicUrl,
  parseRobotsTxt,
  isPathAllowedByRobots,
} from '../src/services/auditFetcher.service.js';
import { classifySiteType, getRelevanceProfile } from '../src/config/siteAuditProfiles.js';
import { collectSiteEvidence } from '../src/services/siteEvidenceCollector.service.js';
import {
  auditReportSchema,
  analyzeAndVerifySiteEvidence,
} from '../src/services/siteAuditAnalyzer.service.js';
import { verifyLeadOrJob } from '../src/services/leadVerifier.service.js';
import { auditBusinessWebsite } from '../src/services/csOpportunitiesHub.service.js';

let server;
let baseUrl;
let testUser;
let authToken;

before(async () => {
  await connectDB();
  testUser = await User.create({
    email: `opps-audit-v2-${Date.now()}@roomzero.local`,
    password: 'HashedPassword123!',
    name: 'Audit V2 Trainee',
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

test('1. SSRF guard blocks private/loopback/metadata IPs, DNS rebinding, redirect hops, >5 redirects & credentials', async () => {
  for (const ip of ['127.0.0.1', '10.0.0.5', '172.16.4.2', '192.168.1.9', '100.64.10.2', '169.254.169.254', '0.0.0.0', '::1', 'fe80::1', 'fc00::5', '::ffff:127.0.0.1']) {
    assert.equal(isPrivateOrReservedIp(ip), true, `Expected private/reserved IP flagged: ${ip}`);
  }
  assert.equal(isPrivateOrReservedIp('8.8.8.8'), false);

  for (const badUrl of [
    'http://localhost:5000',
    'http://127.0.0.1:8080/api',
    'http://169.254.169.254/latest/meta-data',
    'https://user:pass@example.com/',
    'file:///etc/passwd',
    'ftp://example.com/resource',
    'http://redis.internal:6379',
  ]) {
    await assert.rejects(() => validatePublicUrl(badUrl, { skipDnsLookup: true }), /SSRF|credentials|HTTP/i);
  }

  // DNS resolution returning metadata/private IP triggers SSRF rejection
  await assert.rejects(
    () =>
      validatePublicUrl('https://rebind-test.example.org', {
        dnsLookupImpl: async () => [{ address: '169.254.169.254', family: 4 }],
      }),
    /SSRF/i
  );

  // Multi-hop redirect into internal address blocked on redirect target re-validation
  await assert.rejects(
    () =>
      safeFetchPublicUrl('https://public-start.example.org/', {
        skipDnsLookup: true,
        fetchImpl: async () => ({
          ok: false,
          status: 302,
          headers: new Map([['location', 'http://127.0.0.1:5000/internal']]),
        }),
      }),
    /SSRF/i
  );

  // Redirect loop stops cleanly at max 5 hops
  let hops = 0;
  const loopRes = await safeFetchPublicUrl('https://loop.example.org/start', {
    skipDnsLookup: true,
    maxRedirects: 5,
    fetchImpl: async () => {
      hops += 1;
      return {
        ok: false,
        status: 302,
        headers: new Map([['location', `/hop-${hops}`]]),
      };
    },
  });
  assert.equal(loopRes.ok, false);
  assert.equal(loopRes.tooManyRedirects, true);
  assert.equal(loopRes.redirectChain.length, 5);

  // Response cap truncates cleanly above limit & never forwards cookies
  let seenCredentials = null;
  const bigRes = await safeFetchPublicUrl('https://heavy.example.org/', {
    skipDnsLookup: true,
    maxBytes: 100,
    fetchImpl: async (_url, opts) => {
      seenCredentials = opts.credentials;
      return {
        ok: true,
        status: 200,
        headers: new Map([['content-type', 'text/html']]),
        text: async () => 'A'.repeat(500),
      };
    },
  });
  assert.equal(seenCredentials, 'omit');
  assert.equal(bigRes.truncated, true);
  assert.equal(bigRes.byteLength, 100);
});

test('2. robots.txt parser & site-type relevance profiles prevent WhatsApp false positives on universities', () => {
  const rules = parseRobotsTxt(`
    User-agent: *
    Disallow: /private/
    Disallow: /admin
    Allow: /private/public-handbook
  `);
  assert.equal(isPathAllowedByRobots(rules, '/private/secret.html'), false);
  assert.equal(isPathAllowedByRobots(rules, '/private/public-handbook'), true);
  assert.equal(isPathAllowedByRobots(rules, '/admissions'), true);

  const uniProfile = getRelevanceProfile('university/school');
  assert.equal(uniProfile.checks.whatsappCta, 'skip');
  assert.equal(uniProfile.checks.freeHostedFlows, 'high');
  assert.equal(uniProfile.checks.portalsAndPorts, 'high');
  assert.equal(uniProfile.checks.feeClarity, 'high');

  const shopProfile = getRelevanceProfile('retail/e-commerce');
  assert.equal(shopProfile.checks.whatsappCta, 'high');
  assert.equal(shopProfile.checks.checkoutPayments, 'high');

  const clinicProfile = getRelevanceProfile('clinic/hospital');
  assert.equal(clinicProfile.checks.onlineBooking, 'high');
});

test('3. Offline fixture collector + 2-pass Zod analyst & verifier detects university flaws and rejects hallucinated/irrelevant findings', async () => {
  const fixtures = {
    'https://demo-uni.edu.ng/': `
      <html lang="en">
      <head>
        <title>Demo Private University Nigeria</title>
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <meta name="description" content="Accredited degree programs in Nigeria.">
      </head>
      <body>
        <header>
          <nav>
            <a href="https://apply-pg.vercel.app/register">Postgraduate Application</a>
            <a href="https://ir.demo-uni.edu.ng:8443/">Repository</a>
            <a href="https://koha.demo-uni.edu.ng:8383/">Library</a>
            <a href="https://demo-uni.edu.ng/workshop-2025">AI Workshop 2025</a>
            <a href="/tuition">Tuition Fees</a>
            <a href="/news">News</a>
            <a href="/contact">Contact Us</a>
          </nav>
        </header>
        <main>
          <h1>Excellence in Higher Education</h1>
          <a href="/fees/100-level">100 Level Fees</a>
          <a href="/fees/200-level">200 Level Fees</a>
          <a href="/dead-page">Broken Curriculum Link</a>
          <div class="stat">85% of graduates employed worldwide</div>
          <div class="rank">Ranked Top 3 private university in Nigeria</div>
          <p>Contact admissions@demo-uni.edu.ng or +234 800 123 4567</p>
          <address>KM 10 University Road, Ibadan, Nigeria</address>
        </main>
        <footer>Copyright 2026 Demo Private University</footer>
      </body>
      </html>`,
    'https://demo-uni.edu.ng/news': `
      <html lang="en"><head><title>University News</title></head><body>
      <h1>University News</h1>
      <article><h2><a href="/news/convocation">2026 Convocation Announced</a></h2></article>
      <article><h2><a href="/news/staff-vacancy">Internal Advertisement for Non-Teaching Staff Position</a></h2></article>
      <article><h2><a href="/news/facility-mgr">Facility Manager Advertisement</a></h2></article>
      </body></html>`,
    'https://demo-uni.edu.ng/contact': `
      <html lang="en"><head><title>Contact Demo University</title></head><body>
      <h1>Contact Us</h1><p>Email: info@demo-uni.edu.ng RC 441234</p>
      </body></html>`,
    'https://demo-uni.edu.ng/tuition': `
      <html lang="en"><head><title>Tuition Fees</title></head><body>
      <h1>Tuition Schedule</h1>
      <a href="/fees/100-level">100 Level Fees</a>
      <a href="/fees/200-level">200 Level Fees</a>
      </body></html>`,
  };

  const mockFetch = async (url, opts) => {
    if (url.endsWith('/robots.txt')) {
      return { ok: true, status: 200, headers: new Map(), text: async () => 'User-agent: *\nDisallow: /private/' };
    }
    if (url.endsWith('/sitemap.xml') || url.endsWith('/dead-page')) {
      return { ok: false, status: 404, headers: new Map(), text: async () => '' };
    }
    const clean = url.replace(/\/$/, '');
    const key = fixtures[url] ? url : fixtures[clean] ? clean : null;
    if (key) {
      return {
        ok: true,
        status: 200,
        url,
        headers: new Map([['content-type', 'text/html']]),
        text: async () => fixtures[key],
      };
    }
    return {
      ok: true,
      status: 200,
      url,
      headers: new Map([['content-type', 'text/html']]),
      text: async () => '<html><body><p>Valid linked subpage resource content.</p></body></html>',
    };
  };

  const evidence = await collectSiteEvidence('https://demo-uni.edu.ng/', {
    country: 'Nigeria',
    fetchImpl: mockFetch,
    skipDnsLookup: true,
    enablePlaywrightFallback: false,
  });

  assert.equal(classifySiteType(evidence), 'university/school');
  assert.ok(evidence.links.freeHostedOfficialFlows.some((f) => f.host === 'apply-pg.vercel.app'));
  assert.ok(evidence.links.nonStandardPortUrls.some((p) => p.port === '8443'));
  assert.equal(evidence.contentGaps.feesSplitAcrossPages, true);
  assert.ok(evidence.freshness.staleNavLabels.some((s) => s.yearFound === 2025));
  assert.ok(evidence.freshness.unrelatedItemsInNews.some((n) => /Non-Teaching Staff|Facility Manager/i.test(n.title)));
  assert.ok(evidence.contentGaps.unsourcedClaims.length >= 2);
  assert.ok(evidence.links.brokenLinks.some((b) => b.url.endsWith('/dead-page')));

  // Schema rejects findings with empty evidence
  assert.throws(() =>
    auditReportSchema.parse({
      site_type: 'university/school',
      summary: 'A complete institutional website audit summary sentence.',
      strengths: ['HTTPS enabled cleanly'],
      findings: [
        {
          id: 'bad',
          category: 'Trust',
          severity: 'high',
          title: 'Missing something',
          evidence: [],
          why_it_matters: 'Explanation sentence long enough.',
          suggested_fix: 'Fix explanation sentence long enough.',
          effort: 'S',
          confidence: 'observed',
        },
      ],
      best_first_pitch: {
        title: 'Unified Hub',
        why: 'Reason explanation.',
        what_i_would_build: 'Build explanation.',
        demo_idea: 'Demo explanation.',
      },
      not_verified: ['Auth portal not checked'],
    })
  );

  // Two-pass LLM mock: Pass A attempt 1 returns malformed JSON -> retry succeeds with hallucinated WhatsApp + bogus URL -> Pass B / Verifier drops them!
  let gatewayCalls = 0;
  const mockGateway = {
    completeWithGracefulFallback: async () => {
      gatewayCalls += 1;
      if (gatewayCalls === 1) {
        return { isFallback: false, content: '{ not valid json' };
      }
      return {
        isFallback: false,
        content: JSON.stringify({
          site_type: 'university/school',
          summary: 'Demo University serves HTTPS cleanly across pages, yet hosts PG admissions on Vercel and exposes raw library ports.',
          strengths: ['Primary site runs on HTTPS cleanly.'],
          findings: [
            {
              id: 'missing_whatsapp',
              category: 'Conversion',
              severity: 'high',
              title: 'No WhatsApp CTA button',
              evidence: [{ url: 'https://demo-uni.edu.ng/', value_or_snippet: 'Zero WhatsApp CTA' }],
              why_it_matters: 'Generic conversion reasoning.',
              suggested_fix: 'Add WhatsApp link.',
              effort: 'S',
              confidence: 'observed',
            },
            {
              id: 'invented_url_claim',
              category: 'SEO',
              severity: 'medium',
              title: 'Made up URL defect',
              evidence: [{ url: 'https://hallucinated-never-crawled.example/nope', value_or_snippet: 'fake snippet' }],
              why_it_matters: 'Should be dropped by code verifier.',
              suggested_fix: 'Fix nonexistent page.',
              effort: 'S',
              confidence: 'observed',
            },
            {
              id: 'vercel_flow',
              category: 'Trust',
              severity: 'high',
              title: 'PG Application hosted on apply-pg.vercel.app',
              evidence: [{ url: 'https://apply-pg.vercel.app/register', value_or_snippet: 'Postgraduate Application' }],
              why_it_matters: 'Hosting official admissions on a free Vercel domain risks institutional trust.',
              suggested_fix: 'Move onto apply.demo-uni.edu.ng subdomain.',
              effort: 'S',
              confidence: 'observed',
            },
          ],
          best_first_pitch: {
            title: 'Unified Admissions & Fees Hub',
            why: 'Stops portal fragmentation and fixes trust.',
            what_i_would_build: 'Custom-domain PG gateway and unified fees calculator.',
            demo_idea: 'Interactive 1-page unified fees and PG gateway mockup.',
          },
          not_verified: ['Behind-login student portal pages were not tested.'],
        }),
      };
    },
  };

  const verifiedRes = await analyzeAndVerifySiteEvidence(evidence, { gateway: mockGateway, skipLlm: false });
  assert.equal(verifiedRes.llmUsed, true);
  assert.ok(verifiedRes.verifierDroppedCount >= 2);
  assert.equal(verifiedRes.report.findings.some((f) => /whatsapp/i.test(f.title)), false);
  assert.equal(
    verifiedRes.report.findings.some((f) => f.evidence.some((e) => e.url.includes('hallucinated-never-crawled'))),
    false
  );
  assert.ok(verifiedRes.report.findings.some((f) => /vercel/i.test(f.title)));
  assert.ok(verifiedRes.report.findings.some((f) => /8443/.test(JSON.stringify(f.evidence))));
});

test('4. Lead & Job verifier scores legitimate companies vs scam red flags ("heuristic, not proof") and computes Need x Fit x Trust', async () => {
  const cleanBiz = await verifyLeadOrJob({
    leadType: 'business',
    businessName: 'Clinique Espoir',
    websiteUrl: 'https://clinique-espoir.bj',
    country: 'Benin',
    skipDnsLookup: true,
    fetchImpl: async (url) => {
      if (url.includes('rdap.org')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            events: [{ eventAction: 'registration', eventDate: '2020-03-10T00:00:00Z' }],
          }),
        };
      }
      return { ok: false, status: 404 };
    },
    evidence: {
      basics: {
        dnsResolved: true,
        reachable: true,
        title: 'Clinique Espoir Cotonou',
        copyrightYears: [2026],
        pagesCrawled: [{ url: 'https://clinique-espoir.bj', title: 'Clinique Espoir' }],
      },
      security: { isHttps: true },
      freshness: { datesFound: [{ year: 2026 }] },
      conversionAndContact: {
        contactPageUrl: 'https://clinique-espoir.bj/contact',
        publicPhones: [{ value: '+229 21 00 11 22' }],
        publicEmails: [{ value: 'contact@clinique-espoir.bj' }],
        physicalAddresses: [{ value: 'Quartier Haie Vive, Cotonou, Benin' }],
        registrationIds: [{ value: 'RCCM RB/COT/20 B 1234' }],
      },
      language: { isBeninTarget: true, detectedLanguages: ['fr'], missingFrenchForBenin: false },
    },
  });

  assert.equal(cleanBiz.verification.trustLabel, 'heuristic, not proof');
  assert.equal(cleanBiz.verification.trustScore, 100);
  assert.equal(cleanBiz.verification.fitSignals.likelyCurrency, 'XOF');
  assert.ok(cleanBiz.scores.composite > 0);

  const scamJob = await verifyLeadOrJob({
    leadType: 'job',
    businessName: 'Apex Global Tech',
    websiteUrl: '',
    country: 'Nigeria',
    contactEmail: 'hr.apexglobal99@gmail.com',
    contactChannel: 'WhatsApp only',
    jobPostText:
      'Urgently hiring! Apply within 24 hours! Pay a registration fee of ₦5,000 before interview to earn ₦500,000 per week guaranteed via WhatsApp only.',
    skipDnsLookup: true,
    skipRdapLookup: true,
  });

  assert.ok(scamJob.verification.trustScore <= 15);
  assert.ok(scamJob.verification.scamFlags.some((f) => f.id === 'upfront_fee_requested'));
  assert.ok(scamJob.verification.scamFlags.some((f) => f.id === 'free_webmail_company_role'));
  assert.ok(scamJob.verification.scamFlags.some((f) => f.id === 'unrealistic_pay_promise'));
  assert.ok(scamJob.verification.scamFlags.some((f) => f.id === 'artificial_urgency_pressure'));
  assert.ok(scamJob.verification.scamFlags.some((f) => f.id === 'missing_company_website'));
});

test('5. HTTP API 24h audit caching, Re-run bypass, Lead Verify & Manual Score Override + Reset Registry cleanup', async () => {
  assert.ok(CS_USER_SCOPED_MODELS.some((m) => m.key === 'CsSiteAuditCache'));

  // Run first deterministic audit persisted to CsSiteAuditCache (using mocked fetch internally via auditBusinessWebsite, then verify HTTP cache hit + rerun)
  let fetchCalls = 0;
  const mockSite = async (u) => {
    fetchCalls += 1;
    if (u.endsWith('/robots.txt') || u.endsWith('/sitemap.xml')) {
      return { ok: false, status: 404, headers: new Map(), text: async () => '' };
    }
    return {
      ok: true,
      status: 200,
      url: 'https://benin-artisan.example.bj/',
      headers: new Map([['content-type', 'text/html']]),
      text: async () =>
        '<html lang="en"><head><title>Benin Shop</title></head><body><h1>Products</h1><p>Order today in Cotonou Benin.</p></body></html>',
    };
  };

  const firstRun = await auditBusinessWebsite('https://benin-artisan.example.bj/', {
    userId: testUser._id,
    businessName: 'Benin Shop',
    country: 'Benin',
    fetchImpl: mockSite,
    skipDnsLookup: true,
    skipLlm: true,
    skipRdapLookup: true,
  });
  assert.equal(firstRun.cached, false);
  assert.ok(firstRun.report.findings.some((f) => f.id === 'missing_french_benin'));
  const callsAfterFirst = fetchCalls;

  // Second call within 24h returns cached without touching network
  const secondRun = await auditBusinessWebsite('https://benin-artisan.example.bj/', {
    userId: testUser._id,
    businessName: 'Benin Shop',
    country: 'Benin',
    fetchImpl: mockSite,
    skipDnsLookup: true,
    skipLlm: true,
    skipRdapLookup: true,
  });
  assert.equal(secondRun.cached, true);
  assert.equal(fetchCalls, callsAfterFirst);

  // forceRerun bypasses 24h cache cleanly
  const rerunRes = await auditBusinessWebsite('https://benin-artisan.example.bj/', {
    userId: testUser._id,
    businessName: 'Benin Shop',
    country: 'Benin',
    forceRerun: true,
    fetchImpl: mockSite,
    skipDnsLookup: true,
    skipLlm: true,
    skipRdapLookup: true,
  });
  assert.equal(rerunRes.cached, false);
  assert.ok(fetchCalls > callsAfterFirst);

  // Save job lead + verify manual score override via HTTP API
  const verifyRes = await fetch(`${baseUrl}/cs-mentor/opportunities-hub/verify-lead`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
    body: JSON.stringify({
      leadType: 'job',
      businessName: 'Benin Merchant',
      country: 'Benin',
      contactEmail: 'jobs@gmail.com',
      jobPostText: 'Pay registration fee now urgent limited slots!',
      auditSiteIfUrlPresent: false,
    }),
  });
  assert.equal(verifyRes.status, 200);
  const verifiedPayload = (await verifyRes.json()).data;
  assert.equal(verifiedPayload.verification.trustLabel, 'heuristic, not proof');

  const saveLeadRes = await fetch(`${baseUrl}/cs-mentor/opportunities-hub/leads`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
    body: JSON.stringify({
      source: 'job_post',
      leadType: 'job',
      businessName: 'Benin Merchant',
      country: 'Benin',
      verification: verifiedPayload.verification,
      scores: verifiedPayload.scores,
    }),
  });
  assert.equal(saveLeadRes.status, 201);
  const leadId = (await saveLeadRes.json()).data.lead._id;

  const overrideRes = await fetch(`${baseUrl}/cs-mentor/opportunities-hub/leads/${leadId}/score-override`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
    body: JSON.stringify({ manualOverride: 88, overrideReason: 'Verified personally with founder' }),
  });
  assert.equal(overrideRes.status, 200);
  const overriddenLead = (await overrideRes.json()).data.lead;
  assert.equal(overriddenLead.scores.manualOverride, 88);
  assert.equal(overriddenLead.scores.effectiveScore, 88);

  // Module reset wipes BOTH CsOpportunityLead and CsSiteAuditCache completely
  await MODULE_REGISTRY.cs.reset(testUser._id);
  assert.equal(await CsOpportunityLead.countDocuments({ userId: testUser._id }), 0);
  assert.equal(await CsSiteAuditCache.countDocuments({ userId: testUser._id }), 0);
});
