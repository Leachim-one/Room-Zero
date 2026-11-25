import { CurriculumLevel } from '../models/CurriculumLevel.js';
import { CsCurriculumOverride } from '../models/CsCurriculumOverride.js';
import { Progress } from '../models/Progress.js';
import { TrackState } from '../models/TrackState.js';
import { DayLog } from '../models/DayLog.js';
import { ApiError } from '../utils/ApiError.js';
import { getTodayDateString, calculateTraineeDay } from '../utils/dates.js';
import { ENGINE_CONFIG } from '../config/engine.config.js';
import { CORE_PATH_ORDER } from '../seeds/seedCurriculum.js';
import { addDaysToLocalDate } from './csClock.service.js';
import { getCachedCurriculumLevels } from './csStageCatalog.service.js';
import { syncTopicToggleToStageProgress } from './csStageEngine.service.js';

const inFlightCurrState = new Map();

/**
 * Ensures a CS TrackState document exists for the user safely under concurrent requests.
 */
export const getOrCreateCsTrackState = async (userId) => {
  try {
    return await TrackState.findOneAndUpdate(
      { userId, track: 'cs' },
      {
        $setOnInsert: {
          userId,
          track: 'cs',
          level: 1,
          currentLevelId: 'l0',
          timeScale: 1.0,
          csQuota: ENGINE_CONFIG.CS.INITIAL_DAILY_QUOTA,
          csStreak: 0,
          completedLevels: [],
          unlocked: true,
        },
      },
      { upsert: true, new: true }
    );
  } catch (err) {
    if (err?.code === 11000) {
      const existing = await TrackState.findOne({ userId, track: 'cs' });
      if (existing) return existing;
    }
    throw err;
  }
};

/**
 * Retrieves the full curriculum state, current level (first incomplete core level),
 * all level overviews, completedItemMap, Today's Mission, and Pace Insights.
 */
