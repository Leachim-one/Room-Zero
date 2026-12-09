import { getPlugin, isNative } from './bridge.js';

export const appLifecycle = {
  addStateChangeListener(callback) {
    if (isNative()) {
      const app = getPlugin('App');
      if (app && typeof app.addListener === 'function') {
        const sub = app.addListener('appStateChange', callback);
        return () => sub?.remove?.();
      }
    }
    if (typeof document !== 'undefined') {
      const handler = () => callback({ isActive: document.visibilityState === 'visible' });
      document.addEventListener('visibilitychange', handler);
      return () => document.removeEventListener('visibilitychange', handler);
    }
    return () => {};
  },

  addUrlOpenListener(callback) {
    if (isNative()) {
      const app = getPlugin('App');
      if (app && typeof app.addListener === 'function') {
        const sub = app.addListener('appUrlOpen', callback);
        return () => sub?.remove?.();
      }
    }
    return () => {};
  },
};
