import dns from 'dns/promises';
import net from 'net';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import { ApiError } from '../utils/ApiError.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const HUB_USER_AGENT =
  'RoomZero-OpportunitiesHub/2.0 (+educational-local-audit; non-automated-outreach)';

export const AUDIT_FETCH_LIMITS = Object.freeze({
  MAX_REDIRECTS: 5,
  REQUEST_TIMEOUT_MS: 10000,
  MAX_RESPONSE_BYTES: 2 * 1024 * 1024, // 2 MB
  MAX_PAGES_PER_AUDIT: 12,
  MAX_LINK_CHECKS: 40,
  LINK_CHECK_CONCURRENCY: 4,
});

function isPrivateOrReservedIpv4(ip) {
  if (!net.isIPv4(ip)) return false;
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
  const [a, b, c] = parts;
  if (a === 0) return true; // 0.0.0.0/8 ("this network")
  if (a === 10) return true; // 10.0.0.0/8 (RFC1918)
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
  if (a === 127) return true; // 127.0.0.0/8 (loopback)
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local & cloud metadata)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 (RFC1918)
  if (a === 192 && b === 0 && c === 0) return true; // 192.0.0.0/24 (IETF protocol assignments)
  if (a === 192 && b === 0 && c === 2) return true; // 192.0.2.0/24 (TEST-NET-1)
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 (RFC1918)
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 (benchmarking)
  if (a === 198 && b === 51 && c === 100) return true; // 198.51.100.0/24 (TEST-NET-2)
  if (a === 203 && b === 0 && c === 113) return true; // 203.0.113.0/24 (TEST-NET-3)
  if (a >= 224) return true; // Multicast (224+) & reserved (240+) & broadcast
  return false;
}

/**
 * Checks whether an IPv4 or IPv6 address belongs to loopback, private, link-local,
 * carrier-grade NAT, metadata, multicast, or unspecified reserved ranges.
 */
export function isPrivateOrReservedIp(ip = '') {
  const clean = String(ip || '')
    .trim()
    .replace(/^\[|\]$/g, '')
    .split('%')[0]
    .toLowerCase();
  if (!clean) return true;

  if (net.isIPv4(clean)) {
    return isPrivateOrReservedIpv4(clean);
  }

  if (clean.startsWith('::ffff:')) {
    const mapped = clean.slice(7);
    if (net.isIPv4(mapped)) return isPrivateOrReservedIpv4(mapped);
    // Hex-encoded IPv4 mapped form e.g. ::ffff:7f00:1
    const hexMatch = /^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(mapped);
    if (hexMatch) {
      const hi = parseInt(hexMatch[1], 16);
      const lo = parseInt(hexMatch[2], 16);
      const v4 = `${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`;
      return isPrivateOrReservedIpv4(v4);
    }
    return true;
  }

  if (net.isIPv6(clean)) {
    if (clean === '::' || clean === '::1') return true;
    if (/^(?:0{1,4}:){7}0{1,3}[01]$/.test(clean)) return true;
    if (clean.startsWith('fc') || clean.startsWith('fd')) return true; // fc00::/7 Unique Local
    if (/^fe[89ab][0-9a-f]:/.test(clean) || /^fe[89ab]$/.test(clean)) return true; // fe80::/10 Link-Local
    if (clean.startsWith('ff')) return true; // ff00::/8 Multicast
    if (clean.startsWith('100::')) return true; // Discard-only
    return false;
  }

  return false;
}

/**
 * Validates that a target URL uses http(s), is not a local/internal hostname or private IP,
 * embeds no userinfo credentials, and resolves solely to public IPs.
 */
