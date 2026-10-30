import { calculateTraineeDay } from '../utils/dates.js';
import { ENGINE_CONFIG } from '../config/engine.config.js';
import { TrackState } from '../models/TrackState.js';
import { getTodayLog } from './day.service.js';
import { getOrCreateCsTrackState } from './curriculum.service.js';

/**
 * Computes list of currently unlocked tracks for a given trainee day number.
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
 */
export const getUserFullState = async (user) => {
  const dayNumber = calculateTraineeDay(user.signupDate, user.timezone);
  const unlockedTracks = getUnlockedTracksForDay(dayNumber);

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
