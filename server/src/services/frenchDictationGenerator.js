import { FrenchSentence } from '../models/FrenchSentence.js';
import { countFrenchLetters } from './frenchSpellingGenerator.js';

/**
 * Calculates time limit for a dictation sentence:
 * Base 15 seconds + 1.5 seconds per letter * timeScale
 */
export const calculateDictationTimeLimit = (sentence = '', timeScale = 1.0) => {
  const letters = countFrenchLetters(sentence);
  const seconds = (15 + 1.2 * letters) * timeScale;
  return Number(seconds.toFixed(2));
};

/**
 * Generates a French dictation session of 4-6 sentences:
 * - Selected at the trainee's level (1-5)
 * - Computes dynamic question time limits
 */
export const generateDictationDrill = async ({ level = 2, timeScale = 1.0 }) => {
  const effectiveLevel = Math.min(Math.max(1, level), 5);

  let sentences = await FrenchSentence.find({ level: effectiveLevel });
  if (sentences.length < 4) {
    const additional = await FrenchSentence.find({ level: { $ne: effectiveLevel } }).limit(4);
    sentences = [...sentences, ...additional];
  }

  // Pick up to 5 sentences
  const shuffled = sentences.sort(() => 0.5 - Math.random()).slice(0, 5);

  const questionsWithAnswers = [];
  const clientQuestions = [];
  let totalTimeSeconds = 0;

  shuffled.forEach((s, idx) => {
    const qId = `dict_${idx + 1}`;
    const timeLimitSeconds = calculateDictationTimeLimit(s.french, timeScale);
    const questionTimeLimitMs = Math.round(timeLimitSeconds * 1000);
    totalTimeSeconds += timeLimitSeconds;

    questionsWithAnswers.push({
      id: qId,
      prompt: s.english,
      expectedAnswer: s.french,
      questionTimeLimitMs,
    });

    clientQuestions.push({
      id: qId,
      spokenSentence: s.french, // Pronounced by browser SpeechSynthesis
      englishMeaning: s.english,
      letterCount: countFrenchLetters(s.french),
      timeLimitSeconds,
      questionTimeLimitMs,
    });
  });

  const avgTimeLimitSeconds = totalTimeSeconds / (shuffled.length || 1);
  const targetAvgSeconds = Number((avgTimeLimitSeconds * 0.65).toFixed(2));

  return {
    questionsWithAnswers,
    clientQuestions,
    targetAvgSeconds,
    questionCount: shuffled.length,
    dictationMode: true,
  };
};
