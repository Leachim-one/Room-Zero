import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Progress } from '../models/Progress.js';
import { Attempt } from '../models/Attempt.js';
import { DayLog } from '../models/DayLog.js';
import { InstructorMessage } from '../models/InstructorMessage.js';
import { TrackState } from '../models/TrackState.js';
import { User } from '../models/User.js';
import { IgboItem } from '../models/IgboItem.js';
import { IgboProgress } from '../models/IgboProgress.js';
import { WorkoutSession } from '../models/WorkoutSession.js';
import { BodyweightState } from '../models/BodyweightState.js';
import { PersonalRecord } from '../models/PersonalRecord.js';
import { BodyForgeProfile } from '../models/BodyForgeProfile.js';
import { BodyForgePhoto } from '../models/BodyForgePhoto.js';
import { DailyNutritionLog } from '../models/DailyNutritionLog.js';
import { BodyweightProgram } from '../models/BodyweightProgram.js';
import { WellbeingLog } from '../models/WellbeingLog.js';
import { ProgressionState } from '../models/ProgressionState.js';
import { ProgressionEvent } from '../models/ProgressionEvent.js';
import { ChessGame } from '../models/ChessGame.js';
import { ChessProfile } from '../models/ChessProfile.js';
import { ChessPuzzleAttempt } from '../models/ChessPuzzleAttempt.js';
import { CardioRoute } from '../models/CardioRoute.js';
import { CardioRun } from '../models/CardioRun.js';
import { ProgressEvent } from '../models/ProgressEvent.js';
import { MissedWord } from '../models/MissedWord.js';
import { CsBuildReview } from '../models/CsBuildReview.js';
import { CsCurriculumOverride } from '../models/CsCurriculumOverride.js';
import { CsCurriculumAudit, CsCurriculumSuggestion } from '../models/CsCurriculumSuggestion.js';
import { CsDailySchedule } from '../models/CsDailySchedule.js';
import { CsDayLedger } from '../models/CsDayLedger.js';
import { CsDecisionJournal } from '../models/CsDecisionJournal.js';
import { CsDirectionPlan } from '../models/CsDirectionPlan.js';
import { CsEntrepreneurIdea } from '../models/CsEntrepreneurIdea.js';
import { CsFocusedTrackProgress } from '../models/CsFocusedTrackProgress.js';
import { CsFounderBook } from '../models/CsFounderBook.js';
import { CsLedgerSummary } from '../models/CsLedgerSummary.js';
import { CsMentalModelEntry } from '../models/CsMentalModelEntry.js';
import { CsMentorMessage } from '../models/CsMentorMessage.js';
import { CsMentorProfile } from '../models/CsMentorProfile.js';
import { CsMentorThread } from '../models/CsMentorThread.js';
import { CsMindsetSnapshot } from '../models/CsMindsetSnapshot.js';
import { CsMoneyLogEntry } from '../models/CsMoneyLogEntry.js';
import { CsNotificationLog } from '../models/CsNotificationLog.js';
import { CsNotificationSetting } from '../models/CsNotificationSetting.js';
import { CsOpportunity } from '../models/CsOpportunity.js';
import { CsQuest } from '../models/CsQuest.js';
import { CsRichProject } from '../models/CsRichProject.js';
import { CsStudySession } from '../models/CsStudySession.js';
import { CsTopicBreakdown } from '../models/CsTopicBreakdown.js';
import { CsWealthLadder } from '../models/CsWealthLadder.js';
import { PersonalLifeEntry } from '../models/PersonalLifeEntry.js';
import { CsToolAuditLog } from '../models/CsToolAuditLog.js';
import { CsActiveTimer } from '../models/CsActiveTimer.js';
import { CsPlanVersion } from '../models/CsPlanVersion.js';
import { CsStageProgress } from '../models/CsStageProgress.js';
import { CsFriendNote } from '../models/CsFriendNote.js';
import { CsNudge } from '../models/CsNudge.js';
import { CsStageTestAttempt } from '../models/CsStageTestAttempt.js';
import { CsQuestionFingerprint } from '../models/CsQuestionFingerprint.js';
import { CsFailedTestLog } from '../models/CsFailedTestLog.js';
import { CsRevisionTask } from '../models/CsRevisionTask.js';
import { CsConceptMastery } from '../models/CsConceptMastery.js';
import { CsPortfolioReview } from '../models/CsPortfolioReview.js';
import { CsMentorMemory } from '../models/CsMentorMemory.js';
import { CsOpportunityLead } from '../models/CsOpportunityLead.js';
import { CsSiteAuditCache } from '../models/CsSiteAuditCache.js';
import { CsOpportunityProfile } from '../models/CsOpportunityProfile.js';
import { TelegramDelivery } from '../models/TelegramDelivery.js';
import { TelegramRingAlert } from '../models/TelegramRingAlert.js';
import { TelegramEncouragementLog } from '../models/TelegramEncouragementLog.js';
import { CalendarEvent } from '../models/CalendarEvent.js';
import { CalendarReminder } from '../models/CalendarReminder.js';
import { CalendarSubscription } from '../models/CalendarSubscription.js';
import { UserFeaturePreference } from '../models/UserFeaturePreference.js';
import {
  resetGrowthScope,
  resetAllGrowthScopes,
} from '../modules/navigation/growthResetRegistry.js';
import { ENGINE_CONFIG } from './engine.config.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Shared single source of truth for all user-scoped CS Track & CS Mentor models
 * wiped identically by Reset (CS) and Reset Everything (never includes global CurriculumLevel/CsStageDefinition/FX cache).
 */
