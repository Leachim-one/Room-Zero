import mongoose from 'mongoose';
import { CsLeadSourceCache } from '../models/CsLeadSourceCache.js';
import { env } from '../config/env.js';
import { HUB_USER_AGENT } from './auditFetcher.service.js';

export const OSM_ATTRIBUTION = '© OpenStreetMap contributors';

export const DEFAULT_OVERPASS_ENDPOINTS = Object.freeze([
  'https://overpass-api.de/api/interpreter',
  'https://ovp.dresel.systems/api-af/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
]);

export const OVERPASS_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
export const OVERPASS_RETRY_DELAYS_MS = Object.freeze([1000, 2000, 4000]);
export const OVERPASS_MAX_ATTEMPTS_PER_ENDPOINT = 3;
export const OVERPASS_REQUEST_TIMEOUT_MS = 12000;

export const CITY_PRESETS = Object.freeze([
  // Benin (FR)
  {
    id: 'cotonou_bj',
    label: 'Cotonou, Benin',
    country: 'Benin',
    city: 'Cotonou',
    region: 'West Africa',
    language: 'FR',
    lat: 6.3703,
    lng: 2.3912,
    radiusM: 9000,
    bbox: [6.34, 2.34, 6.41, 2.475],
  },
  {
    id: 'porto_novo_bj',
    label: 'Porto-Novo, Benin',
    country: 'Benin',
    city: 'Porto-Novo',
    region: 'West Africa',
    language: 'FR',
    lat: 6.4969,
    lng: 2.6289,
    radiusM: 7000,
    bbox: [6.45, 2.58, 6.53, 2.675],
  },
  {
    id: 'calavi_bj',
    label: 'Abomey-Calavi, Benin',
    country: 'Benin',
    city: 'Abomey-Calavi',
    region: 'West Africa',
    language: 'FR',
    lat: 6.4485,
    lng: 2.3557,
    radiusM: 7000,
    bbox: [6.41, 2.3, 6.505, 2.395],
  },
  // Nigeria (EN)
  {
    id: 'lagos_ng',
    label: 'Lagos, Nigeria',
    country: 'Nigeria',
    city: 'Lagos',
    region: 'West Africa',
    language: 'EN',
    lat: 6.5244,
    lng: 3.3792,
    radiusM: 12000,
    bbox: [6.415, 3.31, 6.645, 3.52],
  },
  {
    id: 'abuja_ng',
    label: 'Abuja, Nigeria',
    country: 'Nigeria',
    city: 'Abuja',
    region: 'West Africa',
    language: 'EN',
    lat: 9.0765,
    lng: 7.3986,
    radiusM: 12000,
    bbox: [8.995, 7.38, 9.135, 7.54],
  },
  {
    id: 'ibadan_ng',
    label: 'Ibadan, Nigeria',
    country: 'Nigeria',
    city: 'Ibadan',
    region: 'West Africa',
    language: 'EN',
    lat: 7.3775,
    lng: 3.947,
    radiusM: 10000,
    bbox: [7.32, 3.84, 7.46, 3.98],
  },
  {
    id: 'ph_ng',
    label: 'Port Harcourt, Nigeria',
    country: 'Nigeria',
    city: 'Port Harcourt',
    region: 'West Africa',
    language: 'EN',
    lat: 4.8156,
    lng: 7.0498,
    radiusM: 10000,
    bbox: [4.75, 6.96, 4.89, 7.11],
  },
  // Wider Africa & Global hubs
  {
    id: 'accra_gh',
    label: 'Accra, Ghana',
    country: 'Ghana',
    city: 'Accra',
    region: 'West Africa',
    language: 'EN',
    lat: 5.6037,
    lng: -0.187,
    radiusM: 10000,
    bbox: [5.52, -0.265, 5.65, -0.115],
  },
  {
    id: 'dakar_sn',
    label: 'Dakar, Senegal',
    country: 'Senegal',
    city: 'Dakar',
    region: 'West Africa',
    language: 'FR',
    lat: 14.7167,
    lng: -17.4677,
    radiusM: 9000,
    bbox: [14.655, -17.495, 14.76, -17.39],
  },
  {
    id: 'nairobi_ke',
    label: 'Nairobi, Kenya',
    country: 'Kenya',
    city: 'Nairobi',
    region: 'East Africa',
    language: 'EN',
    lat: -1.2921,
    lng: 36.8219,
    radiusM: 10000,
    bbox: [-1.335, 36.75, -1.235, 36.885],
  },
  {
    id: 'kigali_rw',
    label: 'Kigali, Rwanda',
    country: 'Rwanda',
    city: 'Kigali',
    region: 'East Africa',
    language: 'EN',
    lat: -1.9441,
    lng: 30.0619,
    radiusM: 8000,
    bbox: [-1.995, 30.03, -1.915, 30.145],
  },
  {
    id: 'capetown_za',
    label: 'Cape Town, South Africa',
    country: 'South Africa',
    city: 'Cape Town',
    region: 'Southern Africa',
    language: 'EN',
    lat: -33.9249,
    lng: 18.4241,
    radiusM: 9000,
    bbox: [-33.975, 18.38, -33.89, 18.49],
  },
  {
    id: 'london_gb',
    label: 'London, United Kingdom',
    country: 'United Kingdom',
    city: 'London',
    region: 'Europe',
    language: 'EN',
    lat: 51.515,
    lng: -0.105,
    radiusM: 6000,
    bbox: [51.49, -0.155, 51.545, -0.055],
  },
  {
    id: 'berlin_de',
    label: 'Berlin, Germany',
    country: 'Germany',
    city: 'Berlin',
    region: 'Europe',
    language: 'Other',
    lat: 52.52,
    lng: 13.405,
    radiusM: 6000,
    bbox: [52.485, 13.35, 52.545, 13.45],
  },
]);

