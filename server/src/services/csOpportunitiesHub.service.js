import crypto from 'node:crypto';
import mongoose from 'mongoose';
import dns from 'dns/promises';
import { CsOpportunityLead } from '../models/CsOpportunityLead.js';
import { CsSiteAuditCache } from '../models/CsSiteAuditCache.js';
import { DEFAULT_PRICING_PACKAGES, PRICING_ESTIMATES_META } from '../config/csPricingTable.js';
import { evaluateAllM8SideHustles } from './csCareerNavigator.service.js';
import {
  HUB_USER_AGENT,
  isPrivateOrReservedIp,
  validatePublicUrl,
  validatePublicAuditUrl,
} from './auditFetcher.service.js';
import { collectSiteEvidence } from './siteEvidenceCollector.service.js';
import {
  analyzeAndVerifySiteEvidence,
  buildEvidenceGroundedBilingualDrafts,
  formatAuditReportMarkdown,
} from './siteAuditAnalyzer.service.js';
import { verifyLeadOrJob } from './leadVerifier.service.js';

export { HUB_USER_AGENT, isPrivateOrReservedIp, validatePublicUrl, validatePublicAuditUrl };

export const CITY_SEARCH_CENTERS = Object.freeze([
  { id: 'cotonou_bj', label: 'Cotonou, Benin', country: 'Benin', city: 'Cotonou', lat: 6.3703, lng: 2.3912, radiusM: 9000 },
  { id: 'porto_novo_bj', label: 'Porto-Novo, Benin', country: 'Benin', city: 'Porto-Novo', lat: 6.4969, lng: 2.6289, radiusM: 7000 },
  { id: 'calavi_bj', label: 'Abomey-Calavi, Benin', country: 'Benin', city: 'Abomey-Calavi', lat: 6.4485, lng: 2.3557, radiusM: 7000 },
  { id: 'lagos_ng', label: 'Lagos, Nigeria', country: 'Nigeria', city: 'Lagos', lat: 6.5244, lng: 3.3792, radiusM: 12000 },
  { id: 'abuja_ng', label: 'Abuja, Nigeria', country: 'Nigeria', city: 'Abuja', lat: 9.0765, lng: 7.3986, radiusM: 12000 },
  { id: 'ibadan_ng', label: 'Ibadan, Nigeria', country: 'Nigeria', city: 'Ibadan', lat: 7.3775, lng: 3.947, radiusM: 10000 },
  { id: 'ph_ng', label: 'Port Harcourt, Nigeria', country: 'Nigeria', city: 'Port Harcourt', lat: 4.8156, lng: 7.0498, radiusM: 10000 },
]);

const OSM_CACHE = new Map();
const OSM_CACHE_TTL_MS = 15 * 60 * 1000;
const AUDIT_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const LIVE_AUDIT_JOBS = new Map();

export function normalizeUrlForCache(rawUrl = '') {
  const clean = String(rawUrl || '').trim();
  const normalized = /^https?:\/\//i.test(clean) ? clean : `https://${clean}`;
  const u = new URL(normalized);
  u.hash = '';
  const pathPart = u.pathname === '/' ? '' : u.pathname.replace(/\/$/, '');
  return `${u.protocol.toLowerCase()}//${u.host.toLowerCase()}${pathPart}${u.search}`;
}

export function buildOverpassQueryForCity(citySpec, category = 'all') {
  const around = `(around:${citySpec.radiusM},${citySpec.lat},${citySpec.lng})`;
  const cat = String(category || 'all').toLowerCase();
  const catFilter =
    cat && cat !== 'all'
      ? `["${cat === 'hotel' || cat === 'restaurant' || cat === 'clinic' || cat === 'pharmacy' ? 'amenity' : 'shop'}"~"${cat}",i]`
      : '';
  return `
[out:json][timeout:18];
(
  node["name"]["website"]${catFilter}${around};
  way["name"]["website"]${catFilter}${around};
  node["name"]["contact:website"]${catFilter}${around};
  way["name"]["contact:website"]${catFilter}${around};
);
out center 25;
`.trim();
}