export async function validatePublicUrl(
  rawUrl,
  { skipDnsLookup = false, dnsLookupImpl = dns.lookup } = {}
) {
  const clean = String(rawUrl || '').trim();
  if (!clean) {
    throw ApiError.badRequest('Website URL is required to run an evidence audit.');
  }
  const normalized = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(clean) ? clean : `https://${clean}`;
  let parsed;
  try {
    parsed = new URL(normalized);
  } catch {
    throw ApiError.badRequest('Enter a valid public HTTP/HTTPS business website URL.');
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw ApiError.badRequest('Only HTTP/HTTPS website URLs are supported.', {
      code: 'ssrf_blocked',
    });
  }
  if (parsed.username || parsed.password) {
    throw ApiError.badRequest('URLs containing embedded credentials are blocked (SSRF guard).', {
      code: 'ssrf_blocked',
    });
  }

  const host = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata' ||
    host === 'metadata.google.internal' ||
    isPrivateOrReservedIp(host) ||
    (!host.includes('.') && !net.isIP(host))
  ) {
    throw ApiError.badRequest(
      'Private, local, internal, or metadata network addresses are blocked for security (SSRF guard).',
      { code: 'ssrf_blocked' }
    );
  }

  let dnsResolved = false;
  const resolvedIps = [];

  if (!skipDnsLookup) {
    try {
      const records = await dnsLookupImpl(host, { all: true });
      const list = Array.isArray(records) ? records : records ? [records] : [];
      for (const rec of list) {
        const addr = typeof rec === 'string' ? rec : rec?.address;
        if (!addr) continue;
        if (isPrivateOrReservedIp(addr)) {
          throw ApiError.badRequest(
            'Resolved target IP is inside a private, loopback, or metadata range (SSRF guard).',
            { code: 'ssrf_blocked' }
          );
        }
        resolvedIps.push(addr);
      }
      if (resolvedIps.length > 0) dnsResolved = true;
    } catch (err) {
      if (err instanceof ApiError) throw err;
      dnsResolved = false;
    }
  }

  return {
    url: parsed.toString(),
    parsed,
    dnsResolved,
    resolvedIps,
  };
}

export async function validatePublicAuditUrl(rawUrl, options = {}) {
  const res = await validatePublicUrl(rawUrl, options);
  return res.url;
}

function normalizeHeaderMap(headers) {
  const map = {};
  if (!headers) return map;
  if (typeof headers.forEach === 'function') {
    headers.forEach((value, key) => {
      map[String(key).toLowerCase()] = String(value);
    });
    return map;
  }
  for (const [k, v] of Object.entries(headers)) {
    if (v !== undefined) map[String(k).toLowerCase()] = String(v);
  }
  return map;
}

async function readResponseTextWithCap(res, maxBytes) {
  if (!res) return { text: '', byteLength: 0, truncated: false };

  if (res.body && typeof res.body.getReader === 'function') {
    const reader = res.body.getReader();
    const chunks = [];
    let total = 0;
    let truncated = false;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value) continue;
        const remaining = maxBytes - total;
        if (remaining <= 0) {
          truncated = true;
          await reader.cancel().catch(() => {});
          break;
        }
        if (value.byteLength > remaining) {
          chunks.push(value.subarray(0, remaining));
          total += remaining;
          truncated = true;
          await reader.cancel().catch(() => {});
          break;
        }
        chunks.push(value);
        total += value.byteLength;
      }
    } catch {
      // Fall back safely on partial stream
    }
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return {
      text: new TextDecoder('utf-8', { fatal: false }).decode(merged),
      byteLength: total,
      truncated,
    };
  }

  if (typeof res.text === 'function') {
    const raw = String((await res.text()) || '');
    const byteLength = Buffer.byteLength(raw, 'utf8');
    if (byteLength > maxBytes) {
      return {
        text: Buffer.from(raw, 'utf8').subarray(0, maxBytes).toString('utf8'),
        byteLength: maxBytes,
        truncated: true,
      };
    }
    return { text: raw, byteLength, truncated: false };
  }

  return { text: '', byteLength: 0, truncated: false };
}

/**
 * Performs an SSRF-hardened HTTP(S) fetch:
 * - validates initial URL + DNS
 * - uses redirect: 'manual' and re-validates every redirect target (max 5)
 * - 10s request timeout, 2 MB response cap, never sends cookies/credentials
 */