// Runtime state: 1-slot serializer, in-flight deduplicator, in-memory cache fallback, and health registry
let overpassSlotTail = Promise.resolve();
const IN_FLIGHT_OVERPASS = new Map();
const IN_MEMORY_OSM_CACHE = new Map();
const ENDPOINT_HEALTH_MAP = new Map();

function enqueueOverpassSlot(fn) {
  const run = overpassSlotTail.then(fn, fn);
  overpassSlotTail = run.then(
    () => {},
    () => {}
  );
  return run;
}

export function getConfiguredOverpassEndpoints(overrideList = null) {
  if (Array.isArray(overrideList) && overrideList.length > 0) {
    return overrideList.map((u) => String(u || '').trim()).filter((u) => /^https?:\/\//i.test(u));
  }
  const raw = String(process.env.OVERPASS_ENDPOINTS || env.OVERPASS_ENDPOINTS || '').trim();
  const parsed = raw
    .split(',')
    .map((u) => u.trim())
    .filter((u) => /^https?:\/\//i.test(u));
  return parsed.length > 0 ? parsed : [...DEFAULT_OVERPASS_ENDPOINTS];
}

export function parseRetryAfterMs(headerVal) {
  if (!headerVal) return 0;
  const trimmed = String(headerVal).trim();
  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    return Math.max(0, Math.round(Number(trimmed) * 1000));
  }
  const parsedDate = Date.parse(trimmed);
  if (!Number.isNaN(parsedDate)) {
    return Math.max(0, parsedDate - Date.now());
  }
  return 0;
}

export function detectOverpassBodyError(rawText = '', json = null) {
  if (json && typeof json === 'object') {
    if (typeof json.remark === 'string' && /(runtime error|timed out|too busy|out of memory|error|dispatcher)/i.test(json.remark)) {
      return json.remark.trim();
    }
    if (typeof json.error === 'string' && json.error.trim()) {
      return json.error.trim();
    }
  }
  const txt = String(rawText || '').trim();
  if (!txt) return 'Empty Overpass response body';
  if (/^<\s*(!doctype|html|\?xml)/i.test(txt)) {
    const remarkMatch = txt.match(/<remark>([^<]+)<\/remark>/i) || txt.match(/<strong[^>]*>([^<]+)<\/strong>/i);
    if (remarkMatch) return remarkMatch[1].trim();
    if (/(runtime error|rate[_ ]?limited|too many requests|gateway|timeout|error)/i.test(txt)) {
      return 'Overpass returned HTML/XML error body';
    }
    if (!json) return 'Overpass returned non-JSON HTML/XML page';
  }
  return null;
}

export function buildOverpassBboxQuery(citySpec, category = 'all', limit = 100) {
  const safeLimit = Math.max(10, Math.min(100, Number(limit) || 100));
  const bboxArr =
    Array.isArray(citySpec?.bbox) && citySpec.bbox.length === 4
      ? citySpec.bbox
      : [
          Number(citySpec.lat) - 0.05,
          Number(citySpec.lng) - 0.05,
          Number(citySpec.lat) + 0.05,
          Number(citySpec.lng) + 0.05,
        ];
  const bboxHeader = `[bbox:${bboxArr.join(',')}]`;
  const cat = String(category || 'all').trim().toLowerCase();

  let clauses = '';
  if (cat === 'clinic' || cat === 'hospital') {
    clauses = `  nwr["name"]["amenity"~"^(clinic|hospital|doctors)$"];`;
  } else if (cat === 'pharmacy') {
    clauses = `  nwr["name"]["amenity"="pharmacy"];`;
  } else if (cat === 'hotel') {
    clauses = `  nwr["name"]["tourism"~"^(hotel|guest_house|hostel|motel)$"];`;
  } else if (cat === 'restaurant') {
    clauses = `  nwr["name"]["amenity"~"^(restaurant|cafe|fast_food)$"];`;
  } else if (cat === 'school') {
    clauses = `  nwr["name"]["amenity"~"^(school|college|university|kindergarten)$"];`;
  } else if (cat === 'office') {
    clauses = `  nwr["name"]["office"];`;
  } else if (cat === 'logistics') {
    clauses = [
      `  nwr["name"]["office"~"^(logistics|transport|courier|shipping)$"];`,
      `  nwr["name"]["amenity"="post_office"];`,
      `  nwr["name"]["shop"~"^(wholesale|trade)$"];`,
    ].join('\n');
  } else if (cat === 'shop') {
    clauses = `  nwr["name"]["shop"];`;
  } else {
    // Narrow commercial categories combining businesses with AND without websites
    clauses = [
      `  nwr["name"]["amenity"~"^(clinic|hospital|pharmacy|school|college|university|restaurant|cafe|bank)$"];`,
      `  nwr["name"]["tourism"~"^(hotel|guest_house)$"];`,
      `  nwr["name"]["office"];`,
      `  nwr["name"]["shop"~"^(supermarket|electronics|pharmacy|clothes|hardware|beauty|bakery|car_repair|furniture|mobile_phone)$"];`,
    ].join('\n');
  }

  return `[out:json][timeout:25]${bboxHeader};\n(\n${clauses}\n);\nout center tags ${safeLimit};`;
}

function defaultSleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeWebsiteTag(tags = {}) {
  const raw = String(
    tags.website || tags['contact:website'] || tags.url || tags['website:en'] || tags['website:fr'] || ''
  ).trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) return raw;
  return `https://${raw}`;
}

