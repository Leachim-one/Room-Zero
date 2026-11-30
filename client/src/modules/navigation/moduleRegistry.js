import {
  CORE_NAV_ENTRIES,
  FEATURE_REGISTRY,
  normalizeFeatureId,
} from '../../config/featureRegistry.js';

/**
 * Wraps existing navbar items directly from client/src/config/featureRegistry.js
 * without changing their labels, icons, routes, order, or test IDs.
 * Dashboard is pinned first; Calendar is pinned last.
 */
function wrapExistingNavModules() {
  const coreWrapped = CORE_NAV_ENTRIES.map((entry) => ({
    id: entry.id,
    key: entry.key,
    label: entry.label,
    shortLabel: entry.shortLabel,
    mobileLabel: entry.mobileLabel,
    icon: entry.iconName,
    iconName: entry.iconName,
    route: entry.route,
    end: Boolean(entry.end),
    order: entry.order,
    pinned: entry.id === 'dashboard' ? 'first' : entry.id === 'calendar' ? 'last' : null,
    placeAfter: null,
    placeBefore: null,
    flagKey: null,
    defaultEnabled: true,
    enabled: true,
    inNavbar: true,
    parent: null,
    source: 'existing',
    toggleable: false,
    badgeKey: entry.badgeKey || null,
    description: null,
    category: 'Core',
    phase: 'Core',
  }));

  const featureWrapped = FEATURE_REGISTRY.filter((f) => Boolean(f.navEntry)).map((f) => ({
    id: f.id,
    key: f.navEntry.key || f.id,
    label: f.navEntry.label,
    shortLabel: f.navEntry.shortLabel,
    mobileLabel: f.navEntry.mobileLabel,
    icon: f.navEntry.iconName,
    iconName: f.navEntry.iconName,
    route: f.navEntry.route,
    end: Boolean(f.navEntry.end),
    order: f.navEntry.order,
    pinned: null,
    placeAfter: null,
    placeBefore: null,
    flagKey: f.id,
    defaultEnabled: true,
    enabled: true,
    inNavbar: true,
    parent: f.parent || null,
    source: 'existing',
    toggleable: true,
    badgeKey: f.navEntry.badgeKey || null,
    description: f.description,
    category: f.category,
    phase: 'Core',
  }));

  return [...coreWrapped, ...featureWrapped];
}

export const EXISTING_NAV_MODULES = Object.freeze(wrapExistingNavModules());

/**
 * Phase 1 expansion modules.
 * - Conquest, Treasury, Scent Lab start disabled as placeholders.
 * - Library starts ON by default and is switchable ON/OFF in Settings.
 * - Igbo Studio lives inside Languages (inNavbar: false) and syncs with languages.igbo.
 * - Treasury sits immediately beside Calendar (placeBefore: 'calendar'); Calendar is always last.
 */
