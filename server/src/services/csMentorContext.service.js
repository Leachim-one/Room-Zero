import { CsPlanVersion } from '../models/CsPlanVersion.js';
import { CsNudge } from '../models/CsNudge.js';
import { CsMentorMessage } from '../models/CsMentorMessage.js';
import { CsMentorThread } from '../models/CsMentorThread.js';
import { CsStageProgress } from '../models/CsStageProgress.js';
import { CsStageTestAttempt } from '../models/CsStageTestAttempt.js';
import { CsRevisionTask } from '../models/CsRevisionTask.js';
import { CsFailedTestLog } from '../models/CsFailedTestLog.js';
import { CsConceptMastery } from '../models/CsConceptMastery.js';
import { CS_CONFIG } from '../config/csConfig.js';
import {
  getAuthoritativeNow,
  sanitizeTimezone,
} from './csClock.service.js';
import {
  buildStageCatalogFromCurriculum,
  ensureUserStagesInitialized,
  computeStageTiming,
  computeActiveTimerSnapshot,
} from './csStageCatalog.service.js';
import {
  checkAndAutoEndExpiredTimer,
  evaluateStageOverruns,
} from './csStageEngine.service.js';
import { buildPrivacySafeAiContext } from './csMentorProfile.service.js';
import { getCurrentCurriculumState } from './curriculum.service.js';
import { getMoneyOverviewAndLedger } from './csCurrency.service.js';
import { callGroqJson } from './groqService.js';

export {
  buildStageCatalogFromCurriculum,
  ensureUserStagesInitialized,
  computeStageTiming,
  computeActiveTimerSnapshot,
};

/**
 * Builds the compact server-owned state snapshot injected into every Mentor request (~750 tokens).
 */
