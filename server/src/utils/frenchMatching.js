/**
 * Room Zero — French Morphological Generation, Accent-Aware Tokenization & POS Hints
 * Shared pure logic mirrored in client/src/utils/frenchMatching.js.
 */

const ELISION_PREFIX_RE = /^(?:jusqu|lorsqu|puisqu|quelqu|presqu|qu|[ldjmtsnc])'(.{2,})$/i;

const INVARIABLE_INTERJECTIONS = new Set([
  'bonjour',
  'bonsoir',
  'salut',
  'merci',
  'pardon',
  'voila',
  'voilà',
  'helas',
  'hélas',
  'bravo',
  'coucou',
  'au revoir',
  'a bientot',
  'à bientôt',
]);

const INVARIABLE_NOUNS_ENDED_S_X_Z = new Set([
  'temps',
  'corps',
  'printemps',
  'avis',
  'pays',
  'succès',
  'progrès',
  'congrès',
  'procès',
  'accès',
  'repas',
  'mois',
  'fois',
  'voix',
  'prix',
  'choix',
  'croix',
  'nez',
  'gaz',
]);

const MASS_UNCOUNTABLE_NOUNS = new Set([
  'eau',
  'lait',
  'beurre',
  'pain',
  'café',
  'thé',
  'sucre',
  'sel',
  'riz',
  'sérénité',
  'courage',
  'bonheur',
  'patience',
  'temps',
]);

const AL_PLURAL_S_EXCEPTIONS = new Set(['bal', 'carnaval', 'festival', 'recital', 'récital', 'regal', 'régal', 'chacal']);
const AU_EU_PLURAL_S_EXCEPTIONS = new Set(['pneu', 'bleu', 'landau']);
const AIL_PLURAL_AUX = new Set(['travail', 'bail', 'corail', 'email', 'émail', 'soupirail', 'vantail', 'vitrail']);

