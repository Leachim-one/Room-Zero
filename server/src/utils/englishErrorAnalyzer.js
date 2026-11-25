/**
 * Intelligent English Orthography & Morphological Error Diagnostics (WP-R6)
 * Analyzes spelling submissions and provides clear, actionable "why" notes and codes.
 */

// Common silent letter patterns in English
const SILENT_LETTER_RULES = [
  { pattern: /^[kK][nN]/, letter: 'k', check: (sub, exp) => exp.startsWith('kn') && !sub.startsWith('kn'), example: 'knife, knight, knee', note: 'Silent "k" before "n" at the beginning of words.' },
  { pattern: /^[wW][rR]/, letter: 'w', check: (sub, exp) => exp.startsWith('wr') && !sub.startsWith('wr'), example: 'write, wrist, wrong', note: 'Silent "w" before "r" at the start of words.' },
  { pattern: /^[gG][nN]/, letter: 'g', check: (sub, exp) => exp.startsWith('gn') && !sub.startsWith('gn'), example: 'gnome, gnaw, gnat', note: 'Silent "g" before "n".' },
  { pattern: /[rR][hH]/, letter: 'h', check: (sub, exp) => exp.includes('rh') && !sub.includes('rh'), example: 'rhythm, rhyme, rhetoric', note: 'Silent "h" after "r" in Greek-derived words.' },
  { pattern: /[mM][bB]$/, letter: 'b', check: (sub, exp) => exp.endsWith('mb') && !sub.endsWith('mb'), example: 'comb, climb, thumb', note: 'Silent "b" after "m" at the end of words.' },
  { pattern: /[bB][tT]/, letter: 'b', check: (sub, exp) => exp.includes('bt') && !sub.includes('b'), example: 'doubt, subtle, debt', note: 'Silent "b" before "t" from historical Latin roots.' },
  { pattern: /[pP][sS]/, letter: 'p', check: (sub, exp) => exp.includes('ps') && !sub.includes('ps'), example: 'psychology, psalm', note: 'Silent "p" before "s" in Greek-derived roots.' },
  { pattern: /[mM][nN]$/, letter: 'n', check: (sub, exp) => exp.endsWith('mn') && !sub.endsWith('mn'), example: 'autumn, column, hymn', note: 'Silent "n" after "m".' },
  { pattern: /[sS][lL]/, letter: 's', check: (sub, exp) => exp.includes('sl') && !sub.includes('sl'), example: 'island, aisle', note: 'Silent "s" in "island" and "aisle".' },
  { pattern: /[gG][hH]/, letter: 'gh', check: (sub, exp) => exp.includes('gh') && !sub.includes('gh'), example: 'night, thought, daughter', note: 'Silent "gh" vowel lengthening.' },
];

// Common double consonant traps
const DOUBLE_LETTER_TRAPS = [
  { word: 'embarrass', trap: 'Double "r" and double "s" (em-bar-rass).' },
  { word: 'accommodate', trap: 'Double "c" and double "m" (ac-com-mo-date).' },
  { word: 'necessary', trap: 'One "c", double "s" (ne-ces-sary).' },
  { word: 'occurrence', trap: 'Double "c" and double "r" (oc-cur-rence).' },
  { word: 'committee', trap: 'Double "m", double "t", and double "e" (com-mit-tee).' },
  { word: 'millennium', trap: 'Double "l" and double "n" (mil-len-ni-um).' },
  { word: 'possession', trap: 'Double "s" twice (pos-ses-sion).' },
  { word: 'recommend', trap: 'Single "c", double "m" (re-com-mend).' },
  { word: 'separate', trap: 'Contains "-par-" in the middle, not "-per-". Remember "there is a rat in separate".' },
  { word: 'definitely', trap: 'Contains "-finite-" in the root (de-finite-ly), no "a".' },
  { word: 'privilege', trap: 'Contains two "i"s and two "e"s (no "d").' },
  { word: 'maintenance', trap: 'Spelled "main-ten-ance", not "maintain-ence".' },
];

/**
 * Normalizes input for comparison: trims whitespace, lowercase, straight apostrophes.
 */
export const normalizeEnglishWord = (str) => {
  if (!str) return '';
  return String(str)
    .trim()
    .toLowerCase()
    .replace(/[\u2018\u2019\u201A\u201B\u2032\u2035\u0060\u00B4]/g, "'")
    .replace(/\s+/g, ' ');
};

/**
 * Analyzes an English spelling mistake and returns category, code, why note, and diagnostic type.
 */
