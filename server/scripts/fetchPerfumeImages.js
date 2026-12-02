import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import * as cheerio from 'cheerio';
import { connectDB } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { ScentItem } from '../src/modules/scent-guide/ScentItem.model.js';
import { ensureSeededScentCatalog } from '../src/modules/scent-guide/scentGuide.service.js';
import {
  assertSafeRemoteImageUrl,
  downloadRemoteImage,
  processAndStoreScentImage,
  removeStoredImageFiles,
} from '../src/modules/scent-guide/scentImageProcessor.js';
import { aiGateway } from '../src/services/aiGateway.service.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPORT_PATH = path.resolve(__dirname, './perfume-images-report.json');

const BOT_USER_AGENT =
  'RoomZeroScentGuideBot/1.0 (+https://roomzero.local; contact: admin@roomzero.local)';
const HOST_MIN_DELAY_MS = 1200;

const BAD_URL_OR_ALT_RE =
  /watermark|shutterstock|alamy|istockphoto|dreamstime|123rf|depositphotos|gettyimages|vectorstock|collage|notes[-_ ]?chart|pyramid|fragrantica|parfumo|basenotes|favicon|logo[-_.]|banner|placeholder|no[-_]?image|default[-_]?img|avatar|sprite|size[-_]?guide/i;

const BOX_HINT_RE =
  /\b(box|boxed|carton|packaging|in[-_ ]?carton|outer[-_ ]?box|with[-_ ]?box|nib|bnb)\b|packaging\.jpg|carton/i;
const BOTTLE_HINT_RE =
  /\b(bottle|flacon|unboxed|out[-_ ]?of[-_ ]?box|no[-_ ]?box|tester|sprayer|atomizer|vial|roll[-_ ]?on|oil[-_ ]?bottle)\b/i;

const STOP_WORDS = new Set([
  'perfume',
  'parfum',
  'eau',
  'de',
  'edp',
  'edt',
  'extrait',
  'concentrated',
  'oil',
  'attar',
  'travel',
  'decant',
  'for',
  'him',
  'her',
  'men',
  'women',
  'unisex',
  'pour',
  'homme',
  'femme',
  'spray',
  'the',
  'and',
  'collection',
]);

// State trackers per run
const hostLastRequestAt = new Map();
const robotsCache = new Map();
const blockedHosts = new Map(); // host -> reason
const sourceStats = {
  openBeautyFacts: { queried: 0, candidates: 0, saved: 0 },
  wikimediaCommons: { queried: 0, candidates: 0, saved: 0 },
  googleCse: { configured: Boolean(process.env.GOOGLE_CSE_API_KEY && process.env.GOOGLE_CSE_CX), queried: 0, candidates: 0, saved: 0 },
  bingImageSearch: { configured: Boolean(process.env.BING_IMAGE_SEARCH_KEY), queried: 0, candidates: 0, saved: 0 },
  serpApi: { configured: Boolean(process.env.SERPAPI_API_KEY), queried: 0, candidates: 0, saved: 0 },
  officialAndRetailerPages: { queried: 0, candidates: 0, saved: 0 },
  jumiaNigeria: { queried: 0, candidates: 0, saved: 0 },
};

function parseCliArgs(argv) {
  const args = {
    force: false,
    dryRun: false,
    only: '',
    limit: Infinity,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--force') args.force = true;
    else if (token === '--dry-run') args.dryRun = true;
    else if (token === '--only' && argv[i + 1]) {
      args.only = argv[i + 1];
      i += 1;
    } else if (token.startsWith('--only=')) {
      args.only = token.slice('--only='.length);
    } else if (token === '--limit' && argv[i + 1]) {
      args.limit = Number(argv[i + 1]) || Infinity;
      i += 1;
    } else if (token.startsWith('--limit=')) {
      args.limit = Number(token.slice('--limit='.length)) || Infinity;
    }
  }
  return args;
}

