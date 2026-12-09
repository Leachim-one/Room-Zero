import { getPlugin, isNative } from './bridge.js';

export const storage = {
  async getItem(key) {
    if (isNative()) {
      const prefs = getPlugin('Preferences');
      if (prefs && typeof prefs.get === 'function') {
        const res = await prefs.get({ key });
        return res?.value ?? null;
      }
    }
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem(key);
    }
    return null;
  },

  async setItem(key, value) {
    const str = value === undefined || value === null ? '' : String(value);
    if (isNative()) {
      const prefs = getPlugin('Preferences');
      if (prefs && typeof prefs.set === 'function') {
        await prefs.set({ key, value: str });
        return;
      }
    }
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, str);
    }
  },

  async removeItem(key) {
    if (isNative()) {
      const prefs = getPlugin('Preferences');
      if (prefs && typeof prefs.remove === 'function') {
        await prefs.remove({ key });
        return;
      }
    }
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(key);
    }
  },
};
