import { DictionaryWord } from '../models/DictionaryWord.js';
import { Word } from '../models/Word.js';
import { EnglishWord } from '../models/EnglishWord.js';
import { callGroqJson } from './groqService.js';

/**
 * Online Dictionary & Frequency Word Engine (TG4)
 * ZERO hard-coded static word lists in runtime code.
 *
 * Verified Free Public Sources & Licenses:
 * - English Corpus & Frequency: Datamuse API (api.datamuse.com, Google Books Ngrams f:<perM>, keyless)
 * - English Definitions & Audio: DictionaryAPI.dev (api.dictionaryapi.dev, Wiktionary CC BY-SA 4.0)
 * - French Frequency Corpus: Wikimedia Wiktionary OpenSubtitles 5000 list (CC BY-SA 4.0)
 * - French Random Words: Trouve-Mot API (trouve-mot.fr, keyless public REST)
 * - French Definitions & IPA: Wikimedia Wiktionary REST API (en.wiktionary.org/api/rest_v1, CC BY-SA 4.0)
 *   with FreeDictionaryAPI.com (CC BY-SA 4.0) fallback
 * - Nuanced Use Cases: Groq via TG1 Resilience Layer (feature: 'dictionary_usage')
 */

export const DICTIONARY_SOURCES = Object.freeze([
  { id: 'datamuse', language: 'en', license: 'Public API / Google Books Ngrams stats', free: true, requiresKey: false },
  { id: 'dictionaryapi', language: 'en', license: 'CC BY-SA 4.0 (Wiktionary)', free: true, requiresKey: false },
  { id: 'wiktionary', language: 'en/fr', license: 'CC BY-SA 4.0 & GFDL', free: true, requiresKey: false },
  { id: 'trouve-mot', language: 'fr', license: 'Free Public REST API', free: true, requiresKey: false },
  { id: 'freedictionaryapi', language: 'fr/en', license: 'CC BY-SA 4.0 (Wiktionary)', free: true, requiresKey: false },
]);

const UNSAFE_OR_ARCHAIC_LABELS =
  /\b(archaic|obsolete|dated|slur|vulgar|offensive|derogatory|profanity|taboo|fuck|shit|bitch|cunt|nigger|faggot|whore)\b/i;

const FRENCH_VOWEL_CHARS = 'aeiouyàâäéèêëîïôöùûüœæ';

// In-memory TTL cache for Wikimedia French frequency table (no static words stored in code)
let cachedFrenchFreqMap = null;
let cachedFrenchFreqFetchedAt = 0;

/**
 * Strips simple HTML markup from Wiktionary REST definitions.
 */
