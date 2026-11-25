import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useLocation } from 'react-router-dom';
import api from '../api/axios';
import { useAuth } from '../hooks/useAuth';
import { useToast } from './ToastContext';
import {
  NON_TOGGLEABLE_IDS,
  FEATURE_REGISTRY,
  computeEffectiveDisabledFeatures,
  getFeatureDefinition,
} from '../config/featureRegistry';

export const FEATURE_TOGGLES_CACHE_PREFIX = 'rz_feature_toggles_v1:';
const BROADCAST_CHANNEL_NAME = 'rz_feature_toggles_sync';

const FeatureTogglesContext = createContext(null);

function getCacheKey(userId) {
  return userId ? `${FEATURE_TOGGLES_CACHE_PREFIX}${userId}` : null;
}

function readCachedToggles(userId) {
  if (typeof window === 'undefined' || !userId) return null;
  try {
    const raw = localStorage.getItem(getCacheKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed?.disabledFeatureIds)) return null;
    const disabledFeatureIds = [...new Set(parsed.disabledFeatureIds)].sort();
    return {
      disabledFeatureIds,
      effectiveDisabledFeatureIds: computeEffectiveDisabledFeatures(disabledFeatureIds),
      featureTimestamps: parsed.featureTimestamps || {},
      updatedAt: parsed.updatedAt || null,
    };
  } catch {
    return null;
  }
}

function writeCachedToggles(userId, state) {
  if (typeof window === 'undefined' || !userId) return;
  try {
    localStorage.setItem(
      getCacheKey(userId),
      JSON.stringify({
        disabledFeatureIds: state.disabledFeatureIds || [],
        featureTimestamps: state.featureTimestamps || {},
        updatedAt: state.updatedAt || new Date().toISOString(),
      })
    );
  } catch {
    // ignore quota errors
  }
}

const EMPTY_STATE = {
  userId: null,
  disabledFeatureIds: [],
  effectiveDisabledFeatureIds: [],
  featureTimestamps: {},
  updatedAt: null,
};

