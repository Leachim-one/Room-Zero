import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

export const PREFERENCES_STORAGE_KEY = 'rz_user_preferences_v1';

export const DEFAULT_PREFERENCES = {
  distanceUnit: 'km', // 'km' | 'mi'
  weightUnit: 'kg', // 'kg' | 'lb'
  voiceSpeed: 1.0, // 0.75 | 1.0 | 1.25
  reducedMotion: false,
  highContrastOutdoor: false,
  quietHours: {
    enabled: true,
    start: '22:00',
    end: '07:00',
  },
};

const PreferencesContext = createContext(null);

export const PreferencesProvider = ({ children }) => {
  const [preferences, setPreferences] = useState(() => {
    if (typeof window === 'undefined') return DEFAULT_PREFERENCES;
    try {
      const raw = localStorage.getItem(PREFERENCES_STORAGE_KEY);
      if (!raw) return DEFAULT_PREFERENCES;
      return { ...DEFAULT_PREFERENCES, ...JSON.parse(raw) };
    } catch {
      return DEFAULT_PREFERENCES;
    }
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(preferences));
    } catch {}

    const root = document.documentElement;
    if (preferences.highContrastOutdoor) {
      root.classList.add('outdoor-high-contrast');
    } else {
      root.classList.remove('outdoor-high-contrast');
    }

    if (preferences.reducedMotion) {
      root.classList.add('reduce-motion');
    } else {
      root.classList.remove('reduce-motion');
    }
  }, [preferences]);

  const updatePreference = useCallback((key, value) => {
    setPreferences((prev) => ({
      ...prev,
      [key]: value,
    }));
  }, []);

  const resetPreferences = useCallback(() => {
    setPreferences(DEFAULT_PREFERENCES);
  }, []);

  return (
    <PreferencesContext.Provider
      value={{
        preferences,
        updatePreference,
        setPreferences,
        resetPreferences,
      }}
    >
      {children}
    </PreferencesContext.Provider>
  );
};

export const usePreferences = () => {
  const ctx = useContext(PreferencesContext);
  if (!ctx) {
    return {
      preferences: DEFAULT_PREFERENCES,
      updatePreference: () => {},
      setPreferences: () => {},
      resetPreferences: () => {},
    };
  }
  return ctx;
};

export default PreferencesContext;