export async function safeFetchPublicUrl(
  rawUrl,
  {
    method = 'GET',
    maxRedirects = AUDIT_FETCH_LIMITS.MAX_REDIRECTS,
    timeoutMs = AUDIT_FETCH_LIMITS.REQUEST_TIMEOUT_MS,
    maxBytes = AUDIT_FETCH_LIMITS.MAX_RESPONSE_BYTES,
    fetchImpl = fetch,
    skipDnsLookup = false,
    dnsLookupImpl = dns.lookup,
    accept = 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  } = {}
) {
  let currentUrl = String(rawUrl || '').trim();
  let currentMethod = String(method || 'GET').toUpperCase();
  const redirectChain = [];
  let initialValidated = null;

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const validated = await validatePublicUrl(currentUrl, { skipDnsLookup, dnsLookupImpl });
    if (!initialValidated) initialValidated = validated;

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    let res;
    try {
      res = await fetchImpl(validated.url, {
        method: currentMethod,
        redirect: 'manual',
        credentials: 'omit',
        headers: {
          'User-Agent': HUB_USER_AGENT,
          Accept: accept,
        },
        signal: ctrl.signal,
      });
    } catch (err) {
      clearTimeout(timer);
      return {
        ok: false,
        status: null,
        url: initialValidated.url,
        finalUrl: validated.url,
        redirectChain,
        headers: {},
        text: '',
        contentType: '',
        byteLength: 0,
        truncated: false,
        dnsResolved: initialValidated.dnsResolved,
        error: err?.name === 'AbortError' ? `Timed out after ${timeoutMs}ms` : err?.message || 'Fetch error',
      };
    }

    const headers = normalizeHeaderMap(res?.headers);
    const status = Number(res?.status || 0);
    const location = headers.location;

    if (status >= 300 && status < 400 && location) {
      clearTimeout(timer);
      if (hop >= maxRedirects) {
        return {
          ok: false,
          status,
          url: initialValidated.url,
          finalUrl: validated.url,
          redirectChain,
          headers,
          text: '',
          contentType: headers['content-type'] || '',
          byteLength: 0,
          truncated: false,
          dnsResolved: initialValidated.dnsResolved,
          tooManyRedirects: true,
          error: `Exceeded maximum ${maxRedirects} HTTP redirects`,
        };
      }
      let nextUrl;
      try {
        nextUrl = new URL(location, validated.url).toString();
      } catch {
        return {
          ok: false,
          status,
          url: initialValidated.url,
          finalUrl: validated.url,
          redirectChain,
          headers,
          text: '',
          contentType: headers['content-type'] || '',
          byteLength: 0,
          truncated: false,
          dnsResolved: initialValidated.dnsResolved,
          error: 'Malformed redirect location URL',
        };
      }
      redirectChain.push({ from: validated.url, to: nextUrl, status });
      // Verify the redirect target right now so SSRF blocks surface immediately
      await validatePublicUrl(nextUrl, { skipDnsLookup, dnsLookupImpl });
      currentUrl = nextUrl;
      if (status === 303 && currentMethod !== 'HEAD') currentMethod = 'GET';
      continue;
    }

    let bodyResult = { text: '', byteLength: 0, truncated: false };
    try {
      if (currentMethod !== 'HEAD') {
        bodyResult = await readResponseTextWithCap(res, maxBytes);
      }
    } finally {
      clearTimeout(timer);
    }

    return {
      ok: Boolean(res?.ok ?? (status >= 200 && status < 400)),
      status,
      url: initialValidated.url,
      finalUrl: res?.url && typeof res.url === 'string' && /^https?:\/\//i.test(res.url)
        ? res.url
        : validated.url,
      redirectChain,
      headers,
      text: bodyResult.text,
      contentType: headers['content-type'] || '',
      byteLength: bodyResult.byteLength,
      truncated: bodyResult.truncated,
      dnsResolved: initialValidated.dnsResolved,
      error: '',
    };
  }

  return {
    ok: false,
    status: null,
    url: initialValidated?.url || currentUrl,
    finalUrl: currentUrl,
    redirectChain,
    headers: {},
    text: '',
    contentType: '',
    byteLength: 0,
    truncated: false,
    dnsResolved: Boolean(initialValidated?.dnsResolved),
    error: 'Redirect loop',
  };
}

/**
 * Parses standard robots.txt directives for RoomZero-OpportunitiesHub / wildcard `*`.
 */
