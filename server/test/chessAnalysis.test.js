import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  winProbability,
  classifyMove,
  computeAccuracy,
  detectLeakTag,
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
  test('classifies move with CPL <= 15 as "best"', () => {
    assert.strictEqual(classifyMove(10, 0), 'best');
  });

  test('classifies move with CPL 30 as "excellent"', () => {
    assert.strictEqual(classifyMove(30, 1), 'excellent');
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

  test('engine best move is always classified as "best"', () => {
    assert.strictEqual(classifyMove(100, 0, true), 'best');
  });
});

describe('Chess Analysis - Accuracy Calculations', () => {
  test('returns 100% for flawless game', () => {
    const moves = [
      { color: 'w', winProbDelta: 0 },
      { color: 'b', winProbDelta: 0 },
      { color: 'w', winProbDelta: 0 },
    ];
    assert.strictEqual(computeAccuracy(moves, 'w'), 100);
  });

  test('penalizes accuracy when win probability drops occur', () => {
    const moves = [
      { color: 'w', winProbDelta: 15 },
      { color: 'w', winProbDelta: 25 },
    ];
    const acc = computeAccuracy(moves, 'w');
    assert.strictEqual(acc < 70 && acc > 30, true);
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
    assert.match(exp.explanation, /e4/);
  });
});
