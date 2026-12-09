import { getPlugin, isNative } from './bridge.js';

export const privacyScreen = {
  async enablePrivacyScreen() {
    if (isNative()) {
      const plugin = getPlugin('PrivacyScreen');
      if (plugin && typeof plugin.enable === 'function') {
        await plugin.enable().catch(() => {});
        return true;
      }
    }
    return false;
  },

  async disablePrivacyScreen() {
    if (isNative()) {
      const plugin = getPlugin('PrivacyScreen');
      if (plugin && typeof plugin.disable === 'function') {
        await plugin.disable().catch(() => {});
        return true;
      }
    }
    return false;
  },
};
