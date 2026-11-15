import { FrenchSentence } from '../models/FrenchSentence.js';
import { countFrenchLetters } from './frenchSpellingGenerator.js';
import { callGroqJson } from './groqService.js';

/**
 * Calculates time limit for a dictation sentence:
 * Base 15 seconds + 1.2 seconds per letter * timeScale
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
      spokenSentence: s.french,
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

const FALLBACK_FRENCH_STORIES = [
  {
    level: 1,
    title: 'Le matin à Lyon',
    french:
      "Chaque matin, Sophie se réveille tôt pour préparer son petit déjeuner. Elle boit un café chaud près de la fenêtre ensoleillée. Ensuite, elle marche lentement jusqu'à la boulangerie du quartier. Les rues sont calmes avant l'arrivée des autobus.",
    english:
      'Every morning, Sophie wakes up early to prepare her breakfast. She drinks a hot coffee near the sunny window. Next, she walks slowly to the neighborhood bakery. The streets are calm before the buses arrive.',
    notes: 'Present tense daily routine with common accents (é, è, à, î).',
  },
  {
    level: 2,
    title: 'Une promenade sous la pluie',
    french:
      "Hier après-midi, le ciel est devenu gris très rapidement au-dessus du parc. Marc a ouvert son grand parapluie bleu juste avant l'averse. Les enfants couraient vers les arbres pour protéger leurs cahiers d'école. Malgré le vent frais, l'air sentait la terre mouillée.",
    english:
      'Yesterday afternoon, the sky turned gray very quickly above the park. Marc opened his large blue umbrella right before the downpour. The children were running toward the trees to protect their school notebooks. Despite the cool wind, the air smelled like wet earth.',
    notes: 'Passé composé vs imparfait contrast with cédille and accents.',
  },
  {
    level: 3,
    title: 'Le laboratoire de nuit',
    french:
      "Dans la bibliothèque universitaire, Claire relisait ses notes avec attention parce qu'elle préparait un exposé décisif. Les étagères anciennes abritaient des ouvrages rares écrits il y a plus d'un siècle. Lorsqu'elle a trouvé la référence exacte, un sourire discret a éclairé son visage. Elle a aussitôt noté l'hypothèse principale dans son carnet.",
    english:
      'In the university library, Claire reread her notes carefully because she was preparing a decisive presentation. The old shelves housed rare works written more than a century ago. When she found the exact reference, a subtle smile lit up her face. She immediately wrote the main hypothesis in her notebook.',
    notes: 'B1 academic register, relative clauses, and acute/grave diacritics.',
  },
  {
    level: 4,
    title: 'La traversée hivernale',
    french:
      "Bien que le brouillard enveloppât le port depuis l'aube, le capitaine a maintenu le cap avec une sérénité remarquable. Sur le pont humide, les marins vérifiaient chaque cordage afin d'éviter la moindre défaillance technique. Peu à peu, le phare lointain a percé l'obscurité épaisse de l'Atlantique. L'équipage a compris que la traversée toucherait bientôt à sa fin.",
    english:
      'Although fog had shrouded the harbor since dawn, the captain held the course with remarkable serenity. On the damp deck, the sailors checked every rope to prevent the slightest technical failure. Little by little, the distant lighthouse pierced the thick darkness of the Atlantic. The crew realized that the crossing would soon come to an end.',
    notes: 'Concessive subjunctive, technical nouns, and circumflex vowels (â, î).',
  },
  {
    level: 5,
    title: "L'horloger de Genève",
    french:
      "Pendant près de quatre décennies, l'atelier d'Henri est demeuré un sanctuaire où la patience l'emportait sur la hâte contemporaine. Sous sa loupe éclairée, les engrenages minuscules exigeaient une précision irréprochable qu'aucune machine ordinaire ne saurait imiter. Chaque tic-tac régulier témoignait d'un dialogue silencieux entre la mécanique et le temps. Lorsqu'un mécanisme centenaire retrouvait son souffle, l'artisan ressentait une gratitude presque solennelle.",
    english:
      "For nearly four decades, Henri's workshop remained a sanctuary where patience prevailed over contemporary haste. Under his illuminated loupe, tiny gears demanded irreproachable precision that no ordinary machine could imitate. Each steady tick testified to a silent dialogue between mechanics and time. When a century-old mechanism regained its pulse, the artisan felt an almost solemn gratitude.",
    notes: 'C1 literary register, double-consonant orthography, and nuanced conditional forms.',
  },
];

/**
 * Strips accents/diacritics while preserving base Latin characters for accent-error detection.
 */