export async function searchOsmBusinesses({
  cityId = 'cotonou_bj',
  category = 'all',
  fetchImpl = fetch,
  skipCache = false,
} = {}) {
  const citySpec = CITY_SEARCH_CENTERS.find((c) => c.id === cityId) || CITY_SEARCH_CENTERS[0];
  const cacheKey = `${citySpec.id}:${String(category || 'all').toLowerCase()}`;
  const cached = !skipCache ? OSM_CACHE.get(cacheKey) : null;
  if (cached && Date.now() - cached.ts < OSM_CACHE_TTL_MS) {
    return {
      source: 'OpenStreetMap Overpass API (cached)',
      city: citySpec,
      cached: true,
      leads: cached.leads,
    };
  }

  const query = buildOverpassQueryForCity(citySpec, category);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 16000);
  let res;
  try {
    res = await fetchImpl('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        'User-Agent': HUB_USER_AGENT,
      },
      body: `data=${encodeURIComponent(query)}`,
      signal: ctrl.signal,
    });
  } catch (err) {
    clearTimeout(timer);
    return {
      source: 'OpenStreetMap Overpass API',
      city: citySpec,
      cached: false,
      unavailableReason: `Overpass API network timeout/error (${err?.message || 'unreachable'}). You can still add any public business website URL manually below.`,
      leads: [],
    };
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    return {
      source: 'OpenStreetMap Overpass API',
      city: citySpec,
      cached: false,
      unavailableReason: `Overpass API returned HTTP ${res.status}. Respecting public rate limit — add public business websites manually below or retry later.`,
      leads: [],
    };
  }

  const json = await res.json().catch(() => ({ elements: [] }));
  const elements = Array.isArray(json?.elements) ? json.elements : [];

  const seenUrls = new Set();
  const leads = [];
  for (const el of elements) {
    const tags = el?.tags || {};
    const businessName = String(tags.name || '').trim();
    const rawWeb = String(tags.website || tags['contact:website'] || '').trim();
    if (!businessName || !rawWeb) continue;
    const websiteUrl = /^https?:\/\//i.test(rawWeb) ? rawWeb : `https://${rawWeb}`;
    if (seenUrls.has(websiteUrl.toLowerCase())) continue;
    seenUrls.add(websiteUrl.toLowerCase());

    leads.push({
      externalOsmId: `${el.type || 'node'}:${el.id}`,
      businessName,
      category: String(tags.amenity || tags.shop || tags.office || tags.tourism || 'business'),
      country: citySpec.country,
      city: String(tags['addr:city'] || citySpec.city),
      websiteUrl,
      publicPhone: String(tags.phone || tags['contact:phone'] || tags['contact:whatsapp'] || '').trim(),
      publicEmail: String(tags.email || tags['contact:email'] || '').trim(),
      source: 'osm_overpass',
    });
    if (leads.length >= 20) break;
  }

  OSM_CACHE.set(cacheKey, { ts: Date.now(), leads });
  return {
    source: 'OpenStreetMap Overpass API (live public business tags)',
    city: citySpec,
    cached: false,
    leads,
  };
}

export function buildBilingualOutreachDrafts({
  businessName = 'your team',
  websiteUrl = '',
  whatIsWrong = [],
  whatToFix = [],
  packageTitle = 'Single-Page Fix Pack',
  ngnLabel = '₦45,000 – ₦120,000',
  xofLabel = '25,000 – 75,000 FCFA',
  country = 'Nigeria',
}) {
  const topIssues = (whatIsWrong.length ? whatIsWrong : ['general mobile & contact clarity checks']).slice(0, 3);
  const topFixes = (whatToFix.length ? whatToFix : ['clean responsive layout & clear navigation']).slice(0, 3);
  const priceText = country === 'Benin' ? `${xofLabel} (est.)` : `${ngnLabel} / ${xofLabel} (est.)`;

  const outreachDraftEn = [
    `Hello ${businessName} team,`,
    '',
    `I reviewed your public website (${websiteUrl}) and noticed a few concrete things you can improve quickly:`,
    ...topIssues.map((i) => `- ${i}`),
    '',
    `What I can build in a focused first sprint:`,
    ...topFixes.map((f) => `- ${f}`),
    '',
    `Estimated starter range for ${packageTitle}: ${priceText}. Happy to prepare a short prototype demo — if not a priority right now, no problem at all.`,
  ].join('\n');

  const outreachDraftFr = [
    `Bonjour l'équipe ${businessName},`,
    '',
    `En consultant votre site public (${websiteUrl}), j'ai relevé quelques points concrets à améliorer :`,
    ...topIssues.map((i) => `- ${i}`),
    '',
    `Ce que je peux réaliser dans une première intervention ciblée :`,
    ...topFixes.map((f) => `- ${f}`),
    '',
    `Estimation indicative pour ${packageTitle} : ${priceText}. N'hésitez pas à me dire si vous souhaitez voir une courte démonstration ; sinon, aucune obligation et excellente continuation.`,
  ].join('\n');

  return { outreachDraftEn, outreachDraftFr };
}

