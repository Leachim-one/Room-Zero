import { getPlugin, isNative } from './bridge.js';

export const network = {
  async getStatus() {
    if (isNative()) {
      const net = getPlugin('Network');
      if (net && typeof net.getStatus === 'function') {
        return net.getStatus();
      }
    }
    const connected = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
    return { connected, connectionType: connected ? 'unknown' : 'none' };
  },

  addListener(callback) {
    if (isNative()) {
      const net = getPlugin('Network');
      if (net && typeof net.addListener === 'function') {
        const sub = net.addListener('networkStatusChange', callback);
        return () => sub?.remove?.();
      }
    }
    if (typeof window !== 'undefined') {
      const onOnline = () => callback({ connected: true, connectionType: 'unknown' });
      const onOffline = () => callback({ connected: false, connectionType: 'none' });
      window.addEventListener('online', onOnline);
      window.addEventListener('offline', onOffline);
      return () => {
        window.removeEventListener('online', onOnline);
        window.removeEventListener('offline', onOffline);
      };
    }
    return () => {};
  },
};
