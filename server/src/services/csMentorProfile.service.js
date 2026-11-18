import { CsMentorProfile } from '../models/CsMentorProfile.js';
import { PersonalLifeEntry } from '../models/PersonalLifeEntry.js';
import { CsMentorThread } from '../models/CsMentorThread.js';
import { CsMentorMessage } from '../models/CsMentorMessage.js';
import { CsDayLedger } from '../models/CsDayLedger.js';
import { CsStudySession } from '../models/CsStudySession.js';
import { CsLedgerSummary } from '../models/CsLedgerSummary.js';
import { USER_AMBITION_VERBATIM } from '../config/csMentorPrompt.js';
import { toLocalDateString } from './progressEvents.service.js';
import { ApiError } from '../utils/ApiError.js';
import { env } from '../config/env.js';

const DEFAULT_TZ = env.DEFAULT_TZ || 'Africa/Lagos';

function getIsoWeekKey(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dayNum = dt.getUTCDay() || 7;
  dt.setUTCDate(dt.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((dt - yearStart) / 86400000) + 1) / 7);
  return `${dt.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

/**
 * Ensures every authenticated user has a CS Mentor Profile pre-loaded with Section 2B.A ambition.
 */
export async function getOrCreateProfile(userId, user = null) {
  if (!userId) throw ApiError.badRequest('userId is required');
  try {
    return await CsMentorProfile.findOneAndUpdate(
      { userId },
      {
        $setOnInsert: {
          userId,
          preferredName: user?.name || 'Founder-in-Training',
          timezone: user?.timezone || DEFAULT_TZ,
          ambitionStatement: USER_AMBITION_VERBATIM,
        },
      },
      { upsert: true, new: true }
    );
  } catch (err) {
    if (err?.code === 11000) {
      const existing = await CsMentorProfile.findOne({ userId });
      if (existing) return existing;
    }
    throw err;
  }
}

export async function updateProfileSettings(userId, payload = {}, user = null) {
  const profile = await getOrCreateProfile(userId, user);
  if (typeof payload.preferredName === 'string' && payload.preferredName.trim()) {
    profile.preferredName = payload.preferredName.trim().slice(0, 80);
  }
  if (typeof payload.timezone === 'string' && payload.timezone.trim()) {
    profile.timezone = payload.timezone.trim();
  }
  if (payload.privacySettings && typeof payload.privacySettings === 'object') {
    profile.privacySettings = {
      ...profile.privacySettings?.toObject?.(),
      ...payload.privacySettings,
    };
  }
  // Vision statement remains editable only if explicitly provided (defaults to verbatim 2B.A)
  if (typeof payload.ambitionStatement === 'string' && payload.ambitionStatement.trim()) {
    profile.ambitionStatement = payload.ambitionStatement.trim();
  }
  await profile.save();
  return profile;
}

export async function saveOnboarding(userId, payload = {}, user = null) {
  const profile = await getOrCreateProfile(userId, user);
  const existing = profile.onboarding?.toObject ? profile.onboarding.toObject() : profile.onboarding || {};

  profile.onboarding = {
    ...existing,
    goals: payload.goals ?? existing.goals ?? '',
    skillRatings: {
      ...(existing.skillRatings || {}),
      ...(payload.skillRatings || {}),
    },
    dailyAvailableHours:
      payload.dailyAvailableHours !== undefined
        ? Number(payload.dailyAvailableHours)
        : existing.dailyAvailableHours ?? 3,
    extremeCapacityHours:
      payload.extremeCapacityHours !== undefined
        ? Number(payload.extremeCapacityHours)
        : existing.extremeCapacityHours ?? 6,
    energyPeak: payload.energyPeak || existing.energyPeak || 'early_morning',
    learningStyle: payload.learningStyle || existing.learningStyle || 'build_first_with_clear_explanations',
    financialConstraints: payload.financialConstraints ?? existing.financialConstraints ?? '',
    monthlyLivingCostNgn:
      payload.monthlyLivingCostNgn !== undefined
        ? Math.max(0, Number(payload.monthlyLivingCostNgn) || 0)
        : existing.monthlyLivingCostNgn ?? 0,
    minComfortableIncomeNgn:
      payload.minComfortableIncomeNgn !== undefined
        ? Math.max(0, Number(payload.minComfortableIncomeNgn) || 0)
        : existing.minComfortableIncomeNgn ?? 0,
    annualIncomeTargetNgn:
      payload.annualIncomeTargetNgn !== undefined
        ? Math.max(0, Number(payload.annualIncomeTargetNgn) || 0)
        : existing.annualIncomeTargetNgn ?? 0,
    commitments: payload.commitments ?? existing.commitments ?? '',
    fears: payload.fears ?? existing.fears ?? '',
    successDefinition: payload.successDefinition ?? existing.successDefinition ?? '',
  };

  if (typeof payload.preferredName === 'string' && payload.preferredName.trim()) {
    profile.preferredName = payload.preferredName.trim();
  }

  profile.onboardingCompleted = true;
  profile.onboardingUpdatedAt = new Date();
  await profile.save();
  return profile;
}

export async function saveDailyCheckIn(userId, payload = {}, timezone = DEFAULT_TZ) {
  const profile = await getOrCreateProfile(userId);
  const dateStr =
    payload.date && /^\d{4}-\d{2}-\d{2}$/.test(payload.date)
      ? payload.date
      : toLocalDateString(new Date(), timezone);

  const entry = {
    date: dateStr,
    freeToday: payload.freeToday !== undefined ? Boolean(payload.freeToday) : true,
    freeHours: payload.freeHours !== undefined ? Math.min(24, Math.max(0, Number(payload.freeHours))) : 3,
    energy: payload.energy !== undefined ? Math.min(10, Math.max(1, Number(payload.energy))) : 7,
    mood: String(payload.mood || 'focused').trim().slice(0, 60),
    connectivity: ['good', 'spotty', 'offline_low_power'].includes(payload.connectivity)
      ? payload.connectivity
      : 'good',
    sleepHours: payload.sleepHours !== undefined ? Math.min(24, Math.max(0, Number(payload.sleepHours))) : 7,
    priorityNote: String(payload.priorityNote || '').trim().slice(0, 500),
    isPrivate: Boolean(payload.isPrivate),
  };

  // Replace existing check-in on same date cleanly or prepend
  const idx = profile.dailyCheckIns.findIndex((c) => c.date === dateStr);
  if (idx >= 0) {
    profile.dailyCheckIns[idx] = entry;
  } else {
    profile.dailyCheckIns.unshift(entry);
    profile.dailyCheckIns = profile.dailyCheckIns.slice(0, 90);
  }
  await profile.save();

  // Mirror non-blocking mood/energy cleanly to day ledger
  await CsDayLedger.findOneAndUpdate(
    { userId, date: dateStr },
    {
      $setOnInsert: { userId, date: dateStr },
      $set: {
        moodEnergy: {
          mood: entry.mood,
          energy: entry.energy,
          isPrivate: entry.isPrivate,
        },
      },
    },
    { upsert: true }
  );

  return { checkIn: entry, profile };
}

export async function saveWeeklyReflection(userId, payload = {}, timezone = DEFAULT_TZ) {
  const profile = await getOrCreateProfile(userId);
  const dateStr =
    payload.date && /^\d{4}-\d{2}-\d{2}$/.test(payload.date)
      ? payload.date
      : toLocalDateString(new Date(), timezone);
  const weekKey = payload.weekKey || getIsoWeekKey(dateStr);

  const entry = {
    weekKey,
    date: dateStr,
    biggestWin: String(payload.biggestWin || '').trim().slice(0, 1000),
    biggestBlocker: String(payload.biggestBlocker || '').trim().slice(0, 1000),
    consistencyRating:
      payload.consistencyRating !== undefined
        ? Math.min(10, Math.max(1, Number(payload.consistencyRating)))
        : 7,
    burnoutSignals: Boolean(payload.burnoutSignals),
    nextWeekAdjustment: String(payload.nextWeekAdjustment || '').trim().slice(0, 1000),
    monthlyLivingCostNgn:
      payload.monthlyLivingCostNgn !== undefined && payload.monthlyLivingCostNgn !== ''
        ? Math.max(0, Number(payload.monthlyLivingCostNgn) || 0)
        : null,
    minComfortableIncomeNgn:
      payload.minComfortableIncomeNgn !== undefined && payload.minComfortableIncomeNgn !== ''
        ? Math.max(0, Number(payload.minComfortableIncomeNgn) || 0)
        : null,
    annualIncomeTargetNgn:
      payload.annualIncomeTargetNgn !== undefined && payload.annualIncomeTargetNgn !== ''
        ? Math.max(0, Number(payload.annualIncomeTargetNgn) || 0)
        : null,
    isPrivate: Boolean(payload.isPrivate),
  };

  if (entry.monthlyLivingCostNgn !== null) profile.onboarding.monthlyLivingCostNgn = entry.monthlyLivingCostNgn;
  if (entry.minComfortableIncomeNgn !== null) profile.onboarding.minComfortableIncomeNgn = entry.minComfortableIncomeNgn;
  if (entry.annualIncomeTargetNgn !== null) profile.onboarding.annualIncomeTargetNgn = entry.annualIncomeTargetNgn;

  const idx = profile.weeklyReflections.findIndex((r) => r.weekKey === weekKey);
  if (idx >= 0) {
    profile.weeklyReflections[idx] = entry;
  } else {
    profile.weeklyReflections.unshift(entry);
    profile.weeklyReflections = profile.weeklyReflections.slice(0, 52);
  }
  await profile.save();
  return { reflection: entry, profile };
}

export async function saveTargetedFormResponse(userId, payload = {}) {
  const profile = await getOrCreateProfile(userId);
  const entry = {
    formTitle: String(payload.formTitle || 'Mentor Clarification').trim().slice(0, 140),
    answers: payload.answers && typeof payload.answers === 'object' ? payload.answers : {},
    isPrivate: Boolean(payload.isPrivate),
    submittedAt: new Date(),
  };
  profile.targetedResponses.unshift(entry);
  profile.targetedResponses = profile.targetedResponses.slice(0, 50);

  if (!entry.isPrivate && entry.answers) {
    const summaryPairs = Object.entries(entry.answers)
      .filter(([, v]) => v !== null && v !== undefined && String(v).trim() !== '')
      .map(([k, v]) => `${k}: ${String(v).slice(0, 100)}`)
      .join('; ');
    if (summaryPairs) {
      profile.memoryFacts.unshift({
        category: 'context',
        fact: `${entry.formTitle} -> ${summaryPairs}`.slice(0, 480),
      });
      profile.memoryFacts = profile.memoryFacts.slice(0, 60);
    }
  }
  await profile.save();
  return { targetedResponse: entry, profile };
}

export async function listLifeEntries(userId, { limit = 60, date = null } = {}) {
  const query = { userId };
  if (date) query.date = date;
  return PersonalLifeEntry.find(query).sort({ date: -1, createdAt: -1 }).limit(limit).lean();
}

export async function createLifeEntry(userId, payload = {}, timezone = DEFAULT_TZ) {
  const dateStr =
    payload.date && /^\d{4}-\d{2}-\d{2}$/.test(payload.date)
      ? payload.date
      : toLocalDateString(new Date(), timezone);

  const doc = await PersonalLifeEntry.create({
    userId,
    date: dateStr,
    category: payload.category || 'event',
    title: String(payload.title || '').trim(),
    notes: String(payload.notes || '').trim(),
    mood: String(payload.mood || '').trim(),
    energyLevel:
      payload.energyLevel !== undefined && payload.energyLevel !== null && payload.energyLevel !== ''
        ? Math.min(10, Math.max(1, Number(payload.energyLevel)))
        : null,
    impactOnStudy: payload.impactOnStudy || 'none',
    isPrivate: Boolean(payload.isPrivate),
  });

  await CsDayLedger.findOneAndUpdate(
    { userId, date: dateStr },
    {
      $setOnInsert: { userId, date: dateStr },
      $addToSet: { personalLifeRefIds: doc._id },
    },
    { upsert: true }
  );

  return doc.toObject();
}

export async function updateLifeEntry(userId, entryId, payload = {}) {
  const entry = await PersonalLifeEntry.findOne({ _id: entryId, userId });
  if (!entry) throw ApiError.notFound('Personal life entry not found');

  if (payload.date && /^\d{4}-\d{2}-\d{2}$/.test(payload.date)) entry.date = payload.date;
  if (payload.category) entry.category = payload.category;
  if (typeof payload.title === 'string' && payload.title.trim()) entry.title = payload.title.trim();
  if (typeof payload.notes === 'string') entry.notes = payload.notes.trim();
  if (typeof payload.mood === 'string') entry.mood = payload.mood.trim();
  if (payload.energyLevel !== undefined) {
    entry.energyLevel =
      payload.energyLevel === null || payload.energyLevel === ''
        ? null
        : Math.min(10, Math.max(1, Number(payload.energyLevel)));
  }
  if (payload.impactOnStudy) entry.impactOnStudy = payload.impactOnStudy;
  if (payload.isPrivate !== undefined) entry.isPrivate = Boolean(payload.isPrivate);

  await entry.save();
  return entry.toObject();
}

export async function deleteLifeEntry(userId, entryId) {
  const deleted = await PersonalLifeEntry.findOneAndDelete({ _id: entryId, userId });
  if (!deleted) throw ApiError.notFound('Personal life entry not found');
  await CsDayLedger.updateMany(
    { userId, personalLifeRefIds: deleted._id },
    { $pull: { personalLifeRefIds: deleted._id } }
  );
  return { deletedId: String(deleted._id) };
}

/**
 * STRICT PRIVACY BOUNDARY:
 * Compiles AI-safe profile, daily check-in, and non-private PersonalLifeEntry records.
 * Any record with `isPrivate: true` is NEVER returned here or sent to any LLM call.
 */
export async function buildPrivacySafeAiContext(userId, timezone = DEFAULT_TZ) {
  const profile = await getOrCreateProfile(userId);
  const pObj = profile.toJSON();

  const latestCheckIn =
    pObj.privacySettings?.shareMoodEnergyWithAI === false
      ? null
      : (pObj.dailyCheckIns || []).find((c) => !c.isPrivate) || null;

  let publicLifeSummary = [];
  if (pObj.privacySettings?.shareLifeContextWithAI !== false) {
    publicLifeSummary = await PersonalLifeEntry.find({
      userId,
      isPrivate: { $ne: true },
    })
      .sort({ date: -1, createdAt: -1 })
      .limit(12)
      .select('date category title notes mood energyLevel impactOnStudy')
      .lean();
  }

  return {
    profile: {
      preferredName: pObj.preferredName,
      timezone: pObj.timezone || timezone,
      ambitionStatement: pObj.ambitionStatement || USER_AMBITION_VERBATIM,
      onboardingCompleted: pObj.onboardingCompleted,
      onboarding: pObj.onboarding,
      chosenDirection: pObj.chosenDirection,
      wealthLadder: pObj.wealthLadder,
      latestDailyCheckIn: latestCheckIn,
    },
    memoryFacts: pObj.memoryFacts || [],
    publicLifeSummary,
  };
}

export async function exportAllMentorData(userId) {
  const [profile, lifeEntries, threads, messages, dayLedgers, studySessions, summaries] =
    await Promise.all([
      CsMentorProfile.findOne({ userId }).lean(),
      PersonalLifeEntry.find({ userId }).sort({ date: -1 }).lean(),
      CsMentorThread.find({ userId }).sort({ lastMessageAt: -1 }).lean(),
      CsMentorMessage.find({ userId }).sort({ createdAt: 1 }).lean(),
      CsDayLedger.find({ userId }).sort({ date: -1 }).lean(),
      CsStudySession.find({ userId }).sort({ startAt: -1 }).lean(),
      CsLedgerSummary.find({ userId }).sort({ endDate: -1 }).lean(),
    ]);

  return {
    exportedAt: new Date().toISOString(),
    module: 'cs_mentor_founder_engine',
    profile,
    personalLifeEntries: lifeEntries,
    mentorThreads: threads,
    mentorMessages: messages,
    dayLedgers,
    studySessions,
    periodicSummaries: summaries,
  };
}

export async function deleteSensitiveData(userId, scope = 'private_only') {
  if (scope === 'private_only') {
    const [lifeDel] = await Promise.all([
      PersonalLifeEntry.deleteMany({ userId, isPrivate: true }),
      CsMentorProfile.updateOne(
        { userId },
        {
          $pull: {
            dailyCheckIns: { isPrivate: true },
            weeklyReflections: { isPrivate: true },
            targetedResponses: { isPrivate: true },
          },
        }
      ),
      CsDayLedger.updateMany(
        { userId, 'moodEnergy.isPrivate': true },
        { $set: { moodEnergy: { mood: null, energy: null, focus: null, isPrivate: false } } }
      ),
    ]);
    return { scope, deletedLifeEntries: lifeDel.deletedCount || 0 };
  }

  if (scope === 'all_life') {
    const lifeDel = await PersonalLifeEntry.deleteMany({ userId });
    await CsMentorProfile.updateOne(
      { userId },
      { $set: { dailyCheckIns: [], weeklyReflections: [], targetedResponses: [] } }
    );
    await CsDayLedger.updateMany(
      { userId },
      { $set: { personalLifeRefIds: [], moodEnergy: { mood: null, energy: null, focus: null, isPrivate: false } } }
    );
    return { scope, deletedLifeEntries: lifeDel.deletedCount || 0 };
  }

  if (scope === 'all_mentor') {
    const [lifeDel, threadDel, msgDel, profDel] = await Promise.all([
      PersonalLifeEntry.deleteMany({ userId }),
      CsMentorThread.deleteMany({ userId }),
      CsMentorMessage.deleteMany({ userId }),
      CsMentorProfile.deleteOne({ userId }),
    ]);
    return {
      scope,
      deletedLifeEntries: lifeDel.deletedCount || 0,
      deletedThreads: threadDel.deletedCount || 0,
      deletedMessages: msgDel.deletedCount || 0,
      deletedProfile: profDel.deletedCount || 0,
    };
  }

  throw ApiError.badRequest('Invalid delete scope');
}
