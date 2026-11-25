/**
 * Central declarative feature registry for Room Zero (Server Source of Truth).
 *
 * Progression unlocks (UNLOCK_ALL / requireUnlocked) control curriculum clearance by day.
 * Feature toggles (this registry + requireFeature) control user UI/module visibility without deleting data.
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
    mobileLabel: 'Dash',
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
    mobileLabel: 'Cal',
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
    apiPrefixes: ['/api/v1/drills'],
    navEntry: {
      key: 'drills',
      label: 'Drills',
      shortLabel: 'Drills',
      mobileLabel: 'Drills',
      route: '/drills',
      order: 3,
      iconName: 'Zap',
    },
    dashboardWidgets: ['miniApp:drills', 'timeline:day1:drills'],
    habitKey: null,
    statsTracks: ['maths', 'working_memory', 'logic', 'processing_speed'],
    calendarModules: ['drills'],
    mentorTools: [],
    backgroundJobs: [],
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
    apiPrefixes: ['/api/v1/languages', '/api/v1/writing'],
    navEntry: {
      key: 'languages',
      label: 'Languages',
      shortLabel: 'Lang',
      mobileLabel: 'Lang',
      route: '/languages',
      order: 4,
      iconName: 'Languages',
    },
    dashboardWidgets: ['miniApp:languages', 'checklist:languages', 'timeline:day4:languages', 'timeline:day11:writing'],
    habitKey: 'languages',
    statsTracks: ['french_spelling', 'english_spelling', 'french_writing', 'igbo_drill', 'igbo_shadowing'],
    calendarModules: ['languages', 'igbo', 'writing'],
    mentorTools: [],
    backgroundJobs: [],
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
    apiPrefixes: ['/api/v1/languages/igbo'],
    navEntry: null,
    dashboardWidgets: [],
    habitKey: null,
    statsTracks: ['igbo_drill', 'igbo_shadowing'],
    calendarModules: ['igbo'],
    mentorTools: [],
    backgroundJobs: [],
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
    apiPrefixes: ['/api/v1/languages/french', '/api/v1/drills/french_spelling'],
    navEntry: null,
    dashboardWidgets: [],
    habitKey: null,
    statsTracks: ['french_spelling'],
    calendarModules: [],
    mentorTools: [],
    backgroundJobs: [],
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
    apiPrefixes: ['/api/v1/writing'],
    navEntry: null,
    dashboardWidgets: ['timeline:day11:writing'],
    habitKey: null,
    statsTracks: ['french_writing'],
    calendarModules: ['writing'],
    mentorTools: [],
    backgroundJobs: [],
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
    apiPrefixes: ['/api/v1/languages/english', '/api/v1/drills/english_spelling'],
    navEntry: null,
    dashboardWidgets: [],
    habitKey: null,
    statsTracks: ['english_spelling'],
    calendarModules: [],
    mentorTools: [],
    backgroundJobs: [],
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
    apiPrefixes: ['/api/v1/bodyweight', '/api/v1/cardio'],
    navEntry: {
      key: 'bodyweight',
      label: 'Body Forge',
      shortLabel: 'Forge',
      mobileLabel: 'Forge',
      route: '/bodyweight',
      order: 5,
      iconName: 'Dumbbell',
    },
    dashboardWidgets: ['miniApp:bodyweight', 'checklist:bodyweight', 'timeline:day1:bodyweight'],
    habitKey: 'bodyweight',
    statsTracks: [],
    calendarModules: ['bodyweight', 'cardio'],
    mentorTools: [],
    backgroundJobs: [],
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
    apiPrefixes: ['/api/v1/cardio'],
    navEntry: null,
    dashboardWidgets: [],
    habitKey: null,
    statsTracks: [],
    calendarModules: ['cardio'],
    mentorTools: [],
    backgroundJobs: [],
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
    apiPrefixes: ['/api/v1/bodyweight/nutrition'],
    navEntry: null,
    dashboardWidgets: [],
    habitKey: null,
    statsTracks: [],
    calendarModules: [],
    mentorTools: [],
    backgroundJobs: [],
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
    apiPrefixes: ['/api/v1/bodyweight/wellbeing'],
    navEntry: null,
    dashboardWidgets: [],
    habitKey: null,
    statsTracks: [],
    calendarModules: [],
    mentorTools: [],
    backgroundJobs: [],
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
    apiPrefixes: ['/api/v1/chess'],
    navEntry: {
      key: 'chess',
      label: 'Chess Lab',
      shortLabel: 'Chess',
      mobileLabel: 'Chess',
      route: '/chess',
      order: 6,
      iconName: 'Crown',
    },
    dashboardWidgets: ['miniApp:chess', 'checklist:chess', 'timeline:day8:chess'],
    habitKey: 'chess',
    statsTracks: [],
    calendarModules: ['chess'],
    mentorTools: [],
    backgroundJobs: [],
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
    apiPrefixes: ['/api/v1/chess/puzzles'],
    navEntry: null,
    dashboardWidgets: [],
    habitKey: null,
    statsTracks: [],
    calendarModules: [],
    mentorTools: [],
    backgroundJobs: [],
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
    apiPrefixes: ['/api/v1/chess/lessons', '/api/v1/chess/openings'],
    navEntry: null,
    dashboardWidgets: [],
    habitKey: null,
    statsTracks: [],
    calendarModules: [],
    mentorTools: [],
    backgroundJobs: [],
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
    apiPrefixes: ['/api/v1/chess/style', '/api/v1/chess/leaks'],
    navEntry: null,
    dashboardWidgets: [],
    habitKey: null,
    statsTracks: [],
    calendarModules: [],
    mentorTools: [],
    backgroundJobs: [],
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
    apiPrefixes: ['/api/v1/cs-mentor/opportunities-hub'],
    navEntry: null,
    dashboardWidgets: [],
    habitKey: null,
    statsTracks: [],
    calendarModules: [],
    mentorTools: [],
    backgroundJobs: [],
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

export const TOGGLEABLE_FEATURE_IDS = Object.freeze(FEATURE_REGISTRY.map((f) => f.id));

export function isNonToggleableFeature(id) {
  return NON_TOGGLEABLE_IDS.includes(normalizeFeatureId(id));
}

export function isKnownToggleableFeature(id) {
  return FEATURE_BY_ID.has(normalizeFeatureId(id));
}

export function getFeatureById(id) {
  return FEATURE_BY_ID.get(normalizeFeatureId(id)) || null;
}

export function getChildFeatureIds(parentId) {
  const clean = normalizeFeatureId(parentId);
  return FEATURE_REGISTRY.filter((f) => f.parent === clean).map((f) => f.id);
}

export function getAncestorFeatureIds(featureId) {
  const ancestors = [];
  let cursor = getFeatureById(featureId);
  while (cursor?.parent) {
    ancestors.push(cursor.parent);
    cursor = getFeatureById(cursor.parent);
  }
  return ancestors;
}

/**
 * Computes effective disabled features (explicitly disabled IDs + all descendants of disabled parents).
 */