export function FeatureTogglesProvider({ children }) {
  const { user, loading: authLoading } = useAuth();
  const toast = useToast();
  const location = useLocation();
  const userId = user?._id ? String(user._id) : null;

  const [state, setState] = useState(() => {
    const cached = readCachedToggles(userId);
    return cached ? { userId, ...cached } : EMPTY_STATE;
  });
  const [saving, setSaving] = useState(false);

  const matchesUser = Boolean(userId) && state.userId === userId;
  const cachedSync = !matchesUser && userId ? readCachedToggles(userId) : null;
  const activeState = matchesUser
    ? state
    : cachedSync
    ? { userId, ...cachedSync }
    : EMPTY_STATE;
  const resolvedLoaded =
    !authLoading && (!userId || matchesUser || Boolean(cachedSync));

  // Distinguish initial/deep-link browser load from in-app SPA navigation
  const prevPathRef = useRef(location.pathname);
  const [navTransitionCount, setNavTransitionCount] = useState(0);
  useEffect(() => {
    const prev = prevPathRef.current;
    const next = location.pathname;
    if (prev !== next) {
      prevPathRef.current = next;
      if (!['/login', '/register'].includes(prev) && !['/login', '/register'].includes(next)) {
        setNavTransitionCount((c) => c + 1);
      }
    }
  }, [location.pathname]);

  const channelRef = useRef(null);

  const applyAuthoritativeState = useCallback(
    (data, { broadcast = false } = {}) => {
      const nextExplicit = Array.isArray(data?.disabledFeatureIds)
        ? [...new Set(data.disabledFeatureIds)].sort()
        : [];
      const nextEffective = Array.isArray(data?.effectiveDisabledFeatureIds)
        ? [...new Set(data.effectiveDisabledFeatureIds)].sort()
        : computeEffectiveDisabledFeatures(nextExplicit);
      const next = {
        userId,
        disabledFeatureIds: nextExplicit,
        effectiveDisabledFeatureIds: nextEffective,
        featureTimestamps: data?.featureTimestamps || {},
        updatedAt: data?.updatedAt || new Date().toISOString(),
      };
      setState(next);
      if (userId) {
        writeCachedToggles(userId, next);
      }
      if (broadcast && channelRef.current) {
        try {
          channelRef.current.postMessage(next);
        } catch {
          // ignore
        }
      }
    },
    [userId]
  );

  const refreshFeatures = useCallback(async () => {
    if (!userId) return null;
    try {
      const res = await api.get('/settings/features');
      const data = res?.data?.data;
      if (data) {
        applyAuthoritativeState(data, { broadcast: false });
      } else {
        setState((prev) => ({ ...prev, userId }));
      }
      return data;
    } catch {
      setState((prev) => ({ ...prev, userId }));
      return null;
    }
  }, [userId, applyAuthoritativeState]);

  // Sync user cache and fetch authoritative server feature settings
  useEffect(() => {
    if (authLoading) return;
    if (!userId) {
      setState(EMPTY_STATE);
      return;
    }

    const cached = readCachedToggles(userId);
    if (cached) {
      setState({ userId, ...cached });
    }

    refreshFeatures();
  }, [userId, authLoading, refreshFeatures]);

  // Cross-tab sync: BroadcastChannel + window storage event
  useEffect(() => {
    if (typeof window === 'undefined' || !userId) return undefined;

    let channel = null;
    if (typeof window.BroadcastChannel === 'function') {
      channel = new window.BroadcastChannel(BROADCAST_CHANNEL_NAME);
      channelRef.current = channel;
      channel.onmessage = (event) => {
        const msg = event?.data;
        if (!msg || String(msg.userId) !== userId) return;
        applyAuthoritativeState(msg, { broadcast: false });
      };
    }

    const expectedKey = getCacheKey(userId);
    const onStorage = (e) => {
      if (e.key !== expectedKey || !e.newValue) return;
      try {
        const parsed = JSON.parse(e.newValue);
        applyAuthoritativeState(parsed, { broadcast: false });
      } catch {
        // ignore invalid storage payload
      }
    };
    window.addEventListener('storage', onStorage);

    return () => {
      window.removeEventListener('storage', onStorage);
      if (channel) {
        channel.close();
        if (channelRef.current === channel) {
          channelRef.current = null;
        }
      }
    };
  }, [userId, applyAuthoritativeState]);

  const setFeatureEnabled = useCallback(
    async (featureId, enabled, { autoEnableParent = false } = {}) => {
      if (!userId || NON_TOGGLEABLE_IDS.includes(featureId)) return false;

      const prevState = { ...activeState, userId };
      const prevSet = new Set(prevState.disabledFeatureIds);
      const def = getFeatureDefinition(featureId);

      if (enabled) {
        if (autoEnableParent && def?.parent) {
          prevSet.delete(def.parent);
        }
        prevSet.delete(featureId);
      } else {
        prevSet.add(featureId);
      }

      const optimisticExplicit = Array.from(prevSet).sort();
      const optimistic = {
        ...prevState,
        userId,
        disabledFeatureIds: optimisticExplicit,
        effectiveDisabledFeatureIds: computeEffectiveDisabledFeatures(optimisticExplicit),
        updatedAt: new Date().toISOString(),
      };
      setState(optimistic);
      if (userId) writeCachedToggles(userId, optimistic);
      setSaving(true);

      try {
        const res = await api.put('/settings/features', {
          featureId,
          enabled: Boolean(enabled),
          autoEnableParent: Boolean(autoEnableParent),
        });
        const data = res?.data?.data;
        if (data) {
          applyAuthoritativeState(data, { broadcast: true });
        }
        return true;
      } catch (err) {
        setState(prevState);
        if (userId) writeCachedToggles(userId, prevState);
        toast.error(err.message || 'Failed to update feature setting.');
        return false;
      } finally {
        setSaving(false);
      }
    },
    [userId, activeState, applyAuthoritativeState, toast]
  );

  const enableAllFeatures = useCallback(async () => {
    if (!userId) return false;
    const prevState = { ...activeState, userId };
    const optimisticAll = {
      ...prevState,
      userId,
      disabledFeatureIds: [],
      effectiveDisabledFeatureIds: [],
      updatedAt: new Date().toISOString(),
    };
    setState(optimisticAll);
    if (userId) writeCachedToggles(userId, optimisticAll);
    setSaving(true);
    try {
      const res = await api.put('/settings/features', { disabledFeatureIds: [] });
      const data = res?.data?.data;
      if (data) {
        applyAuthoritativeState(data, { broadcast: true });
      }
      return true;
    } catch (err) {
      setState(prevState);
      if (userId) writeCachedToggles(userId, prevState);
      toast.error(err.message || 'Failed to enable all features.');
      return false;
    } finally {
      setSaving(false);
    }
  }, [userId, activeState, applyAuthoritativeState, toast]);

  const effectiveSet = useMemo(
    () => new Set(activeState.effectiveDisabledFeatureIds || []),
    [activeState.effectiveDisabledFeatureIds]
  );
  const explicitSet = useMemo(
    () => new Set(activeState.disabledFeatureIds || []),
    [activeState.disabledFeatureIds]
  );

  const isFeatureEnabled = useCallback(
    (featureId) => {
      const clean = String(featureId || '').trim();
      if (!clean || NON_TOGGLEABLE_IDS.includes(clean)) return true;
      return !effectiveSet.has(clean);
    },
    [effectiveSet]
  );

  const isFeatureExplicitlyDisabled = useCallback(
    (featureId) => explicitSet.has(String(featureId || '').trim()),
    [explicitSet]
  );

  const value = useMemo(
    () => ({
      registry: FEATURE_REGISTRY,
      disabledFeatureIds: activeState.disabledFeatureIds,
      effectiveDisabledFeatureIds: activeState.effectiveDisabledFeatureIds,
      featureTimestamps: activeState.featureTimestamps,
      updatedAt: activeState.updatedAt,
      loaded: resolvedLoaded,
      saving,
      hasNavigatedInApp: navTransitionCount > 0,
      isFeatureEnabled,
      isFeatureExplicitlyDisabled,
      setFeatureEnabled,
      enableAllFeatures,
      refreshFeatures,
    }),
    [
      activeState,
      resolvedLoaded,
      saving,
      navTransitionCount,
      isFeatureEnabled,
      isFeatureExplicitlyDisabled,
      setFeatureEnabled,
      enableAllFeatures,
      refreshFeatures,
    ]
  );

  return (
    <FeatureTogglesContext.Provider value={value}>
      {children}
    </FeatureTogglesContext.Provider>
  );
}

export function useFeatureToggles() {
  const ctx = useContext(FeatureTogglesContext);
  if (!ctx) {
    return {
      registry: FEATURE_REGISTRY,
      disabledFeatureIds: [],
      effectiveDisabledFeatureIds: [],
      featureTimestamps: {},
      updatedAt: null,
      loaded: true,
      saving: false,
      hasNavigatedInApp: false,
      isFeatureEnabled: () => true,
      isFeatureExplicitlyDisabled: () => false,
      setFeatureEnabled: async () => true,
      enableAllFeatures: async () => true,
      refreshFeatures: async () => null,
    };
  }
  return ctx;
}
