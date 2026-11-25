import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeElo,
  computeGlicko,
  categorizeTimeControl,
  validateGameMoves,
  validateMove,
  determineResult,
} from '../src/services/chess.service.js';
import { Chess } from 'chess.js';
import { MODULE_REGISTRY } from '../src/config/modules.js';

describe('Chess Lab - Pure Elo Rating Calculations', () => {
  test('calculates standard win against equal rating with provisional K-factor (40)', () => {
    // Both 1200, gamesPlayed = 5 (< 30 -> K=40)
    // Expected score = 0.5. Win = 1. delta = 40 * (1 - 0.5) = +20
    const newElo = computeElo(1200, 1200, 1, 5);
    assert.strictEqual(newElo, 1220);
  });

  test('calculates standard loss against equal rating with provisional K-factor (40)', () => {
    // Both 1200, gamesPlayed = 5. Loss = 0. delta = 40 * (0 - 0.5) = -20
    const newElo = computeElo(1200, 1200, 0, 5);
    assert.strictEqual(newElo, 1180);
  });

  test('calculates draw against equal rating yields 0 change', () => {
    // Both 1200, draw = 0.5. delta = 40 * (0.5 - 0.5) = 0
    const newElo = computeElo(1200, 1200, 0.5, 10);
    assert.strictEqual(newElo, 1200);
  });

  test('uses normal K-factor (20) for established player (30-99 games)', () => {
    // Win against equal rating: delta = 20 * (1 - 0.5) = +10
    const newElo = computeElo(1400, 1400, 1, 50);
    assert.strictEqual(newElo, 1410);
  });

  test('uses veteran K-factor (10) for 100+ games', () => {
    // Win against equal rating: delta = 10 * (1 - 0.5) = +5
    const newElo = computeElo(1600, 1600, 1, 150);
    assert.strictEqual(newElo, 1605);
  });

  test('upset win against significantly higher rated opponent yields large gain', () => {
    // Player 1000 vs Opponent 1400.
    // Expected score E = 1 / (1 + 10^1) = 1/11 ~ 0.0909
    // Win (1): delta = round(40 * (1 - 0.0909)) = round(40 * 0.9091) = +36
    const newElo = computeElo(1000, 1400, 1, 10);
    assert.strictEqual(newElo, 1036);
  });

  test('loss against much higher rated opponent loses minimal points', () => {
    // Player 1000 vs Opponent 1400.
    // Loss (0): delta = round(40 * (0 - 0.0909)) = -4
    const newElo = computeElo(1000, 1400, 0, 10);
    assert.strictEqual(newElo, 996);
  });

  test('enforces floor rating of 100 (Chess.com standard)', () => {
    const newElo = computeElo(110, 1800, 0, 5);
    assert.strictEqual(newElo >= 100, true);
  });
});

describe('Chess Lab - Move & Game Validation Engine', () => {
  test('validates legal opening moves sequence (Scholar Mate sequence)', () => {
    const scholarMoves = [
      { from: 'e2', to: 'e4', promotion: 'q' },
      { from: 'e7', to: 'e5', promotion: 'q' },
      { from: 'd1', to: 'h5', promotion: 'q' },
      { from: 'b8', to: 'c6', promotion: 'q' },
      { from: 'f1', to: 'c4', promotion: 'q' },
      { from: 'g8', to: 'f6', promotion: 'q' },
      { from: 'h5', to: 'f7', promotion: 'q' }, // Checkmate!
    ];

    const result = validateGameMoves(scholarMoves);
    assert.strictEqual(result.valid, true);
    assert.strictEqual(typeof result.finalFen, 'string');
    assert.strictEqual(typeof result.pgn, 'string');
  });

  test('rejects illegal move sequence immediately', () => {
    const illegalMoves = [
      { from: 'e2', to: 'e5' }, // Pawn cannot jump to e5 on turn 1
    ];

    const result = validateGameMoves(illegalMoves);
    assert.strictEqual(result.valid, false);
    assert.match(result.error, /(Invalid|Illegal) move/);
  });

  test('determines checkmate accurately', () => {
    const c = new Chess();
    c.move('e4');
    c.move('e5');
    c.move('Qh5');
    c.move('Nc6');
    c.move('Bc4');
    c.move('Nf6');
    c.move('Qxf7#');

    const outcome = determineResult(c.fen());
    assert.deepStrictEqual(outcome, {
      result: '1-0',
      outcomeReason: 'checkmate',
    });
  });

  test('determines stalemate accurately', () => {
    // Known stalemate position: 8/8/8/8/8/7k/5q2/7K w - - 0 1
    const stalemateFen = '8/8/8/8/8/7k/5q2/7K w - - 0 1';
    const outcome = determineResult(stalemateFen);
    assert.deepStrictEqual(outcome, {
      result: '1/2-1/2',
      outcomeReason: 'stalemate',
    });
  });

  test('determines insufficient material accurately', () => {
    // Bare Kings
    const bareKings = '8/8/8/8/8/4k3/8/4K3 w - - 0 1';
    const outcome = determineResult(bareKings);
    assert.deepStrictEqual(outcome, {
      result: '1/2-1/2',
      outcomeReason: 'insufficient_material',
    });
  });
});

