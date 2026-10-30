import { CurriculumLevel } from '../models/CurriculumLevel.js';
import { Progress } from '../models/Progress.js';
import { TrackState } from '../models/TrackState.js';
import { DayLog } from '../models/DayLog.js';
import { ApiError } from '../utils/ApiError.js';
import { getTodayDateString, calculateTraineeDay } from '../utils/dates.js';
import { ENGINE_CONFIG } from '../config/engine.config.js';

/**
 * Ensures a CS TrackState document exists for the user.
 */
export const getOrCreateCsTrackState = async (userId) => {
  let trackState = await TrackState.findOne({ userId, track: 'cs' });

  if (!trackState) {
    trackState = await TrackState.create({
      userId,
      track: 'cs',
      level: 1,
      currentLevelId: 'l0',
      timeScale: 1.0,
      csQuota: ENGINE_CONFIG.CS.INITIAL_DAILY_QUOTA,
      csStreak: 0,
      completedLevels: [],
      unlocked: true, // CS is unlocked from Day 1
    });
  }

  return trackState;
};

/**
 * Retrieves the current CS level, all level summaries, user's progress map,
 * and today's quota performance.
 */
export const getCurrentCurriculumState = async (userId, userTimezone) => {
  const trackState = await getOrCreateCsTrackState(userId);

  // Fetch all curriculum levels sorted by defined order
  const allLevels = await CurriculumLevel.find({ track: 'cs' }).sort({ order: 1 });

  if (!allLevels.length) {
    throw ApiError.notFound('No curriculum data found. Please run seedCurriculum.');
  }

  // Find the user's active level; default to first level if not found
  let currentLevel = allLevels.find((lvl) => lvl.levelId === trackState.currentLevelId);
  if (!currentLevel) {
    currentLevel = allLevels[0];
    trackState.currentLevelId = currentLevel.levelId;
    await trackState.save();
  }

  // Fetch all completed progress items for this user
  const progressRecords = await Progress.find({
    userId,
    completed: true,
  });

  const completedItemMap = {};
  progressRecords.forEach((p) => {
    completedItemMap[p.itemId] = {
      completed: true,
      completedAt: p.completedAt,
      completedDate: p.completedDate,
      levelId: p.levelId,
    };
  });

  // Calculate today's topics completed for CS quota
  const todayStr = getTodayDateString(userTimezone);
  const topicsDoneToday = progressRecords.filter(
    (p) => p.itemType === 'topic' && p.completedDate === todayStr
  ).length;

  // Build high-level map of all levels with status
  const levelsOverview = allLevels.map((lvl) => {
    const isCompleted = trackState.completedLevels.includes(lvl.levelId);
    const isCurrent = lvl.levelId === trackState.currentLevelId;

    const totalTopics = lvl.topics.length;
    const completedTopics = lvl.topics.filter((t) => completedItemMap[t.id]).length;
    const totalProjects = lvl.projects.length;
    const completedProjects = lvl.projects.filter((p) => completedItemMap[p.id]).length;

    return {
      levelId: lvl.levelId,
      num: lvl.num,
      order: lvl.order,
      phase: lvl.phase,
      title: lvl.title,
      tagline: lvl.tagline,
      priority: lvl.priority,
      hours: lvl.hours,
      totalTopics,
      completedTopics,
      totalProjects,
      completedProjects,
      isCompleted,
      isCurrent,
    };
  });

  return {
    currentLevel,
    completedItemMap,
    levelsOverview,
    quota: {
      dailyQuota: trackState.csQuota,
      csStreak: trackState.csStreak,
      topicsDoneToday,
    },
  };
};

/**
 * Toggles a topic or project completion status, updating Progress, DayLog,
 * and checking if the entire level is completed to advance to the next level.
 */
export const toggleProgress = async ({
  userId,
  itemId,
  itemType,
  levelId,
  completed,
  userTimezone,
  userSignupDate,
}) => {
  const todayStr = getTodayDateString(userTimezone);

  // 1. Upsert the progress record
  const progress = await Progress.findOneAndUpdate(
    { userId, itemId },
    {
      $set: {
        userId,
        itemId,
        itemType,
        levelId,
        completed: Boolean(completed),
        completedAt: completed ? new Date() : null,
        completedDate: completed ? todayStr : null,
      },
    },
    { upsert: true, new: true }
  );

  // 2. Synchronize with today's DayLog
  const dayNumber = calculateTraineeDay(userSignupDate, userTimezone);
  let dayLog = await DayLog.findOne({ userId, date: todayStr });
  if (!dayLog) {
    const trackState = await getOrCreateCsTrackState(userId);
    dayLog = await DayLog.create({
      userId,
      date: todayStr,
      dayNumber,
      csQuota: trackState.csQuota,
      topicsCompleted: [],
      projectsCompleted: [],
    });
  }

  if (itemType === 'topic') {
    if (completed) {
      if (!dayLog.topicsCompleted.includes(itemId)) {
        dayLog.topicsCompleted.push(itemId);
      }
    } else {
      dayLog.topicsCompleted = dayLog.topicsCompleted.filter((id) => id !== itemId);
    }
  } else if (itemType === 'project') {
    if (completed) {
      if (!dayLog.projectsCompleted.includes(itemId)) {
        dayLog.projectsCompleted.push(itemId);
      }
    } else {
      dayLog.projectsCompleted = dayLog.projectsCompleted.filter((id) => id !== itemId);
    }
  }

  await dayLog.save();

  // 3. Check if current level is now fully completed
  const levelDoc = await CurriculumLevel.findOne({ levelId });
  let levelCompleted = false;
  let nextLevelId = null;

  if (levelDoc) {
    const allTopicIds = levelDoc.topics.map((t) => t.id);
    const allProjectIds = levelDoc.projects.map((p) => p.id);
    const allItemIds = [...allTopicIds, ...allProjectIds];

    const completedCount = await Progress.countDocuments({
      userId,
      itemId: { $in: allItemIds },
      completed: true,
    });

    if (completedCount === allItemIds.length && allItemIds.length > 0) {
      levelCompleted = true;
      const trackState = await getOrCreateCsTrackState(userId);

      if (!trackState.completedLevels.includes(levelId)) {
        trackState.completedLevels.push(levelId);
      }

      // Find next level in sequential order
      const allLevels = await CurriculumLevel.find({ track: 'cs' }).sort({ order: 1 });
      const currentIdx = allLevels.findIndex((l) => l.levelId === levelId);

      if (currentIdx !== -1 && currentIdx + 1 < allLevels.length) {
        nextLevelId = allLevels[currentIdx + 1].levelId;
        trackState.currentLevelId = nextLevelId;
      }

      await trackState.save();
    }
  }

  return {
    progress,
    levelCompleted,
    nextLevelId,
  };
};
