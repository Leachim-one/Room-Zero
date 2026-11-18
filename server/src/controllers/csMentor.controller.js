import { asyncHandler } from '../utils/asyncHandler.js';
import { CS_MENTOR_QUICK_ACTIONS, USER_AMBITION_VERBATIM } from '../config/csMentorPrompt.js';
import {
  getOrCreateProfile,
  updateProfileSettings,
  saveOnboarding,
  saveDailyCheckIn,
  saveWeeklyReflection,
  saveTargetedFormResponse,
  listLifeEntries,
  createLifeEntry,
  updateLifeEntry,
  deleteLifeEntry,
  exportAllMentorData,
  deleteSensitiveData,
} from '../services/csMentorProfile.service.js';
import {
  listThreads,
  createThread,
  deleteThread,
  getThreadMessages,
  deleteMemoryFact,
  streamMentorReply,
} from '../services/csMentorChat.service.js';
import {
  getDayLedger,
  logStudySessionAndWrapUp,
  searchLedger,
  generateDayVerdict,
  generatePeriodicSummary,
  listPeriodicSummaries,
} from '../services/csMentorLedger.service.js';
import {
  getDirectionPlans,
  generateDirectionRecommendation,
  acceptDirectionPlan,
  runQuarterlyDirectionReview,
  getCurriculumAuditState,
  runCurriculumAudit,
  decideCurriculumSuggestion,
} from '../services/csDirectionAudit.service.js';
import {
  listOpportunities,
  evaluateOpportunity,
  reEvaluateStandbyOpportunity,
} from '../services/csOpportunity.service.js';
import {
  getTimeCoachOverview,
  planDailySchedule,
  proposeReplan,
  respondToBlockNudge,
  recordSessionFromTimer,
  applyRecommendedAdaptation,
} from '../services/csTimeCoach.service.js';
import {
  getOrGenerateTopicBreakdown,
  listRichProjects,
  generateRichProject,
  updateRichProjectProgress,
} from '../services/csBreakdownProjects.service.js';
import {
  connectGithubToken,
  disconnectGithubToken,
  getGithubStatus,
  listBuildReviews,
  verifyBuildSubmission,
} from '../services/csBuildVerification.service.js';
import {
  syncAndListQuests,
  generateCustomQuest,
  decideQuestStatus,
  askMentorQuestHelp,
} from '../services/csQuests.service.js';
import {
  getNotificationState,
  updateNotificationSettings,
  savePushSubscription,
  recordWhatsappInboundReply,
  sendLockInNotification,
  markNotificationRead,
  runScheduledNotificationSweep,
} from '../services/csNotifications.service.js';
import {
  getMindsetAndMenaceOverview,
  listEntrepreneurIdeas,
  incubateIdeaDump,
  getFocusedLearningPaths,
  toggleFocusedLesson,
  getCommandDashboard,
} from '../services/csMindsetAndPaths.service.js';
import {
  getWealthLadderOverview,
  celebrateRungAchievement,
  customizeWealthLadderPath,
  getFounderLibraryState,
  updateReadingCapConfig,
  startBookWithStageGuard,
  logBookProgressAndChapter,
  getMentalModelsAndJournal,
  applyMentalModelToDecision,
  reviewDecisionRetrospective,
} from '../services/csWealthLibraryMunger.service.js';
import {
  getMoneyOverviewAndLedger,
  getLiveUsdNgnRates,
  updateUserFxPreference,
  logMoneyEntry,
  deleteMoneyEntry,
  migrateExistingUsdToNaira,
} from '../services/csCurrency.service.js';

function sendOk(res, statusCode, data, message = null) {
  return res.status(statusCode).json({
    success: true,
    ...(message ? { message } : {}),
    data,
  });
}

export const getProfile = asyncHandler(async (req, res) => {
  const profile = await getOrCreateProfile(req.user._id, req.user);
  return sendOk(res, 200, {
    profile,
    visionVerbatim: USER_AMBITION_VERBATIM,
    quickActions: CS_MENTOR_QUICK_ACTIONS,
  });
});

