import axios from 'axios';
import {
  attachAutoOfflineSync,
  enqueueOfflineWrite,
  flushOfflineWrites,
} from '../modules/offline/offlineQueue';
import { isNative, getPlatform, secureStorage } from '../platform';
import {
  getActiveApiHost as formatApiHost,
  resolveApiBaseUrl as computeApiBaseUrl,
} from './apiConfig';

export function resolveApiBaseUrl() {
  const configured = import.meta.env.VITE_API_URL || '';
  const nativeUrl = import.meta.env.VITE_NATIVE_API_URL || '';
  const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
  return computeApiBaseUrl({
    configured,
    nativeUrl,
    native: isNative(),
    hostname,
    prod: Boolean(import.meta.env.PROD),
  });
}

export function getActiveApiHost() {
  const origin = typeof window !== 'undefined' ? window.location.host : '';
  return formatApiHost(resolveApiBaseUrl(), origin);
}

const DEFAULT_TIMEOUT_MS = 15000;
const HEAVY_TIMEOUT_MS = 45000;
const HEAVY_PATH_REGEX =
  /\/reading\/books\/.*\/(complete|deeper)|\/languages\/.*\/(speech|stt)|\/ai\/|\/cs-mentor\//i;

const OFFLINE_QUEUEABLE_PATHS = [
  /^\/progress(\/|$)/,
  /^\/day\/checklist/,
  /^\/reading\/books\/[^/]+\/position/,
  /^\/languages\/srs\//,
];

function isQueueableOfflineWrite(config) {
  const method = String(config?.method || 'get').toUpperCase();
  if (!['POST', 'PUT', 'PATCH'].includes(method)) return false;
  if (config?.__skipOfflineQueue) return false;
  const cleanUrl = String(config?.url || '').replace(/^\/api\/v1/, '');
  return OFFLINE_QUEUEABLE_PATHS.some((rx) => rx.test(cleanUrl));
}

function isRetryableGetError(error) {
  const method = String(error?.config?.method || 'get').toUpperCase();
  if (method !== 'GET') return false;
  if (axios.isCancel(error) || error.name === 'CanceledError' || error.code === 'ERR_CANCELED') {
    return false;
  }
  const status = error?.response?.status;
  return !status || status === 502 || status === 503 || status === 504 || error.code === 'ECONNABORTED';
}

const api = axios.create({
  baseURL: resolveApiBaseUrl(),
  withCredentials: true, // Web httpOnly cookie auth; ignored safely alongside Bearer on native
  timeout: DEFAULT_TIMEOUT_MS,
  headers: {
    'Content-Type': 'application/json',
  },
});

let refreshInFlight = null;

async function refreshNativeTokensOnce() {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    const tokens = await secureStorage.getAuthTokens();
    if (!tokens?.refreshToken) return null;
    try {
      const res = await axios.post(
        `${resolveApiBaseUrl()}/auth/mobile/refresh`,
        {
          refreshToken: tokens.refreshToken,
          deviceName: `Room Zero ${getPlatform()}`,
        },
        { headers: { 'Content-Type': 'application/json' }, timeout: DEFAULT_TIMEOUT_MS }
      );
      const next = res.data?.data;
      if (next?.accessToken && next?.refreshToken) {
        const updated = {
          accessToken: next.accessToken,
          refreshToken: next.refreshToken,
          sessionId: next.sessionId || tokens.sessionId,
          familyId: next.familyId || tokens.familyId,
        };
        await secureStorage.setAuthTokens(updated);
        return updated;
      }
      await secureStorage.clearAuthTokens();
      return null;
    } catch {
      await secureStorage.clearAuthTokens();
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

api.interceptors.request.use(async (config) => {
  if (!config.timeout || config.timeout === DEFAULT_TIMEOUT_MS) {
    config.timeout = HEAVY_PATH_REGEX.test(String(config.url || ''))
      ? HEAVY_TIMEOUT_MS
      : DEFAULT_TIMEOUT_MS;
  }

  if (isNative() && !config.headers?.Authorization) {
    const tokens = await secureStorage.getAuthTokens();
    if (tokens?.accessToken) {
      config.headers = config.headers || {};
      config.headers.Authorization = `Bearer ${tokens.accessToken}`;
    }
  }

  // If browser knows it is offline & write is safe to defer, queue immediately without waiting 15s
  if (
    typeof navigator !== 'undefined' &&
    navigator.onLine === false &&
    isQueueableOfflineWrite(config)
  ) {
    const adapterErr = new Error('OFFLINE_QUEUED_FAST_PATH');
    adapterErr.config = config;
    adapterErr.__fastOfflineQueue = true;
    return Promise.reject(adapterErr);
  }
  return config;
});

// Response interceptor: Native 401 token refresh + GET backoff retry + offline mutation queueing + clean error formatting
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = error?.config;

    if (
      isNative() &&
      error?.response?.status === 401 &&
      config &&
      !config.__retriedAfterRefresh &&
      !/\/auth\/(mobile\/login|mobile\/refresh|login|register)/.test(String(config.url || ''))
    ) {
      config.__retriedAfterRefresh = true;
      const refreshed = await refreshNativeTokensOnce();
      if (refreshed?.accessToken) {
        config.headers = config.headers || {};
        config.headers.Authorization = `Bearer ${refreshed.accessToken}`;
        return api.request(config);
      }
    }

    if (error?.__fastOfflineQueue || (!error?.response && isQueueableOfflineWrite(config))) {
      await enqueueOfflineWrite({
        method: config.method,
        url: config.url,
        body:
          typeof config.data === 'string'
            ? (() => {
                try {
                  return JSON.parse(config.data);
                } catch {
                  return config.data;
                }
              })()
            : config.data,
      });
      return {
        data: { success: true, queuedOffline: true },
        status: 202,
        statusText: 'Accepted (Offline Queued)',
        headers: {},
        config,
      };
    }

    if (axios.isCancel(error) || error.name === 'CanceledError' || error.code === 'ERR_CANCELED') {
      return Promise.reject(error);
    }

    if (config && isRetryableGetError(error)) {
      config.__retryCount = (config.__retryCount || 0) + 1;
      if (config.__retryCount <= 2) {
        const delayMs = config.__retryCount === 1 ? 400 : 1000;
        await new Promise((r) => setTimeout(r, delayMs));
        return api.request(config);
      }
    }

    const message =
      error.response?.data?.message ||
      (error.response?.data?.errors?.length
        ? error.response.data.errors.map((e) => e.message).join(', ')
        : error.message || 'An unexpected error occurred');

    const err = new Error(message);
    err.response = error.response;
    err.status = error.response?.status;
    return Promise.reject(err);
  }
);

if (typeof window !== 'undefined') {
  attachAutoOfflineSync((cfg) => api.request({ ...cfg, __skipOfflineQueue: true }));
  if (navigator.onLine !== false) {
    setTimeout(() => {
      flushOfflineWrites((cfg) => api.request({ ...cfg, __skipOfflineQueue: true })).catch(() => {});
    }, 2500);
  }
}

export default api;
