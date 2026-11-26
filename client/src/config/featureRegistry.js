/**
 * Shared client declarative feature registry (mirrors server/src/config/featureRegistry.js).
 * Drives Settings UI switches, desktop/mobile navigation, route guards, Dashboard cards/checklist,
 * Calendar filters, and Stats cards without hardcoding duplicated feature lists.
 */

export const NON_TOGGLEABLE_IDS = Object.freeze([
  'dashboard',
  'calendar',
  'cs',
  'cs.mentor',
  'settings',
  'logout',
]);

export const CORE_NAV_ENTRIES = Object.freeze([
  {
    id: 'dashboard',
    key: 'dashboard',
    label: 'Dashboard',
    shortLabel: 'Dash',
    mobileLabel: 'Today',
    route: '/',
    end: true,
    order: 1,
    iconName: 'Activity',
    toggleable: false,
  },
  {
    id: 'cs',
    key: 'cs',
    label: 'CS Track',
    shortLabel: 'CS',
    mobileLabel: 'CS',
    route: '/cs',
    order: 2,
    iconName: 'Layers',
    toggleable: false,
    badgeKey: 'csUnread',
  },
  {
    id: 'calendar',
    key: 'calendar',
    label: 'Calendar',
    shortLabel: 'Calendar',
    mobileLabel: 'Calendar',
    route: '/calendar',
    order: 7,
    iconName: 'Calendar',
    toggleable: false,
  },
]);

