import crypto from 'node:crypto';
import mongoose from 'mongoose';
import dns from 'dns/promises';
import { CsOpportunityLead, normalizeLeadStatus } from '../models/CsOpportunityLead.js';
import { CsSiteAuditCache } from '../models/CsSiteAuditCache.js';
import { CsOpportunityProfile, DEFAULT_RATE_CARD, DEFAULT_TARGET_SKILLS } from '../models/CsOpportunityProfile.js';
import { DEFAULT_PRICING_PACKAGES, PRICING_ESTIMATES_META } from '../config/csPricingTable.js';
import { evaluateAllM8SideHustles } from './csCareerNavigator.service.js';
import {
  HUB_USER_AGENT,
  isPrivateOrReservedIp,
  validatePublicUrl,
  validatePublicAuditUrl,
} from './auditFetcher.service.js';
import {
  CITY_PRESETS,
  getConfiguredOverpassEndpoints,
  verifyOverpassEndpointsHealth,
  buildOverpassBboxQuery,
} from './overpassClient.service.js';
import { fetchOsmOverpassLeads } from './leadAdapters/osmOverpass.adapter.js';
import { parseLeadsCsv } from './leadAdapters/manualCsv.adapter.js';
import { discoverMultiSourceLeads } from './leadAdapters/index.js';
import { collectSiteEvidence } from './siteEvidenceCollector.service.js';
import {
  analyzeAndVerifySiteEvidence,
  buildEvidenceGroundedBilingualDrafts,
  formatAuditReportMarkdown,
} from './siteAuditAnalyzer.service.js';
import { verifyLeadOrJob } from './leadVerifier.service.js';
import { generateOffersForLead, generateLeadOutreachDrafts } from './leadOfferGenerator.service.js';

export { HUB_USER_AGENT, isPrivateOrReservedIp, validatePublicUrl, validatePublicAuditUrl };

export const CITY_SEARCH_CENTERS = CITY_PRESETS;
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

export function buildOverpassQueryForCity(citySpec, category = 'all', limit = 100) {
  return buildOverpassBboxQuery(citySpec, category, limit);
}

