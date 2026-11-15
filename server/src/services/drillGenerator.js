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

const ALPHANUM_SAFE = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Working Memory cognitive drill (Flash forward span, reverse span, edge-sum).
 * Zero static banks; dynamically synthesized server-side.
 */
export const generateWorkingMemoryDrill = (level = 1, timeScale = 1.0) => {
  const effectiveLevel = Math.min(Math.max(1, Number(level) || 1), 10);
  const seqLength = Math.min(9, 4 + Math.floor((effectiveLevel - 1) / 2));
  const baseSeconds = Math.max(8, Number((15 - (effectiveLevel - 1) * 0.4).toFixed(2)));
  const timeLimitSeconds = Number((baseSeconds * timeScale).toFixed(2));
  const questionTimeLimitMs = Math.round(timeLimitSeconds * 1000);
  const targetAvgSeconds = Number((timeLimitSeconds * TARGET_AVG_RATIO).toFixed(2));
  const flashDurationMs = Math.max(1400, Math.round((1500 + seqLength * 260) * Math.min(1.15, timeScale)));

  const questionsWithAnswers = [];
  const clientQuestions = [];

  for (let i = 1; i <= QUESTIONS_PER_SESSION; i += 1) {
    const qId = `wm_${i}`;
    const modeRoll = i % 3;
    const isDigitsOnly = modeRoll === 0 || effectiveLevel < 3;

    const seq = [];
    for (let j = 0; j < seqLength; j += 1) {
      if (isDigitsOnly || modeRoll === 2) {
        seq.push(String(getRandomInt(1, 9)));
      } else {
        seq.push(ALPHANUM_SAFE[getRandomInt(0, ALPHANUM_SAFE.length - 1)]);
      }
    }

    let prompt;
    let expectedAnswer;
    let taskKind;

    if (modeRoll === 2 && effectiveLevel >= 3) {
      taskKind = 'edge_sum';
      expectedAnswer = String(Number(seq[0]) + Number(seq[seq.length - 1]));
      prompt = 'Add the FIRST and LAST digits from the flashed sequence.';
    } else if (modeRoll === 1 && effectiveLevel >= 2) {
      taskKind = 'flash_reverse';
      expectedAnswer = [...seq].reverse().join('');
      prompt = 'Recall and type the flashed characters in REVERSE order (no spaces).';
    } else {
      taskKind = 'flash_forward';
      expectedAnswer = seq.join('');
      prompt = 'Recall and type the flashed characters in EXACT order (no spaces).';
    }

    questionsWithAnswers.push({
      id: qId,
      prompt: `${prompt} [${seqLength} chars]`,
      expectedAnswer,
      questionTimeLimitMs,
    });

    clientQuestions.push({
      id: qId,
      displayMode: 'working_memory',
      taskKind,
      flashSequence: seq.join(' '),
      flashDurationMs,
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

/**
 * Logic & Pattern Induction drill (second-order sequences, alternating rules, affine recurrences,
 * alphabetic shifts, and transitive ordering puzzles).
 */
export const generateLogicDrill = (level = 1, timeScale = 1.0) => {
  const effectiveLevel = Math.min(Math.max(1, Number(level) || 1), 10);
  const baseSeconds = Math.max(9, Number((18 - (effectiveLevel - 1) * 0.6).toFixed(2)));
  const timeLimitSeconds = Number((baseSeconds * timeScale).toFixed(2));
  const questionTimeLimitMs = Math.round(timeLimitSeconds * 1000);
  const targetAvgSeconds = Number((timeLimitSeconds * TARGET_AVG_RATIO).toFixed(2));

  const questionsWithAnswers = [];
  const clientQuestions = [];

  for (let i = 1; i <= QUESTIONS_PER_SESSION; i += 1) {
    const qId = `lg_${i}`;
    const family = (i - 1) % 5;
    let prompt;
    let expectedAnswer;

    if (family === 0) {
      // Growing step quadratic progression
      const start = getRandomInt(2, 10 + effectiveLevel * 2);
      const d0 = getRandomInt(2, 5 + Math.floor(effectiveLevel / 2));
      const inc = getRandomInt(1, 3 + Math.floor(effectiveLevel / 3));
      const terms = [start];
      for (let t = 0; t < 4; t += 1) {
        terms.push(terms[terms.length - 1] + d0 + t * inc);
      }
      const nextVal = terms[terms.length - 1] + d0 + 4 * inc;
      prompt = `Find the next number in sequence: ${terms.join(', ')}, ?`;
      expectedAnswer = String(nextVal);
    } else if (family === 1) {
      // Alternating +a then *b sequence
      const start = getRandomInt(2, 8);
      const addK = getRandomInt(2, 6 + effectiveLevel);
      const mulK = getRandomInt(2, 3);
      const terms = [start];
      for (let t = 0; t < 4; t += 1) {
        const prev = terms[terms.length - 1];
        terms.push(t % 2 === 0 ? prev + addK : prev * mulK);
      }
      const nextVal = terms[terms.length - 1] + addK;
      prompt = `Continue the alternating pattern: ${terms.join(', ')}, ?`;
      expectedAnswer = String(nextVal);
    } else if (family === 2) {
      // Linear recurrence x_{n+1} = 2*x_n + offset
      const start = getRandomInt(1, 5);
      const offset = getRandomInt(1, 4 + Math.floor(effectiveLevel / 2));
      const terms = [start];
      for (let t = 0; t < 4; t += 1) {
        terms.push(terms[terms.length - 1] * 2 + offset);
      }
      const nextVal = terms[terms.length - 1] * 2 + offset;
      prompt = `Deduce the rule and find the next value: ${terms.join(', ')}, ?`;
      expectedAnswer = String(nextVal);
    } else if (family === 3) {
      // Alphabetic shift progression
      const baseCode = 65 + getRandomInt(0, 4); // A..E
      const stepStart = getRandomInt(1, 3);
      const stepGrowth = effectiveLevel >= 4 ? 1 : 0;
      const letters = [String.fromCharCode(baseCode)];
      let cur = baseCode;
      for (let t = 0; t < 4; t += 1) {
        cur += stepStart + t * stepGrowth;
        letters.push(String.fromCharCode(cur));
      }
      const nextChar = String.fromCharCode(cur + stepStart + 4 * stepGrowth);
      prompt = `Find the next capital letter in sequence: ${letters.join(', ')}, ?`;
      expectedAnswer = nextChar;
    } else {
      // Deductive transitive ordering puzzle
      const pool = ['K', 'M', 'P', 'R', 'T', 'X'];
      const order = [];
      while (order.length < 4) {
        const c = pool[getRandomInt(0, pool.length - 1)];
        if (!order.includes(c)) order.push(c);
      }
      // order[0] > order[1] > order[2] > order[3]
      const askSmallest = i % 2 === 0;
      const clues = [
        `${order[2]} < ${order[1]}`,
        `${order[0]} > ${order[1]}`,
        `${order[3]} < ${order[2]}`,
      ].sort(() => 0.5 - Math.random());
      prompt = `Given ${clues.join(' ; ')} — which letter is ${askSmallest ? 'SMALLEST' : 'LARGEST'}? (1 letter)`;
      expectedAnswer = askSmallest ? order[3] : order[0];
    }

    questionsWithAnswers.push({
      id: qId,
      prompt,
      expectedAnswer,
      questionTimeLimitMs,
    });

    clientQuestions.push({
      id: qId,
      displayMode: 'logic',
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

/**
 * Processing Speed cognitive drill: rapid symbol matching, threshold counting,
 * character counting, and fast product inequality checks under tight time pressure.
 */
export const generateProcessingSpeedDrill = (level = 1, timeScale = 1.0) => {
  const effectiveLevel = Math.min(Math.max(1, Number(level) || 1), 10);
  const baseSeconds = Math.max(4, Number((8.5 - (effectiveLevel - 1) * 0.35).toFixed(2)));
  const timeLimitSeconds = Number((baseSeconds * timeScale).toFixed(2));
  const questionTimeLimitMs = Math.round(timeLimitSeconds * 1000);
  const targetAvgSeconds = Number((timeLimitSeconds * TARGET_AVG_RATIO).toFixed(2));

  const questionsWithAnswers = [];
  const clientQuestions = [];

  for (let i = 1; i <= QUESTIONS_PER_SESSION; i += 1) {
    const qId = `ps_${i}`;
    const kind = (i - 1) % 4;
    let prompt;
    let expectedAnswer;

    if (kind === 0) {
      // Exact code comparison
      const len = Math.min(10, 6 + Math.floor(effectiveLevel / 2));
      let codeA = '';
      for (let c = 0; c < len; c += 1) {
        codeA += ALPHANUM_SAFE[getRandomInt(0, ALPHANUM_SAFE.length - 1)];
      }
      const isMatch = Math.random() < 0.5;
      let codeB = codeA;
      if (!isMatch) {
        const mutIdx = getRandomInt(1, codeA.length - 1);
        let replacement = codeA[mutIdx];
        while (replacement === codeA[mutIdx]) {
          replacement = ALPHANUM_SAFE[getRandomInt(0, ALPHANUM_SAFE.length - 1)];
        }
        codeB = codeA.slice(0, mutIdx) + replacement + codeA.slice(mutIdx + 1);
      }
      prompt = `Exact match? Reply Y or N:  ${codeA}  vs  ${codeB}`;
      expectedAnswer = isMatch ? 'Y' : 'N';
    } else if (kind === 1) {
      // Threshold count
      const threshold = getRandomInt(35, 65);
      const countLen = 5 + Math.min(4, Math.floor(effectiveLevel / 2));
      const nums = Array.from({ length: countLen }, () => getRandomInt(15, 95));
      const hits = nums.filter((n) => n > threshold).length;
      prompt = `Count numbers > ${threshold}:  [ ${nums.join(', ')} ]`;
      expectedAnswer = String(hits);
    } else if (kind === 2) {
      // Target digit frequency scan
      const targetDigit = String(getRandomInt(2, 9));
      const strLen = 9 + Math.min(5, effectiveLevel);
      let stream = '';
      let hits = 0;
      for (let c = 0; c < strLen; c += 1) {
        const d = String(getRandomInt(1, 9));
        stream += d;
        if (d === targetDigit) hits += 1;
      }
      prompt = `Count occurrences of '${targetDigit}' in:  ${stream}`;
      expectedAnswer = String(hits);
    } else {
      // Rapid product comparison
      const a = getRandomInt(6, 15 + effectiveLevel);
      const b = getRandomInt(4, 9 + Math.floor(effectiveLevel / 2));
      const c = getRandomInt(6, 15 + effectiveLevel);
      const d = getRandomInt(4, 9 + Math.floor(effectiveLevel / 2));
      const leftVal = a * b;
      const rightVal = c * d;
      expectedAnswer = leftVal > rightVal ? 'L' : rightVal > leftVal ? 'R' : 'E';
      prompt = `Which side is larger? Reply L, R, or E:  (${a} × ${b})  vs  (${c} × ${d})`;
    }

    questionsWithAnswers.push({
      id: qId,
      prompt,
      expectedAnswer,
      questionTimeLimitMs,
    });

    clientQuestions.push({
      id: qId,
      displayMode: 'processing_speed',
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