export const patchProfile = asyncHandler(async (req, res) => {
  const profile = await updateProfileSettings(req.user._id, req.body, req.user);
  return sendOk(res, 200, { profile }, 'Profile updated');
});

export const postOnboarding = asyncHandler(async (req, res) => {
  const profile = await saveOnboarding(req.user._id, req.body, req.user);
  return sendOk(res, 200, { profile }, 'Onboarding questionnaire saved');
});

export const postDailyCheckIn = asyncHandler(async (req, res) => {
  const result = await saveDailyCheckIn(req.user._id, req.body, req.user.timezone);
  return sendOk(res, 201, result, 'Daily check-in saved');
});

export const postWeeklyReflection = asyncHandler(async (req, res) => {
  const result = await saveWeeklyReflection(req.user._id, req.body, req.user.timezone);
  return sendOk(res, 201, result, 'Weekly reflection saved');
});

export const postTargetedForm = asyncHandler(async (req, res) => {
  const result = await saveTargetedFormResponse(req.user._id, req.body);
  return sendOk(res, 201, result, 'Context response saved');
});

export const getLifeEntries = asyncHandler(async (req, res) => {
  const entries = await listLifeEntries(req.user._id, {
    limit: req.query.limit ? Number(req.query.limit) : 60,
    date: req.query.date || null,
  });
  return sendOk(res, 200, { entries });
});

export const postLifeEntry = asyncHandler(async (req, res) => {
  const entry = await createLifeEntry(req.user._id, req.body, req.user.timezone);
  return sendOk(res, 201, { entry }, 'Personal life entry logged');
});

export const patchLifeEntry = asyncHandler(async (req, res) => {
  const entry = await updateLifeEntry(req.user._id, req.params.entryId, req.body);
  return sendOk(res, 200, { entry }, 'Personal life entry updated');
});

export const removeLifeEntry = asyncHandler(async (req, res) => {
  const result = await deleteLifeEntry(req.user._id, req.params.entryId);
  return sendOk(res, 200, result, 'Personal life entry deleted');
});

export const exportData = asyncHandler(async (req, res) => {
  const bundle = await exportAllMentorData(req.user._id);
  return sendOk(res, 200, bundle);
});

export const wipeLifeOrPrivateData = asyncHandler(async (req, res) => {
  const scope = req.query.scope || req.body?.scope || 'private_only';
  const result = await deleteSensitiveData(req.user._id, scope);
  return sendOk(res, 200, result, 'Requested data deleted permanently');
});

// ── Mentor Threads, Chat Streaming & Memory ──

export const getThreads = asyncHandler(async (req, res) => {
  const threads = await listThreads(req.user._id);
  return sendOk(res, 200, { threads });
});

export const postThread = asyncHandler(async (req, res) => {
  const thread = await createThread(req.user._id, req.body);
  return sendOk(res, 201, { thread });
});

export const removeThread = asyncHandler(async (req, res) => {
  const result = await deleteThread(req.user._id, req.params.threadId);
  return sendOk(res, 200, result);
});

export const getMessages = asyncHandler(async (req, res) => {
  const result = await getThreadMessages(req.user._id, req.params.threadId);
  return sendOk(res, 200, result);
});

export const removeMemoryFact = asyncHandler(async (req, res) => {
  const result = await deleteMemoryFact(req.user._id, req.params.memoryId);
  return sendOk(res, 200, result, 'Memory fact removed');
});

export const streamMentorChat = async (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') res.flushHeaders();

  const sendSse = (eventName, payload) => {
    if (res.writableEnded) return;
    res.write(`event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`);
  };

  const controller = new AbortController();
  req.on('close', () => controller.abort());

  try {
    const result = await streamMentorReply({
      userId: req.user._id,
      user: req.user,
      threadId: req.params.threadId || req.body?.threadId || null,
      userMessage: req.body?.message || '',
      quickActionId: req.body?.quickActionId || null,
      enableWebResearch: req.body?.enableWebResearch || 'auto',
      extraContext: req.body?.extraContext || null,
      signal: controller.signal,
      onEvent: (evt, data) => sendSse(evt, data),
    });
    sendSse('done', result);
  } catch (err) {
    if (!controller.signal.aborted) {
      sendSse('error', { message: err?.message || 'Mentor stream error' });
    }
  } finally {
    if (!res.writableEnded) res.end();
  }
};

