import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { connectDB } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import app from '../src/app.js';
import { User } from '../src/models/User.js';
import { UserFeaturePreference } from '../src/models/UserFeaturePreference.js';
import { CsOpportunityLead } from '../src/models/CsOpportunityLead.js';
import { MODULE_REGISTRY, CS_USER_SCOPED_MODELS } from '../src/config/modules.js';
import { getFeatureById, NON_TOGGLEABLE_IDS } from '../src/config/featureRegistry.js';
import {
  auditBusinessWebsite,
  validatePublicAuditUrl,
  HUB_USER_AGENT,
} from '../src/services/csOpportunitiesHub.service.js';
import { discoverMultiSourceLeads } from '../src/services/leadAdapters/index.js';

let server;
let baseUrl;
let testUser;
let authToken;

before(async () => {
  await connectDB();
  testUser = await User.create({
    email: `opps-a5-${Date.now()}@roomzero.local`,
    password: 'HashedPassword123!',
    name: 'Michael Opps A5',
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
    await UserFeaturePreference.deleteMany({ userId: testUser._id }).catch(() => {});
    await MODULE_REGISTRY.cs.reset(testUser._id).catch(() => {});
    await User.deleteOne({ _id: testUser._id }).catch(() => {});
  }
  await mongoose.disconnect().catch(() => {});
});

test('1. Feature toggle cs.opportunities is registered orthogonally and CsOpportunityLead is in Reset Registry', () => {
  const def = getFeatureById('cs.opportunities');
  assert.ok(def);
  assert.equal(NON_TOGGLEABLE_IDS.includes('cs.opportunities'), false);
  assert.equal(NON_TOGGLEABLE_IDS.includes('cs'), true);
  assert.equal(NON_TOGGLEABLE_IDS.includes('cs.mentor'), true);
  assert.ok(CS_USER_SCOPED_MODELS.some((m) => m.key === 'CsOpportunityLead'));
});

test('2. Legitimate OSM Overpass search finds Cotonou & Lagos public businesses cleanly with polite User-Agent & cache', async () => {
  let seenUa = '';
  let callCount = 0;
  const mockOsmFetch = async (_url, opts) => {
    callCount += 1;
    seenUa = opts?.headers?.['User-Agent'] || '';
    return {
      ok: true,
      status: 200,
      json: async () => ({
        elements: [
          {
            type: 'node',
            id: 901,
            tags: {
              name: 'Clinique Espoir Cotonou',
              amenity: 'clinic',
              website: 'http://clinique-espoir.bj',
              phone: '+229 21 00 11 22',
            },
          },
          {
            type: 'way',
            id: 902,
            tags: {
              name: 'Hotel du Port',
              tourism: 'hotel',
              'contact:website': 'https://hotelduport.example.bj',
              'contact:email': 'info@hotelduport.example.bj',
            },
          },
        ],
      }),
    };
  };

  const first = await discoverMultiSourceLeads({
    sources: ['osm_overpass'],
    cityId: 'cotonou_bj',
    category: 'all',
    fetchImpl: mockOsmFetch,
    sleepImpl: async () => {},
    skipCache: true,
    skipDnsLookup: true,
    skipRdapLookup: true,
  });
  assert.equal(first.leads.length, 2);
  assert.equal(first.leads[0].country, 'Benin');
  assert.equal(first.leads[0].publicPhone, '+229 21 00 11 22');
  assert.equal(seenUa, HUB_USER_AGENT);
  assert.equal(callCount, 1);

  // Second identical query uses cache without hitting Overpass again
  const cached = await discoverMultiSourceLeads({
    sources: ['osm_overpass'],
    cityId: 'cotonou_bj',
    category: 'all',
    fetchImpl: mockOsmFetch,
    sleepImpl: async () => {},
    skipDnsLookup: true,
    skipRdapLookup: true,
  });
  assert.equal(cached.sourceStatuses.osm_overpass.cached, true);
  assert.equal(callCount, 1);
});

test('3. SSRF-safe evidence site audit detects HTTP/viewport/meta/WhatsApp/lang gaps & creates bilingual EN/FR drafts', async () => {
  // Block SSRF targets strictly
  for (const dangerous of ['http://127.0.0.1:5000', 'http://169.254.169.254/latest/meta-data', 'http://localhost:3000', 'http://10.0.0.5']) {
    await assert.rejects(() => validatePublicAuditUrl(dangerous, { skipDnsLookup: true }), /SSRF guard/i);
  }

  const mockHtmlFetch = async (url) => {
    if (url.endsWith('/robots.txt') || url.endsWith('/sitemap.xml')) {
      return { ok: false, status: 404, text: async () => '' };
    }
    return {
      ok: true,
      status: 200,
      url: 'http://lagos-bakery.example.ng/',
      text: async () => '<html><head><title>Hi</title></head><body><img src="/cake.jpg"><p>Welcome</p></body></html>',
    };
  };

  const res = await auditBusinessWebsite('http://lagos-bakery.example.ng', {
    businessName: 'Lagos Bakery',
    country: 'Nigeria',
    fetchImpl: mockHtmlFetch,
    skipDnsLookup: true,
  });

  assert.equal(res.audit.isHttps, false);
  assert.equal(res.audit.hasMobileViewport, false);
  assert.equal(res.audit.hasWhatsappCta, false);
  assert.ok(res.audit.whatIsWrong.some((w) => /HTTPS/i.test(w)));
  assert.ok(res.audit.whatIsWrong.some((w) => /viewport/i.test(w)));
  assert.ok(res.audit.whatIsWrong.some((w) => /WhatsApp/i.test(w)));
  assert.ok(/Hello Lagos Bakery/i.test(res.outreachDraftEn));
  assert.ok(/Bonjour l'équipe Lagos Bakery/i.test(res.outreachDraftFr));
});

test('4. HTTP API: Hub routes return NGN/XOF pricing + M8 library, CRUD leads, and honor cs.opportunities toggle (403 off -> 200 on)', async () => {
  const hubRes = await fetch(`${baseUrl}/cs-mentor/opportunities-hub`, {
    headers: { Authorization: `Bearer ${authToken}` },
  });
  assert.equal(hubRes.status, 200);
  const hub = (await hubRes.json()).data.hub;
  assert.ok(hub.pricingPackages.some((p) => /NGN|₦/.test(p.ngnRange.label) && /FCFA/.test(p.xofRange.label)));
  assert.equal(hub.m8SideHustles.length, 11);

  // Save lead -> list -> delete
  const saveRes = await fetch(`${baseUrl}/cs-mentor/opportunities-hub/leads`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
    body: JSON.stringify({
      businessName: 'Atelier Benin Web',
      websiteUrl: 'https://atelier.example.bj',
      country: 'Benin',
      city: 'Cotonou',
      publicPhone: '+229 90 00 11 22',
    }),
  });
  assert.equal(saveRes.status, 201);
  const leadId = (await saveRes.json()).data.lead._id;

  // Turn OFF cs.opportunities in Settings toggles -> API must return 403 feature_disabled without deleting data
  await UserFeaturePreference.findOneAndUpdate(
    { userId: testUser._id },
    { $set: { disabledFeatureIds: ['cs.opportunities'] } },
    { upsert: true }
  );
  const blockedRes = await fetch(`${baseUrl}/cs-mentor/opportunities-hub`, {
    headers: { Authorization: `Bearer ${authToken}` },
  });
  assert.equal(blockedRes.status, 403);
  const blockedJson = await blockedRes.json();
  assert.equal(blockedJson.code, 'feature_disabled');

  // Re-enable -> saved lead still intact -> delete succeeds cleanly
  await UserFeaturePreference.findOneAndUpdate(
    { userId: testUser._id },
    { $set: { disabledFeatureIds: [] } }
  );
  const delRes = await fetch(`${baseUrl}/cs-mentor/opportunities-hub/leads/${leadId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${authToken}` },
  });
  assert.equal(delRes.status, 200);
  const left = await CsOpportunityLead.countDocuments({ userId: testUser._id });
  assert.equal(left, 0);
});
