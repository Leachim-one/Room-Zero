import { Platform } from 'react-native';
import { createApiClient, type AuthTokens, type RequestOptions } from './client';
import { useAuthStore } from '@/state/authStore';

export const apiClient = createApiClient({
  getTokens: () => {
    const s = useAuthStore.getState();
    if (!s.accessToken || !s.refreshToken) return null;
    return {
      accessToken: s.accessToken,
      refreshToken: s.refreshToken,
      sessionId: s.sessionId || '',
      familyId: s.familyId || '',
    };
  },
  onTokensUpdated: async (tokens: AuthTokens) => {
    await useAuthStore.getState().setTokens(tokens);
  },
  onAuthFailure: async () => {
    await useAuthStore.getState().clearLocalSession();
  },
});

export function apiRequest<T = unknown>(path: string, options?: RequestOptions): Promise<T> {
  return apiClient.request<T>(path, options);
}

export interface MobileLoginResult extends AuthTokens {
  user: {
    _id?: string;
    id?: string;
    name: string;
    email: string;
    timezone?: string;
  };
}

export async function loginMobile(email: string, password: string): Promise<MobileLoginResult> {
  return apiRequest<MobileLoginResult>('/auth/mobile/login', {
    method: 'POST',
    skipAuth: true,
    body: {
      email,
      password,
      platform: Platform.OS === 'ios' ? 'ios' : 'android',
      deviceName: 'Room Zero Android',
      appVersion: '1.0.0',
    },
  });
}

export async function fetchMe() {
  return apiRequest<{ user: MobileLoginResult['user'] }>('/auth/me');
}

export async function logoutMobile(refreshToken?: string | null, pushToken?: string | null) {
  return apiRequest('/auth/mobile/logout', {
    method: 'POST',
    body: {
      ...(refreshToken ? { refreshToken } : {}),
      ...(pushToken ? { pushToken } : {}),
    },
  });
}

export async function logoutAllDevices() {
  return apiRequest('/auth/logout-all', { method: 'POST' });
}
