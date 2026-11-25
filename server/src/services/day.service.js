import { DayLog } from '../models/DayLog.js';
import { TrackState } from '../models/TrackState.js';
import { ApiError } from '../utils/ApiError.js';
import { getTodayDateString, calculateTraineeDay } from '../utils/dates.js';
import { ENGINE_CONFIG } from '../config/engine.config.js';
import { getOrCreateCsTrackState } from './curriculum.service.js';
import { createInstructorFeedback } from './instructorService.js';
import { getEffectiveDisabledFeatures, isFeatureEnabledForUser } from './featureToggleGuard.service.js';
import { getFeatureById } from '../config/featureRegistry.js';

/**
 * Pure calculation function for daily CS quota adaptation.
 * Easily unit tested without database dependencies.
 */
export const calculateQuotaAdaptation = ({ done, quota, streak }) => {
  let newQuota = quota;
  let newStreak = streak;
  let outcome = 'hold';

  if (done >= quota) {
    newStreak += 1;
    if (newStreak >= ENGINE_CONFIG.CS.STREAK_FOR_INCREASE) {
      newQuota += ENGINE_CONFIG.CS.QUOTA_INCREASE_STEP;
      newStreak = 0;
      outcome = 'quota-up';
    } else {
      outcome = 'streak-up';
    }
  } else if (done < quota / 2) {
    newQuota = Math.max(ENGINE_CONFIG.CS.MIN_DAILY_QUOTA, quota - ENGINE_CONFIG.CS.QUOTA_DECREASE_STEP);
    newStreak = 0;
    outcome = 'quota-down';
  } else {
    newStreak = 0;
    outcome = 'streak-reset';
  }

  return {
    outcome,
    previousQuota: quota,
    newQuota,
    previousStreak: streak,
    newStreak,
    topicsDone: done,
    quotaMet: done >= quota,
  };
};

/**
 * Retrieves or creates today's DayLog based on user's timezone atomically.
 */
export const getTodayLog = async (userId, userSignupDate, userTimezone) => {
  const todayStr = getTodayDateString(userTimezone);
  const dayNumber = calculateTraineeDay(userSignupDate, userTimezone);
  const trackState = await getOrCreateCsTrackState(userId);

  try {
    return await DayLog.findOneAndUpdate(
      { userId, date: todayStr },
      {
        $setOnInsert: {
          userId,
          date: todayStr,
          dayNumber,
          csQuota: trackState.csQuota,
          topicsCompleted: [],
          projectsCompleted: [],
        },
      },
      { upsert: true, new: true }
    );
  } catch (err) {
    if (err?.code === 11000) {
      const existing = await DayLog.findOne({ userId, date: todayStr });
      if (existing) return existing;
    }
    throw err;
  }
};

/**
 * Toggles a daily checklist item (bodyweight, chess, biology).
 */
export const updateChecklistItem = async ({ userId, userSignupDate, userTimezone, item, completed }) => {
  const validItems = ['bodyweight', 'chess', 'biology'];
  if (!validItems.includes(item)) {
    throw ApiError.badRequest(`Invalid checklist item: ${item}. Must be one of: ${validItems.join(', ')}`);
  }

  if (item === 'bodyweight' || item === 'chess') {
    const enabled = await isFeatureEnabledForUser(userId, item);
    if (!enabled) {
      const def = getFeatureById(item);
      throw ApiError.forbidden(`${def?.label || item} is turned off. Turn it on in Settings.`, {
        code: 'feature_disabled',
        details: { featureId: item },
      });
    }
  }

  const dayLog = await getTodayLog(userId, userSignupDate, userTimezone);
  dayLog.checklist[item] = Boolean(completed);
  await dayLog.save();

  return dayLog;
};

/**
 * Closes the day for the user, runs the quota debrief, updates CS streak and quota,
 * and triggers Instructor AI debrief.
 */
export const closeDaySession = async ({ userId, userSignupDate, userTimezone }) => {
  const dayLog = await getTodayLog(userId, userSignupDate, userTimezone);

  if (dayLog.closed) {
    throw ApiError.badRequest('Today has already been officially closed.');
  }

  const trackState = await getOrCreateCsTrackState(userId);
  const topicsDone = dayLog.topicsCompleted.length;

  const adaptation = calculateQuotaAdaptation({
    done: topicsDone,
    quota: trackState.csQuota,
    streak: trackState.csStreak,
  });

  // Apply adaptations to TrackState
  trackState.csQuota = adaptation.newQuota;
  trackState.csStreak = adaptation.newStreak;
  await trackState.save();

  // Finalize DayLog
  dayLog.closed = true;
  dayLog.closedAt = new Date();
  dayLog.csQuotaMet = adaptation.quotaMet;
  dayLog.debriefSummary = adaptation;
  await dayLog.save();

  // Trigger Instructor AI Debrief
  let instructors = null;
  try {
    const disabledFeatureIds = await getEffectiveDisabledFeatures(userId);
    const feedbackDoc = await createInstructorFeedback({
      userId,
      trigger: 'day_close',
      track: 'cs',
      facts: {
        trigger: 'day_close',
        quotaMet: adaptation.quotaMet,
        topicsDone,
        previousQuota: adaptation.previousQuota,
        newQuota: adaptation.newQuota,
        previousStreak: adaptation.previousStreak,
        newStreak: adaptation.newStreak,
        dayNumber: dayLog.dayNumber,
        disabledFeatureIds,
      },
    });

    instructors = {
      mentor: feedbackDoc.mentor,
      drill: feedbackDoc.drill,
      isFallback: feedbackDoc.isFallback,
    };
  } catch (err) {
    console.warn('Failed to generate instructor feedback on day close:', err);
  }

  return {
    dayLog,
    adaptation,
    instructors,
  };
};
