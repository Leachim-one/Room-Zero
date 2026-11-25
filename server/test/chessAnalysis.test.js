import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  winProbability,
  classifyMove,
  computeAccuracy,
  detectLeakTag,
  isGeometricForkOrPin,
  explainMistakeWithAI,
  generateGameDebrief,
  CLASSIFICATION_THRESHOLDS,
} from '../src/services/chessAnalysis.service.js';

describe('Chess Analysis - Win Probability Model', () => {
  test('returns 50% for equal (0 cp) position', () => {
    const prob = winProbability(0);
    assert.strictEqual(Math.round(prob), 50);
  });

  test('returns ~80% for +300 cp advantage', () => {
    const prob = winProbability(300);
    assert.strictEqual(prob > 70 && prob < 85, true);
  });

  test('returns ~20% for -300 cp disadvantage', () => {
    const prob = winProbability(-300);
    assert.strictEqual(prob > 15 && prob < 30, true);
  });

  test('handles null/undefined gracefully', () => {
    assert.strictEqual(winProbability(null), 50);
    assert.strictEqual(winProbability(undefined), 50);
  });
});

describe('Chess Analysis - Move Classification Thresholds', () => {
  test('move with low CPL is classified as "excellent" when not engine top choice', () => {
    assert.strictEqual(classifyMove(10, 0, false), 'excellent');
    assert.strictEqual(classifyMove(30, 1, false), 'excellent');
  });

  test('engine best move is strictly classified as "best"', () => {
    assert.strictEqual(classifyMove(0, 0, true), 'best');
    assert.strictEqual(classifyMove(10, 0, true), 'best');
    assert.strictEqual(classifyMove(100, 0, true), 'best');
  });

  test('classifies move with CPL 60 as "good"', () => {
    assert.strictEqual(classifyMove(60, 2), 'good');
  });

  test('classifies move with CPL 120 as "inaccuracy"', () => {
    assert.strictEqual(classifyMove(120, 7), 'inaccuracy');
  });

  test('classifies move with CPL 220 as "mistake"', () => {
    assert.strictEqual(classifyMove(220, 16), 'mistake');
  });

  test('classifies move with CPL > 300 as "blunder"', () => {
    assert.strictEqual(classifyMove(450, 30), 'blunder');
  });
});

describe('Chess Analysis - CAPS2 Accuracy Calculations (Defect D11 Resolution)', () => {
  test('returns 100% for flawless game', () => {
    const moves = [
      { color: 'w', winProbDelta: 0 },
      { color: 'b', winProbDelta: 0 },
      { color: 'w', winProbDelta: 0 },
    ];
    assert.strictEqual(computeAccuracy(moves, 'w'), 100);
  });

  test('checkmated side with mate blunder scores honest low accuracy (< 75%), never 98%', () => {
    // Scholar's Mate scenario:
    // Move 1: e5 (good, delta 0)
    // Move 2: Nc6 (good, delta 1)
    // Move 3: Nf6?? (blunders mate in 1, delta 48%)
    const moves = [
      { color: 'w', winProbDelta: 0 },
      { color: 'b', winProbDelta: 0 },
      { color: 'w', winProbDelta: 0 },
      { color: 'b', winProbDelta: 1 },
      { color: 'w', winProbDelta: 0 },
      { color: 'b', winProbDelta: 48 },
      { color: 'w', winProbDelta: 0 },
    ];
    const whiteAcc = computeAccuracy(moves, 'w');
    const blackAcc = computeAccuracy(moves, 'b');

    assert.strictEqual(whiteAcc, 100);
    assert.strictEqual(blackAcc < 72, true, `Black accuracy must be honest (< 72%), got ${blackAcc}%`);
    assert.strictEqual(blackAcc > 50, true, `Black accuracy reflects 2 solid moves and 1 blunder, got ${blackAcc}%`);
  });

  test('penalizes accuracy steeply when multiple blunders occur', () => {
    const moves = [
      { color: 'w', winProbDelta: 35 },
      { color: 'w', winProbDelta: 45 },
    ];
    const acc = computeAccuracy(moves, 'w');
    assert.strictEqual(acc < 30, true, `Two heavy blunders should yield < 30% accuracy, got ${acc}%`);
  });
});

