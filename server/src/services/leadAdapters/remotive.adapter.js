import mongoose from 'mongoose';
import { CsLeadSourceCache } from '../../models/CsLeadSourceCache.js';
import { HUB_USER_AGENT } from '../auditFetcher.service.js';
import {
  validateAndNormalizeLead,
  stripPersonalData,
  inferCountryFromLocation,
  inferLanguageCode,
} from './leadSchema.js';

export const REMOTIVE_API_URL = 'https://remotive.com/api/remote-jobs?category=software-dev';
export const REMOTIVE_ATTRIBUTION =
  'Source: Remotive (remotive.com · listings delayed 24h; link-back required; never republish elsewhere)';
export const REMOTIVE_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
export const REMOTIVE_MAX_PER_DAY = 4;
export const REMOTIVE_MAX_PER_MIN = 2;

const IN_MEMORY_REMOTIVE = {
  cache: null,
  fetchTimestamps: [],
};

export function clearRemotiveCacheAndLimitsForTests() {
  IN_MEMORY_REMOTIVE.cache = null;
  IN_MEMORY_REMOTIVE.fetchTimestamps = [];
}

async function getRemotiveCacheAndTimestamps(cacheKey = 'software-dev') {
  let doc = null;
  if (mongoose.connection.readyState === 1) {
    doc = await CsLeadSourceCache.findOne({ source: 'remotive', cacheKey }).lean().catch(() => null);
  }
  const mergedTimestamps = [
    ...(Array.isArray(doc?.fetchTimestamps) ? doc.fetchTimestamps.map((d) => new Date(d).getTime()) : []),
    ...IN_MEMORY_REMOTIVE.fetchTimestamps,
  ]
    .filter((t) => Number.isFinite(t) && Date.now() - t < 24 * 60 * 60 * 1000)
    .sort((a, b) => a - b);

  // Deduplicate timestamps within 5ms
  const uniqueTimestamps = [];
  for (const t of mergedTimestamps) {
    if (!uniqueTimestamps.length || t - uniqueTimestamps[uniqueTimestamps.length - 1] > 5) {
      uniqueTimestamps.push(t);
    }
  }

  const cachedPayload = doc?.payload || IN_MEMORY_REMOTIVE.cache?.payload || null;
  const fetchedAt = doc?.fetchedAt
    ? new Date(doc.fetchedAt)
    : IN_MEMORY_REMOTIVE.cache?.fetchedAt || null;
  const expiresAt = doc?.expiresAt
    ? new Date(doc.expiresAt)
    : IN_MEMORY_REMOTIVE.cache?.expiresAt || null;

  return { cachedPayload, fetchedAt, expiresAt, fetchTimestamps: uniqueTimestamps };
}

async function saveRemotiveCacheAndTimestamp(cacheKey, payload, fetchTs) {
  const now = new Date(fetchTs);
  const expiresAt = new Date(fetchTs + REMOTIVE_CACHE_TTL_MS);
  IN_MEMORY_REMOTIVE.fetchTimestamps = IN_MEMORY_REMOTIVE.fetchTimestamps.filter(
    (t) => fetchTs - t < 24 * 60 * 60 * 1000
  );
  IN_MEMORY_REMOTIVE.fetchTimestamps.push(fetchTs);
  IN_MEMORY_REMOTIVE.cache = { payload, fetchedAt: now, expiresAt };

  if (mongoose.connection.readyState === 1) {
    try {
      const existing = await CsLeadSourceCache.findOne({ source: 'remotive', cacheKey }).lean();
      const prevTs = Array.isArray(existing?.fetchTimestamps)
        ? existing.fetchTimestamps.map((d) => new Date(d).getTime()).filter((t) => fetchTs - t < 24 * 3600 * 1000)
        : [];
      const nextTs = [...prevTs, fetchTs].map((t) => new Date(t));
      await CsLeadSourceCache.findOneAndUpdate(
        { source: 'remotive', cacheKey },
        {
          $set: {
            source: 'remotive',
            cacheKey,
            payload,
            endpointUsed: REMOTIVE_API_URL,
            attribution: REMOTIVE_ATTRIBUTION,
            fetchedAt: now,
            expiresAt,
            fetchTimestamps: nextTs,
          },
        },
        { upsert: true, new: true }
      );
    } catch {
      // non-fatal
    }
  }
}

