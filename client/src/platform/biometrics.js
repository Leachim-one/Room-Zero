import { getPlugin, isNative } from './bridge.js';

export const biometrics = {
  async isAvailable() {
    if (isNative()) {
      const bio = getPlugin('NativeBiometric');
      if (bio && typeof bio.isAvailable === 'function') {
        try {
          const res = await bio.isAvailable();
          return Boolean(res?.isAvailable);
        } catch {
          return false;
        }
      }
    }
    return false;
  },

  async authenticate(reason = 'Verify your identity to access protected data') {
    if (isNative()) {
      const bio = getPlugin('NativeBiometric');
      if (bio && typeof bio.verifyIdentity === 'function') {
        try {
          await bio.verifyIdentity({
            reason,
            title: 'Unlock Room Zero',
            useFallback: true,
          });
          return { success: true };
        } catch (err) {
          return { success: false, error: err?.message || 'Biometric verification canceled' };
        }
      }
    }
    // Web browser fallback permits access transparently unless native gate is active
    return { success: true, fallback: true };
  },
};
