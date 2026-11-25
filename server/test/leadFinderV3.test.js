import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { connectDB } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import app from '../src/app.js';
import { User } from '../src/models/User.js';
import { CsOpportunityLead } from '../src/models/CsOpportunityLead.js';
import { CsOpportunityProfile } from '../src/models/CsOpportunityProfile.js';
import { CsLeadSourceCache } from '../src/models/CsLeadSourceCache.js';
import { MODULE_REGISTRY, CS_USER_SCOPED_MODELS } from '../src/config/modules.js';
import {
  buildOverpassBboxQuery,
  queryOverpassWithResilience,
  clearInMemoryOsmCacheForTests,
  OSM_ATTRIBUTION,
} from '../src/services/overpassClient.service.js';
import { fetchOsmOverpassLeads } from '../src/services/leadAdapters/osmOverpass.adapter.js';
import {
  fetchRemotiveLeads,
  clearRemotiveCacheAndLimitsForTests,
  REMOTIVE_ATTRIBUTION,
} from '../src/services/leadAdapters/remotive.adapter.js';
import {
  fetchRemoteOkLeads,
  clearRemoteOkCacheForTests,
  REMOTEOK_ATTRIBUTION,
} from '../src/services/leadAdapters/remoteOk.adapter.js';
import {
  fetchJobicyLeads,
  clearJobicyCacheForTests,
  JOBICY_ATTRIBUTION,
} from '../src/services/leadAdapters/jobicy.adapter.js';
import {
  parseHnHiringComment,
  fetchHnWhoIsHiringLeads,
  clearHnCacheForTests,
} from '../src/services/leadAdapters/hnWhoIsHiring.adapter.js';
import { parseLeadsCsv, leadsToCsv, leadsToMarkdown } from '../src/services/leadAdapters/manualCsv.adapter.js';
import { commonLeadSchema } from '../src/services/leadAdapters/leadSchema.js';
import { verifyLeadOrJob } from '../src/services/leadVerifier.service.js';
import {
  generateOffersForLead,
  generateLeadOutreachDrafts,
  resolveCurrencyForCountry,
} from '../src/services/leadOfferGenerator.service.js';

let server;
let baseUrl;
let testUser;
let authToken;