function buildCompactEvidenceSummary(evidence = {}) {
  return {
    pagesCrawledCount: (evidence?.basics?.pagesCrawled || []).length,
    pagesCrawled: (evidence?.basics?.pagesCrawled || []).map((p) => ({
      url: p.url,
      status: p.status,
      wordCount: p.wordCount,
    })),
    usedHeadlessRender: Boolean(evidence?.basics?.usedHeadlessRender),
    hostSummary: evidence?.links?.hostSummary || {},
    freeHostedOfficialFlows: evidence?.links?.freeHostedOfficialFlows || [],
    nonStandardPortUrls: evidence?.links?.nonStandardPortUrls || [],
    httpLinksOnHttpsPagesCount: (evidence?.links?.httpLinksOnHttpsPages || []).length,
    checkedLinksCount: evidence?.links?.checkedLinksCount || 0,
    brokenLinksCount: (evidence?.links?.brokenLinks || []).length,
    portalHosts: evidence?.links?.portalFragmentation?.distinctPortalHosts || [],
    staleNavLabels: evidence?.freshness?.staleNavLabels || [],
    unrelatedItemsInNews: evidence?.freshness?.unrelatedItemsInNews || [],
    feesSplitAcrossPages: Boolean(evidence?.contentGaps?.feesSplitAcrossPages),
    feeLinksCount: (evidence?.contentGaps?.feeLinks || []).length,
    unsourcedClaimsCount: (evidence?.contentGaps?.unsourcedClaims || []).length,
    languages: evidence?.language || {},
    security: {
      isHttps: Boolean(evidence?.security?.isHttps),
      hsts: Boolean(evidence?.security?.hsts),
      csp: Boolean(evidence?.security?.csp),
      xFrameOptions: evidence?.security?.xFrameOptions || '',
      mixedContentCount: (evidence?.security?.mixedContent || []).length,
    },
    pagespeedMobile: evidence?.mobilePerformance?.pagespeedMobile || null,
    physicalAddresses: evidence?.conversionAndContact?.physicalAddresses || [],
    registrationIds: evidence?.conversionAndContact?.registrationIds || [],
    copyrightYears: evidence?.basics?.copyrightYears || [],
    recentDatesCount: (evidence?.freshness?.datesFound || []).filter(
      (d) => (d.year || 0) >= new Date().getFullYear() - 1
    ).length,
  };
}

/**
 * Full V2 Evidence-Backed Website Audit + Site-Type Relevance + Two-Pass LLM Analysis + Verification + 24h Cache.
 */