export function stripFrenchAccents(str = '') {
  return String(str || '')
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/[\u2018\u2019\u201A\u201B\u2032\u2035\u0060\u00B4]/g, "'")
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

/**
 * Tokenizes French text cleanly into raw display tokens + punctuation-trimmed match forms.
 */
export function tokenizeFrenchDictation(text = '') {
  const rawParts = String(text || '')
    .replace(/[\u2018\u2019\u201A\u201B\u2032\u2035\u0060\u00B4]/g, "'")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  return rawParts
    .map((raw) => {
      const clean = raw.replace(/^[^a-zA-ZÀ-ÿœæŒÆ0-9]+|[^a-zA-ZÀ-ÿœæŒÆ0-9]+$/g, '');
      const cleanLower = clean.toLowerCase();
      return {
        raw,
        clean,
        cleanLower,
        base: stripFrenchAccents(clean),
      };
    })
    .filter((t) => t.clean.length > 0);
}

/**
 * Evaluates Long Story Dictation using LCS word alignment on accent-stripped forms
 * so missing/extra words never cascade across subsequent sentences, while flagging
 * accent-only errors explicitly ('accent_error').
 */
export function evaluateFrenchStoryDictation(submittedText = '', expectedText = '') {
  const expectedTokens = tokenizeFrenchDictation(expectedText);
  const submittedTokens = tokenizeFrenchDictation(submittedText);

  const m = expectedTokens.length;
  const n = submittedTokens.length;

  // Build DP table on base (accent-insensitive) tokens so accent errors stay aligned
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (expectedTokens[i].base === submittedTokens[j].base) {
        dp[i][j] = 1 + dp[i + 1][j + 1];
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  // Reconstruct matched expected -> submitted index map
  const matchedSubIdxForExpected = new Array(m).fill(-1);
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (expectedTokens[i].base === submittedTokens[j].base) {
      matchedSubIdxForExpected[i] = j;
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      i++;
    } else {
      j++;
    }
  }

  let exactCount = 0;
  let accentErrorCount = 0;
  let wrongCount = 0;
  const diffs = [];
  const missedMap = new Map();
  let subCursor = 0;

  for (let idx = 0; idx < m; idx++) {
    const exp = expectedTokens[idx];
    const matchedIdx = matchedSubIdxForExpected[idx];

    if (matchedIdx !== -1) {
      subCursor = matchedIdx + 1;
      const matchedSub = submittedTokens[matchedIdx];
      if (matchedSub.cleanLower === exp.cleanLower) {
        exactCount++;
        diffs.push({
          index: idx,
          expected: exp.raw,
          cleanExpected: exp.clean,
          submitted: matchedSub.raw,
          status: 'exact',
          accentError: false,
        });
      } else {
        accentErrorCount++;
        diffs.push({
          index: idx,
          expected: exp.raw,
          cleanExpected: exp.clean,
          submitted: matchedSub.raw,
          status: 'accent_error',
          accentError: true,
        });
        const key = exp.cleanLower;
        if (!missedMap.has(key)) {
          missedMap.set(key, {
            word: exp.clean,
            submitted: matchedSub.clean,
            errorType: 'accent_error',
          });
        }
      }
    } else {
      wrongCount++;
      let nextMatchedSub = n;
      for (let k = idx + 1; k < m; k++) {
        if (matchedSubIdxForExpected[k] !== -1) {
          nextMatchedSub = matchedSubIdxForExpected[k];
          break;
        }
      }
      const substituted = subCursor < nextMatchedSub ? submittedTokens[subCursor++] : null;
      diffs.push({
        index: idx,
        expected: exp.raw,
        cleanExpected: exp.clean,
        submitted: substituted ? substituted.raw : '',
        status: 'wrong',
        accentError: false,
      });
      const key = exp.cleanLower;
      if (!missedMap.has(key)) {
        missedMap.set(key, {
          word: exp.clean,
          submitted: substituted ? substituted.clean : '(omitted)',
          errorType: 'spelling',
        });
      }
    }
  }

  const totalWords = m;
  const weightedScore =
    totalWords > 0 ? Math.max(0, (exactCount + accentErrorCount * 0.5) / totalWords) : 0;
  const exactAccuracy = totalWords > 0 ? exactCount / totalWords : 0;
  const sentenceCount = String(expectedText || '')
    .split(/[.!?]+/)
    .map((s) => s.trim())
    .filter(Boolean).length;

  return {
    totalWords,
    exactCount,
    accentErrorCount,
    wrongCount,
    sentenceCount,
    accuracy: Number(exactAccuracy.toFixed(4)),
    weightedScore: Number(weightedScore.toFixed(4)),
    passed: exactAccuracy >= 0.8 && wrongCount <= 2,
    diffs,
    missedWords: Array.from(missedMap.values()),
  };
}