describe('Chess Analysis - Tactical Leak Heuristic Taggers', () => {
  const startFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

  test('tags early game errors (<= 10 moves) as opening_error', () => {
    const tag = detectLeakTag({
      fenBefore: startFen,
      moveSan: 'g4',
      bestMoveSan: 'e4',
      moveNumber: 2,
      clockRemainingMs: 300000,
      baseTimeMs: 600000,
      cpl: 180,
    });
    assert.strictEqual(tag, 'opening_error');
  });

  test('tags time trouble when clock is under 10% of base time', () => {
    const tag = detectLeakTag({
      fenBefore: 'r4rk1/pp3ppp/2n1p3/3p4/3P4/2PB1N2/PP3PPP/R4RK1 w - - 0 15',
      moveSan: 'b3',
      bestMoveSan: 'e4',
      moveNumber: 15,
      clockRemainingMs: 25000, // 25s out of 600s = 4.1%
      baseTimeMs: 600000,
      cpl: 200,
    });
    assert.strictEqual(tag, 'time_trouble');
  });

  test('tags missed_capture when best move captures', () => {
    const tag = detectLeakTag({
      fenBefore: 'r4rk1/pp3ppp/2n1p3/3p4/3P4/2PB1N2/PP3PPP/R4RK1 w - - 0 15',
      moveSan: 'b3',
      bestMoveSan: 'Bxh7+',
      moveNumber: 15,
      clockRemainingMs: 400000,
      baseTimeMs: 600000,
      cpl: 220,
    });
    assert.strictEqual(tag, 'missed_capture');
  });

  test('tags hung_piece when CPL >= 250', () => {
    const tag = detectLeakTag({
      fenBefore: 'r4rk1/pp3ppp/2n1p3/3p4/3P4/2PB1N2/PP3PPP/R4RK1 w - - 0 15',
      moveSan: 'Ne5',
      bestMoveSan: 'Rfe1',
      moveNumber: 15,
      clockRemainingMs: 400000,
      baseTimeMs: 600000,
      cpl: 350,
    });
    assert.strictEqual(tag, 'hung_piece');
  });
});

describe('CH-5: Geometric Tactical Diagnostics & False Positive Prevention', () => {
  const startFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

  test('normal developing moves (Nf3, Bc4, Re1) are NOT forks or pins (zero false positives)', () => {
    assert.strictEqual(isGeometricForkOrPin(startFen, 'Nf3'), false);
    assert.strictEqual(isGeometricForkOrPin('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', 'Bc4'), false);
  });

  test('detects true geometric knight fork (royal fork attacking King and Rook)', () => {
    const beforeForkFen = 'r3k2r/pp2bppp/4Nn2/8/8/8/PPPP1PPP/RNBQKB1R w KQkq - 0 1';
    assert.strictEqual(isGeometricForkOrPin(beforeForkFen, 'Nc7+'), true);
  });

  test('detects true geometric absolute pin (Bishop pinning Knight to King)', () => {
    const pinFen = 'r1bqkbnr/ppp2ppp/2np4/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 4';
    assert.strictEqual(isGeometricForkOrPin(pinFen, 'Bb5'), true);
  });

  test('detects true geometric relative pin (Bishop pinning Knight to Queen)', () => {
    const beforeBg5Fen = 'r1bqkb1r/pppp1ppp/2n2n2/4p3/4P3/3P1N2/PPP2PPP/RNBQKB1R w KQkq - 1 4';
    assert.strictEqual(isGeometricForkOrPin(beforeBg5Fen, 'Bg5'), true);
  });

  test('detectLeakTag correctly tags missed_fork_or_pin when a real geometric pin exists', () => {
    const pinFen = 'r1bqkbnr/ppp2ppp/2np4/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 4';
    const tag = detectLeakTag({
      fenBefore: pinFen,
      moveSan: 'a3', // Ineffective quiet move
      bestMoveSan: 'Bb5', // Pinning Nc6
      moveNumber: 15,
      clockRemainingMs: 400000,
      baseTimeMs: 600000,
      cpl: 150,
    });
    assert.strictEqual(tag, 'missed_fork_or_pin');
  });

  test('detectLeakTag does NOT tag normal knight development as missed_fork_or_pin', () => {
    const fen = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 2 3';
    const tag = detectLeakTag({
      fenBefore: fen,
      moveSan: 'h3',
      bestMoveSan: 'Nf3', // Simple development
      moveNumber: 15,
      clockRemainingMs: 400000,
      baseTimeMs: 600000,
      cpl: 150,
    });
    assert.notStrictEqual(tag, 'missed_fork_or_pin');
  });
});

describe('Chess Analysis - Coach Commentary & Debriefs', () => {
  test('generates dual mentor and drill instructor debrief', async () => {
    const debrief = await generateGameDebrief({
      userColor: 'white',
      result: '1-0',
      accuracyUser: 88,
      accuracyOpponent: 62,
      blundersCount: 0,
      mistakesCount: 1,
      topLeak: null,
    });

    assert.ok(debrief.mentor);
    assert.ok(debrief.drill);
    assert.match(debrief.mentor, /accuracy|disciplined/i);
    assert.match(debrief.drill, /victory|tactical/i);
  });

  test('generates fallback AI explanation when Groq is unavailable', async () => {
    const exp = await explainMistakeWithAI({
      fenBefore: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      moveSan: 'f3',
      bestMoveSan: 'e4',
      pv: ['e4', 'e5', 'Nf3'],
      evalBefore: 0,
      evalAfter: -80,
      cpl: 80,
      leakTag: 'opening_error',
    });

    assert.ok(exp.explanation);
    assert.match(exp.explanation, /f3/);
    assert.match(exp.explanation, /e4|centre|initiative|diagonal/i);
  });
});
