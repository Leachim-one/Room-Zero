import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import app from '../src/app.js';
import { env } from '../src/config/env.js';
import { User } from '../src/models/User.js';
import { ProgressEvent } from '../src/models/ProgressEvent.js';
import { MissedWord } from '../src/models/MissedWord.js';
import { WorkoutSession } from '../src/models/WorkoutSession.js';
import { CardioRun } from '../src/models/CardioRun.js';
import { ChessGame } from '../src/models/ChessGame.js';
import { Attempt } from '../src/models/Attempt.js';
import { DayLog } from '../src/models/DayLog.js';
import { TrackState } from '../src/models/TrackState.js';

describe('TG10: Settings Export/Import & Isolated Account Reset', () => {
  let server;
  let baseUrl;
  let testUserA;
  let controlUserB;
  let tokenA;

  async function seedUserFixtures(user, prefix) {
    await Promise.all([
      ProgressEvent.create({
        userId: user._id,
        module: 'drills',
        page: '/drills',
        kind: 'session_completed',
        date: new Date('2026-11-15T12:00:00Z'),
        localDate: '2026-11-15',
        timezone: 'Africa/Lagos',
        dedupeKey: `${prefix}_pe_1`,
      }),
      MissedWord.create({
        userId: user._id,
        language: 'french',
        word: `${prefix}ephemere`,
        normalizedWord: `${prefix}ephemere`,
        meaning: 'short-lived',
      }),
      WorkoutSession.create({
        userId: user._id,
        muscleGroup: 'chest',
        programName: 'Push Foundation',
        date: '2026-11-15',
      }),
      CardioRun.create({
        user: user._id,
        startedAt: new Date('2026-11-15T06:00:00Z'),
        endedAt: new Date('2026-11-15T06:25:00Z'),
        movingTimeSec: 1500,
        elapsedTimeSec: 1520,
        distanceMeters: 4200,
        avgPaceSecPerKm: 357,
      }),
      ChessGame.create({
        userId: user._id,
        pgn: '1. e4 e5 2. Nf3 Nc6 1-0',
        fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',
        result: '1-0',
        outcomeReason: 'resignation',
        color: 'white',
        opponentElo: 800,
        timeControl: '10+0',
        userEloBefore: 400,
        userEloAfter: 445,
        eloChange: 45,
      }),
      Attempt.create({
        userId: user._id,
        track: 'working_memory',
        level: 3,
        timeScale: 1.0,
      }),
      DayLog.create({
        userId: user._id,
        date: '2026-11-15',
        dayNumber: 4,
      }),
      TrackState.create({
        userId: user._id,
        track: 'cs',
        level: 4,
        unlocked: true,
      }),
    ]);
  }

  async function purgeUserFixtures(userId) {
    await Promise.all([
      ProgressEvent.deleteMany({ userId }),
      MissedWord.deleteMany({ userId }),
      WorkoutSession.deleteMany({ userId }),
      CardioRun.deleteMany({ user: userId }),
      ChessGame.deleteMany({ userId }),
      Attempt.deleteMany({ userId }),
      DayLog.deleteMany({ userId }),
      TrackState.deleteMany({ userId }),
      User.deleteOne({ _id: userId }),
    ]);
  }

  async function apiRequest(path, token, options = {}) {
    const res = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...(options.headers || {}),
      },
    });
    const json = await res.json();
    return { status: res.status, json };
  }

  before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(env.MONGODB_URI);
    }
    const stamp = Date.now();
    testUserA = await User.create({
      name: 'TG10 Target User A',
      email: `tg10_user_a_${stamp}@roomzero.test`,
      password: 'Password123!',
      timezone: 'Africa/Lagos',
    });
    controlUserB = await User.create({
      name: 'TG10 Control User B',
      email: `tg10_user_b_${stamp}@roomzero.test`,
      password: 'Password123!',
      timezone: 'Africa/Lagos',
    });

    tokenA = jwt.sign({ userId: testUserA._id }, env.JWT_SECRET, { expiresIn: '1h' });

    await Promise.all([
      seedUserFixtures(testUserA, `a_${stamp}`),
      seedUserFixtures(controlUserB, `b_${stamp}`),
    ]);

    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    if (testUserA?._id) await purgeUserFixtures(testUserA._id);
    if (controlUserB?._id) await purgeUserFixtures(controlUserB._id);
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });

  test('exports safe portable JSON backup and imports records strictly scoped to authenticated user', async () => {
    const exportRes = await apiRequest('/api/v1/account/export', tokenA, { method: 'GET' });
    assert.equal(exportRes.status, 200);
    assert.equal(exportRes.json.success, true);
    const data = exportRes.json.data;
    assert.equal(data.schemaVersion, '1.0');
    assert.equal(data.user.email, testUserA.email);
    assert.equal('password' in data.user, false);
    assert.equal(data.progressEvents.length, 1);
    assert.equal(data.missedWords.length, 1);
    assert.equal(data.workoutSessions.length, 1);
    assert.equal(data.cardioRuns.length, 1);
    assert.equal(data.dayLogs.length, 1);

    // Import new records even if an adversarial payload attempts to reference controlUserB
    const importRes = await apiRequest('/api/v1/account/import', tokenA, {
      method: 'POST',
      body: JSON.stringify({
        schemaVersion: '1.0',
        missedWords: [
          {
            userId: String(controlUserB._id),
            language: 'english',
            word: 'perspicacious',
            meaning: 'having ready insight',
            repetitions: 2,
          },
        ],
        progressEvents: [
          {
            userId: String(controlUserB._id),
            module: 'writing',
            page: '/writing',
            kind: 'session_completed',
            date: '2026-11-15T14:00:00Z',
            dedupeKey: `tg10_imported_${Date.now()}`,
          },
        ],
      }),
    });
    assert.equal(importRes.status, 200, JSON.stringify(importRes.json));
    assert.equal(importRes.json.data.imported.missedWords, 1);
    assert.equal(importRes.json.data.imported.progressEvents, 1);

    // Verify imports landed on testUserA and NOT on controlUserB
    assert.equal(await MissedWord.countDocuments({ userId: testUserA._id }), 2);
    assert.equal(await MissedWord.countDocuments({ userId: controlUserB._id }), 1);
    assert.equal(await ProgressEvent.countDocuments({ userId: testUserA._id }), 2);
    assert.equal(await ProgressEvent.countDocuments({ userId: controlUserB._id }), 1);
  });

  test('rejects reset without exact confirmation and cleanly wipes only testUserA on scope=everything', async () => {
    const badReset = await apiRequest('/api/v1/account/reset', tokenA, {
      method: 'POST',
      body: JSON.stringify({ scope: 'everything', confirmation: 'reset' }),
    });
    assert.equal(badReset.status, 400);

    const okReset = await apiRequest('/api/v1/account/reset', tokenA, {
      method: 'POST',
      body: JSON.stringify({ scope: 'everything', confirmation: 'RESET' }),
    });
    assert.equal(okReset.status, 200);
    assert.equal(okReset.json.success, true);

    // Assert 0 records remain for testUserA across all 7 data collections
    const aCounts = await Promise.all([
      ProgressEvent.countDocuments({ userId: testUserA._id }),
      MissedWord.countDocuments({ userId: testUserA._id }),
      WorkoutSession.countDocuments({ userId: testUserA._id }),
      CardioRun.countDocuments({ user: testUserA._id }),
      ChessGame.countDocuments({ userId: testUserA._id }),
      Attempt.countDocuments({ userId: testUserA._id }),
      DayLog.countDocuments({ userId: testUserA._id }),
    ]);
    assert.deepEqual(aCounts, [0, 0, 0, 0, 0, 0, 0]);

    // Assert TrackStates recreated at baseline configured starting levels
    const resetTracks = await TrackState.find({ userId: testUserA._id }).lean();
    const trackMap = Object.fromEntries(resetTracks.map((t) => [t.track, t.level]));
    const expectedLevels = {
      cs: 1,
      maths: 1,
      french_spelling: 2, // ENGINE_CONFIG.FRENCH_SPELLING.STARTING_LEVEL
      english_spelling: 1,
      french_writing: 1,
    };
    for (const [expectedTrack, expectedLevel] of Object.entries(expectedLevels)) {
      assert.equal(trackMap[expectedTrack], expectedLevel, `Track ${expectedTrack} should reset to level ${expectedLevel}`);
    }

    // Assert 100% of controlUserB's records remain completely untouched
    const bCounts = await Promise.all([
      ProgressEvent.countDocuments({ userId: controlUserB._id }),
      MissedWord.countDocuments({ userId: controlUserB._id }),
      WorkoutSession.countDocuments({ userId: controlUserB._id }),
      CardioRun.countDocuments({ user: controlUserB._id }),
      ChessGame.countDocuments({ userId: controlUserB._id }),
      Attempt.countDocuments({ userId: controlUserB._id }),
      DayLog.countDocuments({ userId: controlUserB._id }),
    ]);
    assert.deepEqual(bCounts, [1, 1, 1, 1, 1, 1, 1]);
  });
});
