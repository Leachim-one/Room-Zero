import { getPlugin, isNative } from './bridge.js';

let activeWakeLock = null;
let wakeCount = 0;

export const keepAwake = {
  isSupported() {
    if (isNative() && getPlugin('KeepAwake')) return true;
    return typeof navigator !== 'undefined' && Boolean(navigator.wakeLock);
  },

  async acquire() {
    wakeCount += 1;
    if (isNative()) {
      const plugin = getPlugin('KeepAwake');
      if (plugin && typeof plugin.keepAwake === 'function') {
        await plugin.keepAwake().catch(() => {});
        return true;
      }
    }
    if (typeof navigator !== 'undefined' && navigator.wakeLock?.request) {
      try {
        if (!activeWakeLock) {
          activeWakeLock = await navigator.wakeLock.request('screen');
          activeWakeLock?.addEventListener?.('release', () => {
            activeWakeLock = null;
          });
        }
        return true;
      } catch {
        return false;
      }
    }
    return false;
  },

  async release(force = false) {
    wakeCount = force ? 0 : Math.max(0, wakeCount - 1);
    if (wakeCount > 0) return;

    if (isNative()) {
      const plugin = getPlugin('KeepAwake');
      if (plugin && typeof plugin.allowSleep === 'function') {
        await plugin.allowSleep().catch(() => {});
      }
    }
    if (activeWakeLock && typeof activeWakeLock.release === 'function') {
      await activeWakeLock.release().catch(() => {});
      activeWakeLock = null;
    }
  },

  isActive() {
    return wakeCount > 0;
  },
};
