import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

const SYNC_CURSOR_STORAGE_KEY = 'roomzero.sync.cursor.v1';

interface SyncState {
  hydrated: boolean;
  lastSyncedAt: string | null;
  isSyncing: boolean;
  lastSyncError: string | null;
  conflictNotice: string | null;
  lastInvalidatedDomains: string[];
  hydrate: () => Promise<void>;
  setCursor: (iso: string | null) => Promise<void>;
  setSyncing: (value: boolean) => void;
  setSyncError: (msg: string | null) => void;
  setConflictNotice: (msg: string | null) => void;
  setLastInvalidatedDomains: (domains: string[]) => void;
  resetSyncState: () => Promise<void>;
}

export const useSyncStore = create<SyncState>((set) => ({
  hydrated: false,
  lastSyncedAt: null,
  isSyncing: false,
  lastSyncError: null,
  conflictNotice: null,
  lastInvalidatedDomains: [],

  hydrate: async () => {
    try {
      const saved = await AsyncStorage.getItem(SYNC_CURSOR_STORAGE_KEY);
      set({
        hydrated: true,
        lastSyncedAt: saved && saved.trim() ? saved.trim() : null,
      });
    } catch {
      set({ hydrated: true, lastSyncedAt: null });
    }
  },

  setCursor: async (iso) => {
    set({ lastSyncedAt: iso });
    if (iso) {
      await AsyncStorage.setItem(SYNC_CURSOR_STORAGE_KEY, iso).catch(() => {});
    } else {
      await AsyncStorage.removeItem(SYNC_CURSOR_STORAGE_KEY).catch(() => {});
    }
  },

  setSyncing: (isSyncing) => set({ isSyncing }),

  setSyncError: (lastSyncError) => set({ lastSyncError }),

  setConflictNotice: (conflictNotice) => set({ conflictNotice }),

  setLastInvalidatedDomains: (lastInvalidatedDomains) => set({ lastInvalidatedDomains }),

  resetSyncState: async () => {
    await AsyncStorage.removeItem(SYNC_CURSOR_STORAGE_KEY).catch(() => {});
    set({
      hydrated: true,
      lastSyncedAt: null,
      isSyncing: false,
      lastSyncError: null,
      conflictNotice: null,
      lastInvalidatedDomains: [],
    });
  },
}));
