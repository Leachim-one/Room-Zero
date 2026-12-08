import React, { createContext, useContext, useMemo } from 'react';
import { useColorScheme } from 'react-native';
import { DARK_THEME, LIGHT_THEME, type ThemeTokens } from './index';
import { useThemeStore } from '@/state/themeStore';

interface ThemeContextValue {
  tokens: ThemeTokens;
  isDark: boolean;
  mode: 'dark' | 'light' | 'system';
  setMode: (mode: 'dark' | 'light' | 'system') => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  tokens: DARK_THEME,
  isDark: true,
  mode: 'dark',
  setMode: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const mode = useThemeStore((s) => s.mode);
  const setMode = useThemeStore((s) => s.setMode);

  const value = useMemo<ThemeContextValue>(() => {
    const resolvedDark = mode === 'system' ? systemScheme !== 'light' : mode === 'dark';
    return {
      tokens: resolvedDark ? DARK_THEME : LIGHT_THEME,
      isDark: resolvedDark,
      mode,
      setMode,
    };
  }, [mode, setMode, systemScheme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useThemeContext(): ThemeContextValue {
  return useContext(ThemeContext);
}
