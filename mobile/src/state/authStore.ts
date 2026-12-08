import { create } from 'zustand';
import {
  clearAuthSession,
  loadAuthSession,
  saveAuthSession,
  type StoredAuthSession,
} from '@/native/secureStorage';
import type { AuthTokens } from '@/api/client';

export interface MobileUser {
  _id?: string;
  id?: string;
  name: string;
  email: string;
  timezone?: string;
}

interface AuthState {
  hydrated: boolean;
  isAuthenticated: boolean;
  user: MobileUser | null;
  accessToken: string | null;
  refreshToken: string | null;
  sessionId: string | null;
  familyId: string | null;
  pushToken: string | null;
  hydrate: () => Promise<void>;
  setSession: (payload: { user: MobileUser } & AuthTokens) => Promise<void>;
  setTokens: (tokens: AuthTokens) => Promise<void>;
  setUser: (user: MobileUser | null) => void;
  setPushToken: (token: string | null) => void;
  clearLocalSession: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  hydrated: false,
  isAuthenticated: false,
  user: null,
  accessToken: null,
  refreshToken: null,
  sessionId: null,
  familyId: null,
  pushToken: null,

  hydrate: async () => {
    const saved = await loadAuthSession();
    if (!saved) {
      set({ hydrated: true, isAuthenticated: false });
      return;
    }
    set({
      hydrated: true,
      isAuthenticated: true,
      accessToken: saved.accessToken,
      refreshToken: saved.refreshToken,
      sessionId: saved.sessionId,
      familyId: saved.familyId,
    });
  },

  setSession: async (payload) => {
    const stored: StoredAuthSession = {
      accessToken: payload.accessToken,
      refreshToken: payload.refreshToken,
      sessionId: payload.sessionId,
      familyId: payload.familyId,
      accessTokenExpiresAt: payload.accessTokenExpiresAt,
      refreshTokenExpiresAt: payload.refreshTokenExpiresAt,
    };
    await saveAuthSession(stored);
    set({
      hydrated: true,
      isAuthenticated: true,
      user: payload.user,
      accessToken: payload.accessToken,
      refreshToken: payload.refreshToken,
      sessionId: payload.sessionId,
      familyId: payload.familyId,
    });
  },

  setTokens: async (tokens) => {
    const current = get();
    const stored: StoredAuthSession = {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      sessionId: tokens.sessionId || current.sessionId || '',
      familyId: tokens.familyId || current.familyId || '',
      accessTokenExpiresAt: tokens.accessTokenExpiresAt,
      refreshTokenExpiresAt: tokens.refreshTokenExpiresAt,
    };
    await saveAuthSession(stored);
    set({
      isAuthenticated: true,
      accessToken: stored.accessToken,
      refreshToken: stored.refreshToken,
      sessionId: stored.sessionId,
      familyId: stored.familyId,
    });
  },

  setUser: (user) => set({ user }),

  setPushToken: (pushToken) => set({ pushToken }),

  clearLocalSession: async () => {
    await clearAuthSession();
    set({
      hydrated: true,
      isAuthenticated: false,
      user: null,
      accessToken: null,
      refreshToken: null,
      sessionId: null,
      familyId: null,
    });
  },
}));
