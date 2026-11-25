import { CsMentorThread } from '../models/CsMentorThread.js';
import { CsMentorMessage } from '../models/CsMentorMessage.js';
import { CsMentorProfile } from '../models/CsMentorProfile.js';
import { CsDayLedger } from '../models/CsDayLedger.js';
import { CsToolAuditLog } from '../models/CsToolAuditLog.js';
import { CsNudge } from '../models/CsNudge.js';
import { CsPlanVersion } from '../models/CsPlanVersion.js';
import { CsPortfolioReview } from '../models/CsPortfolioReview.js';
import { CsFriendNote } from '../models/CsFriendNote.js';
import { CS_CONFIG } from '../config/csConfig.js';
import { resolveUserPortfolioStandard } from '../config/csPortfolioStandard.js';
import {
  buildCsMentorSystemPrompt,
  CS_MENTOR_QUICK_ACTIONS,
} from '../config/csMentorPrompt.js';
import {
  buildPrivacySafeAiContext,
  getOrCreateProfile,
} from './csMentorProfile.service.js';
import { getAuthoritativeNow, sanitizeTimezone } from './csClock.service.js';
import {
  buildCompactStateSnapshot,
  ensureUserStagesInitialized,
  maybeUpdateRollingSummary,
} from './csMentorContext.service.js';
import {
  detectEmotionalState,
  buildFallbackLowMoodReply,
} from './csMentorSafety.service.js';
import {
  MENTOR_TOOL_DEFINITIONS,
  executeMentorTool,
  detectDeterministicFallbackIntent,
} from './csMentorTools.service.js';
import { getNotificationState, updateNotificationSettings } from './csNotifications.service.js';
import { formatDayLedgerResponse } from './csMentorLedger.service.js';
import { getCurrentCurriculumState } from './curriculum.service.js';
import { performWebResearch, shouldRunWebResearch } from './csWebResearch.service.js';
import { getMoneyOverviewAndLedger } from './csCurrency.service.js';
import {
  looksLikeProjectBuildIntent,
  checkProjectRequestGate,
} from './csProjectGate.service.js';
import {
  evaluateProactiveCareerCheckInTrigger,
  maybeEmitProactiveCareerCheckIn,
} from './csCareerCounsellor.service.js';
import {
  deliverDueScheduledNudgesForUser,
  getWebPushCapabilityReport,
} from './csProactiveNudges.service.js';
import { getEffectiveDisabledFeatures } from './featureToggleGuard.service.js';
import {
  streamGroqChat,
  completeGroqWithTools,
  callGroqJson,
} from './groqService.js';
import {
  classifyUserIntentDeterministic,
  buildAnswerFirstSystemDirective,
  buildTinyStage1VariableExercises,
  buildHonestFiveYearRelevanceAnswer,
} from './csIntentClassifier.service.js';
import {
  buildAuthoritativeTimerConfirmation,
  reconcileTimerReplyText,
} from './csTimerParser.service.js';
import { computeAdaptiveSessionRecommendation } from '../config/csSessionCadence.js';
import {
  retrieveRelevantMemories,
  extractAndSaveMemoriesFromTurn,
} from './csMemory.service.js';
import { reviewUserCv } from './csCvAndGuidance.service.js';
import { verifyAndListCertificates } from './csCertificates.service.js';
import { ApiError } from '../utils/ApiError.js';
import { env } from '../config/env.js';

const DEFAULT_TZ = env.DEFAULT_TZ || 'Africa/Lagos';

function parseStructuredMarkers(rawText = '') {
  const memoryFacts = [];
  let targetedForm = null;

  let clean = String(rawText || '').replace(
    /<!--MEMORY_FACT:\s*(\{[\s\S]*?\})\s*-->/g,
    (_, jsonStr) => {
      try {
        const obj = JSON.parse(jsonStr);
        if (obj?.fact && typeof obj.fact === 'string') {
          memoryFacts.push({
            category: ['decision', 'preference', 'blocker', 'goal', 'skill', 'life', 'context'].includes(
              obj.category
            )
              ? obj.category
              : 'context',
            fact: obj.fact.trim().slice(0, 480),
          });
        }
      } catch {
        // Ignore malformed control comment
      }
      return '';
    }
  );

  clean = clean.replace(
    /<!--TARGETED_FORM:\s*(\{[\s\S]*?\})\s*-->/g,
    (_, jsonStr) => {
      try {
        const obj = JSON.parse(jsonStr);
        if (obj?.title && Array.isArray(obj?.fields) && obj.fields.length > 0) {
          targetedForm = obj;
        }
      } catch {
        // Ignore malformed targeted form
      }
      return '';
    }
  );

  return {
    cleanText: clean.trim(),
    memoryFacts,
    targetedForm,
  };
}

export async function listThreads(userId) {
  return CsMentorThread.find({ userId, archived: { $ne: true } })
    .sort({ lastMessageAt: -1 })
    .limit(40)
    .lean();
}

export async function createThread(userId, { title = 'New Mentor Session' } = {}) {
  const doc = await CsMentorThread.create({
    userId,
    title: String(title || 'New Mentor Session').trim().slice(0, 140),
    lastMessageAt: new Date(),
  });
  return doc.toObject();
}

export async function deleteThread(userId, threadId) {
  const thread = await CsMentorThread.findOneAndDelete({ _id: threadId, userId });
  if (!thread) throw ApiError.notFound('Mentor thread not found');
  await CsMentorMessage.deleteMany({ threadId: thread._id, userId });
  return { deletedId: String(thread._id) };
}