export function mapOverpassElementsToRawLeads(elements = [], citySpec) {
  const seen = new Set();
  const mapped = [];

  for (const el of elements) {
    const tags = el?.tags || {};
    const businessName = String(tags.name || '').trim();
    if (!businessName) continue;

    const websiteUrl = normalizeWebsiteTag(tags);
    const dedupeKey = websiteUrl
      ? `url:${websiteUrl.toLowerCase()}`
      : `name:${businessName.toLowerCase()}:${citySpec.city.toLowerCase()}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const category = String(
      tags.amenity || tags.office || tags.tourism || tags.shop || tags.craft || 'business'
    ).trim();
    const centerLat = el?.center?.lat ?? el?.lat ?? null;
    const centerLng = el?.center?.lon ?? el?.lon ?? null;

    mapped.push({
      externalOsmId: `${el.type || 'node'}:${el.id}`,
      osmNodeUrl: `https://www.openstreetmap.org/${el.type || 'node'}/${el.id}`,
      businessName,
      category,
      country: citySpec.country,
      city: String(tags['addr:city'] || citySpec.city || '').trim(),
      region: citySpec.region || '',
      language: citySpec.language || 'EN',
      websiteUrl,
      hasWebsite: Boolean(websiteUrl),
      publicPhone: String(tags.phone || tags['contact:phone'] || tags['contact:whatsapp'] || '').trim(),
      publicEmail: String(tags.email || tags['contact:email'] || '').trim(),
      address: [tags['addr:street'], tags['addr:housenumber'], tags['addr:suburb'], tags['addr:city']]
        .filter(Boolean)
        .join(', '),
      openingHours: String(tags.opening_hours || '').trim(),
      lat: centerLat,
      lng: centerLng,
      source: 'osm_overpass',
      rawSourceAttribution: OSM_ATTRIBUTION,
    });
  }

  return mapped;
}

