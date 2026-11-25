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
  getCsShellBootstrap,
  updateMentorPreferences,
} from '../services/csMentorChat.service.js';
import {
  runServerTimerAction,
  acceptOrRejectPlanVersion,
  executeMentorTool,
} from '../services/csMentorTools.service.js';
import {
  completeConversationalOnboarding,
  getOptionalDiagnosticQuestions,
  submitOptionalDiagnostic,
  skipOptionalDiagnostic,
  transitionStageStatus,
} from '../services/csStageEngine.service.js';
import {
  startStageTest,
  getActiveStageTest,
  getStageTestHistoryAndMastery,
  gradeAndSubmitStageTest,
  completeRevisionTask,
} from '../services/csStageTest.service.js';
import {
  getOrBuildLesson,
  stampLessonCodeExampleVerified,
  submitLessonRecapQuiz,
} from '../services/csLesson.service.js';
import {
  getProjectCatalogForUser,
  checkProjectRequestGate,
} from '../services/csProjectGate.service.js';
import {
  getPortfolioOverviewForUser,
  updatePortfolioStandardOverride,
  runPortfolioReview,
} from '../services/csPortfolio.service.js';
import {
  buildCareerAssessment,
  maybeEmitProactiveCareerCheckIn,
  proposeAdjacentPathPlan,
  evaluateAndSaveFriendNote,
  incorporateFriendNoteIntoPlan,
  listFriendNotes,
  updateCareerCounsellorSettings,
} from '../services/csCareerCounsellor.service.js';
import { CsPortfolioReview } from '../models/CsPortfolioReview.js';
import { ApiError } from '../utils/ApiError.js';
import { CsPlanVersion } from '../models/CsPlanVersion.js';
import { CsNudge } from '../models/CsNudge.js';
import { CsToolAuditLog } from '../models/CsToolAuditLog.js';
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
  getWebPushCapabilityReport,
  deliverProactiveNudge,
  runProactiveNudgeSweep,
  handleNudgeUserAction,
  markAllNudgesRead,
} from '../services/csProactiveNudges.service.js';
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