export async function getThreadMessages(userId, threadId) {
  const thread = await CsMentorThread.findOne({ _id: threadId, userId }).lean();
  if (!thread) throw ApiError.notFound('Mentor thread not found');
  const messages = await CsMentorMessage.find({ threadId: thread._id, userId })
    .sort({ createdAt: 1 })
    .limit(120)
    .lean();
  return { thread, messages };
}

export async function deleteMemoryFact(userId, memoryId) {
  const profile = await getOrCreateProfile(userId);
  const before = profile.memoryFacts.length;
  profile.memoryFacts = profile.memoryFacts.filter((m) => String(m._id) !== String(memoryId));
  if (profile.memoryFacts.length === before) {
    throw ApiError.notFound('Memory fact not found');
  }
  await profile.save();
  return { memoryFacts: profile.memoryFacts };
}

export async function getOrCreatePrimaryThread(userId, user = null, prefetchedSnapshot = null) {
  let thread = await CsMentorThread.findOne({ userId, archived: { $ne: true }, isPrimary: true })
    .sort({ lastMessageAt: -1 });
  if (!thread) {
    thread = await CsMentorThread.findOne({ userId, archived: { $ne: true } })
      .sort({ lastMessageAt: -1 });
    if (thread) {
      thread.isPrimary = true;
      await thread.save();
    }
  }
  if (!thread) {
    const snap = prefetchedSnapshot || (await buildCompactStateSnapshot(userId, user));
    const firstStageTitle = snap.currentStage?.title || 'JavaScript Basics I: Variables, Types & Strings';
    const plannedDays = snap.currentStage?.plannedDays || 4;
    const activePlan = snap.activePlan;

    thread = await CsMentorThread.create({
      userId,
      title: 'CS Mentor Home',
      isPrimary: true,
      lastMessageAt: new Date(),
      messageCount: 1,
    });

    const welcomeCards = activePlan
      ? [
          {
            type: 'plan',
            planId: String(activePlan._id),
            version: activePlan.version,
            status: activePlan.status,
            requiresApproval: false,
            summary: activePlan.summary,
            dailyHours: activePlan.dailyHours,
            stagesSnapshot: activePlan.stagesSnapshot || [],
            nextAction: activePlan.nextAction,
          },
        ]
      : [];

    await CsMentorMessage.create({
      userId,
      threadId: thread._id,
      role: 'assistant',
      content:
        `Welcome to your CS Track mentor space. You don't have to juggle twenty tabs or figure out the whole roadmap alone — tell me what you want to work on, ask for simple explanations, or tell me to start a timer whenever you're ready.\n\n` +
        `Right now you're starting on **${firstStageTitle}** (${plannedDays} days), beginning directly with how JavaScript variables work before touching bigger projects. Want to start a 25-minute learning timer or walk through variables in plain words first?`,
      cards: welcomeCards,
      voiceUsed: 'mentor',
    });
  }
  return thread.toObject();
}

const inFlightShellBootstraps = new Map();

export async function getCsShellBootstrap(userId, user = null) {
  const dedupeKey = String(userId);
  if (inFlightShellBootstraps.has(dedupeKey)) {
    return inFlightShellBootstraps.get(dedupeKey);
  }

  const task = (async () => {
    await deliverDueScheduledNudgesForUser(userId, user).catch(() => null);

    const [
      profile,
      stateSnapshot,
      existingThreads,
      notifState,
      planVersions,
      unreadNudgeCount,
      recentNudges,
      portfolioReviewsCount,
      portfolioVerifiedCount,
      recentFriendNotes,
    ] = await Promise.all([
      getOrCreateProfile(userId, user),
      buildCompactStateSnapshot(userId, user),
      listThreads(userId),
      getNotificationState(userId, user).catch(() => null),
      CsPlanVersion.find({ userId }).sort({ version: -1 }).limit(15).lean(),
      CsNudge.countDocuments({
        userId,
        readAt: null,
        status: 'delivered',
      }),
      CsNudge.find({ userId }).sort({ createdAt: -1 }).limit(15).lean(),
      CsPortfolioReview.countDocuments({ userId }),
      CsPortfolioReview.countDocuments({ userId, isGoodYet: true }),
      CsFriendNote.find({ userId }).sort({ createdAt: -1 }).limit(10).lean(),
    ]);

    const existingPrimary = existingThreads.find((t) => t.isPrimary);
    const primaryThread = existingPrimary || (await getOrCreatePrimaryThread(userId, user, stateSnapshot));
    const threads = existingThreads.length > 0 ? existingThreads : [primaryThread];

    const triggerCheck = evaluateProactiveCareerCheckInTrigger(
      profile.toObject(),
      stateSnapshot,
      stateSnapshot.now
    );

    const proactiveResult = triggerCheck.shouldSend
      ? await maybeEmitProactiveCareerCheckIn(userId, user, stateSnapshot).catch(() => null)
      : null;

    const refreshedProfile = proactiveResult?.sent
      ? await getOrCreateProfile(userId, user)
      : profile;

    const messages = await CsMentorMessage.find({
      threadId: primaryThread._id,
      userId,
    })
      .sort({ createdAt: 1 })
      .limit(120)
      .lean();

    const resolvedPortfolioStandard = resolveUserPortfolioStandard(
      refreshedProfile.portfolioStandardOverride
    );

    return {
      now: stateSnapshot.now,
      profile: refreshedProfile.toJSON(),
      voicePreference: refreshedProfile.voicePreference || 'mentor',
      primaryThread,
      threads,
      messages,
      stateSnapshot,
      activeTimer: stateSnapshot.runningTimer,
      autoEndedTimer: stateSnapshot.autoEndedTimer || null,
      overrunCheckIn: stateSnapshot.overrunCheckIn || null,
      activePlan: stateSnapshot.proposedPlan || stateSnapshot.activePlan,
      planVersions,
      onboardingCompleted: Boolean(refreshedProfile.onboardingCompleted),
      diagnosticCompletedAt: refreshedProfile.diagnosticCompletedAt || null,
      diagnosticSkipped: Boolean(refreshedProfile.diagnosticSkipped),
      diagnosticSummary: refreshedProfile.diagnosticSummary || null,
      stages: stateSnapshot.stages,
      activeTestAttempt: stateSnapshot.activeTestAttempt || null,
      pendingRevisionTasks: stateSnapshot.pendingRevisionTasks || [],
      failedTestLogs: stateSnapshot.recentFailedTests || [],
      conceptMastery: stateSnapshot.conceptMastery || [],
      portfolioStandard: resolvedPortfolioStandard,
      portfolioReviewsCount,
      portfolioVerifiedCount,
      careerCounsellorState: refreshedProfile.careerCounsellorState || null,
      recentFriendNotes,
      proactiveCareerCheckIn: proactiveResult?.sent ? proactiveResult : null,
      nudges: recentNudges,
      unreadNudgeCount: Math.max(unreadNudgeCount, notifState?.unreadCount || 0),
      notificationSettings: notifState?.settings || null,
      setupGuide: notifState?.setupGuide || null,
      webPushStatus: getWebPushCapabilityReport(),
      quickActions: CS_MENTOR_QUICK_ACTIONS,
    };
  })();

  inFlightShellBootstraps.set(dedupeKey, task);
  try {
    return await task;
  } finally {
    if (inFlightShellBootstraps.get(dedupeKey) === task) {
      inFlightShellBootstraps.delete(dedupeKey);
    }
  }
}