export function analyzeEnglishSpellingMistake(submitted, expected) {
  const normSub = normalizeEnglishWord(submitted);
  const normExp = normalizeEnglishWord(expected);

  if (!normSub) {
    const why = `No answer provided. Expected "${expected}".`;
    return {
      category: 'timeout_or_empty',
      code: 'TIMEOUT_OR_EMPTY',
      why,
      explanation: why,
      isCorrect: false,
    };
  }

  if (normSub === normExp) {
    return null; // Exact match
  }

  // 1. Check "i before e except after c" rule
  if (normExp.includes('ie') && normSub.includes('ei')) {
    if (!normExp.includes('cie')) {
      const why = 'Rule: "i before e except after c" applies here (use "ie", not "ei").';
      return {
        category: 'vowel_digraph',
        code: 'IE_EI_RULE',
        why,
        explanation: why,
        isCorrect: false,
      };
    }
  }

  if (normExp.includes('cei') && normSub.includes('cie')) {
    const why = 'Rule: "i before e except after c" applies here (use "ei" after "c").';
    return {
      category: 'vowel_digraph',
      code: 'IE_EI_RULE',
      why,
      explanation: why,
      isCorrect: false,
    };
  }

  // 2. Check for silent letter omission
  for (const rule of SILENT_LETTER_RULES) {
    if (rule.pattern.test(normExp)) {
      const isOmitted = rule.check ? rule.check(normSub, normExp) : !normSub.includes(rule.letter);
      if (isOmitted) {
        const why = `Omitted silent "${rule.letter}": ${rule.note} (e.g. ${rule.example}).`;
        return {
          category: 'silent_letters',
          code: 'SILENT_LETTER_OMISSION',
          why,
          explanation: why,
          isCorrect: false,
        };
      }
    }
  }

  // 3. Check suffix confusions: -able vs -ible, -ance vs -ence, -ant vs -ent
  if (normExp.endsWith('able') && normSub.endsWith('ible')) {
    const why = 'Suffix error: This root takes "-able" rather than "-ible".';
    return { category: 'suffix', code: 'SUFFIX_CONFUSION', why, explanation: why, isCorrect: false };
  }
  if (normExp.endsWith('ible') && normSub.endsWith('able')) {
    const why = 'Suffix error: This root takes Latinate "-ible" rather than "-able".';
    return { category: 'suffix', code: 'SUFFIX_CONFUSION', why, explanation: why, isCorrect: false };
  }
  if (normExp.endsWith('ance') && normSub.endsWith('ence')) {
    const why = 'Suffix error: Uses "-ance" rather than "-ence".';
    return { category: 'suffix', code: 'SUFFIX_CONFUSION', why, explanation: why, isCorrect: false };
  }
  if (normExp.endsWith('ence') && normSub.endsWith('ance')) {
    const why = 'Suffix error: Uses "-ence" rather than "-ance".';
    return { category: 'suffix', code: 'SUFFIX_CONFUSION', why, explanation: why, isCorrect: false };
  }

  // 4. Check for double consonant omission
  const expDoubleMatch = normExp.match(/([a-z])\1/);
  if (expDoubleMatch) {
    const doubleChar = expDoubleMatch[1];
    const subHasSingleOnly = !normSub.includes(doubleChar + doubleChar) && normSub.includes(doubleChar);
    if (subHasSingleOnly) {
      const specificTrap = DOUBLE_LETTER_TRAPS.find((t) => t.word === normExp);
      const why = specificTrap
        ? specificTrap.trap
        : `Double consonant needed: "${expected}" contains a double "${doubleChar}" ("${doubleChar}${doubleChar}").`;
      return {
        category: 'double_letters',
        code: 'MISSING_DOUBLE_CONSONANT',
        why,
        explanation: why,
        isCorrect: false,
      };
    }
  }

  // 5. Check for spurious double consonant
  const subDoubleMatch = normSub.match(/([a-z])\1/);
  if (subDoubleMatch) {
    const doubleChar = subDoubleMatch[1];
    if (!normExp.includes(doubleChar + doubleChar)) {
      const why = `Single consonant expected: "${expected}" uses a single "${doubleChar}", not "${doubleChar}${doubleChar}".`;
      return {
        category: 'double_letters',
        code: 'SPURIOUS_DOUBLE_CONSONANT',
        why,
        explanation: why,
        isCorrect: false,
      };
    }
  }

  // 6. Check known specific double-letter traps
  for (const item of DOUBLE_LETTER_TRAPS) {
    if (normExp === item.word) {
      return {
        category: 'double_letters',
        code: 'MISSING_DOUBLE_CONSONANT',
        why: item.trap,
        explanation: item.trap,
        isCorrect: false,
      };
    }
  }

  // 7. General transposition or spelling difference
  const why = `Spelling mismatch: Expected "${expected}", but received "${submitted}".`;
  return {
    category: 'spelling',
    code: 'SPELLING_MISMATCH',
    why,
    explanation: why,
    isCorrect: false,
  };
}