const IRREGULAR_VERB_PARADIGMS = {
  être: ['être', 'suis', 'es', 'est', 'sommes', 'êtes', 'sont', 'étais', 'était', 'étions', 'étiez', 'étaient', 'serai', 'seras', 'sera', 'serons', 'serez', 'seront', 'serais', 'serait', 'serions', 'seriez', 'seraient', 'sois', 'soit', 'soyons', 'soyez', 'soient', 'été', 'fus', 'fut', 'fûmes', 'furent', 'étant'],
  avoir: ['avoir', 'ai', 'as', 'a', 'avons', 'avez', 'ont', 'avais', 'avait', 'avions', 'aviez', 'avaient', 'aurai', 'auras', 'aura', 'aurons', 'aurez', 'auront', 'aurais', 'aurait', 'aurions', 'auriez', 'auraient', 'aie', 'aies', 'ait', 'ayons', 'ayez', 'aient', 'eu', 'eue', 'eus', 'eues', 'ayant'],
  aller: ['aller', 'vais', 'vas', 'va', 'allons', 'allez', 'vont', 'allais', 'allait', 'allions', 'alliez', 'allaient', 'irai', 'iras', 'ira', 'irons', 'irez', 'iront', 'irais', 'irait', 'irions', 'iriez', 'iraient', 'aille', 'ailles', 'aillent', 'allé', 'allée', 'allés', 'allées', 'allant'],
  faire: ['faire', 'fais', 'fait', 'faisons', 'faites', 'font', 'faisais', 'faisait', 'faisions', 'faisiez', 'faisaient', 'ferai', 'feras', 'fera', 'ferons', 'ferez', 'feront', 'ferais', 'ferait', 'ferions', 'feriez', 'feraient', 'fasse', 'fasses', 'fassions', 'fassiez', 'fassent', 'faite', 'faits', 'faites', 'faisant'],
  prendre: ['prendre', 'prends', 'prend', 'prenons', 'prenez', 'prennent', 'prenais', 'prenait', 'prenions', 'preniez', 'prenaient', 'prendrai', 'prendras', 'prendra', 'prendrons', 'prendrez', 'prendront', 'prendrais', 'prendrait', 'prendraient', 'prenne', 'prennes', 'prenions', 'pris', 'prise', 'prises', 'prenant'],
  apprendre: ['apprendre', 'apprends', 'apprend', 'apprenons', 'apprenez', 'apprennent', 'apprenais', 'apprenait', 'apprenions', 'appreniez', 'apprenaient', 'apprendrai', 'apprendras', 'apprendra', 'apprendrons', 'apprendrez', 'apprendront', 'apprendrais', 'apprendrait', 'apprendraient', 'apprenne', 'apprennes', 'appris', 'apprise', 'apprises', 'apprenant'],
  comprendre: ['comprendre', 'comprends', 'comprend', 'comprenons', 'comprenez', 'comprennent', 'comprenais', 'comprenait', 'comprenions', 'compreniez', 'comprenaient', 'comprendrai', 'comprendras', 'comprendra', 'comprendrons', 'comprendrez', 'comprendront', 'comprendrais', 'comprendrait', 'compris', 'comprise', 'comprises', 'comprenant'],
  pouvoir: ['pouvoir', 'peux', 'peut', 'puis', 'pouvons', 'pouvez', 'peuvent', 'pouvais', 'pouvait', 'pouvions', 'pouviez', 'pouvaient', 'pourrai', 'pourras', 'pourra', 'pourrons', 'pourrez', 'pourront', 'pourrais', 'pourrait', 'pourraient', 'puisse', 'puisses', 'puissions', 'puissiez', 'puissent', 'pu', 'pouvant'],
  vouloir: ['vouloir', 'veux', 'veut', 'voulons', 'voulez', 'veulent', 'voulais', 'voulait', 'voulions', 'vouliez', 'voulaient', 'voudrai', 'voudras', 'voudra', 'voudrons', 'voudrez', 'voudront', 'voudrais', 'voudrait', 'voudraient', 'veuille', 'veuilles', 'veuillez', 'veuillent', 'voulu', 'voulue', 'voulus', 'voulues', 'voulant'],
  devoir: ['devoir', 'dois', 'doit', 'devons', 'devez', 'doivent', 'devais', 'devait', 'devions', 'deviez', 'devaient', 'devrai', 'devras', 'devra', 'devrons', 'devrez', 'devront', 'devrais', 'devrait', 'devraient', 'doive', 'doives', 'doivent', 'dû', 'due', 'dus', 'dues', 'devant'],
  venir: ['venir', 'viens', 'vient', 'venons', 'venez', 'viennent', 'venais', 'venait', 'venions', 'veniez', 'venaient', 'viendrai', 'viendras', 'viendra', 'viendrons', 'viendrez', 'viendront', 'viendrais', 'viendrait', 'viendraient', 'vienne', 'viennes', 'venu', 'venue', 'venus', 'venues', 'venant'],
  devenir: ['devenir', 'deviens', 'devient', 'devenons', 'devenez', 'deviennent', 'devenais', 'devenait', 'deviendrai', 'deviendras', 'deviendra', 'deviendrais', 'deviendrait', 'devienne', 'devenu', 'devenue', 'devenus', 'devenues'],
  voir: ['voir', 'vois', 'voit', 'voyons', 'voyez', 'voient', 'voyais', 'voyait', 'voyions', 'voyiez', 'voyaient', 'verrai', 'verras', 'verra', 'verrons', 'verrez', 'verront', 'verrais', 'verrait', 'verraient', 'voie', 'voies', 'vu', 'vue', 'vus', 'vues', 'voyant'],
  savoir: ['savoir', 'sais', 'sait', 'savons', 'savez', 'savent', 'savais', 'savait', 'savions', 'saviez', 'savaient', 'saurai', 'sauras', 'saura', 'saurons', 'saurez', 'sauront', 'saurais', 'saurait', 'sauraient', 'sache', 'saches', 'sachons', 'sachez', 'sachent', 'su', 'sue', 'sachant'],
  dire: ['dire', 'dis', 'dit', 'disons', 'dites', 'disent', 'disais', 'disait', 'disions', 'disiez', 'disaient', 'dirai', 'diras', 'dira', 'dirons', 'direz', 'diront', 'dirais', 'dirait', 'diraient', 'dise', 'dises', 'disent', 'dite', 'dits', 'dites', 'disant'],
  écrire: ['écrire', 'écris', 'écrit', 'écrivons', 'écrivez', 'écrivent', 'écrivais', 'écrivait', 'écrivions', 'écriviez', 'écrivaient', 'écrirai', 'écriras', 'écrira', 'écrirons', 'écrirez', 'écriront', 'écrirais', 'écrirait', 'écriraient', 'écrive', 'écrives', 'écrite', 'écrits', 'écrites', 'écrivant'],
  lire: ['lire', 'lis', 'lit', 'lisons', 'lisez', 'lisent', 'lisais', 'lisait', 'lisions', 'lisiez', 'lisaient', 'lirai', 'liras', 'lira', 'lirons', 'lirez', 'liront', 'lirais', 'lirait', 'liraient', 'lise', 'lises', 'lu', 'lue', 'lus', 'lues', 'lisant'],
  boire: ['boire', 'bois', 'boit', 'buvons', 'buvez', 'boivent', 'buvais', 'buvait', 'buvions', 'buviez', 'buvaient', 'boirai', 'boiras', 'boira', 'boirons', 'boirez', 'boiront', 'boirais', 'boirait', 'boiraient', 'boive', 'boives', 'bu', 'bue', 'bus', 'bues', 'buvant'],
  mettre: ['mettre', 'mets', 'met', 'mettons', 'mettez', 'mettent', 'mettais', 'mettait', 'mettions', 'mettiez', 'mettaient', 'mettrai', 'mettras', 'mettra', 'mettrons', 'mettrez', 'mettront', 'mettrais', 'mettrait', 'mettraient', 'mette', 'mettes', 'mis', 'mise', 'mises', 'mettant'],
  partir: ['partir', 'pars', 'part', 'partons', 'partez', 'partent', 'partais', 'partait', 'partions', 'partiez', 'partaient', 'partirai', 'partiras', 'partira', 'partirons', 'partirez', 'partiront', 'partirais', 'partirait', 'partiraient', 'parte', 'partes', 'parti', 'partie', 'partis', 'parties', 'partant'],
  sortir: ['sortir', 'sors', 'sort', 'sortons', 'sortez', 'sortent', 'sortais', 'sortait', 'sortions', 'sortiez', 'sortaient', 'sortirai', 'sortiras', 'sortira', 'sortirons', 'sortirez', 'sortiront', 'sortirais', 'sortirait', 'sortiraient', 'sorte', 'sortes', 'sorti', 'sortie', 'sortis', 'sorties', 'sortant'],
  dormir: ['dormir', 'dors', 'dort', 'dormons', 'dormez', 'dorment', 'dormais', 'dormait', 'dormions', 'dormiez', 'dormaient', 'dormirai', 'dormiras', 'dormira', 'dormirons', 'dormirez', 'dormiront', 'dormirais', 'dormirait', 'dormiraient', 'dorme', 'dormes', 'dormi', 'dormant'],
  accueillir: ['accueillir', 'accueille', 'accueilles', 'accueillons', 'accueillez', 'accueillent', 'accueillais', 'accueillait', 'accueillions', 'accueilliez', 'accueillaient', 'accueillerai', 'accueilleras', 'accueillera', 'accueillerons', 'accueillerez', 'accueilleront', 'accueillerais', 'accueillerait', 'accueilli', 'accueillie', 'accueillis', 'accueillies', 'accueillant'],
  connaître: ['connaître', 'connais', 'connaît', 'connait', 'connaissons', 'connaissez', 'connaissent', 'connaissais', 'connaissait', 'connaîtrai', 'connaîtra', 'connaîtrais', 'connaîtrait', 'connu', 'connue', 'connus', 'connues', 'connaissant'],
  finir: ['finir', 'finis', 'finit', 'finissons', 'finissez', 'finissent', 'finissais', 'finissait', 'finirai', 'finira', 'fini', 'finie', 'finis', 'finies', 'finissant'],
  réfléchir: ['réfléchir', 'réfléchis', 'réfléchit', 'réfléchissons', 'réfléchissez', 'réfléchissent', 'réfléchissais', 'réfléchissait', 'réfléchirai', 'réfléchira', 'réfléchi', 'réfléchie', 'réfléchis', 'réfléchissant'],
};