export async function buildCompactStateSnapshot(userId, user = null, explicitNow = null) {
  const initialTz = sanitizeTimezone(user?.timezone || CS_CONFIG.DEFAULT_TZ);
  const initialNowObj = getAuthoritativeNow(initialTz, explicitNow);
  const initialNowDate = new Date(initialNowObj.epochMs);

  const [
    profileCtx,
    initStagesRes,
    timerCheckRes,
    currState,
    pendingNudges,
    moneyOverview,
    activeTestAttempt,
    pendingRevisionTasks,
    recentFailedTests,
    conceptMastery,
  ] = await Promise.all([
    buildPrivacySafeAiContext(userId, initialTz),
    ensureUserStagesInitialized(userId, initialTz, initialNowDate),
    checkAndAutoEndExpiredTimer(userId, initialTz, initialNowDate),
    getCurrentCurriculumState(userId, initialTz).catch(() => null),
    CsNudge.find({ userId, status: { $in: ['pending', 'delivered'] }, readAt: null })
      .sort({ scheduledFor: -1 })
      .limit(5)
      .lean(),
    getMoneyOverviewAndLedger(userId, initialTz).catch(() => null),
    CsStageTestAttempt.findOne({ userId, status: 'in_progress' })
      .sort({ createdAt: -1 })
      .select('_id stageId stageTitle attemptNumber status passMarkPct startedAt')
      .lean(),
    CsRevisionTask.find({ userId, status: 'pending' }).sort({ createdAt: 1 }).limit(20).lean(),
    CsFailedTestLog.find({ userId }).sort({ createdAt: -1 }).limit(10).lean(),
    CsConceptMastery.find({ userId }).lean(),
  ]);

  const tz = sanitizeTimezone(profileCtx?.profile?.timezone || initialTz);
  const nowObj = getAuthoritativeNow(tz, explicitNow);
  const nowDate = new Date(nowObj.epochMs);
  const { catalog } = initStagesRes;

  const [overrunCheckIn, activePlan, acceptedPlan, refreshedStages] = await Promise.all([
    evaluateStageOverruns(userId, tz, nowDate),
    CsPlanVersion.findOne({ userId, status: 'proposed' }).sort({ version: -1 }).lean(),
    CsPlanVersion.findOne({ userId, status: 'accepted' }).sort({ version: -1 }).lean(),
    timerCheckRes?.autoEnded
      ? CsStageProgress.find({ userId }).sort({ order: 1 }).lean()
      : Promise.resolve(initStagesRes.stageDocs),
  ]);

  const stageDocs = refreshedStages || initStagesRes.stageDocs || [];

  const runningTimer = timerCheckRes?.timer || null;
  const autoEndedTimer = timerCheckRes?.autoEnded ? timerCheckRes.autoEndedSummary : null;

  const activeStage =
    stageDocs.find((s) => ['active', 'ready_for_test', 'revision', 'testing'].includes(s.status)) ||
    stageDocs.find((s) => s.status !== 'passed') ||
    stageDocs[0] ||
    null;

  const activeCatalog = activeStage ? catalog.find((c) => c.stageId === activeStage.stageId) : null;
  const stageTiming = computeStageTiming(activeStage, nowObj.localDate);
  const completedSet = new Set(activeStage?.completedTopicIds || []);
  const nextTopicObj =
    (activeCatalog?.topics || []).find((t) => !completedSet.has(t.id)) ||
    activeCatalog?.topics?.[0] ||
    null;

  const enrichedStages = stageDocs.map((s) => {
    const cat = catalog.find((c) => c.stageId === s.stageId);
    const t = computeStageTiming(s, nowObj.localDate);
    return {
      stageId: s.stageId,
      order: s.order,
      title: s.title,
      levelId: s.levelId,
      phase: cat?.phase || 'core',
      plainSummary: cat?.plainSummary || '',
      status: s.status,
      plannedDays: t.plannedDays,
      daysElapsed: t.daysElapsed,
      overdue: t.overdue,
      daysOverdue: t.daysOverdue,
      plannedHours: s.plannedHours,
      hoursLogged: Math.round((s.hoursLogged || 0) * 100) / 100,
      topicCount: cat?.topicIds?.length || 0,
      completedTopicsCount: (s.completedTopicIds || []).length,
      topicIds: cat?.topicIds || [],
      allowedProjectIds: cat?.allowedProjectIds || [],
      lastTestScore: s.lastTestScore,
      missedConcepts: s.missedConcepts || [],
    };
  });

  return {
    now: nowObj,
    learner: {
      preferredName: profileCtx.profile?.preferredName || user?.name || 'Founder-in-Training',
      timezone: tz,
      voicePreference: profileCtx.profile?.voicePreference || 'mentor',
      onboardingCompleted: Boolean(profileCtx.profile?.onboardingCompleted),
      dailyAvailableHours: profileCtx.profile?.onboarding?.dailyAvailableHours || 3,
      goals: profileCtx.profile?.onboarding?.goals || '',
      fears: profileCtx.profile?.onboarding?.fears || '',
      commitments: profileCtx.profile?.onboarding?.commitments || '',
      primaryPath: profileCtx.profile?.chosenDirection?.primaryPath || null,
      streakDays: currState?.quota?.csStreak || 0,
      topicsDoneToday: currState?.quota?.topicsDoneToday || 0,
      dailyQuota: currState?.quota?.dailyQuota || 2,
      diagnosticCompletedAt: profileCtx.profile?.diagnosticCompletedAt || null,
      diagnosticSkipped: Boolean(profileCtx.profile?.diagnosticSkipped),
      diagnosticSummary: profileCtx.profile?.diagnosticSummary || null,
    },
    currentStage: activeStage
      ? {
          stageId: activeStage.stageId,
          order: activeStage.order,
          title: activeStage.title,
          levelId: activeStage.levelId,
          status: activeStage.status,
          daysElapsed: stageTiming.daysElapsed,
          plannedDays: stageTiming.plannedDays,
          overdue: stageTiming.overdue,
          daysOverdue: stageTiming.daysOverdue,
          hoursLogged: Math.round((activeStage.hoursLogged || 0) * 100) / 100,
          plannedHours: activeStage.plannedHours,
          nextTopic: nextTopicObj ? { id: nextTopicObj.id, title: nextTopicObj.text } : null,
          lastTestScore: activeStage.lastTestScore,
          missedConcepts: activeStage.missedConcepts || [],
        }
      : null,
    stages: enrichedStages,
    activePlan: acceptedPlan || null,
    proposedPlan: activePlan || null,
    runningTimer,
    overrunCheckIn,
    autoEndedTimer,
    activeTestAttempt: activeTestAttempt
      ? {
          attemptId: String(activeTestAttempt._id),
          stageId: activeTestAttempt.stageId,
          stageTitle: activeTestAttempt.stageTitle,
          attemptNumber: activeTestAttempt.attemptNumber,
          passMarkPct: activeTestAttempt.passMarkPct,
        }
      : null,
    pendingRevisionsCount: pendingRevisionTasks.length,
    pendingRevisionTasks,
    recentFailedTests,
    conceptMastery,
    pendingNudges: pendingNudges.map((n) => ({
      id: String(n._id),
      type: n.nudgeType,
      text: n.messageText,
      localDate: n.localDate,
    })),
    moneySummary: moneyOverview
      ? {
          monthlyIncomeFormatted: moneyOverview.summary?.monthlyIncomeFormatted || '₦0',
          monthlyCostsFormatted: moneyOverview.summary?.monthlyCostsFormatted || '₦0',
          monthlyNetFormatted: moneyOverview.summary?.monthlyNetFormatted || '₦0',
          runwayMonths: moneyOverview.summary?.runwayMonths ?? null,
        }
      : null,
    totals: currState?.overallProgress || {
      totalTopics: 380,
      completedTopics: 0,
      totalProjects: 76,
      completedProjects: 0,
      percent: 0,
    },
    publicLifeSummary: profileCtx.publicLifeSummary || [],
    memoryFacts: profileCtx.memoryFacts || [],
    ambitionStatement: profileCtx.profile?.ambitionStatement || '',
  };
}