export async function auditBusinessWebsite(
  rawUrl,
  {
    userId = null,
    businessName = 'Business',
    country = 'Nigeria',
    forceRerun = false,
    skipCache = false,
    fetchImpl = fetch,
    dnsLookupImpl = dns.lookup,
    skipDnsLookup = false,
    skipLlm = fetchImpl !== fetch,
    skipRdapLookup = fetchImpl !== fetch,
    enablePlaywrightFallback = fetchImpl === fetch,
    gateway,
    onProgress = () => {},
  } = {}
) {
  const safeUrl = await validatePublicAuditUrl(rawUrl, { skipDnsLookup, dnsLookupImpl });
  const normalizedUrl = normalizeUrlForCache(safeUrl);
  const canUseDbCache = Boolean(userId && mongoose.connection.readyState === 1 && !skipCache && !forceRerun);

  if (canUseDbCache) {
    const cachedDoc = await CsSiteAuditCache.findOne({
      userId,
      normalizedUrl,
      expiresAt: { $gt: new Date() },
    }).lean();

    if (cachedDoc && cachedDoc.report) {
      return {
        websiteUrl: cachedDoc.websiteUrl,
        cached: true,
        cachedAt: cachedDoc.auditedAt,
        expiresAt: cachedDoc.expiresAt,
        audit: cachedDoc.audit,
        report: cachedDoc.report,
        evidenceSummary: cachedDoc.evidenceSummary,
        verification: cachedDoc.verification,
        scores: cachedDoc.scores,
        outreachDraftEn: cachedDoc.outreachDraftEn,
        outreachDraftFr: cachedDoc.outreachDraftFr,
        markdownReport: cachedDoc.markdownReport,
        llmUsed: Boolean(cachedDoc.llmUsed),
        verifierDroppedCount: cachedDoc.verifierDroppedCount || 0,
      };
    }
  }

  const resolvedBusinessName = String(businessName || '').trim() || new URL(safeUrl).hostname;
  const resolvedCountry = ['Nigeria', 'Benin', 'Other'].includes(country) ? country : 'Nigeria';

  const evidence = await collectSiteEvidence(safeUrl, {
    country: resolvedCountry,
    fetchImpl,
    dnsLookupImpl,
    skipDnsLookup,
    enablePlaywrightFallback,
    onProgress,
  });

  const { report, llmUsed, verifierDroppedCount } = await analyzeAndVerifySiteEvidence(evidence, {
    ...(gateway ? { gateway } : {}),
    skipLlm,
    onProgress,
  });

  try {
    onProgress({ step: 'verifying_lead', message: 'Scoring legitimacy & trust signals (RDAP / registration / fit)…' });
  } catch {
    // ignore
  }

  const { verification, scores } = await verifyLeadOrJob({
    leadType: 'business',
    businessName: resolvedBusinessName,
    websiteUrl: evidence.basics.finalUrl,
    country: resolvedCountry,
    evidence,
    report,
    fetchImpl,
    dnsLookupImpl,
    skipDnsLookup,
    skipRdapLookup,
  });

  const pkg =
    (report.findings || []).length >= 5 ? DEFAULT_PRICING_PACKAGES[1] : DEFAULT_PRICING_PACKAGES[0];

  const drafts = await buildEvidenceGroundedBilingualDrafts({
    businessName: resolvedBusinessName,
    websiteUrl: evidence.basics.finalUrl,
    country: resolvedCountry,
    report,
    packageTitle: pkg.title,
    ngnLabel: pkg.ngnRange.label,
    xofLabel: pkg.xofRange.label,
    ...(gateway ? { gateway } : {}),
    skipLlm,
  });

  const auditedAt = new Date();
  const markdownReport = formatAuditReportMarkdown({
    businessName: resolvedBusinessName,
    websiteUrl: evidence.basics.finalUrl,
    report,
    verification,
    scores,
    auditedAt: auditedAt.toISOString(),
  });

  // Legacy-compatible summary fields for saved lead documents and A5 regression checks
  const legacyAudit = {
    auditedAt,
    reachable: Boolean(evidence.basics.reachable),
    statusCode: evidence.basics.statusCode,
    isHttps: Boolean(evidence.security.isHttps),
    hasMobileViewport: Boolean(evidence.basics.viewport),
    hasTitle: Boolean(evidence.basics.title && evidence.basics.title.length >= 3),
    hasMetaDescription: Boolean(evidence.basics.metaDescription && evidence.basics.metaDescription.length >= 10),
    hasH1: (evidence.basics.pagesCrawled || []).some((p) => (p.h1Count || 0) > 0),
    hasWhatsappCta: (evidence.conversionAndContact.whatsappLinks || []).length > 0,
    hasContactLink: Boolean(
      evidence.conversionAndContact.contactPageUrl ||
        (evidence.conversionAndContact.publicPhones || []).length > 0 ||
        (evidence.conversionAndContact.publicEmails || []).length > 0
    ),
    hasRobotsTxt: evidence.seoAndStructuredData.robotsTxt?.exists ?? null,
    hasSitemap: evidence.seoAndStructuredData.sitemapXml?.exists ?? null,
    detectedLang: evidence.language.htmlLang || (evidence.language.detectedLanguages || [])[0] || '',
    titleText: evidence.basics.title || '',
    whatIsWrong: (report.findings || []).map((f) => f.title),
    whatToFix: (report.findings || []).map((f) => f.suggested_fix),
    suggestedPackageKey: pkg.key,
    auditError: evidence.basics.fetchError || '',
  };

  const evidenceSummary = buildCompactEvidenceSummary(evidence);
  const expiresAt = new Date(Date.now() + AUDIT_CACHE_TTL_MS);

  if (userId && mongoose.connection.readyState === 1 && !skipCache) {
    await CsSiteAuditCache.findOneAndUpdate(
      { userId, normalizedUrl },
      {
        $set: {
          userId,
          normalizedUrl,
          websiteUrl: evidence.basics.finalUrl,
          businessName: resolvedBusinessName,
          country: resolvedCountry,
          audit: legacyAudit,
          report,
          evidenceSummary,
          verification,
          scores,
          outreachDraftEn: drafts.outreachDraftEn,
          outreachDraftFr: drafts.outreachDraftFr,
          markdownReport,
          llmUsed,
          verifierDroppedCount,
          auditedAt,
          expiresAt,
        },
      },
      { upsert: true, new: true }
    ).catch(() => {});
  }

  return {
    websiteUrl: evidence.basics.finalUrl,
    cached: false,
    cachedAt: auditedAt,
    expiresAt,
    audit: legacyAudit,
    report,
    evidenceSummary,
    verification,
    scores,
    outreachDraftEn: drafts.outreachDraftEn,
    outreachDraftFr: drafts.outreachDraftFr,
    markdownReport,
    llmUsed,
    verifierDroppedCount,
  };
}

