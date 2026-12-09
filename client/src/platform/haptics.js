import { getPlugin, isNative } from './bridge.js';

let hapticsEnabledPref = true;
let reducedMotionPref = false;

export function configureHaptics({ enabled = true, reducedMotion = false } = {}) {
  hapticsEnabledPref = Boolean(enabled);
  reducedMotionPref = Boolean(reducedMotion);
}

function canVibrate() {
  if (!hapticsEnabledPref || reducedMotionPref) return false;
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) {
    return false;
  }
  return true;
}

export const haptics = {
  configure: configureHaptics,

  async impact(style = 'light') {
    if (!canVibrate()) return;
    if (isNative()) {
      const plugin = getPlugin('Haptics');
      if (plugin && typeof plugin.impact === 'function') {
        const capStyle = String(style).toUpperCase();
        await plugin.impact({ style: capStyle }).catch(() => {});
        return;
      }
    }
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      const ms = style === 'heavy' ? 28 : style === 'medium' ? 18 : 10;
      try {
        navigator.vibrate(ms);
      } catch {
        // ignore
      }
    }
  },

  async notification(type = 'success') {
    if (!canVibrate()) return;
    if (isNative()) {
      const plugin = getPlugin('Haptics');
      if (plugin && typeof plugin.notification === 'function') {
        await plugin.notification({ type: String(type).toUpperCase() }).catch(() => {});
        return;
      }
    }
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      const pattern = type === 'error' ? [20, 40, 20] : [16];
      try {
        navigator.vibrate(pattern);
      } catch {
        // ignore
      }
    }
  },

  async selection() {
    if (!canVibrate()) return;
    if (isNative()) {
      const plugin = getPlugin('Haptics');
      if (plugin && typeof plugin.selectionChanged === 'function') {
        await plugin.selectionChanged().catch(() => {});
        return;
      }
    }
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(6);
      } catch {
        // ignore
      }
    }
  },
};
