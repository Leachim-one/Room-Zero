import mongoose from 'mongoose';
import { CURATED_IGBO_VOCAB, IGBO_PACKS } from '../igbo-studio/igboSeedBank.data.js';
import { IgboItem } from '../../models/IgboItem.js';
import { aiGateway } from '../../services/aiGateway.service.js';
import { safeFetch } from '../security/safeFetch.js';
import { normalizeIgboNFC, stripIgboDiacritics } from './igboSpeech.service.js';
import { z } from 'zod';

const CORE_IGBO_GRAMMAR_TOKENS = new Set([
  'm', 'mụ', 'mu', 'gị', 'gi', 'ya', 'anyị', 'anyi', 'unu', 'ha',
  'na', 'n', 'ka', 'bụ', 'bu', 'dị', 'di', 'ga', 'nwere', 'nwèrè',
  'nọ', 'no', 'maka', 'ma', 'tupu', 'tụppụ', 'mgbe', 'nke', 'ndị', 'ndi',
  'a', 'e', 'i', 'ị', 'o', 'ọ', 'u', 'ụ', 'kedu', 'kèdụ̀', 'olee', 'òlèé',
  'ole', 'òlé', 'biko', 'bíkó', 'ee', 'éé', 'mba', 'm̀bá', 'ndewo', 'ndēwō',
  'ndeewo', 'ńdééwó', 'daalu', 'dāalụ́', 'dáàlụ́', 'nnoo', 'nnọ́ọ̀', 'ńnọ̀ọ̀',
  'imeela', 'imela', 'mèèlà', 'mēelā', 'mma', 'mmā', 'mmá', 'nna', 'nne',
  'nwa', 'nwannem', 'nwanne', 'enyi', 'ọma', 'oma', 'ọ́má', 'ukwu', 'úkwú',
  'ntị', 'nti', 'aka', 'ụkwụ', 'ukwu', 'isi', 'anya', 'obi', 'ulo', 'ụlọ',
  'ahịa', 'ahia', 'ego', 'égō', 'mmiri', 'mmírī', 'nri', 'nrí', 'akwụkwọ',
  'akwukwo', 'taa', 'tàá', 'echi', 'échi', 'nyaahụ', 'ụnyaahụ', 'ugbu', 'ugbua',
  'otu', 'ótù', 'abụọ', 'atọ', 'anọ', 'ise', 'isii', 'asaa', 'asatọ', 'itoolu', 'iri',
  'kwa', 'niile', 'níílé', 'ọzọ', 'ozo', 'fụ', 'hụ', 'gwa', 'sị', 'si',
  'chọrọ', 'chọ', 'mara', 'mààrà', 'ji', 'were', 'wètá', 'nye', 'nyé', 'bia', 'bịá',
  'gaa', 'gáá', 'jee', 'jèé', 'nọdụ', 'ala', 'àlà', 'elu', 'élú', 'ụzọ', 'uzo',
  'chi', 'chí', 'foo', 'fóò', 'ututu', 'ụ̀tụ̀tụ̀', 'ehihie', 'èhìhìè', 'mgbede', 'm̀gbèdè',
  'anyasị', 'abali', 'ọjị', 'oji', 'ụra', 'ike', 'íké', 'ụtọ', 'utọ', 'ọcha', 'oji',
]);

let cachedLexicon = null;

function inferPartOfSpeech(entry) {
  if (entry.partOfSpeech) return entry.partOfSpeech;
  const eng = String(entry.english || '').toLowerCase().trim();
  const pack = String(entry.pack || '').toLowerCase();
  if (pack === 'common_verbs' || eng.startsWith('to ')) return 'verb';
  if (pack === 'greetings' || /[?!]$/.test(String(entry.igbo || '')) || entry.igbo.split(/\s+/).length >= 3) {
    return 'phrase / expression';
  }
  if (pack === 'numbers') return 'numeral';
  return 'noun';
}