export const CS_USER_SCOPED_MODELS = [
  { key: 'Progress', model: Progress },
  { key: 'CsBuildReview', model: CsBuildReview },
  { key: 'CsCurriculumOverride', model: CsCurriculumOverride },
  { key: 'CsCurriculumAudit', model: CsCurriculumAudit },
  { key: 'CsCurriculumSuggestion', model: CsCurriculumSuggestion },
  { key: 'CsDailySchedule', model: CsDailySchedule },
  { key: 'CsDayLedger', model: CsDayLedger },
  { key: 'CsDecisionJournal', model: CsDecisionJournal },
  { key: 'CsDirectionPlan', model: CsDirectionPlan },
  { key: 'CsEntrepreneurIdea', model: CsEntrepreneurIdea },
  { key: 'CsFocusedTrackProgress', model: CsFocusedTrackProgress },
  { key: 'CsFounderBook', model: CsFounderBook },
  { key: 'CsLedgerSummary', model: CsLedgerSummary },
  { key: 'CsMentalModelEntry', model: CsMentalModelEntry },
  { key: 'CsMentorMessage', model: CsMentorMessage },
  { key: 'CsMentorProfile', model: CsMentorProfile },
  { key: 'CsMentorThread', model: CsMentorThread },
  { key: 'CsMindsetSnapshot', model: CsMindsetSnapshot },
  { key: 'CsMoneyLogEntry', model: CsMoneyLogEntry },
  { key: 'CsNotificationLog', model: CsNotificationLog },
  { key: 'CsNotificationSetting', model: CsNotificationSetting },
  { key: 'CsOpportunity', model: CsOpportunity },
  { key: 'CsQuest', model: CsQuest },
  { key: 'CsRichProject', model: CsRichProject },
  { key: 'CsStudySession', model: CsStudySession },
  { key: 'CsTopicBreakdown', model: CsTopicBreakdown },
  { key: 'CsWealthLadder', model: CsWealthLadder },
  { key: 'PersonalLifeEntry', model: PersonalLifeEntry },
  { key: 'CsToolAuditLog', model: CsToolAuditLog },
  { key: 'CsActiveTimer', model: CsActiveTimer },
  { key: 'CsPlanVersion', model: CsPlanVersion },
  { key: 'CsStageProgress', model: CsStageProgress },
  { key: 'CsFriendNote', model: CsFriendNote },
  { key: 'CsNudge', model: CsNudge },
  { key: 'CsStageTestAttempt', model: CsStageTestAttempt },
  { key: 'CsQuestionFingerprint', model: CsQuestionFingerprint },
  { key: 'CsFailedTestLog', model: CsFailedTestLog },
  { key: 'CsRevisionTask', model: CsRevisionTask },
  { key: 'CsConceptMastery', model: CsConceptMastery },
  { key: 'CsPortfolioReview', model: CsPortfolioReview },
  { key: 'CsMentorMemory', model: CsMentorMemory },
  { key: 'CsOpportunityLead', model: CsOpportunityLead },
  { key: 'CsSiteAuditCache', model: CsSiteAuditCache },
  { key: 'CsOpportunityProfile', model: CsOpportunityProfile },
  { key: 'TelegramDelivery', model: TelegramDelivery },
  { key: 'TelegramRingAlert', model: TelegramRingAlert },
  { key: 'TelegramEncouragementLog', model: TelegramEncouragementLog },
];

