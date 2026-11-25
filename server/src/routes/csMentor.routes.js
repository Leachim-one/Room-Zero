import { Router } from 'express';
import { z } from 'zod';
import multer from 'multer';
import { requireAuth } from '../middleware/auth.middleware.js';
import { requireFeature } from '../middleware/requireFeature.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { LIFE_CATEGORIES } from '../models/PersonalLifeEntry.js';
import { optionalBuildMediaUpload } from '../middleware/csBuildUpload.middleware.js';
import {
  getProfile,
  patchProfile,
  postOnboarding,
  postDailyCheckIn,
  postWeeklyReflection,
  postTargetedForm,
  getLifeEntries,
  postLifeEntry,
  patchLifeEntry,
  removeLifeEntry,
  exportData,
  wipeLifeOrPrivateData,
  getThreads,
  postThread,
  removeThread,
  getMessages,
  removeMemoryFact,
  streamMentorChat,
  getLedgerForDate,
  postSessionWrapUp,
  searchCsLedger,
  postDayVerdict,
  getPeriodicSummaries,
  postGenerateSummary,
  getDirection,
  postGenerateDirection,
  postAcceptDirection,
  postQuarterlyReview,
  getAuditState,
  postRunCurriculumAudit,
  postDecideSuggestion,
  getOpportunities,
  postEvaluateOpportunity,
  postReEvaluateOpportunity,
  getCoachOverview,
  postPlanDay,
  postProposeReplan,
  postNudgeRespond,
  postCoachSessionComplete,
  postApplyCoachAdaptation,
  postTopicBreakdown,
  getRichProjects,
  postGenerateRichProject,
  patchRichProject,
  getGithubConnectorStatus,
  postGithubConnect,
  deleteGithubConnect,
  getBuildReviews,
  postVerifyBuild,
  getQuests,
  postGenerateQuest,
  postDecideQuest,
  postAskQuestHelp,
  getNotifications,
  patchNotificationSettings,
  postPushSubscribe,
  postSendTestNotification,
  postWhatsappReplyAck,
  postMarkNotificationRead,
  postNotificationSweep,
  getCsCommandDashboard,
  getCsMindset,
  getEntrepreneurIdeas,
  postIncubateIdeas,
  getFocusedPaths,
  postToggleFocusedLesson,
  getWealthLadder,
  postCustomizeWealthLadder,
  postCelebrateRung,
  getFounderLibrary,
  patchReadingCap,
  postStartBook,
  postLogBookChapter,
  getMentalModels,
  postApplyMentalModel,
  postDecisionRetrospective,
  getMoneyOverview,
  postRefreshFxRates,
  patchMoneyPreferences,
  postLogMoneyEntry,
  deleteMoneyLogEntry,
  postMigrateMoneyToNaira,
  getShellBootstrap,
  patchMentorPreferences,
  getServerTimer,
  postStartServerTimer,
  postPauseServerTimer,
  postStopServerTimer,
  getPlanVersions,
  postDecidePlanVersion,
  getNudgesInbox,
  postNudgeAction,
  postNudgeTrigger,
  postNudgeSweep,
  postMarkAllNudgesRead,
  getNudgesVapidStatus,
  getToolAuditLogs,
  postConversationalOnboarding,
  getOptionalDiagnostic,
  postSubmitDiagnostic,
  postSkipDiagnostic,
  postProposePlanVersion,
  postStageTransition,
  postStartStageTest,
  getActiveTest,
  getTestHistory,
  postSubmitStageTest,
  postCompleteRevisionTask,
  postOpenPlainLesson,
  postVerifyLessonExample,
  postSubmitLessonQuiz,
  getGatedProjectCatalog,
  postCheckProjectGate,
  getPortfolioOverview,
  patchPortfolioStandard,
  postPortfolioReview,
  getPortfolioReviews,
  getCareerAssessment,
  postProactiveCareerCheckIn,
  postProposeAdjacentPath,
  getFriendNotes,
  postEvaluateFriendNote,
  postIncorporateFriendNote,
  patchCareerSettings,
  getMentorMemories,
  postMentorMemory,
  patchMentorMemory,
  deleteMentorMemoryItem,
  postCvReview,
  getVerifiedCertificates,
  getSessionCadence,
  getCareerNavigator,
  postEvaluateCareerOpportunity,
  postLinkedInReview,
  getBuildStandards,
  postInspectBuildRepo,
  getOpportunitiesHubOverview,
  postOpportunitiesOsmSearch,
  postDiscoverMultiSourceLeads,
  getOpportunitiesTargetProfile,
  patchOpportunitiesTargetProfile,
  getOpportunitiesOverpassHealth,
  postImportOpportunitiesCsv,
  postPasteUrlOpportunitiesLead,
  postGenerateLeadDrafts,
  postOpportunitiesAuditSite,
  postStartOpportunitiesAuditJob,
  getOpportunitiesAuditJobStatus,
  postVerifyOpportunityLead,
  patchOpportunitiesLeadScoreOverride,
  postOpportunitiesSaveLead,
  patchOpportunitiesLeadStatus,
  deleteOpportunitiesLeadItem,
} from '../controllers/csMentor.controller.js';