export async function updateMentorPreferences(userId, payload = {}, user = null) {
  const profile = await getOrCreateProfile(userId, user);
  if (['mentor', 'drill_instructor'].includes(payload.voicePreference)) {
    profile.voicePreference = payload.voicePreference;
  }
  if (typeof payload.timezone === 'string' && payload.timezone.trim()) {
    profile.timezone = sanitizeTimezone(payload.timezone.trim());
  }
  await profile.save();

  const notifPatch = {};
  if (payload.timezone) notifPatch.timezone = profile.timezone;
  if (
    payload.sleepingHoursStart ||
    payload.sleepingHoursEnd ||
    payload.dailyCap !== undefined ||
    payload.mutedUntil !== undefined ||
    payload.perTypeToggles ||
    Array.isArray(payload.dailyReminderTimes) ||
    typeof payload.quoteWhyInMessages === 'boolean'
  ) {
    notifPatch.schedule = {
      ...(payload.sleepingHoursStart ? { quietHoursStart: payload.sleepingHoursStart } : {}),
      ...(payload.sleepingHoursEnd ? { quietHoursEnd: payload.sleepingHoursEnd } : {}),
      ...(payload.dailyCap !== undefined ? { dailyCap: Number(payload.dailyCap) } : {}),
      ...(payload.mutedUntil !== undefined ? { mutedUntil: payload.mutedUntil } : {}),
      ...(payload.perTypeToggles ? { perTypeToggles: payload.perTypeToggles } : {}),
      ...(Array.isArray(payload.dailyReminderTimes)
        ? { dailyReminderTimes: payload.dailyReminderTimes }
        : {}),
      ...(typeof payload.quoteWhyInMessages === 'boolean'
        ? { quoteWhyInMessages: payload.quoteWhyInMessages }
        : {}),
    };
  }
  if (payload.channels) {
    notifPatch.channels = payload.channels;
  }

  let notifState = null;
  if (Object.keys(notifPatch).length > 0) {
    notifState = await updateNotificationSettings(userId, notifPatch, user);
  } else {
    notifState = await getNotificationState(userId, user);
  }

  return {
    profile: profile.toJSON(),
    voicePreference: profile.voicePreference,
    notificationSettings: notifState?.settings || null,
  };
}

/**
 * Streams a live AI Mentor reply using authoritative time injection, compact state snapshot,
 * Zod-validated 18 server tools, rolling thread summary, emotional safety, and clean fallbacks.
 */
