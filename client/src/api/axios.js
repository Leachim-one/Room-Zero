import axios from 'axios';
import {
  attachAutoOfflineSync,
  enqueueOfflineWrite,
  flushOfflineWrites,
} from '../modules/offline/offlineQueue';

function resolveApiBaseUrl() {
  const configured = import.meta.env.VITE_API_URL || '';
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    const isLoopbackHost = host === 'localhost' || host === '127.0.0.1';
    if (!isLoopbackHost && (!configured || /\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(configured))) {
      return '/api/v1';
    }
  }
  return configured || '/api/v1';
}

const DEFAULT_TIMEOUT_MS = 15000;
const HEAVY_TIMEOUT_MS = 45000;
const HEAVY_PATH_REGEX = /\/reading\/books\/.*\/(complete|deeper)|\/languages\/.*\/(speech|stt)|\/ai\/|\/cs-mentor\//i;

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
  withCredentials: true, // Send httpOnly cookies with requests
  timeout: DEFAULT_TIMEOUT_MS,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  if (!config.timeout || config.timeout === DEFAULT_TIMEOUT_MS) {
    config.timeout = HEAVY_PATH_REGEX.test(String(config.url || ''))
      ? HEAVY_TIMEOUT_MS
      : DEFAULT_TIMEOUT_MS;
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

// Response interceptor: GET backoff retry + offline mutation queueing + clean error formatting
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error?.__fastOfflineQueue || (!error?.response && isQueueableOfflineWrite(error?.config))) {
      await enqueueOfflineWrite({
        method: error.config.method,
        url: error.config.url,
        body:
          typeof error.config.data === 'string'
            ? (() => {
                try {
                  return JSON.parse(error.config.data);
                } catch {
                  return error.config.data;
                }
              })()
            : error.config.data,
      });
      return {
        data: { success: true, queuedOffline: true },
        status: 202,
        statusText: 'Accepted (Offline Queued)',
        headers: {},
        config: error.config,
      };
    }

    if (axios.isCancel(error) || error.name === 'CanceledError' || error.code === 'ERR_CANCELED') {
      return Promise.reject(error);
    }

    const config = error?.config;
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