const router = Router();
router.use(requireAuth);

const lifeEntrySchema = z.object({
  body: z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    category: z.enum(LIFE_CATEGORIES).optional(),
    title: z.string().min(1).max(160),
    notes: z.string().max(2000).optional(),
    mood: z.string().max(60).optional(),
    energyLevel: z.union([z.number().min(1).max(10), z.null(), z.literal('')]).optional(),
    impactOnStudy: z.enum(['none', 'lighter_load', 'no_study', 'deep_focus_window']).optional(),
    isPrivate: z.boolean().optional(),
  }),
});

const lifePatchSchema = z.object({
  body: lifeEntrySchema.shape.body.partial(),
});

const sessionWrapUpSchema = z.object({
  body: z.object({
    blockId: z.string().nullable().optional(),
    type: z.enum(['learning', 'building', 'reading', 'review']).optional(),
    startAt: z.string().optional(),
    endAt: z.string().optional(),
    durationSec: z.number().min(0).max(86400).optional(),
    localDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    status: z.enum(['completed', 'abandoned', 'in_progress']).optional(),
    abandonReason: z.string().nullable().optional(),
    abandonNote: z.string().max(500).optional(),
    topicId: z.string().nullable().optional(),
    topicName: z.string().max(200).optional(),
    levelId: z.string().nullable().optional(),
    projectId: z.string().nullable().optional(),
    projectName: z.string().max(200).optional(),
    milestone: z.string().max(200).optional(),
    whatLearned: z.string().max(1500).optional(),
    confidence: z.union([z.number().min(1).max(5), z.null(), z.literal('')]).optional(),
    blockers: z.string().max(600).optional(),
    wrapUpSkipped: z.boolean().optional(),
  }),
});

const chatStreamSchema = z.object({
  body: z.object({
    threadId: z.string().nullable().optional(),
    message: z.string().max(6000).optional(),
    quickActionId: z.string().nullable().optional(),
    enableWebResearch: z.enum(['auto', 'always', 'off']).optional(),
    extraContext: z.any().optional(),
  }),
});

// Profile, Intake, Check-Ins & Privacy
router.get('/profile', getProfile);
router.patch('/profile', patchProfile);
router.post('/onboarding', postOnboarding);
router.post('/checkin', postDailyCheckIn);
router.post('/reflection', postWeeklyReflection);
router.post('/targeted-form', postTargetedForm);

// Personal Life Record & Privacy Controls
router.get('/life', getLifeEntries);
router.post('/life', validate(lifeEntrySchema), postLifeEntry);
router.patch('/life/:entryId', validate(lifePatchSchema), patchLifeEntry);
router.delete('/life/:entryId', removeLifeEntry);
router.get('/export', exportData);
router.delete('/life-data', wipeLifeOrPrivateData);

// Mentor Chat, Memory & Streaming
router.get('/threads', getThreads);
router.post('/threads', postThread);
router.delete('/threads/:threadId', removeThread);
router.get('/threads/:threadId/messages', getMessages);
router.post('/chat/stream', validate(chatStreamSchema), streamMentorChat);
router.post('/threads/:threadId/stream', validate(chatStreamSchema), streamMentorChat);
router.delete('/memory/:memoryId', removeMemoryFact);

