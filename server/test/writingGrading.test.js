import { test, describe } from 'node:test';
import assert from 'node:assert';
import {
  calculateDeterministicScore,
  generateWritingFallback,
} from '../src/services/gradingService.js';
import { writingGradeSchema } from '../src/services/groqService.js';
import { ENGINE_CONFIG } from '../src/config/engine.config.js';

describe('French Writing - Deterministic Grader', () => {
  const level3Prompt = {
    level: 3,
    minWords: 50,
    requiredWords: ['parce que', 'apprends'],
    promptText: "Expliquez pourquoi vous vous entraînez. Utilisez 'parce que' et 'apprends'.",
  };

  test('awards full 100 points for a compliant, well-punctuated French composition', () => {
    const text =
      "Je m'exerce intensément chaque jour parce que l'excellence exige une répétition méthodique et persévérante. Dans ce programme rigoureux, j'apprends à garder mon calme absolu sous une forte pression temporelle. Cette rigueur transforme mes faiblesses en forces durables, me préparant ainsi aux exigences les plus strictes de l'ingénierie logicielle moderne. Chaque session renforce ma détermination.";

    const result = calculateDeterministicScore(text, level3Prompt);

    assert.strictEqual(result.score, 100);
    assert.strictEqual(result.breakdown.wordCount >= 50, true);
    assert.strictEqual(result.breakdown.wordCountScore, 25);
    assert.strictEqual(result.breakdown.requiredWordsMissing.length, 0);
    assert.strictEqual(result.breakdown.requiredWordsFound.length, 2);
    assert.strictEqual(result.breakdown.requiredWordsScore, 25);
    assert.strictEqual(result.breakdown.hasCapitalization, true);
    assert.strictEqual(result.breakdown.capitalizedScore, 25);
    assert.strictEqual(result.breakdown.hasFinalPunctuation, true);
    assert.strictEqual(result.breakdown.punctuationScore, 25);
  });

  test('penalizes when word count falls below minimum requirement', () => {
    // 25 words out of 50 required words -> wordCountScore should be 12.5 (half of 25)
    const text =
      "Je m'exerce intensément parce que j'apprends beaucoup. Mais ce texte est bien trop court pour satisfaire le critère minimum de cinquante mots exigé par Room Zero.";

    const result = calculateDeterministicScore(text, level3Prompt);

    assert.strictEqual(result.breakdown.wordCount < 50, true);
    assert.strictEqual(result.breakdown.wordCountScore < 25, true);
    assert.strictEqual(result.score < 100, true);
  });

  test('detects missing required words (e.g. missing "parce que" or "apprends")', () => {
    // Has 50+ words, but missing "parce que"
    const text =
      "Je m'exerce tous les jours car la rigueur forge les meilleurs ingénieurs. Dans cette académie intense, j'apprends de nouvelles architectures logicielles avec passion. Chaque commit est vérifié par des tests rigoureux afin de garantir une fiabilité maximale sur le terrain de production à Lagos.";

    const result = calculateDeterministicScore(text, level3Prompt);

    assert.deepStrictEqual(result.breakdown.requiredWordsMissing, ['parce que']);
    assert.deepStrictEqual(result.breakdown.requiredWordsFound, ['apprends']);
    // 1 out of 2 matched -> 12.5 points
    assert.strictEqual(result.breakdown.requiredWordsScore, 12.5);
  });

  test('handles apostrophe variation (curly vs straight) in required words', () => {
    const prompt = {
      level: 1,
      minWords: 15,
      requiredWords: ["aujourd'hui"],
    };

    // Text uses curly apostrophe: aujourd’hui
    const text =
      "Aujourd’hui, je commence une nouvelle session d'entraînement intense pour développer mon autonomie.";

    const result = calculateDeterministicScore(text, prompt);

    assert.deepStrictEqual(result.breakdown.requiredWordsMissing, []);
    assert.deepStrictEqual(result.breakdown.requiredWordsFound, ["aujourd'hui"]);
  });

  test('detects sentences lacking initial uppercase letters or accented uppercase', () => {
    // Second sentence starts with lowercase 'dans'
    const text =
      "Je m'exerce avec discipline. dans mon stage à Lagos, j'apprends beaucoup parce que les défis sont quotidiens. Ce texte a plus de cinquante mots pour satisfaire la condition.";

    const result = calculateDeterministicScore(text, level3Prompt);

    assert.strictEqual(result.breakdown.hasCapitalization, false);
    assert.strictEqual(result.breakdown.capitalizedCount, 2);
    assert.strictEqual(result.breakdown.sentenceCount, 3);
  });

  test('correctly recognizes French accented capital letters (À, É, È, Ê, Ç)', () => {
    const prompt = { level: 1, minWords: 15, requiredWords: [] };
    const text =
      "À Lagos, je programme tous les jours. Écrire du code propre est ma priorité.";

    const result = calculateDeterministicScore(text, prompt);

    assert.strictEqual(result.breakdown.hasCapitalization, true);
    assert.strictEqual(result.breakdown.capitalizedScore, 25);
  });

  test('penalizes missing terminal punctuation', () => {
    // Missing final period or question mark
    const text =
      "Je m'exerce intensément chaque jour parce que l'excellence exige une répétition méthodique. Dans ce programme rigoureux, j'apprends à garder mon calme sous une forte pression temporelle";

    const result = calculateDeterministicScore(text, level3Prompt);

    assert.strictEqual(result.breakdown.hasFinalPunctuation, false);
    assert.strictEqual(result.breakdown.punctuationScore, 0);
  });
});