export function parseRobotsTxt(robotsContent = '') {
  const lines = String(robotsContent || '').split(/\r?\n/);
  const groups = [];
  let currentAgents = [];
  let currentRules = { allow: [], disallow: [] };

  const flush = () => {
    if (currentAgents.length > 0) {
      groups.push({ agents: currentAgents, ...currentRules });
    }
    currentAgents = [];
    currentRules = { allow: [], disallow: [] };
  };

  for (const rawLine of lines) {
    const clean = rawLine.split('#')[0].trim();
    if (!clean) {
      if (currentAgents.length > 0 && (currentRules.allow.length > 0 || currentRules.disallow.length > 0)) {
        flush();
      }
      continue;
    }
    const colonIdx = clean.indexOf(':');
    if (colonIdx === -1) continue;
    const key = clean.slice(0, colonIdx).trim().toLowerCase();
    const val = clean.slice(colonIdx + 1).trim();

    if (key === 'user-agent') {
      if (currentAgents.length > 0 && (currentRules.allow.length > 0 || currentRules.disallow.length > 0)) {
        flush();
      }
      currentAgents.push(val.toLowerCase());
    } else if (key === 'disallow' && currentAgents.length > 0) {
      if (val !== '') currentRules.disallow.push(val);
    } else if (key === 'allow' && currentAgents.length > 0) {
      if (val !== '') currentRules.allow.push(val);
    }
  }
  flush();

  const specific = groups.filter((g) => g.agents.some((a) => a.includes('roomzero')));
  const wildcard = groups.filter((g) => g.agents.includes('*'));
  const active = specific.length > 0 ? specific : wildcard;

  const allow = [];
  const disallow = [];
  for (const grp of active) {
    allow.push(...grp.allow);
    disallow.push(...grp.disallow);
  }
  return { allow, disallow };
}

export function isPathAllowedByRobots(rules, pathname = '/') {
  if (!rules || (!rules.allow?.length && !rules.disallow?.length)) return true;
  const target = String(pathname || '/');
  let bestLen = -1;
  let allowed = true;

  const matchesPattern = (pattern) => {
    if (!pattern) return false;
    const escaped = pattern
      .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
      .replace(/\*/g, '.*');
    const regex = new RegExp(`^${escaped}`);
    return regex.test(target);
  };

  for (const pat of rules.disallow || []) {
    if (matchesPattern(pat) && pat.length > bestLen) {
      bestLen = pat.length;
      allowed = false;
    }
  }
  for (const pat of rules.allow || []) {
    if (matchesPattern(pat) && pat.length >= bestLen) {
      bestLen = pat.length;
      allowed = true;
    }
  }
  return allowed;
}

export async function fetchAndParseRobotsTxt(origin, options = {}) {
  const res = await safeFetchPublicUrl(`${origin.replace(/\/$/, '')}/robots.txt`, {
    ...options,
    timeoutMs: Math.min(6000, options.timeoutMs || AUDIT_FETCH_LIMITS.REQUEST_TIMEOUT_MS),
    maxBytes: 256 * 1024,
    accept: 'text/plain,*/*',
  }).catch(() => null);

  if (!res || !res.ok || !res.text) {
    return {
      exists: res ? res.status === 200 : false,
      status: res?.status ?? null,
      rules: { allow: [], disallow: [] },
    };
  }
  return {
    exists: true,
    status: res.status,
    rules: parseRobotsTxt(res.text),
  };
}

export async function runWithConcurrency(items, concurrency, workerFn) {
  const results = new Array(items.length);
  let nextIdx = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (true) {
      const idx = nextIdx;
      nextIdx += 1;
      if (idx >= items.length) break;
      results[idx] = await workerFn(items[idx], idx);
    }
  });
  await Promise.all(workers);
  return results;
}

/**
 * Checks up to maxChecks unique links using HEAD with automatic GET fallback.
 */