// ── CS Progress Ledger & Calendar Extensions ──

export const getLedgerForDate = asyncHandler(async (req, res) => {
  const ledger = await getDayLedger(req.user._id, req.params.date, req.user.timezone);
  return sendOk(res, 200, { ledger });
});

export const postSessionWrapUp = asyncHandler(async (req, res) => {
  const result = await logStudySessionAndWrapUp(req.user._id, req.body, req.user.timezone);
  return sendOk(res, 201, result, 'Session logged to Progress Ledger');
});

export const searchCsLedger = asyncHandler(async (req, res) => {
  const result = await searchLedger(req.user._id, {
    query: req.query.q || '',
    topic: req.query.topic || '',
    project: req.query.project || '',
    type: req.query.type || '',
  });
  return sendOk(res, 200, result);
});

export const postDayVerdict = asyncHandler(async (req, res) => {
  const verdict = await generateDayVerdict(req.user._id, req.params.date, req.user.timezone);
  return sendOk(res, 200, { mentorDayVerdict: verdict });
});

export const getPeriodicSummaries = asyncHandler(async (req, res) => {
  const summaries = await listPeriodicSummaries(req.user._id, {
    periodType: req.query.periodType || null,
  });
  return sendOk(res, 200, { summaries });
});

export const postGenerateSummary = asyncHandler(async (req, res) => {
  const summary = await generatePeriodicSummary(req.user._id, {
    periodType: req.body?.periodType === 'monthly' ? 'monthly' : 'weekly',
    targetDate: req.body?.targetDate || null,
    timezone: req.user.timezone,
  });
  return sendOk(res, 201, { summary });
});

// ── Phase 2: Direction Finder, Curriculum Audit & Opportunity Gatekeeper ──

export const getDirection = asyncHandler(async (req, res) => {
  const data = await getDirectionPlans(req.user._id);
  return sendOk(res, 200, data);
});

export const postGenerateDirection = asyncHandler(async (req, res) => {
  const plan = await generateDirectionRecommendation({
    userId: req.user._id,
    user: req.user,
    focusQuestion: req.body?.focusQuestion || '',
  });
  return sendOk(res, 201, { plan }, 'Direction recommendation ready');
});

export const postAcceptDirection = asyncHandler(async (req, res) => {
  const plan = await acceptDirectionPlan(req.user._id, req.params.planId, req.user.timezone);
  return sendOk(res, 200, { plan }, 'Direction confirmed as active');
});

export const postQuarterlyReview = asyncHandler(async (req, res) => {
  const plan = await runQuarterlyDirectionReview(
    req.user._id,
    req.params.planId,
    req.user.timezone
  );
  return sendOk(res, 200, { plan }, 'Quarterly milestone verdict recorded');
});

export const getAuditState = asyncHandler(async (req, res) => {
  const data = await getCurriculumAuditState(req.user._id);
  return sendOk(res, 200, data);
});

export const postRunCurriculumAudit = asyncHandler(async (req, res) => {
  const data = await runCurriculumAudit(req.user._id, req.user);
  return sendOk(res, 201, data, 'Curriculum audit complete — review suggestions below');
});

export const postDecideSuggestion = asyncHandler(async (req, res) => {
  const data = await decideCurriculumSuggestion(
    req.user._id,
    req.params.suggestionId,
    req.body?.decision,
    req.user.timezone
  );
  return sendOk(
    res,
    200,
    data,
    req.body?.decision === 'accept' ? 'Suggestion accepted & applied' : 'Suggestion rejected'
  );
});

export const getOpportunities = asyncHandler(async (req, res) => {
  const data = await listOpportunities(req.user._id, req.user.timezone);
  return sendOk(res, 200, data);
});

export const postEvaluateOpportunity = asyncHandler(async (req, res) => {
  const data = await evaluateOpportunity({
    userId: req.user._id,
    user: req.user,
    ...req.body,
  });
  return sendOk(res, 201, data, `Opportunity verdict: ${data.opportunity.status.toUpperCase()}`);
});