before(async () => {
  await connectDB();
  testUser = await User.create({
    email: `lead-finder-v3-${Date.now()}@roomzero.local`,
    password: 'HashedPassword123!',
    name: 'Lead Finder V3 User',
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
  await CsLeadSourceCache.deleteMany({ cacheKey: /test_|cotonou_bj:all|lagos_ng:all/ }).catch(() => {});
  clearInMemoryOsmCacheForTests();
  clearRemotiveCacheAndLimitsForTests();
  clearRemoteOkCacheForTests();
  clearJobicyCacheForTests();
  clearHnCacheForTests();
  await mongoose.disconnect().catch(() => {});
});

test('1. Overpass client handles 502, 503, 429 (Retry-After), timeout, and HTTP 200 error body with exponential backoff & mirror failover', async () => {
  clearInMemoryOsmCacheForTests();
  await CsLeadSourceCache.deleteMany({ source: 'osm_overpass' });

  const waits = [];
  const callHistory = [];
  let ep1Attempt = 0;
  let ep2Attempt = 0;

  const mockFetch = async (url) => {
    callHistory.push(url);
    if (url.includes('ep1.example')) {
      ep1Attempt += 1;
      if (ep1Attempt === 1) return { ok: false, status: 502, headers: new Map(), text: async () => 'Bad Gateway' };
      if (ep1Attempt === 2) {
        return {
          ok: false,
          status: 429,
          headers: { get: (k) => (k.toLowerCase() === 'retry-after' ? '5' : null) },
          text: async () => 'Rate limited',
        };
      }
      // Attempt 3: HTTP 200 whose body is an Overpass runtime error
      return {
        ok: true,
        status: 200,
        headers: new Map(),
        text: async () => JSON.stringify({ version: 0.6, remark: 'runtime error: Query timed out in dispatcher', elements: [] }),
      };
    }

    if (url.includes('ep2.example')) {
      ep2Attempt += 1;
      if (ep2Attempt === 1) return { ok: false, status: 503, headers: new Map(), text: async () => 'Unavailable' };
      if (ep2Attempt === 2) {
        const err = new Error('The operation was aborted');
        err.name = 'AbortError';
        throw err;
      }
      return {
        ok: true,
        status: 200,
        headers: new Map(),
        text: async () =>
          JSON.stringify({
            elements: [
              { type: 'node', id: 101, tags: { name: 'Pharmacie Centrale', amenity: 'pharmacy' } },
              { type: 'way', id: 102, tags: { name: 'Hotel Cotonou', tourism: 'hotel', website: 'https://hotelcotonou.bj' } },
            ],
          }),
      };
    }
    throw new Error('Unexpected endpoint');
  };

  const result = await queryOverpassWithResilience({
    cityId: 'cotonou_bj',
    category: 'pharmacy',
    endpoints: ['https://ep1.example/interpreter', 'https://ep2.example/interpreter'],
    fetchImpl: mockFetch,
    sleepImpl: async (ms) => {
      waits.push(ms);
    },
    skipCache: true,
  });

  assert.equal(result.state, 'ok');
  assert.equal(result.endpointUsed, 'https://ep2.example/interpreter');
  assert.equal(result.attribution, OSM_ATTRIBUTION);
  assert.equal(result.leads.length, 2);
  // First 3 attempts on ep1 (waits: 1000, Retry-After 5000, 4000), then ep2 fails 503 (1000) & Abort timeout (2000), succeeds on ep2 attempt 3
  assert.deepEqual(waits, [1000, 5000, 4000, 1000, 2000]);

  const bboxQuery = buildOverpassBboxQuery({ lat: 6.37, lng: 2.39, bbox: [6.34, 2.34, 6.41, 2.475] }, 'all', 100);
  assert.ok(bboxQuery.includes('[out:json][timeout:25][bbox:6.34,2.34,6.41,2.475]'));
  assert.ok(bboxQuery.includes('out center tags 100'));
});

test('2. Overpass 24h persistent cache + stale fallback when every mirror fails + keeps no-website leads', async () => {
  clearInMemoryOsmCacheForTests();
  await CsLeadSourceCache.deleteMany({ source: 'osm_overpass' });

  // Populate live cache via adapter (one business WITH site, one WITH NO site)
  const liveFetch = async () => ({
    ok: true,
    status: 200,
    headers: new Map(),
    text: async () =>
      JSON.stringify({
        elements: [
          { type: 'node', id: 201, tags: { name: 'Atelier Couture Akpakpa', shop: 'clothes' } },
          { type: 'way', id: 202, tags: { name: 'Clinique Benin', amenity: 'clinic', website: 'cliniquebenin.bj' } },
        ],
      }),
  });

  const adapterRes = await fetchOsmOverpassLeads({
    cityId: 'cotonou_bj',
    category: 'shop',
    endpoints: ['https://ep-cache.example/interpreter'],
    fetchImpl: liveFetch,
    sleepImpl: async () => {},
    skipCache: true,
  });
  assert.equal(adapterRes.leads.length, 2);
  const noWebLead = adapterRes.leads.find((l) => l.organisation === 'Atelier Couture Akpakpa');
  assert.equal(noWebLead.has_website, false);
  assert.ok(/No web presence/i.test(noWebLead.role_or_need));
  assert.equal(commonLeadSchema.safeParse(noWebLead).success, true);

  // Force expired DB cache timestamp, then fail ALL live mirrors -> expect stale_cached fallback with age label!
  await CsLeadSourceCache.updateOne(
    { source: 'osm_overpass', cacheKey: 'cotonou_bj:shop' },
    { $set: { fetchedAt: new Date(Date.now() - 3 * 3600 * 1000), expiresAt: new Date(Date.now() - 1000) } }
  );
  clearInMemoryOsmCacheForTests();

  const totalOutageRes = await queryOverpassWithResilience({
    cityId: 'cotonou_bj',
    category: 'shop',
    endpoints: ['https://down1.example/interpreter', 'https://down2.example/interpreter'],
    fetchImpl: async () => ({ ok: false, status: 502, headers: new Map(), text: async () => '502' }),
    sleepImpl: async () => {},
  });

  assert.equal(totalOutageRes.state, 'stale_cached');
  assert.equal(totalOutageRes.staleCache, true);
  assert.equal(totalOutageRes.leads.length, 2);
  assert.ok(/3h ago/i.test(totalOutageRes.unavailableReason));
});

test('3. Remotive strict rate limiter (4/day & 2/min), Remote OK, Jobicy, HN WhoIsHiring (strips PII), and CSV import/export', async () => {
  clearRemotiveCacheAndLimitsForTests();
  clearRemoteOkCacheForTests();
  clearJobicyCacheForTests();
  clearHnCacheForTests();
  await CsLeadSourceCache.deleteMany({ source: { $in: ['remotive', 'remoteok', 'jobicy', 'hn_whoishiring'] } });

  // Remotive rate limit test: 2 requests per min limit blocks 3rd call within same minute; 4/day limit blocks 5th
  let remotiveFetches = 0;
  const mockRemotiveFetch = async () => {
    remotiveFetches += 1;
    return {
      ok: true,
      json: async () => ({
        jobs: [
          {
            id: 5001,
            title: 'Senior Full-Stack Engineer (MERN)',
            company_name: 'Acme Cloud Systems',
            job_type: 'contract',
            candidate_required_location: 'Worldwide / Africa friendly',
            url: 'https://remotive.com/remote-jobs/software-dev/acme-mern-5001',
            publication_date: '2026-11-24T12:00:00',
            tags: ['react', 'node.js', 'mongodb'],
            description: 'Build REST APIs and Stripe payment flows.',
          },
        ],
      }),
    };
  };

  const t0 = Date.now();
  const r1 = await fetchRemotiveLeads({ fetchImpl: mockRemotiveFetch, skipCache: true, nowMs: t0 });
  assert.equal(r1.state, 'ok');
  assert.equal(r1.leads[0].raw_source_attribution, REMOTIVE_ATTRIBUTION);

  const r2 = await fetchRemotiveLeads({ fetchImpl: mockRemotiveFetch, skipCache: true, nowMs: t0 + 10000 });
  assert.equal(r2.state, 'ok');
  assert.equal(remotiveFetches, 2);

  // 3rd request within 1 minute MUST NOT call fetchImpl!
  const r3 = await fetchRemotiveLeads({ fetchImpl: mockRemotiveFetch, skipCache: true, nowMs: t0 + 20000 });
  assert.equal(r3.rateLimited, true);
  assert.equal(remotiveFetches, 2);
  assert.equal(r3.leads.length, 1);

  // Advance >2 minutes for 3rd and 4th daily calls, then 5th call in 24h is blocked!
  await fetchRemotiveLeads({ fetchImpl: mockRemotiveFetch, skipCache: true, nowMs: t0 + 120000 });
  await fetchRemotiveLeads({ fetchImpl: mockRemotiveFetch, skipCache: true, nowMs: t0 + 240000 });
  assert.equal(remotiveFetches, 4);

  const r5 = await fetchRemotiveLeads({ fetchImpl: mockRemotiveFetch, skipCache: true, nowMs: t0 + 360000 });
  assert.equal(r5.rateLimited, true);
  assert.equal(remotiveFetches, 4);

  // Remote OK skips index-0 legal row and includes link-back + attribution
  const rokRes = await fetchRemoteOkLeads({
    skipCache: true,
    fetchImpl: async () => ({
      ok: true,
      json: async () => [
        { legal: 'Link back to Remote OK required' },
        {
          id: '991',
          company: 'PayFlow Studio',
          position: 'React + Express Engineer',
          location: 'Remote Worldwide',
          url: 'https://remoteok.com/remote-jobs/payflow-991',
          tags: ['react', 'express'],
          description: '<p>REST APIs and auth</p>',
        },
      ],
    }),
  });
  assert.equal(rokRes.leads.length, 1);
  assert.equal(rokRes.leads[0].raw_source_attribution, REMOTEOK_ATTRIBUTION);
  assert.equal(rokRes.leads[0].url, 'https://remoteok.com/remote-jobs/payflow-991');

  // Jobicy feed adapter
  const jobicyRes = await fetchJobicyLeads({
    skipCache: true,
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({
        jobs: [
          {
            id: 771,
            companyName: 'Global Logistics API',
            jobTitle: 'Backend Node.js Developer',
            jobGeo: 'Anywhere',
            jobType: 'Contract',
            url: 'https://jobicy.com/jobs/771',
            pubDate: '2026-11-24',
            jobExcerpt: 'MongoDB & payment webhooks.',
          },
        ],
      }),
    }),
  });
  assert.equal(jobicyRes.leads.length, 1);
  assert.equal(jobicyRes.leads[0].raw_source_attribution, JOBICY_ATTRIBUTION);

  // Hacker News Who Is Hiring strips username (`by`), personal emails, Telegram & social handles!
  const hnItem = {
    id: 41234567,
    by: 'secret_recruiter_handle',
    time: 1763900000,
    text: 'OrbitPay | Full-Stack Engineer | REMOTE (Global) | React, Node.js, PostgreSQL | https://orbitpay.example.com/careers<p>Contact john.doe@gmail.com or https://linkedin.com/in/johndoe or @john_tg</p>',
  };
  const hnLead = parseHnHiringComment(hnItem);
  assert.ok(hnLead);
  assert.equal(hnLead.organisation, 'OrbitPay');
  assert.ok(!hnLead.description.includes('secret_recruiter_handle'));
  assert.ok(!hnLead.description.includes('john.doe@gmail.com'));
  assert.ok(!hnLead.description.includes('linkedin.com/in/johndoe'));
  assert.ok(!hnLead.description.includes('@john_tg'));
  assert.equal(hnLead.url, 'https://orbitpay.example.com/careers');

  // HN full fetch flow
  const hnFetchRes = await fetchHnWhoIsHiringLeads({
    skipCache: true,
    fetchImpl: async (u) => {
      if (u.includes('whoishiring.json')) return { ok: true, json: async () => ({ submitted: [88001] }) };
      if (u.includes('88001.json')) return { ok: true, json: async () => ({ id: 88001, title: 'Ask HN: Who is hiring? (November 2026)', kids: [41234567] }) };
      return { ok: true, json: async () => hnItem };
    },
  });
  assert.equal(hnFetchRes.leads.length, 1);

  // CSV Import & Export
  const csvSample = [
    'organisation,role_or_need,country,city,language,url,public_email,description',
    '"Clinique Sante",Online booking portal,Benin,Cotonou,FR,https://cliniquesante.bj,info@cliniquesante.bj,"Needs mobile portal; contact alice.personal@gmail.com"',
  ].join('\n');
  const parsedCsv = parseLeadsCsv(csvSample);
  assert.equal(parsedCsv.length, 1);
  assert.equal(parsedCsv[0].language, 'FR');
  assert.equal(parsedCsv[0].public_email, 'info@cliniquesante.bj');
  assert.ok(!parsedCsv[0].description.includes('alice.personal@gmail.com'));
  assert.ok(leadsToCsv(parsedCsv).includes('Clinique Sante'));
  assert.ok(leadsToMarkdown(parsedCsv).includes('| Clinique Sante |'));
});