// Progress Ledger & Summaries
router.get('/ledger/search', searchCsLedger);
router.get('/ledger/summaries', getPeriodicSummaries);
router.post('/ledger/summaries', postGenerateSummary);
router.get('/ledger/day/:date', getLedgerForDate);
router.post('/ledger/day/:date/verdict', postDayVerdict);
router.post('/ledger/sessions', validate(sessionWrapUpSchema), postSessionWrapUp);

// Phase 2: Direction Finder, Curriculum Audit & Opportunity Gatekeeper
const opportunitySchema = z.object({
  body: z.object({
    title: z.string().min(2).max(180),
    description: z.string().max(2000).optional(),
    suggestedBy: z.string().max(120).optional(),
    claimedIncome: z.string().max(200).optional(),
    estimatedCost: z.string().max(160).optional(),
    timeNeeded: z.string().max(160).optional(),
  }),
});

router.get('/direction', getDirection);
router.post('/direction/generate', postGenerateDirection);
router.post('/direction/:planId/accept', postAcceptDirection);
router.post('/direction/:planId/quarterly-review', postQuarterlyReview);

router.get('/curriculum-audit', getAuditState);
router.post('/curriculum-audit/run', postRunCurriculumAudit);
router.post('/curriculum-audit/suggestions/:suggestionId/decide', postDecideSuggestion);

router.get('/opportunities', getOpportunities);
router.post('/opportunities/evaluate', validate(opportunitySchema), postEvaluateOpportunity);
router.post('/opportunities/:oppId/re-evaluate', postReEvaluateOpportunity);

const planDaySchema = z.object({
  body: z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    isFreeToday: z.boolean().optional(),
    plannedHours: z.number().min(0).max(16).optional(),
    energyRating: z.number().min(1).max(10).optional(),
    startTime: z.string().optional(),
    learnMinutesPerBlock: z.number().min(15).max(180).optional(),
    buildMinutesPerBlock: z.number().min(15).max(300).optional(),
    topicId: z.string().nullable().optional(),
    topicName: z.string().max(200).optional(),
    levelId: z.string().nullable().optional(),
    projectId: z.string().nullable().optional(),
    projectName: z.string().max(200).optional(),
    milestone: z.string().max(200).optional(),
    overrideLifeCap: z.boolean().optional(),
  }),
});

router.get('/coach/overview', getCoachOverview);
router.post('/coach/plan-day', validate(planDaySchema), postPlanDay);
router.post('/coach/replan-propose', postProposeReplan);
router.post('/coach/nudge-respond', postNudgeRespond);
router.post('/coach/session-complete', validate(sessionWrapUpSchema), postCoachSessionComplete);
router.post('/coach/apply-adaptation', postApplyCoachAdaptation);

// Topic Breakdown (3.7)
router.post('/breakdown', postTopicBreakdown);

// Rich Projects & Per-Project Timeline (3.8)
router.get('/projects', getRichProjects);
router.post('/projects/generate', postGenerateRichProject);
router.patch('/projects/:projectId', patchRichProject);

// GitHub Connector & Multi-Modal Build Verification (3.9)
router.get('/github/status', getGithubConnectorStatus);
router.post('/github/connect', postGithubConnect);
router.delete('/github/connect', deleteGithubConnect);
router.get('/build-reviews', getBuildReviews);
router.post('/build-reviews/verify', optionalBuildMediaUpload, postVerifyBuild);

// Daily & Weekly Quests + Non-Code Career Tasks (3.10)
router.get('/quests', getQuests);
router.post('/quests/generate', postGenerateQuest);
router.post('/quests/:questId/decide', postDecideQuest);
router.post('/quests/:questId/help', postAskQuestHelp);

// Lock-In Notifications Engine & Settings (3.13)
router.get('/notifications', getNotifications);
router.patch('/notifications/settings', patchNotificationSettings);
router.post('/notifications/subscribe', postPushSubscribe);
router.post('/notifications/test', postSendTestNotification);
router.post('/notifications/whatsapp-reply-ack', postWhatsappReplyAck);
router.post('/notifications/:logId/read', postMarkNotificationRead);
router.post('/notifications/sweep', postNotificationSweep);

