/**
 * Room Zero Design System v2 Tokens (shared between web CSS and React Native mobile).
 * Light: Warm Stone | Dark: Warm Graphite (Default).
 */

export const SPACING = Object.freeze({
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
});

export const RADII = Object.freeze({
  sm: 6,
  md: 10,
  lg: 14,
  xl: 16,
  full: 9999,
});

export const TYPOGRAPHY = Object.freeze({
  h1: 28,
  h2: 22,
  h3: 18,
  body: 16,
  secondary: 14,
  caption: 12,
});

export const MIN_TOUCH_TARGET = 44;

export const LIGHT_THEME = Object.freeze({
  mode: 'light',
  bgCanvas: '#F7F5F0',
  bgSurface: '#FFFFFF',
  bgElevated: '#EFECE6',
  bgInset: '#F1EEE8',
  bgScrim: 'rgba(28, 26, 23, 0.48)',
  borderSubtle: '#E4DFD5',
  borderStrong: '#787168',
  textPrimary: '#1C1A17',
  textSecondary: '#4E4942',
  textMuted: '#666058',
  accent: '#C2410C',
  accentHover: '#9A3412',
  accentInk: '#FFFFFF',
  accentText: '#B83D0B',
  accentTint: '#FFF3ED',
  accentBorder: '#D97745',
  success: '#15803D',
  successText: '#166534',
  successTint: '#ECFDF3',
  successBorder: '#68B384',
  warning: '#B45309',
  warningText: '#92400E',
  warningTint: '#FEF8EC',
  warningBorder: '#C48A34',
  danger: '#B91C1C',
  dangerText: '#991B1B',
  dangerTint: '#FEF1F2',
  dangerBorder: '#D16870',
  info: '#1D4ED8',
  infoText: '#1E40AF',
  infoTint: '#EFF6FF',
  infoBorder: '#6894DE',
});

export const DARK_THEME = Object.freeze({
  mode: 'dark',
  bgCanvas: '#121110',
  bgSurface: '#1A1917',
  bgElevated: '#23211E',
  bgInset: '#161513',
  bgScrim: 'rgba(10, 9, 8, 0.72)',
  borderSubtle: '#2E2B27',
  borderStrong: '#7A736A',
  textPrimary: '#F5F2EB',
  textSecondary: '#C2BBB0',
  textMuted: '#9B9489',
  accent: '#F26B21',
  accentHover: '#FF7E38',
  accentInk: '#14110F',
  accentText: '#FF8E4D',
  accentTint: '#2B2019',
  accentBorder: '#C46028',
  success: '#4ADE80',
  successText: '#86EFAC',
  successTint: '#17271D',
  successBorder: '#2D6B45',
  warning: '#FBBF24',
  warningText: '#FCD34D',
  warningTint: '#282114',
  warningBorder: '#8A6414',
  danger: '#FB7185',
  dangerText: '#FDA4AF',
  dangerTint: '#2B171B',
  dangerBorder: '#9F3548',
  info: '#60A5FA',
  infoText: '#93C5FD',
  infoTint: '#17202D',
  infoBorder: '#2F5D99',
});

export const CARD_STYLE = Object.freeze({
  borderRadius: RADII.lg,
  borderWidth: 1,
  padding: SPACING[4],
});