/**
 * Starts an async site-audit job returning immediate jobId for live UI step polling.
 */
export async function startSiteAuditJob({
  userId,
  websiteUrl,
  businessName = 'Business',
  country = 'Nigeria',
  forceRerun = false,
  leadId = null,
}) {
  // Validate SSRF upfront before returning jobId so bad targets fail fast with 400
  const safeUrl = await validatePublicAuditUrl(websiteUrl);

  // Prune completed jobs older than 30 minutes
  const cutoff = Date.now() - 30 * 60 * 1000;
  for (const [id, job] of LIVE_AUDIT_JOBS.entries()) {
    if (job.updatedAtMs < cutoff) LIVE_AUDIT_JOBS.delete(id);
  }

  const jobId = crypto.randomUUID();
  const jobRecord = {
    jobId,
    userId: String(userId),
    websiteUrl: safeUrl,
    status: 'running',
    progressStep: 'fetching',
    progressMessage: 'Validating URL and fetching homepage…',
    progressHistory: [],
    result: null,
    error: '',
    createdAt: new Date().toISOString(),
    updatedAtMs: Date.now(),
  };
  LIVE_AUDIT_JOBS.set(jobId, jobRecord);

  // Run pipeline asynchronously in background
  (async () => {
    try {
      const result = await auditBusinessWebsite(safeUrl, {
        userId,
        businessName,
        country,
        forceRerun,
        onProgress: ({ step, message }) => {
          jobRecord.progressStep = step;
          jobRecord.progressMessage = message;
          jobRecord.progressHistory.push({ step, message, ts: new Date().toISOString() });
          jobRecord.updatedAtMs = Date.now();
        },
      });

      if (leadId) {
        await CsOpportunityLead.findOneAndUpdate(
          { _id: leadId, userId },
          {
            $set: {
              websiteUrl: result.websiteUrl,
              audit: result.audit,
              auditReport: result.report,
              evidenceSummary: result.evidenceSummary,
              verification: result.verification,
              scores: result.scores,
              outreachDraftEn: result.outreachDraftEn,
              outreachDraftFr: result.outreachDraftFr,
              markdownReport: result.markdownReport,
              status: 'draft_ready',
            },
          }
        ).catch(() => {});
      }

      jobRecord.status = 'completed';
      jobRecord.progressStep = 'done';
      jobRecord.progressMessage = result.cached
        ? 'Loaded 24h cached evidence report.'
        : 'Evidence audit & verification complete.';
      jobRecord.result = result;
      jobRecord.updatedAtMs = Date.now();
    } catch (err) {
      jobRecord.status = 'failed';
      jobRecord.progressStep = 'failed';
      jobRecord.error = err?.message || 'Site audit failed.';
      jobRecord.updatedAtMs = Date.now();
    }
  })();

  return {
    jobId,
    status: jobRecord.status,
    progressStep: jobRecord.progressStep,
    progressMessage: jobRecord.progressMessage,
  };
}