// Phase 6: Mindset & Menace Mode (3.14), Focused Paths (3.15), Command Dashboard (3.16)
router.get('/command-dashboard', getCsCommandDashboard);
router.get('/mindset', getCsMindset);
router.get('/entrepreneur-ideas', getEntrepreneurIdeas);
router.post('/entrepreneur-ideas/incubate', postIncubateIdeas);
router.get('/focused-paths', getFocusedPaths);
router.post('/focused-paths/toggle', postToggleFocusedLesson);

// Phase 7: Wealth Ladder (3.17), Founder Library (3.18), Mental Models & Decision Journal Review (3.19)
router.get('/wealth-ladder', getWealthLadder);
router.post('/wealth-ladder/customize', postCustomizeWealthLadder);
router.post('/wealth-ladder/:rungIndex/celebrate', postCelebrateRung);

router.get('/founder-library', getFounderLibrary);
router.patch('/founder-library/cap', patchReadingCap);
router.post('/founder-library/:bookId/start', postStartBook);
router.post('/founder-library/:bookId/log', postLogBookChapter);

router.get('/mental-models', getMentalModels);
router.post('/mental-models/:modelId/apply', postApplyMentalModel);
router.post('/decision-journal/:journalId/retrospective', postDecisionRetrospective);

// Section 2C: Naira First, Live USD/NGN Rates, Money Log & USD->NGN Migration
router.get('/money/overview', getMoneyOverview);
router.post('/money/rates/refresh', postRefreshFxRates);
router.patch('/money/preferences', patchMoneyPreferences);
router.post('/money/logs', postLogMoneyEntry);
router.delete('/money/logs/:entryId', deleteMoneyLogEntry);
router.post('/money/migrate', postMigrateMoneyToNaira);

// Phase C1: Chat-First Shell, Authoritative Timer, Plan Versions, Nudges & Audit
router.get('/shell', getShellBootstrap);
router.patch('/preferences', patchMentorPreferences);
router.get('/timer', getServerTimer);
router.post('/timer/start', postStartServerTimer);
router.post('/timer/pause', postPauseServerTimer);
router.post('/timer/stop', postStopServerTimer);
router.get('/plans', getPlanVersions);
router.post('/plans/:planId/decide', postDecidePlanVersion);
router.get('/nudges', getNudgesInbox);
router.get('/nudges/vapid-status', getNudgesVapidStatus);
router.post('/nudges/trigger', postNudgeTrigger);
router.post('/nudges/sweep', postNudgeSweep);
router.post('/nudges/read-all', postMarkAllNudgesRead);
router.post('/nudges/:nudgeId/action', postNudgeAction);
router.get('/tools/audit', getToolAuditLogs);

// Phase C2: Stages, Conversational Onboarding, Optional Diagnostic & Plan Proposals
router.post('/onboarding/conversational', postConversationalOnboarding);
router.get('/diagnostic', getOptionalDiagnostic);
router.post('/diagnostic/submit', postSubmitDiagnostic);
router.post('/diagnostic/skip', postSkipDiagnostic);
router.post('/plans/propose', postProposePlanVersion);
router.post('/stages/:stageId/transition', postStageTransition);

// Phase C3: Non-Repeating Stage Tests, Revision Tasks & Mastery
router.post('/tests/start', postStartStageTest);
router.get('/tests/active', getActiveTest);
router.get('/tests/history', getTestHistory);
router.post('/tests/:attemptId/submit', postSubmitStageTest);
router.post('/revisions/:taskId/complete', postCompleteRevisionTask);

// Phase C4: Plain-Language Lessons, Code Sandbox Verification & Project Gates
router.post('/lessons/open', postOpenPlainLesson);
router.post('/lessons/verify-example', postVerifyLessonExample);
router.post('/lessons/recap-quiz', postSubmitLessonQuiz);
router.get('/projects/catalog', getGatedProjectCatalog);
router.post('/projects/gate-check', postCheckProjectGate);

