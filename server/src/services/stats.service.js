import { TrackState } from '../models/TrackState.js';
import { Attempt } from '../models/Attempt.js';
import { Progress } from '../models/Progress.js';
import { DayLog } from '../models/DayLog.js';
import { calculateTraineeDay } from '../utils/dates.js';
import { calculatePressureIndex, calculateTimePressure } from './adaptiveEngine.js';
import { getUnlockedTracksForDay } from './state.service.js';
import { getIgboTelemetry } from './igbo.service.js';
import { getBodyweightAnalytics } from './bodyweight.service.js';
import { getChessStats } from './chess.service.js';
import { ChessGame } from '../models/ChessGame.js';
import { ENGINE_CONFIG } from '../config/engine.config.js';
import { getEffectiveDisabledFeatures } from './featureToggleGuard.service.js';
import {
  getDisabledStatsTracks,
  getFeatureIdForStatsTrack,
} from '../config/featureRegistry.js';

/**
 * Aggregates complete analytics, cognitive pressure metrics,
 * track progression, and daily habit consistency for the user.
 */
export const getUserStats = async ({ userId, userSignupDate, userTimezone }) => {
  const dayNumber = calculateTraineeDay(userSignupDate, userTimezone);
  const unlockedTrackNames = getUnlockedTracksForDay(dayNumber);
  const effectiveDisabled = await getEffectiveDisabledFeatures(userId);
  const disabledSet = new Set(effectiveDisabled);
  const disabledTracks = new Set(getDisabledStatsTracks(effectiveDisabled));

  // 1. Fetch all track states
  const trackStates = await TrackState.find({ userId });
  const trackStatesMap = {};
  for (const ts of trackStates) {
    trackStatesMap[ts.track] = ts;
  }

  // Ensure CS track state exists for quota calculation
  const csState = trackStatesMap.cs || {
    level: 1,
    currentLevelId: 'l0',
    csQuota: ENGINE_CONFIG.CS.INITIAL_DAILY_QUOTA,
    csStreak: 0,
    completedLevels: [],
  };

  // Compile levels dictionary for pressure index calculation (excluding disabled tracks)
  const trackLevels = {};
  const rawTracksList = ['cs', 'maths', 'french_spelling', 'french_writing'];
  if (trackStatesMap.english_spelling) {
    rawTracksList.push('english_spelling');
  }
  const tracksList = rawTracksList.filter((trackName) => !disabledTracks.has(trackName));
  for (const trackName of tracksList) {
    trackLevels[trackName] = trackStatesMap[trackName]?.level || 1;
  }

  const pressureIndex = calculatePressureIndex(trackLevels, csState.csQuota);

  // 2. Aggregate Attempt statistics per track
  const attemptsAggregation = await Attempt.aggregate([
    { $match: { userId, status: 'completed' } },
    {
      $group: {
        _id: '$track',
        totalAttempts: { $sum: 1 },
        avgAccuracy: { $avg: '$accuracy' },
        avgElapsedMs: { $avg: '$serverElapsedMs' },
        upCount: {
          $sum: { $cond: [{ $eq: ['$outcome', 'up'] }, 1, 0] },
        },
        holdTightCount: {
          $sum: { $cond: [{ $eq: ['$outcome', 'hold-tight'] }, 1, 0] },
        },
        downCount: {
          $sum: { $cond: [{ $eq: ['$outcome', 'down'] }, 1, 0] },
        },
        holdCount: {
          $sum: { $cond: [{ $eq: ['$outcome', 'hold'] }, 1, 0] },
        },
      },
    },
  ]);

  const attemptsStatsMap = {};
  for (const stat of attemptsAggregation) {
    attemptsStatsMap[stat._id] = {
      totalAttempts: stat.totalAttempts,
      avgAccuracy: Number((stat.avgAccuracy || 0).toFixed(4)),
      avgElapsedSeconds: Math.round((stat.avgElapsedMs || 0) / 1000),
      outcomes: {
        up: stat.upCount,
        holdTight: stat.holdTightCount,
        down: stat.downCount,
        hold: stat.holdCount,
      },
    };
  }

  // 3. Compile full track performance matrix
  const trackPerformance = tracksList.map((track) => {
    const ts = trackStatesMap[track];
    const isUnlocked = unlockedTrackNames.includes(track);
    const attemptStat = attemptsStatsMap[track] || {
      totalAttempts: 0,
      avgAccuracy: 0,
      avgElapsedSeconds: 0,
      outcomes: { up: 0, holdTight: 0, down: 0, hold: 0 },
    };

    const currentLevel = ts?.level || 1;
    const currentTimeScale = ts?.timeScale || 1.0;

    return {
      track,
      isUnlocked,
      level: currentLevel,
      timeScale: currentTimeScale,
      timePressurePct: calculateTimePressure(currentTimeScale),
      totalAttempts: attemptStat.totalAttempts,
      avgAccuracyPct: Math.round(attemptStat.avgAccuracy * 100),
      avgElapsedSeconds: attemptStat.avgElapsedSeconds,
      outcomes: attemptStat.outcomes,
    };
  });

  // 4. CS Track Velocity
  const totalTopicsCompleted = await Progress.countDocuments({
    userId,
    itemType: 'topic',
    completed: true,
  });

  const totalProjectsCompleted = await Progress.countDocuments({
    userId,
    itemType: 'project',
    completed: true,
  });

  const csVelocity = {
    currentLevelId: csState.currentLevelId || 'l0',
    completedLevelsCount: (csState.completedLevels || []).length,
    completedLevels: csState.completedLevels || [],
    totalTopicsCompleted,
    totalProjectsCompleted,
    dailyQuota: csState.csQuota,
    streak: csState.csStreak,
  };

  // 5. Checklist & Habit Consistency (Last 30 days)
  const dayLogs = await DayLog.find({ userId })
    .sort({ date: -1 })
    .limit(30);

  const totalDaysLogged = dayLogs.length;

  let bodyweightDone = 0;
  let chessDone = 0;
  let biologyDone = 0;
  let closedDaysCount = 0;
  let quotaMetDaysCount = 0;

  for (const log of dayLogs) {
    if (log.checklist?.bodyweight) bodyweightDone++;
    if (log.checklist?.chess) chessDone++;
    if (log.checklist?.biology) biologyDone++;
    if (log.closed) closedDaysCount++;
    if (log.csQuotaMet) quotaMetDaysCount++;
  }

  const checklistConsistency = {
    totalDaysRecorded: totalDaysLogged,
    closedDaysCount,
    quotaMetDaysCount,
    habits: {
      bodyweight: {
        completedCount: bodyweightDone,
        completionRatePct: totalDaysLogged ? Math.round((bodyweightDone / totalDaysLogged) * 100) : 0,
        isUnlocked: unlockedTrackNames.includes('bodyweight'),
      },
      chess: {
        completedCount: chessDone,
        completionRatePct: totalDaysLogged ? Math.round((chessDone / totalDaysLogged) * 100) : 0,
        isUnlocked: unlockedTrackNames.includes('chess'),
      },
      biology: {
        completedCount: biologyDone,
        completionRatePct: totalDaysLogged ? Math.round((biologyDone / totalDaysLogged) * 100) : 0,
        isUnlocked: unlockedTrackNames.includes('biology'),
      },
    },
    recentDays: dayLogs.slice(0, 14).map((d) => ({
      date: d.date,
      dayNumber: d.dayNumber,
      csQuota: d.csQuota,
      topicsDone: d.topicsCompleted?.length || 0,
      csQuotaMet: d.csQuotaMet,
      closed: d.closed,
      checklist: {
        bodyweight: Boolean(d.checklist?.bodyweight),
        chess: Boolean(d.checklist?.chess),
        biology: Boolean(d.checklist?.biology),
      },
    })),
  };

  // 6. Recent Global Activity Log (Last 12 attempts across enabled tracks)
  const recentAttemptsRaw = await Attempt.find({ userId, status: 'completed' })
    .sort({ submittedAt: -1, createdAt: -1 })
    .limit(40)
    .select('track level newLevel accuracy outcome serverElapsedMs submittedAt createdAt');

  const formattedRecentAttempts = recentAttemptsRaw
    .filter((a) => {
      const featId = getFeatureIdForStatsTrack(a.track);
      return !featId || !disabledSet.has(featId);
    })
    .slice(0, 12)
    .map((a) => ({
      id: a._id,
      track: a.track,
      level: a.level,
      newLevel: a.newLevel,
      accuracyPct: Math.round((a.accuracy || 0) * 100),
      outcome: a.outcome,
      durationSeconds: Math.round((a.serverElapsedMs || 0) / 1000),
      timestamp: a.submittedAt || a.createdAt,
    }));

  // Overall totals across enabled tracks
  const enabledAttemptFilter =
    disabledTracks.size > 0 ? { track: { $nin: Array.from(disabledTracks) } } : {};
  const totalSessionsCompleted = await Attempt.countDocuments({
    userId,
    status: 'completed',
    ...enabledAttemptFilter,
  });

  // 7. French Error Patterns Aggregation
  const frenchTracksEnabled = [];
  if (!disabledSet.has('languages.french')) frenchTracksEnabled.push('french_spelling');
  if (!disabledSet.has('languages.write')) frenchTracksEnabled.push('french_writing');

  const frenchAttempts =
    frenchTracksEnabled.length > 0
      ? await Attempt.find({
          userId,
          track: { $in: frenchTracksEnabled },
          status: 'completed',
        }).select('errorPatterns')
      : [];

  const frenchErrorPatterns = {
    accents: 0,
    agreement: 0,
    verb_forms: 0,
    spelling: 0,
    double_letter: 0,
    silent_letter: 0,
  };

  let totalFrenchErrors = 0;
  for (const fa of frenchAttempts) {
    if (fa.errorPatterns) {
      frenchErrorPatterns.accents += fa.errorPatterns.accents || 0;
      frenchErrorPatterns.agreement += fa.errorPatterns.agreement || 0;
      frenchErrorPatterns.verb_forms += fa.errorPatterns.verb_forms || 0;
      frenchErrorPatterns.spelling += fa.errorPatterns.spelling || 0;
      frenchErrorPatterns.double_letter += fa.errorPatterns.double_letter || 0;
      frenchErrorPatterns.silent_letter += fa.errorPatterns.silent_letter || 0;
    }
  }

  totalFrenchErrors = Object.values(frenchErrorPatterns).reduce((a, b) => a + b, 0);

  // 8. Igbo Speaking Telemetry
  let igboTelemetry = {
    minutesSpoken: 0,
    phrasesMastered: 0,
    streak: 0,
    itemsDueForReview: 0,
    totalPracticedItems: 0,
  };

  if (!disabledSet.has('languages.igbo')) {
    try {
      igboTelemetry = await getIgboTelemetry(userId);
    } catch (err) {
      console.warn('Failed to aggregate Igbo telemetry for stats:', err.message);
    }
  }

  // 9. Body Forge Analytics
  let bwAnalytics = {
    totalSessionsCompleted: 0,
    streak: 0,
    totalRepsAllTime: 0,
    personalRecords: [],
    muscleVolume: {},
  };

  if (!disabledSet.has('bodyweight')) {
    try {
      bwAnalytics = await getBodyweightAnalytics({ userId, userTimezone });
    } catch (err) {
      console.warn('Failed to aggregate Body Forge analytics for stats:', err.message);
    }
  }

  let chessAnalytics = null;
  let ratingHistory = [];
  if (!disabledSet.has('chess')) {
    try {
      chessAnalytics = await getChessStats(userId);
      const ratedGames = await ChessGame.find({
        userId,
        category: { $in: ['bullet', 'blitz', 'rapid'] },
      })
        .sort({ createdAt: 1 })
        .limit(50)
        .select('userEloBefore userEloAfter eloChange category createdAt result');

      ratingHistory = ratedGames.map((g) => ({
        date: g.createdAt,
        rating: g.userEloAfter ?? 400,
        before: g.userEloBefore ?? 400,
        change: g.eloChange ?? 0,
        category: g.category || 'rapid',
        result: g.result,
      }));
    } catch (err) {
      console.warn('Failed to aggregate Chess Lab analytics for stats:', err.message);
    }
  }

  const defaultCat = { rating: 400, rd: 350, gamesPlayed: 0, wins: 0, losses: 0, draws: 0, bestRating: 400 };

  const safeChessAnalytics = {
    profile: {
      rating: chessAnalytics?.profile?.rating ?? 400,
      rd: chessAnalytics?.profile?.rd ?? 350,
      isProvisional: chessAnalytics?.profile?.isProvisional ?? true,
      bestRating: chessAnalytics?.profile?.bestRating ?? 400,
      gamesPlayed: chessAnalytics?.profile?.gamesPlayed ?? 0,
      wins: chessAnalytics?.profile?.wins ?? 0,
      losses: chessAnalytics?.profile?.losses ?? 0,
      draws: chessAnalytics?.profile?.draws ?? 0,
      winRate: chessAnalytics?.profile?.winRate ?? 0,
      currentStreak: chessAnalytics?.profile?.currentStreak ?? 0,
      lastPlayedAt: chessAnalytics?.profile?.lastPlayedAt ?? null,
      bullet: chessAnalytics?.profile?.bullet ?? { ...defaultCat },
      blitz: chessAnalytics?.profile?.blitz ?? { ...defaultCat },
      rapid: chessAnalytics?.profile?.rapid ?? { ...defaultCat },
      puzzleRating: chessAnalytics?.profile?.puzzleRating ?? 400,
      bestPuzzleRating: chessAnalytics?.profile?.bestPuzzleRating ?? 400,
      puzzleStreak: chessAnalytics?.profile?.puzzleStreak ?? 0,
      bestPuzzleStreak: chessAnalytics?.profile?.bestPuzzleStreak ?? 0,
      puzzlesSolved: chessAnalytics?.profile?.puzzlesSolved ?? 0,
      completedLessonsCount: chessAnalytics?.profile?.completedLessonsCount ?? 0,
      masteredLessonsCount: chessAnalytics?.profile?.masteredLessonsCount ?? 0,
    },
    recentGames: Array.isArray(chessAnalytics?.recentGames) ? chessAnalytics.recentGames : [],
    ratingHistory,
  };

  const safeBwAnalytics = {
    totalSessionsCompleted: bwAnalytics?.totalSessionsCompleted ?? 0,
    streak: bwAnalytics?.streak ?? 0,
    totalRepsAllTime: bwAnalytics?.totalRepsAllTime ?? 0,
    personalRecords: Array.isArray(bwAnalytics?.personalRecords) ? bwAnalytics.personalRecords : [],
    muscleVolume: bwAnalytics?.muscleVolume || {},
    cardioThisWeekKm: bwAnalytics?.cardioThisWeekKm ?? 0,
    cardioThisWeekMeters: bwAnalytics?.cardioThisWeekMeters ?? 0,
  };

  return {
    disabledFeatureIds: effectiveDisabled,
    crucibleMetrics: {
      dayNumber: Math.max(1, dayNumber || 1),
      pressureIndex: Number(pressureIndex) || 0,
      totalSessionsCompleted: Number(totalSessionsCompleted) || 0,
      totalDaysLogged: Number(totalDaysLogged) || 0,
      activeTracksCount: (unlockedTrackNames || []).filter((t) => !disabledTracks.has(t)).length,
    },
    trackPerformance,
    languages: disabledSet.has('languages')
      ? null
      : {
          french:
            disabledSet.has('languages.french') && disabledSet.has('languages.write')
              ? null
              : {
                  errorPatterns: frenchErrorPatterns,
                  totalErrors: totalFrenchErrors,
                },
          igbo: disabledSet.has('languages.igbo') ? null : igboTelemetry,
        },
    bodyweight: disabledSet.has('bodyweight') ? null : safeBwAnalytics,
    chess: disabledSet.has('chess') ? null : safeChessAnalytics,
    csVelocity,
    checklistConsistency,
    recentActivity: formattedRecentAttempts,
  };
};
