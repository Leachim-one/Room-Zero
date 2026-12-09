export function getCapacitor() {
  if (typeof window === 'undefined') return null;
  return window.Capacitor || null;
}

export function isNative() {
  const cap = getCapacitor();
  if (!cap) return false;
  if (typeof cap.isNativePlatform === 'function') {
    return Boolean(cap.isNativePlatform());
  }
  const plat = getPlatform();
  return plat === 'android' || plat === 'ios';
}

export function getPlatform() {
  const cap = getCapacitor();
  if (cap && typeof cap.getPlatform === 'function') {
    return String(cap.getPlatform() || 'web').toLowerCase();
  }
  return 'web';
}

export function isAndroid() {
  return getPlatform() === 'android';
}

export function isIOS() {
  return getPlatform() === 'ios';
}

export function getPlugin(name) {
  const cap = getCapacitor();
  return cap?.Plugins?.[name] || null;
}

export function initPlatformShell() {
  if (typeof document === 'undefined') return;
  const native = isNative();
  const plat = getPlatform();
  const roots = [document.documentElement, document.body].filter(Boolean);
  for (const el of roots) {
    el.classList.toggle('is-native', native);
    el.classList.toggle('is-android', plat === 'android');
    el.classList.toggle('is-ios', plat === 'ios');
    el.classList.toggle('is-web', plat === 'web');
  }
}