function normalizeSearchGloss(str = '') {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildLocalIgboLexicon() {
  if (cachedLexicon) return cachedLexicon;

  const entries = [];
  const tokenSet = new Set(CORE_IGBO_GRAMMAR_TOKENS);

  for (const row of CURATED_IGBO_VOCAB) {
    const pos = inferPartOfSpeech(row);
    const entry = {
      igbo: normalizeIgboNFC(row.igbo),
      english: String(row.english || '').trim(),
      partOfSpeech: pos,
      exampleIgbo: normalizeIgboNFC(row.exampleIgbo || ''),
      exampleEnglish: String(row.exampleEnglish || '').trim(),
      pack: row.pack || 'general',
      source: 'curated',
    };
    entries.push(entry);

    for (const tok of stripIgboDiacritics(entry.igbo).split(/[\s/]+/)) {
      if (tok) tokenSet.add(tok);
    }
    for (const tok of stripIgboDiacritics(entry.exampleIgbo).split(/[\s/]+/)) {
      if (tok) tokenSet.add(tok);
    }
  }

  cachedLexicon = { entries, tokenSet, packs: IGBO_PACKS };
  return cachedLexicon;
}

/**
 * Checks every token in an Igbo string against our curated Igbo lexicon + DB verified items + common grammar stems.
 */
export async function verifyIgboTextAgainstLexicon(igboText = '') {
  const { tokenSet } = buildLocalIgboLexicon();
  const clean = normalizeIgboNFC(igboText);
  const rawTokens = clean
    .replace(/[.,?!:;"“”()]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);

  if (rawTokens.length === 0) {
    return {
      totalTokens: 0,
      verifiedTokens: 0,
      coveragePct: 0,
      unverifiedTokens: [],
      badgeLabel: 'Empty text',
      isReliable: false,
    };
  }

  // Include verified DB IgboItems dynamically (fast projection)
  const dbTokenSet = new Set(tokenSet);
  if (mongoose.connection.readyState === 1) {
    try {
      const dbVerified = await IgboItem.find({ verified: true }).select('igbo').limit(400).lean();
      for (const item of dbVerified) {
        for (const tok of stripIgboDiacritics(item.igbo || '').split(/[\s/]+/)) {
          if (tok) dbTokenSet.add(tok);
        }
      }
    } catch {
      // non-fatal if DB unreachable in pure unit test
    }
  }

  const unverifiedTokens = [];
  let verifiedCount = 0;

  for (const tok of rawTokens) {
    const norm = stripIgboDiacritics(tok).replace(/^'+|'+$/g, '');
    if (!norm || /^\d+$/.test(norm)) {
      verifiedCount += 1;
      continue;
    }

    // Handle Igbo contractions & verb inflections cleanly: n'ụlọ -> ụlọ, na-agụ -> agụ / gụ, mèrè -> me / mere
    const pieces = norm.split(/['-]/).filter(Boolean);
    const matched = pieces.some((p) => {
      if (dbTokenSet.has(p)) return true;
      // Strip common vowel/past/perfective affixes (-rV, -la, a-, e-, i-, ị-)
      const stem = p
        .replace(/^(a|e|i|o|u)/, '')
        .replace(/(ra|re|ri|ro|ru|la|le|ghi|go|wa|ta)$/, '');
      return (
        (stem.length >= 2 && dbTokenSet.has(stem)) ||
        Array.from(dbTokenSet).some((known) => known.length >= 3 && (known === p || (stem.length >= 3 && known.endsWith(stem))))
      );
    });

    if (matched) {
      verifiedCount += 1;
    } else {
      unverifiedTokens.push(tok);
    }
  }

  const coveragePct = Math.round((verifiedCount / rawTokens.length) * 100);
  return {
    totalTokens: rawTokens.length,
    verifiedTokens: verifiedCount,
    coveragePct,
    unverifiedTokens: unverifiedTokens.slice(0, 8),
    badgeLabel:
      coveragePct >= 75
        ? `Dictionary check: ${coveragePct}% words verified`
        : `Low dictionary match (${coveragePct}%) — verify with native speaker`,
    isReliable: coveragePct >= 65,
  };
}

const aiVocabLookupSchema = z.object({
  igbo: z.string().min(1),
  partOfSpeech: z.string().default('noun'),
  exampleIgbo: z.string().default(''),
  exampleEnglish: z.string().default(''),
  alternatives: z.array(z.string()).default([]),
  uncertain: z.boolean().default(true),
  uncertaintyNote: z.string().default('AI-generated Igbo translation — please verify tone marks and dialect nuance before relying on it.'),
  notes: z.string().default(''),
});

/**
 * Looks up an English word or short phrase -> Igbo:
 * 1. Igbo API (`igboapi.com`) if `IGBO_API_KEY` is configured
 * 2. Local curated 330+ dictionary & verified `IgboItem` bank
 * 3. Groq AI fallback with honest uncertainty flag + multiple alternatives
 */
export async function lookupEnglishToIgbo(englishInput = '', { fetchImpl = safeFetch } = {}) {
  const cleanEnglish = String(englishInput || '').trim();
  if (!cleanEnglish) {
    throw new Error('Enter an English word or short phrase to look up.');
  }

  const queryNorm = normalizeSearchGloss(cleanEnglish);
  const queryWords = queryNorm.split(/\s+/).filter(Boolean);

  // 1. Optional Igbo API (`igboapi.com`) live dictionary lookup
  const apiKey = process.env.IGBO_API_KEY?.trim();
  if (apiKey) {
    try {
      const url = `https://igboapi.com/api/v1/words?keyword=${encodeURIComponent(cleanEnglish)}&examples=true`;
      const resp = await fetchImpl(url, {
        allowHosts: ['igboapi.com'],
        timeoutMs: 4500,
        maxBytes: 512 * 1024,
        headers: { 'X-API-Key': apiKey },
      });
      if (resp.ok) {
        const raw = resp.json();
        const rows = Array.isArray(raw) ? raw : Array.isArray(raw?.data) ? raw.data : [];
        if (rows.length > 0) {
          const primary = rows[0];
          const primaryWord = normalizeIgboNFC(primary.word || '');
          const pos = primary.definitions?.[0]?.wordClass || primary.wordClass || 'noun';
          const ex = primary.examples?.[0] || {};
          const alts = rows
            .slice(1, 5)
            .map((r) => normalizeIgboNFC(r.word || ''))
            .filter((w) => w && w !== primaryWord);

          if (primaryWord) {
            return {
              english: cleanEnglish,
              igbo: primaryWord,
              partOfSpeech: String(pos).toLowerCase(),
              exampleIgbo: normalizeIgboNFC(ex.igbo || ''),
              exampleEnglish: String(ex.english || ''),
              alternatives: Array.from(new Set(alts)),
              source: 'igbo_api',
              confidence: 'verified_dictionary',
              uncertain: false,
              uncertaintyNote: '',
              audioHintUrl: primary.pronunciation || null,
            };
          }
        }
      }
    } catch {
      // gracefully fall through to local dictionary
    }
  }

  // 2. Local Curated Dictionary + Database Verified Items
  const { entries } = buildLocalIgboLexicon();
  let dbEntries = [];
  if (mongoose.connection.readyState === 1) {
    try {
      const dbDocs = await IgboItem.find({
        type: { $in: ['word', 'phrase', 'sentence'] },
      })
        .select('igbo english partOfSpeech exampleIgbo exampleEnglish notes verified source')
        .lean();
      dbEntries = dbDocs.map((d) => ({
        igbo: normalizeIgboNFC(d.igbo),
        english: String(d.english || ''),
        partOfSpeech: d.partOfSpeech || inferPartOfSpeech(d),
        exampleIgbo: normalizeIgboNFC(d.exampleIgbo || ''),
        exampleEnglish: String(d.exampleEnglish || ''),
        notes: d.notes || '',
        verified: Boolean(d.verified),
        source: d.source || 'seed',
      }));
    } catch {
      // non-fatal
    }
  }

  const combined = [...entries, ...dbEntries];
  const scoredMatches = [];

  for (const item of combined) {
    const meanings = String(item.english || '')
      .split('/')
      .map((s) => normalizeSearchGloss(s.replace(/\(.*?\)/g, '')));
    let score = 0;

    if (meanings.includes(queryNorm)) {
      score = 100;
    } else if (meanings.some((m) => m === `to ${queryNorm}`)) {
      score = 96;
    } else if (
      meanings.some((m) => {
        const mTokens = m.split(/\s+/);
        return queryWords.length === 1 && mTokens.includes(queryWords[0]) && mTokens.length <= 2;
      })
    ) {
      score = 84;
    } else if (
      queryWords.every((qw) => meanings.some((m) => m.split(/\s+/).includes(qw)))
    ) {
      score = 70;
    }

    if (score > 0) {
      scoredMatches.push({ ...item, score });
    }
  }

  scoredMatches.sort((a, b) => b.score - a.score || a.igbo.length - b.igbo.length);

  // Deduplicate by diacritic-stripped Igbo
  const uniqueMatches = [];
  const seenBase = new Set();
  for (const m of scoredMatches) {
    const base = stripIgboDiacritics(m.igbo);
    if (!seenBase.has(base)) {
      seenBase.add(base);
      uniqueMatches.push(m);
    }
  }

  if (uniqueMatches.length > 0 && uniqueMatches[0].score >= 84) {
    const best = uniqueMatches[0];
    const alternatives = uniqueMatches.slice(1, 5).map((m) => m.igbo);
    return {
      english: cleanEnglish,
      igbo: best.igbo,
      partOfSpeech: best.partOfSpeech || 'noun',
      exampleIgbo: best.exampleIgbo || '',
      exampleEnglish: best.exampleEnglish || '',
      alternatives,
      source: 'curated_dictionary',
      confidence: 'curated',
      uncertain: false,
      uncertaintyNote:
        alternatives.length > 0
          ? `Multiple Igbo forms/nuances match "${cleanEnglish}". Pick an alternative below if you prefer another shade of meaning.`
          : '',
    };
  }

  // 3. Groq AI Fallback (Always flagged clearly as AI-estimated / uncertain!)
  try {
    const aiRes = await aiGateway.chatJson({
      systemPrompt:
        'You are a careful Standard Igbo lexicographer. Never invent fake words blindly: if uncertain or dialect-dependent, set uncertain=true and list common alternatives. Always use Standard Igbo orthography with tone marks and sub-dots (ị, ọ, ụ, ṅ, á, à). Return strict JSON only.',
      userPrompt: `Translate the English word/phrase "${cleanEnglish}" into Standard Igbo with full tone marks and sub-dots. Also give partOfSpeech, one natural exampleIgbo + exampleEnglish sentence, up to 3 valid Igbo alternatives if multiple equivalents exist, and an honest uncertaintyNote if multiple meanings or AI uncertainty apply. JSON: {"igbo":"...","partOfSpeech":"...","exampleIgbo":"...","exampleEnglish":"...","alternatives":["..."],"uncertain":true,"uncertaintyNote":"...","notes":"..."}`,
      schema: aiVocabLookupSchema,
      timeoutMs: 9000,
    });

    if (aiRes?.igbo) {
      const cleanAiIgbo = normalizeIgboNFC(aiRes.igbo);
      const lexCheck = await verifyIgboTextAgainstLexicon(cleanAiIgbo);
      return {
        english: cleanEnglish,
        igbo: cleanAiIgbo,
        partOfSpeech: aiRes.partOfSpeech || 'noun',
        exampleIgbo: normalizeIgboNFC(aiRes.exampleIgbo || ''),
        exampleEnglish: aiRes.exampleEnglish || '',
        alternatives: Array.from(
          new Set((aiRes.alternatives || []).map((a) => normalizeIgboNFC(a)).filter((a) => a && a !== cleanAiIgbo))
        ).slice(0, 4),
        source: 'groq_ai_fallback',
        confidence: 'ai_estimated',
        uncertain: true,
        uncertaintyNote:
          aiRes.uncertaintyNote ||
          `AI-estimated translation (not in Room Zero's verified dictionary${
            lexCheck.coveragePct < 50 ? ' — low lexicon overlap' : ''
          }). Confirm spelling/tones or edit before saving.`,
        dictionaryCheck: lexCheck,
      };
    }
  } catch {
    // AI unreachable -> honest empty result
  }

  return {
    english: cleanEnglish,
    igbo: '',
    partOfSpeech: 'noun',
    exampleIgbo: '',
    exampleEnglish: '',
    alternatives: uniqueMatches.map((m) => m.igbo),
    source: 'not_found',
    confidence: 'ai_estimated',
    uncertain: true,
    uncertaintyNote: `Could not find a verified Igbo translation for "${cleanEnglish}" offline and AI lookup was unavailable. You can enter the Igbo spelling manually below.`,
  };
}