export function computeEffectiveDisabledFeatures(explicitDisabledIds = []) {
  const effective = new Set();
  for (const rawId of explicitDisabledIds || []) {
    const id = normalizeFeatureId(rawId);
    if (!FEATURE_BY_ID.has(id)) continue;
    effective.add(id);
    for (const childId of getChildFeatureIds(id)) {
      effective.add(childId);
    }
  }
  return Array.from(effective).sort();
}

/**
 * Validates and normalizes a single-feature toggle or bulk disabled list update.
 */
export function validateAndNormalizeFeatureUpdate({
  currentDisabledIds = [],
  disabledFeatureIds = null,
  featureId = null,
  enabled = null,
  autoEnableParent = false,
} = {}) {
  const currentSet = new Set(
    (currentDisabledIds || [])
      .map((id) => normalizeFeatureId(id))
      .filter((id) => FEATURE_BY_ID.has(id))
  );

  // Single-feature update mode
  if (featureId !== null && featureId !== undefined) {
    const cleanId = normalizeFeatureId(featureId);
    if (isNonToggleableFeature(cleanId)) {
      return {
        ok: false,
        status: 400,
        code: 'non_toggleable_feature',
        featureId: cleanId,
        message: `${cleanId} is core infrastructure and cannot be turned off.`,
      };
    }
    const def = getFeatureById(cleanId);
    if (!def) {
      return {
        ok: false,
        status: 400,
        code: 'unknown_feature',
        featureId: cleanId,
        message: `Unknown feature identifier: ${cleanId}`,
      };
    }

    const nextSet = new Set(currentSet);
    const desiredEnabled = Boolean(enabled);

    if (desiredEnabled) {
      const ancestors = getAncestorFeatureIds(cleanId);
      const disabledAncestor = ancestors.find((aId) => nextSet.has(aId));
      if (disabledAncestor) {
        if (autoEnableParent) {
          for (const aId of ancestors) {
            nextSet.delete(aId);
          }
        } else {
          const parentDef = getFeatureById(disabledAncestor);
          return {
            ok: false,
            status: 400,
            code: 'parent_feature_disabled',
            featureId: cleanId,
            parentFeatureId: disabledAncestor,
            message: `Turn on ${parentDef?.label || disabledAncestor} before enabling ${def.label}.`,
          };
        }
      }
      nextSet.delete(cleanId);
    } else {
      nextSet.add(cleanId);
    }

    const nextExplicit = Array.from(nextSet).sort();
    const nextEffective = computeEffectiveDisabledFeatures(nextExplicit);
    const prevEffective = computeEffectiveDisabledFeatures(Array.from(currentSet));
    const changedIds = Array.from(
      new Set([
        ...nextEffective.filter((id) => !prevEffective.includes(id)),
        ...prevEffective.filter((id) => !nextEffective.includes(id)),
      ])
    ).sort();

    return {
      ok: true,
      disabledFeatureIds: nextExplicit,
      effectiveDisabledFeatureIds: nextEffective,
      changedIds,
    };
  }

  // Bulk array replacement mode
  if (!Array.isArray(disabledFeatureIds)) {
    return {
      ok: false,
      status: 400,
      code: 'invalid_payload',
      message: 'Provide either disabledFeatureIds array or { featureId, enabled }.',
    };
  }

  const nextSet = new Set();
  for (const raw of disabledFeatureIds) {
    const cleanId = normalizeFeatureId(raw);
    if (isNonToggleableFeature(cleanId)) {
      return {
        ok: false,
        status: 400,
        code: 'non_toggleable_feature',
        featureId: cleanId,
        message: `${cleanId} is core infrastructure and cannot be turned off.`,
      };
    }
    if (!FEATURE_BY_ID.has(cleanId)) {
      return {
        ok: false,
        status: 400,
        code: 'unknown_feature',
        featureId: cleanId,
        message: `Unknown feature identifier: ${cleanId}`,
      };
    }
    nextSet.add(cleanId);
  }

  const nextExplicit = Array.from(nextSet).sort();
  const nextEffective = computeEffectiveDisabledFeatures(nextExplicit);
  const prevEffective = computeEffectiveDisabledFeatures(Array.from(currentSet));
  const changedIds = Array.from(
    new Set([
      ...nextEffective.filter((id) => !prevEffective.includes(id)),
      ...prevEffective.filter((id) => !nextEffective.includes(id)),
    ])
  ).sort();

  return {
    ok: true,
    disabledFeatureIds: nextExplicit,
    effectiveDisabledFeatureIds: nextEffective,
    changedIds,
  };
}

