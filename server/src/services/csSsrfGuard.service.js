import net from 'node:net';
import dns from 'node:dns/promises';

function ipv4ToInt(ip) {
  const parts = String(ip || '').split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return null;
  }
  return ((parts[0] << 24) >>> 0) + (parts[1] << 16) + (parts[2] << 8) + parts[3];
}

function inIpv4Cidr(ipInt, baseIpStr, prefixLen) {
  const baseInt = ipv4ToInt(baseIpStr);
  if (baseInt === null || ipInt === null) return false;
  const mask = prefixLen === 0 ? 0 : (~((1 << (32 - prefixLen)) - 1)) >>> 0;
  return (ipInt & mask) === (baseInt & mask);
}

function parseIpv6ToWords(rawIp) {
  let clean = String(rawIp || '').trim().toLowerCase();
  if (clean.startsWith('[') && clean.endsWith(']')) clean = clean.slice(1, -1);
  const zoneIdx = clean.indexOf('%');
  if (zoneIdx >= 0) clean = clean.slice(0, zoneIdx);

  // Convert trailing embedded IPv4 dotted suffix (e.g. ::ffff:127.0.0.1) to 2 hex words
  const lastColon = clean.lastIndexOf(':');
  if (lastColon >= 0 && clean.slice(lastColon + 1).includes('.')) {
    const v4Int = ipv4ToInt(clean.slice(lastColon + 1));
    if (v4Int === null) return null;
    const hi = ((v4Int >>> 16) & 0xffff).toString(16);
    const lo = (v4Int & 0xffff).toString(16);
    clean = `${clean.slice(0, lastColon + 1)}${hi}:${lo}`;
  }

  const dblParts = clean.split('::');
  if (dblParts.length > 2) return null;

  let left = dblParts[0] ? dblParts[0].split(':') : [];
  let right = dblParts.length === 2 && dblParts[1] ? dblParts[1].split(':') : [];
  if (dblParts.length === 1 && left.length !== 8) return null;

  const missingCount = 8 - (left.length + right.length);
  if (missingCount < 0) return null;

  const fullGroups =
    dblParts.length === 2
      ? [...left, ...Array(missingCount).fill('0'), ...right]
      : left;

  if (fullGroups.length !== 8) return null;
  const words = [];
  for (const g of fullGroups) {
    if (!/^[0-9a-f]{1,4}$/i.test(g)) return null;
    words.push(parseInt(g, 16));
  }
  return words;
}

/**
 * Checks whether an IPv4 or IPv6 literal belongs to loopback, private, CGNAT, link-local,
 * cloud metadata, ULA, multicast, or unspecified address space.
 */
export function isBlockedIpAddress(rawIp = '') {
  let clean = String(rawIp || '').trim().toLowerCase();
  if (!clean) return true;
  if (clean.startsWith('[') && clean.endsWith(']')) clean = clean.slice(1, -1);
  const zoneIdx = clean.indexOf('%');
  if (zoneIdx >= 0) clean = clean.slice(0, zoneIdx);

  const ipVersion = net.isIP(clean);
  if (ipVersion === 4) {
    const ipInt = ipv4ToInt(clean);
    if (ipInt === null) return true;
    const blockedV4 = [
      ['0.0.0.0', 8],
      ['10.0.0.0', 8],
      ['100.64.0.0', 10], // CGNAT
      ['127.0.0.0', 8], // Loopback
      ['169.254.0.0', 16], // Link-local & IMDS
      ['172.16.0.0', 12], // RFC1918
      ['192.0.0.0', 24],
      ['192.168.0.0', 16], // RFC1918
      ['198.18.0.0', 15], // Benchmarking
      ['224.0.0.0', 4], // Multicast
      ['240.0.0.0', 4], // Reserved
    ];
    return blockedV4.some(([base, prefix]) => inIpv4Cidr(ipInt, base, prefix));
  }

  if (ipVersion === 6) {
    const words = parseIpv6ToWords(clean);
    if (!words) return true;

    const isAllZero = words.every((w) => w === 0);
    if (isAllZero) return true; // ::
    const isLoopbackV6 = words.slice(0, 7).every((w) => w === 0) && words[7] === 1;
    if (isLoopbackV6) return true; // ::1

    // ULA fc00::/7
    if ((words[0] & 0xfe00) === 0xfc00) return true;
    // Link-local fe80::/10
    if ((words[0] & 0xffc0) === 0xfe80) return true;
    // Multicast ff00::/8
    if ((words[0] & 0xff00) === 0xff00) return true;

    // IPv4-mapped IPv6 ::ffff:0:0/96
    const isV4Mapped =
      words.slice(0, 5).every((w) => w === 0) && words[5] === 0xffff;
    if (isV4Mapped) {
      const v4Str = [
        (words[6] >>> 8) & 0xff,
        words[6] & 0xff,
        (words[7] >>> 8) & 0xff,
        words[7] & 0xff,
      ].join('.');
      return isBlockedIpAddress(v4Str);
    }

    // NAT64 64:ff9b::/96
    const isNat64 =
      words[0] === 0x0064 && words[1] === 0xff9b && words.slice(2, 6).every((w) => w === 0);
    if (isNat64) {
      const v4Str = [
        (words[6] >>> 8) & 0xff,
        words[6] & 0xff,
        (words[7] >>> 8) & 0xff,
        words[7] & 0xff,
      ].join('.');
      return isBlockedIpAddress(v4Str);
    }

    return false;
  }

  return true;
}

