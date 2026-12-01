import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  MODULE_REGISTRY,
  EXISTING_NAV_MODULES,
  EXPANSION_MODULES,
  getDefaultExpansionFlags,
  resolveModules,
  resolveNavItems,
  resolveMobileNavItems,
} from '../src/modules/navigation/moduleRegistry.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Frozen snapshot of all pre-Phase-1 nav items to prove zero regressions in labels, routes, icons, or order.
const EXISTING_NAV_SNAPSHOT = Object.freeze([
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
    badgeKey: null,
    toggleable: false,
  },
  {
    id: 'cs',
    key: 'cs',
    label: 'CS Track',
    shortLabel: 'CS',
    mobileLabel: 'CS',
    route: '/cs',
    end: false,
    order: 2,
    iconName: 'Layers',
    badgeKey: 'csUnread',
    toggleable: false,
  },
  {
    id: 'drills',
    key: 'drills',
    label: 'Drills',
    shortLabel: 'Drills',
    mobileLabel: 'Drills',
    route: '/drills',
    end: false,
    order: 3,
    iconName: 'Zap',
    badgeKey: null,
    toggleable: true,
  },
  {
    id: 'languages',
    key: 'languages',
    label: 'Languages',
    shortLabel: 'Lang',
    mobileLabel: 'Lang',
    route: '/languages',
    end: false,
    order: 4,
    iconName: 'Languages',
    badgeKey: null,
    toggleable: true,
  },
  {
    id: 'bodyweight',
    key: 'bodyweight',
    label: 'Body Forge',
    shortLabel: 'Forge',
    mobileLabel: 'Body',
    route: '/bodyweight',
    end: false,
    order: 5,
    iconName: 'Dumbbell',
    badgeKey: null,
    toggleable: true,
  },
  {
    id: 'chess',
    key: 'chess',
    label: 'Chess Lab',
    shortLabel: 'Chess',
    mobileLabel: 'Chess',
    route: '/chess',
    end: false,
    order: 6,
    iconName: 'Crown',
    badgeKey: null,
    toggleable: true,
  },
  {
    id: 'calendar',
    key: 'calendar',
    label: 'Calendar',
    shortLabel: 'Calendar',
    mobileLabel: 'Calendar',
    route: '/calendar',
    end: false,
    order: 7,
    iconName: 'Calendar',
    badgeKey: null,
    toggleable: false,
  },
]);