/**
 * Generates or loads cohesive 3-6 sentence French story dictation paragraphs by level,
 * using TG1 Groq resilience + MongoDB FrenchSentence cache + deterministic fallback.
 */
export async function generateFrenchStoryDictation({ level = 2, refresh = false } = {}) {
  const effectiveLevel = Math.min(5, Math.max(1, Number(level) || 2));

  let cachedStories = await FrenchSentence.find({
    level: effectiveLevel,
    category: 'story_dictation',
  })
    .sort({ createdAt: -1 })
    .limit(6)
    .lean();

  if (refresh || cachedStories.length === 0) {
    try {
      const aiStory = await callGroqJson({
        feature: 'dictation_story',
        systemPrompt:
          'You write cohesive French dictation paragraphs (3 to 5 sentences, rich natural French accents). Return strictly valid JSON: {"title": string, "french": string, "english": string, "notes": string}.',
        userPrompt: `Create one CEFR Level ${effectiveLevel}/5 French story paragraph of 3 to 5 natural sentences (45-95 words) suitable for audio dictation practice.`,
      });

      const sentenceParts = String(aiStory?.french || '')
        .split(/[.!?]+/)
        .map((s) => s.trim())
        .filter(Boolean);

      if (aiStory?.french && aiStory?.english && sentenceParts.length >= 3) {
        const saved = await FrenchSentence.findOneAndUpdate(
          { french: aiStory.french.trim(), level: effectiveLevel },
          {
            $setOnInsert: {
              french: aiStory.french.trim(),
              english: aiStory.english.trim(),
              level: effectiveLevel,
              category: 'story_dictation',
              notes: aiStory.notes ? `${aiStory.title || 'Story'}: ${aiStory.notes}` : aiStory.title || '',
            },
          },
          { upsert: true, new: true }
        ).lean();
        cachedStories = [saved, ...cachedStories.filter((c) => String(c._id) !== String(saved._id))];
      }
    } catch {
      // Offline / Groq unavailable -> serve cached + curated fallback gracefully
    }
  }

  const fallbackMatch =
    FALLBACK_FRENCH_STORIES.find((s) => s.level === effectiveLevel) || FALLBACK_FRENCH_STORIES[0];

  if (cachedStories.length === 0) {
    return [
      {
        _id: `fallback_story_lvl_${effectiveLevel}`,
        title: fallbackMatch.title,
        french: fallbackMatch.french,
        english: fallbackMatch.english,
        level: effectiveLevel,
        notes: fallbackMatch.notes,
        category: 'story_dictation',
      },
    ];
  }

  return cachedStories.map((doc) => ({
    ...doc,
    title: doc.notes?.split(':')[0] || `Histoire Niveau ${doc.level}`,
  }));
}
