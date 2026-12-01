import dns from 'node:dns/promises';
import net from 'node:net';

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata',
  '169.254.169.254',
  '0.0.0.0',
  '::1',
]);

export function isPrivateOrReservedIp(ip = '') {
  const clean = String(ip || '').trim().toLowerCase();
  if (!clean) return true;

  // Strip IPv6 brackets and IPv4-mapped IPv6 prefix
  const unwrapped = clean.replace(/^\[|\]$/g, '').replace(/^::ffff:/, '');

  if (net.isIPv4(unwrapped)) {
    const parts = unwrapped.split('.').map(Number);
    const [a, b] = parts;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 169 && b === 254) return true; // link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
    if (a >= 224) return true; // multicast & reserved
    return false;
  }

  if (net.isIPv6(unwrapped)) {
    if (unwrapped === '::1' || unwrapped === '::') return true;
    if (unwrapped.startsWith('fc') || unwrapped.startsWith('fd')) return true; // ULA fc00::/7
    if (unwrapped.startsWith('fe8') || unwrapped.startsWith('fe9') || unwrapped.startsWith('fea') || unwrapped.startsWith('feb')) {
      return true; // Link-local fe80::/10
    }
    if (unwrapped.startsWith('ff')) return true; // Multicast
    return false;
  }

  return true;
}

export async function assertSafeUrl(rawUrl, { allowHosts = null, allowHttp = false, dnsLookup = dns.lookup } = {}) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || '').trim());
  } catch {
    throw new Error('SSRF blocked: invalid URL.');
  }

  const allowedProtocols = allowHttp ? new Set(['https:', 'http:']) : new Set(['https:']);
  if (!allowedProtocols.has(parsed.protocol)) {
    throw new Error(`SSRF blocked: protocol "${parsed.protocol}" is not permitted.`);
  }

  if (parsed.username || parsed.password) {
    throw new Error('SSRF blocked: credentials in URL are forbidden.');
  }

  const hostname = parsed.hostname.toLowerCase();
  if (BLOCKED_HOSTNAMES.has(hostname) || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    throw new Error(`SSRF blocked: hostname "${hostname}" is not permitted.`);
  }

  if (Array.isArray(allowHosts) && allowHosts.length > 0) {
    const matched = allowHosts.some((allowed) => {
      const a = String(allowed).toLowerCase();
      return hostname === a || hostname.endsWith(`.${a}`);
    });
    if (!matched) {
      throw new Error(`SSRF blocked: hostname "${hostname}" is not in the allow-list.`);
    }
  }

  if (net.isIP(hostname.replace(/^\[|\]$/g, ''))) {
    if (isPrivateOrReservedIp(hostname)) {
      throw new Error('SSRF blocked: direct private/reserved IP address.');
    }
    return parsed;
  }

  const records = await dnsLookup(hostname, { all: true }).catch(() => []);
  if (!Array.isArray(records) || records.length === 0) {
    throw new Error(`SSRF blocked: DNS resolution failed for "${hostname}".`);
  }
  for (const rec of records) {
    if (isPrivateOrReservedIp(rec.address)) {
      throw new Error('SSRF blocked: hostname resolves to a private or reserved IP address.');
    }
  }

  return parsed;
}

/**
 * SSRF-hardened server-side fetch with timeouts, redirect check, allow-lists, and byte-size cap.
 */
export async function safeFetch(
  rawUrl,
  {
    method = 'GET',
    headers = {},
    body = undefined,
    timeoutMs = 8000,
    maxBytes = 2 * 1024 * 1024,
    allowHosts = null,
    allowHttp = false,
    fetchImpl = fetch,
    dnsLookup = dns.lookup,
  } = {}
) {
  const safeUrl = await assertSafeUrl(rawUrl, { allowHosts, allowHttp, dnsLookup });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.max(500, Number(timeoutMs) || 8000));

  try {
    const res = await fetchImpl(safeUrl.toString(), {
      method,
      headers,
      body,
      redirect: 'manual',
      signal: controller.signal,
    });

    if (res.status >= 300 && res.status < 400) {
      throw new Error('SSRF blocked: HTTP redirects are disallowed on safeFetch.');
    }

    const contentLen = Number(res.headers?.get?.('content-length') || 0);
    if (contentLen > maxBytes) {
      throw new Error(`Response exceeds maximum allowed byte size (${maxBytes} bytes).`);
    }

    const arrayBuf = await res.arrayBuffer();
    if (arrayBuf.byteLength > maxBytes) {
      throw new Error(`Response body exceeds maximum allowed byte size (${maxBytes} bytes).`);
    }

    const buffer = Buffer.from(arrayBuf);
    return {
      ok: res.ok,
      status: res.status,
      headers: res.headers,
      buffer,
      text: () => buffer.toString('utf8'),
      json: () => JSON.parse(buffer.toString('utf8')),
    };
  } finally {
    clearTimeout(timer);
  }
}
