import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { Chess } from 'chess.js';
import { env } from '../src/config/env.js';
import { User } from '../src/models/User.js';
import { ChessProfile } from '../src/models/ChessProfile.js';
import { ChessGame } from '../src/models/ChessGame.js';
import {
  getProfile,
  updateSettings,
  submitGame,
  resignHandler,
} from '../src/controllers/chess.controller.js';
import { CHESS_LESSONS } from '../src/config/chessLessons.js';

function invokeController(handler, req) {
  return new Promise((resolve, reject) => {
    const res = {
      statusCode: 0,
      payload: null,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(data) {
        this.payload = data;
        resolve(this);
        return this;
      },
    };
    handler(req, res, (err) => {
      if (err) reject(err);
      else resolve(res);
    });
  });
}

function buildScholarPayload({ opponentId = 'tal', opponentName = 'Mikhail Tal', hintsUsed = 0, takebacksUsed = 0 } = {}) {
  const c = new Chess();
  const sans = ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'Nf6', 'Qxf7#'];
  const moves = sans.map((san, idx) => {
    const m = c.move(san);
    return {
      moveNumber: Math.floor(idx / 2) + 1,
      san: m.san,
      from: m.from,
      to: m.to,
      piece: m.piece,
      captured: m.captured || null,
      promotion: m.promotion || null,
      fen: c.fen(),
      timeSpentMs: 100,
      clockRemainingMs: null,
    };
  });
  return {
    pgn: c.pgn(),
    fen: c.fen(),
    moves,
    color: 'white',
    opponentElo: 2705,
    timeControl: '10+0',
    result: '1-0',
    outcomeReason: 'checkmate',
    opponentType: 'character',
    opponentId,
    opponentName,
    hintsUsed,
    takebacksUsed,
    evalAssistUsed: false,
  };
}

describe('Phase Q3 (R9): Chess Lab Settings, Themes & Master Stats Controller Persistence', () => {
  let testUser;

  before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(env.MONGODB_URI);
    }

    testUser = await User.findOne({ email: 'trainee_chess_q3@roomzero.local' });
    if (!testUser) {
      testUser = await User.create({
        email: 'trainee_chess_q3@roomzero.local',
        password: 'hashedPassword123',
        name: 'Chess Q3 Trainee',
        timezone: 'Africa/Lagos',
      });
    }

    await ChessProfile.deleteMany({ userId: testUser._id });
    await ChessGame.deleteMany({ userId: testUser._id });
  });

  after(async () => {
    if (testUser) {
      await ChessProfile.deleteMany({ userId: testUser._id });
      await ChessGame.deleteMany({ userId: testUser._id });
    }
    await mongoose.disconnect();
  });

  test('defaults boardTheme to slate_blue, applyBoardThemeToLearn to false, and exposes dynamic totalLessonsCount', async () => {
    const res = await invokeController(getProfile, { user: testUser });

    assert.equal(res.statusCode, 200);
    assert.equal(res.payload.data.profile.boardTheme, 'slate_blue');
    assert.equal(res.payload.data.profile.applyBoardThemeToLearn, false);
    assert.equal(res.payload.data.profile.totalLessonsCount, CHESS_LESSONS.length);
    assert.equal(res.payload.data.profile.totalLessonsCount, 43);
  });

  test('PUT settings persists valid boardTheme & applyBoardThemeToLearn and rejects unsupported themes', async () => {
    const okRes = await invokeController(updateSettings, {
      user: testUser,
      body: { boardTheme: 'classic_green', applyBoardThemeToLearn: true },
    });
    assert.equal(okRes.statusCode, 200);
    assert.equal(okRes.payload.data.boardTheme, 'classic_green');
    assert.equal(okRes.payload.data.applyBoardThemeToLearn, true);

    const profRes = await invokeController(getProfile, { user: testUser });
    assert.equal(profRes.payload.data.profile.boardTheme, 'classic_green');
    assert.equal(profRes.payload.data.profile.applyBoardThemeToLearn, true);

    await assert.rejects(
      () =>
        invokeController(updateSettings, {
          user: testUser,
          body: { boardTheme: 'neon_rainbow_invalid' },
        }),
      (err) => err && err.statusCode === 400
    );
  });

  test('submitGame and resignHandler forward opponentId & assist counts so characterStats & botStars persist', async () => {
    const winRes = await invokeController(submitGame, {
      user: testUser,
      body: buildScholarPayload({
        opponentId: 'tal',
        opponentName: 'Mikhail Tal',
        hintsUsed: 0,
        takebacksUsed: 0,
      }),
    });

    assert.equal(winRes.statusCode, 201);
    assert.equal(winRes.payload.data.starsEarned, 3);
    assert.ok(winRes.payload.data.totalStars >= 3);

    const resignRes = await invokeController(resignHandler, {
      user: testUser,
      body: {
        pgn: '1. e4',
        fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
        moves: [],
        color: 'white',
        opponentElo: 2823,
        timeControl: '10+0',
        opponentType: 'character',
        opponentId: 'carlsen',
        opponentName: 'Magnus Carlsen',
      },
    });

    assert.equal(resignRes.statusCode, 200);

    const profRes = await invokeController(getProfile, { user: testUser });
    const prof = profRes.payload.data.profile;
    assert.equal(prof.botStars.char_tal, 3);
    assert.equal(prof.characterStats.tal.wins, 1);
    assert.equal(prof.characterStats.tal.bestStars, 3);
    assert.equal(prof.characterStats.carlsen.losses, 1);
    assert.equal(prof.characterStats.carlsen.gamesPlayed, 1);
  });
});
