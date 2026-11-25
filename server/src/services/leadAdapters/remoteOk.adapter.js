import mongoose from 'mongoose';
import { CsLeadSourceCache } from '../../models/CsLeadSourceCache.js';
import { HUB_USER_AGENT } from '../auditFetcher.service.js';
import {
  validateAndNormalizeLead,
  stripPersonalData,
  inferCountryFromLocation,
  inferLanguageCode,
} from './leadSchema.js';

export const REMOTEOK_API_URL = 'https://remoteok.com/api';
export const REMOTEOK_ATTRIBUTION = 'Source: Remote OK (remoteok.com · attribution & link-back mandatory)';
export const REMOTEOK_CACHE_TTL_MS = 6 * 60 * 60 * 1000;

let inMemoryRemoteOkCache = null;

export function clearRemoteOkCacheForTests() {
  inMemoryRemoteOkCache = null;
}

export function mapRemoteOkItemsToLeads(items = []) {
  return items
    .filter((item) => item && item.id && item.company && (item.position || item.title))
    .slice(0, 50)
    .map((item) => {
      const roleTitle = String(item.position || item.title).trim();
      const company = String(item.company).trim();
      const rawUrl =
        item.url && /^https?:\/\//i.test(item.url)
          ? item.url
          : `https://remoteok.com/remote-jobs/${item.slug || item.id}`;
      const loc = String(item.location || 'Worldwide Remote').trim();
      const desc = stripPersonalData(item.description || '').slice(0, 1200);
      const tags = Array.isArray(item.tags) ? item.tags : [];
      const stackHint = tags.length ? `Stack: ${tags.slice(0, 6).join(', ')}` : '';
      const postedAt = item.date
        ? String(item.date)
        : item.epoch
          ? new Date(Number(item.epoch) * 1000).toISOString()
          : null;

      return validateAndNormalizeLead({
        id: `remoteok:${item.id}`,
        source: 'remoteok',
        organisation: company,
        role_or_need: roleTitle,
        country: inferCountryFromLocation(loc, 'Global Remote'),
        city: loc.slice(0, 90),
        language: inferLanguageCode(`${roleTitle} ${desc} ${loc}`, 'EN'),
        url: rawUrl,
        public_contact_url: item.apply_url && /^https?:\/\//i.test(item.apply_url) ? item.apply_url : rawUrl,
        description: [roleTitle, company, loc, stackHint, desc].filter(Boolean).join(' · ').slice(0, 2000),
        posted_at: postedAt,
        evidence: [
          {
            url: rawUrl,
            snippet: `${roleTitle} at ${company} (${loc})${stackHint ? ` · ${stackHint}` : ''}`,
          },
        ],
        raw_source_attribution: REMOTEOK_ATTRIBUTION,
        category: tags[0] || 'software',
        has_website: true,
        remote_friendly:
          !/\b(us[\s-]*only|usa[\s-]*only|eu[\s-]*only)\b/i.test(loc) || /worldwide|anywhere|africa/i.test(loc),
        tags,
      });
    });
}

async function readCache() {
  if (mongoose.connection.readyState === 1) {
    const doc = await CsLeadSourceCache.findOne({ source: 'remoteok', cacheKey: 'all' })
      .lean()
      .catch(() => null);
    if (doc?.payload) {
      return {
        items: doc.payload.items || [],
        fetchedAt: new Date(doc.fetchedAt),
        expiresAt: new Date(doc.expiresAt),
      };
    }
  }
  return inMemoryRemoteOkCache;
}

async function writeCache(items) {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + REMOTEOK_CACHE_TTL_MS);
  inMemoryRemoteOkCache = { items, fetchedAt: now, expiresAt };
  if (mongoose.connection.readyState === 1) {
    await CsLeadSourceCache.findOneAndUpdate(
      { source: 'remoteok', cacheKey: 'all' },
      {
        $set: {
          source: 'remoteok',
          cacheKey: 'all',
          payload: { items },
          endpointUsed: REMOTEOK_API_URL,
          attribution: REMOTEOK_ATTRIBUTION,
          fetchedAt: now,
          expiresAt,
        },
      },
      { upsert: true, new: true }
    ).catch(() => {});
  }
}

export async function fetchRemoteOkLeads({
  fetchImpl = fetch,
  skipCache = false,
  limit = 25,
} = {}) {
  const cached = !skipCache ? await readCache() : null;
  if (cached && cached.expiresAt.getTime() > Date.now() && cached.items.length > 0) {
    return {
      source: 'remoteok',
      state: 'cached',
      cached: true,
      attribution: REMOTEOK_ATTRIBUTION,
      leads: mapRemoteOkItemsToLeads(cached.items).slice(0, limit),
    };
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetchImpl(REMOTEOK_API_URL, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': HUB_USER_AGENT,
      },
      signal: ctrl.signal,
    });
    if (!res?.ok) {
      throw new Error(`Remote OK API returned HTTP ${res?.status || 'error'}`);
    }
    const raw = await res.json();
    const items = Array.isArray(raw) ? raw.filter((x) => x && x.id && x.company).slice(0, 60) : [];
    await writeCache(items);
    return {
      source: 'remoteok',
      state: 'ok',
      cached: false,
      attribution: REMOTEOK_ATTRIBUTION,
      leads: mapRemoteOkItemsToLeads(items).slice(0, limit),
    };
  } catch (err) {
    const stale = cached || (await readCache());
    if (stale?.items?.length) {
      return {
        source: 'remoteok',
        state: 'stale_cached',
        cached: true,
        attribution: REMOTEOK_ATTRIBUTION,
        unavailableReason: `${err?.message || 'Remote OK unavailable'}; serving cached listings.`,
        leads: mapRemoteOkItemsToLeads(stale.items).slice(0, limit),
      };
    }
    return {
      source: 'remoteok',
      state: 'failed',
      cached: false,
      attribution: REMOTEOK_ATTRIBUTION,
      unavailableReason: err?.message || 'Remote OK API unavailable',
      leads: [],
    };
  } finally {
    clearTimeout(timer);
  }
}
