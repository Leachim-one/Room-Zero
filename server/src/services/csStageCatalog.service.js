import { CurriculumLevel } from '../models/CurriculumLevel.js';
import { CsStageDefinition } from '../models/CsStageDefinition.js';
import { Progress } from '../models/Progress.js';
import { CsStageProgress } from '../models/CsStageProgress.js';
import { CsPlanVersion } from '../models/CsPlanVersion.js';
import { CsMentorProfile } from '../models/CsMentorProfile.js';
import { CS_CONFIG } from '../config/csConfig.js';
import {
  getAuthoritativeNow,
  calendarDayDiff,
  addDaysToLocalDate,
} from './csClock.service.js';

const CURRICULUM_CACHE_TTL_MS = 5 * 60 * 1000;
let cachedLevels = null;
let cachedLevelsAt = 0;
let inFlightLevelsPromise = null;

export function clearStageCatalogCache() {
  cachedLevels = null;
  cachedLevelsAt = 0;
  inFlightLevelsPromise = null;
}

export async function getCachedCurriculumLevels() {
  const now = Date.now();
  if (cachedLevels && now - cachedLevelsAt < CURRICULUM_CACHE_TTL_MS) {
    return cachedLevels;
  }
  if (inFlightLevelsPromise) {
    return inFlightLevelsPromise;
  }
  inFlightLevelsPromise = CurriculumLevel.find()
    .sort({ order: 1 })
    .lean()
    .then((levels) => {
      if (levels.length > 0) {
        cachedLevels = levels;
        cachedLevelsAt = Date.now();
      }
      return levels;
    })
    .finally(() => {
      inFlightLevelsPromise = null;
    });
  return inFlightLevelsPromise;
}

export function parseNominalHours(hoursField = '20-40') {
  if (typeof hoursField === 'number' && !Number.isNaN(hoursField)) {
    return Math.max(4, hoursField);
  }
  const str = String(hoursField || '20');
  const nums = str.match(/\d+/g)?.map(Number) || [];
  if (nums.length >= 2) return Math.round((nums[0] + nums[1]) / 2);
  if (nums.length === 1) return Math.max(4, nums[0]);
  return 20;
}

/**
 * Combines approved beginner-first JS stages (`s1_js_vars`..`s8_js_dom` over `l0`)
 * with all remaining 34 levels (`l8`..`boss`) in curriculum order — zero topics or projects discarded.
 */
export function buildStageCatalogFromCurriculum(levels = [], dailyAvailableHours = 2.5) {
  const safeDailyHrs = Math.max(0.5, Math.min(12, Number(dailyAvailableHours) || 2.5));
  const levelMap = new Map(levels.map((l) => [l.levelId, l]));
  const l0 = levelMap.get('l0');
  const l0TopicsById = new Map((l0?.topics || []).map((t) => [t.id, t]));
  const l0ProjectsById = new Map((l0?.projects || []).map((p) => [p.id, p]));

  const catalog = [];

  for (const st of CS_CONFIG.BEGINNER_JS_STAGES) {
    const topics = (st.topicIds || [])
      .map((id) => l0TopicsById.get(id))
      .filter(Boolean);
    const projects = (st.allowedProjectIds || [])
      .map((id) => l0ProjectsById.get(id))
      .filter(Boolean);

    const nominalHrs = st.plannedHours || 6;
    const scaledDays = Math.max(2, Math.min(35, Math.ceil(nominalHrs / safeDailyHrs)));

    catalog.push({
      ...st,
      plannedDays: Math.abs(safeDailyHrs - 2.5) < 0.01 ? st.plannedDays : scaledDays,
      topics,
      projects,
    });
  }

  let nextOrder = catalog.length + 1;
  let prevStageId = catalog[catalog.length - 1]?.stageId || null;

  for (const lvl of levels) {
    if (lvl.levelId === 'l0') continue;
    const nominalHours = parseNominalHours(lvl.hours);
    const plannedDays = Math.max(2, Math.min(45, Math.ceil(nominalHours / safeDailyHrs)));
    const stageId = `s_${lvl.levelId}`;

    catalog.push({
      stageId,
      order: nextOrder,
      phase: lvl.isBoss ? 'boss' : lvl.track || 'core',
      title: lvl.title,
      plainSummary: lvl.tagline || lvl.desc || '',
      plannedDays,
      plannedHours: nominalHours,
      levelId: lvl.levelId,
      topicIds: (lvl.topics || []).map((t) => t.id),
      conceptTags: [...new Set((lvl.topics || []).flatMap((t) => t.tags || []))],
      allowedProjectIds: (lvl.projects || []).map((p) => p.id),
      prerequisiteStageIds: prevStageId ? [prevStageId] : [],
      objectives: (lvl.topics || []).slice(0, 4).map((t) => t.text),
      topics: lvl.topics || [],
      projects: lvl.projects || [],
    });

    prevStageId = stageId;
    nextOrder += 1;
  }

  return catalog;
}

