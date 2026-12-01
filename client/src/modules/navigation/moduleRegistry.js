import {
  CORE_NAV_ENTRIES,
  FEATURE_REGISTRY,
  normalizeFeatureId,
} from '../../config/featureRegistry.js';

/**
 * Wraps existing navbar items directly from client/src/config/featureRegistry.js
 * without changing their labels, icons, routes, order, or test IDs.
 * NAVIGATION INVARIANT: position is 'first' (Dashboard), 'last' (Calendar), or 'middle' (all others).
 */
function wrapExistingNavModules() {
  const coreWrapped = CORE_NAV_ENTRIES.map((entry) => {
    const position =
      entry.id === 'dashboard' ? 'first' : entry.id === 'calendar' ? 'last' : 'middle';
    return {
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
      position,
      pinned: position === 'middle' ? null : position,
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
    };
  });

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
    position: 'middle',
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
 * Growth Suite expansion modules (all position: 'middle').
 * - Ventures (/ventures, alias /conquest): AI Meta Ads & Perfume E-commerce
 * - Reading (/reading, alias /library): Bookshelf, EPUB/PDF reader & chapter AI tutor (default ON, toggleable)
 * - Scent Guide (/scent-guide, alias /scent-lab): Verified NGN 3,500-35,000 fragrance guide
 * - Treasury (/treasury): Private encrypted finance & Telegram /finance (immediately before Calendar)
 * - Igbo Studio (inside Languages, inNavbar: false)
 */
export const EXPANSION_MODULES = Object.freeze([
  {
    id: 'conquest',
    key: 'conquest',
    label: 'Ventures',
    shortLabel: 'Ventures',
    mobileLabel: 'Ventures',
    icon: 'Target',
    iconName: 'Target',
    route: '/ventures',
    aliases: ['/conquest'],
    end: false,
    order: 10,
    position: 'middle',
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
      'Exclusive venture slots (AI Meta Ads & Perfume E-commerce), 14-chapter playbook, rebase, checkpoints, and pipeline.',
    category: 'Goals & Execution',
    phase: 'P3',
  },
  {
    id: 'library',
    key: 'library',
    label: 'Reading',
    shortLabel: 'Reading',
    mobileLabel: 'Reading',
    icon: 'BookOpen',
    iconName: 'BookOpen',
    route: '/reading',
    aliases: ['/library'],
    end: false,
    order: 20,
    position: 'middle',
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
      'Private EPUB/PDF/TXT bookshelf, reader, reading streaks, and post-chapter quizzes, teachings, exercises, and morals.',
    category: 'Reading & Mastery',
    phase: 'P8',
  },
  {
    id: 'scent_lab',
    key: 'scent_lab',
    label: 'Scent Guide',
    shortLabel: 'Scent',
    mobileLabel: 'Scent',
    icon: 'FlaskConical',
    iconName: 'FlaskConical',
    route: '/scent-guide',
    aliases: ['/scent-lab'],
    end: false,
    order: 30,
    position: 'middle',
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
      'Verified fragrance catalogue (NGN 3,500–35,000), climate & occasion filters, wishlist, owned shelf, and compliments log.',
    category: 'Style & Commerce',
    phase: 'P9',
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
    aliases: [],
    end: false,
    order: 90,
    position: 'middle',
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
      'Encrypted Naira/XOF finance tracker, non-judgmental insights, family goals, Calendar spending layer, and Telegram /finance.',
    category: 'Finance',
    phase: 'P4',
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
    aliases: [],
    end: false,
    order: 4.1,
    position: 'middle',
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
      'Inside Languages: tonal Igbo vocabulary packs, Gemini/native audio, deduplicated shadowing bank, and pronunciation checks.',
    category: 'Communication',
    phase: 'P7',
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

const MOBILE_MIDDLE_PRIORITY = Object.freeze([
  'cs',
  'bodyweight',
  'languages',
  'treasury',
  'conquest',
  'library',
  'drills',
  'chess',
  'scent_lab',
]);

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
    const position =
      mod.position || (mod.pinned === 'first' ? 'first' : mod.pinned === 'last' ? 'last' : 'middle');
    return {
      ...mod,
      position,
      pinned: position === 'middle' ? null : position,
      enabled: Boolean(enabled),
    };
  });
}

/**
 * Resolves ordered visible desktop navbar items strictly enforcing NAVIGATION INVARIANT:
 * - position === 'first' (Dashboard) is ALWAYS first.
 * - position === 'last' (Calendar) is ALWAYS last.
 * - position === 'middle' items sit strictly in between, preserving existing order.
 * - Treasury (placeBefore: 'calendar') sits immediately beside Calendar.
 */
export function resolveNavItems(registry = MODULE_REGISTRY, state = {}) {
  const resolved = resolveModules(registry, state).filter(
    (m) => m.inNavbar && m.enabled
  );

  const pinnedFirst = resolved
    .filter((m) => m.position === 'first' || m.pinned === 'first')
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  const pinnedLast = resolved
    .filter((m) => m.position === 'last' || m.pinned === 'last')
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  const middle = resolved.filter(
    (m) =>
      m.position !== 'first' &&
      m.position !== 'last' &&
      m.pinned !== 'first' &&
      m.pinned !== 'last'
  );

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

/**
 * Resolves the mobile bottom bar strictly enforcing the NAVIGATION INVARIANT:
 * - Dashboard (position: 'first') is ALWAYS first.
 * - Up to 3 middle items follow.
 * - If > 3 middle items exist, a "More" slot sits IMMEDIATELY BEFORE Calendar,
 *   and the remaining middle items appear inside the More sheet.
 * - Calendar (position: 'last') is ALWAYS last.
 */
export function resolveMobileNavItems(visibleNavItems = []) {
  const firstItems = visibleNavItems.filter(
    (m) => m.position === 'first' || m.pinned === 'first'
  );
  const lastItems = visibleNavItems.filter(
    (m) => m.position === 'last' || m.pinned === 'last'
  );
  const middleItems = visibleNavItems.filter(
    (m) =>
      m.position !== 'first' &&
      m.position !== 'last' &&
      m.pinned !== 'first' &&
      m.pinned !== 'last'
  );

  const MAX_DIRECT_MIDDLE = 3;
  let chosenMiddle = middleItems;
  let overflowMiddle = [];

  if (middleItems.length > MAX_DIRECT_MIDDLE) {
    const chosenIds = new Set();
    for (const id of MOBILE_MIDDLE_PRIORITY) {
      if (chosenIds.size >= MAX_DIRECT_MIDDLE) break;
      if (middleItems.some((m) => m.id === id)) {
        chosenIds.add(id);
      }
    }
    for (const m of middleItems) {
      if (chosenIds.size >= MAX_DIRECT_MIDDLE) break;
      chosenIds.add(m.id);
    }
    chosenMiddle = middleItems.filter((m) => chosenIds.has(m.id));
    overflowMiddle = middleItems.filter((m) => !chosenIds.has(m.id));
  }

  const barSlots = [
    ...firstItems.map((item) => ({ kind: 'route', item })),
    ...chosenMiddle.map((item) => ({ kind: 'route', item })),
    ...(overflowMiddle.length > 0 ? [{ kind: 'more', id: 'more', label: 'More' }] : []),
    ...lastItems.map((item) => ({ kind: 'route', item })),
  ];

  return {
    firstItems,
    middleDirectItems: chosenMiddle,
    overflowMobileItems: overflowMiddle,
    lastItems,
    hasMore: overflowMiddle.length > 0,
    barSlots,
  };
}