export const SETTINGS_USER_SCOPED_MODELS = [
  { key: 'UserFeaturePreference', model: UserFeaturePreference },
];

async function wipeAllCsUserScopedData(userId) {
  const results = await Promise.all(
    CS_USER_SCOPED_MODELS.map(({ model }) => model.deleteMany({ userId }))
  );
  const summary = {};
  CS_USER_SCOPED_MODELS.forEach(({ key }, idx) => {
    summary[key] = results[idx]?.deletedCount || 0;
  });

  const csUploadsDir = path.resolve(__dirname, '../../uploads/cs_builds', String(userId));
  if (fs.existsSync(csUploadsDir)) {
    try {
      fs.rmSync(csUploadsDir, { recursive: true, force: true });
      summary.UploadedCsBuilds = 'Wiped';
    } catch (err) {
      console.warn(`Failed to remove CS build uploads for user ${userId}:`, err.message);
    }
  }
  return summary;
}

/**
 * Super-App Central Module Registry
 * Defines all mini-app modules, user-scoped models, unlock requirements,
 * and scoped deletion logic for the Danger Zone reset system.
 */
export const MODULE_REGISTRY = {
  cs: {
    key: 'cs',
    name: 'CS Track',
    unlockDay: 1,
    models: [
      ...CS_USER_SCOPED_MODELS.map(({ model }) => ({ model, userField: 'userId' })),
      { model: ProgressEvent, userField: 'userId', filter: { module: 'cs' } },
    ],
    routes: ['/curriculum', '/progress', '/cs-mentor'],
    reset: async (userId) => {
      const wiped = await wipeAllCsUserScopedData(userId);
      const peRes = await ProgressEvent.deleteMany({ userId, module: 'cs' });
      await TrackState.findOneAndUpdate(
        { userId, track: 'cs' },
        {
          level: 1,
          currentLevelId: 'l0',
          csQuota: ENGINE_CONFIG.CS.INITIAL_DAILY_QUOTA,
          csStreak: 0,
          completedLevels: [],
        },
        { upsert: true }
      );
      await DayLog.updateMany(
        { userId },
        { $set: { topicsCompleted: [], projectsCompleted: [] } }
      );
      return { ...wiped, 'Progress Events (CS)': peRes.deletedCount };
    },
  },

  maths: {
    key: 'maths',
    name: 'Mental Maths & Cognitive Drills',
    unlockDay: 1,
    models: [
      { model: Attempt, userField: 'userId', filter: { track: { $in: ['maths', 'working_memory', 'logic', 'processing_speed'] } } },
      { model: ProgressEvent, userField: 'userId', filter: { module: 'drills' } },
    ],
    routes: ['/drills'],
    reset: async (userId) => {
      const aRes = await Attempt.deleteMany({
        userId,
        track: { $in: ['maths', 'working_memory', 'logic', 'processing_speed'] },
      });
      const peRes = await ProgressEvent.deleteMany({ userId, module: 'drills' });
      await TrackState.findOneAndUpdate(
        { userId, track: 'maths' },
        {
          level: 1,
          timeScale: ENGINE_CONFIG.ADAPTATION.INITIAL_TIME_SCALE,
        },
        { upsert: true }
      );
      return { 'Attempt (Drills)': aRes.deletedCount, 'Progress Events (Drills)': peRes.deletedCount };
    },
  },

  languages: {
    key: 'languages',
    name: 'Languages (French, English & Igbo)',
    unlockDay: 4,
    models: [
      {
        model: Attempt,
        userField: 'userId',
        filter: {
          track: {
            $in: ['french_spelling', 'english_spelling', 'french_writing', 'igbo_drill', 'igbo_shadowing'],
          },
        },
      },
      { model: IgboProgress, userField: 'userId' },
      { model: IgboItem, userField: 'userId' },
      { model: MissedWord, userField: 'userId' },
      { model: ProgressEvent, userField: 'userId', filter: { module: { $in: ['languages', 'igbo', 'writing'] } } },
    ],
    routes: ['/writing', '/languages'],
    reset: async (userId) => {
      const aRes = await Attempt.deleteMany({
        userId,
        track: {
          $in: ['french_spelling', 'english_spelling', 'french_writing', 'igbo_drill', 'igbo_shadowing'],
        },
      });

      const pRes = await IgboProgress.deleteMany({ userId });
      const iRes = await IgboItem.deleteMany({ userId }); // Remove user-created items only
      const mwRes = await MissedWord.deleteMany({ userId });
      const peRes = await ProgressEvent.deleteMany({
        userId,
        module: { $in: ['languages', 'igbo', 'writing'] },
      });

      await TrackState.findOneAndUpdate(
        { userId, track: 'french_spelling' },
        {
          level: ENGINE_CONFIG.FRENCH_SPELLING.STARTING_LEVEL,
          timeScale: ENGINE_CONFIG.ADAPTATION.INITIAL_TIME_SCALE,
        },
        { upsert: true }
      );

      await TrackState.findOneAndUpdate(
        { userId, track: 'english_spelling' },
        {
          level: 1,
          timeScale: ENGINE_CONFIG.ADAPTATION.INITIAL_TIME_SCALE,
        },
        { upsert: true }
      );

      await TrackState.findOneAndUpdate(
        { userId, track: 'french_writing' },
        {
          level: 1,
          timeScale: ENGINE_CONFIG.ADAPTATION.INITIAL_TIME_SCALE,
        },
        { upsert: true }
      );

      // Clean up uploaded audio directory for user if present
      const userAudioDir = path.resolve(__dirname, '../../uploads/audio', String(userId));
      if (fs.existsSync(userAudioDir)) {
        try {
          fs.rmSync(userAudioDir, { recursive: true, force: true });
        } catch (err) {
          console.warn(`Failed to remove audio directory for user ${userId}:`, err.message);
        }
      }

      return {
        'Attempt (Languages)': aRes.deletedCount,
        'Igbo Progress': pRes.deletedCount,
        'User Igbo Items': iRes.deletedCount,
        'Missed Words SRS': mwRes.deletedCount,
        'Progress Events (Languages/Writing)': peRes.deletedCount,
      };
    },
  },

  bodyweight: {
    key: 'bodyweight',
    name: 'Bodyweight Training (Body Forge)',
    unlockDay: 1,
    models: [
      { model: WorkoutSession, userField: 'userId' },
      { model: BodyweightState, userField: 'userId' },
      { model: PersonalRecord, userField: 'userId' },
      { model: BodyForgeProfile, userField: 'userId' },
      { model: BodyForgePhoto, userField: 'userId' },
      { model: DailyNutritionLog, userField: 'userId' },
      { model: BodyweightProgram, userField: 'userId' },
      { model: WellbeingLog, userField: 'userId' },
      { model: ProgressionState, userField: 'userId' },
      { model: ProgressionEvent, userField: 'userId' },
      { model: CardioRoute, userField: 'user' },
      { model: CardioRun, userField: 'user' },
      { model: ProgressEvent, userField: 'userId', filter: { module: { $in: ['bodyweight', 'cardio'] } } },
    ],
    routes: ['/bodyweight'],
    reset: async (userId) => {
      const sRes = await WorkoutSession.deleteMany({ userId });
      const bRes = await BodyweightState.deleteMany({ userId });
      const prRes = await PersonalRecord.deleteMany({ userId });
      const profRes = await BodyForgeProfile.deleteMany({ userId });
      const photoRes = await BodyForgePhoto.deleteMany({ userId });
      const nutRes = await DailyNutritionLog.deleteMany({ userId });
      const progRes = await BodyweightProgram.deleteMany({ userId });
      const wbRes = await WellbeingLog.deleteMany({ userId });
      const psRes = await ProgressionState.deleteMany({ userId });
      const peRes = await ProgressionEvent.deleteMany({ userId });
      const crRes = await CardioRoute.deleteMany({ user: userId });
      const crnRes = await CardioRun.deleteMany({ user: userId });
      const peProgRes = await ProgressEvent.deleteMany({ userId, module: { $in: ['bodyweight', 'cardio'] } });

      // Wipe physical private photos on disk for user
      const userPhotoDir = path.resolve(__dirname, '../../private_storage/photos', String(userId));
      if (fs.existsSync(userPhotoDir)) {
        try {
          fs.rmSync(userPhotoDir, { recursive: true, force: true });
        } catch (photoErr) {
          console.warn('[Danger Zone] Photo directory wipe warning:', photoErr.message);
        }
      }

      const dRes = await DayLog.updateMany(
        { userId },
        { $set: { 'checklist.bodyweight': false } }
      );
      return {
        'Workout Sessions': sRes.deletedCount,
        'Muscle States': bRes.deletedCount,
        'Personal Records': prRes.deletedCount,
        'Profile Data': profRes.deletedCount,
        'Photos': photoRes.deletedCount,
        'Nutrition Logs': nutRes.deletedCount,
        'Workout Programs': progRes.deletedCount,
        'Wellbeing Logs': wbRes.deletedCount,
        'Progression States': psRes.deletedCount,
        'Progression Events': peRes.deletedCount,
        'Cardio Routes': crRes.deletedCount,
        'Cardio Runs': crnRes.deletedCount,
        'Progress Events': peProgRes.deletedCount,
        'Habits (Bodyweight)': dRes.modifiedCount,
      };
    },
  },

  chess: {
    key: 'chess',
    name: 'Tactics / Chess',
    unlockDay: 8,
    models: [
      { model: ChessGame, userField: 'userId' },
      { model: ChessProfile, userField: 'userId' },
      { model: ChessPuzzleAttempt, userField: 'userId' },
    ],
    routes: ['/chess'],
    reset: async (userId) => {
      const [gRes, pRes, aRes, dRes, peRes] = await Promise.all([
        ChessGame.deleteMany({ userId }),
        ChessProfile.deleteOne({ userId }),
        ChessPuzzleAttempt.deleteMany({ userId }),
        DayLog.updateMany({ userId }, { $set: { 'checklist.chess': false } }),
        ProgressEvent.deleteMany({ userId, module: 'chess' }),
      ]);
      return {
        'Chess Games': gRes.deletedCount,
        'Chess Profile': pRes.deletedCount,
        'Puzzle Attempts': aRes.deletedCount,
        'Habits (Chess)': dRes.modifiedCount,
        'Progress Events': peRes.deletedCount,
      };
    },
  },

  instructors: {
    key: 'instructors',
    name: 'Instructor Messages',
    unlockDay: 1,
    models: [{ model: InstructorMessage, userField: 'userId' }],
    routes: ['/instructors'],
    reset: async (userId) => {
      const iRes = await InstructorMessage.deleteMany({ userId });
      return { InstructorMessage: iRes.deletedCount };
    },
  },

  calendar: {
    key: 'calendar',
    name: 'Calendar Events & Reminders',
    unlockDay: 1,
    models: [
      { model: CalendarEvent, userField: 'userId' },
      { model: CalendarReminder, userField: 'userId' },
      { model: CalendarSubscription, userField: 'userId' },
    ],
    routes: ['/calendar'],
    reset: async (userId) => {
      const [evRes, remRes, subRes] = await Promise.all([
        CalendarEvent.deleteMany({ userId }),
        CalendarReminder.deleteMany({ userId }),
        CalendarSubscription.deleteMany({ userId }),
      ]);
      return {
        'Calendar Events': evRes.deletedCount,
        'Calendar Reminders': remRes.deletedCount,
        'Calendar Subscriptions': subRes.deletedCount,
      };
    },
  },
};