export const postReEvaluateOpportunity = asyncHandler(async (req, res) => {
  const data = await reEvaluateStandbyOpportunity(
    req.user._id,
    req.params.oppId,
    req.user
  );
  return sendOk(res, 200, data, `Re-evaluated: ${data.opportunity.status.toUpperCase()}`);
});

// =============================================================================
// Phase 3: Adaptive Time Manager & Session Coach (3.6 & 3.12)
// =============================================================================
export const getCoachOverview = asyncHandler(async (req, res) => {
  const data = await getTimeCoachOverview(req.user._id, req.user.timezone, req.query.date || null);
  return sendOk(res, 200, data);
});

export const postPlanDay = asyncHandler(async (req, res) => {
  const schedule = await planDailySchedule(req.user._id, req.body, req.user.timezone);
  return sendOk(res, 200, { schedule }, 'Daily plan updated');
});

export const postProposeReplan = asyncHandler(async (req, res) => {
  const schedule = await proposeReplan(req.user._id, req.body, req.user.timezone);
  return sendOk(res, 200, { schedule }, 'Re-plan proposal ready for your confirmation');
});

export const postNudgeRespond = asyncHandler(async (req, res) => {
  const schedule = await respondToBlockNudge(req.user._id, req.body, req.user.timezone);
  return sendOk(res, 200, { schedule }, 'Updated block plan');
});

export const postCoachSessionComplete = asyncHandler(async (req, res) => {
  const data = await recordSessionFromTimer(req.user._id, req.body, req.user.timezone);
  return sendOk(res, 201, data, data.feedback?.headline || 'Session logged');
});

export const postApplyCoachAdaptation = asyncHandler(async (req, res) => {
  const data = await applyRecommendedAdaptation(req.user._id, req.body, req.user.timezone);
  return sendOk(res, 200, data, 'Applied Mentor cadence adaptation');
});

// =============================================================================
// Phase 4: Topic Breakdown (3.7), Rich Projects (3.8), Build Verifier (3.9), Quests (3.10)
// =============================================================================
export const postTopicBreakdown = asyncHandler(async (req, res) => {
  const data = await getOrGenerateTopicBreakdown(req.user._id, req.body, req.user.timezone);
  return sendOk(res, 200, data);
});

export const getRichProjects = asyncHandler(async (req, res) => {
  const data = await listRichProjects(req.user._id);
  return sendOk(res, 200, data);
});

export const postGenerateRichProject = asyncHandler(async (req, res) => {
  const data = await generateRichProject(req.user._id, req.body, req.user.timezone);
  return sendOk(res, 201, data, 'Detailed project specification generated');
});

export const patchRichProject = asyncHandler(async (req, res) => {
  const data = await updateRichProjectProgress(
    req.user._id,
    req.params.projectId,
    req.body,
    req.user.timezone
  );
  return sendOk(res, 200, data, 'Project updated');
});

export const getGithubConnectorStatus = asyncHandler(async (req, res) => {
  const data = await getGithubStatus(req.user._id);
  return sendOk(res, 200, data);
});

export const postGithubConnect = asyncHandler(async (req, res) => {
  const data = await connectGithubToken(req.user._id, req.body);
  return sendOk(res, 200, data, 'GitHub read-only token stored encrypted');
});

export const deleteGithubConnect = asyncHandler(async (req, res) => {
  const data = await disconnectGithubToken(req.user._id);
  return sendOk(res, 200, data, 'GitHub connection removed');
});

export const getBuildReviews = asyncHandler(async (req, res) => {
  const data = await listBuildReviews(req.user._id);
  return sendOk(res, 200, data);
});

export const postVerifyBuild = asyncHandler(async (req, res) => {
  const data = await verifyBuildSubmission(
    req.user._id,
    req.body,
    req.files,
    req.user.timezone
  );
  return sendOk(
    res,
    201,
    data,
    `Build Review: ${data.review.verdict.status.toUpperCase()} (${data.review.verdict.score}/100)`
  );
});