export function resolveEndpointsForCity(endpointList = [], citySpec = null, respectRuntimeHealth = false) {
  const mapped = endpointList.map((ep) => {
    if (ep.includes('ovp.dresel.systems/api-af/interpreter') && citySpec?.region === 'Europe') {
      return 'https://ovp.dresel.systems/api/interpreter';
    }
    return ep;
  });
  if (!respectRuntimeHealth) return mapped;
  const recentMs = 10 * 60 * 1000;
  const now = Date.now();
  return [...mapped].sort((a, b) => {
    const ha = ENDPOINT_HEALTH_MAP.get(a);
    const hb = ENDPOINT_HEALTH_MAP.get(b);
    const score = (h) => {
      if (!h?.checkedAt) return 1;
      if (now - Date.parse(h.checkedAt) > recentMs) return 1;
      return h.ok ? 2 : 0;
    };
    return score(hb) - score(ha);
  });
}

/**
 * Runtime mirror health verifier using a minimal lightweight Overpass POST query.
 */
export async function verifyOverpassEndpointsHealth({
  endpoints = null,
  fetchImpl = fetch,
  timeoutMs = 7000,
} = {}) {
  const list = getConfiguredOverpassEndpoints(endpoints);
  const results = [];
  const probeBody = `data=${encodeURIComponent('[out:json][timeout:4];out;')}`;

  for (const ep of list) {
    const started = Date.now();
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    let ok = false;
    let statusCode = null;
    let error = '';
    try {
      const res = await fetchImpl(ep, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
          Accept: 'application/json',
          'User-Agent': HUB_USER_AGENT,
        },
        body: probeBody,
        signal: ctrl.signal,
      });
      statusCode = res?.status || null;
      if (res?.ok) {
        const txt = typeof res.text === 'function' ? await res.text() : '';
        const bodyErr = txt ? detectOverpassBodyError(txt, null) : null;
        ok = !bodyErr && /"version"|"elements"|"osm3s"/i.test(txt || '');
        if (!ok) error = bodyErr || 'Unexpected response';
      } else {
        error = `HTTP ${statusCode}`;
      }
    } catch (err) {
      error = err?.message || 'Unreachable';
    } finally {
      clearTimeout(timer);
    }

    const entry = {
      endpoint: ep,
      ok,
      statusCode,
      latencyMs: Date.now() - started,
      error,
      checkedAt: new Date().toISOString(),
    };
    ENDPOINT_HEALTH_MAP.set(ep, entry);
    results.push(entry);
  }

  return results;
}

export function getRecordedOverpassEndpointHealth() {
  return getConfiguredOverpassEndpoints().map((ep) => ({
    endpoint: ep,
    ...(ENDPOINT_HEALTH_MAP.get(ep) || { ok: null, statusCode: null, checkedAt: null }),
  }));
}

