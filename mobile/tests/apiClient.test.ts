import { createApiClient, type AuthTokens } from '@/api/client';

describe('Mobile API client auth & single-flight refresh rotation', () => {
  test('attaches Bearer token, forwards Idempotency-Key, and rotates once on parallel 401s', async () => {
    let tokens: AuthTokens | null = {
      accessToken: 'expired-access-1',
      refreshToken: 'refresh-1',
      sessionId: 'sess-1',
      familyId: 'fam-1',
    };
    const authFailures = jest.fn(async () => {
      tokens = null;
    });
    const tokensUpdated = jest.fn(async (next: AuthTokens) => {
      tokens = next;
    });

    let refreshCalls = 0;
    const seenHeaders: Array<Record<string, string>> = [];

    const mockFetch = jest.fn(async (url: string, init?: RequestInit) => {
      const headers = (init?.headers || {}) as Record<string, string>;
      seenHeaders.push(headers);

      if (url.endsWith('/auth/mobile/refresh')) {
        refreshCalls += 1;
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              accessToken: 'fresh-access-2',
              refreshToken: 'refresh-2',
              sessionId: 'sess-1',
              familyId: 'fam-1',
            },
          }),
          { status: 200 }
        );
      }

      if (headers.Authorization === 'Bearer expired-access-1') {
        return new Response(JSON.stringify({ message: 'Expired' }), { status: 401 });
      }

      return new Response(JSON.stringify({ success: true, data: { ok: true } }), { status: 200 });
    });

    const client = createApiClient({
      getBaseUrl: () => 'https://example.test/api/v1',
      fetchImpl: mockFetch as unknown as typeof fetch,
      getTokens: () => tokens,
      onTokensUpdated: tokensUpdated,
      onAuthFailure: authFailures,
    });

    const [a, b] = await Promise.all([
      client.request('/sync/changes', { idempotencyKey: 'idem-abc-123' }),
      client.request('/auth/me'),
    ]);

    expect(a).toEqual({ ok: true });
    expect(b).toEqual({ ok: true });
    expect(refreshCalls).toBe(1);
    expect(tokensUpdated).toHaveBeenCalledTimes(1);
    expect(authFailures).not.toHaveBeenCalled();
    expect(seenHeaders.some((h) => h['Idempotency-Key'] === 'idem-abc-123')).toBe(true);
  });

  test('calls onAuthFailure when refresh rotation fails', async () => {
    let tokens: AuthTokens | null = {
      accessToken: 'expired-access',
      refreshToken: 'revoked-refresh',
      sessionId: 'sess-2',
      familyId: 'fam-2',
    };
    const onAuthFailure = jest.fn(async () => {
      tokens = null;
    });

    const mockFetch = jest.fn(async () => {
      return new Response(JSON.stringify({ message: 'Revoked' }), { status: 401 });
    });

    const client = createApiClient({
      getBaseUrl: () => 'https://example.test/api/v1',
      fetchImpl: mockFetch as unknown as typeof fetch,
      getTokens: () => tokens,
      onTokensUpdated: jest.fn(),
      onAuthFailure,
    });

    await expect(client.request('/auth/me')).rejects.toThrow('Revoked');
    expect(onAuthFailure).toHaveBeenCalledTimes(1);
  });
});