export const getQuests = asyncHandler(async (req, res) => {
  const data = await syncAndListQuests(req.user._id, req.user.timezone);
  return sendOk(res, 200, data);
});

export const postGenerateQuest = asyncHandler(async (req, res) => {
  const data = await generateCustomQuest(req.user._id, req.body, req.user.timezone);
  return sendOk(res, 201, data, 'New quest generated');
});

export const postDecideQuest = asyncHandler(async (req, res) => {
  const data = await decideQuestStatus(
    req.user._id,
    req.params.questId,
    req.body,
    req.user.timezone
  );
  return sendOk(res, 200, data, `Quest ${data.quest.status}`);
});

export const postAskQuestHelp = asyncHandler(async (req, res) => {
  const data = await askMentorQuestHelp(
    req.user._id,
    req.params.questId,
    req.body?.question,
    req.user.timezone
  );
  return sendOk(res, 200, data);
});

// =============================================================================
// Phase 5: Lock-In Notifications Engine (Section 3.13)
// =============================================================================
export const getNotifications = asyncHandler(async (req, res) => {
  const data = await getNotificationState(req.user._id, req.user);
  return sendOk(res, 200, data);
});

export const patchNotificationSettings = asyncHandler(async (req, res) => {
  const data = await updateNotificationSettings(req.user._id, req.body, req.user);
  return sendOk(res, 200, data, 'Notification preferences saved');
});

export const postPushSubscribe = asyncHandler(async (req, res) => {
  const data = await savePushSubscription(
    req.user._id,
    req.body?.subscription || req.body,
    req.body?.deviceLabel || 'Browser Device'
  );
  return sendOk(res, 200, data, 'Browser Push subscription saved');
});

export const postSendTestNotification = asyncHandler(async (req, res) => {
  const data = await sendLockInNotification(
    req.user._id,
    {
      triggerType: req.body?.triggerType || 'test',
      requestedChannels: Array.isArray(req.body?.channels) ? req.body.channels : null,
      bypassQuietHours: true,
    },
    req.user
  );
  return sendOk(res, 200, data, 'Test lock-in dispatch complete');
});

export const postWhatsappReplyAck = asyncHandler(async (req, res) => {
  const data = await recordWhatsappReply(req.user._id);
  return sendOk(res, 200, data, '24-hour WhatsApp free-form reply window refreshed');
});

export const postMarkNotificationRead = asyncHandler(async (req, res) => {
  const data = await markNotificationRead(req.user._id, req.params.logId);
  return sendOk(res, 200, data, 'Marked as read');
});

export const postNotificationSweep = asyncHandler(async (req, res) => {
  const data = await runScheduledNotificationSweep(req.user._id);
  return sendOk(res, 200, data, 'Notification schedule sweep completed');
});

// =============================================================================
// Phase 6: Mindset & Menace Mode (3.14), Focused Paths (3.15), Command Dashboard (3.16)
// =============================================================================
export const getCsCommandDashboard = asyncHandler(async (req, res) => {
  const data = await getCommandDashboard(req.user._id, req.user.timezone);
  return sendOk(res, 200, data);
});

export const getCsMindset = asyncHandler(async (req, res) => {
  const data = await getMindsetAndMenaceOverview(req.user._id, {
    timezone: req.user.timezone,
    hypeMode: req.query.hype === 'true',
    regenerate: req.query.regenerate === 'true',
  });
  return sendOk(res, 200, data);
});

export const getEntrepreneurIdeas = asyncHandler(async (req, res) => {
  const data = await listEntrepreneurIdeas(req.user._id);
  return sendOk(res, 200, data);
});

export const postIncubateIdeas = asyncHandler(async (req, res) => {
  const data = await incubateIdeaDump(req.user._id, req.body, req.user.timezone);
  return sendOk(res, 201, data, 'Evaluated startup ideas and selected your top starting wedge');
});

export const getFocusedPaths = asyncHandler(async (req, res) => {
  const data = await getFocusedLearningPaths(req.user._id);
  return sendOk(res, 200, data);
});

export const postToggleFocusedLesson = asyncHandler(async (req, res) => {
  const data = await toggleFocusedLesson(
    req.user._id,
    req.body?.lessonId,
    req.body?.completed !== false
  );
  return sendOk(res, 200, data, 'Learning path updated');
});