export function getSiteAuditJob(jobId, userId) {
  const job = LIVE_AUDIT_JOBS.get(jobId);
  if (!job || String(job.userId) !== String(userId)) {
    return null;
  }
  return {
    jobId: job.jobId,
    status: job.status,
    progressStep: job.progressStep,
    progressMessage: job.progressMessage,
    progressHistory: job.progressHistory,
    result: job.status === 'completed' ? job.result : null,
    error: job.error || '',
  };
}

export async function verifyStandaloneLeadOrJob({
  leadType = 'business',
  businessName = '',
  websiteUrl = '',
  country = 'Nigeria',
  jobPostText = '',
  contactEmail = '',
  contactChannel = '',
  statedPay = '',
  auditSiteIfUrlPresent = true,
  userId = null,
} = {}) {
  let siteAuditResult = null;
  let evidenceForVerifier = null;
  let reportForVerifier = null;

  if (websiteUrl && auditSiteIfUrlPresent) {
    try {
      siteAuditResult = await auditBusinessWebsite(websiteUrl, {
        userId,
        businessName: businessName || 'Organization',
        country,
      });
      reportForVerifier = siteAuditResult.report;
      evidenceForVerifier = {
        basics: {
          dnsResolved: siteAuditResult.audit?.reachable,
          reachable: siteAuditResult.audit?.reachable,
          title: siteAuditResult.audit?.titleText || '',
          pagesCrawled: siteAuditResult.evidenceSummary?.pagesCrawled || [],
          copyrightYears: siteAuditResult.evidenceSummary?.copyrightYears || [],
        },
        security: { isHttps: siteAuditResult.audit?.isHttps },
        freshness: {
          datesFound:
            (siteAuditResult.evidenceSummary?.recentDatesCount || 0) > 0
              ? [{ year: new Date().getFullYear() }]
              : [],
        },
        conversionAndContact: {
          contactPageUrl: siteAuditResult.audit?.hasContactLink ? siteAuditResult.websiteUrl : '',
          publicEmails: [],
          publicPhones: [],
          registrationIds: siteAuditResult.evidenceSummary?.registrationIds || [],
          physicalAddresses: siteAuditResult.evidenceSummary?.physicalAddresses || [],
        },
        language: siteAuditResult.evidenceSummary?.languages || {},
      };
    } catch {
      // Fall back cleanly if URL fails SSRF or unreachable so user still gets scam/job flags
    }
  }

  if (siteAuditResult?.verification && leadType === 'business' && !jobPostText) {
    return {
      verification: siteAuditResult.verification,
      scores: siteAuditResult.scores,
      siteAudit: siteAuditResult,
    };
  }

  const verified = await verifyLeadOrJob({
    leadType,
    businessName,
    websiteUrl,
    country,
    jobPostText,
    contactEmail,
    contactChannel,
    statedPay,
    evidence: evidenceForVerifier,
    report: reportForVerifier,
  });

  // Merge website RDAP / trust details when siteAuditResult verified them
  if (siteAuditResult?.verification && leadType === 'job') {
    verified.verification.rdapInfo = siteAuditResult.verification.rdapInfo;
  }

  return {
    verification: verified.verification,
    scores: verified.scores,
    siteAudit: siteAuditResult,
  };
}

export async function getOpportunitiesHubBootstrap(userId) {
  const [savedLeads, m8SideHustles] = await Promise.all([
    CsOpportunityLead.find({ userId }).sort({ updatedAt: -1 }).limit(50).lean(),
    Promise.resolve(evaluateAllM8SideHustles()),
  ]);

  return {
    cities: CITY_SEARCH_CENTERS,
    pricingMeta: PRICING_ESTIMATES_META,
    pricingPackages: DEFAULT_PRICING_PACKAGES,
    savedLeads,
    m8SideHustles,
    complianceNote:
      'Protected by Nigeria NDPA (2023) & Benin Loi n° 2017-20 rules: public business records only, zero personal data scraping, no auto-sending.',
  };
}
