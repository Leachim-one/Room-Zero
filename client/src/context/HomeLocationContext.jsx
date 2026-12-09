import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import api from '../api/axios';
import { useAuth } from '../hooks/useAuth';
import { DEFAULT_TIMEZONE } from '../utils/liveClock';

export const DEFAULT_HOME_LOCATION = Object.freeze({
  city: 'Lagos',
  lat: 6.435,
  lng: 3.448,
  timezone: DEFAULT_TIMEZONE,
  isCustom: false,
});

const HomeLocationContext = createContext({
  homeLocation: DEFAULT_HOME_LOCATION,
  loading: false,
  refreshHomeLocation: async () => {},
  updateHomeLocation: async () => {},
});

export function HomeLocationProvider({ children }) {
  const { isAuthenticated, user, refreshUser } = useAuth();
  const [homeLocation, setHomeLocation] = useState(DEFAULT_HOME_LOCATION);
  const [loading, setLoading] = useState(false);

  const fallbackFromUser = useMemo(
    () => ({
      city: 'Lagos',
      lat: 6.435,
      lng: 3.448,
      timezone: user?.timezone || DEFAULT_TIMEZONE,
      isCustom: false,
    }),
    [user?.timezone]
  );

  const refreshHomeLocation = useCallback(async () => {
    if (!isAuthenticated) {
      setHomeLocation(fallbackFromUser);
      return;
    }
    setLoading(true);
    try {
      const res = await api.get('/account/home-location');
      const hl = res.data?.data?.homeLocation;
      if (hl) {
        setHomeLocation(hl);
      } else {
        setHomeLocation(fallbackFromUser);
      }
    } catch {
      setHomeLocation(fallbackFromUser);
    } finally {
      setLoading(false);
    }
  }, [fallbackFromUser, isAuthenticated]);

  useEffect(() => {
    refreshHomeLocation();
  }, [refreshHomeLocation]);

  const updateHomeLocation = useCallback(
    async (payload) => {
      const res = await api.put('/account/home-location', payload);
      const next = res.data?.data?.homeLocation;
      if (next) {
        setHomeLocation(next);
      }
      if (payload?.timezone && refreshUser) {
        await refreshUser();
      }
      return next;
    },
    [refreshUser]
  );

  const value = useMemo(
    () => ({ homeLocation, loading, refreshHomeLocation, updateHomeLocation }),
    [homeLocation, loading, refreshHomeLocation, updateHomeLocation]
  );

  return <HomeLocationContext.Provider value={value}>{children}</HomeLocationContext.Provider>;
}

export function useHomeLocation() {
  return useContext(HomeLocationContext);
}
