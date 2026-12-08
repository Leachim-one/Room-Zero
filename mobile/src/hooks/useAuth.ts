import { useCallback } from 'react';
import { useAuthStore } from '@/state/authStore';
import { loginMobile, logoutMobile, logoutAllDevices } from '@/api/auth.api';

export function useAuth() {
  const hydrated = useAuthStore((s) => s.hydrated);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const user = useAuthStore((s) => s.user);
  const refreshToken = useAuthStore((s) => s.refreshToken);
  const pushToken = useAuthStore((s) => s.pushToken);
  const setSession = useAuthStore((s) => s.setSession);
  const clearLocalSession = useAuthStore((s) => s.clearLocalSession);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const result = await loginMobile(email.trim().toLowerCase(), password);
      await setSession(result);
      return result;
    },
    [setSession]
  );

  const signOut = useCallback(async () => {
    try {
      await logoutMobile(refreshToken, pushToken);
    } catch {
      // Clear local session even if server is unreachable
    }
    await clearLocalSession();
  }, [clearLocalSession, pushToken, refreshToken]);

  const signOutAll = useCallback(async () => {
    try {
      await logoutAllDevices();
    } catch {
      // Ignore network errors while wiping local tokens
    }
    await clearLocalSession();
  }, [clearLocalSession]);

  return {
    hydrated,
    isAuthenticated,
    user,
    signIn,
    signOut,
    signOutAll,
  };
}