export const FEATURE_REGISTRY = Object.freeze([
  {
    id: 'drills',
    label: 'Cognitive Drills',
    shortLabel: 'Drills',
    mobileLabel: 'Drills',
    description: 'Mental maths, working memory, logic, and processing speed drills.',
    category: 'Cognitive',
    parent: null,
    dependsOn: [],
    routes: ['/drills'],
    navEntry: {
      id: 'drills',
      key: 'drills',
      label: 'Drills',
      shortLabel: 'Drills',
      mobileLabel: 'Drills',
      route: '/drills',
      order: 3,
      iconName: 'Zap',
      toggleable: true,
    },
    calendarModules: ['drills'],
    statsTracks: ['maths', 'working_memory', 'logic', 'processing_speed'],
  },
  {
    id: 'languages',
    label: 'Languages',
    shortLabel: 'Lang',
    mobileLabel: 'Lang',
    description: 'Igbo speaking & tones, French spelling, dictation & 3-word writing, and English vocabulary.',
    category: 'Communication',
    parent: null,
    dependsOn: [],
    routes: ['/languages', '/writing'],
    navEntry: {
      id: 'languages',
      key: 'languages',
      label: 'Languages',
      shortLabel: 'Lang',
      mobileLabel: 'Lang',
      route: '/languages',
      order: 4,
      iconName: 'Languages',
      toggleable: true,
    },
    calendarModules: ['languages', 'igbo', 'writing'],
    statsTracks: ['french_spelling', 'english_spelling', 'french_writing', 'igbo_drill', 'igbo_shadowing'],
  },
  {
    id: 'languages.igbo',
    label: 'Igbo Studio',
    shortLabel: 'Igbo',
    mobileLabel: 'Igbo',
    description: 'Native audio shadowing chamber, pitch drills, vocabulary bank, and SM-2 SRS.',
    category: 'Communication',
    parent: 'languages',
    dependsOn: ['languages'],
    routes: ['/languages'],
    navEntry: null,
    calendarModules: ['igbo'],
    statsTracks: ['igbo_drill', 'igbo_shadowing'],
  },
  {
    id: 'languages.french',
    label: 'Français (Spelling & Dictation)',
    shortLabel: 'French',
    mobileLabel: 'French',
    description: 'French adaptive spelling drills, story dictation, and missed-words SRS.',
    category: 'Communication',
    parent: 'languages',
    dependsOn: ['languages'],
    routes: ['/languages'],
    navEntry: null,
    calendarModules: [],
    statsTracks: ['french_spelling'],
  },
  {
    id: 'languages.write',
    label: 'French Writing Studio',
    shortLabel: 'Write',
    mobileLabel: 'Write',
    description: 'French 3-word "Raconte ta journée" narration & orthography studio inside Languages.',
    category: 'Communication',
    parent: 'languages',
    dependsOn: ['languages'],
    routes: ['/languages', '/writing'],
    navEntry: null,
    calendarModules: ['writing'],
    statsTracks: ['french_writing'],
  },
  {
    id: 'languages.english',
    label: 'English Vocabulary & Spelling',
    shortLabel: 'English',
    mobileLabel: 'English',
    description: 'Adaptive English spelling drills and dictionary lookup catalogue.',
    category: 'Communication',
    parent: 'languages',
    dependsOn: ['languages'],
    routes: ['/languages'],
    navEntry: null,
    calendarModules: [],
    statsTracks: ['english_spelling'],
  },
  {
    id: 'bodyweight',
    label: 'Body Forge',
    shortLabel: 'Forge',
    mobileLabel: 'Forge',
    description: 'Progressive calisthenics, workout chamber, cardio GPS, nutrition fuel, and wellbeing.',
    category: 'Physical',
    parent: null,
    dependsOn: [],
    routes: ['/bodyweight'],
    navEntry: {
      id: 'bodyweight',
      key: 'bodyweight',
      label: 'Body Forge',
      shortLabel: 'Forge',
      mobileLabel: 'Body',
      route: '/bodyweight',
      order: 5,
      iconName: 'Dumbbell',
      toggleable: true,
    },
    calendarModules: ['bodyweight', 'cardio'],
    statsTracks: [],
  },
  {
    id: 'bodyweight.cardio',
    label: 'Cardio GPS',
    shortLabel: 'Cardio',
    mobileLabel: 'Cardio',
    description: 'Outdoor route generator (loop, out-and-back, custom path) and live GPS free-run tracker.',
    category: 'Physical',
    parent: 'bodyweight',
    dependsOn: ['bodyweight'],
    routes: ['/bodyweight/cardio'],
    navEntry: null,
    calendarModules: ['cardio'],
    statsTracks: [],
  },
  {
    id: 'bodyweight.fuel',
    label: 'Fuel & Macros',
    shortLabel: 'Fuel',
    mobileLabel: 'Fuel',
    description: 'Daily nutrition targets, meal logging, hydration tracker, and Nigerian food guide.',
    category: 'Physical',
    parent: 'bodyweight',
    dependsOn: ['bodyweight'],
    routes: ['/bodyweight/fuel'],
    navEntry: null,
    calendarModules: [],
    statsTracks: [],
  },
  {
    id: 'bodyweight.wellbeing',
    label: 'Wellbeing',
    shortLabel: 'Wellbeing',
    mobileLabel: 'Wellbeing',
    description: 'Daily sleep/soreness check-ins, recovery adaptations, and feel-down support.',
    category: 'Physical',
    parent: 'bodyweight',
    dependsOn: ['bodyweight'],
    routes: ['/bodyweight/wellbeing'],
    navEntry: null,
    calendarModules: [],
    statsTracks: [],
  },
  {
    id: 'chess',
    label: 'Chess Lab',
    shortLabel: 'Chess',
    mobileLabel: 'Chess',
    description: 'Calibrated engine matches, Masters bots, Glicko rating, puzzles, and interactive lessons.',
    category: 'Strategy',
    parent: null,
    dependsOn: [],
    routes: ['/chess'],
    navEntry: {
      id: 'chess',
      key: 'chess',
      label: 'Chess Lab',
      shortLabel: 'Chess',
      mobileLabel: 'Chess',
      route: '/chess',
      order: 6,
      iconName: 'Crown',
      toggleable: true,
    },
    calendarModules: ['chess'],
    statsTracks: [],
  },
  {
    id: 'chess.puzzles',
    label: 'Chess Puzzles',
    shortLabel: 'Puzzles',
    mobileLabel: 'Puzzles',
    description: 'Tactical puzzles with progressive rating adaptation and motif diagnostics.',
    category: 'Strategy',
    parent: 'chess',
    dependsOn: ['chess'],
    routes: ['/chess'],
    navEntry: null,
    calendarModules: [],
    statsTracks: [],
  },
  {
    id: 'chess.learn',
    label: 'Chess Learn',
    shortLabel: 'Learn',
    mobileLabel: 'Learn',
    description: 'Guided interactive curriculum covering mates, openings, tactics, and endgames.',
    category: 'Strategy',
    parent: 'chess',
    dependsOn: ['chess'],
    routes: ['/chess'],
    navEntry: null,
    calendarModules: [],
    statsTracks: [],
  },
  {
    id: 'chess.style',
    label: 'My Style & Your Leaks',
    shortLabel: 'My Style',
    mobileLabel: 'Style',
    description: 'Personal playing profile, tactical blunder leaks, and Stockfish opening diagnostics.',
    category: 'Strategy',
    parent: 'chess',
    dependsOn: ['chess'],
    routes: ['/chess'],
    navEntry: null,
    calendarModules: [],
    statsTracks: [],
  },
  {
    id: 'cs.opportunities',
    label: 'Online Opportunities (CS Hub)',
    shortLabel: 'Opportunities',
    mobileLabel: 'Opps',
    description: 'OSM Overpass business lead finder in Benin & Nigeria, evidence-based site audits, NGN/XOF pricing, and M8 side-hustle library.',
    category: 'Career & Freelance',
    parent: null,
    dependsOn: [],
    routes: ['/cs?view=opportunities'],
    navEntry: null,
    calendarModules: [],
    statsTracks: [],
  },
]);

