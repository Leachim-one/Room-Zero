const DEFAULT_NATIVE_API_URL = 'https://room-zero-fx3a.onrender.com/api/v1';

export function normalizeApiBaseUrl(rawUrl) {
  const clean = String(rawUrl || '').trim().replace(/\/+$/, '');
  if (!clean) return '/api/v1';
  if (/^https?:\/\//i.test(clean)) {
    return /\/api\/v\d+$/i.test(clean) ? clean : `${clean}/api/v1`;
  }
  return clean;
}

export function resolveApiBaseUrl({
  configured = '',
  nativeUrl = '',
  native = false,
  hostname = '',
  prod = false,
} = {}) {
  if (native) {
    const picked = normalizeApiBaseUrl(nativeUrl || configured || DEFAULT_NATIVE_API_URL);
    if (prod && /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(picked)) {
      return DEFAULT_NATIVE_API_URL;
    }
    return picked;
  }

  const normalized = normalizeApiBaseUrl(configured);
  if (hostname) {
    const isLoopback = hostname === 'localhost' || hostname === '127.0.0.1';
    if (!isLoopback && (!configured || /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(normalized))) {
      return '/api/v1';
    }
  }
  return configured ? normalized : '/api/v1';
}

export function getActiveApiHost(baseUrl, originFallback = '') {
  const val = String(baseUrl || '').trim();
  if (!val) return originFallback || 'relative (/api/v1)';
  if (val.startsWith('/')) {
    return originFallback ? `${originFallback} (${val})` : `Same origin (${val})`;
  }
  try {
    const parsed = new URL(val);
    return parsed.host;
  } catch {
    return val;
  }
}