/**
 * Resets user account state according to the requested scope.
 * When scope is 'everything', comprehensively returns the trainee to Day 1.
 */
export const resetUserAccountScope = async ({
  userId,
  scope = 'everything',
  resetSettings = false,
} = {}) => {
  const deletedCounts = {};

  if (scope === 'everything') {
    // 1. Delete all user-owned records in registered collections (including all CS Mentor/Stage/Life models)
    const [
      csWipedCounts,
      aRes,
      dRes,
      iRes,
      wRes,
      bRes,
      prRes,
      cgRes,
      cpRes,
      cpaRes,
      ipRes,
      iiRes,
      bfpRes,
      bfphRes,
      dnlRes,
      bwpRes,
      wbRes,
      psRes,
      peRes,
      crRes,
      crnRes,
      pevRes,
      mwRes,
      calEvRes,
      calRemRes,
      calSubRes,
    ] = await Promise.all([
      wipeAllCsUserScopedData(userId),
      Attempt.deleteMany({ userId }),
      DayLog.deleteMany({ userId }),
      InstructorMessage.deleteMany({ userId }),
      WorkoutSession.deleteMany({ userId }),
      BodyweightState.deleteMany({ userId }),
      PersonalRecord.deleteMany({ userId }),
      ChessGame.deleteMany({ userId }),
      ChessProfile.deleteOne({ userId }),
      ChessPuzzleAttempt.deleteMany({ userId }),
      IgboProgress.deleteMany({ userId }),
      IgboItem.deleteMany({ userId }),
      BodyForgeProfile.deleteMany({ userId }),
      BodyForgePhoto.deleteMany({ userId }),
      DailyNutritionLog.deleteMany({ userId }),
      BodyweightProgram.deleteMany({ userId }),
      WellbeingLog.deleteMany({ userId }),
      ProgressionState.deleteMany({ userId }),
      ProgressionEvent.deleteMany({ userId }),
      CardioRoute.deleteMany({ user: userId }),
      CardioRun.deleteMany({ user: userId }),
      ProgressEvent.deleteMany({ userId }),
      MissedWord.deleteMany({ userId }),
      CalendarEvent.deleteMany({ userId }),
      CalendarReminder.deleteMany({ userId }),
      CalendarSubscription.deleteMany({ userId }),
    ]);

    Object.assign(deletedCounts, csWipedCounts);
    deletedCounts.Attempt = aRes.deletedCount;
    deletedCounts.DayLog = dRes.deletedCount;
    deletedCounts.InstructorMessage = iRes.deletedCount;
    deletedCounts.WorkoutSession = wRes.deletedCount;
    deletedCounts.BodyweightState = bRes.deletedCount;
    deletedCounts.PersonalRecord = prRes.deletedCount;
    deletedCounts.ChessGame = cgRes.deletedCount;
    deletedCounts.ChessProfile = cpRes.deletedCount;
    deletedCounts.ChessPuzzleAttempt = cpaRes.deletedCount;
    deletedCounts.IgboProgress = ipRes.deletedCount;
    deletedCounts.IgboItem = iiRes.deletedCount;
    deletedCounts.BodyForgeProfile = bfpRes.deletedCount;
    deletedCounts.BodyForgePhoto = bfphRes.deletedCount;
    deletedCounts.DailyNutritionLog = dnlRes.deletedCount;
    deletedCounts.BodyweightProgram = bwpRes.deletedCount;
    deletedCounts.WellbeingLog = wbRes.deletedCount;
    deletedCounts.ProgressionState = psRes.deletedCount;
    deletedCounts.ProgressionEvent = peRes.deletedCount;
    deletedCounts.CardioRoute = crRes.deletedCount;
    deletedCounts.CardioRun = crnRes.deletedCount;
    deletedCounts.ProgressEvent = pevRes.deletedCount;
    deletedCounts.MissedWord = mwRes.deletedCount;
    deletedCounts.CalendarEvent = calEvRes.deletedCount;
    deletedCounts.CalendarReminder = calRemRes.deletedCount;
    deletedCounts.CalendarSubscription = calSubRes.deletedCount;

    // 2. Reset all track states atomically (concurrency-safe against concurrent /state reads across open tabs)
    const baselineTrackResets = [
      {
        track: 'cs',
        fields: {
          level: 1,
          currentLevelId: 'l0',
          csQuota: ENGINE_CONFIG.CS.INITIAL_DAILY_QUOTA,
          csStreak: 0,
          completedLevels: [],
          unlocked: true,
        },
      },
      {
        track: 'maths',
        fields: {
          level: 1,
          timeScale: ENGINE_CONFIG.ADAPTATION.INITIAL_TIME_SCALE,
          unlocked: true,
        },
      },
      {
        track: 'french_spelling',
        fields: {
          level: ENGINE_CONFIG.FRENCH_SPELLING.STARTING_LEVEL,
          timeScale: ENGINE_CONFIG.ADAPTATION.INITIAL_TIME_SCALE,
          unlocked: true,
        },
      },
      {
        track: 'english_spelling',
        fields: {
          level: 1,
          timeScale: ENGINE_CONFIG.ADAPTATION.INITIAL_TIME_SCALE,
          unlocked: true,
        },
      },
      {
        track: 'french_writing',
        fields: {
          level: 1,
          timeScale: ENGINE_CONFIG.ADAPTATION.INITIAL_TIME_SCALE,
          unlocked: true,
        },
      },
    ];

    await TrackState.deleteMany({
      userId,
      track: { $nin: baselineTrackResets.map((t) => t.track) },
    });

    await Promise.all(
      baselineTrackResets.map(async ({ track, fields }) => {
        try {
          await TrackState.findOneAndUpdate(
            { userId, track },
            { $set: { userId, track, ...fields } },
            { upsert: true, new: true }
          );
        } catch (err) {
          if (err?.code === 11000) {
            await TrackState.findOneAndUpdate(
              { userId, track },
              { $set: { userId, track, ...fields } },
              { upsert: false, new: true }
            );
          } else {
            throw err;
          }
        }
      })
    );

    deletedCounts.TrackState = 'Reset to Level 1 / Day 1';

    // 3. Reset user signup date to current timestamp (resets Day counter to Day 1)
    await User.findByIdAndUpdate(userId, { signupDate: new Date() });

    // 4. Remove uploaded user files (Audio and Private Photos)
    const userAudioDir = path.resolve(__dirname, '../../uploads/audio', String(userId));
    if (fs.existsSync(userAudioDir)) {
      try {
        fs.rmSync(userAudioDir, { recursive: true, force: true });
        deletedCounts.UploadedAudio = 'Wiped';
      } catch (err) {
        console.warn(`Failed to remove audio directory:`, err.message);
      }
    }

    const userPhotoDir = path.resolve(__dirname, '../../private_storage/photos', String(userId));
    if (fs.existsSync(userPhotoDir)) {
      try {
        fs.rmSync(userPhotoDir, { recursive: true, force: true });
        deletedCounts.PrivatePhotos = 'Wiped';
      } catch (err) {
        console.warn(`Failed to remove private photos directory:`, err.message);
      }
    }

    // Reset Growth Suite user-scoped models cleanly
    const growthReset = await resetAllGrowthScopes(userId, { resetSettings });
    Object.assign(deletedCounts, growthReset);

    // Feature toggles & settings stay intact on Reset Everything unless explicitly opted in
    if (resetSettings) {
      const fpRes = await UserFeaturePreference.deleteMany({ userId });
      deletedCounts.UserFeaturePreference = fpRes.deletedCount;
    } else {
      deletedCounts.UserFeaturePreference = 'Preserved';
    }
  } else if (MODULE_REGISTRY[scope]) {
    const mod = MODULE_REGISTRY[scope];
    const res = await mod.reset(userId);
    Object.assign(deletedCounts, res);
  } else {
    const growthRes = await resetGrowthScope(scope, userId);
    if (growthRes) {
      Object.assign(deletedCounts, growthRes);
    } else {
      throw new Error(`Unsupported reset scope: ${scope}`);
    }
  }

  return {
    scope,
    deletedCounts,
  };
};
