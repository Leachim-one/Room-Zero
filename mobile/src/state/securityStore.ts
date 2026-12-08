import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

const SECURITY_STORAGE_KEY = 'roomzero.security.prefs.v1';

interface PersistedSecurityPrefs {
  biometricAppLockEnabled: boolean;
  treasuryBiometricLockEnabled: boolean;
}

interface SecurityState extends PersistedSecurityPrefs {
  hydrated: boolean;
  appLocked: boolean;
  hydrate: () => Promise<void>;
  setBiometricAppLock: (enabled: boolean) => Promise<void>;
  setTreasuryBiometricLock: (enabled: boolean) => Promise<void>;
  setAppLocked: (locked: boolean) => void;
}

async function savePrefs(prefs: PersistedSecurityPrefs) {
  await AsyncStorage.setItem(SECURITY_STORAGE_KEY, JSON.stringify(prefs)).catch(() => {});
}

export const useSecurityStore = create<SecurityState>((set, get) => ({
  hydrated: false,
  biometricAppLockEnabled: false,
  treasuryBiometricLockEnabled: true,
  appLocked: false,

  hydrate: async () => {
    try {
      const raw = await AsyncStorage.getItem(SECURITY_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedSecurityPrefs>;
        const biometricAppLockEnabled = Boolean(parsed.biometricAppLockEnabled);
        const treasuryBiometricLockEnabled =
          typeof parsed.treasuryBiometricLockEnabled === 'boolean'
            ? parsed.treasuryBiometricLockEnabled
            : true;
        set({
          hydrated: true,
          biometricAppLockEnabled,
          treasuryBiometricLockEnabled,
          appLocked: biometricAppLockEnabled,
        });
        return;
      }
    } catch {
      // Fallback to defaults
    }
    set({ hydrated: true, appLocked: false });
  },

  setBiometricAppLock: async (enabled) => {
    const next: PersistedSecurityPrefs = {
      biometricAppLockEnabled: enabled,
      treasuryBiometricLockEnabled: get().treasuryBiometricLockEnabled,
    };
    set({ biometricAppLockEnabled: enabled, appLocked: false });
    await savePrefs(next);
  },

  setTreasuryBiometricLock: async (enabled) => {
    const next: PersistedSecurityPrefs = {
      biometricAppLockEnabled: get().biometricAppLockEnabled,
      treasuryBiometricLockEnabled: enabled,
    };
    set({ treasuryBiometricLockEnabled: enabled });
    await savePrefs(next);
  },

  setAppLocked: (locked) => set({ appLocked: locked }),
}));