export async function syncGlobalStageDefinitionsFromCatalog(catalog = []) {
  if (!Array.isArray(catalog) || catalog.length === 0) return;
  const ops = catalog.map((st) => ({
    updateOne: {
      filter: { stageId: st.stageId },
      update: {
        $set: {
          stageId: st.stageId,
          order: st.order,
          phase: ['beginner', 'core', 'levelup', 'specialize', 'career', 'boss'].includes(st.phase)
            ? st.phase
            : 'core',
          title: st.title,
          plainSummary: st.plainSummary || '',
          plannedDays: st.plannedDays || 4,
          plannedHours: st.plannedHours || 6,
          levelId: st.levelId,
          topicIds: st.topicIds || [],
          conceptTags: st.conceptTags || [],
          allowedProjectIds: st.allowedProjectIds || [],
          prerequisiteStageIds: st.prerequisiteStageIds || [],
          objectives: st.objectives || [],
          testSpec: {
            passMarkPct: CS_CONFIG.STAGE_PASS_MARK_PCT,
            questionCount: st.phase === 'beginner' ? 5 : 7,
            timeoutMin: 25,
          },
        },
      },
      upsert: true,
    },
  }));
  await CsStageDefinition.bulkWrite(ops, { ordered: false });
}

export async function ensureInitialPlanVersion(userId, activeStage, catalog, dailyHours, nowObj) {
  const count = await CsPlanVersion.countDocuments({ userId });
  if (count > 0) return null;

  const startIdx = Math.max(
    0,
    catalog.findIndex((c) => c.stageId === activeStage?.stageId)
  );
  const upcoming = catalog.slice(startIdx, startIdx + 5);
  let cursorDate = nowObj.localDate;
  const snapshot = upcoming.map((st) => {
    const startLocalDate = cursorDate;
    const targetEndLocalDate = addDaysToLocalDate(cursorDate, Math.max(1, st.plannedDays - 1));
    cursorDate = addDaysToLocalDate(targetEndLocalDate, 1);
    return {
      stageId: st.stageId,
      title: st.title,
      plannedDays: st.plannedDays,
      plannedHours: st.plannedHours,
      startLocalDate,
      targetEndLocalDate,
    };
  });

  try {
    return await CsPlanVersion.findOneAndUpdate(
      { userId, version: 1 },
      {
        $setOnInsert: {
          userId,
          version: 1,
          status: 'accepted',
          summary: `Starter JavaScript Path: begin directly with ${activeStage.title} (${activeStage.plannedDays} days, ~${dailyHours}h/day) before touching multi-concept projects.`,
          dailyHours,
          scheduleConstraints: '',
          stagesSnapshot: snapshot,
          nextAction: `Open your first lesson in ${activeStage.title} or start a focused 25-minute timer in chat.`,
          changeReason: 'Initial beginner-first plan',
          acceptedAt: new Date(nowObj.epochMs),
        },
      },
      { upsert: true, new: true }
    );
  } catch (err) {
    if (err?.code === 11000) {
      return CsPlanVersion.findOne({ userId, version: 1 });
    }
    throw err;
  }
}

let globalStageDefsSynced = false;

/**
 * Ensures user has initialized CsStageProgress records and migrates legacy Progress
 * cleanly without overwriting active durations or discarding completed topics.
 */