describe('Phase 1 Client Navigation Registry & Module Switches', () => {
  test('snapshot: existing nav items remain completely unchanged in labels, routes, icons, order, and keys', () => {
    const allExpansionOff = {
      'module.conquest': false,
      'module.library': false,
      'module.scent_lab': false,
      'module.treasury': false,
    };

    const resolved = resolveNavItems(MODULE_REGISTRY, {
      existingDisabledIds: [],
      expansionFlags: allExpansionOff,
    });

    const projected = resolved.map((item) => ({
      id: item.id,
      key: item.key,
      label: item.label,
      shortLabel: item.shortLabel,
      mobileLabel: item.mobileLabel,
      route: item.route,
      end: item.end,
      order: item.order,
      iconName: item.iconName,
      badgeKey: item.badgeKey,
      toggleable: item.toggleable,
    }));

    assert.deepEqual(projected, EXISTING_NAV_SNAPSHOT);
    assert.equal(EXISTING_NAV_MODULES.length, EXISTING_NAV_SNAPSHOT.length);
  });

  test('NAVIGATION LAW: proves Dashboard is first, Calendar is last, and Treasury sits beside Calendar for ALL 512 toggle combinations', () => {
    const existingToggles = ['drills', 'languages', 'bodyweight', 'chess'];
    const expansionToggles = [
      'module.conquest',
      'module.library',
      'module.scent_lab',
      'module.treasury',
      'languages.igbo',
    ];
    const existingOrder = ['dashboard', 'cs', 'drills', 'languages', 'bodyweight', 'chess', 'calendar'];

    const totalCombinations = 1 << (existingToggles.length + expansionToggles.length);
    assert.equal(totalCombinations, 512);

    for (let mask = 0; mask < totalCombinations; mask += 1) {
      const existingDisabledIds = [];
      for (let i = 0; i < existingToggles.length; i += 1) {
        const isEnabled = Boolean(mask & (1 << i));
        if (!isEnabled) existingDisabledIds.push(existingToggles[i]);
      }

      const expansionFlags = {};
      for (let j = 0; j < expansionToggles.length; j += 1) {
        const bit = existingToggles.length + j;
        const isEnabled = Boolean(mask & (1 << bit));
        const key = expansionToggles[j];
        if (key === 'languages.igbo') {
          if (!isEnabled) existingDisabledIds.push('languages.igbo');
        } else {
          expansionFlags[key] = isEnabled;
        }
      }

      const navItems = resolveNavItems(MODULE_REGISTRY, {
        existingDisabledIds,
        expansionFlags,
      });
      const ids = navItems.map((m) => m.id);

      // 1. Dashboard ALWAYS first
      assert.equal(ids[0], 'dashboard', `Mask ${mask}: Dashboard must be first, got ${ids.join(',')}`);
      // 2. Calendar ALWAYS last
      assert.equal(
        ids[ids.length - 1],
        'calendar',
        `Mask ${mask}: Calendar must be last, got ${ids.join(',')}`
      );
      // 3. Treasury sits immediately beside Calendar whenever enabled
      if (expansionFlags['module.treasury']) {
        assert.equal(
          ids[ids.length - 2],
          'treasury',
          `Mask ${mask}: Treasury must sit immediately before Calendar, got ${ids.join(',')}`
        );
      } else {
        assert.equal(ids.includes('treasury'), false, `Mask ${mask}: disabled Treasury must be hidden`);
      }
      // 4. Igbo Studio lives inside Languages (never a standalone top-level navbar tab)
      assert.equal(ids.includes('igbo_studio'), false, `Mask ${mask}: Igbo Studio must stay inside Languages`);
      // 5. Existing items never reorder relative to each other
      const existingSubset = ids.filter((id) => existingOrder.includes(id));
      const expectedSubset = existingOrder.filter((id) => !existingDisabledIds.includes(id));
      assert.deepEqual(
        existingSubset,
        expectedSubset,
        `Mask ${mask}: Existing nav order mutated`
      );
      // 6. Disabled expansion modules are never visible
      for (const expKey of ['conquest', 'library', 'scent_lab', 'treasury']) {
        assert.equal(
          ids.includes(expKey),
          Boolean(expansionFlags[`module.${expKey}`]),
          `Mask ${mask}: visibility mismatch for ${expKey}`
        );
      }
    }
  });

  test('registry schema exposes required fields and enforces defaults (Library ON, Conquest/Treasury/Scent Lab OFF, Igbo Studio inside Languages)', () => {
    for (const mod of MODULE_REGISTRY) {
      for (const field of ['id', 'label', 'icon', 'route', 'order', 'pinned', 'placeAfter', 'flagKey', 'enabled']) {
        assert.ok(
          Object.prototype.hasOwnProperty.call(mod, field),
          `Module ${mod.id} missing required field "${field}"`
        );
      }
    }

    const defaults = getDefaultExpansionFlags();
    assert.deepEqual(defaults, {
      'module.conquest': false,
      'module.library': true,
      'module.scent_lab': false,
      'module.treasury': false,
    });

    const defaultNav = resolveNavItems(MODULE_REGISTRY, {
      existingDisabledIds: [],
      expansionFlags: defaults,
    });
    assert.deepEqual(
      defaultNav.map((m) => m.id),
      ['dashboard', 'cs', 'drills', 'languages', 'bodyweight', 'chess', 'library', 'calendar']
    );

    // Parent cascade: turning off Languages also disables Igbo Studio
    const resolvedWithLangOff = resolveModules(MODULE_REGISTRY, {
      existingDisabledIds: ['languages'],
      expansionFlags: defaults,
    });
    const igboMod = resolvedWithLangOff.find((m) => m.id === 'igbo_studio');
    assert.equal(igboMod.enabled, false);
    assert.equal(EXPANSION_MODULES.length, 5);
  });

  test('placeAfter and adversarial order values never break Dashboard-first / Calendar-last invariants', () => {
    const customRegistry = [
      ...MODULE_REGISTRY,
      {
        id: 'early_rogue',
        key: 'early_rogue',
        label: 'Early Rogue',
        shortLabel: 'Early',
        mobileLabel: 'Early',
        icon: 'Zap',
        iconName: 'Zap',
        route: '/early',
        end: false,
        order: -9999,
        pinned: null,
        placeAfter: null,
        placeBefore: 'dashboard',
        flagKey: 'module.early_rogue',
        defaultEnabled: true,
        enabled: true,
        inNavbar: true,
        parent: null,
        source: 'expansion',
        toggleable: true,
      },
      {
        id: 'late_rogue',
        key: 'late_rogue',
        label: 'Late Rogue',
        shortLabel: 'Late',
        mobileLabel: 'Late',
        icon: 'Zap',
        iconName: 'Zap',
        route: '/late',
        end: false,
        order: 999999,
        pinned: null,
        placeAfter: 'calendar',
        placeBefore: null,
        flagKey: 'module.late_rogue',
        defaultEnabled: true,
        enabled: true,
        inNavbar: true,
        parent: null,
        source: 'expansion',
        toggleable: true,
      },
      {
        id: 'after_drills',
        key: 'after_drills',
        label: 'After Drills',
        shortLabel: 'After',
        mobileLabel: 'After',
        icon: 'Zap',
        iconName: 'Zap',
        route: '/after-drills',
        end: false,
        order: 50,
        pinned: null,
        placeAfter: 'drills',
        placeBefore: null,
        flagKey: 'module.after_drills',
        defaultEnabled: true,
        enabled: true,
        inNavbar: true,
        parent: null,
        source: 'expansion',
        toggleable: true,
      },
    ];

    const ids = resolveNavItems(customRegistry, {
      existingDisabledIds: [],
      expansionFlags: { 'module.treasury': true },
    }).map((m) => m.id);

    assert.equal(ids[0], 'dashboard');
    assert.equal(ids[ids.length - 1], 'calendar');
    assert.equal(ids[ids.length - 2], 'treasury');
    assert.equal(ids.indexOf('after_drills'), ids.indexOf('drills') + 1);
  });

  test('every new Phase 1 route in App.jsx is lazy-loaded and wrapped in ModuleRouteGuard', () => {
    const appPath = path.resolve(__dirname, '../src/App.jsx');
    const source = fs.readFileSync(appPath, 'utf8');

    for (const [componentName, importPath, moduleId] of [
      ['ConquestPage', './modules/conquest/ConquestPage', 'conquest'],
      ['TreasuryPage', './modules/treasury/TreasuryPage', 'treasury'],
      ['LibraryPage', './modules/library/LibraryPage', 'library'],
      ['ScentLabPage', './modules/scent-lab/ScentLabPage', 'scent_lab'],
    ]) {
      assert.ok(
        source.includes(`const ${componentName} = lazy(() => import('${importPath}'))`),
        `${componentName} must be lazy-loaded in App.jsx`
      );
      assert.ok(
        source.includes(`moduleId="${moduleId}"`),
        `Route for ${moduleId} must be guarded by ModuleRouteGuard`
      );
    }
  });

  test('MOBILE NAVIGATION INVARIANT: Dashboard first, <=3 middle items, More immediately before Calendar, Calendar ALWAYS last across all 512 combos', () => {
    const existingToggles = ['drills', 'languages', 'bodyweight', 'chess'];
    const expansionToggles = [
      'module.conquest',
      'module.library',
      'module.scent_lab',
      'module.treasury',
      'languages.igbo',
    ];
    const total = 1 << (existingToggles.length + expansionToggles.length);
    for (let mask = 0; mask < total; mask += 1) {
      const existingDisabledIds = [];
      for (let i = 0; i < existingToggles.length; i += 1) {
        if (!(mask & (1 << i))) existingDisabledIds.push(existingToggles[i]);
      }
      const expansionFlags = {};
      for (let j = 0; j < expansionToggles.length; j += 1) {
        const key = expansionToggles[j];
        const on = Boolean(mask & (1 << (existingToggles.length + j)));
        if (key === 'languages.igbo') {
          if (!on) existingDisabledIds.push('languages.igbo');
        } else {
          expansionFlags[key] = on;
        }
      }

      const navItems = resolveNavItems(MODULE_REGISTRY, { existingDisabledIds, expansionFlags });
      for (const item of navItems) {
        assert.ok(['first', 'middle', 'last'].includes(item.position), `Missing position on ${item.id}`);
      }

      const mobile = resolveMobileNavItems(navItems);
      assert.equal(mobile.barSlots[0].kind, 'route');
      assert.equal(mobile.barSlots[0].item.id, 'dashboard', `Mask ${mask}: mobile slot 0 must be dashboard`);
      assert.equal(mobile.barSlots[mobile.barSlots.length - 1].kind, 'route');
      assert.equal(
        mobile.barSlots[mobile.barSlots.length - 1].item.id,
        'calendar',
        `Mask ${mask}: mobile final slot must be calendar`
      );
      assert.ok(mobile.middleDirectItems.length <= 3);
      if (mobile.hasMore) {
        assert.equal(
          mobile.barSlots[mobile.barSlots.length - 2].kind,
          'more',
          `Mask ${mask}: More slot must sit immediately before Calendar`
        );
        assert.ok(
          mobile.overflowMobileItems.every((m) => m.position === 'middle'),
          `Mask ${mask}: More sheet must contain only middle items`
        );
      }
    }
  });
});
