export function formatNgn(n) {
  return `₦${Number(n || 0).toLocaleString()}`;
}

export const FAMILY_LABELS = {
  fresh_citrus: 'Fresh & Citrus',
  woody_spicy: 'Woody & Spicy',
  amber_sweet: 'Amber & Sweet',
  aquatic_clean: 'Aquatic & Clean',
  oud_oriental: 'Oud & Oriental',
  aromatic_fougere: 'Aromatic Fougere',
};

export const TYPE_LABELS = {
  edp: 'EDP',
  edt: 'EDT',
  oil_attar: 'Oil / Attar',
  decant: 'Decant',
  body_mist: 'Body Mist',
};

export const IMAGE_LABEL_META = {
  in_carton: { text: 'In Carton', badgeClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30' },
  out_of_carton: { text: 'Out of Carton', badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' },
  other: { text: 'Other', badgeClass: 'bg-slate-500/15 text-[var(--text-secondary)] border-[var(--border-subtle)]' },
};

export const TIER_QUICK_CARDS = [
  { id: '3500-8000', title: '₦3.5k – ₦8k', subtitle: 'Small bottles, oils & decants', min: 3500, max: 8000 },
  { id: '8000-15000', title: '₦8k – ₦15k', subtitle: 'Everyday value sprays', min: 8000, max: 15000 },
  { id: '15000-25000', title: '₦15k – ₦25k', subtitle: 'Middle Eastern standouts', min: 15000, max: 25000 },
  { id: '25000-35000', title: '₦25k – ₦35k', subtitle: 'Signature & beast mode', min: 25000, max: 35000 },
];

export const FAMILY_ACCENT_GRADIENTS = {
  fresh_citrus: 'from-amber-400/20 via-lime-400/10 to-transparent',
  woody_spicy: 'from-orange-500/20 via-amber-700/10 to-transparent',
  amber_sweet: 'from-rose-500/20 via-amber-500/10 to-transparent',
  aquatic_clean: 'from-cyan-500/20 via-sky-500/10 to-transparent',
  oud_oriental: 'from-purple-500/20 via-amber-600/10 to-transparent',
  aromatic_fougere: 'from-emerald-500/20 via-teal-500/10 to-transparent',
};

/**
 * Compresses a browser image File via HTMLCanvasElement into a compact JPEG Blob (<= 900px).
 */
export async function compressImageFile(file, maxDimension = 900, quality = 0.82) {
  if (!file || typeof window === 'undefined') return file;
  if (file.type === 'image/gif' || file.size < 180 * 1024) {
    return file;
  }

  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve(file);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            if (!blob) {
              resolve(file);
              return;
            }
            resolve(new File([blob], `${file.name.replace(/\.[^.]+$/, '') || 'photo'}.jpg`, { type: 'image/jpeg' }));
          },
          'image/jpeg',
          quality
        );
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}