async function readPersistentOsmCache(cacheKey) {
  const mem = IN_MEMORY_OSM_CACHE.get(cacheKey);
  if (mongoose.connection.readyState === 1) {
    try {
      const doc = await CsLeadSourceCache.findOne({ source: 'osm_overpass', cacheKey }).lean();
      if (doc && doc.payload) {
        return {
          leads: Array.isArray(doc.payload.leads) ? doc.payload.leads : [],
          endpointUsed: doc.endpointUsed || '',
          fetchedAt: doc.fetchedAt ? new Date(doc.fetchedAt) : new Date(0),
          expiresAt: doc.expiresAt ? new Date(doc.expiresAt) : new Date(0),
        };
      }
    } catch {
      // fall through to in-memory mirror
    }
  }
  return mem || null;
}

async function writePersistentOsmCache(cacheKey, { leads, endpointUsed }) {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + OVERPASS_CACHE_TTL_MS);
  const record = { leads, endpointUsed, fetchedAt: now, expiresAt };
  IN_MEMORY_OSM_CACHE.set(cacheKey, record);

  if (mongoose.connection.readyState === 1) {
    try {
      await CsLeadSourceCache.findOneAndUpdate(
        { source: 'osm_overpass', cacheKey },
        {
          $set: {
            source: 'osm_overpass',
            cacheKey,
            payload: { leads },
            endpointUsed,
            attribution: OSM_ATTRIBUTION,
            fetchedAt: now,
            expiresAt,
          },
        },
        { upsert: true, new: true }
      );
    } catch {
      // ignore non-fatal DB cache write error
    }
  }
}

export function clearInMemoryOsmCacheForTests() {
  IN_MEMORY_OSM_CACHE.clear();
  IN_FLIGHT_OVERPASS.clear();
  ENDPOINT_HEALTH_MAP.clear();
}

function formatAgeLabel(ageMs) {
  const mins = Math.max(1, Math.round(ageMs / 60000));
  if (mins < 60) return `${mins} min ago`;
  const hrs = (ageMs / 3600000).toFixed(1).replace(/\.0$/, '');
  return `${hrs}h ago`;
}

/**
 * Queries Overpass with:
 * - 24h persistent + in-memory cache check
 * - Single active slot queue + in-flight deduplication
 * - Up to 3 attempts/endpoint with exponential backoff (1s, 2s, 4s) & Retry-After support
 * - Body error inspection even on HTTP 200
 * - Multi-mirror failover + stale cache fallback on total failure
 */