/**
 * Synchronous hostname & protocol safety check (safe for fast schema checks and legacy callers).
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
      cleanHost === 'metadata.google.internal' ||
      /^\d+$/.test(cleanHost)
    ) {
      return false;
    }

    if (net.isIP(cleanHost)) {
      return !isBlockedIpAddress(cleanHost);
    }

    return true;
  } catch {
    return false;
  }
}

/**
 * Validates URL syntax AND resolves DNS records to block private/loopback/link-local targets.
 */
export async function validateUrlWithDns(
  rawUrl = '',
  { lookupFn = null, skipDnsLookup = false } = {}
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
    if (isBlockedIpAddress(cleanHost)) {
      return {
        safe: false,
        reason: `Blocked direct IP target (${cleanHost}) in restricted address range.`,
      };
    }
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
    const resolver = lookupFn || dns.lookup;
    const records = await resolver(cleanHost, { all: true, verbatim: true });
    const list = Array.isArray(records) ? records : records ? [records] : [];
    if (list.length === 0) {
      return {
        safe: false,
        reason: `DNS lookup returned no addresses for "${cleanHost}".`,
      };
    }
    for (const rec of list) {
      const addr = typeof rec === 'string' ? rec : rec?.address;
      if (!addr || isBlockedIpAddress(addr)) {
        return {
          safe: false,
          reason: `DNS resolution for "${cleanHost}" pointed to a restricted internal IP (${addr || 'unknown'}).`,
        };
      }
    }
    return {
      safe: true,
      normalizedUrl: parsed.toString(),
      hostname: cleanHost,
      resolvedIps: list.map((r) => (typeof r === 'string' ? r : r.address)),
    };
  } catch (err) {
    return {
      safe: false,
      reason: `Could not verify public DNS for "${cleanHost}": ${err.message}`,
    };
  }
}

/**
 * Fetches a public HTTP/HTTPS URL safely using manual redirect handling + DNS SSRF validation per hop.
 */
export async function safeFetchPublicUrl(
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
  let currentUrl = clean;
  const redirectChain = [];

  for (let hop = 0; hop <= maxRedirects; hop++) {
    if (!skipSafetyCheck) {
      const check = await validateUrlWithDns(currentUrl, { lookupFn, skipDnsLookup });
      if (!check.safe) {
        return {
          attempted: true,
          reachable: false,
          blockedBySsrf: true,
          blockReason: check.reason,
          error: check.reason,
          initialUrl: clean,
          finalUrl: currentUrl,
          redirectChain,
        };
      }
      currentUrl = check.normalizedUrl;
    }

    let resp;
    try {
      resp = await fetchFn(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(timeoutMs),
        headers: {
          'User-Agent': 'RoomZero-PortfolioVerifier/1.0',
          ...headers,
        },
      });
    } catch (err) {
      return {
        attempted: true,
        reachable: false,
        blockedBySsrf: false,
        error: `Failed to fetch live URL: ${err.message}`,
        initialUrl: clean,
        finalUrl: currentUrl,
        redirectChain,
      };
    }

    const status = Number(resp.status || 0);
    if ([301, 302, 303, 307, 308].includes(status)) {
      const location =
        typeof resp.headers?.get === 'function'
          ? resp.headers.get('location')
          : resp.headers?.location;
      if (!location) {
        return {
          attempted: true,
          reachable: false,
          blockedBySsrf: false,
          httpStatus: status,
          error: `HTTP ${status} redirect without Location header.`,
          initialUrl: clean,
          finalUrl: currentUrl,
          redirectChain,
        };
      }
      if (hop >= maxRedirects) {
        return {
          attempted: true,
          reachable: false,
          blockedBySsrf: true,
          blockReason: `Too many redirects (exceeded max ${maxRedirects} hops).`,
          error: `Too many redirects (exceeded max ${maxRedirects} hops).`,
          initialUrl: clean,
          finalUrl: currentUrl,
          redirectChain,
        };
      }
      let nextUrl;
      try {
        nextUrl = new URL(location, currentUrl).toString();
      } catch {
        return {
          attempted: true,
          reachable: false,
          blockedBySsrf: true,
          blockReason: 'Malformed redirect target URL.',
          error: 'Malformed redirect target URL.',
          initialUrl: clean,
          finalUrl: currentUrl,
          redirectChain,
        };
      }
      redirectChain.push({ from: currentUrl, to: nextUrl, status });
      currentUrl = nextUrl;
      continue;
    }

    let html = '';
    try {
      const rawText = typeof resp.text === 'function' ? await resp.text() : '';
      html = String(rawText || '').slice(0, maxBodyBytes);
    } catch {
      html = '';
    }

    const titleMatch = /<title[^>]*>([^<]+)<\/title>/i.exec(html);
    const contentType =
      typeof resp.headers?.get === 'function'
        ? resp.headers.get('content-type') || ''
        : '';
    const hasRootContainer =
      /id=["']?(root|app|__next)["']?/i.test(html) || html.length > 200;

    return {
      attempted: true,
      reachable: status >= 200 && status < 400,
      blockedBySsrf: false,
      blockReason: '',
      httpStatus: status,
      initialUrl: clean,
      finalUrl: currentUrl,
      redirectChain,
      contentType,
      pageTitle: titleMatch ? titleMatch[1].trim().slice(0, 120) : '',
      bodyBytes: html.length,
      hasContentOrRoot: hasRootContainer,
      htmlSnippet: html.slice(0, 1200),
    };
  }

  return {
    attempted: true,
    reachable: false,
    blockedBySsrf: true,
    blockReason: `Too many redirects (exceeded max ${maxRedirects} hops).`,
    error: `Too many redirects (exceeded max ${maxRedirects} hops).`,
    initialUrl: clean,
    finalUrl: currentUrl,
    redirectChain,
  };
}
