/**
 * chessBoardThemes.js
 * Curated high-contrast chessboard color themes for Chess Lab (Play, Puzzles, Review, opt-in Learn).
 * Slate Blue sits first as the default theme across Room Zero.
 */

export const DEFAULT_BOARD_THEME_ID = 'slate_blue';
export const CHESS_BOARD_THEME_STORAGE_KEY = 'rz_chess_board_theme_v1';
export const CHESS_LEARN_THEME_STORAGE_KEY = 'rz_chess_apply_theme_learn_v1';

export const CHESS_BOARD_THEMES = Object.freeze([
  Object.freeze({
    id: 'slate_blue',
    name: 'Slate Blue',
    badge: 'Default',
    lightSquare: '#cbd5e1',
    darkSquare: '#475569',
    lastMove: 'rgba(56, 189, 248, 0.42)',
    selected: 'rgba(250, 204, 21, 0.48)',
    border: '#334155',
    accent: '#38bdf8',
  }),
  Object.freeze({
    id: 'classic_green',
    name: 'Tournament Green',
    badge: 'Classic',
    lightSquare: '#eeeed2',
    darkSquare: '#769656',
    lastMove: 'rgba(246, 246, 105, 0.55)',
    selected: 'rgba(250, 204, 21, 0.5)',
    border: '#5c7840',
    accent: '#81b64c',
  }),
  Object.freeze({
    id: 'walnut_wood',
    name: 'Walnut Wood',
    badge: 'Wood',
    lightSquare: '#e8cfa6',
    darkSquare: '#8b5a2b',
    lastMove: 'rgba(245, 158, 11, 0.44)',
    selected: 'rgba(250, 204, 21, 0.48)',
    border: '#6e4520',
    accent: '#d97706',
  }),
  Object.freeze({
    id: 'marble',
    name: 'Ivory Marble',
    badge: 'Stone',
    lightSquare: '#f1f5f9',
    darkSquare: '#64748b',
    lastMove: 'rgba(14, 165, 233, 0.36)',
    selected: 'rgba(250, 204, 21, 0.48)',
    border: '#475569',
    accent: '#94a3b8',
  }),
  Object.freeze({
    id: 'slate_grey',
    name: 'Graphite Slate',
    badge: 'Mono',
    lightSquare: '#d6d9df',
    darkSquare: '#525866',
    lastMove: 'rgba(56, 189, 248, 0.38)',
    selected: 'rgba(250, 204, 21, 0.46)',
    border: '#3f4450',
    accent: '#94a3b8',
  }),
  Object.freeze({
    id: 'royal_purple',
    name: 'Royal Amethyst',
    badge: 'Studio',
    lightSquare: '#e5ddf5',
    darkSquare: '#6b4c9a',
    lastMove: 'rgba(192, 132, 252, 0.46)',
    selected: 'rgba(250, 204, 21, 0.46)',
    border: '#553a7e',
    accent: '#a855f7',
  }),
  Object.freeze({
    id: 'midnight',
    name: 'Midnight Indigo',
    badge: 'Night',
    lightSquare: '#9fb3c8',
    darkSquare: '#243b53',
    lastMove: 'rgba(56, 189, 248, 0.42)',
    selected: 'rgba(250, 204, 21, 0.45)',
    border: '#102a43',
    accent: '#0ea5e9',
  }),
  Object.freeze({
    id: 'ice',
    name: 'Arctic Ice',
    badge: 'Crisp',
    lightSquare: '#e0f2fe',
    darkSquare: '#3b82a6',
    lastMove: 'rgba(14, 165, 233, 0.40)',
    selected: 'rgba(250, 204, 21, 0.46)',
    border: '#256384',
    accent: '#38bdf8',
  }),
  Object.freeze({
    id: 'sand',
    name: 'Desert Sand',
    badge: 'Warm',
    lightSquare: '#f3e5c8',
    darkSquare: '#b58863',
    lastMove: 'rgba(245, 158, 11, 0.44)',
    selected: 'rgba(250, 204, 21, 0.48)',
    border: '#8c6647',
    accent: '#d97706',
  }),
  Object.freeze({
    id: 'high_contrast',
    name: 'High Contrast',
    badge: 'A11y',
    lightSquare: '#ffffff',
    darkSquare: '#1e293b',
    lastMove: 'rgba(56, 189, 248, 0.48)',
    selected: 'rgba(250, 204, 21, 0.56)',
    border: '#0f172a',
    accent: '#38bdf8',
  }),
  Object.freeze({
    id: 'classic_brown',
    name: 'Classic Mahogany',
    badge: 'Warm',
    lightSquare: '#f0d9b5',
    darkSquare: '#9c6644',
    lastMove: 'rgba(245, 158, 11, 0.45)',
    selected: 'rgba(250, 204, 21, 0.50)',
    border: '#7a4b2f',
    accent: '#b45309',
  }),
]);

export function getBoardTheme(themeId) {
  if (!themeId) return CHESS_BOARD_THEMES[0];
  return CHESS_BOARD_THEMES.find((t) => t.id === themeId) || CHESS_BOARD_THEMES[0];
}

export function loadStoredBoardTheme() {
  try {
    if (typeof localStorage === 'undefined') return DEFAULT_BOARD_THEME_ID;
    const saved = localStorage.getItem(CHESS_BOARD_THEME_STORAGE_KEY);
    return getBoardTheme(saved).id;
  } catch {
    return DEFAULT_BOARD_THEME_ID;
  }
}

export function saveStoredBoardTheme(themeId) {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(CHESS_BOARD_THEME_STORAGE_KEY, getBoardTheme(themeId).id);
  } catch {}
}

export function loadApplyThemeToLearn() {
  try {
    if (typeof localStorage === 'undefined') return false;
    return localStorage.getItem(CHESS_LEARN_THEME_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveApplyThemeToLearn(enabled) {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(CHESS_LEARN_THEME_STORAGE_KEY, String(Boolean(enabled)));
  } catch {}
}
