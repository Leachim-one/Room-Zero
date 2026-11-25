export const CS_UNREAD_NUDGES_EVENT = 'r0:cs-unread-nudges';

const BASE_TITLE = 'White Room';

export function getStoredCsUnreadNudges() {
  if (typeof window === 'undefined') return 0;
  return Math.max(0, Number(window.__r0CsUnreadNudges || 0) || 0);
}

export function syncBrowserAppBadge(count = 0) {
  const safeCount = Math.max(0, Number(count) || 0);
  if (typeof window === 'undefined') return;

  window.__r0CsUnreadNudges = safeCount;
  window.dispatchEvent(
    new CustomEvent(CS_UNREAD_NUDGES_EVENT, { detail: { count: safeCount } })
  );

  if (typeof document !== 'undefined') {
    const clean = (document.title || BASE_TITLE).replace(/^\(\d+\)\s*/, '');
    document.title = safeCount > 0 ? `(${safeCount}) ${clean}` : clean;
  }

  try {
    if (typeof navigator !== 'undefined') {
      if (safeCount > 0 && typeof navigator.setAppBadge === 'function') {
        Promise.resolve(navigator.setAppBadge(safeCount)).catch(() => {});
      } else if (safeCount === 0 && typeof navigator.clearAppBadge === 'function') {
        Promise.resolve(navigator.clearAppBadge()).catch(() => {});
      }
    }
  } catch {
    // Ignore unsupported badge API environments
  }
}