// =============================================================================
// Phase 7: Wealth Ladder (3.17), Founder Library (3.18), Mental Models (3.19)
// =============================================================================
export const getWealthLadder = asyncHandler(async (req, res) => {
  const data = await getWealthLadderOverview(req.user._id, req.user.timezone);
  return sendOk(res, 200, data);
});

export const postCustomizeWealthLadder = asyncHandler(async (req, res) => {
  const data = await customizeWealthLadderPath(req.user._id, req.user.timezone);
  return sendOk(res, 200, data, 'Wealth Ladder customized to active path');
});

export const postCelebrateRung = asyncHandler(async (req, res) => {
  const data = await celebrateRungAchievement(
    req.user._id,
    req.params.rungIndex,
    req.body,
    req.user.timezone
  );
  return sendOk(res, 200, data, data.celebrationMessage);
});

export const getFounderLibrary = asyncHandler(async (req, res) => {
  const data = await getFounderLibraryState(req.user._id, req.user.timezone);
  return sendOk(res, 200, data);
});

export const patchReadingCap = asyncHandler(async (req, res) => {
  const data = await updateReadingCapConfig(req.user._id, req.body?.capPercent, req.user.timezone);
  return sendOk(res, 200, data, 'Reading cap updated');
});

export const postStartBook = asyncHandler(async (req, res) => {
  const data = await startBookWithStageGuard(
    req.user._id,
    req.params.bookId,
    req.body,
    req.user.timezone
  );
  return sendOk(res, 200, data, 'Started book');
});

export const postLogBookChapter = asyncHandler(async (req, res) => {
  const data = await logBookProgressAndChapter(
    req.user._id,
    req.params.bookId,
    req.body,
    req.user.timezone
  );
  return sendOk(res, 200, data, 'Saved reading progress & action');
});

export const getMentalModels = asyncHandler(async (req, res) => {
  const data = await getMentalModelsAndJournal(req.user._id, req.user.timezone);
  return sendOk(res, 200, data);
});

export const postApplyMentalModel = asyncHandler(async (req, res) => {
  const data = await applyMentalModelToDecision(
    req.user._id,
    req.params.modelId,
    req.body,
    req.user.timezone
  );
  return sendOk(res, 201, data, 'Mental model applied & recorded in Decision Journal');
});

export const postDecisionRetrospective = asyncHandler(async (req, res) => {
  const data = await reviewDecisionRetrospective(
    req.user._id,
    req.params.journalId,
    req.body,
    req.user.timezone
  );
  return sendOk(res, 200, data, 'Retrospective judgment score saved');
});

export const getMoneyOverview = asyncHandler(async (req, res) => {
  const data = await getMoneyOverviewAndLedger(req.user._id, req.user.timezone);
  return sendOk(res, 200, data);
});

export const postRefreshFxRates = asyncHandler(async (req, res) => {
  const rates = await getLiveUsdNgnRates({ forceRefresh: true, timezone: req.user.timezone });
  return sendOk(res, 200, { rates }, 'FX rates refreshed');
});

export const patchMoneyPreferences = asyncHandler(async (req, res) => {
  const data = await updateUserFxPreference(req.user._id, req.body);
  return sendOk(res, 200, data, 'FX preferences saved');
});

export const postLogMoneyEntry = asyncHandler(async (req, res) => {
  const data = await logMoneyEntry(req.user._id, req.body, req.user.timezone);
  return sendOk(res, 201, data, 'Money entry recorded in Naira (₦)');
});

export const deleteMoneyLogEntry = asyncHandler(async (req, res) => {
  const data = await deleteMoneyEntry(req.user._id, req.params.entryId, req.user.timezone);
  return sendOk(res, 200, data, 'Money entry removed');
});

export const postMigrateMoneyToNaira = asyncHandler(async (req, res) => {
  const data = await migrateExistingUsdToNaira({ userId: req.user._id, timezone: req.user.timezone });
  return sendOk(res, 200, data, 'Migrated dollar values to Naira (₦)');
});