export function mapRemotiveJobsToLeads(jobs = []) {
  return jobs
    .filter((j) => j && j.title && j.company_name && j.url)
    .slice(0, 40)
    .map((j) => {
      const geo = String(j.candidate_required_location || 'Worldwide').trim();
      const country = inferCountryFromLocation(geo, 'Global Remote');
      const desc = stripPersonalData(j.description || '').slice(0, 1200);
      const tags = Array.isArray(j.tags) ? j.tags : [];
      const remoteFriendly =
        /worldwide|anywhere|africa|nigeria|benin|emea|remote/i.test(geo) ||
        !/\b(us[\s-]*only|usa[\s-]*only|eu[\s-]*only|canada[\s-]*only)\b/i.test(geo);

      return validateAndNormalizeLead({
        id: `remotive:${j.id || j.url}`,
        source: 'remotive',
        organisation: String(j.company_name).trim(),
        role_or_need: `${String(j.title).trim()} (${j.job_type || 'full_time'})`,
        country,
        city: geo.slice(0, 90),
        language: inferLanguageCode(`${j.title} ${desc} ${geo}`, 'EN'),
        url: String(j.url).trim(),
        public_contact_url: String(j.url).trim(),
        description: `${j.title} at ${j.company_name} — Geo: ${geo}. ${desc}`,
        posted_at: j.publication_date ? String(j.publication_date) : null,
        evidence: [
          {
            url: String(j.url).trim(),
            snippet: `${j.title} at ${j.company_name} · Geo: ${geo} · Posted ${j.publication_date || '24h delayed'}`,
          },
        ],
        raw_source_attribution: REMOTIVE_ATTRIBUTION,
        category: String(j.category || 'software-dev'),
        has_website: true,
        remote_friendly: remoteFriendly,
        tags,
      });
    });
}

export async function fetchRemotiveLeads({
  fetchImpl = fetch,
  skipCache = false,
  nowMs = Date.now(),
  limit = 25,
} = {}) {
  const cacheKey = 'software-dev';
  const state = await getRemotiveCacheAndTimestamps(cacheKey);

  // Return fresh cache first (saves scarce 4/day budget)
  if (!skipCache && state.cachedPayload && state.expiresAt && state.expiresAt.getTime() > nowMs) {
    const leads = mapRemotiveJobsToLeads(state.cachedPayload.jobs || []).slice(0, limit);
    return {
      source: 'remotive',
      state: 'cached',
      cached: true,
      rateLimited: false,
      attribution: REMOTIVE_ATTRIBUTION,
      delayNotice: 'Remotive public API listings are delayed 24h; link back to remotive.com on every listing.',
      leads,
    };
  }

  // Enforce strict limits in code: max 4 fetches per day AND max 2 requests per minute
  const recentDay = state.fetchTimestamps.filter((t) => nowMs - t < 24 * 60 * 60 * 1000);
  const recentMin = state.fetchTimestamps.filter((t) => nowMs - t < 60 * 1000);

  if (recentMin.length >= REMOTIVE_MAX_PER_MIN || recentDay.length >= REMOTIVE_MAX_PER_DAY) {
    const reason =
      recentMin.length >= REMOTIVE_MAX_PER_MIN
        ? `Remotive per-minute rate limit reached (${recentMin.length}/${REMOTIVE_MAX_PER_MIN} per min).`
        : `Remotive daily limit reached (${recentDay.length}/${REMOTIVE_MAX_PER_DAY} fetches in 24h).`;
    const cachedLeads = state.cachedPayload?.jobs
      ? mapRemotiveJobsToLeads(state.cachedPayload.jobs).slice(0, limit)
      : [];
    return {
      source: 'remotive',
      state: cachedLeads.length ? 'cached' : 'rate_limited',
      cached: cachedLeads.length > 0,
      rateLimited: true,
      unavailableReason: `${reason} Serving cached listings to honour Remotive API terms.`,
      attribution: REMOTIVE_ATTRIBUTION,
      delayNotice: 'Remotive public API listings are delayed 24h; attribution & link-back mandatory.',
      leads: cachedLeads,
    };
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetchImpl(REMOTIVE_API_URL, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': HUB_USER_AGENT,
      },
      signal: ctrl.signal,
    });
    if (!res?.ok) {
      throw new Error(`Remotive API returned HTTP ${res?.status || 'error'}`);
    }
    const json = await res.json();
    const jobs = Array.isArray(json?.jobs) ? json.jobs.slice(0, 60) : [];
    await saveRemotiveCacheAndTimestamp(cacheKey, { jobs }, nowMs);
    const leads = mapRemotiveJobsToLeads(jobs).slice(0, limit);
    return {
      source: 'remotive',
      state: 'ok',
      cached: false,
      rateLimited: false,
      attribution: REMOTIVE_ATTRIBUTION,
      delayNotice: 'Remotive public API listings are delayed 24h; do not republish.',
      leads,
    };
  } catch (err) {
    const fallbackLeads = state.cachedPayload?.jobs
      ? mapRemotiveJobsToLeads(state.cachedPayload.jobs).slice(0, limit)
      : [];
    return {
      source: 'remotive',
      state: fallbackLeads.length ? 'stale_cached' : 'failed',
      cached: fallbackLeads.length > 0,
      rateLimited: false,
      unavailableReason: err?.message || 'Remotive API unavailable',
      attribution: REMOTIVE_ATTRIBUTION,
      leads: fallbackLeads,
    };
  } finally {
    clearTimeout(timer);
  }
}
