/**
 * Room Zero - French Orthography Error Diagnostics
 *
 * Trainee speaks French fluently, but struggles with orthography.
 * Identifies the exact linguistic reason behind a spelling or dictation error:
 * - Accents (aigu, grave, circonflexe, tréma, cédille)
 * - Double consonants (e.g. 'pp', 'll', 'mm', 'tt', 'ss')
 * - Silent final letters (e.g. 't', 's', 'd', 'x', 'p')
 * - Grammatical agreement (feminine -e, plural -s, participle accord)
 * - General orthography
 */

/**
 * Removes all French diacritics / accents for base character comparison.
 */
export const stripFrenchAccents = (str = '') => {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
};

/**
 * Normalizes quotes and spacing.
 */
export const cleanText = (str = '') => {
  return String(str || '')
    .trim()
    .replace(/[\u2018\u2019\u201A\u201B\u2032\u2035\u0060\u00B4]/g, "'")
    .replace(/\s+/g, ' ');
};

/**
 * Evaluates the divergence between submitted and expected spelling
 * and returns { category, why }.
 */
export const analyzeFrenchSpellingMistake = (submitted = '', expected = '') => {
  const normSub = cleanText(submitted).toLowerCase();
  const normExp = cleanText(expected).toLowerCase();

  if (!normSub) {
    return {
      category: 'timeout_or_empty',
      why: 'No answer was submitted before the time limit expired.',
    };
  }

  if (normSub === normExp) {
    return null; // Perfect match
  }

  const strippedSub = stripFrenchAccents(normSub);
  const strippedExp = stripFrenchAccents(normExp);

  // 1. Accent discrepancy (identical base letters, different or missing diacritics)
  if (strippedSub === strippedExp) {
    // Find which accents differ
    const missingAccents = [];
    const expChars = Array.from(normExp);
    const subChars = Array.from(normSub);

    for (let i = 0; i < expChars.length; i++) {
      if (expChars[i] !== subChars[i] && /[àâäéèêëîïôöùûüÿçœæ]/i.test(expChars[i])) {
        missingAccents.push(expChars[i]);
      }
    }

    const uniqueAccents = Array.from(new Set(missingAccents)).join(', ');
    return {
      category: 'accents',
      why: uniqueAccents
        ? `Accent missing or incorrect: expected [${uniqueAccents}] in "${expected}". Accents alter pronunciation and word meaning in French.`
        : `Accent discrepancy: verify diacritical marks in "${expected}".`,
    };
  }

  // 2. Double consonants check
  const doubleConsonantsRegex = /([bcdfghjklmnpqrstvwxz])\1/i;
  const expHasDouble = doubleConsonantsRegex.test(normExp);
  const subHasDouble = doubleConsonantsRegex.test(normSub);

  if (expHasDouble && !subHasDouble) {
    const match = normExp.match(doubleConsonantsRegex);
    const pair = match ? match[0] : 'double consonant';
    return {
      category: 'double_letter',
      why: `Double consonant error: "${expected}" requires double "${pair}" letters.`,
    };
  } else if (!expHasDouble && subHasDouble) {
    const match = normSub.match(doubleConsonantsRegex);
    const pair = match ? match[0] : 'double consonant';
    return {
      category: 'double_letter',
      why: `Spurious double consonant: "${normSub}" used double "${pair}", but "${expected}" uses a single letter.`,
    };
  }

  // 3. Silent final consonant dropped
  // Common silent French endings: -t, -s, -d, -x, -p, -g, -z, -ps
  const silentEndings = ['t', 's', 'd', 'x', 'p', 'g', 'z', 'ps'];
  for (const end of silentEndings) {
    if (normExp.endsWith(end) && normExp.slice(0, -end.length) === normSub) {
      return {
        category: 'silent_letter',
        why: `Silent final letter dropped: "${expected}" ends with a silent "${end}" (etymological or grammatical root).`,
      };
    }
    if (normExp.endsWith(end) && stripFrenchAccents(normExp.slice(0, -end.length)) === strippedSub) {
      return {
        category: 'silent_letter',
        why: `Silent final letter dropped: "${expected}" ends with a silent "${end}".`,
      };
    }
  }

  // 4. Grammatical agreement / accord (-e, -s, -es, -ent)
  if (
    (normExp.endsWith('e') && !normSub.endsWith('e') && normSub === normExp.slice(0, -1)) ||
    (normExp.endsWith('s') && !normSub.endsWith('s') && normSub === normExp.slice(0, -1)) ||
    (normExp.endsWith('es') && !normSub.endsWith('es') && normSub === normExp.slice(0, -2))
  ) {
    return {
      category: 'agreement',
      why: `Grammatical agreement error: missing feminine or plural ending marker in "${expected}".`,
    };
  }

  // 5. Verb conjugation endings (-ais, -ait, -aient, -ez, -ons, -er, -é)
  const verbEndings = ['ent', 'ait', 'ais', 'aient', 'er', 'ée', 'és', 'ées', 'ez', 'ons'];
  for (const ending of verbEndings) {
    if (normExp.endsWith(ending) && !normSub.endsWith(ending)) {
      return {
        category: 'verb_forms',
        why: `Verb conjugation discrepancy: verify the verb tense ending in "${expected}".`,
      };
    }
  }

  // 6. General spelling mismatch
  return {
    category: 'spelling',
    why: `Spelling discrepancy: expected "${expected}", received "${normSub}".`,
  };
};
