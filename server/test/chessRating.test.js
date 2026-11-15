import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import {
  computeGlicko,
  CHESS_RATING_CONSTANTS,
} from '../src/services/chessRating.service.js';
import { recordGame, getChessStats } from '../src/services/chess.service.js';
import { User } from '../src/models/User.js';
import { ChessProfile } from '../src/models/ChessProfile.js';
import { ChessGame } from '../src/models/ChessGame.js';
import { DayLog } from '../src/models/DayLog.js';
import { ProgressEvent } from '../src/models/ProgressEvent.js';

describe('TG2: Chess Rating Verification (Glicko-1)', () => {
  test('full 18-case Glicko matrix (Provisional vs Established x Equal/+200/-200 x Win/Draw/Loss)', () => {
    const matrix = [];
    const tiers = [
      { label: 'Provisional (RD=350)', rd: 350, rating: 1200 },
      { label: 'Established (RD=50)', rd: 50, rating: 1200 },
    ];
    const oppOffsets = [
      { label: 'Equal (0)', delta: 0 },
      { label: 'Higher (+200)', delta: 200 },
      { label: 'Lower (-200)', delta: -200 },
    ];
    const outcomes = [
      { label: 'Win', score: 1 },
      { label: 'Draw', score: 0.5 },
      { label: 'Loss', score: 0 },
    ];

    for (const tier of tiers) {
      for (const opp of oppOffsets) {
        for (const out of outcomes) {
          const res = computeGlicko({
            rating: tier.rating,
            rd: tier.rd,
            opponentRating: tier.rating + opp.delta,
            opponentRd: CHESS_RATING_CONSTANTS.CALIBRATED_BOT_OPPONENT_RD,
            score: out.score,
          });
          matrix.push({
            tier: tier.label,
            opponent: opp.label,
            outcome: out.label,
            ratingChange: res.ratingChange,
            newRating: res.newRating,
            newRd: res.newRd,
          });

          assert.ok(Number.isFinite(res.newRating) && res.newRating >= 100);
          assert.ok(Number.isFinite(res.newRd) && res.newRd >= 45 && res.newRd <= 350);
        }
      }
    }

    assert.strictEqual(matrix.length, 18);

    // Provisional swings strictly exceed established swings for equal win
    const provWin = matrix.find(
      (m) => m.tier.startsWith('Provisional') && m.opponent === 'Equal (0)' && m.outcome === 'Win'
    );
    const estWin = matrix.find(
      (m) => m.tier.startsWith('Established') && m.opponent === 'Equal (0)' && m.outcome === 'Win'
    );
    const estLoss = matrix.find(
      (m) => m.tier.startsWith('Established') && m.opponent === 'Equal (0)' && m.outcome === 'Loss'
    );
    const estDraw = matrix.find(
      (m) => m.tier.startsWith('Established') && m.opponent === 'Equal (0)' && m.outcome === 'Draw'
    );
    const estUpsetWin = matrix.find(
      (m) => m.tier.startsWith('Established') && m.opponent === 'Higher (+200)' && m.outcome === 'Win'
    );
    const estFavLoss = matrix.find(
      (m) => m.tier.startsWith('Established') && m.opponent === 'Lower (-200)' && m.outcome === 'Loss'
    );

    assert.ok(provWin.ratingChange > 100, `Expected big provisional swing >100, got ${provWin.ratingChange}`);
    assert.ok(
      estWin.ratingChange >= 4 && estWin.ratingChange <= 10,
      `Expected established equal win delta in [4, 10], got ${estWin.ratingChange}`
    );
    assert.ok(
      estLoss.ratingChange <= -4 && estLoss.ratingChange >= -10,
      `Expected established equal loss delta in [-10, -4], got ${estLoss.ratingChange}`
    );
    assert.strictEqual(estDraw.ratingChange, 0);
    assert.ok(estUpsetWin.ratingChange > estWin.ratingChange, 'Beating +200 opponent awards more points');
    assert.ok(estFavLoss.ratingChange < estLoss.ratingChange, 'Losing to -200 opponent costs more points');
  });

  test('RD decays with games from provisional 350 into established <=65 and floors at 45', () => {
    let rating = 400;
    let rd = 350;
    const rdHistory = [rd];

    for (let i = 0; i < 20; i += 1) {
      const score = i % 2 === 0 ? 1 : 0; // alternating win/loss around 400
      const res = computeGlicko({
        rating,
        rd,
        opponentRating: 400,
        opponentRd: CHESS_RATING_CONSTANTS.CALIBRATED_BOT_OPPONENT_RD,
        score,
      });
      rating = res.newRating;
      rd = res.newRd;
      rdHistory.push(rd);
    }

    assert.strictEqual(rdHistory[1] < rdHistory[0], true, 'RD must decrease after game 1');
    assert.ok(rdHistory[15] <= 65, `Expected RD <= 65 after 15 games, got ${rdHistory[15]}`);
    assert.ok(rd >= 45, `Expected RD >= 45 floor, got ${rd}`);

    // Once established (~game 15), equal win must fall in [4, 10]
    const settledWin = computeGlicko({
      rating: 400,
      rd: rdHistory[15],
      opponentRating: 400,
      opponentRd: CHESS_RATING_CONSTANTS.CALIBRATED_BOT_OPPONENT_RD,
      score: 1,
    });
    assert.ok(
      settledWin.ratingChange >= 4 && settledWin.ratingChange <= 10,
      `Settled equal win delta must be in [4, 10], got ${settledWin.ratingChange}`
    );
  });

  test('guards against NaN or negative ratings under corrupted inputs', () => {
    const nanInput = computeGlicko({
      rating: NaN,
      rd: NaN,
      opponentRating: undefined,
      opponentRd: -50,
      score: 1,
    });
    assert.ok(Number.isFinite(nanInput.newRating) && nanInput.newRating >= 100);
    assert.ok(Number.isFinite(nanInput.newRd) && nanInput.newRd >= 45);
  });

  describe('Database persistence and ProgressEvent emission per game', () => {
    let testUser;

    before(async () => {
      if (mongoose.connection.readyState === 0) {
        await mongoose.connect(env.MONGODB_URI);
      }
      testUser = await User.create({
        name: 'TG2 Chess Rating Tester',
        email: `tg2_chess_${Date.now()}@roomzero.test`,
        password: 'TestPassword123!',
        timezone: 'Africa/Lagos',
      });
    });

    after(async () => {
      if (testUser?._id) {
        await Promise.all([
          ProgressEvent.deleteMany({ userId: testUser._id }),
          ChessGame.deleteMany({ userId: testUser._id }),
          ChessProfile.deleteMany({ userId: testUser._id }),
          DayLog.deleteMany({ userId: testUser._id }),
          User.deleteOne({ _id: testUser._id }),
        ]);
      }
      if (mongoose.connection.readyState !== 0) {
        await mongoose.disconnect();
      }
    });

    test('starts at 400, persists rating across reload/restart, and emits exactly 1 ProgressEvent per game', async () => {
      const initialStats = await getChessStats(testUser._id);
      assert.strictEqual(initialStats.profile.rating, 400);
      assert.strictEqual(initialStats.profile.rd, 350);

      // Game 1: rapid win against 400 bot
      const g1 = await recordGame({
        userId: testUser._id,
        pgn: '1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7#',
        fen: 'r1bqkb1r/pppp1Qpp/2n2n2/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 4',
        moves: [],
        color: 'white',
        opponentElo: 400,
        timeControl: '10+0',
        result: '1-0',
        outcomeReason: 'checkmate',
        opponentType: 'engine',
        engineLevel: 1,
      });

      assert.ok(g1.newRating > 400);
      assert.ok(g1.profile.rd < 350);

      // Re-fetch fresh from DB (simulating server restart)
      const persisted = await ChessProfile.findOne({ userId: testUser._id }).lean();
      assert.strictEqual(persisted.rating, g1.newRating);
      assert.strictEqual(persisted.rapid.rating, g1.newRating);

      // Game 2
      await recordGame({
        userId: testUser._id,
        pgn: '1. e4 e5 2. Nf3 Nc6',
        fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',
        moves: [],
        color: 'black',
        opponentElo: g1.newRating,
        timeControl: '10+0',
        result: '1/2-1/2',
        outcomeReason: 'draw_agreed',
        opponentType: 'engine',
        engineLevel: 2,
      });

      const events = await ProgressEvent.find({
        userId: testUser._id,
        module: 'chess',
        kind: 'session_completed',
      }).lean();

      assert.strictEqual(events.length, 2, 'Expected strictly one ProgressEvent per completed game');
    });
  });
});
