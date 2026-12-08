import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import type { ThemeMode } from '@/theme';

const THEME_STORAGE_KEY = 'roomzero.theme.mode.v1';

interface ThemeState {
  mode: ThemeMode;
  hydrated: boolean;
  setMode: (mode: ThemeMode) => void;
  hydrate: () => Promise<void>;
}

export const useThemeStore = create<ThemeState>((set) => ({
  mode: 'dark',
  hydrated: false,
  setMode: (mode) => {
    set({ mode });
    AsyncStorage.setItem(THEME_STORAGE_KEY, mode).catch(() => {});
  },
  hydrate: async () => {
    try {
      const saved = await AsyncStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'dark' || saved === 'light' || saved === 'system') {
        set({ mode: saved, hydrated: true });
        return;
      }
    } catch {
      // ignore storage read error
    }
    set({ hydrated: true });
  },
}));