export function getDisabledCalendarModules(effectiveDisabledIds = []) {
  const disabledSet = new Set(effectiveDisabledIds || []);
  const mods = new Set();
  for (const feat of FEATURE_REGISTRY) {
    if (disabledSet.has(feat.id)) {
      for (const m of feat.calendarModules || []) {
        mods.add(m);
      }
    }
  }
  return Array.from(mods);
}

export function getDisabledStatsTracks(effectiveDisabledIds = []) {
  const disabledSet = new Set(effectiveDisabledIds || []);
  const tracks = new Set();
  for (const feat of FEATURE_REGISTRY) {
    if (disabledSet.has(feat.id)) {
      for (const t of feat.statsTracks || []) {
        tracks.add(t);
      }
    }
  }
  return Array.from(tracks);
}

export function getFeatureIdForProgressModule(moduleKey) {
  const clean = String(moduleKey || '').trim().toLowerCase();
  const mapping = {
    drills: 'drills',
    languages: 'languages',
    igbo: 'languages.igbo',
    writing: 'languages.write',
    bodyweight: 'bodyweight',
    cardio: 'bodyweight.cardio',
    chess: 'chess',
  };
  return mapping[clean] || null;
}

export function getFeatureIdForStatsTrack(trackKey) {
  const clean = String(trackKey || '').trim().toLowerCase();
  const mapping = {
    maths: 'drills',
    working_memory: 'drills',
    logic: 'drills',
    processing_speed: 'drills',
    french_spelling: 'languages.french',
    english_spelling: 'languages.english',
    igbo_drill: 'languages.igbo',
    igbo_shadowing: 'languages.igbo',
    french_writing: 'languages.write',
    chess: 'chess',
    bodyweight: 'bodyweight',
    cardio: 'bodyweight.cardio',
  };
  return mapping[clean] || null;
}
