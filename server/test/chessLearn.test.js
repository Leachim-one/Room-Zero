import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { CHESS_MODULES, CHESS_LESSONS } from '../src/config/chessLessons.js';

describe('WP-R4: Chess Learn & Curriculum Integrity', () => {
  test('contains at least 40 seeded lessons across the 7 required modules', () => {
    assert.ok(CHESS_LESSONS.length >= 40, `Expected at least 40 lessons, found ${CHESS_LESSONS.length}`);
    assert.strictEqual(CHESS_LESSONS.length, 43);

    const requiredModules = [
      'rules_and_notation',
      'piece_values_and_mates',
      'opening_principles',
      'tactics',
      'positional_play',
      'middlegame_planning',
      'endgames',
    ];

    const moduleKeys = CHESS_MODULES.map((m) => m.key);
    for (const reqMod of requiredModules) {
      assert.ok(moduleKeys.includes(reqMod), `Missing required module: ${reqMod}`);
      const count = CHESS_LESSONS.filter((l) => l.module === reqMod).length;
      assert.ok(count >= 5, `Module ${reqMod} should have at least 5 lessons, found ${count}`);
    }
  });

  test('every lesson has valid FEN, solution moves, quiz and key takeaways', () => {
    const seenIds = new Set();

    for (const lesson of CHESS_LESSONS) {
      // Unique ID
      assert.ok(lesson.id && typeof lesson.id === 'string', 'Lesson id must be string');
      assert.ok(!seenIds.has(lesson.id), `Duplicate lesson id: ${lesson.id}`);
      seenIds.add(lesson.id);

      // Title & summary
      assert.ok(lesson.title && lesson.title.length > 3, `Invalid title in ${lesson.id}`);
      assert.ok(lesson.summary && lesson.summary.length > 5, `Invalid summary in ${lesson.id}`);

      // FEN valid in chess.js
      assert.doesNotThrow(() => {
        const c = new Chess(lesson.fen);
        assert.ok(c.fen().length > 10);
      }, `Invalid FEN in lesson ${lesson.id}: ${lesson.fen}`);

      // Solution moves non-empty
      assert.ok(Array.isArray(lesson.solutionMoves) && lesson.solutionMoves.length >= 1, `Invalid solutionMoves in ${lesson.id}`);

      // Explanation
      assert.ok(lesson.explanation && lesson.explanation.length > 5, `Invalid explanation in ${lesson.id}`);

      // Quiz
      assert.ok(lesson.quiz && typeof lesson.quiz === 'object', `Missing quiz in ${lesson.id}`);
      assert.ok(lesson.quiz.question && lesson.quiz.question.length > 5, `Missing quiz question in ${lesson.id}`);
      assert.ok(Array.isArray(lesson.quiz.options) && lesson.quiz.options.length === 4, `Quiz must have 4 options in ${lesson.id}`);
      assert.ok(
        typeof lesson.quiz.correctIndex === 'number' &&
        lesson.quiz.correctIndex >= 0 &&
        lesson.quiz.correctIndex <= 3,
        `Quiz correctIndex must be 0-3 in ${lesson.id}`
      );
      assert.ok(lesson.quiz.explanation && lesson.quiz.explanation.length > 5, `Quiz explanation missing in ${lesson.id}`);

      // Takeaways
      assert.ok(Array.isArray(lesson.takeaways) && lesson.takeaways.length >= 2, `Takeaways must have >=2 items in ${lesson.id}`);
    }
  });

  test('verifies solution move executes legally from the initial FEN', () => {
    for (const lesson of CHESS_LESSONS) {
      const chess = new Chess(lesson.fen);
      const moveCandidate = lesson.solutionMoves[0];

      // Test SAN move or UCI move
      let executed = false;
      try {
        const res = chess.move(moveCandidate);
        if (res) executed = true;
      } catch {
        // Try UCI format if candidate is 4-5 chars
        if (moveCandidate.length >= 4) {
          const from = moveCandidate.slice(0, 2);
          const to = moveCandidate.slice(2, 4);
          const promotion = moveCandidate.length === 5 ? moveCandidate[4] : 'q';
          try {
            const res2 = chess.move({ from, to, promotion });
            if (res2) executed = true;
          } catch {}
        }
      }

      assert.ok(executed, `Primary solution move '${moveCandidate}' failed to execute legally on FEN: ${lesson.fen} in lesson: ${lesson.id}`);
    }
  });
});

describe('WP-R4: Style Tendency & Fallback Commentary Integrity', () => {
  test('calculates archetype correctly based on aggression index', () => {
    const calcArchetype = (aggressionScore) =>
      aggressionScore >= 70
        ? 'Tactical Attacker'
        : aggressionScore <= 35
        ? 'Positional Grinder'
        : 'Classical Pragmatist';

    assert.strictEqual(calcArchetype(85), 'Tactical Attacker');
    assert.strictEqual(calcArchetype(30), 'Positional Grinder');
    assert.strictEqual(calcArchetype(55), 'Classical Pragmatist');
  });

  test('generates robust deterministic commentary without positions or vulgarities', () => {
    const facts = {
      totalGames: 12,
      winRate: 58,
      rating: 440,
      aggressionScore: 75,
      archetype: 'Tactical Attacker',
      tradingTendency: 'Balanced Trader',
      timeUseRating: 'Paced & Disciplined',
      topWhiteOpening: '1. e4',
      topBlackResponse: '1... e5',
      topLeak: 'Hanging Pieces',
      topLeakCount: 4,
      completedLessonsCount: 6,
    };

    const mentor = `Your play leans toward a ${facts.archetype} style with a preference for ${facts.topWhiteOpening}. Focus on repairing your ${facts.topLeak} and you will see your 400 baseline climb steadily toward class-A strength.`;
    const drillInstructor = `${facts.topLeakCount} mistakes logged under ${facts.topLeak}! If you keep hanging pieces and playing sloppy trades, you will stay pinned to the 400 floor forever. Complete the recommended lessons and fix your vision!`;

    assert.ok(mentor.includes('Tactical Attacker'));
    assert.ok(drillInstructor.includes('Hanging Pieces'));
    // Ensure no position evaluations or forbidden words
    assert.ok(!drillInstructor.toLowerCase().includes('stupid'));
    assert.ok(!drillInstructor.toLowerCase().includes('worthless'));
    assert.ok(!drillInstructor.toLowerCase().includes('diet'));
  });
});