export const EXPANSION_MODULES = Object.freeze([
  {
    id: 'conquest',
    key: 'conquest',
    label: 'Conquest',
    shortLabel: 'Conquest',
    mobileLabel: 'Conquest',
    icon: 'Target',
    iconName: 'Target',
    route: '/conquest',
    end: false,
    order: 10,
    pinned: null,
    placeAfter: null,
    placeBefore: null,
    flagKey: 'module.conquest',
    defaultEnabled: false,
    enabled: false,
    inNavbar: true,
    parent: null,
    source: 'expansion',
    toggleable: true,
    badgeKey: null,
    description:
      'Exclusive goal tracks (Meta AI Ads & Perfume E-commerce), lead pipeline, checkpoints, and daily log.',
    category: 'Goals & Execution',
    phase: 'Phase 3',
  },
  {
    id: 'library',
    key: 'library',
    label: 'Library',
    shortLabel: 'Library',
    mobileLabel: 'Library',
    icon: 'BookOpen',
    iconName: 'BookOpen',
    route: '/library',
    end: false,
    order: 20,
    pinned: null,
    placeAfter: null,
    placeBefore: null,
    flagKey: 'module.library',
    defaultEnabled: true,
    enabled: true,
    inNavbar: true,
    parent: null,
    source: 'expansion',
    toggleable: true,
    badgeKey: null,
    description:
      'Private EPUB/PDF/TXT bookshelf, offline reader, streaks, and AI chapter quizzes, lessons, and exercises.',
    category: 'Reading & Mastery',
    phase: 'Phase 8',
  },
  {
    id: 'scent_lab',
    key: 'scent_lab',
    label: 'Scent Lab',
    shortLabel: 'Scent',
    mobileLabel: 'Scent',
    icon: 'FlaskConical',
    iconName: 'FlaskConical',
    route: '/scent-lab',
    end: false,
    order: 30,
    pinned: null,
    placeAfter: null,
    placeBefore: null,
    flagKey: 'module.scent_lab',
    defaultEnabled: false,
    enabled: false,
    inNavbar: true,
    parent: null,
    source: 'expansion',
    toggleable: true,
    badgeKey: null,
    description:
      'Curated fragrance catalog (NGN 3,500–35,000), occasion/weather recommender, shelf, wishlist, and authenticity guide.',
    category: 'Style & Commerce',
    phase: 'Phase 9',
  },
  {
    id: 'treasury',
    key: 'treasury',
    label: 'Treasury',
    shortLabel: 'Treasury',
    mobileLabel: 'Treasury',
    icon: 'Wallet',
    iconName: 'Wallet',
    route: '/treasury',
    end: false,
    order: 90,
    pinned: null,
    placeAfter: null,
    placeBefore: 'calendar',
    flagKey: 'module.treasury',
    defaultEnabled: false,
    enabled: false,
    inNavbar: true,
    parent: null,
    source: 'expansion',
    toggleable: true,
    badgeKey: null,
    description:
      'Private encrypted finance tracker, non-judgmental Naira advice, savings goals, and Telegram /finance command.',
    category: 'Finance',
    phase: 'Phase 4',
  },
  {
    id: 'igbo_studio',
    key: 'igbo_studio',
    label: 'Igbo Studio',
    shortLabel: 'Igbo',
    mobileLabel: 'Igbo',
    icon: 'Languages',
    iconName: 'Languages',
    route: '/languages?lang=ig',
    end: false,
    order: 4.1,
    pinned: null,
    placeAfter: null,
    placeBefore: null,
    flagKey: 'languages.igbo',
    defaultEnabled: true,
    enabled: true,
    inNavbar: false,
    parent: 'languages',
    source: 'expansion',
    toggleable: true,
    badgeKey: null,
    description:
      'Inside Languages: tonal Igbo vocabulary packs, Gemini/native audio, sentence shadowing, pitch contour, and SRS.',
    category: 'Communication',
    phase: 'Phase 6',
  },
]);

export const MODULE_REGISTRY = Object.freeze([
  ...EXISTING_NAV_MODULES,
  ...EXPANSION_MODULES,
]);

const MODULE_BY_ID = new Map(MODULE_REGISTRY.map((m) => [m.id, m]));
const MODULE_BY_FLAG = new Map(
  MODULE_REGISTRY.filter((m) => m.flagKey).map((m) => [m.flagKey, m])
);

export function getDefaultExpansionFlags() {
  const out = {};
  for (const mod of EXPANSION_MODULES) {
    if (mod.flagKey && mod.flagKey.startsWith('module.')) {
      out[mod.flagKey] = Boolean(mod.defaultEnabled);
    }
  }
  return out;
}

export function getModuleById(id) {
  return MODULE_BY_ID.get(String(id || '').trim()) || null;
}

export function getModuleByFlagKey(flagKey) {
  return MODULE_BY_FLAG.get(String(flagKey || '').trim()) || null;
}

function insertByOrder(list, item) {
  const idx = list.findIndex(
    (cur) => cur.order > item.order || (cur.order === item.order && cur.id > item.id)
  );
  if (idx === -1) {
    list.push(item);
  } else {
    list.splice(idx, 0, item);
  }
}

