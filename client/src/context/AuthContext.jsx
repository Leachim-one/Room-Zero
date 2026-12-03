import React, { createContext, useState, useEffect, useCallback } from 'react';
import api from '../api/axios';
import { clearAllLocalFirstCaches } from '../modules/offline/localFirstCache';
import { clearOfflineQueue } from '../modules/offline/offlineQueue';
import { invalidateShelfCache } from '../modules/library/readingCache';

export const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Validate session on initial load via /auth/me
  const checkAuth = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await api.get('/auth/me');
      if (res.data?.success && res.data.data?.user) {
        setUser(res.data.data.user);
      } else {
        setUser(null);
      }
    } catch (err) {
      // 401 or network error simply means unauthenticated guest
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
      setUser(res.data.data.user);
      return res.data.data.user;
    } catch (err) {
      setError(err.message);
      throw err;
    }
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch (err) {
      console.warn('Logout API error:', err);
    } finally {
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
    }
  };

  // Refresh user profile in background without tearing down component tree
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
    checkAuth,
    refreshUser,
    isAuthenticated: !!user,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
