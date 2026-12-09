import { getPlugin, isNative } from './bridge.js';

export const share = {
  async share({ title, text, url }) {
    if (isNative()) {
      const plugin = getPlugin('Share');
      if (plugin && typeof plugin.share === 'function') {
        await plugin.share({ title, text, url });
        return true;
      }
    }
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      await navigator.share({ title, text, url });
      return true;
    }
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url || text || title || '');
      return true;
    }
    return false;
  },
};