export async function checkLinksWithConcurrency(
  linkItems = [],
  {
    maxChecks = AUDIT_FETCH_LIMITS.MAX_LINK_CHECKS,
    concurrency = AUDIT_FETCH_LIMITS.LINK_CHECK_CONCURRENCY,
    fetchImpl = fetch,
    skipDnsLookup = false,
    dnsLookupImpl = dns.lookup,
  } = {}
) {
  const seen = new Set();
  const queue = [];
  for (const item of linkItems) {
    const rawUrl = typeof item === 'string' ? item : item?.url;
    if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) continue;
    const key = rawUrl.split('#')[0];
    if (seen.has(key)) continue;
    seen.add(key);
    queue.push({
      url: rawUrl,
      anchorText: typeof item === 'object' ? item.anchorText || '' : '',
      sourceUrl: typeof item === 'object' ? item.sourceUrl || '' : '',
    });
    if (queue.length >= maxChecks) break;
  }

  const results = await runWithConcurrency(queue, concurrency, async (item) => {
    try {
      let res = await safeFetchPublicUrl(item.url, {
        method: 'HEAD',
        timeoutMs: 8000,
        maxBytes: 32 * 1024,
        fetchImpl,
        skipDnsLookup,
        dnsLookupImpl,
      });

      if (!res.ok && ([400, 403, 405, 501].includes(res.status) || res.status === null)) {
        res = await safeFetchPublicUrl(item.url, {
          method: 'GET',
          timeoutMs: 8000,
          maxBytes: 128 * 1024,
          fetchImpl,
          skipDnsLookup,
          dnsLookupImpl,
        });
      }

      const authProtected = res.status === 401 || res.status === 403;
      const isBroken = !res.ok && !authProtected && res.status !== 429;
      return {
        url: item.url,
        finalUrl: res.finalUrl,
        anchorText: item.anchorText,
        sourceUrl: item.sourceUrl,
        status: res.status,
        ok: res.ok || authProtected,
        authProtected,
        broken: isBroken,
        error: res.error || (isBroken && res.status ? `HTTP ${res.status}` : ''),
      };
    } catch (err) {
      return {
        url: item.url,
        finalUrl: item.url,
        anchorText: item.anchorText,
        sourceUrl: item.sourceUrl,
        status: null,
        ok: false,
        authProtected: false,
        broken: err?.code === 'ssrf_blocked' ? false : true,
        blockedBySsrf: err?.code === 'ssrf_blocked',
        error: err?.message || 'Link check failed',
      };
    }
  });

  return {
    checkedCount: results.length,
    results,
    brokenLinks: results.filter((r) => r.broken),
  };
}

/**
 * Falls back to headless Playwright Chromium strictly when static HTML appears JS-rendered/empty.
 * Reuses SSRF route validation and blocks cookies/credentials.
 */
export async function renderJsFallbackWithPlaywright(
  rawUrl,
  { timeoutMs = AUDIT_FETCH_LIMITS.REQUEST_TIMEOUT_MS, skipDnsLookup = false, dnsLookupImpl = dns.lookup } = {}
) {
  const validated = await validatePublicUrl(rawUrl, { skipDnsLookup, dnsLookupImpl });
  let browser;
  try {
    const require = createRequire(path.resolve(__dirname, '../../../package.json'));
    const { chromium } = require('@playwright/test');
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({
      userAgent: HUB_USER_AGENT,
      ignoreHTTPSErrors: false,
      javaScriptEnabled: true,
    });

    await context.route('**/*', async (route) => {
      const req = route.request();
      const reqUrl = req.url();
      if (reqUrl.startsWith('data:') || reqUrl.startsWith('blob:')) {
        return route.continue();
      }
      try {
        await validatePublicUrl(reqUrl, { skipDnsLookup, dnsLookupImpl });
        const headers = { ...req.headers() };
        delete headers.cookie;
        return route.continue({ headers });
      } catch {
        return route.abort('blockedbyclient');
      }
    });

    const page = await context.newPage();
    await page.goto(validated.url, { waitUntil: 'domcontentloaded', timeout: timeoutMs });
    await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {});
    const html = await page.content();
    const title = await page.title().catch(() => '');
    const finalUrl = page.url() || validated.url;
    await context.close();
    return {
      rendered: true,
      html: Buffer.byteLength(html, 'utf8') > AUDIT_FETCH_LIMITS.MAX_RESPONSE_BYTES
        ? html.slice(0, AUDIT_FETCH_LIMITS.MAX_RESPONSE_BYTES)
        : html,
      title,
      finalUrl,
    };
  } catch (err) {
    return {
      rendered: false,
      reason: err?.message || 'Headless render fallback unavailable',
    };
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
  }
}
