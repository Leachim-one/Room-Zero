import { ApiError } from '../utils/ApiError.js';
import { calculateTraineeDay } from '../utils/dates.js';
import { getUnlockedTracksForDay } from '../services/state.service.js';
import { ENGINE_CONFIG } from '../config/engine.config.js';

/**
 * Finds the earliest day number on which a track becomes unlocked.
 */
export const getRequiredUnlockDay = (track) => {
  for (const [dayStr, tracks] of Object.entries(ENGINE_CONFIG.UNLOCK_SCHEDULE)) {
    if (tracks.includes(track)) {
      return Number(dayStr);
    }
  }
  return 1;
};

/**
 * Middleware that rejects requests to locked tracks with HTTP 403.
 *
 * @param {string | Function} trackResolver - Track name string or resolver function taking req
 */
export const requireUnlocked = (trackResolver) => {
  return (req, res, next) => {
    try {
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
