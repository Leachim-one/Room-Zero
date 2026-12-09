import { getPlugin, isNative } from './bridge.js';

export const filePicker = {
  async pickFile({ accept = '*/*', multiple = false } = {}) {
    if (isNative()) {
      const picker = getPlugin('FilePicker');
      if (picker && typeof picker.pickFiles === 'function') {
        const types = String(accept)
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean);
        const res = await picker.pickFiles({ types, multiple, readData: true });
        return res?.files || [];
      }
    }
    return new Promise((resolve) => {
      if (typeof document === 'undefined') {
        resolve([]);
        return;
      }
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = accept;
      input.multiple = multiple;
      input.onchange = () => {
        resolve(Array.from(input.files || []));
      };
      input.click();
    });
  },
};