export function normalizeFrenchApostrophes(str = '') {
  return String(str || '')
    .replace(/[\u2018\u2019\u02BC`]/g, "'")
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

export function stripFrenchDiacritics(str = '') {
  return normalizeFrenchApostrophes(str)
    .replace(/œ/g, 'oe')
    .replace(/Œ/g, 'Oe')
    .replace(/æ/g, 'ae')
    .replace(/Æ/g, 'Ae')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/**
 * Normalizes POS strings from dictionaries, seeds, or Word documents.
 * Corrects known invariable greetings such as "bonjour" that may have been mistagged.
 */
export function normalizeFrenchPartOfSpeech(word = '', rawPos = 'noun') {
  const cleanWord = stripFrenchDiacritics(String(word || '').toLowerCase().trim());
  if (INVARIABLE_INTERJECTIONS.has(cleanWord) || INVARIABLE_INTERJECTIONS.has(String(word || '').toLowerCase().trim())) {
    return 'interjection';
  }
  const p = String(rawPos || '').toLowerCase().trim();
  if (!p) return 'noun';
  if (p === 'interjection' || p.includes('interj') || p.includes('exclam') || p.includes('salut')) {
    return 'interjection';
  }
  if (p === 'adverb' || p === 'adv' || p.includes('adv')) return 'adverb';
  if (p === 'verb' || p === 'v' || p.includes('verb') || p.includes('verbe')) return 'verb';
  if (p === 'adjective' || p === 'adj' || p.includes('adj')) return 'adjective';
  if (p === 'preposition' || p.includes('prep') || p.includes('préposition')) return 'preposition';
  if (p === 'conjunction' || p.includes('conj')) return 'conjunction';
  if (p === 'pronoun' || p.includes('pron')) return 'pronoun';
  if (p === 'determiner' || p.includes('det') || p.includes('article')) return 'determiner';
  if (p === 'expression' || p.includes('phrase') || p.includes('locution')) return 'expression';
  return 'noun';
}

/**
 * Generates linguistically valid accepted surface forms for a French word.
 */
export function generateAcceptedFrenchForms(entry = {}) {
  const rawLemma = normalizeFrenchApostrophes(entry.word || entry.french || '').toLowerCase();
  if (!rawLemma) return [];

  const pos = normalizeFrenchPartOfSpeech(rawLemma, entry.partOfSpeech);
  const forms = new Set([rawLemma]);

  const addExplicitIfValid = (rawForm) => {
    const f = normalizeFrenchApostrophes(rawForm).toLowerCase();
    if (!f) return;
    // Filter out erroneous synthetic plural forms like "bonjours" on invariable interjections/adverbs
    if (
      ['interjection', 'adverb', 'preposition', 'conjunction', 'pronoun', 'determiner'].includes(pos) &&
      f === `${rawLemma}s`
    ) {
      return;
    }
    forms.add(f);
  };

  if (Array.isArray(entry.acceptedForms)) {
    for (const f of entry.acceptedForms) {
      addExplicitIfValid(f);
    }
  }

  // Multi-word expression: return explicit + normalized base
  if (rawLemma.includes(' ')) {
    return Array.from(forms);
  }

  if (['interjection', 'adverb', 'preposition', 'conjunction', 'pronoun', 'determiner', 'expression'].includes(pos)) {
    return Array.from(forms);
  }

  if (pos === 'noun') {
    if (entry.irregularPlural) {
      forms.add(normalizeFrenchApostrophes(entry.irregularPlural).toLowerCase());
    }
    if (!INVARIABLE_NOUNS_ENDED_S_X_Z.has(rawLemma)) {
      if (/[sxz]$/.test(rawLemma)) {
        // Invariable singular/plural ending
      } else if (rawLemma.endsWith('al')) {
        if (AL_PLURAL_S_EXCEPTIONS.has(rawLemma)) forms.add(`${rawLemma}s`);
        else forms.add(`${rawLemma.slice(0, -2)}aux`);
      } else if (rawLemma.endsWith('ail')) {
        if (AIL_PLURAL_AUX.has(rawLemma)) forms.add(`${rawLemma.slice(0, -3)}aux`);
        else forms.add(`${rawLemma}s`);
      } else if (/(eau|eu|au)$/.test(rawLemma)) {
        if (AU_EU_PLURAL_S_EXCEPTIONS.has(rawLemma)) forms.add(`${rawLemma}s`);
        else forms.add(`${rawLemma}x`);
      } else {
        forms.add(`${rawLemma}s`);
      }
    }
    return Array.from(forms);
  }

  if (pos === 'adjective') {
    if (rawLemma.endsWith('eux')) {
      const stem = rawLemma.slice(0, -3);
      forms.add(`${stem}euse`);
      forms.add(`${stem}euses`);
    } else if (rawLemma.endsWith('if')) {
      const stem = rawLemma.slice(0, -2);
      forms.add(`${stem}ifs`);
      forms.add(`${stem}ive`);
      forms.add(`${stem}ives`);
    } else if (rawLemma.endsWith('el')) {
      const stem = rawLemma.slice(0, -2);
      forms.add(`${stem}els`);
      forms.add(`${stem}elle`);
      forms.add(`${stem}elles`);
    } else if (rawLemma.endsWith('ien')) {
      const stem = rawLemma.slice(0, -3);
      forms.add(`${stem}iens`);
      forms.add(`${stem}ienne`);
      forms.add(`${stem}iennes`);
    } else if (rawLemma.endsWith('on')) {
      forms.add(`${rawLemma}s`);
      forms.add(`${rawLemma}ne`);
      forms.add(`${rawLemma}nes`);
    } else if (rawLemma.endsWith('er')) {
      const stem = rawLemma.slice(0, -2);
      forms.add(`${rawLemma}s`);
      forms.add(`${stem}ère`);
      forms.add(`${stem}ères`);
    } else if (rawLemma.endsWith('al')) {
      const stem = rawLemma.slice(0, -2);
      forms.add(`${stem}aux`);
      forms.add(`${rawLemma}e`);
      forms.add(`${rawLemma}es`);
    } else if (rawLemma.endsWith('e')) {
      forms.add(`${rawLemma}s`);
    } else if (/[sxz]$/.test(rawLemma)) {
      forms.add(`${rawLemma}e`);
      forms.add(`${rawLemma}es`);
    } else {
      forms.add(`${rawLemma}e`);
      forms.add(`${rawLemma}s`);
      forms.add(`${rawLemma}es`);
    }
    return Array.from(forms);
  }

  if (pos === 'verb') {
    const bareVerb = rawLemma.replace(/^(se\s+|s')/, '').trim();
    forms.add(bareVerb);

    const irregular = IRREGULAR_VERB_PARADIGMS[bareVerb];
    if (irregular) {
      for (const f of irregular) forms.add(f);
      return Array.from(forms);
    }

    if (bareVerb.endsWith('er') && bareVerb.length > 3) {
      const stem = bareVerb.slice(0, -2);
      const presentBase = [
        `${stem}e`,
        `${stem}es`,
        `${stem}ent`,
        `${stem}é`,
        `${stem}ée`,
        `${stem}és`,
        `${stem}ées`,
        `${stem}era`,
        `${stem}erai`,
        `${stem}eras`,
        `${stem}erons`,
        `${stem}erez`,
        `${stem}eront`,
        `${stem}erais`,
        `${stem}erait`,
        `${stem}erions`,
        `${stem}eriez`,
        `${stem}eraient`,
        `${stem}ions`,
        `${stem}iez`,
        `${stem}ez`,
      ];
      for (const f of presentBase) forms.add(f);

      if (stem.endsWith('g')) {
        for (const end of ['eons', 'eais', 'eait', 'eaient', 'eant', 'ea']) {
          forms.add(`${stem}${end}`);
        }
      } else if (stem.endsWith('c')) {
        const cStem = stem.slice(0, -1);
        for (const end of ['çons', 'çais', 'çait', 'çaient', 'çant', 'ça']) {
          forms.add(`${cStem}${end}`);
        }
      } else {
        for (const end of ['ons', 'ais', 'ait', 'aient', 'ant', 'a', 'èrent']) {
          forms.add(`${stem}${end}`);
        }
      }

      if (stem.endsWith('y')) {
        const iStem = `${stem.slice(0, -1)}i`;
        for (const end of ['e', 'es', 'ent', 'erai', 'eras', 'era', 'erons', 'erez', 'eront', 'erais', 'erait']) {
          forms.add(`${iStem}${end}`);
        }
      }
      return Array.from(forms);
    }

    if (bareVerb.endsWith('ir') && bareVerb.length > 3) {
      const stem = bareVerb.slice(0, -2);
      for (const end of [
        'is',
        'it',
        'issons',
        'issez',
        'issent',
        'issais',
        'issait',
        'issions',
        'issiez',
        'issaient',
        'issant',
        'irai',
        'iras',
        'ira',
        'irons',
        'irez',
        'iront',
        'irais',
        'irait',
        'iraient',
        'i',
        'ie',
        'ies',
      ]) {
        forms.add(`${stem}${end}`);
      }
      return Array.from(forms);
    }

    if (bareVerb.endsWith('re') && bareVerb.length > 3) {
      const stem = bareVerb.slice(0, -2);
      for (const end of [
        's',
        '',
        'ons',
        'ez',
        'ent',
        'ais',
        'ait',
        'ions',
        'iez',
        'aient',
        'ant',
        'rai',
        'ras',
        'ra',
        'rons',
        'rez',
        'ront',
        'rais',
        'rait',
        'raient',
        'u',
        'ue',
        'us',
        'ues',
      ]) {
        if (end !== '') forms.add(`${stem}${end}`);
      }
      forms.add(stem);
      return Array.from(forms);
    }
  }

  return Array.from(forms);
}

/**
 * Tokenizes French text while preserving elision stems ("l'école" -> "l'école" + "école")
 * and compound/inverted hyphen stems ("aimes-tu" -> "aimes-tu", "aimes", "tu").
 */
export function tokenizeFrenchText(text = '') {
  const normalized = normalizeFrenchApostrophes(text);
  if (!normalized) return [];

  const rawChunks = normalized.match(/[A-Za-zÀ-ÖØ-öø-ÿœŒæÆ]+(?:['-][A-Za-zÀ-ÖØ-öø-ÿœŒæÆ]+)*/g) || [];
  const tokens = [];

  for (const chunk of rawChunks) {
    const exact = chunk.toLowerCase();
    const stripped = stripFrenchDiacritics(exact);
    tokens.push({ surface: chunk, exact, stripped });

    // French elision stem (l'école -> école, d'eau -> eau, j'apprends -> apprends, qu'aujourd'hui -> aujourd'hui)
    const elisionMatch = exact.match(ELISION_PREFIX_RE);
    if (elisionMatch && elisionMatch[1]) {
      const post = elisionMatch[1].toLowerCase();
      tokens.push({
        surface: chunk,
        exact: post,
        stripped: stripFrenchDiacritics(post),
      });
    }

    // Hyphenated tokens (e.g., verb-pronoun inversion "parle-t-il" or compound)
    if (exact.includes('-')) {
      const parts = exact.split('-').filter((p) => p && p !== 't');
      for (const p of parts) {
        const subElision = p.match(ELISION_PREFIX_RE);
        if (subElision && subElision[1]) {
          tokens.push({
            surface: chunk,
            exact: subElision[1],
            stripped: stripFrenchDiacritics(subElision[1]),
          });
        }
        tokens.push({
          surface: chunk,
          exact: p,
          stripped: stripFrenchDiacritics(p),
        });
      }
    }
  }

  return tokens;
}

/**
 * Detects a target word or multi-word expression accurately in French text.
 * Priority:
 *  1) Exact diacritic match across tokens/phrases -> { detected: true, missingAccent: false }
 *  2) Accent-stripped match -> { detected: true, missingAccent: true } (flags accent spelling fix)
 */
export function detectTargetWordInText(text = '', wordEntry = {}) {
  const lemma = normalizeFrenchApostrophes(
    typeof wordEntry === 'string' ? wordEntry : wordEntry.word || wordEntry.french || ''
  ).toLowerCase();

  if (!lemma || !text || !String(text).trim()) {
    return {
      detected: false,
      present: false,
      exactAccentMatch: false,
      missingAccent: false,
      matchedForm: null,
      matchedText: null,
      expectedForm: lemma || null,
      isInflected: false,
    };
  }

  const entryObj = typeof wordEntry === 'string' ? { word: lemma, partOfSpeech: 'expression' } : wordEntry;
  const acceptedForms = generateAcceptedFrenchForms(entryObj);
  const normTextExact = normalizeFrenchApostrophes(text).toLowerCase();
  const normTextStripped = stripFrenchDiacritics(normTextExact);
  const tokens = tokenizeFrenchText(text);
  const strippedLemma = stripFrenchDiacritics(lemma);

  // Separate phrase forms vs single-word forms
  const phraseForms = acceptedForms.filter((f) => f.includes(' '));
  const wordForms = acceptedForms.filter((f) => !f.includes(' '));

  // 1a. Exact phrase match
  for (const phrase of phraseForms) {
    const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(?:^|[^a-zà-öø-ÿœæ'])${escaped}(?:$|[^a-zà-öø-ÿœæ'])`, 'i');
    if (re.test(normTextExact)) {
      return {
        detected: true,
        present: true,
        exactAccentMatch: true,
        missingAccent: false,
        matchedForm: phrase,
        matchedText: phrase,
        expectedForm: phrase,
        isInflected: stripFrenchDiacritics(phrase) !== strippedLemma,
      };
    }
  }

  // 1b. Exact single-word token match
  const exactMap = new Map();
  for (const form of wordForms) {
    exactMap.set(form, form);
  }
  for (const tok of tokens) {
    if (exactMap.has(tok.exact)) {
      const form = exactMap.get(tok.exact);
      return {
        detected: true,
        present: true,
        exactAccentMatch: true,
        missingAccent: false,
        matchedForm: form,
        matchedText: tok.surface,
        expectedForm: form,
        isInflected: stripFrenchDiacritics(form) !== strippedLemma,
      };
    }
  }

  // 2a. Accent-insensitive phrase match -> detected, missingAccent if accents differ
  for (const phrase of phraseForms) {
    const strippedPhrase = stripFrenchDiacritics(phrase);
    const escaped = strippedPhrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(?:^|[^a-z'])${escaped}(?:$|[^a-z'])`, 'i');
    if (re.test(normTextStripped)) {
      return {
        detected: true,
        present: true,
        exactAccentMatch: false,
        missingAccent: true,
        matchedForm: strippedPhrase,
        matchedText: strippedPhrase,
        expectedForm: phrase,
        isInflected: strippedPhrase !== strippedLemma,
      };
    }
  }

  // 2b. Accent-insensitive token match -> flags missing diacritics accurately
  const strippedMap = new Map();
  for (const form of wordForms) {
    const s = stripFrenchDiacritics(form);
    if (!strippedMap.has(s)) strippedMap.set(s, form);
  }
  for (const tok of tokens) {
    if (strippedMap.has(tok.stripped)) {
      const expectedForm = strippedMap.get(tok.stripped);
      return {
        detected: true,
        present: true,
        exactAccentMatch: false,
        missingAccent: tok.exact !== expectedForm,
        matchedForm: tok.exact,
        matchedText: tok.surface,
        expectedForm,
        isInflected: tok.stripped !== strippedLemma,
      };
    }
  }

  return {
    detected: false,
    present: false,
    exactAccentMatch: false,
    missingAccent: false,
    matchedForm: null,
    matchedText: null,
    expectedForm: lemma,
    isInflected: false,
  };
}

/**
 * Produces linguistically accurate grammatical usage hints by normalized POS.
 */
export function buildTargetWordHint(entry = {}) {
  const lemma = normalizeFrenchApostrophes(entry.word || entry.french || '').toLowerCase();
  const pos = normalizeFrenchPartOfSpeech(lemma, entry.partOfSpeech);

  if (pos === 'interjection') {
    return 'Invariable greeting or exclamation — use directly in dialogue or narration';
  }
  if (pos === 'verb') {
    return 'Conjugate in the prompt’s target tense (present, passé composé, etc.)';
  }
  if (pos === 'adjective') {
    return 'Match gender (m/f) and number (sg/pl) with the noun it describes';
  }
  if (pos === 'adverb') {
    return 'Invariable adverb — place naturally beside a verb, adjective, or clause';
  }
  if (pos === 'preposition' || pos === 'conjunction') {
    return 'Invariable connector — link clauses or phrases naturally';
  }

  // Nouns
  if (INVARIABLE_NOUNS_ENDED_S_X_Z.has(lemma) || /[sxz]$/.test(lemma)) {
    const art = entry.gender === 'feminine' ? 'la/une' : entry.gender === 'masculine' ? 'le/un' : 'le/la';
    return `Invariable ending (-s/-x/-z); pair with the right article (${art} ${lemma})`;
  }
  if (MASS_UNCOUNTABLE_NOUNS.has(lemma)) {
    return `Usually uncountable/singular; pair with partitive or definite article (du/de la/l'${lemma})`;
  }
  if (entry.irregularPlural) {
    return `Singular (${lemma}) or irregular plural (${entry.irregularPlural})`;
  }
  const forms = generateAcceptedFrenchForms({ ...entry, word: lemma, partOfSpeech: 'noun' });
  const plural = forms.find((f) => f !== lemma);
  if (plural) {
    return `Use in appropriate number (singular: ${lemma} or plural: ${plural})`;
  }
  return 'Use accurately with appropriate article in sentence context';
}

/**
 * Conditional helper copy shown beside Target Vocabulary.
 * Never mentions conjugation when zero target words are verbs.
 */
export function getAcceptedFormsBannerText(targetWords = []) {
  if (!Array.isArray(targetWords) || targetWords.length === 0) {
    return 'Natural French usage accepted';
  }
  let hasVerb = false;
  let hasInflectableNonVerb = false;
  for (const w of targetWords) {
    const pos = normalizeFrenchPartOfSpeech(w.word || w.french || '', w.partOfSpeech);
    if (pos === 'verb') hasVerb = true;
    else if (pos === 'noun' || pos === 'adjective') hasInflectableNonVerb = true;
  }

  if (hasVerb && hasInflectableNonVerb) {
    return 'Inflected and conjugated forms accepted';
  }
  if (hasVerb) {
    return 'Conjugated verb forms accepted';
  }
  if (hasInflectableNonVerb) {
    return 'Singular, plural, and agreement forms accepted';
  }
  return 'Natural contextual usage accepted';
}
