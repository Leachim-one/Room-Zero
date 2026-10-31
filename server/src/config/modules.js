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
import { ChessGame } from '../models/ChessGame.js';
import { ChessProfile } from '../models/ChessProfile.js';
import { ChessPuzzleAttempt } from '../models/ChessPuzzleAttempt.js';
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
    models: [{ model: Progress, userField: 'userId' }],
    routes: ['/curriculum', '/progress'],
    reset: async (userId) => {
      const pRes = await Progress.deleteMany({ userId });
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
      return { Progress: pRes.deletedCount };
    },
  },

  maths: {
    key: 'maths',
    name: 'Mental Maths',
    unlockDay: 1,
    models: [{ model: Attempt, userField: 'userId', filter: { track: 'maths' } }],
    routes: ['/drills/maths'],
    reset: async (userId) => {
      const aRes = await Attempt.deleteMany({ userId, track: 'maths' });
      await TrackState.findOneAndUpdate(
        { userId, track: 'maths' },
        {
          level: 1,
          timeScale: ENGINE_CONFIG.ADAPTATION.INITIAL_TIME_SCALE,
        },
        { upsert: true }
      );
      return { 'Attempt (Maths)': aRes.deletedCount };
    },
  },

  languages: {
    key: 'languages',
    name: 'Languages (French & Igbo)',
    unlockDay: 4,
    models: [
      {
        model: Attempt,
        userField: 'userId',
        filter: {
          track: {
            $in: ['french_spelling', 'french_writing', 'igbo_drill', 'igbo_shadowing'],
          },
        },
      },
      { model: IgboProgress, userField: 'userId' },
      { model: IgboItem, userField: 'userId' },
    ],
    routes: ['/drills/french_spelling', '/writing', '/languages'],
    reset: async (userId) => {
      const aRes = await Attempt.deleteMany({
        userId,
        track: {
          $in: ['french_spelling', 'french_writing', 'igbo_drill', 'igbo_shadowing'],
        },
      });

      const pRes = await IgboProgress.deleteMany({ userId });
      const iRes = await IgboItem.deleteMany({ userId }); // Remove user-created items only

      await TrackState.findOneAndUpdate(
        { userId, track: 'french_spelling' },
        {
          level: ENGINE_CONFIG.FRENCH_SPELLING.STARTING_LEVEL,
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
    ],
    routes: ['/bodyweight'],
    reset: async (userId) => {
      const sRes = await WorkoutSession.deleteMany({ userId });
      const bRes = await BodyweightState.deleteMany({ userId });
      const prRes = await PersonalRecord.deleteMany({ userId });
      const dRes = await DayLog.updateMany(
        { userId },
        { $set: { 'checklist.bodyweight': false } }
      );
      return {
        'Workout Sessions': sRes.deletedCount,
        'Muscle States': bRes.deletedCount,
        'Personal Records': prRes.deletedCount,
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
      const [gRes, pRes, aRes, dRes] = await Promise.all([
        ChessGame.deleteMany({ userId }),
        ChessProfile.deleteOne({ userId }),
        ChessPuzzleAttempt.deleteMany({ userId }),
        DayLog.updateMany({ userId }, { $set: { 'checklist.chess': false } }),
      ]);
      return {
        'Chess Games': gRes.deletedCount,
        'Chess Profile': pRes.deletedCount,
        'Puzzle Attempts': aRes.deletedCount,
        'Habits (Chess)': dRes.modifiedCount,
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
    const [pRes, aRes, dRes, iRes] = await Promise.all([
      Progress.deleteMany({ userId }),
      Attempt.deleteMany({ userId }),
      DayLog.deleteMany({ userId }),
      InstructorMessage.deleteMany({ userId }),
    ]);

    deletedCounts.Progress = pRes.deletedCount;
    deletedCounts.Attempt = aRes.deletedCount;
    deletedCounts.DayLog = dRes.deletedCount;
    deletedCounts.InstructorMessage = iRes.deletedCount;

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
        track: 'french_writing',
        level: 1,
        timeScale: ENGINE_CONFIG.ADAPTATION.INITIAL_TIME_SCALE,
        unlocked: true,
      }),
    ]);

    deletedCounts.TrackState = 'Reset to Level 1 / Day 1';

    // 3. Reset user signup date to current timestamp (resets Day counter to Day 1)
    await User.findByIdAndUpdate(userId, { signupDate: new Date() });

    // 4. Remove uploaded user files
    const userAudioDir = path.resolve(__dirname, '../../uploads/audio', String(userId));
    if (fs.existsSync(userAudioDir)) {
      try {
        fs.rmSync(userAudioDir, { recursive: true, force: true });
        deletedCounts.UploadedAudio = 'Wiped';
      } catch (err) {
        console.warn(`Failed to remove audio directory:`, err.message);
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
