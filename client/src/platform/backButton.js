import { getPlugin, isNative } from './bridge.js';

export const backButton = {
  addBackListener(callback) {
    if (isNative()) {
      const app = getPlugin('App');
      if (app && typeof app.addListener === 'function') {
        const sub = app.addListener('backButton', callback);
        return () => sub?.remove?.();
      }
    }
    return () => {};
  },

  async exitApp() {
    if (isNative()) {
      const app = getPlugin('App');
      if (app && typeof app.exitApp === 'function') {
        await app.exitApp().catch(() => {});
      }
    }
  },
};