import {
  listMentorMemories,
  upsertMentorMemory,
  updateMentorMemory,
  deleteMentorMemory,
  MEMORY_ARCHITECTURE_EXPLANATION,
} from '../services/csMemory.service.js';
import { reviewUserCv } from '../services/csCvAndGuidance.service.js';
import { verifyAndListCertificates } from '../services/csCertificates.service.js';
import { computeAdaptiveSessionRecommendation } from '../config/csSessionCadence.js';
import {
  buildCareerNavigatorSnapshot,
  evaluateOpportunityWithRubric,
  reviewLinkedInProfile,
} from '../services/csCareerNavigator.service.js';
import {
  getBuildStandardsAndReadiness,
  inspectGithubRepository,
} from '../services/csBuildRubric.service.js';
import {
  getOpportunitiesHubBootstrap,
  searchOsmBusinesses,
  auditBusinessWebsite,
  startSiteAuditJob,
  getSiteAuditJob,
  verifyStandaloneLeadOrJob,
  getOrCreateOpportunityProfile,
  updateOpportunityProfile,
  runMultiSourceLeadDiscovery,
  importLeadsFromCsv,
  pasteUrlAuditAndSaveLead,
  generateDraftsForSavedLead,
  checkOverpassEndpointsHealth,
} from '../services/csOpportunitiesHub.service.js';
import {
  CsOpportunityLead,
  LEAD_SOURCES,
  PIPELINE_STATUSES,
} from '../models/CsOpportunityLead.js';
import { sanitizePublicBusinessEmail, sanitizePublicUrl, stripPersonalData } from '../services/leadAdapters/leadSchema.js';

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
  let streamCompleted = false;
  res.on('close', () => {
    if (!streamCompleted && !res.writableFinished) {
      console.warn('[CS SSE] Client closed SSE before stream completed');
      controller.abort();
    }
  });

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
    streamCompleted = true;
    sendSse('done', result);
  } catch (err) {
    console.error('[CS SSE Error]', err?.message || err);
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

// =============================================================================
// Phase C1: Chat-First Shell Bootstrap, Server Timer, Plan Versions, Nudges & Audit
// =============================================================================
export const getShellBootstrap = asyncHandler(async (req, res) => {
  const data = await getCsShellBootstrap(req.user._id, req.user);
  return sendOk(res, 200, data);
});

export const patchMentorPreferences = asyncHandler(async (req, res) => {
  const data = await updateMentorPreferences(req.user._id, req.body || {}, req.user);
  return sendOk(res, 200, data, 'Preferences saved');
});

export const getServerTimer = asyncHandler(async (req, res) => {
  const data = await runServerTimerAction(req.user._id, 'get', {}, req.user.timezone);
  return sendOk(res, 200, data);
});

export const postStartServerTimer = asyncHandler(async (req, res) => {
  const data = await runServerTimerAction(
    req.user._id,
    'start',
    { ...(req.body || {}), source: 'today_strip' },
    req.user.timezone
  );
  return sendOk(res, 200, data, 'Timer started');
});

export const postPauseServerTimer = asyncHandler(async (req, res) => {
  const action = req.body?.action === 'resume' ? 'resume' : 'pause';
  const data = await runServerTimerAction(req.user._id, action, {}, req.user.timezone);
  return sendOk(res, 200, data, `Timer ${action}d`);
});

export const postStopServerTimer = asyncHandler(async (req, res) => {
  const data = await runServerTimerAction(req.user._id, 'stop', req.body || {}, req.user.timezone);
  return sendOk(res, 200, data, 'Study session logged');
});

export const getPlanVersions = asyncHandler(async (req, res) => {
  const plans = await CsPlanVersion.find({ userId: req.user._id }).sort({ version: -1 }).limit(20).lean();
  return sendOk(res, 200, { plans });
});

export const postDecidePlanVersion = asyncHandler(async (req, res) => {
  const decision = req.body?.decision === 'reject' ? 'reject' : 'accept';
  const data = await acceptOrRejectPlanVersion(
    req.user._id,
    req.params.planId,
    { decision },
    req.user.timezone
  );
  return sendOk(res, 200, data, decision === 'accept' ? 'Plan accepted & applied' : 'Plan adjustment kept unchanged');
});

export const getNudgesInbox = asyncHandler(async (req, res) => {
  const [nudges, unreadNudgeCount] = await Promise.all([
    CsNudge.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(30).lean(),
    CsNudge.countDocuments({ userId: req.user._id, status: 'delivered', readAt: null }),
  ]);
  return sendOk(res, 200, {
    nudges,
    unreadNudgeCount,
    webPushStatus: getWebPushCapabilityReport(),
  });
});

export const postNudgeAction = asyncHandler(async (req, res) => {
  const action = req.body?.action || 'dismiss';
  const result = await handleNudgeUserAction({
    userId: req.user._id,
    nudgeId: req.params.nudgeId,
    action,
    snoozeHours: req.body?.snoozeHours,
    muteHours: req.body?.muteHours,
  });
  return sendOk(res, 200, result);
});

export const postNudgeTrigger = asyncHandler(async (req, res) => {
  const result = await deliverProactiveNudge({
    userId: req.user._id,
    user: req.user,
    nudgeType: req.body?.nudgeType || null,
    explicitNow: req.body?.explicitNow || null,
    title: req.body?.title || '',
    messageText: req.body?.messageText || '',
    triggerReason: req.body?.triggerReason || '',
    bypassSleepingHours: Boolean(req.body?.bypassSleepingHours),
    bypassCap: Boolean(req.body?.bypassCap),
    bypassMute: Boolean(req.body?.bypassMute),
    bypassTypeToggle: Boolean(req.body?.bypassTypeToggle),
  });
  return sendOk(res, 200, result);
});

export const postNudgeSweep = asyncHandler(async (req, res) => {
  const result = await runProactiveNudgeSweep({
    userId: req.user._id,
    nowDate: req.body?.explicitNow || null,
  });
  return sendOk(res, 200, result);
});

export const postMarkAllNudgesRead = asyncHandler(async (req, res) => {
  const result = await markAllNudgesRead(req.user._id);
  return sendOk(res, 200, result);
});

export const getNudgesVapidStatus = asyncHandler(async (req, res) => {
  return sendOk(res, 200, { webPushStatus: getWebPushCapabilityReport() });
});

export const getToolAuditLogs = asyncHandler(async (req, res) => {
  const logs = await CsToolAuditLog.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(40).lean();
  return sendOk(res, 200, { logs });
});

// =============================================================================
// Phase C2: Stages State Machine, Conversational Onboarding, Diagnostic & Plans
// =============================================================================
export const postConversationalOnboarding = asyncHandler(async (req, res) => {
  const data = await completeConversationalOnboarding(
    req.user._id,
    req.body || {},
    req.user.timezone,
    req.user
  );
  return sendOk(res, 200, data, 'Starter plan generated for your review');
});

export const getOptionalDiagnostic = asyncHandler(async (req, res) => {
  const data = getOptionalDiagnosticQuestions();
  return sendOk(res, 200, data);
});

export const postSubmitDiagnostic = asyncHandler(async (req, res) => {
  const answers = req.body?.answers !== undefined ? req.body.answers : req.body || {};
  const data = await submitOptionalDiagnostic(req.user._id, answers, req.user.timezone, req.user);
  return sendOk(res, 200, data, 'Placement check completed');
});

export const postSkipDiagnostic = asyncHandler(async (req, res) => {
  const data = await skipOptionalDiagnostic(req.user._id);
  return sendOk(res, 200, data, 'Skipped placement check — starting at Stage 1');
});

export const postProposePlanVersion = asyncHandler(async (req, res) => {
  const result = await executeMentorTool({
    userId: req.user._id,
    user: req.user,
    toolName: 'update_plan',
    rawArgs: req.body || {},
    timezone: req.user.timezone,
  });
  if (!result.ok) {
    throw ApiError.badRequest(result.error || 'Could not propose plan');
  }
  return sendOk(
    res,
    201,
    { plan: result.data?.proposedPlan || null, card: result.card || null },
    'Proposed plan created — awaiting Accept/Adjust'
  );
});

export const postStageTransition = asyncHandler(async (req, res) => {
  const { nextStatus, scorePct, missedConcepts, passMarkPct, reason } = req.body || {};
  const data = await transitionStageStatus(req.user._id, req.params.stageId, nextStatus, {
    scorePct,
    missedConcepts,
    passMarkPct,
    reason,
    timezone: req.user.timezone,
  });
  return sendOk(res, 200, data, `Stage updated to ${data.stage?.status}`);
});

// =============================================================================
// Phase C3: Non-Repeating Stage Tests, Revision Loop & Concept Mastery
// =============================================================================
export const postStartStageTest = asyncHandler(async (req, res) => {
  const { stageId, useLlm } = req.body || {};
  const data = await startStageTest(req.user._id, stageId || null, {
    timezone: req.user.timezone,
    useLlm: useLlm === true,
  });
  return sendOk(res, 200, data, 'Stage test ready');
});

export const getActiveTest = asyncHandler(async (req, res) => {
  const data = await getActiveStageTest(req.user._id, req.query?.stageId || null);
  return sendOk(res, 200, data);
});

export const getTestHistory = asyncHandler(async (req, res) => {
  const data = await getStageTestHistoryAndMastery(req.user._id, req.query?.stageId || null);
  return sendOk(res, 200, data);
});

export const postSubmitStageTest = asyncHandler(async (req, res) => {
  const { answers, useLlm } = req.body || {};
  const data = await gradeAndSubmitStageTest(
    req.user._id,
    req.params.attemptId,
    { answers: answers || [] },
    {
      timezone: req.user.timezone,
      useLlm: useLlm !== false,
    }
  );
  return sendOk(
    res,
    200,
    data,
    data.passed ? `Stage passed with ${data.scorePct}%!` : `Scored ${data.scorePct}% — targeted revision assigned`
  );
});

export const postCompleteRevisionTask = asyncHandler(async (req, res) => {
  const data = await completeRevisionTask(req.user._id, req.params.taskId, req.body || {}, {
    timezone: req.user.timezone,
  });
  return sendOk(
    res,
    200,
    data,
    data.completed
      ? data.readyForRetest
        ? 'All revisions finished — fresh retest unlocked!'
        : 'Revision task completed'
      : 'Check question needs another try'
  );
});

// =============================================================================
// Phase C4: Plain-Language Lessons, Code Sandbox Verification & Project Gates
// =============================================================================
export const postOpenPlainLesson = asyncHandler(async (req, res) => {
  const { topicKey, topicId, topicTitle, depthLevel, stageId, useLlm, forceRefresh } =
    req.body || {};
  const data = await getOrBuildLesson({
    topicKey: topicKey || topicId || '',
    topicTitle: topicTitle || '',
    depthLevel: depthLevel || 'standard',
    stageId: stageId || '',
    useLlm: useLlm !== false,
    forceRefresh: forceRefresh === true,
    userId: req.user._id,
  });
  return sendOk(res, 200, data, 'Lesson loaded');
});

export const postVerifyLessonExample = asyncHandler(async (req, res) => {
  const { topicKey, topicId, depthLevel, exampleId, actualOutput, sandboxVersion } =
    req.body || {};
  if (!exampleId) {
    throw ApiError.badRequest('exampleId is required to verify code example output');
  }
  const data = await stampLessonCodeExampleVerified({
    topicKey: topicKey || topicId || '',
    depthLevel: depthLevel || 'standard',
    exampleId,
    actualOutput: actualOutput ?? '',
    sandboxVersion,
  });
  return sendOk(
    res,
    200,
    data,
    data.matched
      ? 'Code output matched expected output — verified!'
      : 'Output differed from expected output'
  );
});

export const postSubmitLessonQuiz = asyncHandler(async (req, res) => {
  const { topicKey, topicId, depthLevel, answers } = req.body || {};
  const data = await submitLessonRecapQuiz({
    userId: req.user._id,
    topicKey: topicKey || topicId || '',
    depthLevel: depthLevel || 'standard',
    answers: answers || [],
  });
  return sendOk(
    res,
    200,
    data,
    data.passed
      ? `Recap passed (${data.scorePct}%) — concept mastery updated`
      : `Scored ${data.scorePct}% — review the explanations and retry`
  );
});

export const getGatedProjectCatalog = asyncHandler(async (req, res) => {
  const data = await getProjectCatalogForUser(req.user._id, req.user.timezone);
  return sendOk(res, 200, data);
});

export const postCheckProjectGate = asyncHandler(async (req, res) => {
  const { projectId, query } = req.body || {};
  const data = await checkProjectRequestGate(req.user._id, {
    projectId: projectId || '',
    query: query || '',
    timezone: req.user.timezone,
  });
  return sendOk(res, 200, data);
});

// =============================================================================
// Phase C5: Portfolio Guidance, Config Standard & Evidence-Based Review
// =============================================================================
export const getPortfolioOverview = asyncHandler(async (req, res) => {
  const data = await getPortfolioOverviewForUser(req.user._id);
  return sendOk(res, 200, data);
});

export const patchPortfolioStandard = asyncHandler(async (req, res) => {
  const data = await updatePortfolioStandardOverride(req.user._id, req.body || {});
  return sendOk(res, 200, data, 'Portfolio standard updated');
});

export const postPortfolioReview = asyncHandler(async (req, res) => {
  const {
    targetType,
    archetypeKey,
    projectTitle,
    githubUrl,
    liveUrl,
    notes,
    useLlm,
  } = req.body || {};

  if (!githubUrl && !liveUrl && !notes) {
    throw ApiError.badRequest(
      'Provide a GitHub profile/repo URL, a live demo URL, or build notes to review.'
    );
  }

  const data = await runPortfolioReview(
    req.user._id,
    {
      targetType: targetType || '',
      archetypeKey: archetypeKey || 'general',
      projectTitle: projectTitle || '',
      githubUrl: githubUrl || '',
      liveUrl: liveUrl || '',
      notes: notes || '',
      useLlm: useLlm !== false,
    },
    { timezone: req.user.timezone }
  );

  return sendOk(
    res,
    201,
    data,
    data.review?.isGoodYet
      ? `Portfolio-ready (${data.review.deterministicScore}/100)!`
      : `Honest review complete (${data.review?.deterministicScore ?? 0}/100 — ${data.review?.verdictLabel})`
  );
});

export const getPortfolioReviews = asyncHandler(async (req, res) => {
  const reviews = await CsPortfolioReview.find({ userId: req.user._id })
    .sort({ createdAt: -1 })
    .limit(30)
    .lean();
  return sendOk(res, 200, { reviews });
});

// =============================================================================
// Phase C6: Career Counsellor in Chat & Friend Advice Evaluation
// =============================================================================
export const getCareerAssessment = asyncHandler(async (req, res) => {
  const data = await buildCareerAssessment({
    userId: req.user._id,
    user: req.user,
    concern: req.query?.concern || '',
    focusArea: req.query?.focusArea || '',
    timezone: req.user.timezone,
    useLiveSearch: req.query?.useLiveSearch !== 'false',
  });
  return sendOk(res, 200, data);
});

export const postProactiveCareerCheckIn = asyncHandler(async (req, res) => {
  const data = await maybeEmitProactiveCareerCheckIn(req.user._id, req.user, null, {
    force: req.body?.force === true,
    reason: req.body?.reason || '',
    useLiveSearch: req.body?.useLiveSearch === true,
  });
  return sendOk(res, 200, data, data.sent ? 'Proactive career check-in posted to chat' : 'No proactive check-in due');
});

export const postProposeAdjacentPath = asyncHandler(async (req, res) => {
  const data = await proposeAdjacentPathPlan(req.user._id, {
    pathKey: req.body?.pathKey,
    threadId: req.body?.threadId || null,
    timezone: req.user.timezone,
  });
  return sendOk(res, 201, data, 'Career path focus plan proposed for your approval');
});

export const getFriendNotes = asyncHandler(async (req, res) => {
  const notes = await listFriendNotes(req.user._id);
  return sendOk(res, 200, { notes });
});

export const postEvaluateFriendNote = asyncHandler(async (req, res) => {
  const data = await evaluateAndSaveFriendNote({
    userId: req.user._id,
    user: req.user,
    noteText: req.body?.noteText,
    sourceLabel: req.body?.sourceLabel || 'Friend',
    threadId: req.body?.threadId || null,
    timezone: req.user.timezone,
    useLlm: req.body?.useLlm !== false,
  });
  return sendOk(res, 201, data, `Friend note screened (${data.friendNote.relevanceVerdict})`);
});

export const postIncorporateFriendNote = asyncHandler(async (req, res) => {
  const data = await incorporateFriendNoteIntoPlan(req.user._id, req.params.noteId, {
    timezone: req.user.timezone,
  });
  return sendOk(res, 201, data, 'Proposed updated plan card from friend advice');
});

export const patchCareerSettings = asyncHandler(async (req, res) => {
  const data = await updateCareerCounsellorSettings(req.user._id, req.body || {});
  return sendOk(res, 200, data, 'Career counsellor settings updated');
});

// =============================================================================
// Phase A2: Layered Unified Memory CRUD, CV/BSc Review, Verified Certificates & Adaptive Cadence
// =============================================================================
export const getMentorMemories = asyncHandler(async (req, res) => {
  const memories = await listMentorMemories(req.user._id);
  return sendOk(res, 200, {
    memories,
    howItWorks: MEMORY_ARCHITECTURE_EXPLANATION,
  });
});

export const postMentorMemory = asyncHandler(async (req, res) => {
  const result = await upsertMentorMemory({
    userId: req.user._id,
    category: req.body?.category || 'goal',
    fact: req.body?.fact || '',
    source: 'manual',
    explicitSaveRequested: true,
  });
  return sendOk(res, 201, result, result.saved ? 'Memory saved' : 'Skipped sensitive or duplicate memory');
});

export const patchMentorMemory = asyncHandler(async (req, res) => {
  const memory = await updateMentorMemory(req.user._id, req.params.memoryId, req.body || {});
  return sendOk(res, 200, { memory }, 'Memory updated');
});

export const deleteMentorMemoryItem = asyncHandler(async (req, res) => {
  const result = await deleteMentorMemory(req.user._id, req.params.memoryId);
  return sendOk(res, 200, result, 'Memory removed');
});

export const postCvReview = asyncHandler(async (req, res) => {
  const profile = await getOrCreateProfile(req.user._id, req.user);
  const review = await reviewUserCv({
    cvText: req.body?.cvText || '',
    targetRoles: req.body?.targetRoles,
    profile,
  });
  if (review.hasCvText && Number.isFinite(review.atsReadinessScore)) {
    profile.education = {
      ...(profile.education || {}),
      cvStatus: 'active',
      lastCvReviewScore: review.atsReadinessScore,
    };
    await profile.save();
  }
  return sendOk(res, 200, { review });
});

export const getVerifiedCertificates = asyncHandler(async (req, res) => {
  const certificates = await verifyAndListCertificates({
    track: req.query?.track || null,
    maxCostType: req.query?.maxCostType || null,
    skipLiveHttp: req.query?.skipLiveHttp === 'true',
  });
  return sendOk(res, 200, { certificates });
});

export const getSessionCadence = asyncHandler(async (req, res) => {
  const profile = await getOrCreateProfile(req.user._id, req.user);
  const stageOrder = Number(req.query?.stageOrder || 1);
  const cadence = computeAdaptiveSessionRecommendation({
    stageOrder,
    dailyAvailableHours: profile.onboarding?.dailyAvailableHours || 3,
  });
  return sendOk(res, 200, { cadence });
});

// =============================================================================
// Phase A3: Career Navigator (M8 11-Hustle Rubric) & Assisted LinkedIn Review (M12)
// =============================================================================
export const getCareerNavigator = asyncHandler(async (req, res) => {
  const navigator = await buildCareerNavigatorSnapshot(req.user._id, req.user.timezone);
  return sendOk(res, 200, { navigator });
});

export const postEvaluateCareerOpportunity = asyncHandler(async (req, res) => {
  const evaluation = evaluateOpportunityWithRubric({
    title: req.body?.title || '',
    description: req.body?.description || '',
    customScores: req.body?.customScores || null,
  });
  return sendOk(res, 200, { evaluation });
});

export const postLinkedInReview = asyncHandler(async (req, res) => {
  const review = await reviewLinkedInProfile({
    userId: req.user._id,
    linkedinUrl: req.body?.linkedinUrl || '',
    headline: req.body?.headline || '',
    about: req.body?.about || '',
    experience: req.body?.experience || '',
    skills: req.body?.skills || '',
    projects: req.body?.projects || '',
    pastedFullText: req.body?.pastedFullText || '',
    pdfBuffer: req.file?.buffer || null,
    skipLlm: req.body?.skipLlm === true || req.body?.skipLlm === 'true',
  });
  return sendOk(res, 200, { review });
});

// =============================================================================
// Phase A4: World-Standard CS Build Page Rubric, Standards & GitHub Inspector (M9)
// =============================================================================
export const getBuildStandards = asyncHandler(async (req, res) => {
  const standards = await getBuildStandardsAndReadiness(req.user._id, req.user.timezone);
  return sendOk(res, 200, { standards });
});

export const postInspectBuildRepo = asyncHandler(async (req, res) => {
  const inspection = await inspectGithubRepository(req.body?.repoUrl || '');
  return sendOk(res, 200, { inspection });
});

// =============================================================================
// Phase A5: Online Opportunities 4th CS Hub (OSM Lead Finder, Audits, Pricing, Drafts)
// =============================================================================
export const getOpportunitiesHubOverview = asyncHandler(async (req, res) => {
  const hub = await getOpportunitiesHubBootstrap(req.user._id);
  return sendOk(res, 200, { hub });
});

export const postOpportunitiesOsmSearch = asyncHandler(async (req, res) => {
  const result = await searchOsmBusinesses({
    cityId: req.body?.cityId || 'cotonou_bj',
    category: req.body?.category || 'all',
    skipCache: Boolean(req.body?.forceRefresh),
  });
  return sendOk(res, 200, result);
});

export const postDiscoverMultiSourceLeads = asyncHandler(async (req, res) => {
  const result = await runMultiSourceLeadDiscovery({
    userId: req.user._id,
    sources: Array.isArray(req.body?.sources) && req.body.sources.length ? req.body.sources : ['osm_overpass'],
    cityId: req.body?.cityId || 'cotonou_bj',
    category: req.body?.category || 'all',
    limitPerSource: Math.min(50, Math.max(5, Number(req.body?.limitPerSource) || 25)),
    forceRefresh: Boolean(req.body?.forceRefresh),
  });
  return sendOk(res, 200, result);
});

export const getOpportunitiesTargetProfile = asyncHandler(async (req, res) => {
  const profile = await getOrCreateOpportunityProfile(req.user._id);
  return sendOk(res, 200, { profile });
});

export const patchOpportunitiesTargetProfile = asyncHandler(async (req, res) => {
  const profile = await updateOpportunityProfile(req.user._id, req.body || {});
  return sendOk(res, 200, { profile }, 'Target Profile & Rate Card updated');
});

export const getOpportunitiesOverpassHealth = asyncHandler(async (_req, res) => {
  const endpoints = await checkOverpassEndpointsHealth();
  return sendOk(res, 200, { endpoints });
});

export const postImportOpportunitiesCsv = asyncHandler(async (req, res) => {
  const result = await importLeadsFromCsv({
    userId: req.user._id,
    csvText: req.body?.csvText || '',
  });
  return sendOk(res, 201, result, `Imported ${result.importedCount} lead(s) from CSV`);
});

export const postPasteUrlOpportunitiesLead = asyncHandler(async (req, res) => {
  const result = await pasteUrlAuditAndSaveLead({
    userId: req.user._id,
    websiteUrl: req.body?.websiteUrl || '',
    businessName: req.body?.businessName || '',
    country: req.body?.country || 'Nigeria',
  });
  return sendOk(res, 201, result, 'Site audited & saved to Lead Pipeline');
});

export const postGenerateLeadDrafts = asyncHandler(async (req, res) => {
  const lead = await generateDraftsForSavedLead({
    userId: req.user._id,
    leadId: req.params.leadId,
  });
  if (!lead) throw ApiError.notFound('Opportunity lead not found');
  return sendOk(res, 200, { lead }, 'Offers & bilingual EN/FR drafts generated');
});

export const postOpportunitiesAuditSite = asyncHandler(async (req, res) => {
  const auditRes = await auditBusinessWebsite(req.body?.websiteUrl || '', {
    userId: req.user._id,
    businessName: req.body?.businessName || 'Business',
    country: req.body?.country || 'Nigeria',
    forceRerun: Boolean(req.body?.forceRerun),
  });

  if (req.body?.leadId) {
    const updated = await CsOpportunityLead.findOneAndUpdate(
      { _id: req.body.leadId, userId: req.user._id },
      {
        $set: {
          websiteUrl: auditRes.websiteUrl,
          audit: auditRes.audit,
          auditReport: auditRes.report,
          evidenceSummary: auditRes.evidenceSummary,
          verification: auditRes.verification,
          scores: auditRes.scores,
          outreachDraftEn: auditRes.outreachDraftEn,
          outreachDraftFr: auditRes.outreachDraftFr,
          markdownReport: auditRes.markdownReport,
          status: 'draft_ready',
        },
      },
      { new: true }
    );
    return sendOk(res, 200, { ...auditRes, lead: updated });
  }

  return sendOk(res, 200, auditRes);
});

export const postStartOpportunitiesAuditJob = asyncHandler(async (req, res) => {
  const job = await startSiteAuditJob({
    userId: req.user._id,
    websiteUrl: req.body?.websiteUrl || '',
    businessName: req.body?.businessName || 'Business',
    country: req.body?.country || 'Nigeria',
    forceRerun: Boolean(req.body?.forceRerun),
    leadId: req.body?.leadId || null,
  });
  return sendOk(res, 202, { job });
});

export const getOpportunitiesAuditJobStatus = asyncHandler(async (req, res) => {
  const job = getSiteAuditJob(req.params.jobId, req.user._id);
  if (!job) throw ApiError.notFound('Audit job not found');
  return sendOk(res, 200, { job });
});

export const postVerifyOpportunityLead = asyncHandler(async (req, res) => {
  const result = await verifyStandaloneLeadOrJob({
    userId: req.user._id,
    leadType: req.body?.leadType === 'job' ? 'job' : 'business',
    businessName: req.body?.businessName || '',
    websiteUrl: req.body?.websiteUrl || '',
    country: req.body?.country || 'Nigeria',
    jobPostText: req.body?.jobPostText || '',
    contactEmail: req.body?.contactEmail || '',
    contactChannel: req.body?.contactChannel || '',
    statedPay: req.body?.statedPay || '',
    auditSiteIfUrlPresent: req.body?.auditSiteIfUrlPresent !== false,
  });
  return sendOk(res, 200, result);
});

export const patchOpportunitiesLeadScoreOverride = asyncHandler(async (req, res) => {
  const rawOverride = req.body?.manualOverride;
  const overrideReason = String(req.body?.overrideReason || '').trim().slice(0, 400);
  const existing = await CsOpportunityLead.findOne({
    _id: req.params.leadId,
    userId: req.user._id,
  });
  if (!existing) throw ApiError.notFound('Opportunity lead not found');

  const baseScores = existing.scores?.toObject?.() || existing.scores || {};
  const manualOverride =
    rawOverride === null || rawOverride === undefined || rawOverride === ''
      ? null
      : Math.max(0, Math.min(100, Math.round(Number(rawOverride))));
  const effectiveScore =
    manualOverride !== null
      ? manualOverride
      : typeof baseScores.composite === 'number'
        ? baseScores.composite
        : null;

  existing.scores = {
    need: baseScores.need ?? null,
    fit: baseScores.fit ?? null,
    trust: baseScores.trust ?? null,
    composite: baseScores.composite ?? null,
    formula: baseScores.formula || 'need × fit × trust',
    manualOverride,
    overrideReason,
    effectiveScore,
  };
  await existing.save();

  return sendOk(res, 200, { lead: existing }, 'Lead score updated');
});

export const postOpportunitiesSaveLead = asyncHandler(async (req, res) => {
  const {
    businessName,
    organisation,
    roleOrNeed = '',
    role_or_need = '',
    websiteUrl = '',
    url = '',
    publicContactUrl = '',
    public_contact_url = '',
    publicPhone = '',
    public_phone = '',
    publicEmail = '',
    public_email = '',
    country = 'Nigeria',
    city = '',
    language = 'EN',
    category = 'business',
    externalOsmId = '',
    externalId = '',
    id = '',
    source = 'manual',
    leadType = 'business',
    description = '',
    postedAt = null,
    posted_at = null,
    evidence = [],
    rawSourceAttribution = '',
    raw_source_attribution = '',
    offers = [],
    notes = '',
    followUpDate = null,
    jobPostText = '',
    audit = null,
    auditReport = null,
    evidenceSummary = null,
    verification = null,
    scores = null,
    markdownReport = '',
    outreachDraftEn = '',
    outreachDraftFr = '',
  } = req.body || {};

  const resolvedName = String(businessName || organisation || '').trim();
  if (!resolvedName) {
    throw ApiError.badRequest('Organisation / business name is required to save a lead.');
  }

  const resolvedUrl = sanitizePublicUrl(websiteUrl || url || '');
  const resolvedContactUrl = sanitizePublicUrl(publicContactUrl || public_contact_url || resolvedUrl);
  const resolvedEmail = sanitizePublicBusinessEmail(publicEmail || public_email || '');
  const resolvedPhone = String(publicPhone || public_phone || '').trim().slice(0, 80);
  const resolvedCountry = String(country || 'Nigeria').trim().slice(0, 80) || 'Nigeria';
  const resolvedSource = LEAD_SOURCES.includes(source) ? source : 'manual';
  const resolvedLang = ['EN', 'FR', 'Other'].includes(language) ? language : 'EN';
  const resolvedExternalId = String(externalId || id || externalOsmId || '').trim().slice(0, 240);

  let resolvedVerification = verification;
  let resolvedScores = scores;
  if (!resolvedVerification && (resolvedUrl || jobPostText || resolvedExternalId)) {
    try {
      const checked = await verifyStandaloneLeadOrJob({
        userId: req.user._id,
        leadType: leadType === 'job' ? 'job' : 'business',
        businessName: resolvedName,
        websiteUrl: resolvedUrl,
        country: resolvedCountry,
        jobPostText,
        contactEmail: resolvedEmail,
        contactChannel: resolvedPhone,
        auditSiteIfUrlPresent: false,
      });
      resolvedVerification = checked.verification;
      resolvedScores = checked.scores;
    } catch {
      // non-fatal
    }
  }

  const normalizedEvidence = Array.isArray(evidence)
    ? evidence
        .filter((e) => e && e.url && e.snippet)
        .slice(0, 8)
        .map((e) => ({
          url: sanitizePublicUrl(e.url) || resolvedContactUrl || 'https://openstreetmap.org',
          snippet: stripPersonalData(e.snippet).slice(0, 480),
        }))
    : [];

  const filterQuery = resolvedExternalId
    ? { userId: req.user._id, externalId: resolvedExternalId }
    : { userId: req.user._id, websiteUrl: resolvedUrl, businessName: resolvedName };

  const lead = await CsOpportunityLead.findOneAndUpdate(
    filterQuery,
    {
      $set: {
        source: resolvedSource,
        leadType: leadType === 'job' ? 'job' : 'business',
        externalId: resolvedExternalId,
        externalOsmId,
        businessName: resolvedName,
        roleOrNeed: String(roleOrNeed || role_or_need || category || '').trim().slice(0, 300),
        category: String(category || 'business').trim().slice(0, 80),
        country: resolvedCountry,
        city: String(city || '').trim().slice(0, 100),
        language: resolvedLang,
        websiteUrl: resolvedUrl,
        publicContactUrl: resolvedContactUrl,
        publicPhone: resolvedPhone,
        publicEmail: resolvedEmail,
        description: stripPersonalData(description).slice(0, 4000),
        postedAt: postedAt || posted_at ? new Date(postedAt || posted_at) : null,
        jobPostText: stripPersonalData(jobPostText).slice(0, 8000),
        ...(normalizedEvidence.length ? { evidence: normalizedEvidence } : {}),
        rawSourceAttribution: String(rawSourceAttribution || raw_source_attribution || '').trim().slice(0, 300),
        ...(Array.isArray(offers) && offers.length ? { offers: offers.slice(0, 5) } : {}),
        ...(typeof notes === 'string' && notes ? { notes: notes.trim().slice(0, 3000) } : {}),
        ...(followUpDate ? { followUpDate: new Date(followUpDate) } : {}),
        ...(audit ? { audit } : {}),
        ...(auditReport ? { auditReport } : {}),
        ...(evidenceSummary ? { evidenceSummary } : {}),
        ...(resolvedVerification ? { verification: resolvedVerification } : {}),
        ...(resolvedScores ? { scores: resolvedScores } : {}),
        ...(markdownReport ? { markdownReport: String(markdownReport).slice(0, 40000) } : {}),
        ...(outreachDraftEn ? { outreachDraftEn } : {}),
        ...(outreachDraftFr ? { outreachDraftFr } : {}),
        status:
          outreachDraftEn || outreachDraftFr
            ? 'drafted'
            : audit
              ? 'verified'
              : resolvedVerification
                ? 'verified'
                : 'new',
      },
    },
    { upsert: true, new: true }
  );
  return sendOk(res, 201, { lead }, 'Business lead saved');
});

export const patchOpportunitiesLeadStatus = asyncHandler(async (req, res) => {
  const updateSet = {};
  if (req.body?.status !== undefined) {
    if (!PIPELINE_STATUSES.includes(req.body.status)) {
      throw ApiError.badRequest('Invalid lead status value.');
    }
    updateSet.status = req.body.status;
  }
  if (typeof req.body?.notes === 'string') {
    updateSet.notes = req.body.notes.trim().slice(0, 3000);
  }
  if (req.body?.followUpDate !== undefined) {
    updateSet.followUpDate = req.body.followUpDate ? new Date(req.body.followUpDate) : null;
  }
  if (Array.isArray(req.body?.offers)) {
    updateSet.offers = req.body.offers.slice(0, 5);
  }
  if (Object.keys(updateSet).length === 0) {
    throw ApiError.badRequest('Nothing to update.');
  }

  const lead = await CsOpportunityLead.findOneAndUpdate(
    { _id: req.params.leadId, userId: req.user._id },
    { $set: updateSet },
    { new: true }
  );
  if (!lead) throw ApiError.notFound('Opportunity lead not found');
  return sendOk(res, 200, { lead });
});

export const deleteOpportunitiesLeadItem = asyncHandler(async (req, res) => {
  const deleted = await CsOpportunityLead.findOneAndDelete({
    _id: req.params.leadId,
    userId: req.user._id,
  });
  if (!deleted) throw ApiError.notFound('Opportunity lead not found');
  return sendOk(res, 200, { deleted: true, id: req.params.leadId }, 'Lead deleted');
});
