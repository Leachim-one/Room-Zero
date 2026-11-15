import { asyncHandler } from '../utils/asyncHandler.js';
import { resetUserAccountScope } from '../config/modules.js';
import { ApiError } from '../utils/ApiError.js';
import { User } from '../models/User.js';
import { TrackState } from '../models/TrackState.js';
import { ProgressEvent } from '../models/ProgressEvent.js';
import { MissedWord } from '../models/MissedWord.js';
import { WorkoutSession } from '../models/WorkoutSession.js';
import { CardioRun } from '../models/CardioRun.js';
import { ChessProfile } from '../models/ChessProfile.js';
import { DayLog } from '../models/DayLog.js';
import { recordProgressEvent } from '../services/progressEvents.service.js';

/**
 * POST /api/v1/account/reset
 * Resets user data scoped to the specified module or comprehensively ('everything').
 * Requires confirmation = 'RESET'.
 */
export const resetAccount = asyncHandler(async (req, res) => {
  const { scope = 'everything', confirmation } = req.body;

  if (confirmation !== 'RESET') {
    throw ApiError.badRequest('Confirmation must be exactly "RESET" to confirm data wipe');
  }

  const result = await resetUserAccountScope({
    userId: req.user._id,
    scope,
  });

  res.status(200).json({
    success: true,
    message: `Account reset completed for scope: ${scope}`,
    data: result,
  });
});

/**
 * GET /api/v1/account/export
 * Exports the authenticated user's safe profile and learning/training records as JSON.
 */
export const exportAccountData = asyncHandler(async (req, res) => {
  const userId = req.user._id;

  const [
    user,
    trackStates,
    progressEvents,
    missedWords,
    workoutSessions,
    cardioRuns,
    chessProfile,
    dayLogs,
  ] = await Promise.all([
    User.findById(userId).select('name email timezone signupDate').lean(),
    TrackState.find({ userId }).select('-_id -userId -__v').lean(),
    ProgressEvent.find({ userId }).sort({ date: -1 }).limit(5000).select('-_id -userId -__v').lean(),
    MissedWord.find({ userId }).select('-_id -userId -__v').lean(),
    WorkoutSession.find({ userId }).sort({ date: -1 }).limit(1000).select('-_id -userId -__v').lean(),
    CardioRun.find({ user: userId }).sort({ completedAt: -1 }).limit(500).select('-_id -user -__v').lean(),
    ChessProfile.findOne({ userId }).select('-_id -userId -__v').lean(),
    DayLog.find({ userId }).sort({ date: -1 }).limit(730).select('-_id -userId -__v').lean(),
  ]);

  res.status(200).json({
    success: true,
    data: {
      schemaVersion: '1.0',
      exportedAt: new Date().toISOString(),
      user: user
        ? {
            id: String(user._id),
            name: user.name,
            email: user.email,
            timezone: user.timezone,
            signupDate: user.signupDate,
          }
        : null,
      trackStates,
      progressEvents,
      missedWords,
      workoutSessions,
      cardioRuns,
      chessProfile: chessProfile || null,
      dayLogs,
    },
  });
});

/**
 * POST /api/v1/account/import
 * Imports validated portable backup records strictly scoped to the authenticated user.
 */
export const importAccountData = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const userTz = req.user.timezone || 'Africa/Lagos';
  const payload = req.body || {};

  const counts = {
    trackStates: 0,
    missedWords: 0,
    progressEvents: 0,
    dayLogs: 0,
  };

  if (Array.isArray(payload.trackStates)) {
    for (const item of payload.trackStates) {
      const { userId: _ignoredUserId, _id: _ignoredId, ...safeFields } = item;
      await TrackState.findOneAndUpdate(
        { userId, track: safeFields.track },
        { $set: { ...safeFields, userId } },
        { upsert: true, runValidators: true }
      );
      counts.trackStates += 1;
    }
  }

  if (Array.isArray(payload.missedWords)) {
    for (const item of payload.missedWords) {
      const { userId: _ignoredUserId, _id: _ignoredId, ...safeFields } = item;
      const normalizedWord = (safeFields.normalizedWord || safeFields.word || '').trim().toLowerCase();
      if (!normalizedWord) continue;
      await MissedWord.findOneAndUpdate(
        { userId, language: safeFields.language, normalizedWord },
        { $set: { ...safeFields, normalizedWord, userId } },
        { upsert: true, runValidators: true }
      );
      counts.missedWords += 1;
    }
  }

  if (Array.isArray(payload.progressEvents)) {
    for (const item of payload.progressEvents) {
      const { userId: _ignoredUserId, _id: _ignoredId, ...safeFields } = item;
      const dedupeKey = safeFields.dedupeKey || `import:${safeFields.module}:${safeFields.kind}:${safeFields.date}`;
      const resEvent = await recordProgressEvent(
        userId,
        {
          ...safeFields,
          dedupeKey,
          timezone: safeFields.timezone || userTz,
        },
        userTz
      );
      if (resEvent && !resEvent.deduped) {
        counts.progressEvents += 1;
      }
    }
  }

  if (Array.isArray(payload.dayLogs)) {
    for (const item of payload.dayLogs) {
      const { userId: _ignoredUserId, _id: _ignoredId, ...safeFields } = item;
      await DayLog.findOneAndUpdate(
        { userId, date: safeFields.date },
        { $set: { ...safeFields, userId } },
        { upsert: true, runValidators: true }
      );
      counts.dayLogs += 1;
    }
  }

  res.status(200).json({
    success: true,
    message: 'Portable backup imported successfully.',
    data: { imported: counts },
  });
});