/**
 * Updates rolling conversation summary when thread grows past trigger threshold.
 */
export async function maybeUpdateRollingSummary(thread, userId) {
  if (!thread || !thread._id) return thread;
  const totalMsgs = await CsMentorMessage.countDocuments({ threadId: thread._id, userId });
  const summarizedSoFar = thread.summarizedMessageCount || 0;

  if (
    totalMsgs < CS_CONFIG.ROLLING_SUMMARY_TRIGGER_MSGS ||
    totalMsgs - summarizedSoFar < CS_CONFIG.ROLLING_SUMMARY_STRIDE
  ) {
    return thread;
  }

  const cutoffCount = Math.max(0, totalMsgs - CS_CONFIG.RECENT_MESSAGES_WINDOW);
  if (cutoffCount <= summarizedSoFar) return thread;

  const sliceToSummarize = await CsMentorMessage.find({ threadId: thread._id, userId })
    .sort({ createdAt: 1 })
    .skip(summarizedSoFar)
    .limit(cutoffCount - summarizedSoFar)
    .select('role content')
    .lean();

  if (!sliceToSummarize.length) return thread;

  const snippet = sliceToSummarize
    .map((m) => `${m.role === 'user' ? 'Learner' : 'Mentor'}: ${String(m.content || '').slice(0, 260)}`)
    .join('\n');

  let updatedSummary = `${thread.rollingSummary ? `${thread.rollingSummary}\n` : ''}${sliceToSummarize
    .filter((m) => m.role === 'user')
    .slice(-3)
    .map((m) => `- Asked: ${String(m.content || '').slice(0, 140)}`)
    .join('\n')}`.trim();

  try {
    const res = await callGroqJson({
      feature: 'word_meaning', // fast model + small token budget
      systemPrompt:
        'Compress this CS mentorship conversation slice with any existing rolling summary into <= 160 words capturing decisions, goals, emotional state, blockers, and next commitments. Output strict JSON: { "summary": string }.',
      userPrompt: JSON.stringify({
        previousSummary: thread.rollingSummary || '',
        newTranscript: snippet,
      }),
      maxTokens: 320,
      timeoutMs: 6000,
    });
    if (res?.summary && typeof res.summary === 'string') {
      updatedSummary = res.summary.trim().slice(0, 2000);
    }
  } catch {
    updatedSummary = updatedSummary.slice(0, 2000);
  }

  await CsMentorThread.updateOne(
    { _id: thread._id, userId },
    {
      $set: {
        rollingSummary: updatedSummary,
        summarizedMessageCount: cutoffCount,
        lastSummarizedAt: new Date(),
      },
    }
  );
  thread.rollingSummary = updatedSummary;
  thread.summarizedMessageCount = cutoffCount;
  return thread;
}
