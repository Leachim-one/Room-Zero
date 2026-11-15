import { calculateTraineeDay } from '../utils/dates.js';
import { ENGINE_CONFIG } from '../config/engine.config.js';
import { TrackState } from '../models/TrackState.js';
import { getTodayLog } from './day.service.js';
import { getOrCreateCsTrackState } from './curriculum.service.js';
import { env } from '../config/env.js';

/**
 * Pure schedule resolver: computes list of unlocked tracks for a given day number
 * strictly based on the configured UNLOCK_SCHEDULE.
 */
export const getUnlockedTracksForDay = (dayNumber) => {
  const unlocked = new Set();
  const schedule = ENGINE_CONFIG.UNLOCK_SCHEDULE;

  Object.entries(schedule).forEach(([unlockDayStr, tracks]) => {
    const unlockDay = Number(unlockDayStr);
    if (dayNumber >= unlockDay) {
      tracks.forEach((t) => unlocked.add(t));
    }
  });

  return Array.from(unlocked);
};

/**
 * Retrieves the full system state for a user.
 * When UNLOCK_ALL is true, reports all tracks unlocked.
 */
export const getUserFullState = async (user) => {
  const dayNumber = calculateTraineeDay(user.signupDate, user.timezone);
  const scheduledTracks = getUnlockedTracksForDay(dayNumber);

  const unlockedTracks = env.UNLOCK_ALL
    ? [
        'cs',
        'maths',
        'working_memory',
        'logic',
        'processing_speed',
        'french_spelling',
        'english_spelling',
        'chess',
        'french_writing',
        'biology',
        'bodyweight',
      ]
    : scheduledTracks;

  // Ensure CS track state exists
  const csState = await getOrCreateCsTrackState(user._id);

  // Fetch all track states for user
  const trackStates = await TrackState.find({ userId: user._id });

  // Get today's log
  const todayLog = await getTodayLog(user._id, user.signupDate, user.timezone);

  return {
    dayNumber,
    timezone: user.timezone,
    unlockedTracks,
    unlockAll: Boolean(env.UNLOCK_ALL),
    csTrack: {
      currentLevelId: csState.currentLevelId,
      csQuota: csState.csQuota,
      csStreak: csState.csStreak,
      completedLevels: csState.completedLevels,
    },
    todayLog: {
      date: todayLog.date,
      closed: todayLog.closed,
      csQuota: todayLog.csQuota,
      topicsCompletedCount: todayLog.topicsCompleted.length,
      checklist: todayLog.checklist,
    },
    trackStates,
  };
};
