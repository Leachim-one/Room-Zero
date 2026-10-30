import { ENGINE_CONFIG } from '../config/engine.config.js';

const { QUESTIONS_PER_SESSION, BASE_SECONDS_BY_LEVEL, LEVEL_TABLE } = ENGINE_CONFIG.MATHS;
const { TARGET_AVG_RATIO } = ENGINE_CONFIG.ADAPTATION;

/**
 * Returns a random integer between min and max (inclusive).
 */
const getRandomInt = (min, max) => {
  return Math.floor(Math.random() * (max - min + 1)) + min;
};

/**
 * Resolves the level rule configuration for mental maths.
 * Levels > 10 reuse level 10 rule while time pressure continues rising.
 */
export const getMathsLevelConfig = (level) => {
  const effectiveLevel = Math.min(Math.max(1, level), 10);
  const rule = LEVEL_TABLE[effectiveLevel];
  const baseSeconds = BASE_SECONDS_BY_LEVEL[effectiveLevel];

  return {
    effectiveLevel,
    rule,
    baseSeconds,
  };
};

/**
 * Generates a full 10-question mental maths session.
 * Answers and calculations are strictly computed on the server.
 */
export const generateMathsDrill = (level, timeScale = 1.0) => {
  const { rule, baseSeconds } = getMathsLevelConfig(level);

  // Time limit per question scaled by current ts
  const timeLimitSeconds = Number((baseSeconds * timeScale).toFixed(2));
  const questionTimeLimitMs = Math.round(timeLimitSeconds * 1000);
  const targetAvgSeconds = Number((timeLimitSeconds * TARGET_AVG_RATIO).toFixed(2));

  const questionsWithAnswers = [];
  const clientQuestions = [];

  for (let i = 1; i <= QUESTIONS_PER_SESSION; i++) {
    const qId = `q${i}`;
    let a = getRandomInt(rule.aMin, rule.aMax);
    let b = getRandomInt(rule.bMin, rule.bMax);
    let expectedAnswer;
    let prompt;

    switch (rule.op) {
      case '+':
        expectedAnswer = a + b;
        prompt = `${a} + ${b}`;
        break;
      case '-':
        // Ensure non-negative results for mental maths fluency
        if (a < b) [a, b] = [b, a];
        expectedAnswer = a - b;
        prompt = `${a} - ${b}`;
        break;
      case '*':
        expectedAnswer = a * b;
        prompt = `${a} × ${b}`;
        break;
      default:
        expectedAnswer = a + b;
        prompt = `${a} + ${b}`;
    }

    // Full question record for server database storage
    questionsWithAnswers.push({
      id: qId,
      prompt,
      expectedAnswer,
      questionTimeLimitMs,
    });

    // Sanitized question payload sent to client (NO expectedAnswer)
    clientQuestions.push({
      id: qId,
      prompt,
      timeLimitSeconds,
      questionTimeLimitMs,
    });
  }

  return {
    questionsWithAnswers,
    clientQuestions,
    baseSeconds,
    timeLimitSeconds,
    targetAvgSeconds,
    questionCount: QUESTIONS_PER_SESSION,
  };
};