// Phase C5: Portfolio Guidance, Config Standard & Evidence-Based Review
router.get('/portfolio/overview', getPortfolioOverview);
router.patch('/portfolio/standard', patchPortfolioStandard);
router.post('/portfolio/review', postPortfolioReview);
router.get('/portfolio/reviews', getPortfolioReviews);

// Phase C6: Career Counsellor in Chat & Friend Advice Evaluation
const careerProposePathSchema = z.object({
  body: z.object({
    pathKey: z.string().min(2).max(60),
    threadId: z.string().nullable().optional(),
  }),
});

const evaluateFriendNoteSchema = z.object({
  body: z.object({
    noteText: z.string().min(3).max(3000),
    sourceLabel: z.string().max(100).optional(),
    threadId: z.string().nullable().optional(),
    useLlm: z.boolean().optional(),
  }),
});

const careerSettingsSchema = z.object({
  body: z.object({
    proactiveOptOut: z.boolean().optional(),
    preferredBranchFocus: z.string().max(60).optional(),
  }),
});

router.get('/career/assessment', getCareerAssessment);
router.post('/career/proactive-checkin', postProactiveCareerCheckIn);
router.post('/career/propose-path', validate(careerProposePathSchema), postProposeAdjacentPath);
router.get('/career/friend-notes', getFriendNotes);
router.post('/career/friend-notes/evaluate', validate(evaluateFriendNoteSchema), postEvaluateFriendNote);
router.post('/career/friend-notes/:noteId/incorporate', postIncorporateFriendNote);
router.patch('/career/settings', validate(careerSettingsSchema), patchCareerSettings);

// Phase A2: Layered Unified Memory CRUD, CV/BSc Review, Verified Certificates & Adaptive Cadence
router.get('/memories', getMentorMemories);
router.post('/memories', postMentorMemory);
router.patch('/memories/:memoryId', patchMentorMemory);
router.delete('/memories/:memoryId', deleteMentorMemoryItem);
router.post('/cv-review', postCvReview);
router.get('/certificates', getVerifiedCertificates);
router.get('/session-cadence', getSessionCadence);

// Phase A3: Career Navigator (M8 11-Hustle Rubric) & Assisted LinkedIn Review (M12)
const linkedInPdfMulter = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'application/pdf' || file.originalname?.toLowerCase().endsWith('.pdf')) {
      return cb(null, true);
    }
    return cb(new Error('Only PDF exports are accepted for LinkedIn file upload.'));
  },
}).single('pdf');

function optionalLinkedInPdfUpload(req, res, next) {
  if (req.is('multipart/form-data')) {
    return linkedInPdfMulter(req, res, next);
  }
  return next();
}

router.get('/career-navigator', getCareerNavigator);
router.post('/career-navigator/evaluate', postEvaluateCareerOpportunity);
router.post('/linkedin-review', optionalLinkedInPdfUpload, postLinkedInReview);

// Phase A4: World-Standard CS Build Page Standards & GitHub Repo Rubric (M9)
router.get('/build/standards', getBuildStandards);
router.post('/build/inspect-repo', postInspectBuildRepo);

// Phase A5 + V2/V3: Online Opportunities 4th CS Hub (protected by user feature toggle 'cs.opportunities')
const auditStartSchema = z.object({
  body: z.object({
    websiteUrl: z.string().min(3).max(500),
    businessName: z.string().max(200).optional(),
    country: z.string().max(80).optional(),
    forceRerun: z.boolean().optional(),
    leadId: z.string().nullable().optional(),
  }),
});

const verifyLeadSchema = z.object({
  body: z.object({
    leadType: z.enum(['business', 'job']).optional(),
    businessName: z.string().max(200).optional(),
    websiteUrl: z.string().max(500).optional(),
    country: z.string().max(80).optional(),
    jobPostText: z.string().max(8000).optional(),
    contactEmail: z.string().max(160).optional(),
    contactChannel: z.string().max(120).optional(),
    statedPay: z.string().max(120).optional(),
    auditSiteIfUrlPresent: z.boolean().optional(),
  }),
});

