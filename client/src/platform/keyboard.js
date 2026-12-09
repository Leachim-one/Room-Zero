import { getPlugin, isNative } from './bridge.js';

export const keyboard = {
  addKeyboardListeners({ onShow, onHide } = {}) {
    const cleanups = [];
    if (isNative()) {
      const kb = getPlugin('Keyboard');
      if (kb && typeof kb.addListener === 'function') {
        if (onShow) {
          const s1 = kb.addListener('keyboardWillShow', (info) =>
            onShow(Number(info?.keyboardHeight || 0))
          );
          cleanups.push(() => s1?.remove?.());
        }
        if (onHide) {
          const s2 = kb.addListener('keyboardWillHide', () => onHide());
          cleanups.push(() => s2?.remove?.());
        }
      }
    }
    if (typeof window !== 'undefined' && window.visualViewport) {
      const vv = window.visualViewport;
      const onResize = () => {
        const delta = Math.max(0, window.innerHeight - vv.height);
        if (delta > 110) {
          onShow?.(delta);
        } else {
          onHide?.();
        }
      };
      vv.addEventListener('resize', onResize);
      cleanups.push(() => vv.removeEventListener('resize', onResize));
    }
    return () => cleanups.forEach((fn) => fn());
  },

  async hideKeyboard() {
    if (isNative()) {
      const kb = getPlugin('Keyboard');
      if (kb && typeof kb.hide === 'function') {
        await kb.hide().catch(() => {});
        return;
      }
    }
    if (typeof document !== 'undefined' && document.activeElement?.blur) {
      document.activeElement.blur();
    }
  },
};