function normalizeWords(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getCoreTokens(item) {
  const cleanHouse = normalizeWords(item.house)
    .replace(/\(afnan\)/g, '')
    .split(' ')
    .filter((w) => w && w !== 'perfumes' && w !== 'london' && w !== 'paris');

  const cleanName = normalizeWords(item.name)
    .split(' ')
    .filter((w) => w && !STOP_WORDS.has(w) && w.length >= 2);

  return {
    houseTokens: [...new Set(cleanHouse)],
    nameTokens: [...new Set(cleanName)],
  };
}

function cleanProductQueryName(item) {
  let cleaned = String(item.name || '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\b(EDP|EDT|Eau de Parfum|Eau de Toilette)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const houseClean = String(item.house || '').replace(/\(afnan\)/i, '').trim();
  if (houseClean) {
    const escaped = houseClean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    cleaned = cleaned.replace(new RegExp(`^${escaped}\\s+`, 'i'), '').trim();
  }
  return cleaned || String(item.name || '').trim();
}

function hasExactWord(haystack, word) {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`\\b${escaped}\\b`, 'i').test(haystack);
}

const TOKEN_SYNONYMS = {
  royale: ['royal'],
  royal: ['royale'],
  noir: ['black', 'dark'],
  classic: ['him', 'men', 'original'],
  aqua: ['blue', 'ocean', 'fresh'],
  citrus: ['fresh', 'aqua', 'blue'],
  theoreme: ['theoreme', 'theorem'],
};

/**
 * Ensures candidate title actually refers to the target perfume (prevents Avanti/Avant mixups).
 */
function scoreCandidateRelevance(candidateText, item) {
  const norm = normalizeWords(candidateText);
  if (!norm) return 0;

  if (
    item.type !== 'body_mist' &&
    item.type !== 'oil_attar' &&
    /\b(body\s*spray|deo\b|deodorant|roll\s*on|body\s*lotion|shower\s*gel|air\s*freshener|room\s*spray)\b/i.test(norm)
  ) {
    return 0;
  }

  // Prevent gender swaps (e.g. matching "For Her" when looking for Pour Homme / masculine)
  if (item.genderStyle === 'masculine' && /\bfor\s+her\b|\bwomen\b|\bfemme\b/i.test(norm) && !/\bmen\b|\bhim\b|\bunisex\b/i.test(norm)) {
    return 0;
  }

  // Prevent flanker mismatches (e.g., matching "Turathi Electric" for "Turathi Blue", or "Asad Bourbon" for "Asad")
  const itemFullNorm = normalizeWords(`${item.house} ${item.name}`);
  const flankerWords = [
    'electric',
    'elixir',
    'bourbon',
    'qahwa',
    'dukhan',
    'rouge',
    'pink',
    'candy',
    'tous',
    'white',
    'blanche',
    'gold',
    'platine',
    'extreme',
    'absolu',
    'prive',
    'limited',
    'milestone',
    'sillage',
    'untold',
    'urban',
    'iconic',
    'intense',
    'bleu',
    'blue',
    'ice',
    'viper',
    'fire',
  ];
  for (const fw of flankerWords) {
    if (hasExactWord(norm, fw) && !hasExactWord(itemFullNorm, fw)) {
      return 0;
    }
  }

  const { houseTokens, nameTokens } = getCoreTokens(item);
  // Require exact house token (with Lattafa/Lataffa tolerance for OBF)
  const houseAliases = {
    lattafa: ['lattafa', 'lataffa'],
    'maison alhambra': ['maison', 'alhambra'],
    'ard al zaafaran': ['zaafaran', 'ard'],
    'rue broca (afnan)': ['rue', 'broca'],
    'zimaya (afnan)': ['zimaya'],
  };

  let houseHit = houseTokens.every((t) => hasExactWord(norm, t));
  if (!houseHit) {
    const aliasList = houseAliases[normalizeWords(item.house)];
    if (aliasList && aliasList.some((a) => hasExactWord(norm, a))) {
      houseHit = true;
    }
  }
  if (!houseHit) return 0;

  // Strip house words from nameTokens so Avanti doesn't self-satisfy "Avanti Classic" without "Classic"
  const distinctNameTokens = nameTokens.filter((t) => !houseTokens.includes(t));
  const checkTokens = distinctNameTokens.length > 0 ? distinctNameTokens : nameTokens;
  if (checkTokens.length === 0) return 2;

  let matchedCount = 0;
  for (const tok of checkTokens) {
    const alts = [tok, ...(TOKEN_SYNONYMS[tok] || [])];
    if (alts.some((alt) => hasExactWord(norm, alt) || (alt.length >= 4 && norm.includes(alt)))) {
      matchedCount += 1;
    }
  }

  const coverage = matchedCount / checkTokens.length;
  if (checkTokens.length === 2 && matchedCount < 2) return 0;
  if (checkTokens.length >= 3 && coverage < 0.6) return 0;
  if (checkTokens.length === 1 && matchedCount === 0) return 0;

  return 5 + Math.round(coverage * 10);
}

async function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForHostRateLimit(hostname, minDelayMs = HOST_MIN_DELAY_MS) {
  const prev = hostLastRequestAt.get(hostname) || 0;
  const elapsed = Date.now() - prev;
  if (elapsed < minDelayMs) {
    await sleep(minDelayMs - elapsed);
  }
  hostLastRequestAt.set(hostname, Date.now());
}

function parseRobotsTxt(rawText) {
  const lines = String(rawText || '').split(/\r?\n/);
  const rules = { '*': { allow: [], disallow: [], crawlDelay: 0 }, bot: { allow: [], disallow: [], crawlDelay: 0 } };
  let activeSection = null;

  for (const rawLine of lines) {
    const line = rawLine.split('#')[0].trim();
    if (!line) continue;
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const key = line.slice(0, colonIdx).trim().toLowerCase();
    const val = line.slice(colonIdx + 1).trim();

    if (key === 'user-agent') {
      const ua = val.toLowerCase();
      if (ua === '*') activeSection = '*';
      else if (ua.includes('roomzeroscentguidebot')) activeSection = 'bot';
      else activeSection = null;
    } else if (activeSection && rules[activeSection]) {
      if (key === 'disallow' && val) rules[activeSection].disallow.push(val);
      if (key === 'allow' && val) rules[activeSection].allow.push(val);
      if (key === 'crawl-delay') {
        const num = Number(val);
        if (Number.isFinite(num) && num > 0) rules[activeSection].crawlDelay = Math.min(num, 10);
      }
    }
  }
  return rules;
}

async function getRobotsPolicy(origin) {
  if (robotsCache.has(origin)) return robotsCache.get(origin);
  try {
    const host = new URL(origin).hostname;
    await waitForHostRateLimit(host, 600);
    const res = await fetch(`${origin}/robots.txt`, {
      headers: { 'User-Agent': BOT_USER_AGENT },
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) {
      const fallback = parseRobotsTxt('');
      robotsCache.set(origin, fallback);
      return fallback;
    }
    const text = await res.text();
    if (/Just a moment|cf-browser-verification|Access Denied/i.test(text)) {
      blockedHosts.set(host, `Blocked by anti-bot challenge at robots.txt (${res.status})`);
    }
    const parsed = parseRobotsTxt(text);
    robotsCache.set(origin, parsed);
    return parsed;
  } catch {
    const empty = parseRobotsTxt('');
    robotsCache.set(origin, empty);
    return empty;
  }
}

async function isRobotsAllowed(urlStr) {
  try {
    const parsedUrl = new URL(urlStr);
    const host = parsedUrl.hostname;
    if (blockedHosts.has(host)) return { allowed: false, crawlDelayMs: HOST_MIN_DELAY_MS };

    const policy = await getRobotsPolicy(parsedUrl.origin);
    if (blockedHosts.has(host)) return { allowed: false, crawlDelayMs: HOST_MIN_DELAY_MS };

    const active =
      policy.bot.disallow.length || policy.bot.allow.length ? policy.bot : policy['*'];
    const pathAndQuery = `${parsedUrl.pathname}${parsedUrl.search}`;

    let bestAllow = -1;
    let bestDisallow = -1;
    for (const rule of active.allow) {
      if (pathAndQuery.startsWith(rule)) bestAllow = Math.max(bestAllow, rule.length);
    }
    for (const rule of active.disallow) {
      if (rule === '/') bestDisallow = Math.max(bestDisallow, 1);
      else if (pathAndQuery.startsWith(rule)) bestDisallow = Math.max(bestDisallow, rule.length);
    }

    const allowed = bestAllow >= bestDisallow;
    const crawlDelayMs = Math.max(HOST_MIN_DELAY_MS, (active.crawlDelay || 0) * 1000);
    return { allowed, crawlDelayMs };
  } catch {
    return { allowed: false, crawlDelayMs: HOST_MIN_DELAY_MS };
  }
}

async function politeFetch(urlStr, { timeoutMs = 10000, accept = 'text/html,application/json,*/*' } = {}) {
  const parsed = await assertSafeRemoteImageUrl(urlStr);
  const host = parsed.hostname;
  if (blockedHosts.has(host)) return null;

  const { allowed, crawlDelayMs } = await isRobotsAllowed(urlStr);
  if (!allowed) return null;

  await waitForHostRateLimit(host, crawlDelayMs);

  let res;
  try {
    res = await fetch(urlStr, {
      headers: {
        'User-Agent': BOT_USER_AGENT,
        Accept: accept,
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    return null;
  }

  if (res.status === 403 || res.status === 429 || res.status === 503) {
    blockedHosts.set(host, `HTTP ${res.status} rate/bot restriction`);
    return null;
  }

  const text = await res.text().catch(() => '');
  if (/Just a moment|cf-browser-verification|captcha|Verify you are human/i.test(text)) {
    blockedHosts.set(host, 'Blocked by CAPTCHA/WAF protection');
    return null;
  }

  if (!res.ok) return null;
  return { status: res.status, text, url: res.url || urlStr };
}

function classifyCandidateLabel(candidate) {
  if (candidate.explicitLabel) return candidate.explicitLabel;
  const hay = `${candidate.url || ''} ${candidate.alt || ''} ${candidate.caption || ''}`;
  if (BOX_HINT_RE.test(hay) && !BOTTLE_HINT_RE.test(hay)) return 'in_carton';
  if (BOTTLE_HINT_RE.test(hay) && !BOX_HINT_RE.test(hay)) return 'out_of_carton';
  if (BOX_HINT_RE.test(hay)) return 'in_carton';
  if (candidate.isPrimaryHero) return 'out_of_carton';
  return 'other';
}

async function aiClassifyAmbiguousCandidates(item, candidates) {
  if (!env.GROQ_API_KEY || candidates.length <= 1) return candidates;
  const needAi = candidates.some((c) => !c.explicitLabel && c.label === 'other');
  if (!needAi) return candidates;

  try {
    const compact = candidates.slice(0, 6).map((c, idx) => ({
      idx,
      filename: path.basename((c.url || '').split('?')[0]),
      alt: (c.alt || '').slice(0, 90),
      heuristic: c.label,
    }));

    const aiRes = await aiGateway.completeWithGracefulFallback({
      feature: 'scent_image_classify',
      responseFormat: { type: 'json_object' },
      maxTokens: 250,
      messages: [
        {
          role: 'system',
          content:
            'Classify perfume product image candidates as "out_of_carton" (bottle itself), "in_carton" (perfume box/carton/packaging clearly present), or "other" (extra angle or unclear). NEVER guess "in_carton" unless filenames/alt cues support packaging/box. Reply JSON: {"labels":[{"idx":0,"label":"out_of_carton"|"in_carton"|"other"}]}',
        },
        {
          role: 'user',
          content: JSON.stringify({ perfume: `${item.house} ${item.name}`, candidates: compact }),
        },
      ],
      ruleFallbackFn: () => JSON.stringify({ labels: [] }),
    });

    if (aiRes?.isFallback) return candidates;
    const cleaned = String(aiRes.content || '').replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
    const parsed = JSON.parse(cleaned);
    if (!Array.isArray(parsed?.labels)) return candidates;

    for (const entry of parsed.labels) {
      const c = candidates[entry.idx];
      if (!c || c.explicitLabel) continue;
      if (['out_of_carton', 'in_carton', 'other'].includes(entry.label)) {
        // Double-guard: only accept AI's 'in_carton' if text hint plausibly mentions box/pack/carton or multi-angle gallery index >= 1
        if (entry.label === 'in_carton' && !BOX_HINT_RE.test(`${c.url} ${c.alt} ${c.caption}`)) {
          continue;
        }
        c.label = entry.label;
      }
    }
  } catch {
    // Graceful silent fallback
  }
  return candidates;
}

// ---------- SOURCE 1: Open Beauty Facts ----------
async function fetchOpenBeautyFactsCandidates(item) {
  sourceStats.openBeautyFacts.queried += 1;
  const cleanName = cleanProductQueryName(item);
  const queries = [`${item.house} ${cleanName}`];
  if (cleanName !== item.name) queries.push(`${item.house} ${item.name}`);

  const results = [];
  for (const q of queries.slice(0, 1)) {
    const apiUrl = `https://world.openbeautyfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(
      q
    )}&search_simple=1&action=process&json=1&page_size=6`;
    const resp = await politeFetch(apiUrl, { accept: 'application/json' });
    if (!resp) continue;

    let data;
    try {
      data = JSON.parse(resp.text);
    } catch {
      continue;
    }

    for (const prod of data?.products || []) {
      const title = `${prod.brands || ''} ${prod.product_name || ''} ${prod.generic_name || ''}`;
      if (scoreCandidateRelevance(title, item) <= 0) continue;

      const frontUrl =
        prod.selected_images?.front?.display?.en ||
        prod.selected_images?.front?.display?.fr ||
        (prod.selected_images?.front?.display && Object.values(prod.selected_images.front.display)[0]) ||
        prod.image_front_url;

      const packUrl =
        prod.selected_images?.packaging?.display?.en ||
        prod.selected_images?.packaging?.display?.fr ||
        (prod.selected_images?.packaging?.display && Object.values(prod.selected_images.packaging.display)[0]) ||
        prod.image_packaging_url;

      const prodUrl = `https://world.openbeautyfacts.org/product/${prod.code || prod._id || ''}`;
      const license = 'Open Beauty Facts (CC BY-SA 3.0)';

      if (frontUrl) {
        results.push({
          url: frontUrl,
          explicitLabel: 'out_of_carton',
          alt: `${title} bottle`,
          sourceUrl: prodUrl,
          sourceSite: 'Open Beauty Facts',
          license,
          attribution: prod.creator ? `Open Beauty Facts contributor (${prod.creator})` : 'Open Beauty Facts',
          origin: 'openBeautyFacts',
        });
      }
      if (packUrl && packUrl !== frontUrl) {
        results.push({
          url: packUrl,
          explicitLabel: 'in_carton',
          alt: `${title} packaging box`,
          sourceUrl: prodUrl,
          sourceSite: 'Open Beauty Facts',
          license,
          attribution: 'Open Beauty Facts contributor',
          origin: 'openBeautyFacts',
        });
      }
    }
  }
  sourceStats.openBeautyFacts.candidates += results.length;
  return results;
}

// ---------- SOURCE 2: Wikimedia Commons ----------
async function fetchWikimediaCandidates(item) {
  sourceStats.wikimediaCommons.queried += 1;
  const cleanName = cleanProductQueryName(item);
  const q = `${item.house} ${cleanName} perfume`;
  const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrlimit=5&gsrsearch=${encodeURIComponent(
    q
  )}&prop=imageinfo&iiprop=url|size|mime|extmetadata&format=json`;

  const resp = await politeFetch(url, { accept: 'application/json' });
  if (!resp) return [];

  let data;
  try {
    data = JSON.parse(resp.text);
  } catch {
    return [];
  }

  const results = [];
  const pages = Object.values(data?.query?.pages || {});
  for (const page of pages) {
    const info = page?.imageinfo?.[0];
    if (!info || !info.url) continue;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(info.mime)) continue;
    if ((info.width || 0) < 400 || (info.height || 0) < 400) continue;

    const title = page.title || '';
    const desc = info.extmetadata?.ImageDescription?.value || '';
    if (scoreCandidateRelevance(`${title} ${desc}`, item) <= 0) continue;

    const license = info.extmetadata?.LicenseShortName?.value || 'Wikimedia Commons';
    const rawArtist = String(info.extmetadata?.Artist?.value || '').replace(/<[^>]+>/g, '').trim();
    results.push({
      url: info.url,
      alt: title,
      isPrimaryHero: true,
      sourceUrl: info.descriptionurl || `https://commons.wikimedia.org/wiki/${encodeURIComponent(title)}`,
      sourceSite: 'Wikimedia Commons',
      license,
      attribution: rawArtist ? `Wikimedia Commons — ${rawArtist.slice(0, 80)}` : 'Wikimedia Commons',
      origin: 'wikimediaCommons',
    });
  }
  sourceStats.wikimediaCommons.candidates += results.length;
  return results;
}

// ---------- SOURCE 3: Optional API Keyed Search (Google CSE / Bing / SerpAPI) ----------
async function fetchOptionalSearchApiCandidates(item) {
  const results = [];
  const cleanName = cleanProductQueryName(item);
  const bottleQuery = `${item.house} ${cleanName} ${item.sizeMl || 100}ml perfume bottle`;
  const boxQuery = `${item.house} ${cleanName} ${item.sizeMl || 100}ml perfume box`;

  // Google Custom Search JSON API
  if (process.env.GOOGLE_CSE_API_KEY && process.env.GOOGLE_CSE_CX) {
    for (const [q, explicitLabel] of [[bottleQuery, 'out_of_carton'], [boxQuery, 'in_carton']]) {
      sourceStats.googleCse.queried += 1;
      try {
        const apiUrl = `https://www.googleapis.com/customsearch/v1?key=${encodeURIComponent(
          process.env.GOOGLE_CSE_API_KEY
        )}&cx=${encodeURIComponent(process.env.GOOGLE_CSE_CX)}&q=${encodeURIComponent(
          q
        )}&searchType=image&num=3`;
        const res = await fetch(apiUrl, { signal: AbortSignal.timeout(9000) });
        if (res.ok) {
          const data = await res.json();
          for (const it of data?.items || []) {
            if (!it.link || BAD_URL_OR_ALT_RE.test(`${it.link} ${it.title || ''}`)) continue;
            if ((it.image?.width || 0) < 400 || (it.image?.height || 0) < 400) continue;
            if (scoreCandidateRelevance(`${it.title || ''} ${it.snippet || ''}`, item) <= 0) continue;
            results.push({
              url: it.link,
              explicitLabel,
              alt: it.title || q,
              sourceUrl: it.image?.contextLink || it.link,
              sourceSite: it.displayLink || 'Google Custom Search',
              license: 'Check source site',
              origin: 'googleCse',
            });
          }
        }
      } catch {
        // non-fatal
      }
    }
    sourceStats.googleCse.candidates += results.filter((r) => r.origin === 'googleCse').length;
  }

  // Bing Image Search v7
  if (process.env.BING_IMAGE_SEARCH_KEY) {
    for (const [q, explicitLabel] of [[bottleQuery, 'out_of_carton'], [boxQuery, 'in_carton']]) {
      sourceStats.bingImageSearch.queried += 1;
      try {
        const apiUrl = `https://api.bing.microsoft.com/v7.0/images/search?q=${encodeURIComponent(
          q
        )}&count=4&minWidth=400&minHeight=400`;
        const res = await fetch(apiUrl, {
          headers: { 'Ocp-Apim-Subscription-Key': process.env.BING_IMAGE_SEARCH_KEY },
          signal: AbortSignal.timeout(9000),
        });
        if (res.ok) {
          const data = await res.json();
          for (const it of data?.value || []) {
            if (!it.contentUrl || BAD_URL_OR_ALT_RE.test(`${it.contentUrl} ${it.name || ''}`)) continue;
            if (scoreCandidateRelevance(it.name || '', item) <= 0) continue;
            results.push({
              url: it.contentUrl,
              explicitLabel,
              alt: it.name || q,
              sourceUrl: it.hostPageUrl || it.contentUrl,
              sourceSite: it.hostPageDisplayUrl || 'Bing Image Search',
              license: 'Check source site',
              origin: 'bingImageSearch',
            });
          }
        }
      } catch {
        // non-fatal
      }
    }
    sourceStats.bingImageSearch.candidates += results.filter((r) => r.origin === 'bingImageSearch').length;
  }

  // SerpAPI Google Images
  if (process.env.SERPAPI_API_KEY) {
    for (const [q, explicitLabel] of [[bottleQuery, 'out_of_carton'], [boxQuery, 'in_carton']]) {
      sourceStats.serpApi.queried += 1;
      try {
        const apiUrl = `https://serpapi.com/search.json?engine=google_images&q=${encodeURIComponent(
          q
        )}&api_key=${encodeURIComponent(process.env.SERPAPI_API_KEY)}&num=4`;
        const res = await fetch(apiUrl, { signal: AbortSignal.timeout(10000) });
        if (res.ok) {
          const data = await res.json();
          for (const it of data?.images_results || []) {
            if (!it.original || BAD_URL_OR_ALT_RE.test(`${it.original} ${it.title || ''}`)) continue;
            if ((it.original_width || 0) < 400 || (it.original_height || 0) < 400) continue;
            if (scoreCandidateRelevance(it.title || '', item) <= 0) continue;
            results.push({
              url: it.original,
              explicitLabel,
              alt: it.title || q,
              sourceUrl: it.link || it.original,
              sourceSite: it.source || 'SerpAPI Image Search',
              license: 'Check source site',
              origin: 'serpApi',
            });
          }
        }
      } catch {
        // non-fatal
      }
    }
    sourceStats.serpApi.candidates += results.filter((r) => r.origin === 'serpApi').length;
  }

  return results;
}

// ---------- SOURCE 4A: Official Brand & Crawlable Shopify Retailers ----------
const OFFICIAL_SHOPIFY_BRAND_STORES = [
  { origin: 'https://armaf.com', label: 'Armaf Official', matchHouse: /\barmaf\b/i },
  { origin: 'https://afnan.com', label: 'Afnan Official', matchHouse: /\b(afnan|rue broca|zimaya)\b/i },
  { origin: 'https://swissarabian.com', label: 'Swiss Arabian Official', matchHouse: /\bswiss arabian\b/i },
  { origin: 'https://lattafa-usa.com', label: 'Lattafa USA', matchHouse: /\b(lattafa|maison alhambra)\b/i },
  { origin: 'https://alrashad.com', label: 'Al-Rashad (Al-Rehab)', matchHouse: /\bal-?rehab\b/i },
];

const RETAILER_SHOPIFY_STORES = [
  { origin: 'https://www.oudstore.com', label: 'OudStore' },
  { origin: 'https://intenseoud.com', label: 'Intense Oud' },
  { origin: 'https://perfumeonline.ca', label: 'PerfumeOnline' },
  { origin: 'https://www.essenza.ng', label: 'Essenza Nigeria' },
  { origin: 'https://tripletraders.com', label: 'TripleTraders' },
];

async function fetchShopifyCandidates(item) {
  const cleanName = cleanProductQueryName(item);
  const queryVariants = [
    `${item.house.replace(/\(afnan\)/i, '').trim()} ${cleanName}`,
    cleanName,
  ];

  const storesToCheck = [
    ...OFFICIAL_SHOPIFY_BRAND_STORES.filter((s) => s.matchHouse.test(item.house)),
    ...RETAILER_SHOPIFY_STORES,
  ];

  const allCandidates = [];
  const seenUrls = new Set();

  for (const store of storesToCheck) {
    const host = new URL(store.origin).hostname;
    if (blockedHosts.has(host)) continue;

    for (const qText of queryVariants.slice(0, 1)) {
      sourceStats.officialAndRetailerPages.queried += 1;
      const suggestUrl = `${store.origin}/search/suggest.json?q=${encodeURIComponent(
        qText
      )}&resources[type]=product&resources[limit]=5`;
      const suggestResp = await politeFetch(suggestUrl, { accept: 'application/json' });
      if (!suggestResp) continue;

      let suggestJson;
      try {
        suggestJson = JSON.parse(suggestResp.text);
      } catch {
        continue;
      }

      const products = suggestJson?.resources?.results?.products || [];
      const ranked = products
        .map((p) => ({
          prod: p,
          score: scoreCandidateRelevance(`${p.vendor || ''} ${p.title || ''}`, item),
        }))
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score);

      for (const { prod } of ranked.slice(0, 2)) {
        const rawImg = prod.featured_image?.url || prod.image;
        if (!rawImg) continue;
        let absUrl = rawImg.startsWith('//') ? `https:${rawImg}` : rawImg;
        absUrl = absUrl.replace(/([?&]width=)\d+/i, '$11000');
        if (seenUrls.has(absUrl) || BAD_URL_OR_ALT_RE.test(`${absUrl} ${prod.title || ''}`)) {
          continue;
        }
        seenUrls.add(absUrl);
        const cleanRel = String(prod.url || '').split('?')[0];
        const productPageUrl = cleanRel
          ? `${store.origin}${cleanRel.startsWith('/') ? cleanRel : `/${cleanRel}`}`
          : store.origin;

        allCandidates.push({
          url: absUrl,
          alt: prod.featured_image?.alt || prod.title || qText,
          isPrimaryHero: allCandidates.length === 0,
          sourceUrl: productPageUrl,
          sourceSite: store.label,
          license: 'Brand / Retailer Catalog Listing (personal reference)',
          origin: 'officialAndRetailerPages',
        });
      }
    }

    const hasOut = allCandidates.some((c) => classifyCandidateLabel(c) === 'out_of_carton');
    const hasIn = allCandidates.some((c) => classifyCandidateLabel(c) === 'in_carton');
    if (hasOut && hasIn && allCandidates.length >= 3) break;
    if (allCandidates.length >= 4) break;
  }

  sourceStats.officialAndRetailerPages.candidates += allCandidates.length;
  return allCandidates;
}

// ---------- SOURCE 4B: Jumia Nigeria & BuyBetter Nigeria ----------
async function fetchJumiaNigeriaCandidates(item) {
  if (blockedHosts.has('www.jumia.com.ng')) return [];
  sourceStats.jumiaNigeria.queried += 1;

  const cleanName = cleanProductQueryName(item);
  const firstWord = cleanName.split(/\s+/)[0] || '';
  const queries = [];
  const smallVar = (item.variants || []).find((v) => v.sizeBucket === 'small');
  const houseClean = item.house.replace(/\(afnan\)/i, '').trim();

  if (smallVar) {
    queries.push(`${houseClean} ${cleanName} ${smallVar.sizeMl}ml`);
  }
  queries.push(`${houseClean} ${cleanName}`);
  if (firstWord && firstWord.toLowerCase() !== cleanName.toLowerCase()) {
    queries.push(`${houseClean} ${firstWord}`);
  }
  if (/avanti|imperio|riggs|smart collection|al-?rehab/i.test(houseClean)) {
    queries.push(`${houseClean} perfume`);
  }
  const uniqueQueries = [...new Set(queries)];

  const candidates = [];

  for (const q of uniqueQueries) {
    const searchUrl = `https://www.jumia.com.ng/catalog/?q=${encodeURIComponent(q)}`;
    const searchResp = await politeFetch(searchUrl, { accept: 'text/html' });
    if (!searchResp) continue;

    const $ = cheerio.load(searchResp.text);
    const matches = [];
    $('article.prd a.core, a.core[href$=".html"]').each((_, el) => {
      const href = $(el).attr('href');
      const title =
        $(el).find('h3.name').text().trim() ||
        $(el).attr('data-ga4-item_name') ||
        href?.replace(/[/-]/g, ' ') ||
        '';
      if (!href || !href.endsWith('.html')) return;
      const score = scoreCandidateRelevance(`${title} ${href}`, item);
      if (score > 0) {
        matches.push({ href, title, score });
      }
    });

    matches.sort((a, b) => b.score - a.score);
    if (matches.length === 0) continue;

    for (const match of matches.slice(0, 2)) {
      const topHref = match.href;
      const prodUrl = topHref.startsWith('http') ? topHref : `https://www.jumia.com.ng${topHref}`;
      const prodResp = await politeFetch(prodUrl, { accept: 'text/html' });
      if (!prodResp) continue;

      const $p = cheerio.load(prodResp.text);
      const seenUrls = new Set();

      const pushJumiaImg = (rawUrl, alt = '', isHero = false) => {
        if (!rawUrl || seenUrls.has(rawUrl)) return;
        const highRes = rawUrl.replace(/\/fit-in\/\d+x\d+\//i, '/fit-in/680x680/');
        if (seenUrls.has(highRes)) return;
        if (BAD_URL_OR_ALT_RE.test(`${highRes} ${alt}`)) return;
        seenUrls.add(rawUrl);
        seenUrls.add(highRes);
        candidates.push({
          url: highRes,
          alt: alt || match.title,
          isPrimaryHero: isHero,
          sourceUrl: prodUrl,
          sourceSite: 'Jumia Nigeria',
          license: 'Retailer Listing (personal reference)',
          origin: 'jumiaNigeria',
        });
      };

      const ogImg = $p('meta[property="og:image"]').attr('content');
      if (ogImg) pushJumiaImg(ogImg, match.title, candidates.length === 0);

      $p('a[href*="ng.jumia.is/unsafe"], img[data-src*="ng.jumia.is/unsafe"], img[src*="ng.jumia.is/unsafe"]').each(
        (idx, el) => {
          const $el = $p(el);
          const u = $el.attr('href') || $el.attr('data-src') || $el.attr('src');
          const alt = $el.attr('alt') || match.title;
          if (u && !/\/cms\//i.test(u)) {
            pushJumiaImg(u, alt, idx === 0 && candidates.length === 0);
          }
        }
      );

      if (candidates.length >= 3) break;
    }

    if (candidates.length >= 3) break;
  }

  sourceStats.jumiaNigeria.candidates += candidates.length;
  return candidates;
}

async function sourceImagesForPerfume(item, { dryRun = false, existingImages = [] }) {
  const gathered = [];
  const collect = async (fn) => {
    const items = await fn(item);
    for (const c of items) {
      if (!gathered.some((g) => g.url === c.url)) {
        gathered.push({
          ...c,
          label: classifyCandidateLabel(c),
        });
      }
    }
  };

  // Strict Waterfall Order from Requirements:
  // 1. Open Beauty Facts & Wikimedia Commons
  await collect(fetchOpenBeautyFactsCandidates);
  await collect(fetchWikimediaCandidates);

  const hasBottle = () => gathered.some((c) => c.label === 'out_of_carton');
  const hasCarton = () => gathered.some((c) => c.label === 'in_carton');

  // 2. Optional Image Search API (if env keys are set)
  if (!hasBottle() || !hasCarton()) {
    await collect(fetchOptionalSearchApiCandidates);
  }

  // 3. Polite Official Brand & Crawlable Retailer Product Pages + Jumia Nigeria
  if (!hasBottle() || !hasCarton()) {
    await collect(fetchShopifyCandidates);
  }
  if (!hasBottle() || !hasCarton() || gathered.length === 0) {
    await collect(fetchJumiaNigeriaCandidates);
  }

  // Optional AI text classification pass for remaining ambiguous candidates
  await aiClassifyAmbiguousCandidates(item, gathered);

  // Order candidates: out_of_carton first, then in_carton, then other
  const labelRank = { out_of_carton: 0, in_carton: 1, other: 2 };
  gathered.sort((a, b) => (labelRank[a.label] ?? 2) - (labelRank[b.label] ?? 2));

  // Choose best up to: 1 out_of_carton, 1 in_carton, + 2 other angles (total max 4)
  const slotCounts = {
    out_of_carton: existingImages.filter((i) => i.label === 'out_of_carton').length,
    in_carton: existingImages.filter((i) => i.label === 'in_carton').length,
    other: existingImages.filter((i) => i.label === 'other').length,
  };
  const chosen = [];
  const existingHashes = existingImages.map((i) => i.sha256).filter(Boolean);

  for (const cand of gathered) {
    if (chosen.length >= 4) break;
    if (cand.label === 'out_of_carton' && slotCounts.out_of_carton >= 1) continue;
    if (cand.label === 'in_carton' && slotCounts.in_carton >= 1) continue;
    if (cand.label === 'other' && slotCounts.other >= 2) continue;

    if (dryRun) {
      slotCounts[cand.label] += 1;
      chosen.push({
        dryRun: true,
        label: cand.label,
        url: cand.url,
        sourceSite: cand.sourceSite,
        sourceUrl: cand.sourceUrl,
      });
      continue;
    }

    try {
      const downloaded = await downloadRemoteImage(cand.url, {
        userAgent: BOT_USER_AGENT,
        referer: cand.sourceUrl,
      });
      const idx = slotCounts[cand.label] + 1;
      const stored = await processAndStoreScentImage({
        buffer: downloaded.buffer,
        slug: item.slug,
        label: cand.label,
        index: idx,
        isPrivate: false,
        enforceMinSize: true,
        minDimension: 400,
        sourceUrl: cand.sourceUrl || downloaded.finalUrl,
        sourceSite: cand.sourceSite || '',
        license: cand.license || '',
        attribution: cand.attribution || '',
        caption: cand.alt ? String(cand.alt).slice(0, 100) : '',
        order: chosen.length,
        existingHashes,
      });

      existingHashes.push(stored.sha256);
      slotCounts[cand.label] += 1;
      chosen.push(stored);
      if (cand.origin && sourceStats[cand.origin]) {
        sourceStats[cand.origin].saved += 1;
      }
    } catch (err) {
      // Skip undersized, duplicate, blocked, or corrupt candidate cleanly
      if (err.httpStatus === 403 || err.httpStatus === 429) {
        try {
          blockedHosts.set(new URL(cand.url).hostname, `CDN returned HTTP ${err.httpStatus}`);
        } catch {
          // ignore
        }
      }
    }
  }

  return { chosen, totalCandidates: gathered.length };
}

async function run() {
  const args = parseCliArgs(process.argv.slice(2));
  console.log('[PerfumeImageFetcher] Starting with options:', args);

  await connectDB();
  await ensureSeededScentCatalog();

  const allItems = await ScentItem.find({ isCustom: { $ne: true } })
    .sort({ house: 1, name: 1 })
    .lean();

  let targets = allItems;
  if (args.only) {
    const q = args.only.toLowerCase();
    targets = targets.filter(
      (i) =>
        i.slug.toLowerCase().includes(q) ||
        i.name.toLowerCase().includes(q) ||
        `${i.house} ${i.name}`.toLowerCase().includes(q)
    );
  }
  if (Number.isFinite(args.limit)) {
    targets = targets.slice(0, args.limit);
  }

  console.log(`[PerfumeImageFetcher] Targeting ${targets.length} catalog perfume(s)...`);

  const reportEntries = [];
  let processedCount = 0;

  for (const item of targets) {
    processedCount += 1;
    const existing = Array.isArray(item.images) ? item.images : [];
    const hasOut = existing.some((img) => img.label === 'out_of_carton');
    const hasIn = existing.some((img) => img.label === 'in_carton');

    if (!args.force && hasOut && hasIn) {
      console.log(`  [${processedCount}/${targets.length}] SKIP ${item.house} ${item.name} (already has bottle + carton)`);
      reportEntries.push({
        slug: item.slug,
        house: item.house,
        name: item.name,
        skipped: true,
        labels: existing.map((i) => i.label),
      });
      continue;
    }

    console.log(`  [${processedCount}/${targets.length}] Sourcing: ${item.house} — ${item.name} (${item.sizeMl}ml)...`);
    const existingForMerge = args.force ? [] : existing;
    const { chosen, totalCandidates } = await sourceImagesForPerfume(item, {
      dryRun: args.dryRun,
      existingImages: existingForMerge,
    });

    if (!args.dryRun && chosen.length > 0) {
      if (args.force) {
        const keepFilenames = new Set(
          chosen.flatMap((img) =>
            [img.thumbUrl, img.cardUrl, img.detailUrl, img.fallbackUrl, img.filename]
              .filter(Boolean)
              .map((u) => path.basename(String(u)))
          )
        );
        for (const oldImg of existing) {
          const oldNames = [oldImg.thumbUrl, oldImg.cardUrl, oldImg.detailUrl, oldImg.fallbackUrl, oldImg.filename]
            .filter(Boolean)
            .map((u) => path.basename(String(u)));
          const overlapsNew = oldNames.some((n) => keepFilenames.has(n));
          if (!overlapsNew) {
            await removeStoredImageFiles(oldImg, { isPrivate: false, slug: item.slug });
          }
        }
      }
      const merged = [...existingForMerge, ...chosen].map((img, idx) => ({ ...img, order: idx }));
      await ScentItem.updateOne({ _id: item._id }, { $set: { images: merged } });
    }

    const finalLabels = chosen.map((c) => c.label);
    console.log(
      `     -> ${args.dryRun ? '[DRY RUN] ' : ''}Saved ${chosen.length}/${totalCandidates} candidates [${finalLabels.join(', ') || 'none'}]`
    );

    reportEntries.push({
      slug: item.slug,
      house: item.house,
      name: item.name,
      skipped: false,
      candidateCount: totalCandidates,
      savedCount: chosen.length,
      labels: finalLabels,
      sources: [...new Set(chosen.map((c) => c.sourceSite).filter(Boolean))],
      missingCarton: !finalLabels.includes('in_carton'),
      missingBottle: !finalLabels.includes('out_of_carton'),
    });
  }

  // Re-query DB to compile exact final coverage stats across entire catalog
  const finalCatalog = await ScentItem.find({ isCustom: { $ne: true } }).lean();
  const coverage = {
    totalCatalog: finalCatalog.length,
    bothBottleAndCarton: 0,
    bottleOnly: 0,
    cartonOnly: 0,
    otherOnly: 0,
    none: 0,
    missingAllImages: [],
    missingCartonOnly: [],
    missingBottleOnly: [],
  };

  for (const doc of finalCatalog) {
    const imgs = doc.images || [];
    const hasBottle = imgs.some((i) => i.label === 'out_of_carton');
    const hasCarton = imgs.some((i) => i.label === 'in_carton');
    if (hasBottle && hasCarton) coverage.bothBottleAndCarton += 1;
    else if (hasBottle) {
      coverage.bottleOnly += 1;
      coverage.missingCartonOnly.push(`${doc.house} — ${doc.name} (${doc.slug})`);
    } else if (hasCarton) {
      coverage.cartonOnly += 1;
      coverage.missingBottleOnly.push(`${doc.house} — ${doc.name} (${doc.slug})`);
    } else if (imgs.length > 0) {
      coverage.otherOnly += 1;
    } else {
      coverage.none += 1;
      coverage.missingAllImages.push(`${doc.house} — ${doc.name} (${doc.slug})`);
    }
  }

  const reportPayload = {
    generatedAt: new Date().toISOString(),
    dryRun: args.dryRun,
    coverage,
    sourceStats,
    blockedSources: Object.fromEntries(blockedHosts),
    recommendedEnvVarsForHigherCoverage: [
      'GOOGLE_CSE_API_KEY + GOOGLE_CSE_CX (Google Programmable Search JSON API)',
      'BING_IMAGE_SEARCH_KEY (Azure Bing Image Search v7)',
      'SERPAPI_API_KEY (SerpAPI Google Images)',
    ],
    items: reportEntries,
  };

  if (!args.dryRun) {
    await fs.writeFile(REPORT_PATH, JSON.stringify(reportPayload, null, 2), 'utf8');
    console.log(`[PerfumeImageFetcher] Report written to ${REPORT_PATH}`);
  } else {
    console.log('[PerfumeImageFetcher] Dry-run summary:', JSON.stringify(reportPayload, null, 2));
  }

  await mongoose.disconnect();
}

run().catch((err) => {
  console.error('[PerfumeImageFetcher] Fatal error:', err);
  process.exit(1);
});