export async function ensureUserStagesInitialized(userId, timezone = CS_CONFIG.DEFAULT_TZ, explicitNow = null) {
  const nowObj = getAuthoritativeNow(timezone, explicitNow);
  const [levels, existingStages, profileDoc, defCount, planCount] = await Promise.all([
    getCachedCurriculumLevels(),
    CsStageProgress.find({ userId }).sort({ order: 1 }).lean(),
    CsMentorProfile.findOne({ userId }).select('onboarding.dailyAvailableHours').lean(),
    globalStageDefsSynced ? Promise.resolve(999) : CsStageDefinition.countDocuments(),
    CsPlanVersion.countDocuments({ userId }),
  ]);

  const dailyHours = profileDoc?.onboarding?.dailyAvailableHours || 2.5;
  const catalog = buildStageCatalogFromCurriculum(levels, dailyHours);

  if (!globalStageDefsSynced && catalog.length > 0) {
    if (defCount < catalog.length) {
      await syncGlobalStageDefinitionsFromCatalog(catalog).catch(() => {});
    }
    globalStageDefsSynced = true;
  }

  let syncedStages = existingStages;
  if (existingStages.length === 0 && catalog.length > 0) {
    const legacyProgress = await Progress.find({ userId, completed: true }).lean();
    const completedItemSet = new Set(legacyProgress.map((p) => p.itemId));
    let foundFirstActive = false;
    const docsToInsert = catalog.map((st, idx) => {
      const doneTopics = (st.topicIds || []).filter((id) => completedItemSet.has(id));
      const allDoneInLegacy = st.topicIds.length > 0 && doneTopics.length === st.topicIds.length;
      let status = 'locked';
      let startedAt = null;
      let startedLocalDate = null;
      let passedAt = null;

      if (allDoneInLegacy && !foundFirstActive) {
        status = 'passed';
        passedAt = nowObj.utcIso;
        startedLocalDate = nowObj.localDate;
      } else if (!foundFirstActive || idx === 0) {
        status = 'active';
        startedAt = new Date(nowObj.epochMs);
        startedLocalDate = nowObj.localDate;
        foundFirstActive = true;
      }

      return {
        userId,
        stageId: st.stageId,
        order: st.order,
        title: st.title,
        levelId: st.levelId,
        status,
        plannedDays: st.plannedDays,
        plannedHours: st.plannedHours,
        startedAt,
        startedLocalDate,
        passedAt,
        completedTopicIds: doneTopics,
      };
    });

    try {
      await CsStageProgress.insertMany(docsToInsert, { ordered: false });
    } catch (err) {
      if (err?.code !== 11000) throw err;
    }
    syncedStages = await CsStageProgress.find({ userId }).sort({ order: 1 }).lean();
  }

  if (syncedStages.length > 0 && planCount === 0) {
    const activeStage =
      syncedStages.find((d) => ['active', 'ready_for_test', 'revision', 'testing'].includes(d.status)) ||
      syncedStages[0];
    if (activeStage) {
      await ensureInitialPlanVersion(userId, activeStage, catalog, dailyHours, nowObj);
    }
  }

  return { catalog, stageDocs: syncedStages, nowObj };
}

export function computeStageTiming(stageDoc, todayLocalDate) {
  if (!stageDoc) {
    return { daysElapsed: 0, plannedDays: 4, overdue: false, daysOverdue: 0 };
  }
  const plannedDays = Math.max(1, Number(stageDoc.plannedDays || 4));
  if (!stageDoc.startedLocalDate || stageDoc.status === 'locked' || stageDoc.status === 'passed') {
    return { daysElapsed: 0, plannedDays, overdue: false, daysOverdue: 0 };
  }
  const daysElapsed = Math.max(1, calendarDayDiff(stageDoc.startedLocalDate, todayLocalDate) + 1);
  const isOverdueState = ['active', 'ready_for_test', 'revision', 'testing'].includes(stageDoc.status);
  const overdue = isOverdueState && daysElapsed > plannedDays;
  return {
    daysElapsed,
    plannedDays,
    overdue,
    daysOverdue: overdue ? daysElapsed - plannedDays : 0,
  };
}

export function computeActiveTimerSnapshot(timerDoc, nowMs = Date.now()) {
  if (!timerDoc) return null;
  const startedMs = timerDoc.startedAt ? new Date(timerDoc.startedAt).getTime() : nowMs;
  const refMs =
    timerDoc.status === 'paused' && timerDoc.pausedAt
      ? new Date(timerDoc.pausedAt).getTime()
      : nowMs;
  const pausedAccumMs = Number(timerDoc.pausedAccumMs || 0);
  const elapsedSec = Math.max(0, Math.floor((refMs - startedMs - pausedAccumMs) / 1000));
  const targetDurationSec = Math.max(60, Number(timerDoc.targetDurationSec || 1500));
  const remainingSec = Math.max(0, targetDurationSec - elapsedSec);
  const maxAutoEndSec = Number(timerDoc.maxAutoEndSec || CS_CONFIG.TIMER_MAX_AUTO_END_SEC);

  return {
    id: String(timerDoc._id || ''),
    status: timerDoc.status,
    mode: timerDoc.mode,
    stageId: timerDoc.stageId,
    topicId: timerDoc.topicId || null,
    projectId: timerDoc.projectId || null,
    label: timerDoc.label || 'Focused CS Session',
    startedAt: timerDoc.startedAt ? new Date(timerDoc.startedAt).toISOString() : null,
    pausedAt: timerDoc.pausedAt ? new Date(timerDoc.pausedAt).toISOString() : null,
    pausedAccumMs,
    targetDurationSec,
    elapsedSec,
    remainingSec,
    progressPct: Math.min(100, Math.round((elapsedSec / targetDurationSec) * 100)),
    expired: timerDoc.status === 'running' && remainingSec === 0,
    autoEndExceeded: timerDoc.status === 'running' && elapsedSec >= maxAutoEndSec,
    source: timerDoc.source || 'today_strip',
  };
}