export function resolveModules(
  registry = MODULE_REGISTRY,
  { existingDisabledIds = [], expansionFlags = {} } = {}
) {
  const disabledExisting = new Set(
    Array.from(existingDisabledIds || []).map((id) => normalizeFeatureId(id))
  );
  const flagMap =
    expansionFlags instanceof Map
      ? Object.fromEntries(expansionFlags.entries())
      : expansionFlags && typeof expansionFlags === 'object'
      ? expansionFlags
      : {};

  const computeRawEnabled = (mod) => {
    if (!mod.flagKey || !mod.toggleable) return true;
    if (mod.source === 'existing' || !mod.flagKey.startsWith('module.')) {
      if (Object.prototype.hasOwnProperty.call(flagMap, mod.flagKey)) {
        return Boolean(flagMap[mod.flagKey]);
      }
      return !disabledExisting.has(normalizeFeatureId(mod.flagKey));
    }
    if (Object.prototype.hasOwnProperty.call(flagMap, mod.flagKey)) {
      return Boolean(flagMap[mod.flagKey]);
    }
    return Boolean(mod.defaultEnabled);
  };

  const byId = new Map(registry.map((m) => [m.id, m]));
  const rawById = new Map(registry.map((m) => [m.id, computeRawEnabled(m)]));

  return registry.map((mod) => {
    let enabled = rawById.get(mod.id);
    if (enabled && mod.parent) {
      if (disabledExisting.has(normalizeFeatureId(mod.parent))) {
        enabled = false;
      } else if (byId.has(mod.parent) && !rawById.get(mod.parent)) {
        enabled = false;
      }
    }
    return {
      ...mod,
      enabled: Boolean(enabled),
    };
  });
}

/**
 * Resolves ordered visible navbar items strictly enforcing NAVIGATION LAW:
 * - Dashboard (pinned: 'first') is ALWAYS first.
 * - Calendar (pinned: 'last') is ALWAYS last.
 * - Existing items never reorder relative to one another.
 * - Treasury (placeBefore: 'calendar') sits immediately beside Calendar.
 */
export function resolveNavItems(registry = MODULE_REGISTRY, state = {}) {
  const resolved = resolveModules(registry, state).filter(
    (m) => m.inNavbar && m.enabled
  );

  const pinnedFirst = resolved
    .filter((m) => m.pinned === 'first')
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  const pinnedLast = resolved
    .filter((m) => m.pinned === 'last')
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  const middle = resolved.filter((m) => m.pinned !== 'first' && m.pinned !== 'last');

  const firstIds = new Set(pinnedFirst.map((m) => m.id));
  const lastIds = new Set(pinnedLast.map((m) => m.id));

  const baseMiddle = middle
    .filter((m) => !m.placeAfter && !m.placeBefore)
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));

  const orderedMiddle = [...baseMiddle];

  const afterItems = middle
    .filter((m) => Boolean(m.placeAfter))
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  const afterInsertionOffsets = new Map();

  for (const item of afterItems) {
    const anchor = item.placeAfter;
    if (firstIds.has(anchor)) {
      const offset = afterInsertionOffsets.get(anchor) || 0;
      orderedMiddle.splice(offset, 0, item);
      afterInsertionOffsets.set(anchor, offset + 1);
      continue;
    }
    if (lastIds.has(anchor)) {
      insertByOrder(orderedMiddle, item);
      continue;
    }
    const targetIdx = orderedMiddle.findIndex((m) => m.id === anchor);
    if (targetIdx !== -1) {
      const offset = afterInsertionOffsets.get(anchor) || 0;
      orderedMiddle.splice(targetIdx + 1 + offset, 0, item);
      afterInsertionOffsets.set(anchor, offset + 1);
    } else {
      insertByOrder(orderedMiddle, item);
    }
  }

  const beforeItems = middle
    .filter((m) => !m.placeAfter && Boolean(m.placeBefore))
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));

  for (const item of beforeItems) {
    const anchor = item.placeBefore;
    if (lastIds.has(anchor)) {
      orderedMiddle.push(item);
      continue;
    }
    if (firstIds.has(anchor)) {
      insertByOrder(orderedMiddle, item);
      continue;
    }
    const targetIdx = orderedMiddle.findIndex((m) => m.id === anchor);
    if (targetIdx !== -1) {
      orderedMiddle.splice(targetIdx, 0, item);
    } else {
      insertByOrder(orderedMiddle, item);
    }
  }

  return [...pinnedFirst, ...orderedMiddle, ...pinnedLast];
}
