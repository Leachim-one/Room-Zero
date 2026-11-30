import mongoose from 'mongoose';
import { ModulePreference } from './ModulePreference.model.js';
import {
  MODULE_REGISTRY,
  EXPANSION_MODULES,
  getDefaultExpansionFlags,
  getModuleById,
  getModuleByFlagKey,
  resolveModules,
  resolveNavItems,
} from './moduleRegistry.js';
import {
  getEffectiveDisabledFeatures,
  updateUserFeaturePreferences,
} from '../../services/featureToggleGuard.service.js';
import { ApiError } from '../../utils/ApiError.js';

function entriesToMaps(entries = []) {
  const flags = {};
  const timestamps = {};
  for (const entry of Array.isArray(entries) ? entries : []) {
    if (!entry?.flagKey) continue;
    flags[entry.flagKey] = Boolean(entry.enabled);
    if (entry.updatedAt) {
      timestamps[entry.flagKey] =
        entry.updatedAt instanceof Date
          ? entry.updatedAt.toISOString()
          : String(entry.updatedAt);
    }
  }
  return { flags, timestamps };
}

export async function getUserModuleFlags(userId) {
  const defaults = getDefaultExpansionFlags();

  if (!userId || !mongoose.isValidObjectId(String(userId))) {
    const modules = resolveModules(MODULE_REGISTRY, {
      existingDisabledIds: [],
      expansionFlags: defaults,
    });
    const navItems = resolveNavItems(MODULE_REGISTRY, {
      existingDisabledIds: [],
      expansionFlags: defaults,
    });
    return {
      flags: defaults,
      modules,
      expansionModules: modules.filter((m) => m.source === 'expansion'),
      navItems,
      flagTimestamps: {},
      updatedAt: null,
    };
  }

  const [prefDoc, existingDisabledIds] = await Promise.all([
    ModulePreference.findOne({ userId }).lean(),
    getEffectiveDisabledFeatures(userId),
  ]);

  const { flags: storedFlags, timestamps: flagTimestamps } = entriesToMaps(prefDoc?.entries);
  const mergedExpansionFlags = { ...defaults };
  for (const mod of EXPANSION_MODULES) {
    if (mod.flagKey.startsWith('module.') && typeof storedFlags[mod.flagKey] === 'boolean') {
      mergedExpansionFlags[mod.flagKey] = storedFlags[mod.flagKey];
    }
  }

  const state = {
    existingDisabledIds,
    expansionFlags: mergedExpansionFlags,
  };
  const modules = resolveModules(MODULE_REGISTRY, state);
  const navItems = resolveNavItems(MODULE_REGISTRY, state);

  return {
    flags: mergedExpansionFlags,
    modules,
    expansionModules: modules.filter((m) => m.source === 'expansion'),
    navItems,
    flagTimestamps,
    updatedAt: prefDoc?.updatedAt ? new Date(prefDoc.updatedAt).toISOString() : null,
  };
}

export async function updateUserModuleFlag(userId, { flagKey, enabled } = {}) {
  if (!userId || !mongoose.isValidObjectId(String(userId))) {
    throw ApiError.badRequest('Authenticated user ID is required');
  }

  const cleanKey = String(flagKey || '').trim();
  const targetMod = getModuleByFlagKey(cleanKey) || getModuleById(cleanKey);

  if (!targetMod) {
    throw ApiError.badRequest(`Unknown module flag: ${cleanKey}`, {
      code: 'unknown_module_flag',
    });
  }

  if (!targetMod.toggleable || !targetMod.flagKey) {
    throw ApiError.badRequest(`${targetMod.label} is core navigation and cannot be disabled.`, {
      code: 'non_toggleable_module',
    });
  }

  const nextEnabled = Boolean(enabled);

  // Bridge non-expansion flags (like languages.igbo) to existing UserFeaturePreference cleanly
  if (!targetMod.flagKey.startsWith('module.')) {
    await updateUserFeaturePreferences(userId, {
      featureId: targetMod.flagKey,
      enabled: nextEnabled,
      autoEnableParent: nextEnabled,
    });
    return getUserModuleFlags(userId);
  }

  const now = new Date();
  const existing = await ModulePreference.findOne({ userId }).lean();
  const byKey = new Map();
  for (const entry of existing?.entries || []) {
    if (entry?.flagKey) {
      byKey.set(entry.flagKey, {
        flagKey: entry.flagKey,
        enabled: Boolean(entry.enabled),
        updatedAt: entry.updatedAt ? new Date(entry.updatedAt) : now,
      });
    }
  }
  byKey.set(targetMod.flagKey, {
    flagKey: targetMod.flagKey,
    enabled: nextEnabled,
    updatedAt: now,
  });

  await ModulePreference.findOneAndUpdate(
    { userId },
    { $set: { entries: Array.from(byKey.values()) } },
    { upsert: true, new: true }
  );

  return getUserModuleFlags(userId);
}

/**
 * Reusable gate for Phase 2–9 server routes and background jobs.
 * Off means routes reject with 403 and background jobs stop while keeping saved data.
 */
export async function isModuleEnabledForUser(userId, idOrFlagKey) {
  const key = String(idOrFlagKey || '').trim();
  if (!key) return true;
  const mod = getModuleById(key) || getModuleByFlagKey(key);
  if (!mod) return false;
  if (!mod.toggleable || !mod.flagKey) return true;

  const { modules } = await getUserModuleFlags(userId);
  const resolved = modules.find((m) => m.id === mod.id);
  return Boolean(resolved?.enabled);
}
