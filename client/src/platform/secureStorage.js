import { getPlugin, isNative } from './bridge.js';

const AUTH_TOKENS_KEY = 'rz_native_auth_tokens_v1';
const memoryStore = new Map();

function getSecurePlugin() {
  return getPlugin('SecureStoragePlugin') || getPlugin('NativeBiometric') || getPlugin('Preferences');
}

export const secureStorage = {
  async getSecure(key) {
    if (isNative()) {
      const plugin = getPlugin('SecureStoragePlugin');
      if (plugin && typeof plugin.get === 'function') {
        try {
          const res = await plugin.get({ key });
          return res?.value ?? null;
        } catch {
          return null;
        }
      }
      const prefs = getPlugin('Preferences');
      if (prefs && typeof prefs.get === 'function') {
        const res = await prefs.get({ key });
        return res?.value ?? null;
      }
    }
    // Never store native bearer secrets in plain localStorage on web fallback
    return memoryStore.has(key) ? memoryStore.get(key) : null;
  },

  async setSecure(key, value) {
    const str = value === undefined || value === null ? '' : String(value);
    if (isNative()) {
      const plugin = getPlugin('SecureStoragePlugin');
      if (plugin && typeof plugin.set === 'function') {
        await plugin.set({ key, value: str });
        return;
      }
      const prefs = getPlugin('Preferences');
      if (prefs && typeof prefs.set === 'function') {
        await prefs.set({ key, value: str });
        return;
      }
    }
    memoryStore.set(key, str);
  },

  async removeSecure(key) {
    if (isNative()) {
      const plugin = getPlugin('SecureStoragePlugin');
      if (plugin && typeof plugin.remove === 'function') {
        await plugin.remove({ key }).catch(() => {});
        return;
      }
      const prefs = getPlugin('Preferences');
      if (prefs && typeof prefs.remove === 'function') {
        await prefs.remove({ key }).catch(() => {});
        return;
      }
    }
    memoryStore.delete(key);
  },

  async getAuthTokens() {
    const raw = await secureStorage.getSecure(AUTH_TOKENS_KEY);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.accessToken && parsed.refreshToken) {
        return parsed;
      }
    } catch {
      // ignore invalid stored payload
    }
    return null;
  },

  async setAuthTokens(tokens) {
    if (!tokens || !tokens.accessToken || !tokens.refreshToken) return;
    await secureStorage.setSecure(AUTH_TOKENS_KEY, JSON.stringify(tokens));
  },

  async clearAuthTokens() {
    await secureStorage.removeSecure(AUTH_TOKENS_KEY);
  },

  hasHardwareBackedPlugin() {
    return isNative() && Boolean(getSecurePlugin());
  },
};
