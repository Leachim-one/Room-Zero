import { ApiError } from '../utils/ApiError.js';
import { calculateTraineeDay } from '../utils/dates.js';
import { getUnlockedTracksForDay } from '../services/state.service.js';
import { ENGINE_CONFIG } from '../config/engine.config.js';
import { env } from '../config/env.js';

/**
 * Finds the earliest day number on which a track becomes unlocked.
 */
export const getRequiredUnlockDay = (track) => {
  if (track === 'english_spelling') return 1;
  for (const [dayStr, tracks] of Object.entries(ENGINE_CONFIG.UNLOCK_SCHEDULE)) {
    if (tracks.includes(track)) {
      return Number(dayStr);
    }
  }
  return 1;
};

/**
 * Middleware that rejects requests to locked tracks with HTTP 403.
 * Respects UNLOCK_ALL environment variable when true (permits all tracks and modules).
 *
 * @param {string | Function} trackResolver - Track name string or resolver function taking req
 */
export const requireUnlocked = (trackResolver) => {
  return (req, res, next) => {
    try {
      const isRunningTests =
        env.NODE_ENV === 'test' ||
        process.execArgv.some((a) => a.startsWith('--test')) ||
        process.argv.some((a) => a.includes('.test.js'));

      // Test mode override: when UNLOCK_ALL is active (outside unit tests), bypass
      if (env.UNLOCK_ALL === true && !isRunningTests) {
        return next();
      }

      const track =
        typeof trackResolver === 'function' ? trackResolver(req) : trackResolver;

      if (!track) {
        return next();
      }

      // Check if user has explicit bypass clearance (e.g. admin role)
      if (req.user?.role === 'admin') {
        return next();
      }

      const dayNumber = calculateTraineeDay(req.user.signupDate, req.user.timezone);
      const unlockedTracks = getUnlockedTracksForDay(dayNumber);

      if (!unlockedTracks.includes(track)) {
        const requiredDay = getRequiredUnlockDay(track);
        throw ApiError.forbidden(
          `Track '${track}' is locked. Clearance unlocks on Crucible Day ${requiredDay} (Current: Day ${dayNumber}).`
        );
      }

      next();
    } catch (error) {
      next(error);
    }
  };
};
