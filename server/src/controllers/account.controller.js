import { asyncHandler } from '../utils/asyncHandler.js';
import { env } from '../config/env.js';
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
import { CsMentorProfile } from '../models/CsMentorProfile.js';
import { CsStageProgress } from '../models/CsStageProgress.js';
import { CsPlanVersion } from '../models/CsPlanVersion.js';
import { CsStudySession } from '../models/CsStudySession.js';
import { CsMoneyLogEntry } from '../models/CsMoneyLogEntry.js';
import { CsFailedTestLog } from '../models/CsFailedTestLog.js';
import { CsRevisionTask } from '../models/CsRevisionTask.js';
import { CsConceptMastery } from '../models/CsConceptMastery.js';
import { CsPortfolioReview } from '../models/CsPortfolioReview.js';
import { CsFriendNote } from '../models/CsFriendNote.js';
import { CsNudge } from '../models/CsNudge.js';
import { UserFeaturePreference } from '../models/UserFeaturePreference.js';
import { CalendarEvent } from '../models/CalendarEvent.js';
import { CalendarSubscription } from '../models/CalendarSubscription.js';
import { recordProgressEvent } from '../services/progressEvents.service.js';

/**
 * POST /api/v1/account/reset
 * Resets user data scoped to the specified module or comprehensively ('everything').
 * Requires confirmation = 'RESET'.
 */
export const resetAccount = asyncHandler(async (req, res) => {
  const { scope = 'everything', confirmation, resetSettings = false } = req.body;

  if (confirmation !== 'RESET') {
    throw ApiError.badRequest('Confirmation must be exactly "RESET" to confirm data wipe');
  }

  const result = await resetUserAccountScope({
    userId: req.user._id,
    scope,
    resetSettings: Boolean(resetSettings),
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
    csMentorProfile,
    csStageProgress,
    csPlanVersions,
    csStudySessions,
    csMoneyLogs,
    csFailedTests,
    csRevisionTasks,
    csConceptMastery,
    csPortfolioReviews,
    csFriendNotes,
  ] = await Promise.all([
    User.findById(userId).select('name email timezone signupDate').lean(),
    TrackState.find({ userId }).select('-_id -userId -__v').lean(),
    ProgressEvent.find({ userId }).sort({ date: -1 }).limit(5000).select('-_id -userId -__v').lean(),
    MissedWord.find({ userId }).select('-_id -userId -__v').lean(),
    WorkoutSession.find({ userId }).sort({ date: -1 }).limit(1000).select('-_id -userId -__v').lean(),
    CardioRun.find({ user: userId }).sort({ completedAt: -1 }).limit(500).select('-_id -user -__v').lean(),
    ChessProfile.findOne({ userId }).select('-_id -userId -__v').lean(),
    DayLog.find({ userId }).sort({ date: -1 }).limit(730).select('-_id -userId -__v').lean(),
    CsMentorProfile.findOne({ userId }).select('-_id -userId -__v -githubIntegration.encryptedToken').lean(),
    CsStageProgress.find({ userId }).sort({ order: 1 }).select('-_id -userId -__v').lean(),
    CsPlanVersion.find({ userId }).sort({ version: -1 }).limit(20).select('-_id -userId -__v').lean(),
    CsStudySession.find({ userId }).sort({ startAt: -1 }).limit(500).select('-_id -userId -__v').lean(),
    CsMoneyLogEntry.find({ userId }).sort({ date: -1 }).limit(500).select('-_id -userId -__v').lean(),
    CsFailedTestLog.find({ userId }).sort({ createdAt: -1 }).limit(100).select('-_id -userId -__v').lean(),
    CsRevisionTask.find({ userId }).sort({ createdAt: -1 }).limit(100).select('-_id -userId -__v').lean(),
    CsConceptMastery.find({ userId }).select('-_id -userId -__v').lean(),
    CsPortfolioReview.find({ userId }).sort({ createdAt: -1 }).limit(100).select('-_id -userId -__v').lean(),
    CsFriendNote.find({ userId }).sort({ createdAt: -1 }).limit(100).select('-_id -userId -__v').lean(),
  ]);
  const csNudges = await CsNudge.find({ userId })
    .sort({ createdAt: -1 })
    .limit(100)
    .select('-_id -userId -__v')
    .lean();
  const featurePreferences = await UserFeaturePreference.findOne({ userId })
    .select('-_id -userId -__v')
    .lean();
  const [calendarEvents, calendarSubscription] = await Promise.all([
    CalendarEvent.find({ userId }).sort({ date: 1 }).select('-_id -userId -__v').lean(),
    CalendarSubscription.findOne({ userId }).select('-_id -userId -__v').lean(),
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
      featurePreferences: featurePreferences || null,
      calendarEvents,
      calendarSubscription: calendarSubscription || null,
      csMentor: {
        profile: csMentorProfile || null,
        stageProgress: csStageProgress,
        planVersions: csPlanVersions,
        studySessions: csStudySessions,
        moneyLogs: csMoneyLogs,
        failedTests: csFailedTests,
        revisionTasks: csRevisionTasks,
        conceptMastery: csConceptMastery,
        portfolioReviews: csPortfolioReviews,
        friendNotes: csFriendNotes,
        nudges: csNudges,
      },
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

function buildResolvedHomeLocation(user) {
  const hl = user?.homeLocation || {};
  const city = String(hl.city || '').trim();
  const lat = typeof hl.lat === 'number' ? hl.lat : null;
  const lng = typeof hl.lng === 'number' ? hl.lng : null;
  const tz = String(hl.timezone || '').trim();
  return {
    city: city || 'Lagos',
    lat: lat !== null ? lat : 6.435,
    lng: lng !== null ? lng : 3.448,
    timezone: tz || user?.timezone || env.DEFAULT_TZ || 'Africa/Porto-Novo',
    isCustom: Boolean(city || lat !== null || lng !== null || tz),
  };
}

/**
 * GET /api/v1/account/home-location
 */
export const getHomeLocation = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('timezone homeLocation').lean();
  res.status(200).json({
    success: true,
    data: {
      homeLocation: buildResolvedHomeLocation(user),
    },
  });
});

/**
 * PUT /api/v1/account/home-location
 */
export const updateHomeLocation = asyncHandler(async (req, res) => {
  const { city, lat, lng, timezone } = req.body || {};
  const updates = {};
  if (city !== undefined) updates['homeLocation.city'] = String(city || '').trim();
  if (lat !== undefined) updates['homeLocation.lat'] = lat === null ? null : Number(lat);
  if (lng !== undefined) updates['homeLocation.lng'] = lng === null ? null : Number(lng);
  if (timezone !== undefined) {
    const cleanTz = String(timezone || '').trim();
    updates['homeLocation.timezone'] = cleanTz;
    if (cleanTz) {
      updates.timezone = cleanTz;
    }
  }

  const updated = await User.findByIdAndUpdate(
    req.user._id,
    { $set: updates },
    { new: true, runValidators: true }
  )
    .select('timezone homeLocation')
    .lean();

  res.status(200).json({
    success: true,
    message: 'Home location updated.',
    data: {
      homeLocation: buildResolvedHomeLocation(updated),
    },
  });
});