export const LEGACY_FEATURE_ALIASES = Object.freeze({
  writing: 'languages.write',
});

export function normalizeFeatureId(id) {
  const clean = String(id || '').trim();
  return LEGACY_FEATURE_ALIASES[clean] || clean;
}

const FEATURE_BY_ID = new Map(FEATURE_REGISTRY.map((f) => [f.id, f]));

export function getFeatureDefinition(id) {
  return FEATURE_BY_ID.get(normalizeFeatureId(id)) || null;
}

export function getParentFeatureGroups() {
  const parents = FEATURE_REGISTRY.filter((f) => !f.parent);
  return parents.map((parent) => ({
    ...parent,
    children: FEATURE_REGISTRY.filter((c) => c.parent === parent.id),
  }));
}

export function computeEffectiveDisabledFeatures(explicitDisabledIds = []) {
  const effective = new Set();
  for (const rawId of explicitDisabledIds || []) {
    const id = normalizeFeatureId(rawId);
    if (!FEATURE_BY_ID.has(id)) continue;
    effective.add(id);
    for (const child of FEATURE_REGISTRY) {
      if (child.parent === id) effective.add(child.id);
    }
  }
  return Array.from(effective).sort();
}

export function getVisibleNavItems(effectiveDisabledIds = []) {
  const disabledSet = new Set((effectiveDisabledIds || []).map((id) => normalizeFeatureId(id)));
  const toggleableNavs = FEATURE_REGISTRY.filter(
    (f) => f.navEntry && !disabledSet.has(f.id)
  ).map((f) => f.navEntry);

  return [...CORE_NAV_ENTRIES, ...toggleableNavs].sort((a, b) => a.order - b.order);
}

export function resolveFeatureForBodyweightTab(tabSlug = '') {
  const clean = String(tabSlug || '').trim().toLowerCase();
  if (['cardio', 'run', 'running'].includes(clean)) return 'bodyweight.cardio';
  if (['fuel', 'nutrition', 'macros'].includes(clean)) return 'bodyweight.fuel';
  if (['wellbeing', 'recovery'].includes(clean)) return 'bodyweight.wellbeing';
  return 'bodyweight';
}

export function resolveFeatureForPath(pathname = '') {
  const p = String(pathname || '').toLowerCase();
  if (p.startsWith('/drills')) return 'drills';
  if (p.startsWith('/languages')) return 'languages';
  if (p.startsWith('/writing')) return 'languages.write';
  if (p.startsWith('/chess')) return 'chess';
  if (p.startsWith('/bodyweight')) {
    const seg = p.split('/').filter(Boolean)[1] || '';
    if (['cardio', 'run', 'running'].includes(seg)) return 'bodyweight.cardio';
    if (['fuel', 'nutrition', 'macros'].includes(seg)) return 'bodyweight.fuel';
    if (['wellbeing', 'recovery'].includes(seg)) return 'bodyweight.wellbeing';
    return 'bodyweight';
  }
  return null;
}

export function getFeatureIdForCalendarModule(moduleKey) {
  const clean = String(moduleKey || '').trim().toLowerCase();
  const map = {
    drills: 'drills',
    languages: 'languages',
    igbo: 'languages.igbo',
    writing: 'languages.write',
    bodyweight: 'bodyweight',
    cardio: 'bodyweight.cardio',
    chess: 'chess',
  };
  return map[clean] || null;
}

export function getFeatureIdForStatsTrack(trackKey) {
  const clean = String(trackKey || '').trim().toLowerCase();
  const map = {
    maths: 'drills',
    working_memory: 'drills',
    logic: 'drills',
    processing_speed: 'drills',
    french_spelling: 'languages.french',
    english_spelling: 'languages.english',
    igbo_drill: 'languages.igbo',
    igbo_shadowing: 'languages.igbo',
    french_writing: 'languages.write',
  };
  return map[clean] || null;
}
