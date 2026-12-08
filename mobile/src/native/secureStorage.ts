import * as SecureStore from 'expo-secure-store';

const SESSION_STORAGE_KEY = 'roomzero.auth.session.v1';

export interface StoredAuthSession {
  accessToken: string;
  refreshToken: string;
  sessionId: string;
  familyId: string;
  accessTokenExpiresAt?: string;
  refreshTokenExpiresAt?: string;
}

export async function saveAuthSession(session: StoredAuthSession): Promise<void> {
  await SecureStore.setItemAsync(SESSION_STORAGE_KEY, JSON.stringify(session));
}

export async function loadAuthSession(): Promise<StoredAuthSession | null> {
  try {
    const raw = await SecureStore.getItemAsync(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredAuthSession>;
    if (!parsed.accessToken || !parsed.refreshToken) return null;
    return {
      accessToken: String(parsed.accessToken),
      refreshToken: String(parsed.refreshToken),
      sessionId: String(parsed.sessionId || ''),
      familyId: String(parsed.familyId || ''),
      accessTokenExpiresAt: parsed.accessTokenExpiresAt,
      refreshTokenExpiresAt: parsed.refreshTokenExpiresAt,
    };
  } catch {
    return null;
  }
}

export async function clearAuthSession(): Promise<void> {
  await SecureStore.deleteItemAsync(SESSION_STORAGE_KEY);
}
