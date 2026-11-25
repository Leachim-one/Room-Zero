import mongoose from 'mongoose';
import { CsLeadSourceCache } from '../../models/CsLeadSourceCache.js';
import { HUB_USER_AGENT, runWithConcurrency } from '../auditFetcher.service.js';
import {
  validateAndNormalizeLead,
  stripPersonalData,
  inferCountryFromLocation,
  inferLanguageCode,
} from './leadSchema.js';

export const HN_USER_URL = 'https://hacker-news.firebaseio.com/v0/user/whoishiring.json';
export const HN_ITEM_URL = (id) => `https://hacker-news.firebaseio.com/v0/item/${id}.json`;
export const HN_ATTRIBUTION =
  'Source: Hacker News "Who is hiring" (official HN API · usernames & personal contacts stripped)';
export const HN_CACHE_TTL_MS = 12 * 60 * 60 * 1000;

let inMemoryHnCache = null;

export function clearHnCacheForTests() {
  inMemoryHnCache = null;
}

const STACK_REGEX =
  /\b(React|Next\.?js|Node\.?js|Express|MongoDB|TypeScript|JavaScript|PostgreSQL|Python|Django|FastAPI|Go|Golang|AWS|Docker|Kubernetes|GraphQL|REST)\b/gi;

function decodeHtmlEntities(raw = '') {
  return String(raw || '')
    .replace(/<p>/gi, '\n')
    .replace(/<a[^>]+href=["']([^"']+)["'][^>]*>([^<]*)<\/a>/gi, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x2F;/gi, '/')
    .replace(/&#x27;|&#39;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .trim();
}

/**
 * Extracts strictly company, role, location, stack, and company/thread URL from a monthly HN Who Is Hiring item.
 * Drops HN author (`item.by`), personal emails, phones, and social profiles.
 */
export function parseHnHiringComment(item) {
  if (!item || !item.id || item.deleted || item.dead || !item.text) return null;

  const decoded = decodeHtmlEntities(item.text);
  const lines = decoded
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return null;

  const headerLine = lines[0];
  const segments = headerLine
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean);

  if (segments.length === 0) return null;
  const organisation = stripPersonalData(segments[0]).slice(0, 120);
  if (!organisation || /^re:/i.test(organisation)) return null;

  const restSegments = segments.slice(1);
  const sanitizedFullText = stripPersonalData(decoded);

  // Find URL strictly on official company/careers domain (never social personal links)
  const allUrls = decoded.match(/https?:\/\/[^\s<>)"']+/gi) || [];
  const companyUrl =
    allUrls.find(
      (u) => !/linkedin\.com\/in|twitter\.com|x\.com|t\.me|news\.ycombinator\.com|mailto:/i.test(u)
    ) || `https://news.ycombinator.com/item?id=${item.id}`;

  const hnItemUrl = `https://news.ycombinator.com/item?id=${item.id}`;
  const locationHint =
    restSegments.find((s) => /\b(remote|onsite|hybrid|usa|uk|europe|africa|nigeria|global|nyc|sf|london|berlin)\b/i.test(s)) ||
    '';
  const roleHint =
    restSegments.find(
      (s) =>
        !/^https?:\/\//i.test(s) &&
        s !== locationHint &&
        !/\b(remote|full-time|part-time|contract)\b/i.test(s)
    ) ||
    restSegments.find((s) => !/^https?:\/\//i.test(s)) ||
    'Software / Full-Stack Engineering Role';

  const matchedStack = Array.from(
    new Set((sanitizedFullText.match(STACK_REGEX) || []).map((m) => m.trim()))
  ).slice(0, 8);

  const isRemote = /\bremote\b/i.test(headerLine) || /\bremote\b/i.test(sanitizedFullText.slice(0, 350));
  const country = inferCountryFromLocation(locationHint || (isRemote ? 'Global Remote' : ''), 'Global Remote');

  const roleOrNeed = matchedStack.length
    ? `${stripPersonalData(roleHint).slice(0, 140)} (${matchedStack.slice(0, 4).join(', ')})`
    : stripPersonalData(roleHint).slice(0, 200);

  return validateAndNormalizeLead({
    id: `hn:${item.id}`,
    source: 'hn_whoishiring',
    organisation,
    role_or_need: roleOrNeed,
    country,
    city: stripPersonalData(locationHint).slice(0, 80),
    language: inferLanguageCode(sanitizedFullText, 'EN'),
    url: companyUrl,
    public_contact_url: companyUrl !== hnItemUrl ? companyUrl : hnItemUrl,
    description: sanitizedFullText.slice(0, 1200),
    posted_at: item.time ? new Date(Number(item.time) * 1000).toISOString() : null,
    evidence: [
      {
        url: hnItemUrl,
        snippet: stripPersonalData(headerLine).slice(0, 280),
      },
    ],
    raw_source_attribution: HN_ATTRIBUTION,
    public_phone: '',
    public_email: '',
    category: 'hiring_thread',
    has_website: Boolean(companyUrl && companyUrl !== hnItemUrl),
    remote_friendly: isRemote && !/\b(us[\s-]*only|usa[\s-]*only)\b/i.test(headerLine),
    tags: matchedStack,
  });
}

async function readCache() {
  if (mongoose.connection.readyState === 1) {
    const doc = await CsLeadSourceCache.findOne({ source: 'hn_whoishiring', cacheKey: 'latest' })
      .lean()
      .catch(() => null);
    if (doc?.payload) {
      return {
        leads: doc.payload.leads || [],
        storyTitle: doc.payload.storyTitle || '',
        fetchedAt: new Date(doc.fetchedAt),
        expiresAt: new Date(doc.expiresAt),
      };
    }
  }
  return inMemoryHnCache;
}

async function writeCache({ leads, storyTitle }) {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + HN_CACHE_TTL_MS);
  inMemoryHnCache = { leads, storyTitle, fetchedAt: now, expiresAt };
  if (mongoose.connection.readyState === 1) {
    await CsLeadSourceCache.findOneAndUpdate(
      { source: 'hn_whoishiring', cacheKey: 'latest' },
      {
        $set: {
          source: 'hn_whoishiring',
          cacheKey: 'latest',
          payload: { leads, storyTitle },
          endpointUsed: HN_USER_URL,
          attribution: HN_ATTRIBUTION,
          fetchedAt: now,
          expiresAt,
        },
      },
      { upsert: true, new: true }
    ).catch(() => {});
  }
}

export async function fetchHnWhoIsHiringLeads({
  fetchImpl = fetch,
  skipCache = false,
  limit = 25,
} = {}) {
  const cached = !skipCache ? await readCache() : null;
  if (cached && cached.expiresAt.getTime() > Date.now() && cached.leads.length > 0) {
    return {
      source: 'hn_whoishiring',
      state: 'cached',
      cached: true,
      storyTitle: cached.storyTitle,
      attribution: HN_ATTRIBUTION,
      leads: cached.leads.slice(0, limit),
    };
  }

  try {
    const userRes = await fetchImpl(HN_USER_URL, {
      method: 'GET',
      headers: { Accept: 'application/json', 'User-Agent': HUB_USER_AGENT },
    });
    if (!userRes?.ok) throw new Error(`HN API returned HTTP ${userRes?.status || 'error'}`);
    const userJson = await userRes.json();
    const submitted = Array.isArray(userJson?.submitted) ? userJson.submitted.slice(0, 12) : [];

    let hiringStory = null;
    for (const storyId of submitted) {
      const sRes = await fetchImpl(HN_ITEM_URL(storyId), {
        method: 'GET',
        headers: { Accept: 'application/json', 'User-Agent': HUB_USER_AGENT },
      });
      if (!sRes?.ok) continue;
      const item = await sRes.json().catch(() => null);
      if (item && /who is hiring/i.test(String(item.title || '')) && Array.isArray(item.kids)) {
        hiringStory = item;
        break;
      }
    }

    if (!hiringStory) {
      throw new Error('Could not locate latest "Who is hiring" thread from HN API');
    }

    const commentIds = hiringStory.kids.slice(0, 35);
    const comments = await runWithConcurrency(
      commentIds,
      4,
      async (cid) => {
        try {
          const r = await fetchImpl(HN_ITEM_URL(cid), {
            method: 'GET',
            headers: { Accept: 'application/json', 'User-Agent': HUB_USER_AGENT },
          });
          return r?.ok ? r.json().catch(() => null) : null;
        } catch {
          return null;
        }
      }
    );

    const parsedLeads = [];
    for (const c of comments) {
      const parsed = parseHnHiringComment(c);
      if (parsed) parsedLeads.push(parsed);
    }

    await writeCache({ leads: parsedLeads, storyTitle: hiringStory.title });
    return {
      source: 'hn_whoishiring',
      state: 'ok',
      cached: false,
      storyTitle: hiringStory.title,
      attribution: HN_ATTRIBUTION,
      leads: parsedLeads.slice(0, limit),
    };
  } catch (err) {
    const stale = cached || (await readCache());
    if (stale?.leads?.length) {
      return {
        source: 'hn_whoishiring',
        state: 'stale_cached',
        cached: true,
        storyTitle: stale.storyTitle,
        attribution: HN_ATTRIBUTION,
        unavailableReason: `${err?.message || 'HN API unavailable'}; serving cached thread.`,
        leads: stale.leads.slice(0, limit),
      };
    }
    return {
      source: 'hn_whoishiring',
      state: 'failed',
      cached: false,
      attribution: HN_ATTRIBUTION,
      unavailableReason: err?.message || 'Hacker News API unavailable',
      leads: [],
    };
  }
}