describe('French Writing - Fallback & Error Resilience', () => {
  const prompt = {
    level: 3,
    minWords: 50,
    requiredWords: ['parce que', 'apprends'],
  };

  test('generates constructive rule-based feedback when Groq is unavailable', () => {
    const incompleteText = "Je code à Lagos";
    const deterministic = calculateDeterministicScore(incompleteText, prompt);

    const fallback = generateWritingFallback(incompleteText, prompt, deterministic);

    assert.strictEqual(fallback.isFallback, true);
    assert.strictEqual(fallback.score, deterministic.score);
    assert.strictEqual(fallback.corrections.length >= 3, true); // missing punct, missing words, word count
    assert.strictEqual(fallback.rewrite, incompleteText);
  });
});

describe('French Writing - Groq Output Zod Schema Validation', () => {
  test('successfully parses compliant Groq JSON payload', () => {
    const validGroqPayload = {
      score: 88,
      corrections: [
        {
          original: "j'apprend",
          fixed: "j'apprends",
          reason: "The verb 'apprendre' in the 1st person present takes a terminal 's'.",
        },
        {
          original: "a Lagos",
          fixed: "à Lagos",
          reason: "Preposition 'à' requires a grave accent; 'a' is the verb avoir.",
        },
      ],
      strengths: [
        'Excellent use of technical vocabulary',
        'Complex sentence subordination with parce que',
      ],
      rewrite: "Je m'exerce avec assiduité à Lagos parce que j'apprends chaque jour.",
    };

    const validated = writingGradeSchema.parse(validGroqPayload);

    assert.strictEqual(validated.score, 88);
    assert.strictEqual(validated.corrections.length, 2);
    assert.strictEqual(validated.strengths.length, 2);
    assert.strictEqual(typeof validated.rewrite, 'string');
  });

  test('rejects payload missing required fields', () => {
    const invalidPayload = {
      score: 85,
      corrections: [],
      // Missing strengths and rewrite
    };

    assert.throws(() => {
      writingGradeSchema.parse(invalidPayload);
    });
  });

  test('rejects scores exceeding 100 or below 0', () => {
    assert.throws(() => {
      writingGradeSchema.parse({
        score: 110,
        corrections: [],
        strengths: [],
        rewrite: 'test',
      });
    });

    assert.throws(() => {
      writingGradeSchema.parse({
        score: -5,
        corrections: [],
        strengths: [],
        rewrite: 'test',
      });
    });
  });
});

describe('French Writing - 50/50 Composite Weighting', () => {
  test('weights deterministic and AI grades at exactly 50% each', () => {
    const deterministicScore = 90;
    const aiScore = 70;

    const compositeScore = Math.round(
      deterministicScore * ENGINE_CONFIG.FRENCH_WRITING.DETERMINISTIC_WEIGHT +
        aiScore * ENGINE_CONFIG.FRENCH_WRITING.AI_WEIGHT
    );

    // 90 * 0.5 + 70 * 0.5 = 45 + 35 = 80
    assert.strictEqual(compositeScore, 80);
  });
});