function buildDeterministicToolReply({ toolName, execData = {}, execError = '', ok = true, stateSnapshot, nowObj }) {
  if (toolName === 'get_now') {
    return `Right now it's **${nowObj.localTime12h}** (${nowObj.localTimeHHMM}) on **${nowObj.weekday}, ${nowObj.formattedDate}** (${nowObj.timezone}). Want to knock out a focused 25-minute block on ${stateSnapshot.currentStage?.title || 'JavaScript Variables'}?`;
  }
  if (toolName === 'start_timer' && ok) {
    const authLine = buildAuthoritativeTimerConfirmation(execData?.timer, nowObj);
    return `${authLine} Stay focused on **${execData?.timer?.label || 'this block'}** — tell me whenever you want to pause or stop.`;
  }
  if (toolName === 'pause_timer' && ok) {
    return `Done — your timer is now **${execData?.timer?.status || 'paused'}**. Tell me whenever you want to pick it back up.`;
  }
  if (toolName === 'stop_timer' && ok) {
    const restBit = execData?.restProposal?.shouldSuggestTimer
      ? `\n\nRecommended rest: **${execData.restProposal.recommendedRestMin} minutes** — ${execData.restProposal.activitySuggestion} (Say "start a ${execData.restProposal.recommendedRestMin} minute rest timer" if you'd like me to track your break.)`
      : '';
    return `Stopped your timer and logged **${execData?.loggedMin || 1} minute${execData?.loggedMin === 1 ? '' : 's'}** to **${execData?.label || 'your stage'}**.${restBit}`;
  }
  if (toolName === 'show_plan') {
    return `Here's your active plan card. We're keeping steps small and clear on **${stateSnapshot.currentStage?.title || 'Stage 1'}** — tell me if you want to adjust the days.`;
  }
  if (toolName === 'add_friend_note' && ok) {
    const fn = execData?.friendNote || {};
    if (fn.relevanceVerdict === 'red_flag_scam') {
      return `Hold on — I flagged what your friend mentioned (${(fn.redFlags || []).join('; ') || 'high-risk pattern'}). ${fn.stageFitReasoning || 'Keep this completely out of your plan.'}`;
    }
    if (fn.relevanceVerdict === 'off_track') {
      return `I checked your friend's idea and kept it out of your active study plan: ${fn.stageFitReasoning || 'It would pull focus away from your current JavaScript stage.'}`;
    }
    if (fn.relevanceVerdict === 'relevant_now' && execData?.proposedPlan) {
      return `That actually fits your current stage cleanly, so I put a proposed **Plan v${execData.proposedPlan.version}** card below for your OK. ${fn.stageFitReasoning || ''}`;
    }
    return `Good to log, though I saved it for later without changing your current plan: ${fn.stageFitReasoning || fn.unlockStageHint || 'Finish early JavaScript stages first.'}`;
  }
  if (toolName === 'propose_paths') {
    const asOf = execData?.asOfDate || nowObj.localDate;
    const prov =
      execData?.knowledgeSource === 'live_search'
        ? `checked against public web links as of ${asOf}`
        : `based on general engineering knowledge as of ${asOf} (live search returned no extra links, and my core model has no built-in browsing)`;
    return `Here's an honest take (${prov}): AI handles syntax and small boilerplate fast now, so copying tutorials alone won't stand out. Full-stack is still a strong foundation if you learn decomposition, debugging, security, data modeling, and how to review AI code carefully — and I put 5 adjacent lanes plus stage-gated earning routes in the card below with clear caveats and no income guarantees.`;
  }
  if (toolName === 'start_stage_test') {
    return ok
      ? `Your fresh Stage Test is open right here (**Attempt #${execData?.attemptNumber || 1}** for **${execData?.title || 'your active stage'}**). Tap **Open Stage Test** on the card to work through all 5 checks in the sandbox.`
      : execError || 'Complete your pending revision task(s) first, then unlock a fresh non-repeating retest.';
  }
  return '';
}

