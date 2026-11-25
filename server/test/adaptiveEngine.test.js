import { test, describe } from 'node:test';
import assert from 'node:assert';
import {
  evaluateSessionAdaptation,
  calculateTimePressure,
  calculatePressureIndex,
  BASELINE_TIME_PRESSURE_PCT,
  MAX_TIME_PRESSURE_PCT,
} from '../src/services/adaptiveEngine.js';
import { generateMathsDrill, getMathsLevelConfig } from '../src/services/drillGenerator.js';

describe('Adaptive Engine - evaluateSessionAdaptation', () => {
  test('Outcome "up": acc >= 0.9 and avg <= tg raises level and decreases ts by 5%', () => {
    const result = evaluateSessionAdaptation({
      currentLevel: 1,
      currentTimeScale: 1.0,
      accuracy: 0.9,
      avgSeconds: 3.0,
      targetSeconds: 3.6,
    });

    assert.strictEqual(result.outcome, 'up');
    assert.strictEqual(result.newLevel, 2);
    assert.strictEqual(result.newTimeScale, 0.95);
    assert.strictEqual(result.timePressurePct, 105.3);
  });

  test('Outcome "hold-tight": acc >= 0.8 (avg > tg) keeps level and decreases ts by 8%', () => {
    const result = evaluateSessionAdaptation({
      currentLevel: 3,
      currentTimeScale: 1.0,
      accuracy: 0.85,
      avgSeconds: 4.5, // avg > tg
      targetSeconds: 3.6,
    });

    assert.strictEqual(result.outcome, 'hold-tight');
    assert.strictEqual(result.newLevel, 3);
    assert.strictEqual(result.newTimeScale, 0.92);
  });

  test('Outcome "hold-tight": respects ts minimum floor of 0.5', () => {
    const result = evaluateSessionAdaptation({
      currentLevel: 5,
      currentTimeScale: 0.52,
      accuracy: 0.85,
      avgSeconds: 2.0,
      targetSeconds: 1.5,
    });

    assert.strictEqual(result.outcome, 'hold-tight');
    assert.strictEqual(result.newTimeScale, 0.5); // 0.52 * 0.92 = 0.4784, floored at 0.5
  });

  test('Outcome "down": acc < 0.55 drops level by 1 and increases ts by 8%', () => {
    const result = evaluateSessionAdaptation({
      currentLevel: 4,
      currentTimeScale: 0.9,
      accuracy: 0.5,
      avgSeconds: 5.0,
      targetSeconds: 6.0,
    });

    assert.strictEqual(result.outcome, 'down');
    assert.strictEqual(result.newLevel, 3);
    assert.strictEqual(result.newTimeScale, 0.972); // 0.9 * 1.08
  });

  test('Outcome "down": respects level floor of 1 and ts cap of 1.2', () => {
    const result = evaluateSessionAdaptation({
      currentLevel: 1,
      currentTimeScale: 1.18,
      accuracy: 0.4,
      avgSeconds: 8.0,
      targetSeconds: 6.0,
    });

    assert.strictEqual(result.outcome, 'down');
    assert.strictEqual(result.newLevel, 1); // Level never drops below 1
    assert.strictEqual(result.newTimeScale, 1.2); // Capped at 1.2
  });

  test('Outcome "hold": 0.55 <= acc < 0.8 keeps level and increases ts by 3%', () => {
    const result = evaluateSessionAdaptation({
      currentLevel: 2,
      currentTimeScale: 1.0,
      accuracy: 0.7,
      avgSeconds: 4.0,
      targetSeconds: 3.6,
    });

    assert.strictEqual(result.outcome, 'hold');
    assert.strictEqual(result.newLevel, 2);
    assert.strictEqual(result.newTimeScale, 1.03); // 1.0 * 1.03
  });
});

describe('Time Pressure & Pressure Index Calculations', () => {
  test('calculates time pressure percentage correctly and respects configured max cap', () => {
    assert.strictEqual(BASELINE_TIME_PRESSURE_PCT, 100);
    assert.strictEqual(MAX_TIME_PRESSURE_PCT, 200);
    assert.strictEqual(calculateTimePressure(1.0), 100);
    assert.strictEqual(calculateTimePressure(0.5), 200);
    assert.strictEqual(calculateTimePressure(0.25), 200);
    assert.strictEqual(calculateTimePressure(1.2), 83.3);
  });

  test('calculates pressure index correctly', () => {
    // 3 tracks at levels 1, 2, 3 with CS quota of 2
    const index = calculatePressureIndex([1, 2, 3], 2);
    assert.strictEqual(index, 8);
  });
});

describe('Mental Maths Drill Generator', () => {
  test('generates exactly 10 questions for Level 1 (+ addition)', () => {
    const drill = generateMathsDrill(1, 1.0);
    assert.strictEqual(drill.questionCount, 10);
    assert.strictEqual(drill.questionsWithAnswers.length, 10);
    assert.strictEqual(drill.clientQuestions.length, 10);
    assert.strictEqual(drill.timeLimitSeconds, 6);
    assert.strictEqual(drill.targetAvgSeconds, 3.6); // 6 * 0.6
  });

  test('sanitizes client questions (never leaks expected answer)', () => {
    const drill = generateMathsDrill(2, 1.0);
    drill.clientQuestions.forEach((q) => {
      assert.strictEqual(q.expectedAnswer, undefined);
      assert.ok(q.id);
      assert.ok(q.prompt);
      assert.ok(q.timeLimitSeconds);
    });
  });

  test('verifies mathematical accuracy of generated questions', () => {
    const drill = generateMathsDrill(3, 1.0); // Multiplication Level 3
    drill.questionsWithAnswers.forEach((q) => {
      const match = q.prompt.match(/^(\d+)\s*×\s*(\d+)$/);
      assert.ok(match);
      const a = Number(match[1]);
      const b = Number(match[2]);
      assert.strictEqual(q.expectedAnswer, a * b);
    });
  });

  test('levels above 10 reuse level 10 rule while time limit scales with ts', () => {
    const config10 = getMathsLevelConfig(10);
    const config12 = getMathsLevelConfig(12);

    assert.strictEqual(config12.effectiveLevel, 10);
    assert.deepStrictEqual(config10.rule, config12.rule);

    const drillScaled = generateMathsDrill(12, 0.8);
    assert.strictEqual(drillScaled.timeLimitSeconds, 36); // 45 * 0.8 = 36
  });
});