export async function queryOverpassWithResilience({
  cityId = 'cotonou_bj',
  category = 'all',
  limit = 100,
  endpoints = null,
  fetchImpl = fetch,
  sleepImpl = defaultSleep,
  backoffScheduleMs = OVERPASS_RETRY_DELAYS_MS,
  maxAttemptsPerEndpoint = OVERPASS_MAX_ATTEMPTS_PER_ENDPOINT,
  requestTimeoutMs = OVERPASS_REQUEST_TIMEOUT_MS,
  skipCache = false,
  waitOnFinalEndpointAttempt = true,
  respectRuntimeHealth = true,
  onProgress = () => {},
} = {}) {
  const citySpec = CITY_PRESETS.find((c) => c.id === cityId) || CITY_PRESETS[0];
  const cleanCat = String(category || 'all').trim().toLowerCase();
  const cacheKey = `${citySpec.id}:${cleanCat}`;
  const isDefaultNetwork = fetchImpl === fetch;

  // 1. Fresh 24h cache lookup
  const cachedEntry = !skipCache ? await readPersistentOsmCache(cacheKey) : null;
  if (cachedEntry && cachedEntry.expiresAt.getTime() > Date.now() && cachedEntry.leads.length > 0) {
    const cacheAgeMs = Math.max(0, Date.now() - cachedEntry.fetchedAt.getTime());
    return {
      state: 'cached',
      source: 'OpenStreetMap Overpass API (24h cached)',
      attribution: OSM_ATTRIBUTION,
      city: citySpec,
      cached: true,
      staleCache: false,
      cacheAgeMs,
      cacheAgeLabel: formatAgeLabel(cacheAgeMs),
      endpointUsed: cachedEntry.endpointUsed || '',
      attempts: [],
      leads: cachedEntry.leads,
    };
  }

  // 2. De-duplicate concurrent identical searches (including parallel identical requests in tests)
  const dedupeKey = isDefaultNetwork ? cacheKey : `${cacheKey}:custom`;
  if (IN_FLIGHT_OVERPASS.has(dedupeKey)) {
    return IN_FLIGHT_OVERPASS.get(dedupeKey);
  }

  const query = buildOverpassBboxQuery(citySpec, cleanCat, limit);
  const rawEndpointList = getConfiguredOverpassEndpoints(endpoints);
  const useHealthSort = respectRuntimeHealth && isDefaultNetwork && !endpoints;
  const endpointList = resolveEndpointsForCity(rawEndpointList, citySpec, useHealthSort);
  const retryStatusCodes = new Set([429, 502, 503, 504]);

  const workPromise = enqueueOverpassSlot(async () => {
    const attempts = [];
    let winningEndpoint = '';
    let parsedLeads = null;

    for (let epIdx = 0; epIdx < endpointList.length; epIdx += 1) {
      const ep = endpointList[epIdx];
      const isLastEndpoint = epIdx === endpointList.length - 1;
      for (let attempt = 1; attempt <= maxAttemptsPerEndpoint; attempt += 1) {
        try {
          onProgress({
            state: attempts.length === 0 ? 'searching' : 'retrying',
            endpoint: ep,
            attempt,
            maxAttemptsPerEndpoint,
          });
        } catch {
          // ignore
        }

        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), requestTimeoutMs);
        let res = null;
        let retryAfterMs = 0;
        let failureReason = '';
        let statusCode = null;

        try {
          res = await fetchImpl(ep, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
              'User-Agent': HUB_USER_AGENT,
            },
            body: `data=${encodeURIComponent(query)}`,
            signal: ctrl.signal,
          });
          statusCode = res?.status ?? null;
          const retryHeader = typeof res?.headers?.get === 'function' ? res.headers.get('retry-after') : null;
          retryAfterMs = parseRetryAfterMs(retryHeader);

          if (!res?.ok) {
            failureReason = `HTTP ${statusCode || 'error'}`;
            const isRetryableStatus = !statusCode || retryStatusCodes.has(statusCode) || statusCode >= 500;
            if (!isRetryableStatus) {
              attempts.push({ endpoint: ep, attempt, status: statusCode, error: failureReason, waitedMs: 0 });
              break; // Non-retryable 4xx (e.g. 400 syntax error) -> move to next endpoint
            }
          } else {
            let rawText = '';
            let json = null;
            if (typeof res.text === 'function') {
              rawText = await res.text();
              try {
                json = JSON.parse(rawText);
              } catch {
                json = null;
              }
            } else if (typeof res.json === 'function') {
              json = await res.json().catch(() => null);
              rawText = json ? JSON.stringify(json) : '';
            }

            const bodyErr = detectOverpassBodyError(rawText, json);
            if (bodyErr || !json || !Array.isArray(json.elements)) {
              failureReason = bodyErr || 'Malformed Overpass JSON (missing elements array)';
              statusCode = statusCode || 200;
            } else {
              parsedLeads = mapOverpassElementsToRawLeads(json.elements, citySpec);
              winningEndpoint = ep;
              attempts.push({ endpoint: ep, attempt, status: 200, error: '', waitedMs: 0 });
              ENDPOINT_HEALTH_MAP.set(ep, {
                endpoint: ep,
                ok: true,
                statusCode: 200,
                checkedAt: new Date().toISOString(),
                error: '',
              });
              break;
            }
          }
        } catch (err) {
          failureReason = err?.name === 'AbortError' ? `Timeout after ${requestTimeoutMs}ms` : err?.message || 'Network error';
        } finally {
          clearTimeout(timer);
        }

        ENDPOINT_HEALTH_MAP.set(ep, {
          endpoint: ep,
          ok: false,
          statusCode,
          checkedAt: new Date().toISOString(),
          error: failureReason,
        });

        const baseDelay = Number(backoffScheduleMs[Math.min(attempt - 1, backoffScheduleMs.length - 1)] ?? 4000);
        const isLastAttemptOfAll = isLastEndpoint && attempt === maxAttemptsPerEndpoint;
        const shouldWait = !isLastAttemptOfAll && (attempt < maxAttemptsPerEndpoint || waitOnFinalEndpointAttempt);
        const waitedMs = shouldWait ? Math.max(baseDelay, retryAfterMs) : 0;

        attempts.push({
          endpoint: ep,
          attempt,
          status: statusCode,
          error: failureReason,
          retryAfterMs,
          waitedMs,
        });

        if (waitedMs > 0) {
          try {
            onProgress({
              state: 'retrying',
              endpoint: ep,
              attempt,
              nextWaitMs: waitedMs,
              reason: failureReason,
            });
          } catch {
            // ignore
          }
          await sleepImpl(waitedMs);
        }
      }

      if (parsedLeads !== null) break;
    }

    // 3. Success! Persist 24h cache and return cleanly
    if (parsedLeads !== null) {
      await writePersistentOsmCache(cacheKey, {
        leads: parsedLeads,
        endpointUsed: winningEndpoint,
      });
      return {
        state: 'ok',
        source: `OpenStreetMap Overpass (${new URL(winningEndpoint).hostname})`,
        attribution: OSM_ATTRIBUTION,
        city: citySpec,
        cached: false,
        staleCache: false,
        cacheAgeMs: 0,
        cacheAgeLabel: 'just now',
        endpointUsed: winningEndpoint,
        attempts,
        leads: parsedLeads,
      };
    }

    // 4. All endpoints failed -> serve stale cache if present with explicit age warning
    const staleEntry = cachedEntry || (await readPersistentOsmCache(cacheKey));
    if (staleEntry && Array.isArray(staleEntry.leads) && staleEntry.leads.length > 0) {
      const cacheAgeMs = Math.max(0, Date.now() - staleEntry.fetchedAt.getTime());
      const ageLabel = formatAgeLabel(cacheAgeMs);
      return {
        state: 'stale_cached',
        source: 'OpenStreetMap Overpass (stale cache fallback)',
        attribution: OSM_ATTRIBUTION,
        city: citySpec,
        cached: true,
        staleCache: true,
        cacheAgeMs,
        cacheAgeLabel: ageLabel,
        endpointUsed: staleEntry.endpointUsed || '',
        attempts,
        unavailableReason: `Live OpenStreetMap Overpass mirrors are temporarily busy; showing cached results from ${ageLabel}.`,
        leads: staleEntry.leads,
      };
    }

    // 5. Total failure with zero cache -> friendly actionable failed state
    const lastErr = attempts[attempts.length - 1]?.error || 'All configured Overpass mirrors failed';
    return {
      state: 'failed',
      source: 'OpenStreetMap Overpass',
      attribution: OSM_ATTRIBUTION,
      city: citySpec,
      cached: false,
      staleCache: false,
      cacheAgeMs: 0,
      cacheAgeLabel: '',
      endpointUsed: '',
      attempts,
      unavailableReason: `Could not reach OpenStreetMap mirrors after ${attempts.length} attempt(s) (${lastErr}). Click Retry or add any business / paste a website URL manually.`,
      leads: [],
    };
  });

  IN_FLIGHT_OVERPASS.set(dedupeKey, workPromise);
  try {
    return await workPromise;
  } finally {
    IN_FLIGHT_OVERPASS.delete(dedupeKey);
  }
}
