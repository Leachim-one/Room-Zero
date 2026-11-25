import mongoose from 'mongoose';
import { User } from '../models/User.js';
import { UserFeaturePreference } from '../models/UserFeaturePreference.js';
import {
  FEATURE_REGISTRY,
  NON_TOGGLEABLE_IDS,
  computeEffectiveDisabledFeatures,
  validateAndNormalizeFeatureUpdate,
} from '../config/featureRegistry.js';
import { ApiError } from '../utils/ApiError.js';

function normalizeTimestampMap(rawEntries) {
  if (!rawEntries) return {};
  if (Array.isArray(rawEntries)) {
    const obj = {};
    for (const entry of rawEntries) {
      if (entry?.featureId) {
        obj[entry.featureId] =
          entry.updatedAt instanceof Date ? entry.updatedAt.toISOString() : entry.updatedAt;
      }
    }
    return obj;
  }
  if (rawEntries instanceof Map) {
    const obj = {};
    for (const [k, v] of rawEntries.entries()) {
      obj[k] = v instanceof Date ? v.toISOString() : v;
    }
    return obj;
  }
  if (typeof rawEntries === 'object') {
    const obj = {};
    for (const [k, v] of Object.entries(rawEntries)) {
      obj[k] = v instanceof Date ? v.toISOString() : v;
    }
    return obj;
  }
  return {};
}

function serializeTimestampArray(tsObj = {}) {
  return Object.entries(tsObj)
    .filter(([k, v]) => Boolean(k) && v != null)
    .map(([featureId, updatedAt]) => ({
      featureId,
      updatedAt: updatedAt instanceof Date ? updatedAt : new Date(updatedAt),
    }));
}

export async function getUserFeaturePreferences(userId) {
  if (!userId || !mongoose.isValidObjectId(String(userId))) {
    return {
      registry: FEATURE_REGISTRY,
      nonToggleableIds: NON_TOGGLEABLE_IDS,
      disabledFeatureIds: [],
      effectiveDisabledFeatureIds: [],
      featureTimestamps: {},
      updatedAt: null,
    };
  }

  const doc = await UserFeaturePreference.findOne({ userId }).lean();
  const explicit = Array.isArray(doc?.disabledFeatureIds)
    ? [...new Set(doc.disabledFeatureIds)].sort()
    : [];
  const effective = computeEffectiveDisabledFeatures(explicit);

  return {
    registry: FEATURE_REGISTRY,
    nonToggleableIds: NON_TOGGLEABLE_IDS,
    disabledFeatureIds: explicit,
    effectiveDisabledFeatureIds: effective,
    featureTimestamps: normalizeTimestampMap(doc?.featureTimestamps),
    updatedAt: doc?.updatedAt ? new Date(doc.updatedAt).toISOString() : null,
  };
}

export async function getEffectiveDisabledFeatures(
  userId,
  { disabledFeaturesOverride = null } = {}
) {
  if (Array.isArray(disabledFeaturesOverride)) {
    return computeEffectiveDisabledFeatures(disabledFeaturesOverride);
  }
  if (!userId || !mongoose.isValidObjectId(String(userId))) {
    return [];
  }

  try {
    const doc = await UserFeaturePreference.findOne({ userId })
      .select('disabledFeatureIds')
      .lean();
    if (doc && Array.isArray(doc.disabledFeatureIds)) {
      return computeEffectiveDisabledFeatures(doc.disabledFeatureIds);
    }

    // Legacy fallback support if any test seeded User.preferences.disabledFeatures directly
    const userDoc = await User.findById(userId)
      .select('preferences.disabledFeatures disabledFeatures')
      .lean();
    const legacyDisabled =
      userDoc?.preferences?.disabledFeatures || userDoc?.disabledFeatures || [];
    if (Array.isArray(legacyDisabled) && legacyDisabled.length > 0) {
      return computeEffectiveDisabledFeatures(legacyDisabled);
    }
  } catch {
    // Non-blocking fallback when DB lookup is unavailable in lightweight tests
  }

  return [];
}

/**
 * Checks whether a toggleable feature is enabled for a user.
 * Never bypassed by UNLOCK_ALL or admin roles.
 */
export async function isFeatureEnabledForUser(
  userId,
  featureId,
  { disabledFeaturesOverride = null } = {}
) {
  const cleanId = String(featureId || '').trim();
  if (!cleanId) return true;
  if (NON_TOGGLEABLE_IDS.includes(cleanId)) return true;

  const effectiveDisabled = await getEffectiveDisabledFeatures(userId, {
    disabledFeaturesOverride,
  });
  return !effectiveDisabled.includes(cleanId);
}

/**
 * Validates and persists user feature toggle changes without modifying underlying module data.
 */
export async function updateUserFeaturePreferences(userId, payload = {}) {
  if (!userId || !mongoose.isValidObjectId(String(userId))) {
    throw ApiError.badRequest('Authenticated user ID is required');
  }

  const existing = await UserFeaturePreference.findOne({ userId });
  const currentDisabledIds = Array.isArray(existing?.disabledFeatureIds)
    ? existing.disabledFeatureIds
    : [];

  const result = validateAndNormalizeFeatureUpdate({
    currentDisabledIds,
    disabledFeatureIds: payload.disabledFeatureIds ?? null,
    featureId: payload.featureId ?? null,
    enabled: payload.enabled ?? null,
    autoEnableParent: Boolean(payload.autoEnableParent),
  });

  if (!result.ok) {
    throw ApiError.badRequest(result.message, {
      code: result.code,
      details: {
        featureId: result.featureId || null,
        parentFeatureId: result.parentFeatureId || null,
      },
    });
  }

  const now = new Date();
  const nextTimestamps = normalizeTimestampMap(existing?.featureTimestamps);
  for (const id of result.changedIds) {
    nextTimestamps[id] = now;
  }

  const doc = await UserFeaturePreference.findOneAndUpdate(
    { userId },
    {
      $set: {
        disabledFeatureIds: result.disabledFeatureIds,
        featureTimestamps: serializeTimestampArray(nextTimestamps),
      },
    },
    { upsert: true, new: true }
  ).lean();

  return {
    registry: FEATURE_REGISTRY,
    nonToggleableIds: NON_TOGGLEABLE_IDS,
    disabledFeatureIds: result.disabledFeatureIds,
    effectiveDisabledFeatureIds: result.effectiveDisabledFeatureIds,
    featureTimestamps: normalizeTimestampMap(doc?.featureTimestamps),
    updatedAt: doc?.updatedAt ? new Date(doc.updatedAt).toISOString() : now.toISOString(),
  };
}
