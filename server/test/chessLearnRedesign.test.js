import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import express from 'express';
import jwt from 'jsonwebtoken';
import { Chess } from 'chess.js';
import { env } from '../src/config/env.js';
import { CHESS_LESSONS, CHESS_MODULES } from '../src/config/chessLessons.js';
import { applyLessonBlueprint } from '../src/config/chessLessonBlueprints.js';
import { getBookMetadata, lookupOpeningPosition, evaluateOpeningMove } from '../src/services/chessOpenings.service.js';
import { POSITION_GENERATORS, generateEndgameChallenge } from '../src/services/chessPositionGenerator.service.js';
import {
  MASTERY_CONFIG,
  getCurriculumLessons,
  getLessonChallenge,
  recordLessonAttempt,
} from '../src/services/chessLearn.service.js';
import { ChessProfile } from '../src/models/ChessProfile.js';
import { DayLog } from '../src/models/DayLog.js';
import { ProgressEvent } from '../src/models/ProgressEvent.js';
import { User } from '../src/models/User.js';
import { UserFeaturePreference } from '../src/models/UserFeaturePreference.js';
import chessRoutes from '../src/routes/chess.routes.js';

function wordCount(text) {
  return String(text || '').trim().split(/\s+/).filter(Boolean).length;
}

describe('P5 Chess Lab Learn Redesign — Curriculum, CC0 Openings, Generators & Unified Mastery', () => {
  const createdUserIds = [];

  after(async () => {
    if (mongoose.connection.readyState === 1 && createdUserIds.length > 0) {
      await ChessProfile.deleteMany({ userId: { $in: createdUserIds } });
      await DayLog.deleteMany({ userId: { $in: createdUserIds } });
      await ProgressEvent.deleteMany({ userId: { $in: createdUserIds } });
      await UserFeaturePreference.deleteMany({ userId: { $in: createdUserIds } });
      await User.deleteMany({ _id: { $in: createdUserIds } });
    }
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });

  it('includes 43 unique lessons including Boden’s Mate with <=120w Read cards and legal demos', () => {
    assert.strictEqual(CHESS_LESSONS.length, 43);
    const boden = CHESS_LESSONS.find((l) => l.id === 'mate_bodens_mate');
    assert.ok(boden, 'mate_bodens_mate missing from CHESS_LESSONS');
    assert.strictEqual(boden.module, 'piece_values_and_mates');

    for (const mod of CHESS_MODULES) {
      assert.ok(CHESS_LESSONS.some((l) => l.module === mod.key), `Module ${mod.key} empty`);
    }

    for (const raw of CHESS_LESSONS) {
      const l = applyLessonBlueprint(raw);
      const wc = wordCount(l.text?.summary);
      assert.ok(wc > 0 && wc <= 120, `[${l.id}] text.summary has ${wc} words (expected 1..120)`);
      assert.ok(l.text?.keyIdea, `[${l.id}] missing keyIdea`);
      assert.ok(Array.isArray(l.text?.commonMistakes) && l.text.commonMistakes.length >= 2, `[${l.id}] missing commonMistakes`);

      const demoChess = new Chess(l.demo.startFen);
      assert.strictEqual(l.demo.captions.length, l.demo.moves.length, `[${l.id}] captions length mismatch`);
      for (const mv of l.demo.moves) {
        assert.ok(demoChess.move(mv), `[${l.id}] illegal demo move ${mv}`);
      }

      const startChess = new Chess(l.challenge.startFen);
      assert.ok(!startChess.isGameOver(), `[${l.id}] challenge.startFen is already game over`);
      for (const v of l.challenge.variants || []) {
        const vChess = new Chess(v.fen);
        assert.ok(!vChess.isGameOver(), `[${l.id}] variant fen already game over`);
      }
    }
  });

  it('provides CC0-1.0 Lichess opening dataset with >=150 lines, book replies & deviation explanations', () => {
    const meta = getBookMetadata();
    assert.strictEqual(meta.license, 'CC0-1.0');
    assert.ok(meta.totalVariations >= 150, `Expected >= 150 CC0 lines, got ${meta.totalVariations}`);

    const lookup = lookupOpeningPosition({
      fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',
      category: 'italian',
    });
    assert.strictEqual(lookup.inBook, true);
    assert.ok(lookup.continuations.some((c) => c.san === 'Bc4'));

    const italianOk = evaluateOpeningMove({
      fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',
      move: 'Bc4',
      expectedCategory: 'italian',
      replySeed: 0,
    });
    assert.strictEqual(italianOk.legal, true);
    assert.strictEqual(italianOk.inBook, true);
    assert.strictEqual(italianOk.matchedTargetOpening, true);
    assert.ok(italianOk.opponentReply?.san, 'Expected CC0 opponent book reply in Italian Game');

    const deviation = evaluateOpeningMove({
      fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      move: 'h4',
      expectedCategory: 'golden_rules',
    });
    assert.strictEqual(deviation.legal, true);
    assert.strictEqual(deviation.handoffToEngine, true);
    assert.match(deviation.explanation || '', /Sideline|center|opening/i);
  });

  it('generates varied legal endgame challenges across all 5 generators', () => {
    const requiredGenerators = ['kq_mate', 'kr_mate', 'two_rooks_mate', 'opposition_kp', 'rule_of_square'];
    for (const g of requiredGenerators) {
      assert.ok(POSITION_GENERATORS[g], `Missing generator ${g}`);
      const seenFens = new Set();
      for (let seed = 0; seed < 5; seed++) {
        const res = generateEndgameChallenge(g, seed);
        const c = new Chess(res.fen);
        assert.ok(!c.isGameOver() && !c.inCheck(), `[${g} seed=${seed}] must be legal non-terminal position`);
        seenFens.add(res.fen);
      }
      assert.ok(seenFens.size >= 3, `[${g}] generated only ${seenFens.size} distinct boards across 5 seeds`);
    }
  });

  it('enforces goal passing, hint credit penalty, DayLog/ProgressEvent & chess.learn feature toggle', async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(env.MONGODB_URI);
    }

    const userId = new mongoose.Types.ObjectId();
    createdUserIds.push(userId);

    const currBefore = await getCurriculumLessons(userId);
    assert.strictEqual(currBefore.totalLessons, 43);
    assert.strictEqual(MASTERY_CONFIG.requiredChallenges, 2);

    // Varied challenge check
    const ch0 = await getLessonChallenge(userId, 'mate_queen_box', { variantIndex: 0 });
    const ch1 = await getLessonChallenge(userId, 'mate_queen_box', { variantIndex: 1 });
    assert.notStrictEqual(ch0.fen, ch1.fen, 'Expected different generated FENs on retry');

    // Failed attempt awards zero credit and does NOT mark completed
    const failResp = await recordLessonAttempt(
      userId,
      'mate_bodens_mate',
      { passed: false, goal: 'checkmate', movesPlayed: ['Bg5'], userMovesCount: 1, efficiencyScore: 0, hintsUsed: 0 },
      { timezone: 'Africa/Lagos' }
    );
    assert.strictEqual(failResp.passed, false);
    assert.strictEqual(failResp.creditEarned, 0);
    assert.strictEqual(failResp.masteryPoints, 0);
    assert.strictEqual(failResp.mastered, false);

    // Passing with 2+ hints grants 0.5 reduced credit
    const hintedPass = await recordLessonAttempt(
      userId,
      'mate_bodens_mate',
      { passed: true, goal: 'checkmate', movesPlayed: ['Qxc6+', 'bxc6', 'Ba6#'], userMovesCount: 2, efficiencyScore: 76, hintsUsed: 2, variantIndex: 0 },
      { timezone: 'Africa/Lagos' }
    );
    assert.strictEqual(hintedPass.passed, true);
    assert.strictEqual(hintedPass.creditEarned, 0.5);
    assert.strictEqual(hintedPass.reducedCreditApplied, true);
    assert.strictEqual(hintedPass.mastered, false);

    // Two clean passes (1.0 each) push points to 2.5 >= 2 -> MASTERED!
    await recordLessonAttempt(
      userId,
      'mate_bodens_mate',
      { passed: true, goal: 'checkmate', movesPlayed: ['Ba6#'], userMovesCount: 1, efficiencyScore: 100, hintsUsed: 0, variantIndex: 1 },
      { timezone: 'Africa/Lagos' }
    );
    const masterPass = await recordLessonAttempt(
      userId,
      'mate_bodens_mate',
      { passed: true, goal: 'checkmate', movesPlayed: ['Qxc6+', 'bxc6', 'Ba6#'], userMovesCount: 2, efficiencyScore: 100, hintsUsed: 0, variantIndex: 0 },
      { timezone: 'Africa/Lagos' }
    );
    assert.strictEqual(masterPass.mastered, true);
    assert.ok(masterPass.masteryPoints >= 2);

    const profile = await ChessProfile.findOne({ userId }).lean();
    assert.ok(profile.masteredLessons.includes('mate_bodens_mate'));

    const evCount = await ProgressEvent.countDocuments({ userId, module: 'chess', page: '/chess', kind: 'session_completed' });
    assert.ok(evCount >= 3);

    // Feature toggle gating on chess.learn routes through full requireAuth + requireFeature stack
    const authUser = await User.create({
      name: 'P5 Toggle Test',
      email: `p5_toggle_${Date.now()}@roomzero.test`,
      password: 'TestPass123!',
    });
    createdUserIds.push(authUser._id);
    const bearer = jwt.sign({ userId: authUser._id }, env.JWT_SECRET, { expiresIn: '1h' });

    await UserFeaturePreference.findOneAndUpdate(
      { userId: authUser._id },
      { $set: { userId: authUser._id, disabledFeatureIds: ['chess.learn'] } },
      { upsert: true }
    );

    const app = express();
    app.use(express.json());
    app.use('/api/v1/chess', chessRoutes);
    app.use((err, _req, res, _next) => {
      res.status(err.statusCode || 500).json({ success: false, code: err.code, message: err.message });
    });

    const srv = app.listen(0);
    try {
      const port = srv.address().port;
      const r1 = await fetch(`http://127.0.0.1:${port}/api/v1/chess/lessons/mate_bodens_mate/challenge`, {
        headers: { Authorization: `Bearer ${bearer}` },
      });
      assert.strictEqual(r1.status, 403);
      const r2 = await fetch(`http://127.0.0.1:${port}/api/v1/chess/openings/lookup?category=italian`, {
        headers: { Authorization: `Bearer ${bearer}` },
      });
      assert.strictEqual(r2.status, 403);
    } finally {
      srv.close();
    }
  });

  it('starts every one of the 43 lessons in DO from its Watch position with legal player keyMoves', async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(env.MONGODB_URI);
    }
    const userId = new mongoose.Types.ObjectId();
    createdUserIds.push(userId);

    for (const raw of CHESS_LESSONS) {
      const l = applyLessonBlueprint(raw);
      const ch = await getLessonChallenge(userId, l.id, { variantIndex: 0 });
      const fenChess = new Chess(ch.fen);
      assert.strictEqual(
        fenChess.turn(),
        ch.turn,
        `[${l.id}] ch.turn=${ch.turn} does not match FEN turn=${fenChess.turn()}`
      );
      assert.ok(!fenChess.isGameOver(), `[${l.id}] DO starting FEN must not be terminal`);
      assert.strictEqual(ch.allowEnginePlay, true, `[${l.id}] DO must allow live match`);
      assert.ok(
        Array.isArray(ch.keyMoves) && ch.keyMoves.length > 0,
        `[${l.id}] expected legal keyMoves in Watch position`
      );
      const kmRes = new Chess(ch.fen).move(ch.keyMoves[0]);
      assert.ok(kmRes, `[${l.id}] first keyMove ${ch.keyMoves[0]} is illegal in ${ch.fen}`);

      // Verify exact Watch correspondence
      const demoTurn = String(l.demo.startFen || '').split(' ')[1];
      if (demoTurn === 'w') {
        assert.strictEqual(ch.fen, l.demo.startFen, `[${l.id}] DO must start from exact Watch startFen`);
      } else {
        const expected = new Chess(l.demo.startFen);
        expected.move(l.demo.moves[0]);
        assert.strictEqual(ch.fen, expected.fen(), `[${l.id}] DO must start right after Watch setup move`);
      }
    }
  });
});
