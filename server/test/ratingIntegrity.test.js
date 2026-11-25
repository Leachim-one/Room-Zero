import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeGlicko,
  computeElo,
  categorizeTimeControl,
} from '../src/services/chess.service.js';
import { calculatePuzzleEloChange } from '../src/services/chessLearn.service.js';

describe('CH-1: Rating Integrity & Math Consistency', () => {
  describe('1. Unclamped Rating Calculations (100 Floor)', () => {
    test('computeGlicko allows rating to drop below 400 upon losses', () => {
      // 400 player losing against 400 bot (RD=350)
      const res = computeGlicko({
        rating: 400,
        rd: 350,
        opponentRating: 400,
        opponentRd: 200,
        score: 0,
      });

      assert.ok(res.newRating < 400, `Expected newRating < 400, got ${res.newRating}`);
      assert.ok(res.newRating >= 100, `Expected newRating >= 100, got ${res.newRating}`);
      assert.ok(res.ratingChange < 0, `Expected negative ratingChange, got ${res.ratingChange}`);
    });

    test('computeGlicko simulates 11 losses and 1 win from 400 without getting stuck at 400', () => {
      let rating = 400;
      let rd = 350;

      // 5 consecutive losses
      for (let i = 0; i < 5; i++) {
        const out = computeGlicko({
          rating,
          rd,
          opponentRating: 400,
          opponentRd: 200,
          score: 0,
        });
        rating = out.newRating;
        rd = out.newRd;
      }

      // Rating must have dropped significantly below 400
      assert.ok(rating < 300, `Expected rating < 300 after 5 losses, got ${rating}`);
      assert.ok(rating >= 100, `Expected rating >= 100, got ${rating}`);

      // 1 win yields positive recovery
      const winOut = computeGlicko({
        rating,
        rd,
        opponentRating: 400,
        opponentRd: 200,
        score: 1,
      });

      assert.ok(winOut.ratingChange > 0, `Expected positive gain on win, got ${winOut.ratingChange}`);
      assert.ok(winOut.newRating > rating);
    });

    test('computeGlicko enforces Chess.com absolute floor of 100', () => {
      const res = computeGlicko({
        rating: 110,
        rd: 350,
        opponentRating: 100,
        opponentRd: 200,
        score: 0,
      });

      assert.strictEqual(res.newRating, 100);
      assert.ok(res.newRating >= 100);
    });

    test('computeElo allows ratings below 400 and respects 100 floor', () => {
      const drop = computeElo(380, 400, 0, 5);
      assert.ok(drop < 380, `Expected drop < 380, got ${drop}`);
      assert.ok(drop >= 100, `Expected drop >= 100, got ${drop}`);

      const clamped = computeElo(110, 500, 0, 5);
      assert.strictEqual(clamped >= 100, true);
    });

    test('calculatePuzzleEloChange allows puzzle rating to drop below 400', () => {
      const failedChange = calculatePuzzleEloChange(400, 400, false);
      assert.ok(failedChange < 400, `Expected puzzle rating < 400 on fail, got ${failedChange}`);
      assert.ok(failedChange >= 100, `Expected puzzle rating >= 100, got ${failedChange}`);

      // Extreme loss clamps at 100
      const floorChange = calculatePuzzleEloChange(102, 102, false);
      assert.strictEqual(floorChange, 100);
    });
  });

  describe('2. Time Control Separation & Rating Integrity', () => {
    test('categorizes time controls strictly', () => {
      assert.strictEqual(categorizeTimeControl('1+0'), 'bullet');
      assert.strictEqual(categorizeTimeControl('2+1'), 'bullet');
      assert.strictEqual(categorizeTimeControl('3+0'), 'blitz');
      assert.strictEqual(categorizeTimeControl('5+3'), 'blitz');
      assert.strictEqual(categorizeTimeControl('10+0'), 'rapid');
      assert.strictEqual(categorizeTimeControl('15+10'), 'rapid');
      assert.strictEqual(categorizeTimeControl('unlimited'), 'unrated');
    });
  });
});