export function stripHtml(raw = '') {
  return String(raw)
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Computes spelling breakdown hints (chunks + tricky letters/accents) purely algorithmically.
 */
export function buildSpellingBreakdown(word = '', language = 'en') {
  const clean = String(word).trim();
  if (!clean) return '';

  // Algorithmic CV/syllable grouping (no dictionary needed)
  const chunks = clean.match(
    new RegExp(`[^${FRENCH_VOWEL_CHARS}]*[${FRENCH_VOWEL_CHARS}]+(?:[^${FRENCH_VOWEL_CHARS}](?![${FRENCH_VOWEL_CHARS}]))?`, 'gi')
  ) || [clean];

  const cues = [];
  if (language === 'fr' || language === 'french') {
    const accents = clean.match(/[àâäéèêëîïôöùûüÿçœæ]/gi);
    if (accents?.length) {
      cues.push(`Accents: ${Array.from(new Set(accents)).join(', ')}`);
    }
  }
  const doubles = clean.match(/([a-zA-Zà-ÿ])\1/g);
  if (doubles?.length) {
    cues.push(`Doubles: ${Array.from(new Set(doubles)).join(', ')}`);
  }

  return `${chunks.join(' · ')}${cues.length ? ` (${cues.join(' | ')})` : ''}`;
}

/**
 * Filter out proper nouns, archaic/obscure words, offensive words, and malformed tokens.
 */
export function filterQualityWord(candidate = {}, language = 'en') {
  const word = String(candidate.word || '').trim();
  if (!word || word.length < 3 || word.length > 16) return false;

  // Reject proper nouns (capitalized headwords) or non-alphabetic noise
  if (/^[A-ZÀ-Ö]/.test(word)) return false;
  const pattern = language === 'fr'
    ? /^[a-zàâäéèêëîïôöùûüÿçœæ'-]+$/
    : /^[a-z]+$/;
  if (!pattern.test(word)) return false;

  // Reject Datamuse proper-noun tag
  if (Array.isArray(candidate.tags) && candidate.tags.includes('prop')) return false;

  const textToInspect = [
    word,
    candidate.definition || '',
    ...(Array.isArray(candidate.defs) ? candidate.defs : []),
  ].join(' ');
  if (UNSAFE_OR_ARCHAIC_LABELS.test(textToInspect)) return false;

  return true;
}

/**
 * Map corpus frequency or rank into difficulty level 1–5.
 */
export function mapFrequencyToDifficulty({ perMillion = null, rank = null, word = '' } = {}) {
  if (typeof rank === 'number' && rank > 0) {
    if (rank <= 500) return 1;
    if (rank <= 1500) return 2;
    if (rank <= 2800) return 3;
    if (rank <= 4200) return 4;
    return 5;
  }

  if (typeof perMillion === 'number' && perMillion > 0) {
    if (perMillion >= 20) return 1;
    if (perMillion >= 6) return 2;
    if (perMillion >= 1.5) return 3;
    if (perMillion >= 0.3) return 4;
    return 5;
  }

  // Fallback length heuristic only when upstream corpus frequency missing
  if (word.length <= 5) return 1;
  if (word.length <= 7) return 2;
  if (word.length <= 9) return 3;
  if (word.length <= 12) return 4;
  return 5;
}

async function defaultFetchJson(url, timeoutMs = 4500) {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'WhiteRoomApp/1.0 (Educational Dictionary Client)' },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    const err = new Error(`HTTP ${res.status} from ${url}`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

/**
 * Fetch and cache French OpenSubtitles frequency ranks from Wikimedia Wiktionary API (CC BY-SA 4.0).
 */
export async function getFrenchFrequencyMap(fetcher = defaultFetchJson) {
  const now = Date.now();
  if (cachedFrenchFreqMap && now - cachedFrenchFreqFetchedAt < 6 * 60 * 60 * 1000) {
    return cachedFrenchFreqMap;
  }

  try {
    const url =
      'https://en.wiktionary.org/w/api.php?action=parse&page=Wiktionary:Frequency_lists/French_wordlist_opensubtitles_5000&prop=wikitext&format=json';
    const json = await fetcher(url, 5000);
    const wikitext = json?.parse?.wikitext?.['*'] || '';
    const rankMap = new Map();
    const rowRegex = /\|\s*(\d+)\s*\|\|\s*\[\[([^\]|#]+)/g;
    let match;
    while ((match = rowRegex.exec(wikitext)) !== null) {
      const rank = Number(match[1]);
      const term = match[2].trim().toLowerCase();
      if (term && rank > 0 && !rankMap.has(term)) {
        rankMap.set(term, rank);
      }
    }
    if (rankMap.size > 100) {
      cachedFrenchFreqMap = rankMap;
      cachedFrenchFreqFetchedAt = now;
    }
    return cachedFrenchFreqMap || new Map();
  } catch {
    return cachedFrenchFreqMap || new Map();
  }
}

function normalizePos(rawPos = '') {
  const p = String(rawPos).toLowerCase();
  if (p.includes('interj') || p.includes('exclam') || p.includes('salut')) return 'interjection';
  if (p === 'adv' || p.includes('adv')) return 'adverb';
  if (p === 'n' || p.includes('noun') || p.includes('nom')) return 'noun';
  if (p === 'v' || p.includes('verb') || p.includes('verbe')) return 'verb';
  if (p === 'adj' || p.includes('adj')) return 'adjective';
  if (p.includes('prep') || p.includes('préposition')) return 'preposition';
  if (p.includes('conj')) return 'conjunction';
  if (p.includes('pron')) return 'pronoun';
  if (p.includes('det') || p.includes('article')) return 'determiner';
  return 'noun';
}

/**
 * Fetch detailed English word entry from DictionaryAPI.dev -> Wiktionary REST fallback.
 */
async function enrichEnglishOnline(word, fetcher = defaultFetchJson) {
  const clean = encodeURIComponent(word.toLowerCase());
  try {
    const data = await fetcher(`https://api.dictionaryapi.dev/api/v2/entries/en/${clean}`);
    if (Array.isArray(data) && data.length > 0) {
      const entry = data[0];
      const ipa = entry.phonetic || entry.phonetics?.find((p) => p.text)?.text || '';
      const audioUrl = entry.phonetics?.find((p) => p.audio)?.audio || '';
      const definitions = [];
      for (const m of entry.meanings || []) {
        for (const d of (m.definitions || []).slice(0, 2)) {
          if (d.definition && !UNSAFE_OR_ARCHAIC_LABELS.test(d.definition)) {
            definitions.push({
              partOfSpeech: normalizePos(m.partOfSpeech),
              definition: d.definition,
              example: d.example || '',
            });
          }
        }
      }
      if (definitions.length > 0) {
        return {
          ipa,
          audioUrl,
          definitions,
          source: 'dictionaryapi',
          license: 'CC BY-SA 4.0',
        };
      }
    }
  } catch {
    // fall through to Wiktionary REST
  }

  try {
    const wikt = await fetcher(`https://en.wiktionary.org/api/rest_v1/page/definition/${clean}`);
    const enSections = wikt?.en || [];
    const definitions = [];
    for (const sec of enSections) {
      for (const d of (sec.definitions || []).slice(0, 2)) {
        const text = stripHtml(d.definition || '');
        if (text && !UNSAFE_OR_ARCHAIC_LABELS.test(text)) {
          definitions.push({
            partOfSpeech: normalizePos(sec.partOfSpeech),
            definition: text,
            example: stripHtml(d.examples?.[0] || ''),
          });
        }
      }
    }
    if (definitions.length > 0) {
      return {
        ipa: '',
        audioUrl: '',
        definitions,
        source: 'wiktionary',
        license: 'CC BY-SA 4.0',
      };
    }
  } catch {
    // offline or unavailable
  }
  return null;
}

/**
 * Fetch detailed French word entry from Wikimedia Wiktionary REST -> FreeDictionaryAPI fallback.
 */
async function enrichFrenchOnline(word, fetcher = defaultFetchJson) {
  const clean = encodeURIComponent(word.toLowerCase());
  try {
    const wikt = await fetcher(`https://en.wiktionary.org/api/rest_v1/page/definition/${clean}`);
    const frSections = wikt?.fr || [];
    const definitions = [];
    for (const sec of frSections) {
      for (const d of (sec.definitions || []).slice(0, 2)) {
        const text = stripHtml(d.definition || '');
        if (text && !UNSAFE_OR_ARCHAIC_LABELS.test(text)) {
          definitions.push({
            partOfSpeech: normalizePos(sec.partOfSpeech),
            definition: text,
            example: stripHtml(d.examples?.[0] || ''),
          });
        }
      }
    }
    if (definitions.length > 0) {
      return {
        ipa: '',
        audioUrl: '',
        translationEn: definitions[0].definition,
        definitions,
        source: 'wiktionary',
        license: 'CC BY-SA 4.0',
      };
    }
  } catch {
    // try FreeDictionaryAPI
  }

  try {
    const fd = await fetcher(`https://freedictionaryapi.com/api/v1/entries/fr/${clean}`);
    const entries = fd?.entries || [];
    const definitions = [];
    let ipa = '';
    for (const ent of entries) {
      if (!ipa && ent.pronunciations?.length) {
        ipa = ent.pronunciations[0].text || '';
      }
      for (const s of (ent.senses || []).slice(0, 2)) {
        const def = stripHtml(s.definition || '');
        if (def && !UNSAFE_OR_ARCHAIC_LABELS.test(def)) {
          definitions.push({
            partOfSpeech: normalizePos(ent.partOfSpeech),
            definition: def,
            example: s.examples?.[0] || '',
          });
        }
      }
    }
    if (definitions.length > 0) {
      return {
        ipa,
        audioUrl: '',
        translationEn: definitions[0].definition,
        definitions,
        source: 'freedictionaryapi',
        license: 'CC BY-SA 4.0',
      };
    }
  } catch {
    // offline
  }
  return null;
}

/**
 * Fetch and cache a fresh online batch of English words via Datamuse (dynamic wildcards + Google Books Ngrams freq).
 */
async function fetchOnlineEnglishBatch(level = 1, count = 20, fetcher = defaultFetchJson) {
  // Choose length wildcard by target difficulty level (no static word lists)
  const wildcardsByLevel = {
    1: '?????',
    2: '??????',
    3: '???????',
    4: '????????',
    5: '?????????',
    6: '??????????',
  };
  const pattern = wildcardsByLevel[Math.min(6, Math.max(1, level))] || '??????';
  const letters = 'abcdefghijklmnopqrstuvwxyz';
  const randomPrefix = letters[Math.floor(Math.random() * letters.length)];
  const spQuery = `${randomPrefix}${pattern.slice(1)}`;

  const data = await fetcher(
    `https://api.datamuse.com/words?sp=${encodeURIComponent(spQuery)}&md=dfp&max=${Math.min(80, Math.max(25, count * 3))}`
  );

  const upserted = [];
  for (const item of Array.isArray(data) ? data : []) {
    if (!filterQualityWord(item, 'en')) continue;
    const freqTag = (item.tags || []).find((t) => t.startsWith('f:'));
    const perMillion = freqTag ? parseFloat(freqTag.slice(2)) : 0;
    if (perMillion <= 0) continue; // skip unverified ultra-obscure words

    const posTag = (item.tags || []).find((t) => ['n', 'v', 'adj', 'adv'].includes(t));
    const defsParsed = (item.defs || [])
      .map((raw) => {
        const parts = raw.split('\t');
        const defText = (parts[1] || parts[0] || '').trim();
        return {
          partOfSpeech: normalizePos(parts[0] || posTag),
          definition: defText,
          example: '',
        };
      })
      .filter((d) => d.definition && !UNSAFE_OR_ARCHAIC_LABELS.test(d.definition));

    if (defsParsed.length === 0) continue;

    const difficultyLevel = mapFrequencyToDifficulty({ perMillion, word: item.word });
    const cleanWord = item.word.toLowerCase().trim();

    const doc = await DictionaryWord.findOneAndUpdate(
      { language: 'en', word: cleanWord },
      {
        $set: {
          language: 'en',
          word: cleanWord,
          displayWord: cleanWord,
          definitions: defsParsed.slice(0, 3),
          partOfSpeech: defsParsed[0].partOfSpeech,
          spellingBreakdown: buildSpellingBreakdown(cleanWord, 'en'),
          frequencyScore: perMillion,
          difficultyLevel,
          source: 'datamuse',
          license: 'Google Books Ngrams / WordNet / Wiktionary',
          fetchedAt: new Date(),
        },
      },
      { upsert: true, new: true }
    );
    upserted.push(doc);
    if (upserted.length >= count) break;
  }

  return upserted;
}

/**
 * Fetch and cache a fresh online batch of French words via Trouve-Mot + OpenSubtitles Freq + Wiktionary REST.
 */
async function fetchOnlineFrenchBatch(level = 1, count = 16, fetcher = defaultFetchJson) {
  const freqMap = await getFrenchFrequencyMap(fetcher);
  const upserted = [];

  // Pull candidates either from OpenSubtitles rank slice matching level OR dynamic random French words
  let candidates = [];
  if (freqMap.size > 0 && level <= 4) {
    const allEntries = Array.from(freqMap.entries());
    const [minRank, maxRank] =
      level === 1 ? [1, 500] : level === 2 ? [501, 1500] : level === 3 ? [1501, 2800] : [2801, 4500];
    const bandEntries = allEntries.filter(([, r]) => r >= minRank && r <= maxRank);
    // Random sample from frequency band
    for (let i = 0; i < Math.min(25, bandEntries.length); i += 1) {
      const idx = Math.floor(Math.random() * bandEntries.length);
      const [w, rank] = bandEntries[idx];
      candidates.push({ word: w, rank });
    }
  }

  if (candidates.length < count) {
    try {
      const tm = await fetcher(`https://trouve-mot.fr/api/random/${Math.min(25, count * 2)}`);
      for (const item of Array.isArray(tm) ? tm : []) {
        const w = String(item.name || '').trim();
        candidates.push({ word: w, rank: freqMap.get(w.toLowerCase()) || null, theme: item.categorie || 'general' });
      }
    } catch {
      // ignore if trouve-mot unavailable
    }
  }

  // Deduplicate candidates
  const seen = new Set();
  for (const cand of candidates) {
    const clean = String(cand.word || '').trim();
    if (!clean || seen.has(clean.toLowerCase())) continue;
    seen.add(clean.toLowerCase());
    if (!filterQualityWord({ word: clean }, 'fr')) continue;

    // Check if already cached first to minimize upstream definition calls
    const existing = await DictionaryWord.findOne({ language: 'fr', word: clean.toLowerCase() });
    if (existing) {
      upserted.push(existing);
      if (upserted.length >= count) break;
      continue;
    }

    const enriched = await enrichFrenchOnline(clean, fetcher);
    if (!enriched || !enriched.definitions?.length) continue;

    const difficultyLevel = mapFrequencyToDifficulty({ rank: cand.rank, word: clean });
    const doc = await DictionaryWord.findOneAndUpdate(
      { language: 'fr', word: clean.toLowerCase() },
      {
        $set: {
          language: 'fr',
          word: clean.toLowerCase(),
          displayWord: clean.toLowerCase(),
          translationEn: enriched.translationEn || enriched.definitions[0].definition,
          definitions: enriched.definitions.slice(0, 3),
          partOfSpeech: enriched.definitions[0].partOfSpeech,
          theme: cand.theme || 'general',
          ipa: enriched.ipa || '',
          audioUrl: enriched.audioUrl || '',
          spellingBreakdown: buildSpellingBreakdown(clean.toLowerCase(), 'fr'),
          frequencyRank: cand.rank || null,
          frequencyScore: cand.rank ? Number((10000 / cand.rank).toFixed(2)) : 0,
          difficultyLevel,
          source: enriched.source,
          license: enriched.license,
          fetchedAt: new Date(),
        },
      },
      { upsert: true, new: true }
    );
    upserted.push(doc);
    if (upserted.length >= count) break;
  }

  return upserted;
}

/**
 * Retrieve dynamic words for drills or browsing.
 * Always prioritizes online runtime sources -> falls back gracefully to MongoDB cache when offline.
 */
export async function getDynamicWords({
  language = 'en',
  level = 1,
  count = 16,
  forceOnline = true,
  fetcher = defaultFetchJson,
} = {}) {
  const normLang = language === 'french' || language === 'fr' ? 'fr' : 'en';
  const targetLevel = Math.min(6, Math.max(1, Number(level) || 1));
  let onlineWords = [];
  let offlineFallback = false;
  let sourceLabel = normLang === 'en' ? 'datamuse' : 'wiktionary';

  if (forceOnline) {
    try {
      onlineWords =
        normLang === 'en'
          ? await fetchOnlineEnglishBatch(targetLevel, count, fetcher)
          : await fetchOnlineFrenchBatch(targetLevel, count, fetcher);
    } catch {
      offlineFallback = true;
    }
  }

  if (onlineWords.length >= count) {
    return {
      words: onlineWords.slice(0, count),
      offlineFallback: false,
      source: onlineWords[0]?.source || sourceLabel,
    };
  }

  // Fill remainder from MongoDB DictionaryWord cache (and if online fetch returned 0 due to network failure, mark offlineFallback)
  if (onlineWords.length === 0 && forceOnline) {
    offlineFallback = true;
  }

  const already = new Set(onlineWords.map((w) => w.word));
  const cached = await DictionaryWord.find({
    language: normLang,
    difficultyLevel: { $lte: targetLevel + 1 },
    word: { $nin: Array.from(already) },
  })
    .sort({ difficultyLevel: 1, frequencyScore: -1 })
    .limit(count);

  const combined = [...onlineWords, ...cached];

  // Legacy MongoDB compatibility fallback (if Word / EnglishWord documents already exist in DB)
  if (combined.length === 0) {
    if (normLang === 'fr') {
      const legacy = await Word.find({ level: { $lte: targetLevel + 1 } }).limit(count).lean();
      return {
        words: legacy.map((w) => ({
          language: 'fr',
          word: w.french.toLowerCase(),
          displayWord: w.french,
          translationEn: w.english,
          definitions: [{ partOfSpeech: w.partOfSpeech || 'noun', definition: w.english, example: w.exampleSentence || '' }],
          partOfSpeech: w.partOfSpeech || 'noun',
          ipa: w.phonetic || '',
          spellingBreakdown: buildSpellingBreakdown(w.french, 'fr'),
          difficultyLevel: w.level || targetLevel,
          source: 'mongodb-cache',
        })),
        offlineFallback: true,
        source: 'mongodb-cache',
      };
    } else {
      const legacy = await EnglishWord.find({ level: { $lte: targetLevel + 1 } }).limit(count).lean();
      return {
        words: legacy.map((w) => ({
          language: 'en',
          word: w.word.toLowerCase(),
          displayWord: w.word,
          definitions: [{ partOfSpeech: w.partOfSpeech || 'noun', definition: w.definition, example: w.exampleSentence || '' }],
          partOfSpeech: w.partOfSpeech || 'noun',
          ipa: w.phonetic || '',
          spellingBreakdown: buildSpellingBreakdown(w.word, 'en'),
          difficultyLevel: w.level || targetLevel,
          source: 'mongodb-cache',
        })),
        offlineFallback: true,
        source: 'mongodb-cache',
      };
    }
  }

  return {
    words: combined.slice(0, count),
    offlineFallback,
    source: offlineFallback ? 'mongodb-cache' : combined[0]?.source || sourceLabel,
  };
}

/**
 * Look up meaning, IPA/audio, spelling breakdown, and nuanced use case via online dictionary + TG1 Groq.
 * Works both when user misses a word AND when user clicks "Meaning / Use Case" after a correct answer!
 */
export async function lookupMeaningAndUseCase(rawWord, language = 'en', fetcher = defaultFetchJson) {
  const cleanWord = String(rawWord || '').trim().toLowerCase();
  const normLang = language === 'french' || language === 'fr' ? 'fr' : 'en';
  if (!cleanWord) {
    return null;
  }

  let cached = await DictionaryWord.findOne({ language: normLang, word: cleanWord });

  // Hydrate missing dictionary definition / IPA / audio online if needed
  let onlineDetail = null;
  if (!cached || !cached.definitions?.length || (normLang === 'en' && !cached.audioUrl)) {
    onlineDetail =
      normLang === 'en'
        ? await enrichEnglishOnline(cleanWord, fetcher)
        : await enrichFrenchOnline(cleanWord, fetcher);

    if (onlineDetail) {
      cached = await DictionaryWord.findOneAndUpdate(
        { language: normLang, word: cleanWord },
        {
          $set: {
            language: normLang,
            word: cleanWord,
            displayWord: cleanWord,
            translationEn: onlineDetail.translationEn || cached?.translationEn || '',
            definitions: onlineDetail.definitions,
            partOfSpeech: onlineDetail.definitions[0]?.partOfSpeech || cached?.partOfSpeech || 'noun',
            ipa: onlineDetail.ipa || cached?.ipa || '',
            audioUrl: onlineDetail.audioUrl || cached?.audioUrl || '',
            spellingBreakdown: buildSpellingBreakdown(cleanWord, normLang),
            source: onlineDetail.source,
            license: onlineDetail.license,
            fetchedAt: new Date(),
          },
        },
        { upsert: true, new: true }
      );
    }
  }

  // Generate or retrieve concise Use Case / Register note via TG1 Groq Resilience Layer
  let groqData = null;
  if (!cached?.useCaseNote) {
    try {
      const langName = normLang === 'fr' ? 'French' : 'English';
      const { parsed } = await callGroqJson({
        feature: 'instructor',
        cacheKey: `word-usage:${normLang}:${cleanWord}`,
        systemPrompt: `You are a concise ${langName} lexicographer. Reply ONLY with compact JSON: {"meaning": "...", "useCase": "...", "example": "...", "register": "formal|neutral|informal"}.`,
        userPrompt: `Word: "${cleanWord}" (${langName}). Existing definition: "${cached?.definitions?.[0]?.definition || cached?.translationEn || ''}". Provide a clear 1-sentence meaning, practical everyday use case, and one natural example sentence in ${langName}.`,
        maxTokens: 600,
        temperature: 0.2,
      });
      if (parsed && (parsed.useCase || parsed.meaning)) {
        groqData = parsed;
        if (cached) {
          cached.useCaseNote = parsed.useCase || '';
          if (!cached.definitions?.length && parsed.meaning) {
            cached.definitions = [{ partOfSpeech: 'noun', definition: parsed.meaning, example: parsed.example || '' }];
          }
          await cached.save();
        }
      }
    } catch {
      // Groq optional enrichment failure degrades gracefully
    }
  }

  const baseDef = cached?.definitions?.[0]?.definition || cached?.translationEn || groqData?.meaning || '';
  const baseExample = cached?.definitions?.[0]?.example || groqData?.example || '';

  return {
    word: cleanWord,
    language: normLang === 'fr' ? 'french' : 'english',
    partOfSpeech: cached?.partOfSpeech || 'noun',
    meaning: baseDef || 'Dictionary entry currently unavailable offline.',
    translationEn: cached?.translationEn || '',
    useCase: cached?.useCaseNote || groqData?.useCase || (baseDef ? `Used in ${cached?.partOfSpeech || 'general'} context: ${baseDef}` : ''),
    exampleSentence: baseExample,
    ipa: cached?.ipa || '',
    audioUrl: cached?.audioUrl || '',
    spellingBreakdown: cached?.spellingBreakdown || buildSpellingBreakdown(cleanWord, normLang),
    source: cached?.source || (groqData ? 'groq' : 'offline-cache'),
    offlineFallback: !onlineDetail && !cached,
  };
}
