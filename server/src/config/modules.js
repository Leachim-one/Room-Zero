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
import { ENGINE_CONFIG } from './engine.config.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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
      { model: Progress, userField: 'userId' },
      { model: ProgressEvent, userField: 'userId', filter: { module: 'cs' } },
    ],
    routes: ['/curriculum', '/progress'],
    reset: async (userId) => {
      const pRes = await Progress.deleteMany({ userId });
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
      return { Progress: pRes.deletedCount, 'Progress Events (CS)': peRes.deletedCount };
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
};

/**
 * Resets user account state according to the requested scope.
 * When scope is 'everything', comprehensively returns the trainee to Day 1.
 */
export const resetUserAccountScope = async ({ userId, scope = 'everything' }) => {
  const deletedCounts = {};

  if (scope === 'everything') {
    // 1. Delete all user-owned records in registered collections
    const [
      pRes,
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
    ] = await Promise.all([
      Progress.deleteMany({ userId }),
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
    ]);

    deletedCounts.Progress = pRes.deletedCount;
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

    // 2. Reset all track states for user
    await TrackState.deleteMany({ userId });

    await Promise.all([
      TrackState.create({
        userId,
        track: 'cs',
        level: 1,
        currentLevelId: 'l0',
        csQuota: ENGINE_CONFIG.CS.INITIAL_DAILY_QUOTA,
        csStreak: 0,
        completedLevels: [],
        unlocked: true,
      }),
      TrackState.create({
        userId,
        track: 'maths',
        level: 1,
        timeScale: ENGINE_CONFIG.ADAPTATION.INITIAL_TIME_SCALE,
        unlocked: true,
      }),
      TrackState.create({
        userId,
        track: 'french_spelling',
        level: ENGINE_CONFIG.FRENCH_SPELLING.STARTING_LEVEL,
        timeScale: ENGINE_CONFIG.ADAPTATION.INITIAL_TIME_SCALE,
        unlocked: true,
      }),
      TrackState.create({
        userId,
        track: 'english_spelling',
        level: 1,
        timeScale: ENGINE_CONFIG.ADAPTATION.INITIAL_TIME_SCALE,
        unlocked: true,
      }),
      TrackState.create({
        userId,
        track: 'french_writing',
        level: 1,
        timeScale: ENGINE_CONFIG.ADAPTATION.INITIAL_TIME_SCALE,
        unlocked: true,
      }),
    ]);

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
  } else if (MODULE_REGISTRY[scope]) {
    const mod = MODULE_REGISTRY[scope];
    const res = await mod.reset(userId);
    Object.assign(deletedCounts, res);
  } else {
    throw new Error(`Unsupported reset scope: ${scope}`);
  }

  return {
    scope,
    deletedCounts,
  };
};
