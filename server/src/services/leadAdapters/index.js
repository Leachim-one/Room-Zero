import { fetchOsmOverpassLeads } from './osmOverpass.adapter.js';
import { fetchRemotiveLeads } from './remotive.adapter.js';
import { fetchRemoteOkLeads } from './remoteOk.adapter.js';
import { fetchJobicyLeads } from './jobicy.adapter.js';
import { fetchHnWhoIsHiringLeads } from './hnWhoIsHiring.adapter.js';
import { verifyLeadOrJob } from '../leadVerifier.service.js';
import { generateOffersForLead } from '../leadOfferGenerator.service.js';
import { DEFAULT_RATE_CARD, DEFAULT_TARGET_SKILLS } from '../../models/CsOpportunityProfile.js';

export const AVAILABLE_DISCOVERY_SOURCES = Object.freeze([
  'osm_overpass',
  'remotive',
  'remoteok',
  'jobicy',
  'hn_whoishiring',
]);

/**
 * Multi-source global lead discovery & profile-aware qualification/ranking engine.
 */
export async function discoverMultiSourceLeads({
  sources = ['osm_overpass', 'remotive', 'remoteok', 'jobicy', 'hn_whoishiring'],
  cityId = 'cotonou_bj',
  category = 'all',
  targetProfile = null,
  rateCard = DEFAULT_RATE_CARD,
  limitPerSource = 25,
  skipCache = false,
  fetchImpl = fetch,
  sleepImpl,
  backoffScheduleMs,
  skipRdapLookup = true,
  skipDnsLookup = true,
} = {}) {
  const requested = Array.isArray(sources) && sources.length
    ? sources.filter((s) => AVAILABLE_DISCOVERY_SOURCES.includes(s))
    : ['osm_overpass'];

  const effectiveProfile = targetProfile || {
    skills: DEFAULT_TARGET_SKILLS,
    countriesAndRegions: ['Nigeria', 'Benin', 'West Africa', 'Africa', 'Global Remote'],
    languages: ['EN', 'FR'],
    contractOrFreelanceOnly: false,
    remoteFriendlyForWestAfrica: true,
  };

  const sourceStatuses = {};
  const attributionNotices = new Set();
  const rawLeads = [];

  // Run OSM serially through its 1-slot queue; run public job boards concurrently
  const tasks = requested.map(async (src) => {
    if (src === 'osm_overpass') {
      const r = await fetchOsmOverpassLeads({
        cityId,
        category,
        limit: Math.max(limitPerSource, 100),
        fetchImpl,
        ...(sleepImpl ? { sleepImpl } : {}),
        ...(backoffScheduleMs ? { backoffScheduleMs } : {}),
        skipCache,
      });
      sourceStatuses.osm_overpass = {
        state: r.state,
        cached: Boolean(r.cached),
        staleCache: Boolean(r.staleCache),
        cacheAgeLabel: r.cacheAgeLabel || '',
        endpointUsed: r.endpointUsed || '',
        attempts: r.attempts || [],
        unavailableReason: r.unavailableReason || '',
        attribution: r.attribution,
        count: (r.leads || []).length,
      };
      if (r.attribution) attributionNotices.add(r.attribution);
      return (r.leads || []).slice(0, limitPerSource);
    }

    if (src === 'remotive') {
      const r = await fetchRemotiveLeads({ fetchImpl, skipCache, limit: limitPerSource });
      sourceStatuses.remotive = {
        state: r.state,
        cached: Boolean(r.cached),
        rateLimited: Boolean(r.rateLimited),
        delayNotice: r.delayNotice || '',
        unavailableReason: r.unavailableReason || '',
        attribution: r.attribution,
        count: (r.leads || []).length,
      };
      if (r.attribution) attributionNotices.add(r.attribution);
      return r.leads || [];
    }

    if (src === 'remoteok') {
      const r = await fetchRemoteOkLeads({ fetchImpl, skipCache, limit: limitPerSource });
      sourceStatuses.remoteok = {
        state: r.state,
        cached: Boolean(r.cached),
        unavailableReason: r.unavailableReason || '',
        attribution: r.attribution,
        count: (r.leads || []).length,
      };
      if (r.attribution) attributionNotices.add(r.attribution);
      return r.leads || [];
    }

    if (src === 'jobicy') {
      const r = await fetchJobicyLeads({ fetchImpl, skipCache, limit: limitPerSource });
      sourceStatuses.jobicy = {
        state: r.state,
        cached: Boolean(r.cached),
        unavailableReason: r.unavailableReason || '',
        attribution: r.attribution,
        count: (r.leads || []).length,
      };
      if (r.attribution) attributionNotices.add(r.attribution);
      return r.leads || [];
    }

    if (src === 'hn_whoishiring') {
      const r = await fetchHnWhoIsHiringLeads({ fetchImpl, skipCache, limit: limitPerSource });
      sourceStatuses.hn_whoishiring = {
        state: r.state,
        cached: Boolean(r.cached),
        storyTitle: r.storyTitle || '',
        unavailableReason: r.unavailableReason || '',
        attribution: r.attribution,
        count: (r.leads || []).length,
      };
      if (r.attribution) attributionNotices.add(r.attribution);
      return r.leads || [];
    }

    return [];
  });

  const batches = await Promise.all(tasks);
  for (const b of batches) rawLeads.push(...b);

  // Qualify & generate tailored offers for each discovered lead
  const enriched = [];
  for (const lead of rawLeads) {
    const isJob = ['remotive', 'remoteok', 'jobicy', 'hn_whoishiring'].includes(lead.source);
    const { verification, scores } = await verifyLeadOrJob({
      leadType: isJob ? 'job' : 'business',
      businessName: lead.organisation,
      websiteUrl: lead.url,
      country: lead.country,
      city: lead.city,
      language: lead.language,
      roleOrNeed: lead.role_or_need,
      hasWebsite: lead.has_website,
      osmNodeUrl: lead.source === 'osm_overpass' ? lead.evidence?.[0]?.url || '' : '',
      jobPostText: isJob ? `${lead.role_or_need} ${lead.description}` : '',
      contactChannel: lead.public_phone || '',
      targetProfile: effectiveProfile,
      fetchImpl,
      skipDnsLookup,
      skipRdapLookup,
    });

    const offers = generateOffersForLead({
      lead,
      verification,
      targetProfile: effectiveProfile,
      rateCard,
    });

    enriched.push({
      ...lead,
      leadType: isJob ? 'job' : 'business',
      businessName: lead.organisation,
      websiteUrl: lead.url,
      verification,
      scores,
      offers,
    });
  }

  // Filter strictly when contractOrFreelanceOnly or specific languages are narrowed (keep high-confidence matches first)
  enriched.sort((a, b) => (b.scores?.effectiveScore || 0) - (a.scores?.effectiveScore || 0));

  return {
    leads: enriched,
    sourceStatuses,
    attributionNotices: Array.from(attributionNotices),
    totalCount: enriched.length,
  };
}