export const getCurrentCurriculumState = async (userId, userTimezone) => {
  const dedupeKey = `${String(userId)}:${userTimezone || ''}`;
  if (inFlightCurrState.has(dedupeKey)) {
    return inFlightCurrState.get(dedupeKey);
  }

  const task = (async () => {
    const [trackState, rawLevels, overrideDoc, progressRecords] = await Promise.all([
      getOrCreateCsTrackState(userId),
      getCachedCurriculumLevels(),
      CsCurriculumOverride.findOne({ userId }).lean(),
      Progress.find({ userId }).lean(),
    ]);

    if (!rawLevels.length) {
      throw ApiError.notFound('No curriculum data found. Please run seedCurriculum.');
    }

    const removedSet = new Set(overrideDoc?.removedTopicIds || []);
    const orderMap = overrideDoc?.levelOrderOverrides || {};
    const noteMap = overrideDoc?.levelNoteOverrides || {};

    const allLevels = rawLevels
      .map((lvl) => {
        const addedTopicsForLvl = (overrideDoc?.addedTopics || [])
          .filter((t) => t.levelId === lvl.levelId)
          .map((t) => ({ id: t.id, text: t.text, tags: t.tags || ['mentor-adopted'] }));
        const addedProjectsForLvl = (overrideDoc?.addedProjects || [])
          .filter((p) => p.levelId === lvl.levelId);

        const mergedTopics = [
          ...(lvl.topics || []).filter((t) => !removedSet.has(t.id)),
          ...addedTopicsForLvl,
        ];
        const mergedProjects = [...(lvl.projects || []), ...addedProjectsForLvl];

        return {
          ...lvl,
          order: orderMap[lvl.levelId] !== undefined ? Number(orderMap[lvl.levelId]) : lvl.order,
          employTip: noteMap[lvl.levelId] || lvl.employTip,
          topics: mergedTopics,
          projects: mergedProjects,
        };
      })
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

    const completedItemMap = {};
  progressRecords.forEach((p) => {
    completedItemMap[p.itemId] = {
      completed: p.completed,
      completedAt: p.completedAt,
      completedDate: p.completedDate,
      levelId: p.levelId,
      itemType: p.itemType,
      hintsUsed: p.hintsUsed || 0,
    };
  });

  // Today's topics done for CS quota
  const todayStr = getTodayDateString(userTimezone);
  const topicsDoneToday = progressRecords.filter(
    (p) => p.completed && p.itemType === 'topic' && p.completedDate === todayStr
  ).length;

  // Determine which levels are fully completed
  const completedLevelIds = new Set();
  allLevels.forEach((lvl) => {
    const allTopicIds = (lvl.topics || []).map((t) => t.id);
    const allProjectIds = (lvl.projects || []).map((p) => p.id);
    const allItemIds = [...allTopicIds, ...allProjectIds];

    if (allItemIds.length > 0) {
      const allDone = allItemIds.every((id) => completedItemMap[id]?.completed);
      if (allDone) {
        completedLevelIds.add(lvl.levelId);
      }
    }
  });

  // Core Path: first 10 levels
  // "The current level is the first incomplete core level, and I can open any level."
  const coreLevels = allLevels.filter((lvl) => CORE_PATH_ORDER.includes(lvl.levelId));
  let currentCoreLevel = coreLevels.find((lvl) => !completedLevelIds.has(lvl.levelId));

  // If all core levels are done, pick first incomplete level overall or the boss
  if (!currentCoreLevel) {
    currentCoreLevel = allLevels.find((lvl) => !completedLevelIds.has(lvl.levelId)) || allLevels[0];
  }

  // Synchronize trackState.currentLevelId
  if (trackState.currentLevelId !== currentCoreLevel.levelId) {
    trackState.currentLevelId = currentCoreLevel.levelId;
    trackState.completedLevels = Array.from(completedLevelIds);
    await trackState.save();
  }

  // Build overview of all levels
  let totalCurriculumTopics = 0;
  let totalCurriculumProjects = 0;
  let completedCurriculumTopics = 0;
  let completedCurriculumProjects = 0;

  const levelsOverview = allLevels.map((lvl) => {
    const isCompleted = completedLevelIds.has(lvl.levelId);
    const isCurrent = lvl.levelId === currentCoreLevel.levelId;

    const totalTopics = (lvl.topics || []).length;
    const completedTopics = (lvl.topics || []).filter((t) => completedItemMap[t.id]?.completed).length;

    const totalProjects = (lvl.projects || []).length;
    const completedProjects = (lvl.projects || []).filter((p) => completedItemMap[p.id]?.completed).length;

    totalCurriculumTopics += totalTopics;
    totalCurriculumProjects += totalProjects;
    completedCurriculumTopics += completedTopics;
    completedCurriculumProjects += completedProjects;

    return {
      levelId: lvl.levelId,
      num: lvl.num,
      order: lvl.order,
      phase: lvl.phase,
      track: lvl.track, // core | levelup | specialize | career | boss
      title: lvl.title,
      tagline: lvl.tagline,
      priority: lvl.priority,
      hours: lvl.hours,
      employTip: lvl.employTip,
      desc: lvl.desc,
      isBoss: Boolean(lvl.isBoss),
      totalTopics,
      completedTopics,
      totalProjects,
      completedProjects,
      isCompleted,
      isCurrent,
      topics: lvl.topics,
      projects: lvl.projects,
      resources: lvl.resources || [],
    };
  });

  // Calculate "Today's Mission"
  // "the next N unchecked topics (N = quota) from the current level, plus the next unfinished project requirement"
  const uncheckedTopicsInCurrent = (currentCoreLevel.topics || []).filter(
    (t) => !completedItemMap[t.id]?.completed
  );
  const quotaN = Math.max(1, trackState.csQuota || 2);
  const missionTopics = uncheckedTopicsInCurrent.slice(0, quotaN);

  // Next unfinished project requirement from current level
  let nextRequirement = null;
  for (const proj of currentCoreLevel.projects || []) {
    for (const req of proj.reqs || []) {
      if (!completedItemMap[req.id]?.completed) {
        nextRequirement = {
          projectId: proj.id,
          projectName: proj.name,
          requirementId: req.id,
          text: req.text,
        };
        break;
      }
    }
    if (nextRequirement) break;
  }

  const todaysMission = {
    levelId: currentCoreLevel.levelId,
    levelTitle: currentCoreLevel.title,
    topics: missionTopics,
    nextRequirement,
  };

  // Calculate Pace Insights
  // topics per day average, current streak, estimated finish date for core path
  const datesSet = new Set(
    progressRecords
      .filter((p) => p.completed && p.itemType === 'topic' && p.completedDate)
      .map((p) => p.completedDate)
  );
  const activeDaysCount = Math.max(1, datesSet.size);
  const totalTopicsEverDone = progressRecords.filter(
    (p) => p.completed && p.itemType === 'topic'
  ).length;

  const topicsPerDayAvg = Number((totalTopicsEverDone / activeDaysCount).toFixed(1));

  // Core path remaining topics
  let coreTopicsRemaining = 0;
  coreLevels.forEach((lvl) => {
    (lvl.topics || []).forEach((t) => {
      if (!completedItemMap[t.id]?.completed) {
        coreTopicsRemaining++;
      }
    });
  });

  // Estimated core finish date in user timezone (never host local timezone)
  let estimatedFinishDays = null;
  let estimatedFinishDate = null;
  if (topicsPerDayAvg > 0 && coreTopicsRemaining > 0) {
    estimatedFinishDays = Math.ceil(coreTopicsRemaining / topicsPerDayAvg);
    const targetKey = addDaysToLocalDate(todayStr, estimatedFinishDays);
    const [ty, tm, td] = targetKey.split('-').map(Number);
    estimatedFinishDate = new Date(Date.UTC(ty, tm - 1, td)).toLocaleDateString('en-US', {
      timeZone: 'UTC',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } else if (coreTopicsRemaining === 0) {
    estimatedFinishDate = 'Core Path Completed';
  }

  const paceInsights = {
    topicsPerDayAvg,
    currentStreak: trackState.csStreak,
    activeDays: activeDaysCount,
    coreTopicsRemaining,
    estimatedFinishDays,
    estimatedFinishDate,
  };

  const overallProgress = {
    totalTopics: totalCurriculumTopics,
    completedTopics: completedCurriculumTopics,
    totalProjects: totalCurriculumProjects,
    completedProjects: completedCurriculumProjects,
    totalItems: totalCurriculumTopics + totalCurriculumProjects,
    completedItems: completedCurriculumTopics + completedCurriculumProjects,
    percent: Math.round(
      ((completedCurriculumTopics + completedCurriculumProjects) /
        Math.max(1, totalCurriculumTopics + totalCurriculumProjects)) *
        100
    ),
  };

    return {
      currentLevel: currentCoreLevel,
      completedItemMap,
      levelsOverview,
      quota: {
        dailyQuota: trackState.csQuota,
        csStreak: trackState.csStreak,
        topicsDoneToday,
      },
      todaysMission,
      paceInsights,
      overallProgress,
    };
  })();

  inFlightCurrState.set(dedupeKey, task);
  try {
    return await task;
  } finally {
    if (inFlightCurrState.get(dedupeKey) === task) {
      inFlightCurrState.delete(dedupeKey);
    }
  }
};

/**
 * Toggles a topic, project, or requirement completion status.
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

  // 3. If item was a requirement, check if all requirements of parent project are done
  // itemId format: ${projectId}:r:${rIdx}
  if (itemType === 'requirement') {
    const parts = itemId.split(':r:');
    if (parts.length === 2) {
      const projectId = parts[0];
      const levelDoc = await CurriculumLevel.findOne({ levelId });
      const parentProj = levelDoc?.projects?.find((p) => p.id === projectId);
      if (parentProj && parentProj.reqs?.length > 0) {
        const allReqIds = parentProj.reqs.map((r) => r.id);
        const reqsDone = await Progress.countDocuments({
          userId,
          itemId: { $in: allReqIds },
          completed: true,
        });

        const shouldMarkProject = reqsDone === allReqIds.length;
        await Progress.findOneAndUpdate(
          { userId, itemId: projectId },
          {
            $set: {
              userId,
              itemId: projectId,
              itemType: 'project',
              levelId,
              completed: shouldMarkProject,
              completedAt: shouldMarkProject ? new Date() : null,
              completedDate: shouldMarkProject ? todayStr : null,
            },
          },
          { upsert: true, new: true }
        );
      }
    }
  }

  // 4. Check if level is now fully completed
  const levelDoc = await CurriculumLevel.findOne({ levelId });
  let levelCompleted = false;
  let nextLevelId = null;

  if (levelDoc) {
    const allTopicIds = (levelDoc.topics || []).map((t) => t.id);
    const allProjectIds = (levelDoc.projects || []).map((p) => p.id);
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
      const allLevels = await CurriculumLevel.find().sort({ order: 1 });
      const currentIdx = allLevels.findIndex((l) => l.levelId === levelId);

      if (currentIdx !== -1 && currentIdx + 1 < allLevels.length) {
        nextLevelId = allLevels[currentIdx + 1].levelId;
        trackState.currentLevelId = nextLevelId;
      }

      await trackState.save();
    }
  }

  let stageSync = null;
  if (itemType === 'topic') {
    stageSync = await syncTopicToggleToStageProgress(
      userId,
      itemId,
      Boolean(completed),
      userTimezone
    ).catch(() => null);
  }

  return {
    progress,
    levelCompleted,
    nextLevelId,
    stageSync,
  };
};

/**
 * Increments the hintsUsed counter for a specific project.
 */
export const incrementProjectHint = async ({ userId, projectId, levelId }) => {
  const progress = await Progress.findOneAndUpdate(
    { userId, itemId: projectId },
    {
      $inc: { hintsUsed: 1 },
      $setOnInsert: {
        userId,
        itemId: projectId,
        itemType: 'project',
        levelId,
        completed: false,
      },
    },
    { upsert: true, new: true }
  );

  return {
    projectId,
    hintsUsed: progress.hintsUsed,
  };
};
