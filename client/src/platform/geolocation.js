import { getPlugin, isNative } from './bridge.js';

function normalizePosition(pos) {
  return {
    lat: pos?.coords?.latitude ?? pos?.latitude,
    lng: pos?.coords?.longitude ?? pos?.longitude,
    accuracy: pos?.coords?.accuracy ?? pos?.accuracy ?? null,
    speed: pos?.coords?.speed ?? pos?.speed ?? null,
    heading: pos?.coords?.heading ?? pos?.bearing ?? null,
    timestamp: pos?.timestamp ?? pos?.time ?? Date.now(),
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
      if (options?.background) {
        const bg = getPlugin('BackgroundGeolocation');
        if (bg && typeof bg.addWatcher === 'function') {
          const watcherId = await bg.addWatcher(
            {
              backgroundTitle: options.backgroundTitle || 'Room Zero Cardio',
              backgroundMessage: options.backgroundMessage || 'Room Zero is tracking your run',
              requestPermissions: true,
              stale: false,
              distanceFilter: options.distanceFilter ?? 5,
            },
            (location, err) => {
              if (err) {
                errorCallback?.(err);
              } else if (location) {
                callback(normalizePosition(location));
              }
            }
          );
          return `bg:${String(watcherId)}`;
        }
      }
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
      const strId = String(watchId);
      if (strId.startsWith('bg:')) {
        const bg = getPlugin('BackgroundGeolocation');
        if (bg && typeof bg.removeWatcher === 'function') {
          await bg.removeWatcher({ id: strId.slice(3) }).catch(() => {});
          return;
        }
      }
      const plugin = getPlugin('Geolocation');
      if (plugin && typeof plugin.clearWatch === 'function') {
        await plugin.clearWatch({ id: strId }).catch(() => {});
        return;
      }
    }
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(Number(watchId));
    }
  },
};
