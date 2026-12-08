import { getApiBaseUrl } from './config';

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  sessionId: string;
  familyId: string;
  accessTokenExpiresAt?: string;
  refreshTokenExpiresAt?: string;
}

export class ApiClientError extends Error {
  status: number;
  code?: string;
  details?: unknown;

  constructor(message: string, status = 500, code?: string, details?: unknown) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface ApiClientDeps {
  getBaseUrl?: () => string;
  fetchImpl?: typeof fetch;
  getTokens: () => AuthTokens | null;
  onTokensUpdated: (tokens: AuthTokens) => Promise<void> | void;
  onAuthFailure: () => Promise<void> | void;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  idempotencyKey?: string;
  skipAuth?: boolean;
  headers?: Record<string, string>;
}

export function createApiClient(deps: ApiClientDeps) {
  const getBase = deps.getBaseUrl || getApiBaseUrl;
  const doFetch = deps.fetchImpl || fetch;
  let refreshInFlight: Promise<AuthTokens | null> | null = null;

  async function refreshTokensOnce(): Promise<AuthTokens | null> {
    if (refreshInFlight) return refreshInFlight;

    refreshInFlight = (async () => {
      const current = deps.getTokens();
      if (!current?.refreshToken) return null;

      try {
        const res = await doFetch(`${getBase()}/auth/mobile/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken: current.refreshToken }),
        });

        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.data?.accessToken || !json?.data?.refreshToken) {
          await deps.onAuthFailure();
          return null;
        }

        const next: AuthTokens = {
          accessToken: json.data.accessToken,
          refreshToken: json.data.refreshToken,
          sessionId: json.data.sessionId || current.sessionId,
          familyId: json.data.familyId || current.familyId,
          accessTokenExpiresAt: json.data.accessTokenExpiresAt,
          refreshTokenExpiresAt: json.data.refreshTokenExpiresAt,
        };
        await deps.onTokensUpdated(next);
        return next;
      } catch {
        return null;
      } finally {
        refreshInFlight = null;
      }
    })();

    return refreshInFlight;
  }

  async function request<T = unknown>(
    path: string,
    options: RequestOptions = {},
    allowRetry = true
  ): Promise<T> {
    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    const url = `${getBase()}${cleanPath}`;
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...(options.headers || {}),
    };

    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (options.idempotencyKey) {
      headers['Idempotency-Key'] = options.idempotencyKey;
    }
    if (!options.skipAuth) {
      const tokens = deps.getTokens();
      if (tokens?.accessToken) {
        headers.Authorization = `Bearer ${tokens.accessToken}`;
      }
    }

    const res = await doFetch(url, {
      method: options.method || 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });

    if (res.status === 401 && !options.skipAuth && allowRetry) {
      const refreshed = await refreshTokensOnce();
      if (refreshed?.accessToken) {
        return request<T>(path, options, false);
      }
    }

    const text = await res.text();
    let json: Record<string, unknown> | null = null;
    try {
      json = text ? (JSON.parse(text) as Record<string, unknown>) : null;
    } catch {
      json = null;
    }

    if (!res.ok) {
      const msg =
        (typeof json?.message === 'string' && json.message) ||
        `Request failed with status ${res.status}`;
      throw new ApiClientError(
        msg,
        res.status,
        typeof json?.code === 'string' ? json.code : undefined,
        json
      );
    }

    return (json?.data !== undefined ? json.data : json) as T;
  }

  return { request, refreshTokensOnce };
}