export async function streamMentorReply({
  userId,
  user = null,
  threadId = null,
  userMessage = '',
  quickActionId = null,
  enableWebResearch = 'auto', // 'auto' | 'always' | 'off'
  extraContext = null,
  onEvent,
  signal,
}) {
  let profile = await getOrCreateProfile(userId, user);
  const tz = sanitizeTimezone(profile.timezone || user?.timezone || CS_CONFIG.DEFAULT_TZ);
  const nowObj = getAuthoritativeNow(tz);

  let thread = threadId
    ? await CsMentorThread.findOne({ _id: threadId, userId })
    : await CsMentorThread.findOne({ userId, archived: { $ne: true }, isPrimary: true }).sort({ lastMessageAt: -1 });
  if (!thread) {
    thread = await CsMentorThread.create({
      userId,
      title: 'CS Mentor Home',
      isPrimary: true,
      lastMessageAt: new Date(nowObj.epochMs),
    });
  }

  let effectiveText = String(userMessage || '').trim();
  const quickAction = CS_MENTOR_QUICK_ACTIONS.find((q) => q.id === quickActionId) || null;
  if (!effectiveText && quickAction) {
    effectiveText = quickAction.prompt;
  }
  if (!effectiveText) {
    throw ApiError.badRequest('Message content cannot be empty');
  }

  const emotionalState = detectEmotionalState(effectiveText);
  if (emotionalState.level === 'persistent_low_mood') {
    await CsMentorProfile.updateOne(
      { userId },
      { $set: { lowMoodSupportFlaggedAt: new Date(nowObj.epochMs) } }
    );
  }

  // Save user turn
  const savedUserMsg = await CsMentorMessage.create({
    userId,
    threadId: thread._id,
    role: 'user',
    content: effectiveText,
    quickAction: quickAction?.id || null,
  });

  if (
    thread.messageCount === 0 &&
    (thread.title === 'New Mentor Session' || thread.title === 'Mentor Consultation')
  ) {
    thread.title = (quickAction?.label || effectiveText).slice(0, 70);
  }
  thread.lastMessageAt = new Date(nowObj.epochMs);
  thread.messageCount = (thread.messageCount || 0) + 1;
  await thread.save();

  if (typeof onEvent === 'function') {
    onEvent('thread', { thread: thread.toJSON(), userMessage: savedUserMsg.toJSON() });
  }

  // Gather authoritative state snapshot & context in parallel
  const [aiCtx, stateSnapshot, curriculumState, recentLedgers, historyMsgs, moneyOverview, relevantMemories] =
    await Promise.all([
      buildPrivacySafeAiContext(userId, tz),
      buildCompactStateSnapshot(userId, user, new Date(nowObj.epochMs)),
      getCurrentCurriculumState(userId, tz).catch(() => null),
      CsDayLedger.find({ userId }).sort({ date: -1 }).limit(7).lean(),
      CsMentorMessage.find({ threadId: thread._id, userId })
        .sort({ createdAt: -1 })
        .limit(CS_CONFIG.RECENT_MESSAGES_WINDOW + 2)
        .lean(),
      getMoneyOverviewAndLedger(userId, tz).catch(() => null),
      retrieveRelevantMemories(userId, effectiveText, { limit: 8 }).catch(() => []),
    ]);

  const curriculumSummary = curriculumState
    ? {
        currentLevel: curriculumState.currentLevel?.title,
        currentLevelId: curriculumState.currentLevel?.levelId,
        overallPercent: curriculumState.overallProgress?.percent,
        completedItems: curriculumState.overallProgress?.completedItems,
        totalItems: curriculumState.overallProgress?.totalItems,
        dailyQuota: curriculumState.quota,
        todaysMissionTopics: (curriculumState.todaysMission?.topics || []).map((t) => t.text),
      }
    : null;

  const recentLedgerSummary =
    recentLedgers.length > 0
      ? recentLedgers.map((l) => formatDayLedgerResponse(l, false))
      : null;

  let researchData = { results: [], usedLiveSearch: false, providers: [] };
  const needsResearch =
    emotionalState.level === 'normal' &&
    (enableWebResearch === 'always' ||
      (enableWebResearch !== 'off' &&
        (shouldRunWebResearch(effectiveText) ||
          ['audit_curriculum', 'wealth_ladder'].includes(quickAction?.id))));

  if (needsResearch) {
    if (typeof onEvent === 'function') {
      onEvent('status', { phase: 'researching', label: 'Checking live references...' });
    }
    researchData = await performWebResearch(effectiveText, { maxResults: 4 });
    if (typeof onEvent === 'function' && researchData.results.length > 0) {
      onEvent('sources', { sources: researchData.results, providers: researchData.providers });
    }
  }

  const activeVoice =
    emotionalState.level === 'persistent_low_mood'
      ? 'mentor'
      : profile.voicePreference || 'mentor';

  let projectGateCheck = null;
  if (looksLikeProjectBuildIntent(effectiveText)) {
    projectGateCheck = await checkProjectRequestGate(userId, {
      query: effectiveText,
      timezone: tz,
    }).catch(() => null);
  }

  const combinedMemoryFacts = [
    ...relevantMemories.map((m) => ({ category: m.category, fact: `[${m.source || 'memory'}] ${m.fact}` })),
    ...(aiCtx.memoryFacts || []),
  ].slice(0, 16);

  const intentClassification = classifyUserIntentDeterministic(effectiveText, {
    hasActiveTimer: Boolean(stateSnapshot.runningTimer),
  });

  let systemPrompt = buildCsMentorSystemPrompt({
    profile: aiCtx.profile,
    memoryFacts: combinedMemoryFacts,
    curriculumSummary,
    recentLedgerSummary,
    publicLifeSummary: aiCtx.publicLifeSummary,
    webResearchResults: researchData.results,
    moneyOverview,
    authoritativeNow: nowObj,
    stateSnapshot,
    rollingSummary: thread.rollingSummary || '',
    voicePreference: activeVoice,
    emotionalState,
    toolsEnabled: emotionalState.level !== 'persistent_low_mood',
  });

  if (emotionalState.level !== 'persistent_low_mood') {
    systemPrompt += buildAnswerFirstSystemDirective(intentClassification, stateSnapshot.currentStage);
  }

  const effectiveDisabledFeatures = await getEffectiveDisabledFeatures(userId);
  if (effectiveDisabledFeatures.length > 0) {
    systemPrompt +=
      `\n\n=== DISABLED USER MODULES ===\n` +
      `The user has currently turned off these optional modules in Settings: ${effectiveDisabledFeatures.join(', ')}. ` +
      `Do NOT recommend opening or training in those disabled modules until the user turns them back on.`;
  }

  if (projectGateCheck?.matched && !projectGateCheck.allowed) {
    systemPrompt +=
      `\n\n=== PROJECT PREREQUISITE GATE ===\n` +
      `The learner asked to build "${projectGateCheck.project?.title}" which is currently LOCKED. ` +
      `Refuse warmly without shaming. Explain the missing prerequisites: ${projectGateCheck.refusalReason} ` +
      `Suggest this safe next step instead: ${projectGateCheck.safeAlternative}`;
  }

  const chronologicalHistory = [...historyMsgs]
    .reverse()
    .slice(0, CS_CONFIG.RECENT_MESSAGES_WINDOW)
    .map((m) => ({ role: m.role, content: m.content }));

  if (extraContext) {
    chronologicalHistory.push({
      role: 'user',
      content: `Additional UI context: ${JSON.stringify(extraContext)}`,
    });
  }

  let rawAssistantText = '';
  let modelUsed = env.GROQ_MODEL;
  const collectedCards = [];
  const collectedToolLogs = [];
  let latestTimerUpdate;

  const emitCard = (card) => {
    if (!card) return;
    collectedCards.push(card);
    if (typeof onEvent === 'function') {
      onEvent('card', { card });
    }
  };

  const runToolAndEmit = async (toolName, rawArgs, callId = null) => {
    if (typeof onEvent === 'function') {
      onEvent('tool', { status: 'running', toolName, callId });
    }
    const execRes = await executeMentorTool({
      userId,
      user,
      threadId: thread._id,
      toolName,
      rawArgs,
      timezone: tz,
    });
    collectedToolLogs.push({
      toolName,
      callId,
      ok: execRes.ok,
      cardType: execRes.card?.type || null,
      resultSummary: execRes.resultSummary || execRes.error || '',
    });
    if (execRes.card) emitCard(execRes.card);
    if (Array.isArray(execRes.extraCards)) {
      execRes.extraCards.forEach((ec) => emitCard(ec));
    }
    if (execRes.timerUpdate !== undefined) {
      latestTimerUpdate = execRes.timerUpdate;
      if (typeof onEvent === 'function') {
        onEvent('timer', { timer: execRes.timerUpdate });
      }
    }
    if (typeof onEvent === 'function') {
      onEvent('tool', { status: execRes.ok ? 'done' : 'error', toolName, callId });
    }
    return execRes;
  };

  // Skip tool calls during persistent low mood so focus stays 100% human & supportive
  const allowTools = emotionalState.level !== 'persistent_low_mood';
  let lastFastToolExec = null;

  try {
    if (!allowTools) {
      const streamed = await streamGroqChat({
        feature: 'cs_mentor_chat',
        messages: [{ role: 'system', content: systemPrompt }, ...chronologicalHistory],
        signal,
        onDelta: (delta) => {
          if (typeof onEvent === 'function') onEvent('delta', { delta });
        },
      });
      rawAssistantText = streamed.content || '';
      modelUsed = streamed.model || env.GROQ_MODEL;
    } else if (
      intentClassification.intent === 'timer_command' &&
      intentClassification.timerCommand?.needsDurationClarification
    ) {
      const adaptiveRec = computeAdaptiveSessionRecommendation({
        stageOrder: stateSnapshot.currentStage?.order || 1,
        dailyAvailableHours: stateSnapshot.learner?.dailyAvailableHours || 3,
      });
      rawAssistantText =
        `How long should I set that timer for? Tell me an exact duration (like **"15 seconds"**, **"40 minutes"**, or **"1 hour"**).\n\n` +
        `For **Stage ${stateSnapshot.currentStage?.order || 1}**, your current adaptive targets are **${adaptiveRec.learnMin} minutes** for studying concepts or **${adaptiveRec.buildMin} minutes** for hands-on building.`;
      if (typeof onEvent === 'function') onEvent('delta', { delta: rawAssistantText });
    } else if (intentClassification.intent === 'certificate_request') {
      const certs = await verifyAndListCertificates({ skipLiveHttp: false }).catch(() =>
        verifyAndListCertificates({ skipLiveHttp: true })
      );
      const topLines = certs
        .slice(0, 5)
        .map(
          (c) =>
            `- **${c.exactName}** (${c.provider}, ${c.costLabel}, ${c.duration}) — ${c.whyItHelps} ([Official link](${c.officialUrl}), verified ${c.lastVerifiedAt}). *${c.regionalRecognitionOpinion}*`
        )
        .join('\n');
      rawAssistantText = `Here are real, verified full-stack and cloud certificates worth knowing (focus on shipping core projects first before spending exam fees):\n\n${topLines}`;
      if (typeof onEvent === 'function') onEvent('delta', { delta: rawAssistantText });
    } else {
      const preIntent = detectDeterministicFallbackIntent(effectiveText);
      const fastDeterministicTools = new Set([
        'get_now',
        'start_timer',
        'pause_timer',
        'stop_timer',
        'show_plan',
        'add_friend_note',
        'propose_paths',
      ]);

      if (preIntent && fastDeterministicTools.has(preIntent.toolName)) {
        const execRes = await runToolAndEmit(preIntent.toolName, preIntent.args);
        lastFastToolExec = { toolName: preIntent.toolName, execRes };
        if (
          preIntent.toolName === 'propose_paths' &&
          Array.isArray(execRes.data?.sources) &&
          execRes.data.sources.length > 0 &&
          researchData.results.length === 0
        ) {
          researchData.results = execRes.data.sources;
          if (typeof onEvent === 'function') {
            onEvent('sources', { sources: researchData.results, providers: ['web'] });
          }
        }
        const streamedFast = await streamGroqChat({
          feature: 'cs_mentor_chat',
          messages: [
            {
              role: 'system',
              content:
                `${systemPrompt}\n\n=== TOOL RESULT EXECUTED FOR THIS MESSAGE ===\n` +
                `- ${preIntent.toolName}: ${execRes.resultSummary || JSON.stringify(execRes.data || {}).slice(0, 360)}\n` +
                (preIntent.toolName === 'get_now'
                  ? `Exact authoritative clock right now: ${nowObj.localTime12h} (${nowObj.localTimeHHMM}), ${nowObj.weekday}, ${nowObj.formattedDate} [${nowObj.timezone}].\n`
                  : '') +
                (preIntent.toolName === 'add_friend_note' && execRes.data?.friendNote
                  ? `Friend Note Verdict: ${execRes.data.friendNote.relevanceVerdict}. Reasoning: ${execRes.data.friendNote.stageFitReasoning}. Red Flags: ${(execRes.data.friendNote.redFlags || []).join('; ') || 'none'}. Proposed Plan: ${Boolean(execRes.data.proposedPlan)}.\n`
                  : '') +
                (preIntent.toolName === 'propose_paths' && execRes.data
                  ? `Career Assessment as of ${execRes.data.asOfDate} (${execRes.data.knowledgeSource}): ${execRes.data.honestAiVerdict}. Explicitly date your reply (${execRes.data.asOfDate}), state what you don't know, mention no income guarantees, and tell the learner they can explore adjacent paths inside the card below.\n`
                  : '') +
                `Reply naturally as the Mentor in plain, conversational paragraphs confirming this result cleanly without inventing any URLs or income promises.`,
            },
            ...chronologicalHistory,
          ],
          signal,
          onDelta: (delta) => {
            if (typeof onEvent === 'function') onEvent('delta', { delta });
          },
        });
        rawAssistantText = streamedFast.content || '';
        modelUsed = streamedFast.model || modelUsed;
      } else {
        const toolMessages = [{ role: 'system', content: systemPrompt }, ...chronologicalHistory];
        let ranToolRounds = 0;
        let directReply = '';
        const executedSingletons = new Set();

        for (let round = 0; round < 3; round += 1) {
          const forceTextOnly =
            ranToolRounds > 0 &&
            (executedSingletons.has('start_timer') ||
              executedSingletons.has('pause_timer') ||
              executedSingletons.has('stop_timer') ||
              executedSingletons.has('show_plan') ||
              executedSingletons.has('update_plan') ||
              executedSingletons.has('propose_paths') ||
              executedSingletons.has('start_stage_test'));

          const res = forceTextOnly
            ? await streamGroqChat({
                feature: 'cs_mentor_chat',
                messages: [
                  {
                    role: 'system',
                    content:
                      `${systemPrompt}\n\n=== TOOLS ALREADY EXECUTED IN THIS TURN ===\n` +
                      `${collectedToolLogs.map((t) => `- ${t.toolName}: ${t.resultSummary}`).join('\n')}\n` +
                      `Now give a concise, natural human reply confirming this result directly.`,
                  },
                  ...chronologicalHistory,
                ],
                signal,
                onDelta: (delta) => {
                  if (typeof onEvent === 'function') onEvent('delta', { delta });
                },
              }).then((s) => ({ content: s.content, toolCalls: [], model: s.model, streamedAlready: true }))
            : await completeGroqWithTools({
                feature: 'cs_mentor_chat',
                messages: toolMessages,
                tools: MENTOR_TOOL_DEFINITIONS,
                toolChoice: 'auto',
                temperature: 0.35,
              });
          modelUsed = res.model || modelUsed;

          if (!res.toolCalls || res.toolCalls.length === 0) {
            directReply = res.content || '';
            if (!res.streamedAlready && directReply && typeof onEvent === 'function') {
              onEvent('delta', { delta: directReply });
            }
            break;
          }

          ranToolRounds += 1;
          toolMessages.push({
            role: 'assistant',
            content: res.content || '',
            tool_calls: res.toolCalls,
          });

          for (const tc of res.toolCalls) {
            const fnName = tc?.function?.name;
            const fnArgs = tc?.function?.arguments || '{}';
            if (executedSingletons.has(fnName)) {
              toolMessages.push({
                role: 'tool',
                tool_call_id: tc.id,
                content: JSON.stringify({ alreadyExecuted: true, note: 'Tool already completed in this turn; write your concise reply now.' }),
              });
              continue;
            }
            executedSingletons.add(fnName);
            const toolResult = await runToolAndEmit(fnName, fnArgs, tc?.id || null);
            toolMessages.push({
              role: 'tool',
              tool_call_id: tc.id,
              content: JSON.stringify(toolResult.ok ? toolResult.data : { error: toolResult.error }),
            });
          }
        }

        if (ranToolRounds > 0) {
          if (directReply) {
            rawAssistantText = directReply;
          } else {
            const streamedFinal = await streamGroqChat({
              feature: 'cs_mentor_chat',
              messages: [
                {
                  role: 'system',
                  content:
                    `${systemPrompt}\n\n=== TOOLS ALREADY EXECUTED IN THIS TURN ===\n` +
                    `${collectedToolLogs.map((t) => `- ${t.toolName}: ${t.resultSummary}`).join('\n')}\n` +
                    `Now give a concise, natural human reply confirming these results directly.`,
                },
                ...chronologicalHistory,
              ],
              signal,
              onDelta: (delta) => {
                if (typeof onEvent === 'function') onEvent('delta', { delta });
              },
            });
            rawAssistantText = streamedFinal.content || '';
            modelUsed = streamedFinal.model || modelUsed;
          }
        } else {
          // Safety net: execute deterministic state-changing actions even if Groq skipped tool_calls
          const missedIntent = detectDeterministicFallbackIntent(effectiveText);
          if (
            missedIntent &&
            ['start_timer', 'pause_timer', 'stop_timer', 'show_plan', 'add_friend_note', 'propose_paths', 'start_stage_test'].includes(
              missedIntent.toolName
            )
          ) {
            await runToolAndEmit(missedIntent.toolName, missedIntent.args);
          }
          rawAssistantText = directReply;
        }
      }
    }
  } catch (err) {
    if (signal?.aborted) throw err;

    // Fallback A: Validated JSON Action Protocol if model rejects native tool schema
    let recoveredViaJsonAction = false;
    if (allowTools && /tool|function/i.test(String(err?.message || '')) && err?.status === 400) {
      try {
        const jsonPlan = await callGroqJson({
          feature: 'cs_mentor_chat',
          systemPrompt:
            `${systemPrompt}\n\nRespond ONLY with JSON: { "actions": [{ "tool": "<toolName>", "args": {} }], "reply": "<natural mentor message>" }`,
          userPrompt: effectiveText,
          maxTokens: 1200,
        });
        if (Array.isArray(jsonPlan?.actions)) {
          for (const act of jsonPlan.actions.slice(0, 3)) {
            if (act?.tool) await runToolAndEmit(act.tool, act.args || {});
          }
        }
        if (typeof jsonPlan?.reply === 'string' && jsonPlan.reply.trim()) {
          rawAssistantText = jsonPlan.reply.trim();
          if (typeof onEvent === 'function') onEvent('delta', { delta: rawAssistantText });
          recoveredViaJsonAction = true;
        }
      } catch {
        // Proceed cleanly to deterministic fallback below
      }
    }

    if (!recoveredViaJsonAction) {
      // Fallback B: Honest deterministic router + authoritative clock/stage fallback
      if (emotionalState.level === 'persistent_low_mood') {
        rawAssistantText = buildFallbackLowMoodReply(aiCtx.profile?.preferredName);
      } else {
        const intent = detectDeterministicFallbackIntent(effectiveText);
        if (intent && collectedToolLogs.length === 0) {
          const exec = await runToolAndEmit(intent.toolName, intent.args);
          rawAssistantText = buildDeterministicToolReply({
            toolName: intent.toolName,
            execData: exec.data,
            execError: exec.error,
            ok: exec.ok,
            stateSnapshot,
            nowObj,
          });
        }

        if (!rawAssistantText && lastFastToolExec) {
          rawAssistantText = buildDeterministicToolReply({
            toolName: lastFastToolExec.toolName,
            execData: lastFastToolExec.execRes?.data,
            execError: lastFastToolExec.execRes?.error,
            ok: lastFastToolExec.execRes?.ok,
            stateSnapshot,
            nowObj,
          });
        }

        if (!rawAssistantText && collectedToolLogs.length > 0) {
          rawAssistantText = `Done — ${collectedToolLogs.map((t) => t.resultSummary).filter(Boolean).join('. ')}.`;
        }

        if (!rawAssistantText && projectGateCheck?.matched && !projectGateCheck.allowed) {
          rawAssistantText = `${projectGateCheck.refusalReason}\n\nWhat to do right now: ${projectGateCheck.safeAlternative}`;
        }

        if (!rawAssistantText) {
          if (intentClassification.intent === 'exercise_request') {
            rawAssistantText = buildTinyStage1VariableExercises({ userMessage: effectiveText });
          } else if (
            intentClassification.intent === 'career_question' &&
            /5\s*years?|five\s+years?|relevant|ai\s+replace/i.test(effectiveText)
          ) {
            rawAssistantText = buildHonestFiveYearRelevanceAnswer();
          } else if (intentClassification.intent === 'cv_advice') {
            const cvReview = await reviewUserCv({ cvText: '', profile: aiCtx.profile });
            rawAssistantText = `${cvReview.encouragement}\n\n**By hand vs with AI:** ${cvReview.byHandVsAiPlaybook.summary}`;
          } else {
            const st = stateSnapshot.currentStage;
            rawAssistantText =
              `Live AI models are temporarily busy right now, so I'm answering directly from your saved CS state at **${nowObj.localTime12h} (${nowObj.timezone})**.\n\n` +
              `You're on **${st?.title || 'JavaScript Basics I: Variables, Types & Strings'}** (Day ${st?.daysElapsed || 1} of ${st?.plannedDays || 4}). Focus on **${st?.nextTopic?.title || 'const vs let'}** and tell me whenever you'd like tiny exercises or a timer.`;
          }
        }
      }

      if (typeof onEvent === 'function') {
        onEvent('delta', { delta: rawAssistantText });
      }
    }
  }

  const { cleanText, memoryFacts, targetedForm } = parseStructuredMarkers(rawAssistantText);
  let safeContent = (cleanText || rawAssistantText || '').trim();
  if (latestTimerUpdate && collectedToolLogs.some((t) => t.toolName === 'start_timer' && t.ok)) {
    safeContent = reconcileTimerReplyText(safeContent, latestTimerUpdate, nowObj);
  }
  if (!safeContent) {
    if (collectedToolLogs.length > 0) {
      const lastTool = collectedToolLogs[collectedToolLogs.length - 1];
      safeContent =
        buildDeterministicToolReply({
          toolName: lastTool.toolName,
          execData: lastTool.toolName === 'start_timer' ? { timer: latestTimerUpdate } : {},
          ok: lastTool.ok,
          stateSnapshot,
          nowObj,
        }) ||
        `Done — ${collectedToolLogs.map((t) => t.resultSummary).filter(Boolean).join('. ')}.`;
    } else {
      const st = stateSnapshot.currentStage;
      safeContent = `Right now (${nowObj.localTime12h} ${nowObj.timezone}) you're on **${st?.title || 'JavaScript Basics I: Variables, Types & Strings'}** (Day ${st?.daysElapsed || 1} of ${st?.plannedDays || 4}). Focus on **${st?.nextTopic?.title || 'your next topic'}** and tell me whenever you'd like a 25-minute timer.`;
    }
    if (typeof onEvent === 'function') {
      onEvent('delta', { delta: safeContent });
    }
  }

  if (memoryFacts.length > 0 && emotionalState.level !== 'persistent_low_mood') {
    profile = await CsMentorProfile.findOne({ userId });
    if (profile) {
      const existingFacts = new Set(profile.memoryFacts.map((m) => m.fact.toLowerCase()));
      let changed = false;
      for (const mf of memoryFacts) {
        if (!existingFacts.has(mf.fact.toLowerCase())) {
          profile.memoryFacts.unshift({
            ...mf,
            sourceThreadId: thread._id,
          });
          changed = true;
        }
      }
      if (changed) {
        profile.memoryFacts = profile.memoryFacts.slice(0, 80);
        await profile.save();
      }
    }
  }

  const savedAssistantMsg = await CsMentorMessage.create({
    userId,
    threadId: thread._id,
    role: 'assistant',
    content: safeContent,
    quickAction: quickAction?.id || null,
    sources: researchData.results,
    targetedForm,
    modelUsed,
    cards: collectedCards,
    toolCalls: collectedToolLogs,
    voiceUsed: activeVoice,
  });

  thread.lastMessageAt = new Date(nowObj.epochMs);
  thread.messageCount = (thread.messageCount || 0) + 1;
  await thread.save();

  maybeUpdateRollingSummary(thread, userId).catch(() => {});
  extractAndSaveMemoriesFromTurn({
    userId,
    userMessage: effectiveText,
    source: 'app',
    useLlm: false,
  }).catch(() => {});

  return {
    thread: thread.toJSON(),
    userMessage: savedUserMsg.toJSON(),
    assistantMessage: savedAssistantMsg.toJSON(),
    extractedMemoryFacts: memoryFacts,
    sources: researchData.results,
    cards: collectedCards,
    toolCalls: collectedToolLogs,
    activeTimer: latestTimerUpdate !== undefined ? latestTimerUpdate : stateSnapshot.runningTimer,
    now: nowObj,
  };
}
