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

function parseIpv6ToWords(rawIp) {
  let clean = String(rawIp || '').trim().toLowerCase();
  if (clean.startsWith('[') && clean.endsWith(']')) clean = clean.slice(1, -1);
  const zoneIdx = clean.indexOf('%');
  if (zoneIdx >= 0) clean = clean.slice(0, zoneIdx);

  const lastColon = clean.lastIndexOf(':');
  if (lastColon >= 0 && clean.slice(lastColon + 1).includes('.')) {
    const parts = clean.slice(lastColon + 1).split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
    const v4Int = ((parts[0] << 24) >>> 0) + (parts[1] << 16) + (parts[2] << 8) + parts[3];
    const hi = ((v4Int >>> 16) & 0xffff).toString(16);
    const lo = (v4Int & 0xffff).toString(16);
    clean = `${clean.slice(0, lastColon + 1)}${hi}:${lo}`;
  }

  const dblParts = clean.split('::');
  if (dblParts.length > 2) return null;
  const left = dblParts[0] ? dblParts[0].split(':') : [];
  const right = dblParts.length === 2 && dblParts[1] ? dblParts[1].split(':') : [];
  if (dblParts.length === 1 && left.length !== 8) return null;
  const missingCount = 8 - (left.length + right.length);
  if (missingCount < 0) return null;

  const fullGroups =
    dblParts.length === 2 ? [...left, ...Array(missingCount).fill('0'), ...right] : left;
  if (fullGroups.length !== 8) return null;
  const words = [];
  for (const g of fullGroups) {
    if (!/^[0-9a-f]{1,4}$/i.test(g)) return null;
    words.push(parseInt(g, 16));
  }
  return words;
}

/**
 * Checks whether an IPv4 or IPv6 address belongs to loopback, private, link-local,
 * carrier-grade NAT, metadata, NAT64, multicast, or unspecified reserved ranges.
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

  if (net.isIPv6(clean)) {
    const words = parseIpv6ToWords(clean);
    if (!words) return true;
    if (words.every((w) => w === 0)) return true; // ::
    if (words.slice(0, 7).every((w) => w === 0) && words[7] === 1) return true; // ::1
    if ((words[0] & 0xfe00) === 0xfc00) return true; // fc00::/7 ULA
    if ((words[0] & 0xffc0) === 0xfe80) return true; // fe80::/10 Link-local
    if ((words[0] & 0xff00) === 0xff00) return true; // ff00::/8 Multicast
    if (words[0] === 0x0100 && words[1] === 0 && words[2] === 0 && words[3] === 0) return true; // 100::/64 Discard-only

    // IPv4-mapped (::ffff:0:0/96) & NAT64 (64:ff9b::/96)
    const isV4Mapped = words.slice(0, 5).every((w) => w === 0) && words[5] === 0xffff;
    const isNat64 = words[0] === 0x0064 && words[1] === 0xff9b && words.slice(2, 6).every((w) => w === 0);
    if (isV4Mapped || isNat64) {
      const v4 = [
        (words[6] >>> 8) & 0xff,
        words[6] & 0xff,
        (words[7] >>> 8) & 0xff,
        words[7] & 0xff,
      ].join('.');
      return isPrivateOrReservedIpv4(v4);
    }
    return false;
  }

  return false;
}

export function isBlockedIpAddress(ip = '') {
  const clean = String(ip || '')
    .trim()
    .replace(/^\[|\]$/g, '')
    .split('%')[0]
    .toLowerCase();
  if (!clean || !net.isIP(clean)) return true;
  return isPrivateOrReservedIp(clean);
}

/**
 * Synchronous hostname & protocol safety check (without requiring DNS I/O).
 */
export function isSafePublicHostnameSyntax(rawUrl = '') {
  try {
    const parsed = new URL(String(rawUrl || '').trim());
    if (!['http:', 'https:'].includes(parsed.protocol)) return false;
    if (parsed.username || parsed.password) return false;
    const cleanHost = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (!cleanHost) return false;
    if (
      cleanHost === 'localhost' ||
      cleanHost.endsWith('.localhost') ||
      cleanHost.endsWith('.local') ||
      cleanHost.endsWith('.internal') ||
      cleanHost.endsWith('.arpa') ||
      cleanHost === 'metadata' ||
      cleanHost === 'metadata.google.internal' ||
      /^\d+$/.test(cleanHost)
    ) {
      return false;
    }
    if (net.isIP(cleanHost)) return !isPrivateOrReservedIp(cleanHost);
    return cleanHost.includes('.');
  } catch {
    return false;
  }
}

/**
 * Result-style SSRF + DNS validator (fail-closed if DNS resolves internal or fails).
 */