describe('Chess Lab - Super-App Module Registration', () => {
  test('chess is registered in MODULE_REGISTRY with unlockDay 8 and user models', () => {
    const chessModule = MODULE_REGISTRY.chess;
    assert.ok(chessModule);
    assert.strictEqual(chessModule.key, 'chess');
    assert.strictEqual(chessModule.unlockDay, 8);
    assert.strictEqual(chessModule.models.length >= 2, true);
    assert.strictEqual(typeof chessModule.reset, 'function');
  });
});

describe('Chess Lab (WP-R3) - Glicko-Style System & Time Categories', () => {
  test('time controls are categorized correctly according to Chess.com principles', () => {
    assert.strictEqual(categorizeTimeControl('1+1'), 'bullet');
    assert.strictEqual(categorizeTimeControl('3+2'), 'blitz');
    assert.strictEqual(categorizeTimeControl('5+0'), 'blitz');
    assert.strictEqual(categorizeTimeControl('10+0'), 'rapid');
    assert.strictEqual(categorizeTimeControl('15+10'), 'rapid');
    assert.strictEqual(categorizeTimeControl('unlimited'), 'unrated');
  });

  test('Glicko: large swing on early provisional games (RD=350)', () => {
    const res = computeGlicko({
      rating: 400,
      rd: 350,
      opponentRating: 400,
      opponentRd: 200,
      score: 1, // win
    });

    assert.ok(res.ratingChange > 50, `Expected >50 rating change, got ${res.ratingChange}`);
    assert.ok(res.newRating > 450);
    assert.ok(res.newRd < 350);
    assert.strictEqual(res.isProvisional, true);
  });

  test('Glicko: smaller swing for established player (RD=60)', () => {
    const res = computeGlicko({
      rating: 1200,
      rd: 60,
      opponentRating: 1200,
      opponentRd: 200,
      score: 1, // win
    });

    assert.ok(res.ratingChange < 20, `Expected <20 rating change, got ${res.ratingChange}`);
    assert.strictEqual(res.isProvisional, false);
  });

  test('Glicko: allows ratings to drop below 400 upon losses without artificial clamping', () => {
    const res = computeGlicko({
      rating: 400,
      rd: 350,
      opponentRating: 400,
      opponentRd: 200,
      score: 0, // loss
    });

    assert.ok(res.newRating < 400, `Expected newRating < 400, got ${res.newRating}`);
    assert.ok(res.newRating >= 100, `Expected newRating >= 100, got ${res.newRating}`);
    assert.ok(res.ratingChange < 0, `Expected negative ratingChange, got ${res.ratingChange}`);
    assert.ok(res.newRd <= 350);
  });

  test('Glicko: enforces absolute floor of 100 (Chess.com standard) on extreme losses', () => {
    const res = computeGlicko({
      rating: 120,
      rd: 350,
      opponentRating: 100,
      opponentRd: 200,
      score: 0, // loss
    });

    assert.strictEqual(res.newRating, 100);
    assert.strictEqual(res.newRating >= 100, true);
  });
});
