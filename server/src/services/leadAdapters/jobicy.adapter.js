import mongoose from 'mongoose';
import { CsLeadSourceCache } from '../../models/CsLeadSourceCache.js';
import { HUB_USER_AGENT } from '../auditFetcher.service.js';
import {
  validateAndNormalizeLead,
  stripPersonalData,
  inferCountryFromLocation,
  inferLanguageCode,
} from './leadSchema.js';

export const JOBICY_API_URL = 'https://jobicy.com/api/v2/remote-jobs?count=40&tag=dev';
export const JOBICY_FALLBACK_URL = 'https://jobicy.com/api/v2/remote-jobs?count=40';
export const JOBICY_ATTRIBUTION = 'Source: Jobicy (jobicy.com · public remote jobs feed)';
export const JOBICY_CACHE_TTL_MS = 6 * 60 * 60 * 1000;

let inMemoryJobicyCache = null;

export function clearJobicyCacheForTests() {
  inMemoryJobicyCache = null;
}

export function mapJobicyJobsToLeads(jobs = []) {
  return jobs
    .filter((j) => j && j.jobTitle && j.companyName && j.url)
    .slice(0, 50)
    .map((j) => {
      const geo = String(j.jobGeo || 'Anywhere').trim();
      const desc = stripPersonalData(j.jobExcerpt || j.jobDescription || '').slice(0, 1200);
      const tags = [
        ...(Array.isArray(j.jobIndustry) ? j.jobIndustry : [j.jobIndustry]),
        ...(Array.isArray(j.jobType) ? j.jobType : [j.jobType]),
      ]
        .filter(Boolean)
        .map((x) => String(x));

      return validateAndNormalizeLead({
        id: `jobicy:${j.id || j.url}`,
        source: 'jobicy',
        organisation: String(j.companyName).trim(),
        role_or_need: `${String(j.jobTitle).trim()}${j.jobType ? ` (${j.jobType})` : ''}`,
        country: inferCountryFromLocation(geo, 'Global Remote'),
        city: geo.slice(0, 90),
        language: inferLanguageCode(`${j.jobTitle} ${desc} ${geo}`, 'EN'),
        url: String(j.url).trim(),
        public_contact_url: String(j.url).trim(),
        description: `${j.jobTitle} at ${j.companyName} — Region: ${geo}. ${desc}`.slice(0, 2000),
        posted_at: j.pubDate ? String(j.pubDate) : null,
        evidence: [
          {
            url: String(j.url).trim(),
            snippet: `${j.jobTitle} at ${j.companyName} (${geo})`,
          },
        ],
        raw_source_attribution: JOBICY_ATTRIBUTION,
        category: tags[0] || 'engineering',
        has_website: true,
        remote_friendly:
          /anywhere|worldwide|africa|emea|remote/i.test(geo) || !/\b(usa[\s-]*only|us[\s-]*only)\b/i.test(geo),
        tags,
      });
    });
}

async function readCache() {
  if (mongoose.connection.readyState === 1) {
    const doc = await CsLeadSourceCache.findOne({ source: 'jobicy', cacheKey: 'dev' })
      .lean()
      .catch(() => null);
    if (doc?.payload) {
      return {
        jobs: doc.payload.jobs || [],
        fetchedAt: new Date(doc.fetchedAt),
        expiresAt: new Date(doc.expiresAt),
      };
    }
  }
  return inMemoryJobicyCache;
}

async function writeCache(jobs) {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + JOBICY_CACHE_TTL_MS);
  inMemoryJobicyCache = { jobs, fetchedAt: now, expiresAt };
  if (mongoose.connection.readyState === 1) {
    await CsLeadSourceCache.findOneAndUpdate(
      { source: 'jobicy', cacheKey: 'dev' },
      {
        $set: {
          source: 'jobicy',
          cacheKey: 'dev',
          payload: { jobs },
          endpointUsed: JOBICY_API_URL,
          attribution: JOBICY_ATTRIBUTION,
          fetchedAt: now,
          expiresAt,
        },
      },
      { upsert: true, new: true }
    ).catch(() => {});
  }
}

export async function fetchJobicyLeads({
  fetchImpl = fetch,
  skipCache = false,
  limit = 25,
} = {}) {
  const cached = !skipCache ? await readCache() : null;
  if (cached && cached.expiresAt.getTime() > Date.now() && cached.jobs.length > 0) {
    return {
      source: 'jobicy',
      state: 'cached',
      cached: true,
      attribution: JOBICY_ATTRIBUTION,
      leads: mapJobicyJobsToLeads(cached.jobs).slice(0, limit),
    };
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    let res = await fetchImpl(JOBICY_API_URL, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': HUB_USER_AGENT,
      },
      signal: ctrl.signal,
    });
    let json = res?.ok ? await res.json().catch(() => null) : null;
    let jobs = Array.isArray(json?.jobs) ? json.jobs : [];

    // Fallback to untagged remote feed if tag=dev yields zero
    if ((!res?.ok || jobs.length === 0) && res?.status !== 429) {
      res = await fetchImpl(JOBICY_FALLBACK_URL, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'User-Agent': HUB_USER_AGENT,
        },
        signal: ctrl.signal,
      });
      if (!res?.ok) throw new Error(`Jobicy API returned HTTP ${res?.status || 'error'}`);
      json = await res.json().catch(() => null);
      jobs = Array.isArray(json?.jobs) ? json.jobs : [];
    }

    await writeCache(jobs.slice(0, 60));
    return {
      source: 'jobicy',
      state: 'ok',
      cached: false,
      attribution: JOBICY_ATTRIBUTION,
      leads: mapJobicyJobsToLeads(jobs).slice(0, limit),
    };
  } catch (err) {
    const stale = cached || (await readCache());
    if (stale?.jobs?.length) {
      return {
        source: 'jobicy',
        state: 'stale_cached',
        cached: true,
        attribution: JOBICY_ATTRIBUTION,
        unavailableReason: `${err?.message || 'Jobicy unavailable'}; serving cached listings.`,
        leads: mapJobicyJobsToLeads(stale.jobs).slice(0, limit),
      };
    }
    return {
      source: 'jobicy',
      state: 'failed',
      cached: false,
      attribution: JOBICY_ATTRIBUTION,
      unavailableReason: err?.message || 'Jobicy API unavailable',
      leads: [],
    };
  } finally {
    clearTimeout(timer);
  }
}