const discoverLeadsSchema = z.object({
  body: z.object({
    sources: z
      .array(z.enum(['osm_overpass', 'remotive', 'remoteok', 'jobicy', 'hn_whoishiring']))
      .min(1)
      .optional(),
    cityId: z.string().max(60).optional(),
    category: z.string().max(60).optional(),
    limitPerSource: z.number().min(5).max(50).optional(),
    forceRefresh: z.boolean().optional(),
  }),
});

const targetProfilePatchSchema = z.object({
  body: z.object({
    skills: z.array(z.string().max(60)).max(30).optional(),
    countriesAndRegions: z.array(z.string().max(80)).max(25).optional(),
    languages: z.array(z.string().max(20)).max(5).optional(),
    contractOrFreelanceOnly: z.boolean().optional(),
    remoteFriendlyForWestAfrica: z.boolean().optional(),
    manualFxNote: z.string().max(300).optional(),
    rateCard: z.array(z.any()).max(10).optional(),
  }),
});

const csvImportSchema = z.object({
  body: z.object({
    csvText: z.string().min(5).max(150000),
  }),
});

const pasteUrlLeadSchema = z.object({
  body: z.object({
    websiteUrl: z.string().min(3).max(500),
    businessName: z.string().max(200).optional(),
    country: z.string().max(80).optional(),
  }),
});

const scoreOverrideSchema = z.object({
  body: z.object({
    manualOverride: z.union([z.number().min(0).max(100), z.null()]),
    overrideReason: z.string().max(400).optional(),
  }),
});

router.get('/opportunities-hub', requireFeature('cs.opportunities'), getOpportunitiesHubOverview);
router.post('/opportunities-hub/search', requireFeature('cs.opportunities'), postOpportunitiesOsmSearch);
router.post(
  '/opportunities-hub/discover',
  requireFeature('cs.opportunities'),
  validate(discoverLeadsSchema),
  postDiscoverMultiSourceLeads
);
router.get('/opportunities-hub/overpass-health', requireFeature('cs.opportunities'), getOpportunitiesOverpassHealth);
router.get('/opportunities-hub/profile', requireFeature('cs.opportunities'), getOpportunitiesTargetProfile);
router.patch(
  '/opportunities-hub/profile',
  requireFeature('cs.opportunities'),
  validate(targetProfilePatchSchema),
  patchOpportunitiesTargetProfile
);
router.post('/opportunities-hub/audit', requireFeature('cs.opportunities'), postOpportunitiesAuditSite);
router.post(
  '/opportunities-hub/audit/start',
  requireFeature('cs.opportunities'),
  validate(auditStartSchema),
  postStartOpportunitiesAuditJob
);
router.get(
  '/opportunities-hub/audit/jobs/:jobId',
  requireFeature('cs.opportunities'),
  getOpportunitiesAuditJobStatus
);
router.post(
  '/opportunities-hub/verify-lead',
  requireFeature('cs.opportunities'),
  validate(verifyLeadSchema),
  postVerifyOpportunityLead
);
router.post('/opportunities-hub/leads', requireFeature('cs.opportunities'), postOpportunitiesSaveLead);
router.post(
  '/opportunities-hub/leads/import-csv',
  requireFeature('cs.opportunities'),
  validate(csvImportSchema),
  postImportOpportunitiesCsv
);
router.post(
  '/opportunities-hub/leads/paste-url',
  requireFeature('cs.opportunities'),
  validate(pasteUrlLeadSchema),
  postPasteUrlOpportunitiesLead
);
router.post(
  '/opportunities-hub/leads/:leadId/generate-drafts',
  requireFeature('cs.opportunities'),
  postGenerateLeadDrafts
);
router.patch('/opportunities-hub/leads/:leadId', requireFeature('cs.opportunities'), patchOpportunitiesLeadStatus);
router.patch(
  '/opportunities-hub/leads/:leadId/score-override',
  requireFeature('cs.opportunities'),
  validate(scoreOverrideSchema),
  patchOpportunitiesLeadScoreOverride
);
router.delete('/opportunities-hub/leads/:leadId', requireFeature('cs.opportunities'), deleteOpportunitiesLeadItem);

export default router;
