import React, { createContext, useState, useEffect, useCallback } from 'react';
import api from '../api/axios';
import { getPlatform, isNative, secureStorage } from '../platform';
import { clearAllLocalFirstCaches } from '../modules/offline/localFirstCache';
import { clearOfflineQueue } from '../modules/offline/offlineQueue';
import { invalidateShelfCache } from '../modules/library/readingCache';

export const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const checkAuth = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      if (isNative()) {
        const tokens = await secureStorage.getAuthTokens();
        if (!tokens?.accessToken && !tokens?.refreshToken) {
          setUser(null);
          return;
        }
      }
      const res = await api.get('/auth/me');
      if (res.data?.success && res.data.data?.user) {
        setUser(res.data.data.user);
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  const login = async (email, password) => {
    setError(null);
    try {
      if (isNative()) {
        const res = await api.post('/auth/mobile/login', {
          email,
          password,
          platform: getPlatform() === 'ios' ? 'ios' : 'android',
          deviceName: `Room Zero ${getPlatform()}`,
          appVersion: '2.4.0',
        });
        const data = res.data?.data || {};
        if (data.accessToken && data.refreshToken) {
          await secureStorage.setAuthTokens({
            accessToken: data.accessToken,
            refreshToken: data.refreshToken,
            sessionId: data.sessionId || '',
            familyId: data.familyId || '',
          });
        }
        setUser(data.user || null);
        return data.user;
      }

      const res = await api.post('/auth/login', { email, password });
      setUser(res.data.data.user);
      return res.data.data.user;
    } catch (err) {
      setError(err.message);
      throw err;
    }
  };

  const register = async ({ email, password, name, timezone }) => {
    setError(null);
    try {
      const res = await api.post('/auth/register', { email, password, name, timezone });
      if (isNative()) {
        return login(email, password);
      }
      setUser(res.data.data.user);
      return res.data.data.user;
    } catch (err) {
      setError(err.message);
      throw err;
    }
  };

  const cleanupLocalAuthState = useCallback(async () => {
    await secureStorage.clearAuthTokens().catch(() => {});
    invalidateShelfCache();
    await clearAllLocalFirstCaches().catch(() => {});
    await clearOfflineQueue().catch(() => {});
    if (typeof navigator !== 'undefined' && navigator.serviceWorker?.controller) {
      try {
        navigator.serviceWorker.controller.postMessage({ type: 'CLEAR_AUTH_CACHES' });
      } catch {
        // ignore
      }
    }
    setUser(null);
  }, []);

  const logout = async () => {
    try {
      if (isNative()) {
        const tokens = await secureStorage.getAuthTokens();
        await api.post('/auth/mobile/logout', {
          ...(tokens?.refreshToken ? { refreshToken: tokens.refreshToken } : {}),
        });
      } else {
        await api.post('/auth/logout');
      }
    } catch (err) {
      console.warn('Logout API error:', err);
    } finally {
      await cleanupLocalAuthState();
    }
  };

  const logoutAllDevices = async () => {
    try {
      await api.post('/auth/logout-all');
    } catch (err) {
      console.warn('Logout-all API error:', err);
    } finally {
      await cleanupLocalAuthState();
    }
  };

  const refreshUser = useCallback(async () => {
    try {
      const res = await api.get('/auth/me');
      if (res.data?.success && res.data.data?.user) {
        setUser(res.data.data.user);
      }
    } catch (err) {
      console.warn('Background user refresh warning:', err);
    }
  }, []);

  const value = {
    user,
    loading,
    error,
    login,
    register,
    logout,
    logoutAllDevices,
    checkAuth,
    refreshUser,
    isAuthenticated: !!user,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
