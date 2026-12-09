import { getPlugin, isNative } from './bridge.js';

function normalizePosition(pos) {
  return {
    lat: pos?.coords?.latitude,
    lng: pos?.coords?.longitude,
    accuracy: pos?.coords?.accuracy ?? null,
    speed: pos?.coords?.speed ?? null,
    heading: pos?.coords?.heading ?? null,
    timestamp: pos?.timestamp || Date.now(),
  };
}

export const geolocation = {
  async checkPermissions() {
    if (isNative()) {
      const plugin = getPlugin('Geolocation');
      if (plugin && typeof plugin.checkPermissions === 'function') {
        return plugin.checkPermissions();
      }
    }
    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      try {
        const res = await navigator.permissions.query({ name: 'geolocation' });
        return { location: res.state, coarseLocation: res.state };
      } catch {
        return { location: 'prompt' };
      }
    }
    return { location: 'prompt' };
  },

  async requestPermissions() {
    if (isNative()) {
      const plugin = getPlugin('Geolocation');
      if (plugin && typeof plugin.requestPermissions === 'function') {
        return plugin.requestPermissions();
      }
    }
    return geolocation.checkPermissions();
  },

  async getCurrentPosition(options = { enableHighAccuracy: true, timeout: 15000 }) {
    if (isNative()) {
      const plugin = getPlugin('Geolocation');
      if (plugin && typeof plugin.getCurrentPosition === 'function') {
        const pos = await plugin.getCurrentPosition(options);
        return normalizePosition(pos);
      }
    }
    return new Promise((resolve, reject) => {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        reject(new Error('Geolocation not available in this environment.'));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve(normalizePosition(pos)),
        (err) => reject(err),
        options
      );
    });
  },

  async watchPosition(callback, errorCallback, options = { enableHighAccuracy: true, timeout: 15000 }) {
    if (isNative()) {
      const plugin = getPlugin('Geolocation');
      if (plugin && typeof plugin.watchPosition === 'function') {
        const watchId = await plugin.watchPosition(options, (pos, err) => {
          if (err) {
            errorCallback?.(err);
          } else if (pos) {
            callback(normalizePosition(pos));
          }
        });
        return String(watchId);
      }
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      return null;
    }
    const id = navigator.geolocation.watchPosition(
      (pos) => callback(normalizePosition(pos)),
      (err) => errorCallback?.(err),
      options
    );
    return String(id);
  },

  async clearWatch(watchId) {
    if (!watchId) return;
    if (isNative()) {
      const plugin = getPlugin('Geolocation');
      if (plugin && typeof plugin.clearWatch === 'function') {
        await plugin.clearWatch({ id: String(watchId) }).catch(() => {});
        return;
      }
    }
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(Number(watchId));
    }
  },
};