export async function searchOsmBusinesses({
  cityId = 'cotonou_bj',
  category = 'all',
  limit = 100,
  endpoints = null,
  fetchImpl = fetch,
  sleepImpl,
  backoffScheduleMs,
  skipCache = false,
} = {}) {
  return fetchOsmOverpassLeads({
    cityId,
    category,
    limit,
    endpoints,
    fetchImpl,
    ...(sleepImpl ? { sleepImpl } : {}),
    ...(backoffScheduleMs ? { backoffScheduleMs } : {}),
    skipCache,
  });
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
  const resolvedCountry = String(country || 'Nigeria').trim() || 'Nigeria';

  let loadedProfile = null;
  if (userId && mongoose.connection.readyState === 1) {
    loadedProfile = await CsOpportunityProfile.findOne({ userId }).lean().catch(() => null);
  }
  const activeRateCard = loadedProfile?.rateCard?.length ? loadedProfile.rateCard : DEFAULT_RATE_CARD;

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
    targetProfile: loadedProfile,
    fetchImpl,
    dnsLookupImpl,
    skipDnsLookup,
    skipRdapLookup,
  });

  const offers = generateOffersForLead({
    lead: {
      businessName: resolvedBusinessName,
      websiteUrl: evidence.basics.finalUrl,
      country: resolvedCountry,
      hasWebsite: true,
    },
    auditReport: report,
    verification,
    targetProfile: loadedProfile,
    rateCard: activeRateCard,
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
    offers,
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

export async function getOrCreateOpportunityProfile(userId) {
  if (!userId || mongoose.connection.readyState !== 1) {
    return {
      skills: [...DEFAULT_TARGET_SKILLS],
      countriesAndRegions: ['Nigeria', 'Benin', 'West Africa', 'Africa', 'Global Remote'],
      languages: ['EN', 'FR'],
      contractOrFreelanceOnly: false,
      remoteFriendlyForWestAfrica: true,
      rateCard: DEFAULT_RATE_CARD.map((p) => ({ ...p })),
      manualFxNote: '',
    };
  }
  let profile = await CsOpportunityProfile.findOne({ userId }).lean();
  if (!profile) {
    const created = await CsOpportunityProfile.create({ userId });
    profile = created.toObject();
  }
  return profile;
}

export async function updateOpportunityProfile(userId, patch = {}) {
  const existing = await getOrCreateOpportunityProfile(userId);
  const updateFields = {};
  if (Array.isArray(patch.skills)) {
    updateFields.skills = patch.skills.map((s) => String(s || '').trim()).filter(Boolean).slice(0, 30);
  }
  if (Array.isArray(patch.countriesAndRegions)) {
    updateFields.countriesAndRegions = patch.countriesAndRegions
      .map((c) => String(c || '').trim())
      .filter(Boolean)
      .slice(0, 25);
  }
  if (Array.isArray(patch.languages)) {
    updateFields.languages = patch.languages
      .map((l) => String(l || '').trim().toUpperCase())
      .filter((l) => ['EN', 'FR', 'OTHER'].includes(l))
      .map((l) => (l === 'OTHER' ? 'Other' : l));
  }
  if (typeof patch.contractOrFreelanceOnly === 'boolean') {
    updateFields.contractOrFreelanceOnly = patch.contractOrFreelanceOnly;
  }
  if (typeof patch.remoteFriendlyForWestAfrica === 'boolean') {
    updateFields.remoteFriendlyForWestAfrica = patch.remoteFriendlyForWestAfrica;
  }
  if (Array.isArray(patch.rateCard) && patch.rateCard.length > 0) {
    updateFields.rateCard = patch.rateCard.slice(0, 10).map((pkg, idx) => {
      const base = DEFAULT_RATE_CARD[idx] || DEFAULT_RATE_CARD[0];
      return {
        key: String(pkg.key || base.key).trim(),
        title: String(pkg.title || base.title).trim().slice(0, 200),
        effort: ['S', 'M', 'L'].includes(pkg.effort) ? pkg.effort : base.effort,
        usdRange: {
          min: Number(pkg.usdRange?.min ?? base.usdRange.min) || 0,
          max: Number(pkg.usdRange?.max ?? base.usdRange.max) || 0,
          currency: 'USD',
          label: String(pkg.usdRange?.label || base.usdRange.label).trim().slice(0, 80),
        },
        ngnRange: {
          min: Number(pkg.ngnRange?.min ?? base.ngnRange.min) || 0,
          max: Number(pkg.ngnRange?.max ?? base.ngnRange.max) || 0,
          currency: 'NGN',
          label: String(pkg.ngnRange?.label || base.ngnRange.label).trim().slice(0, 80),
        },
        xofRange: {
          min: Number(pkg.xofRange?.min ?? base.xofRange.min) || 0,
          max: Number(pkg.xofRange?.max ?? base.xofRange.max) || 0,
          currency: 'XOF',
          label: String(pkg.xofRange?.label || base.xofRange.label).trim().slice(0, 80),
        },
        typicalTurnaround: String(pkg.typicalTurnaround || base.typicalTurnaround).trim().slice(0, 60),
        scopeBullets: Array.isArray(pkg.scopeBullets) ? pkg.scopeBullets.slice(0, 8) : base.scopeBullets,
        valueReasoning: String(pkg.valueReasoning || base.valueReasoning).trim().slice(0, 500),
      };
    });
  }
  if (typeof patch.manualFxNote === 'string') {
    updateFields.manualFxNote = patch.manualFxNote.trim().slice(0, 300);
  }

  if (mongoose.connection.readyState !== 1) {
    return { ...existing, ...updateFields };
  }

  return CsOpportunityProfile.findOneAndUpdate(
    { userId },
    { $set: updateFields },
    { upsert: true, new: true }
  ).lean();
}

export async function runMultiSourceLeadDiscovery({
  userId,
  sources = ['osm_overpass', 'remotive', 'remoteok', 'jobicy', 'hn_whoishiring'],
  cityId = 'cotonou_bj',
  category = 'all',
  limitPerSource = 25,
  forceRefresh = false,
  fetchImpl = fetch,
  sleepImpl,
  backoffScheduleMs,
  skipRdapLookup = true,
  skipDnsLookup = true,
} = {}) {
  const profile = await getOrCreateOpportunityProfile(userId);
  return discoverMultiSourceLeads({
    sources,
    cityId,
    category,
    targetProfile: profile,
    rateCard: profile.rateCard || DEFAULT_RATE_CARD,
    limitPerSource,
    skipCache: Boolean(forceRefresh),
    fetchImpl,
    ...(sleepImpl ? { sleepImpl } : {}),
    ...(backoffScheduleMs ? { backoffScheduleMs } : {}),
    skipRdapLookup,
    skipDnsLookup,
  });
}

export async function importLeadsFromCsv({ userId, csvText = '' } = {}) {
  const profile = await getOrCreateOpportunityProfile(userId);
  const parsedLeads = parseLeadsCsv(csvText);
  const savedLeads = [];

  for (const l of parsedLeads.slice(0, 60)) {
    const { verification, scores } = await verifyLeadOrJob({
      leadType: 'business',
      businessName: l.organisation,
      websiteUrl: l.url,
      country: l.country,
      city: l.city,
      language: l.language,
      roleOrNeed: l.role_or_need,
      hasWebsite: l.has_website,
      targetProfile: profile,
      skipDnsLookup: true,
      skipRdapLookup: true,
    });
    const offers = generateOffersForLead({
      lead: l,
      verification,
      targetProfile: profile,
      rateCard: profile.rateCard || DEFAULT_RATE_CARD,
    });

    const doc = await CsOpportunityLead.findOneAndUpdate(
      { userId, websiteUrl: l.url || '', businessName: l.organisation },
      {
        $set: {
          source: 'csv_import',
          leadType: 'business',
          externalId: l.id,
          businessName: l.organisation,
          roleOrNeed: l.role_or_need,
          category: l.category || 'business',
          country: l.country,
          city: l.city,
          language: l.language,
          websiteUrl: l.url,
          publicContactUrl: l.public_contact_url,
          publicPhone: l.public_phone || '',
          publicEmail: l.public_email || '',
          description: l.description,
          evidence: l.evidence,
          rawSourceAttribution: l.raw_source_attribution,
          offers,
          verification,
          scores,
          status: 'verified',
        },
      },
      { upsert: true, new: true }
    );
    savedLeads.push(doc);
  }
  return { importedCount: savedLeads.length, leads: savedLeads };
}

export async function pasteUrlAuditAndSaveLead({
  userId,
  websiteUrl,
  businessName = '',
  country = 'Nigeria',
  fetchImpl,
  skipDnsLookup,
  skipLlm,
  skipRdapLookup,
} = {}) {
  const profile = await getOrCreateOpportunityProfile(userId);
  const auditRes = await auditBusinessWebsite(websiteUrl, {
    userId,
    businessName: businessName || 'Organization',
    country,
    ...(fetchImpl ? { fetchImpl } : {}),
    ...(typeof skipDnsLookup === 'boolean' ? { skipDnsLookup } : {}),
    ...(typeof skipLlm === 'boolean' ? { skipLlm } : {}),
    ...(typeof skipRdapLookup === 'boolean' ? { skipRdapLookup } : {}),
  });

  const resolvedName =
    String(businessName || '').trim() ||
    auditRes.audit?.titleText?.split('|')[0]?.trim() ||
    new URL(auditRes.websiteUrl).hostname;

  const doc = await CsOpportunityLead.findOneAndUpdate(
    { userId, websiteUrl: auditRes.websiteUrl, businessName: resolvedName },
    {
      $set: {
        source: 'paste_url',
        leadType: 'business',
        businessName: resolvedName,
        roleOrNeed: auditRes.report?.best_first_pitch?.title || 'Website Audit & Improvement',
        country,
        language: /french|français|fr/i.test(auditRes.audit?.detectedLang || '') ? 'FR' : 'EN',
        websiteUrl: auditRes.websiteUrl,
        publicContactUrl: auditRes.websiteUrl,
        evidence: (auditRes.report?.findings || [])
          .slice(0, 3)
          .map((f) => ({
            url: f.evidence?.[0]?.url || auditRes.websiteUrl,
            snippet: f.title,
          })),
        rawSourceAttribution: 'Submitted manually via Paste-a-URL Site Audit',
        offers:
          auditRes.offers ||
          generateOffersForLead({
            lead: { businessName: resolvedName, websiteUrl: auditRes.websiteUrl, country },
            auditReport: auditRes.report,
            verification: auditRes.verification,
            targetProfile: profile,
            rateCard: profile.rateCard || DEFAULT_RATE_CARD,
          }),
        audit: auditRes.audit,
        auditReport: auditRes.report,
        evidenceSummary: auditRes.evidenceSummary,
        verification: auditRes.verification,
        scores: auditRes.scores,
        outreachDraftEn: auditRes.outreachDraftEn,
        outreachDraftFr: auditRes.outreachDraftFr,
        markdownReport: auditRes.markdownReport,
        status: 'drafted',
      },
    },
    { upsert: true, new: true }
  );

  return { lead: doc, auditResult: auditRes };
}

export async function generateDraftsForSavedLead({ userId, leadId, skipLlm = false } = {}) {
  const lead = await CsOpportunityLead.findOne({ _id: leadId, userId });
  if (!lead) return null;

  const profile = await getOrCreateOpportunityProfile(userId);
  const offers =
    Array.isArray(lead.offers) && lead.offers.length > 0
      ? lead.offers
      : generateOffersForLead({
          lead: lead.toObject(),
          auditReport: lead.auditReport,
          verification: lead.verification,
          targetProfile: profile,
          rateCard: profile.rateCard || DEFAULT_RATE_CARD,
        });

  const drafts = await generateLeadOutreachDrafts({
    lead: lead.toObject(),
    offers,
    auditReport: lead.auditReport,
    targetProfile: profile,
    rateCard: profile.rateCard || DEFAULT_RATE_CARD,
    skipLlm,
  });

  lead.offers = offers;
  lead.outreachDraftEn = drafts.outreachDraftEn;
  lead.outreachDraftFr = drafts.outreachDraftFr;
  if (['new', 'verified', 'audited'].includes(lead.status)) {
    lead.status = 'drafted';
  }
  await lead.save();
  return lead;
}

export async function checkOverpassEndpointsHealth() {
  return verifyOverpassEndpointsHealth();
}

export async function getOpportunitiesHubBootstrap(userId) {
  const [savedLeads, profile, m8SideHustles] = await Promise.all([
    CsOpportunityLead.find({ userId }).sort({ updatedAt: -1 }).limit(200).lean(),
    getOrCreateOpportunityProfile(userId),
    Promise.resolve(evaluateAllM8SideHustles()),
  ]);

  const normalizedLeads = savedLeads.map((l) => ({
    ...l,
    normalizedStatus: normalizeLeadStatus(l.status),
  }));

  return {
    cities: CITY_PRESETS,
    availableSources: [
      { id: 'osm_overpass', label: 'OSM Local Businesses', attribution: '© OpenStreetMap contributors' },
      { id: 'remotive', label: 'Remotive Remote Jobs', attribution: '24h delayed · max 4/day · link-back required' },
      { id: 'remoteok', label: 'Remote OK', attribution: 'Link-back to remoteok.com required' },
      { id: 'jobicy', label: 'Jobicy Remote Tech', attribution: 'Public cached feed' },
      { id: 'hn_whoishiring', label: 'HN "Who is hiring"', attribution: 'Official HN API · usernames & PII stripped' },
    ],
    overpassEndpoints: getConfiguredOverpassEndpoints(),
    profile,
    pricingMeta: PRICING_ESTIMATES_META,
    pricingPackages: profile?.rateCard?.length ? profile.rateCard : DEFAULT_RATE_CARD,
    savedLeads: normalizedLeads,
    m8SideHustles,
    complianceNote:
      'Protected by Nigeria NDPA (2023) & Benin Loi n° 2017-20 rules: public organisation records only, zero personal data scraping, no auto-sending.',
  };
}