test('4. Scam cheque/money-mule flag, Target Profile skill restriction, USD/NGN/XOF pricing, and EN/FR vouvoiement drafts', async () => {
  const muleRes = await verifyLeadOrJob({
    leadType: 'job',
    businessName: 'FastPay Escrow',
    jobPostText: 'Urgent hiring! You will receive client payments into your personal bank and cash a cheque weekly.',
    statedPay: '$5,000 weekly guaranteed',
    skipDnsLookup: true,
    skipRdapLookup: true,
  });
  assert.equal(muleRes.verification.trustLabel, 'heuristic, not proof');
  assert.ok(muleRes.verification.scamFlags.some((f) => f.id === 'money_mule_or_cheque_forwarding'));
  assert.ok(muleRes.scores.effectiveScore <= 40);

  // Currency resolution strictness
  assert.equal(resolveCurrencyForCountry('Nigeria'), 'NGN');
  assert.equal(resolveCurrencyForCountry('Benin'), 'XOF');
  assert.equal(resolveCurrencyForCountry('United Kingdom'), 'USD');

  // Strict Target Profile constraint: remove 'React' and 'Payment integration' -> offers NEVER claim them!
  const restrictedProfile = {
    skills: ['Node.js/Express', 'REST APIs'],
    countriesAndRegions: ['Global Remote', 'Benin'],
    languages: ['EN', 'FR'],
    contractOrFreelanceOnly: true,
    remoteFriendlyForWestAfrica: true,
  };
  const jobOffers = generateOffersForLead({
    lead: {
      organisation: 'London SaaS Co',
      role_or_need: 'Full-Stack Developer (React + Node.js APIs + Stripe Payments)',
      country: 'United Kingdom',
      url: 'https://remotive.com/remote-jobs/london-saas',
      evidence: [{ url: 'https://remotive.com/remote-jobs/london-saas', snippet: 'Node.js APIs & Stripe' }],
    },
    targetProfile: restrictedProfile,
  });

  assert.ok(jobOffers.length >= 1);
  assert.equal(jobOffers[0].currency, 'USD');
  const claimedCopy = jobOffers.map((o) => `${o.title} ${o.why} ${o.firstStep}`).join(' ');
  assert.ok(claimedCopy.includes('Node.js/Express') || claimedCopy.includes('REST APIs'));
  assert.equal(/\b(React|Payment integration|MongoDB)\b/i.test(claimedCopy), false);

  const drafts = await generateLeadOutreachDrafts({
    lead: {
      organisation: 'Cabinet Medical Cotonou',
      country: 'Benin',
      city: 'Cotonou',
      url: 'https://cabinet.bj',
      evidence: [{ url: 'https://cabinet.bj', snippet: 'No WhatsApp click-to-chat CTA detected' }],
    },
    offers: jobOffers,
    targetProfile: restrictedProfile,
    skipLlm: true,
  });
  assert.ok(/Hello Cabinet Medical Cotonou/i.test(drafts.outreachDraftEn));
  assert.ok(/vous/i.test(drafts.outreachDraftFr) && /Bonjour l'équipe Cabinet Medical Cotonou/.test(drafts.outreachDraftFr));
});

test('5. HTTP API: Target Profile CRUD, CSV import, Pipeline status transitions, and CsOpportunityProfile Reset cleanup', async () => {
  assert.ok(CS_USER_SCOPED_MODELS.some((m) => m.key === 'CsOpportunityProfile'));

  // PATCH Target Profile & Rate Card with manual FX note
  const patchProf = await fetch(`${baseUrl}/cs-mentor/opportunities-hub/profile`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${authToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      skills: ['MERN stack', 'Node.js/Express'],
      contractOrFreelanceOnly: true,
      manualFxNote: 'User manual reference: $1 ≈ 610 FCFA',
    }),
  });
  assert.equal(patchProf.status, 200);
  const profJson = await patchProf.json();
  assert.deepEqual(profJson.data.profile.skills, ['MERN stack', 'Node.js/Express']);
  assert.equal(profJson.data.profile.manualFxNote, 'User manual reference: $1 ≈ 610 FCFA');

  // POST CSV import
  const csvRes = await fetch(`${baseUrl}/cs-mentor/opportunities-hub/leads/import-csv`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${authToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      csvText: 'organisation,role_or_need,country,city,language,url\nHorizon Logistics,Order tracker portal,United States,Austin,EN,https://horizon-log.example',
    }),
  });
  assert.equal(csvRes.status, 201);
  const csvData = await csvRes.json();
  const leadId = csvData.data.leads[0]._id;
  assert.equal(csvData.data.leads[0].offers[0].currency, 'USD');

  // PATCH Pipeline status New -> Contacted -> Replied + notes + followUpDate
  const patchLead = await fetch(`${baseUrl}/cs-mentor/opportunities-hub/leads/${leadId}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${authToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      status: 'contacted',
      notes: 'Sent manual email via company contact form.',
      followUpDate: '2026-12-02',
    }),
  });
  assert.equal(patchLead.status, 200);
  const patchedLead = await patchLead.json();
  assert.equal(patchedLead.data.lead.status, 'contacted');
  assert.equal(patchedLead.data.lead.notes, 'Sent manual email via company contact form.');

  // Generate Offers & Bilingual Drafts on saved lead
  const draftRes = await fetch(`${baseUrl}/cs-mentor/opportunities-hub/leads/${leadId}/generate-drafts`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${authToken}` },
  });
  assert.equal(draftRes.status, 200);
  const draftJson = await draftRes.json();
  assert.ok(draftJson.data.lead.outreachDraftEn.includes('Horizon Logistics'));
  assert.ok(
    draftJson.data.lead.outreachDraftFr.includes('Horizon Logistics') &&
      /\b(vous|votre|vos)\b/i.test(draftJson.data.lead.outreachDraftFr) &&
      /bonjour|madame/i.test(draftJson.data.lead.outreachDraftFr)
  );

  // Danger Zone Reset removes both CsOpportunityLead and CsOpportunityProfile cleanly
  await MODULE_REGISTRY.cs.reset(testUser._id);
  assert.equal(await CsOpportunityLead.countDocuments({ userId: testUser._id }), 0);
  assert.equal(await CsOpportunityProfile.countDocuments({ userId: testUser._id }), 0);
});