export async function validateUrlWithDns(
  rawUrl = '',
  { lookupFn = null, dnsLookupImpl = null, skipDnsLookup = false } = {}
) {
  if (!isSafePublicHostnameSyntax(rawUrl)) {
    return {
      safe: false,
      reason:
        'URL blocked by SSRF security policy (private, loopback, metadata, internal, or non-HTTP target).',
    };
  }
  const parsed = new URL(String(rawUrl || '').trim());
  const cleanHost = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (net.isIP(cleanHost)) {
    return {
      safe: true,
      normalizedUrl: parsed.toString(),
      hostname: cleanHost,
      resolvedIps: [cleanHost],
    };
  }
  if (skipDnsLookup) {
    return {
      safe: true,
      normalizedUrl: parsed.toString(),
      hostname: cleanHost,
      resolvedIps: [],
    };
  }
  try {
    const resolver = lookupFn || dnsLookupImpl || dns.lookup;
    const records = await resolver(cleanHost, { all: true, verbatim: true });
    const list = Array.isArray(records) ? records : records ? [records] : [];
    if (list.length === 0) {
      return { safe: false, reason: `DNS lookup returned no addresses for "${cleanHost}".` };
    }
    const resolvedIps = [];
    for (const rec of list) {
      const addr = typeof rec === 'string' ? rec : rec?.address;
      if (!addr || isPrivateOrReservedIp(addr)) {
        return {
          safe: false,
          reason: `DNS resolution for "${cleanHost}" pointed to a restricted internal IP (${addr || 'unknown'}).`,
        };
      }
      resolvedIps.push(addr);
    }
    return {
      safe: true,
      normalizedUrl: parsed.toString(),
      hostname: cleanHost,
      resolvedIps,
    };
  } catch (err) {
    return {
      safe: false,
      reason: `Could not verify public DNS for "${cleanHost}": ${err.message}`,
    };
  }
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
    headers: extraHeaders = {},
  } = {}
) {
  let currentUrl = String(rawUrl || '').trim();
  let currentMethod = String(method || 'GET').toUpperCase();
  const redirectChain = [];
  let initialValidated = null;

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    let validated;
    try {
      validated = await validatePublicUrl(currentUrl, { skipDnsLookup, dnsLookupImpl });
    } catch (err) {
      if (err && typeof err === 'object') {
        err.redirectChain = redirectChain;
        err.failedUrl = currentUrl;
      }
      throw err;
    }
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
          ...extraHeaders,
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
      try {
        await validatePublicUrl(nextUrl, { skipDnsLookup, dnsLookupImpl });
      } catch (err) {
        if (err && typeof err === 'object') {
          err.redirectChain = redirectChain;
          err.failedUrl = nextUrl;
        }
        throw err;
      }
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
/**
 * Portfolio / build-verification wrapper around safeFetchPublicUrl using result-style return fields.
 */
export async function safeFetchPortfolioUrl(
  rawUrl = '',
  {
    fetchFn = fetch,
    lookupFn = null,
    skipSafetyCheck = false,
    maxRedirects = 3,
    timeoutMs = 8000,
    maxBodyBytes = 250000,
    headers = {},
  } = {}
) {
  const clean = String(rawUrl || '').trim();
  if (!clean) {
    return {
      attempted: false,
      reachable: false,
      blockedBySsrf: false,
      redirectChain: [],
    };
  }

  const skipDnsLookup = !lookupFn && fetchFn !== fetch;
  if (!skipSafetyCheck) {
    const check = await validateUrlWithDns(clean, { lookupFn, skipDnsLookup });
    if (!check.safe) {
      return {
        attempted: true,
        reachable: false,
        blockedBySsrf: true,
        blockReason: check.reason,
        error: check.reason,
        initialUrl: clean,
        finalUrl: clean,
        redirectChain: [],
      };
    }
  }

  try {
    const res = await safeFetchPublicUrl(clean, {
      method: 'GET',
      maxRedirects,
      timeoutMs,
      maxBytes: maxBodyBytes,
      fetchImpl: fetchFn,
      skipDnsLookup: skipSafetyCheck || skipDnsLookup,
      dnsLookupImpl: lookupFn || dns.lookup,
      headers,
    });

    if (res.tooManyRedirects) {
      return {
        attempted: true,
        reachable: false,
        blockedBySsrf: true,
        blockReason: res.error,
        error: res.error,
        initialUrl: clean,
        finalUrl: res.finalUrl || clean,
        redirectChain: res.redirectChain || [],
      };
    }

    if (!res.ok && res.status === null) {
      return {
        attempted: true,
        reachable: false,
        blockedBySsrf: false,
        error: `Failed to fetch live URL: ${res.error || 'network error'}`,
        initialUrl: clean,
        finalUrl: res.finalUrl || clean,
        redirectChain: res.redirectChain || [],
      };
    }

    const html = String(res.text || '');
    const titleMatch = /<title[^>]*>([^<]+)<\/title>/i.exec(html);
    const hasRootContainer =
      /id=["']?(root|app|__next)["']?/i.test(html) || html.length > 200;

    return {
      attempted: true,
      reachable: Boolean(res.status >= 200 && res.status < 400),
      blockedBySsrf: false,
      blockReason: '',
      httpStatus: res.status,
      initialUrl: clean,
      finalUrl: res.finalUrl || clean,
      redirectChain: res.redirectChain || [],
      contentType: res.contentType || '',
      pageTitle: titleMatch ? titleMatch[1].trim().slice(0, 120) : '',
      bodyBytes: res.byteLength ?? html.length,
      hasContentOrRoot: hasRootContainer,
      htmlSnippet: html.slice(0, 1200),
    };
  } catch (err) {
    return {
      attempted: true,
      reachable: false,
      blockedBySsrf: true,
      blockReason: err?.message || 'Blocked by SSRF policy.',
      error: err?.message || 'Blocked by SSRF policy.',
      initialUrl: clean,
      finalUrl: err?.failedUrl || clean,
      redirectChain: Array.isArray(err?.redirectChain) ? err.redirectChain : [],
    };
  }
}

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
