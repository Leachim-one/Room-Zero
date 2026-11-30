import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import api from '../../api/axios';
import { useAuth } from '../../hooks/useAuth';
import { useFeatureToggles } from '../../context/FeatureTogglesContext';
import { useToast } from '../../context/ToastContext';
import {
  MODULE_REGISTRY,
  getDefaultExpansionFlags,
  getModuleByFlagKey,
  getModuleById,
  resolveModules,
  resolveNavItems,
} from './moduleRegistry';

export const MODULE_FLAGS_CACHE_PREFIX = 'rz_module_flags_v1:';
const BROADCAST_CHANNEL_NAME = 'rz_module_flags_sync';

const ModuleRegistryContext = createContext(null);

function getCacheKey(userId) {
  return userId ? `${MODULE_FLAGS_CACHE_PREFIX}${userId}` : null;
}

function readCachedFlags(userId) {
  if (typeof window === 'undefined' || !userId) return null;
  try {
    const raw = localStorage.getItem(getCacheKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.flags !== 'object') return null;
    return {
      flags: { ...getDefaultExpansionFlags(), ...parsed.flags },
      updatedAt: parsed.updatedAt || null,
    };
  } catch {
    return null;
  }
}

function writeCachedFlags(userId, flags, updatedAt) {
  if (typeof window === 'undefined' || !userId) return;
  try {
    localStorage.setItem(
      getCacheKey(userId),
      JSON.stringify({
        flags,
        updatedAt: updatedAt || new Date().toISOString(),
      })
    );
  } catch {
    // ignore storage quota errors
  }
}

