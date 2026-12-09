import { getPlugin, isNative } from './bridge.js';

export const camera = {
  async pickPhoto({ source = 'PROMPT', quality = 85 } = {}) {
    if (isNative()) {
      const cam = getPlugin('Camera');
      if (cam && typeof cam.getPhoto === 'function') {
        const photo = await cam.getPhoto({
          quality,
          allowEditing: false,
          resultType: 'base64',
          source,
        });
        return {
          base64: photo.base64String || null,
          format: photo.format || 'jpeg',
        };
      }
    }
    return new Promise((resolve) => {
      if (typeof document === 'undefined') {
        resolve(null);
        return;
      }
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.onchange = () => {
        const file = input.files?.[0] || null;
        resolve(file ? { file, format: file.type || 'image/jpeg' } : null);
      };
      input.click();
    });
  },
};