export function ModuleRegistryProvider({ children }) {
  const { user, loading: authLoading } = useAuth();
  const {
    effectiveDisabledFeatureIds,
    loaded: featureTogglesLoaded,
    setFeatureEnabled,
  } = useFeatureToggles();
  const toast = useToast();
  const userId = user?._id ? String(user._id) : null;

  const [state, setState] = useState(() => {
    const cached = readCachedFlags(userId);
    return {
      userId: cached ? userId : null,
      flags: cached ? cached.flags : getDefaultExpansionFlags(),
      updatedAt: cached?.updatedAt || null,
    };
  });
  const [saving, setSaving] = useState(false);
  const channelRef = useRef(null);

  const matchesUser = Boolean(userId) && state.userId === userId;
  const cachedSync = !matchesUser && userId ? readCachedFlags(userId) : null;
  const activeFlags = useMemo(
    () =>
      matchesUser
        ? state.flags
        : cachedSync
        ? cachedSync.flags
        : getDefaultExpansionFlags(),
    [matchesUser, state.flags, cachedSync]
  );

  const loaded =
    !authLoading &&
    featureTogglesLoaded &&
    (!userId || matchesUser || Boolean(cachedSync));

  const applyAuthoritative = useCallback(
    (flagsPayload, updatedAt, { broadcast = false } = {}) => {
      const merged = { ...getDefaultExpansionFlags(), ...(flagsPayload || {}) };
      const next = {
        userId,
        flags: merged,
        updatedAt: updatedAt || new Date().toISOString(),
      };
      setState(next);
      if (userId) {
        writeCachedFlags(userId, merged, next.updatedAt);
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

  const refreshModules = useCallback(async () => {
    if (!userId) return null;
    try {
      const res = await api.get('/modules');
      const data = res?.data?.data;
      if (data?.flags) {
        applyAuthoritative(data.flags, data.updatedAt, { broadcast: false });
      } else {
        setState((prev) => ({ ...prev, userId }));
      }
      return data;
    } catch {
      setState((prev) => ({ ...prev, userId }));
      return null;
    }
  }, [userId, applyAuthoritative]);

  useEffect(() => {
    if (authLoading) return;
    if (!userId) {
      setState({
        userId: null,
        flags: getDefaultExpansionFlags(),
        updatedAt: null,
      });
      return;
    }
    const cached = readCachedFlags(userId);
    if (cached) {
      setState({ userId, flags: cached.flags, updatedAt: cached.updatedAt });
    }
    refreshModules();
  }, [userId, authLoading, refreshModules]);

  // Cross-tab sync
  useEffect(() => {
    if (typeof window === 'undefined' || !userId) return undefined;
    let channel = null;
    if (typeof window.BroadcastChannel === 'function') {
      channel = new window.BroadcastChannel(BROADCAST_CHANNEL_NAME);
      channelRef.current = channel;
      channel.onmessage = (event) => {
        const msg = event?.data;
        if (!msg || String(msg.userId) !== userId) return;
        applyAuthoritative(msg.flags, msg.updatedAt, { broadcast: false });
      };
    }

    const expectedKey = getCacheKey(userId);
    const onStorage = (e) => {
      if (e.key !== expectedKey || !e.newValue) return;
      try {
        const parsed = JSON.parse(e.newValue);
        if (parsed?.flags) {
          applyAuthoritative(parsed.flags, parsed.updatedAt, { broadcast: false });
        }
      } catch {
        // ignore
      }
    };
    window.addEventListener('storage', onStorage);

    return () => {
      window.removeEventListener('storage', onStorage);
      if (channel) {
        channel.close();
        if (channelRef.current === channel) channelRef.current = null;
      }
    };
  }, [userId, applyAuthoritative]);

  const setModuleEnabled = useCallback(
    async (idOrFlagKey, enabled) => {
      if (!userId) return false;
      const mod = getModuleByFlagKey(idOrFlagKey) || getModuleById(idOrFlagKey);
      if (!mod || !mod.toggleable || !mod.flagKey) return false;

      const nextEnabled = Boolean(enabled);

      // Existing feature flags (such as languages.igbo) delegate directly to FeatureTogglesContext
      if (!mod.flagKey.startsWith('module.')) {
        return setFeatureEnabled(mod.flagKey, nextEnabled, {
          autoEnableParent: nextEnabled,
        });
      }

      const prevFlags = { ...activeFlags };
      const optimisticFlags = { ...activeFlags, [mod.flagKey]: nextEnabled };
      const ts = new Date().toISOString();
      setState({ userId, flags: optimisticFlags, updatedAt: ts });
      writeCachedFlags(userId, optimisticFlags, ts);
      setSaving(true);

      try {
        const res = await api.put('/modules/flags', {
          flagKey: mod.flagKey,
          enabled: nextEnabled,
        });
        const data = res?.data?.data;
        if (data?.flags) {
          applyAuthoritative(data.flags, data.updatedAt, { broadcast: true });
        }
        return true;
      } catch (err) {
        setState({ userId, flags: prevFlags, updatedAt: state.updatedAt });
        writeCachedFlags(userId, prevFlags, state.updatedAt);
        toast.error(err.message || 'Failed to update module switch.');
        return false;
      } finally {
        setSaving(false);
      }
    },
    [userId, activeFlags, state.updatedAt, setFeatureEnabled, applyAuthoritative, toast]
  );

  const resolvedModules = useMemo(
    () =>
      resolveModules(MODULE_REGISTRY, {
        existingDisabledIds: effectiveDisabledFeatureIds,
        expansionFlags: activeFlags,
      }),
    [effectiveDisabledFeatureIds, activeFlags]
  );

  const visibleNavItems = useMemo(
    () =>
      resolveNavItems(MODULE_REGISTRY, {
        existingDisabledIds: effectiveDisabledFeatureIds,
        expansionFlags: activeFlags,
      }),
    [effectiveDisabledFeatureIds, activeFlags]
  );

  const expansionModules = useMemo(
    () => resolvedModules.filter((m) => m.source === 'expansion'),
    [resolvedModules]
  );

  const enabledLookup = useMemo(() => {
    const map = new Map();
    for (const m of resolvedModules) {
      map.set(m.id, m.enabled);
      if (m.flagKey) map.set(m.flagKey, m.enabled);
    }
    return map;
  }, [resolvedModules]);

  const isModuleEnabled = useCallback(
    (idOrFlagKey) => {
      const clean = String(idOrFlagKey || '').trim();
      if (!clean) return true;
      if (enabledLookup.has(clean)) return Boolean(enabledLookup.get(clean));
      return true;
    },
    [enabledLookup]
  );

  const value = useMemo(
    () => ({
      registry: MODULE_REGISTRY,
      modules: resolvedModules,
      expansionModules,
      visibleNavItems,
      expansionFlags: activeFlags,
      loaded,
      saving,
      isModuleEnabled,
      setModuleEnabled,
      refreshModules,
    }),
    [
      resolvedModules,
      expansionModules,
      visibleNavItems,
      activeFlags,
      loaded,
      saving,
      isModuleEnabled,
      setModuleEnabled,
      refreshModules,
    ]
  );

  return (
    <ModuleRegistryContext.Provider value={value}>
      {children}
    </ModuleRegistryContext.Provider>
  );
}

export function useModuleRegistry() {
  const ctx = useContext(ModuleRegistryContext);
  if (!ctx) {
    const defaults = getDefaultExpansionFlags();
    const modules = resolveModules(MODULE_REGISTRY, {
      existingDisabledIds: [],
      expansionFlags: defaults,
    });
    const visibleNavItems = resolveNavItems(MODULE_REGISTRY, {
      existingDisabledIds: [],
      expansionFlags: defaults,
    });
    return {
      registry: MODULE_REGISTRY,
      modules,
      expansionModules: modules.filter((m) => m.source === 'expansion'),
      visibleNavItems,
      expansionFlags: defaults,
      loaded: true,
      saving: false,
      isModuleEnabled: (id) => {
        const found = modules.find((m) => m.id === id || m.flagKey === id);
        return found ? found.enabled : true;
      },
      setModuleEnabled: async () => true,
      refreshModules: async () => null,
    };
  }
  return ctx;
}
