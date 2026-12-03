/**
 * Pure, framework-free Treasury Entry & Nigerian Bank Alert Parser.
 * Identical logic mirrored on client & server with zero Node/Express dependencies.
 *
 * TYPE RESOLUTION ORDER (enforced in `parseEntry`):
 *  1. Explicit prefix / keyword (`+` amount prefix -> income; "income"/"salary"/etc. -> income;
 *     "invest"/"shares"/"tbill"/etc. -> investment; "save"/"savings"/"vault" -> savings;
 *     "transfer" -> transfer)
 *  2. Selected type button (`context.selectedType` when `context.userSelectedType === true`)
 *  3. Learned mapping (`context.learnedRules` keyed strictly on `normalizeNoteKey`, never amount)
 *  4. Default `'expense'` (via keyword dictionary, user history, live category name, or safe fallback)
 *
 * CONFLICT RULE:
 *  When `context.userSelectedType === true` and `selectedType` conflicts with an explicit prefix/keyword,
 *  the explicit prefix/keyword wins by default and a `conflict` object is returned so the UI can show
 *  the conflict in the preview chip with a one-tap override (`context.overrideConflict = true`).
 */

export const PARSER_KINDS = Object.freeze([
  'expense',
  'income',
  'investment',
  'savings',
  'transfer',
]);

export const TYPE_RESOLUTION_ORDER = Object.freeze([
  'prefix',
  'selected',
  'learned',
  'default',
]);

export const FOR_WHOM_OPTIONS = Object.freeze([
  { value: '', label: 'None' },
  { value: 'myself', label: 'Myself' },
  { value: 'girlfriend', label: 'Girlfriend' },
  { value: 'family', label: 'Family' },
  { value: 'others', label: 'Others' },
]);

export const DEFAULT_SEED_CATEGORY_MAP = Object.freeze({
  'Food and drink': { kind: 'expense', recipient: 'me', forWhom: '' },
  Transport: { kind: 'expense', recipient: 'me', forWhom: '' },
  'Data and airtime': { kind: 'expense', recipient: 'me', forWhom: '' },
  Bills: { kind: 'expense', recipient: 'responsibilities', forWhom: 'family' },
  Responsibilities: { kind: 'expense', recipient: 'responsibilities', forWhom: 'family' },
  Personal: { kind: 'expense', recipient: 'me', forWhom: 'myself' },
  'Good deeds': { kind: 'expense', recipient: 'others', forWhom: 'others' },
  'Others and gifts': { kind: 'expense', recipient: 'others', forWhom: 'others' },
  Learning: { kind: 'expense', recipient: 'me', forWhom: '' },
  Income: { kind: 'income', recipient: 'me', forWhom: '' },
  Salary: { kind: 'income', recipient: 'me', forWhom: '' },
  Freelance: { kind: 'income', recipient: 'me', forWhom: '' },
  Gift: { kind: 'income', recipient: 'me', forWhom: '' },
  Gain: { kind: 'income', recipient: 'me', forWhom: '' },
  Other: { kind: 'income', recipient: 'me', forWhom: '' },
  Investments: { kind: 'investment', recipient: 'me', forWhom: '' },
  Savings: { kind: 'savings', recipient: 'me', forWhom: '' },
  Transfer: { kind: 'transfer', recipient: 'me', forWhom: '' },
});

export function forWhomToRecipient(forWhom = '', categoryName = '') {
  const fw = String(forWhom || '').trim().toLowerCase();
  if (fw === 'girlfriend') return 'girlfriend';
  if (fw === 'family') return 'responsibilities';
  if (fw === 'others') return 'others';
  if (fw === 'myself') return 'me';

  const cat = String(categoryName || '').trim().toLowerCase();
  if (cat === 'girlfriend') return 'girlfriend';
  if (cat === 'responsibilities' || cat === 'bills') return 'responsibilities';
  if (cat === 'good deeds' || cat === 'others and gifts') return 'others';
  return 'me';
}

export const DEFAULT_KEYWORD_DICTIONARY = [
  {
    kind: 'income',
    category: 'Income',
    forWhom: '',
    explicitMarker: true,
    patterns: [
      /\b(income|salary|salaries|paycheck|earned|earning|wage|wages|allowance|stipend|upkeep|freelance|commission|payout|payroll|retainer|client\s+(?:paid|payment)|deposit\s+from|got\s+paid|received|credit(?:ed)?|inflow|dividend|profit|gain|refund|cashback|bonus|salaire|revenu)\b/i,
    ],
    categoryFor: (n) =>
      /\b(salary|wage|payroll|retainer|stipend)\b/i.test(n)
        ? 'Salary'
        : /\b(meta\s+ads?|ad\s+client|video\s+ad|client\s+paid|freelance|gig|fiverr|upwork|commission)\b/i.test(n)
        ? 'Freelance'
        : /\b(gain|dividend|profit|refund|cashback|interest|bonus)\b/i.test(n)
        ? 'Gain'
        : /\b(gift)\b/i.test(n)
        ? 'Gift'
        : 'Income',
    subcategoryFor: (n) =>
      /\b(meta\s+ads?|ad\s+client|video\s+ad|client\s+paid|retainer)\b/i.test(n)
        ? 'Meta Ads'
        : /\b(salary|wage|payroll)\b/i.test(n)
        ? 'Salary'
        : /\b(freelance|gig|fiverr|upwork|commission)\b/i.test(n)
        ? 'Freelance'
        : /\b(allowance|stipend)\b/i.test(n)
        ? 'Allowance'
        : 'Other',
  },
  {
    kind: 'investment',
    category: 'Investments',
    forWhom: '',
    explicitMarker: true,
    patterns: [
      /\b(inv|invest|invested|investing|investment|investments|bought\s+shares|shares|stocks?|etf|etfs|mmf|money\s+market|treasury\s+bills?|t-?bills?|fgn\s+bonds?|bonds?|cowrywise\s+(?:invest|mutual)|risevest|bamboo|trove|portfolio|equity|equities|crypto|bitcoin|btc|investissement)\b/i,
    ],
    subcategoryFor: (n) =>
      /\b(mmf|money\s+market|cowrywise)\b/i.test(n)
        ? 'Money market fund'
        : /\b(t-?bills?|treasury\s+bills?)\b/i.test(n)
        ? 'Treasury bills'
        : /\b(bonds?)\b/i.test(n)
        ? 'FGN bonds'
        : 'Equities / ETF',
  },
  {
    kind: 'savings',
    category: 'Savings',
    forWhom: '',
    explicitMarker: true,
    patterns: [
      /\b(save|saved|saving|savings|vault|safelock|piggybank|piggyvest|emergency\s+fund|rainy\s+day|stash|put\s+aside|put\s+away|reserve|set\s+aside|epargne)\b/i,
    ],
    subcategoryFor: () => 'Emergency fund',
  },
  {
    kind: 'transfer',
    category: 'Transfer',
    forWhom: '',
    explicitMarker: true,
    patterns: [/\b(internal\s+transfer|account\s+transfer|moved\s+to\s+(?:bank|wallet|cash)|transfer\s+between)\b/i],
    subcategoryFor: () => 'Internal move',
  },
  {
    kind: 'expense',
    category: 'Good deeds',
    forWhom: 'others',
    patterns: [
      /\b(good\s+deed|good\s+deeds|charity|tithe|offering|church|mosque|zakat|alms|sadaka|sadaqah|beggar|orphan|donation|donated|helpful|giveaway|helped\s+(?:someone|a\s+stranger|neighbour|neighbor)|offrande|charite|gave\s+\d+\s+(?:offering|charity|alms)|offering)\b/i,
    ],
    subcategoryFor: (n) =>
      /\b(church|tithe|offering|mosque|zakat|offrande)\b/i.test(n) ? 'Church / giving' : 'Charity',
  },
  {
    kind: 'expense',
    category: 'Data and airtime',
    forWhom: '',
    patterns: [
      /\b(data|airtime|mtn|airtel|glo|9mobile|etisalat|mifi|wifi|wi-fi|internet|recharge|sub|subscription|spectranet|starlink|megabyte|gigabyte|gb|mb|credit\s+card\s+topup|top\s*up)\b/i,
    ],
    subcategoryFor: (n) => (/\b(airtime|recharge|top\s*up)\b/i.test(n) ? 'Airtime' : 'Data bundle'),
  },
  {
    kind: 'expense',
    category: 'Transport',
    forWhom: '',
    patterns: [
      /\b(taxi|cab|bolt|uber|indrive|keke|napep|danfo|brt|bus|bike|okada|zem|zemidjan|fuel|petrol|diesel|transport|tfare|t-fare|fare|commute|trip|flight|train|toll|moto|voiture|essence)\b/i,
    ],
    subcategoryFor: (n) =>
      /\b(fuel|petrol|diesel|essence)\b/i.test(n)
        ? 'Fuel'
        : /\b(bolt|uber|indrive|taxi|cab)\b/i.test(n)
        ? 'Ride-hailing'
        : 'Public transit',
  },
  {
    kind: 'expense',
    category: 'Food and drink',
    forWhom: '',
    patterns: [
      /\b(food|lunch|breakfast|dinner|supper|brunch|meal|meals|eat|ate|rice|shawarma|sharwama|suya|amala|ewa|bread|pie|pastry|drink|drinks|water|soda|coke|fanta|malt|juice|coffee|tea|grocer(?:y|ies)|supermarket|market|chowdeck|glovo|chicken\s+republic|kfc|eatery|restaurant|cafe|snack|snacks|dejeuner|repas|boisson|eau)\b/i,
    ],
    subcategoryFor: (n) =>
      /\b(grocer|supermarket|market)\b/i.test(n)
        ? 'Groceries'
        : /\b(drink|drinks|water|soda|coke|fanta|malt|juice|coffee|tea|boisson|eau)\b/i.test(n)
        ? 'Drinks & water'
        : /\b(snack|snacks)\b/i.test(n)
        ? 'Snacks'
        : 'Meals',
  },
  {
    kind: 'expense',
    category: 'Bills',
    forWhom: 'family',
    patterns: [
      /\b(nepa|phcn|ekedc|ikedc|light\s+bill|electricity|generator|water\s+bill|bills?|utilities|house\s+rent|rent|gas\s+refill|loyer)\b/i,
    ],
    subcategoryFor: (n) =>
      /\b(rent|loyer)\b/i.test(n)
        ? 'Rent'
        : /\b(nepa|phcn|ekedc|ikedc|light|electricity)\b/i.test(n)
        ? 'Electricity'
        : 'Utilities',
  },
  {
    kind: 'expense',
    category: 'Responsibilities',
    forWhom: 'family',
    patterns: [
      /\b(dad|father|mom|mum|mother|family|parents|sibling|brother|sister|fridge|stove|plates|medicine|hospital|clinic|drugs|school\s+fees|tuition|famille)\b/i,
    ],
    subcategoryFor: (n) =>
      /\b(dad|father)\b/i.test(n)
        ? 'Dad'
        : /\b(mom|mum|mother)\b/i.test(n)
        ? 'Mom'
        : 'Family',
  },
  {
    kind: 'expense',
    category: 'Personal',
    forWhom: 'myself',
    patterns: [
      /\b(perfume|cologne|attar|oil|barber|haircut|salon|clothes|shirt|trousers|shoes|sneakers|gym|creatine|whey|ice\s+cream|craving|cravings|treat|myself|self\s*care|ps5|spotify|netflix|game|soap|cream|lotion|grooming|parfum|coiffeur)\b/i,
    ],
    subcategoryFor: (n) =>
      /\b(perfume|cologne|attar|barber|haircut|salon|soap|cream|lotion|parfum|coiffeur)\b/i.test(n)
        ? 'Grooming & perfume'
        : /\b(clothes|shirt|trousers|shoes|sneakers)\b/i.test(n)
        ? 'Clothing'
        : 'Cravings & treats',
  },
  {
    kind: 'expense',
    category: 'Learning',
    forWhom: '',
    patterns: [/\b(book|books|course|courses|udemy|coursera|tuition|study|tutorial)\b/i],
    subcategoryFor: () => 'Books & courses',
  },
  {
    kind: 'expense',
    category: 'Others and gifts',
    forWhom: 'others',
    patterns: [
      /\b(gift|gifts|birthday|friend|friends|guy|guys|bro|boys|treat\s+for|lent|loaned|favour|favor|split\s+bill|cadeau|gf|girlfriend|babe|baby|bae|my\s+girl|date\s+night|her\s+hair|her\s+gift|for\s+her|partner|copine|anniversary|her\s+wig|wigs?)\b/i,
    ],
    subcategoryFor: (n) => (/\b(gift|gifts|birthday|cadeau|her)\b/i.test(n) ? 'Gifts' : 'Friends'),
  },
];

export function extractForWhomFromText(rawText = '') {
  const norm = normalizeText(rawText);
  if (!norm) return '';
  if (
    /\b(gf|girlfriend|babe|baby|bae|my\s+girl|date\s+night|her\s+hair|her\s+gift|for\s+her|partner|copine|her\s+wig)\b/i.test(
      norm
    )
  ) {
    return 'girlfriend';
  }
  if (/\b(dad|father|mom|mum|mother|family|parents?|sibling|brother|sister|famille)\b/i.test(norm)) {
    return 'family';
  }
  if (/\b(for\s+myself|myself|self\s*care|for\s+me)\b/i.test(norm)) {
    return 'myself';
  }
  if (/\b(friend|friends|bro|guys|stranger|neighbour|neighbor|charity|beggar)\b/i.test(norm)) {
    return 'others';
  }
  return '';
}

export function normalizeText(str = '') {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeNoteKey(str = '') {
  return normalizeText(str)
    .replace(/(?:ngn|xof|cfa|₦|\+|\$)/gi, ' ')
    .replace(/\b\d+(?:[.,\s]\d{3})*(?:\.\d{1,2})?\s*[km]?\b/gi, ' ')
    .replace(/\b(yesterday|today|hier|aujourd\s*hui|\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}[/-]20\d{2})\b/gi, ' ')
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function shiftDateKey(dateKey, deltaDays) {
  const m = String(dateKey || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) + deltaDays * 86400000);
  return dt.toISOString().slice(0, 10);
}

export function parseNumericAmount(rawStr = '') {
  const clean = String(rawStr || '')
    .replace(/[,\s]/g, '')
    .trim();
  const m = clean.match(/^(\d+(?:\.\d{1,2})?)([km])?$/i);
  if (!m) return null;
  let val = Number(m[1]);
  if (!Number.isFinite(val) || val <= 0) return null;
  const suffix = (m[2] || '').toLowerCase();
  if (suffix === 'k') val *= 1000;
  if (suffix === 'm') val *= 1000000;
  const minor = Math.round(val * 100);
  if (minor <= 0) return null;
  return minor / 100;
}

export function extractDateFromText(rawText = '', todayKey = null) {
  const raw = String(rawText || '').trim();
  const norm = normalizeText(raw);

  const iso = raw.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (iso) {
    return { date: iso[1], matchedDateSpan: iso[0] };
  }
  const dmy = raw.match(/\b(\d{1,2})[/-](\d{1,2})[/-](20\d{2})\b/);
  if (dmy) {
    const dd = String(Number(dmy[1])).padStart(2, '0');
    const mm = String(Number(dmy[2])).padStart(2, '0');
    if (Number(mm) >= 1 && Number(mm) <= 12 && Number(dd) >= 1 && Number(dd) <= 31) {
      return { date: `${dmy[3]}-${mm}-${dd}`, matchedDateSpan: dmy[0] };
    }
  }
  if (/\b(yesterday|hier)\b/i.test(norm) && todayKey) {
    return {
      date: shiftDateKey(todayKey, -1) || todayKey,
      matchedDateSpan: raw.match(/\b(yesterday|hier)\b/i)?.[0] || '',
    };
  }
  if (/\b(today|aujourd'?hui)\b/i.test(norm) && todayKey) {
    return {
      date: todayKey,
      matchedDateSpan: raw.match(/\b(today|aujourd'?hui)\b/i)?.[0] || '',
    };
  }
  return { date: todayKey || null, matchedDateSpan: '' };
}

export function extractAmountFromText(rawText = '') {
  const sanitizedForAmt = String(rawText || '')
    .replace(/\b20\d{2}-\d{2}-\d{2}\b/g, ' ')
    .replace(/\b\d{1,2}[/-]\d{1,2}[/-]20\d{2}\b/g, ' ')
    .replace(/\b\d+(?:\.\d+)?%/g, ' ');

  const amtRx =
    /(?:^|[\s:,(])([+])?\s*(?:ngn|xof|cfa|₦|\bn(?=\d))?\s*(\d{1,3}(?:,\d{3})+|\d{1,3}(?:\s\d{3})+|\d+)(?:(\.\d{1,2}))?\s*([km])?(?=\s|$|[.,!?;)\n])/gi;

  const matches = [];
  for (const m of sanitizedForAmt.matchAll(amtRx)) {
    const plusSign = Boolean(m[1]);
    const numericBody = `${m[2]}${m[3] || ''}${m[4] || ''}`;
    const parsed = parseNumericAmount(numericBody);
    if (parsed !== null) {
      matches.push({
        amount: parsed,
        amountMinor: Math.round(parsed * 100),
        hasPlusPrefix: plusSign,
        span: m[0],
      });
    }
  }

  if (matches.length === 0) return null;
  const preferred = matches.find((c) => c.amount >= 10) || matches[0];
  return preferred;
}

export function kindToDirection(kind = 'expense') {
  if (kind === 'income') return 'income';
  if (kind === 'investment' || kind === 'savings' || kind === 'transfer') return 'transfer';
  return 'expense';
}

function getEligibleCategories(categories = [], typeFilter = null) {
  return (categories || []).filter((c) => {
    if (c.archived || c.hiddenForNewEntries || c.legacy) return false;
    if (typeFilter && (c.defaultKind || 'expense') !== typeFilter) return false;
    return true;
  });
}

function defaultCategoryForType(type, categories = []) {
  const eligible = getEligibleCategories(categories, type);
  if (eligible.length > 0) return eligible[0].name;
  if (type === 'income') return 'Income';
  if (type === 'investment') return 'Investments';
  if (type === 'savings') return 'Savings';
  if (type === 'transfer') return 'Transfer';
  return 'Food and drink';
}

function buildAlternatives({
  primaryKind,
  primaryCategory,
  candidates = [],
  categories = [],
} = {}) {
  const seen = new Set();
  const out = [];
  const pushOpt = (kind, category, reason) => {
    const cleanCat = String(category || '').trim();
    if (!cleanCat) return;
    const key = `${kind}:${cleanCat.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ kind, category: cleanCat, reason });
  };

  for (const c of candidates) {
    if (out.length < 3) pushOpt(c.kind, c.category, c.reason || 'Suggested match');
  }
  if (primaryCategory) pushOpt(primaryKind || 'expense', primaryCategory, 'Best match');

  const fallbackDefaults = [
    { kind: 'expense', category: 'Food and drink', reason: 'Food & drinks' },
    { kind: 'expense', category: 'Transport', reason: 'Transport' },
    { kind: 'expense', category: 'Personal', reason: 'Personal spend' },
    { kind: 'expense', category: 'Responsibilities', reason: 'Family or bills' },
    { kind: 'income', category: 'Salary', reason: 'Money received' },
    { kind: 'investment', category: 'Investments', reason: 'Investment transfer' },
    { kind: 'savings', category: 'Savings', reason: 'Savings transfer' },
  ];
  const activePool = getEligibleCategories(categories);
  for (const fb of fallbackDefaults) {
    if (out.length >= 3) break;
    const validCat = activePool.find(
      (c) => normalizeText(c.name) === normalizeText(fb.category)
    );
    pushOpt(validCat?.defaultKind || fb.kind, validCat?.name || fb.category, fb.reason);
  }
  return out.slice(0, 3);
}

/**
 * Shared parser used by Web Smart Capture AND Telegram /finance bot.
 * Enforces deterministic type resolution priority:
 *   1) Explicit prefix (+ -> income) / explicit type keywords
 *   2) Selected type button (when userSelectedType === true)
 *   3) Learned mapping (keyed ONLY on normalized note text, never amount)
 *   4) Keyword dictionary / history / default 'expense'
 */
export function parseEntry(text = '', context = {}) {
  const raw = String(text || '').trim();
  if (!raw) return null;

  if (
    /^(how\s+much|what\s+did|total|summary|report|advice|help|show|list|compare|where\s+did)\b/i.test(
      raw
    ) ||
    raw.endsWith('?')
  ) {
    return null;
  }

  if (!context.skipBankAlertCheck && looksLikeBankAlert(raw)) {
    const alert = parseBankAlertText(raw, context);
    if (alert) return alert;
  }

  const todayKey = context.todayKey || null;
  const { date, matchedDateSpan } = extractDateFromText(raw, todayKey);
  const amtInfo = extractAmountFromText(raw);
  if (!amtInfo) return null;

  const categories = Array.isArray(context.categories) ? context.categories : [];
  const eligibleCats = getEligibleCategories(categories);
  const learnedRules = Array.isArray(context.learnedRules) ? context.learnedRules : [];
  const historyMap = context.historyMap || {};
  const customDict = Array.isArray(context.keywordDict) ? context.keywordDict : [];

  let cleanedNote = raw;
  if (amtInfo.span) cleanedNote = cleanedNote.replace(amtInfo.span, ' ');
  if (matchedDateSpan) cleanedNote = cleanedNote.replace(matchedDateSpan, ' ');
  cleanedNote = cleanedNote.replace(/\s+/g, ' ').trim();

  const normNote = normalizeNoteKey(cleanedNote || raw);
  const normRaw = normalizeText(raw);
  const inferredForWhom = extractForWhomFromText(`${cleanedNote} ${raw}`);

  // Gather keyword dictionary hits
  const activeDict = [...customDict, ...DEFAULT_KEYWORD_DICTIONARY];
  const explicitMatches = [];
  const dictMatches = [];

  for (const rule of activeDict) {
    const matched = rule.patterns.some((rx) => rx.test(normRaw) || rx.test(normNote));
    if (!matched) continue;
    const catName = rule.categoryFor ? rule.categoryFor(normRaw) : rule.category;
    const item = {
      kind: rule.kind,
      category: catName,
      forWhom: rule.forWhom || inferredForWhom || '',
      subcategory: rule.subcategoryFor ? rule.subcategoryFor(normRaw) : '',
      reason: rule.explicitMarker ? 'Explicit keyword' : 'Keyword match',
      explicitMarker: Boolean(rule.explicitMarker),
    };
    if (rule.explicitMarker) explicitMatches.push(item);
    else dictMatches.push(item);
  }

  // Priority 1 detection: explicit '+' prefix OR explicit type keyword
  let prefixType = null;
  let prefixTrigger = '';
  let prefixItem = null;

  if (amtInfo.hasPlusPrefix) {
    prefixType = 'income';
    prefixTrigger = '+ prefix';
    prefixItem = explicitMatches.find((m) => m.kind === 'income') || {
      kind: 'income',
      category: defaultCategoryForType('income', eligibleCats),
      forWhom: inferredForWhom,
      subcategory: 'Other',
      reason: 'Plus income prefix',
    };
  } else if (explicitMatches.length > 0) {
    prefixType = explicitMatches[0].kind;
    prefixTrigger = explicitMatches[0].reason;
    prefixItem = explicitMatches[0];
  }

  // Priority 2: Selected type button (when explicitly picked by user)
  const selectedType =
    context.userSelectedType && PARSER_KINDS.includes(context.selectedType)
      ? context.selectedType
      : null;

  // Priority 3: Learned rule match (keyed strictly on normalized note text without amounts)
  let learnedMatch = null;
  let bestRuleLen = 0;
  for (const rule of learnedRules) {
    const rk = normalizeNoteKey(rule.normalizedKeyword || rule.keyword || '');
    if (!rk || !normNote) continue;
    if (normNote === rk || normNote.includes(rk) || rk.includes(normNote) && normNote.length >= 3) {
      if (rk.length > bestRuleLen) {
        bestRuleLen = rk.length;
        learnedMatch = rule;
      }
    }
  }

  // Live category direct match (non-legacy only)
  const liveCatMatch = eligibleCats.find(
    (c) =>
      normNote &&
      (normalizeText(c.name) === normNote ||
        normalizeText(c.slug).replace(/_/g, ' ') === normNote ||
        normNote.includes(normalizeText(c.name)))
  );

  // Determine effective type following strict priority + conflict check
  let detectedBy = 'default';
  let chosen = null;
  let confidence = 0.35;
  let needsClarification = true;
  let conflict = null;
  const candidates = [];

  if (prefixType && selectedType && prefixType !== selectedType) {
    if (context.overrideConflict === true) {
      const catForSelected =
        selectedType === 'expense' && dictMatches[0]
          ? dictMatches[0].category
          : defaultCategoryForType(selectedType, eligibleCats);
      chosen = {
        kind: selectedType,
        category: catForSelected,
        forWhom: inferredForWhom || dictMatches[0]?.forWhom || '',
        subcategory: dictMatches[0]?.subcategory || '',
        reason: 'Manual type override',
      };
      detectedBy = 'selected';
      confidence = 0.95;
      needsClarification = false;
      conflict = {
        selectedType,
        prefixType,
        resolvedType: selectedType,
        trigger: prefixTrigger,
        overridden: true,
      };
    } else {
      chosen = prefixItem;
      detectedBy = 'prefix';
      confidence = 0.96;
      needsClarification = false;
      conflict = {
        selectedType,
        prefixType,
        resolvedType: prefixType,
        trigger: prefixTrigger,
        overridden: false,
      };
    }
  } else if (prefixType) {
    chosen = prefixItem;
    detectedBy = 'prefix';
    confidence = 0.95;
    needsClarification = false;
    candidates.push(...explicitMatches.slice(1), ...dictMatches);
  } else if (selectedType) {
    const matchedCat =
      (dictMatches[0] && dictMatches[0].kind === selectedType ? dictMatches[0].category : null) ||
      (learnedMatch && learnedMatch.kind === selectedType ? learnedMatch.category : null) ||
      (liveCatMatch && (liveCatMatch.defaultKind || 'expense') === selectedType ? liveCatMatch.name : null) ||
      defaultCategoryForType(selectedType, eligibleCats);
    chosen = {
      kind: selectedType,
      category: matchedCat,
      forWhom: learnedMatch?.forWhom || inferredForWhom || dictMatches[0]?.forWhom || '',
      subcategory: dictMatches[0]?.subcategory || '',
      reason: 'Selected type button',
    };
    detectedBy = 'selected';
    confidence = 0.92;
    needsClarification = false;
  } else if (learnedMatch) {
    // Learned mapping resolves category/forWhom/type on note text alone (never auto-saves)
    const activeLearnedCat = eligibleCats.find(
      (c) => normalizeText(c.name) === normalizeText(learnedMatch.category)
    );
    chosen = {
      kind: learnedMatch.kind || 'expense',
      category: activeLearnedCat ? activeLearnedCat.name : learnedMatch.category,
      forWhom: learnedMatch.forWhom || inferredForWhom || '',
      subcategory: '',
      reason: 'Learned mapping',
    };
    detectedBy = 'learned';
    confidence = 0.94;
    needsClarification = false;
  } else if (dictMatches.length > 0) {
    // Purpose category wins (e.g. "gf dinner 10000" -> Food and drink + forWhom=girlfriend)
    const primary = dictMatches[0];
    chosen = {
      ...primary,
      forWhom: inferredForWhom || primary.forWhom || '',
    };
    detectedBy = 'keyword';
    confidence = 0.9;
    needsClarification = false;
    candidates.push(...dictMatches.slice(1));
  } else if (normNote && historyMap[normNote]) {
    const hist = historyMap[normNote];
    chosen = {
      kind: hist.kind || 'expense',
      category: hist.category || defaultCategoryForType(hist.kind || 'expense', eligibleCats),
      forWhom: hist.forWhom || inferredForWhom || '',
      subcategory: '',
      reason: 'Past history match',
    };
    detectedBy = 'history';
    confidence = 0.86;
    needsClarification = false;
  } else if (liveCatMatch) {
    chosen = {
      kind: liveCatMatch.defaultKind || (liveCatMatch.direction === 'income' ? 'income' : 'expense'),
      category: liveCatMatch.name,
      forWhom: inferredForWhom || '',
      subcategory: '',
      reason: 'Matched category name',
    };
    detectedBy = 'keyword';
    confidence = 0.88;
    needsClarification = false;
  } else {
    chosen = {
      kind: 'expense',
      category: defaultCategoryForType('expense', eligibleCats),
      forWhom: inferredForWhom || '',
      subcategory: '',
      reason: 'Default expense',
    };
    detectedBy = 'default';
    confidence = 0.35;
    needsClarification = true;
  }

  // Reconcile chosen category against eligible active categories (never suggest legacy categories for new entries)
  const activeMatch = eligibleCats.find(
    (c) => normalizeText(c.name) === normalizeText(chosen.category)
  );
  const isLegacyName = /^(myself|girlfriend|food and transport)$/i.test(String(chosen.category || ''));
  const resolvedCategory = activeMatch
    ? activeMatch.name
    : isLegacyName || !chosen.category
    ? defaultCategoryForType(chosen.kind, eligibleCats)
    : chosen.category;

  const finalForWhom = chosen.forWhom || inferredForWhom || '';
  const finalRecipient = forWhomToRecipient(finalForWhom, resolvedCategory);

  const alternatives = buildAlternatives({
    primaryKind: chosen.kind,
    primaryCategory: resolvedCategory,
    candidates,
    categories,
  });

  return {
    amount: amtInfo.amount,
    amountMinor: amtInfo.amountMinor,
    type: chosen.kind,
    kind: chosen.kind,
    direction: kindToDirection(chosen.kind),
    category: resolvedCategory,
    subcategory: chosen.subcategory || '',
    forWhom: finalForWhom,
    recipient: finalRecipient,
    merchant: cleanedNote || resolvedCategory,
    note: cleanedNote || raw,
    rawText: raw,
    date,
    source: context.source || 'telegram',
    detectedBy,
    conflict,
    matchedRule: learnedMatch
      ? {
          id: learnedMatch.id || String(learnedMatch._id || ''),
          keyword: learnedMatch.keyword,
          kind: learnedMatch.kind,
          category: learnedMatch.category,
          forWhom: learnedMatch.forWhom || '',
        }
      : null,
    confidence,
    needsClarification,
    alternatives,
  };
}

export function inferCategoryAndRecipient(text = '', direction = 'expense', context = {}) {
  const synth = direction === 'income' ? `+100 ${text}` : `100 ${text}`;
  const res = parseEntry(synth, context);
  if (!res) {
    return {
      kind: direction === 'income' ? 'income' : 'expense',
      category: direction === 'income' ? 'Income' : 'Food and drink',
      subcategory: '',
      forWhom: '',
      recipient: 'me',
      confidence: 0.4,
      needsClarification: true,
    };
  }
  return {
    kind: res.kind,
    category: res.category,
    subcategory: res.subcategory,
    forWhom: res.forWhom || '',
    recipient: res.recipient,
    confidence: res.confidence,
    needsClarification: res.needsClarification,
  };
}

export function looksLikeBankAlert(text = '') {
  const raw = String(text || '').trim();
  if (raw.length < 18) return false;
  const signals = [
    /\b(debit|credit|dr|cr)\b/i,
    /\b(acct|account|a\/c|bal|avail\s*bal|balance)\b/i,
    /\b(ngn|₦|\bn\d[\d,]*)/i,
    /\b(desc|narration|remarks|pos|nip|trf|transfer|gtbank|access|zenith|uba|firstbank|opay|palmpay|kuda|moniepoint|alat|wema|stanbic|fidelity)\b/i,
  ];
  const score = signals.reduce((acc, rx) => acc + (rx.test(raw) ? 1 : 0), 0);
  return score >= 3;
}

export function parseBankAlertText(text = '', context = {}) {
  const raw = String(text || '')
    .replace(/\r\n/g, '\n')
    .trim();
  if (!raw || !looksLikeBankAlert(raw)) return null;

  let kind = 'expense';
  if (
    /\b(credit\s+alert|credited|cr\b|inflow|transfer\s+from|you\s+received|received\s+(?:ngn|₦|n)?\s*\d)/i.test(
      raw
    ) &&
    !/\b(debit\s+alert|debited|\bdr\b)\b/i.test(raw)
  ) {
    kind = 'income';
  }

  let amount = null;
  const labelledAmt = raw.match(
    /(?:amt|amount|debit|credit|dr|cr|transfer(?:red)?|sent|received)\s*[:\-]?\s*(?:ngn|₦|n)?\s*(\d[\d,]*(?:\.\d{1,2})?\s*[km]?)/i
  );
  if (labelledAmt) {
    amount = parseNumericAmount(labelledAmt[1]);
  }

  if (!amount) {
    const strippedBal = raw.replace(
      /(?:avail(?:able)?\s*)?bal(?:ance)?\s*[:\-]?\s*(?:ngn|₦|n)?\s*[\d,]+(?:\.\d{1,2})?/gi,
      ''
    );
    const currMatch = strippedBal.match(/(?:ngn|₦|\bN)\s*(\d[\d,]*(?:\.\d{1,2})?\s*[km]?)/i);
    if (currMatch) {
      amount = parseNumericAmount(currMatch[1]);
    }
  }

  if (!amount) return null;

  let merchant = '';
  const descMatch = raw.match(
    /(?:desc(?:ription)?|narration|remarks?|merchant|to|from|at|pos\s*@?)\s*[:\-]\s*([^\n|;]{2,90})/i
  );
  if (descMatch) {
    merchant = descMatch[1].replace(/\s+/g, ' ').trim();
  } else {
    const trfMatch = raw.match(/(?:transfer\s+(?:to|from)|pos\s+purchase\s+at)\s+([a-z0-9 &.'\-/]{2,60})/i);
    if (trfMatch) {
      merchant = trfMatch[1].replace(/\s+/g, ' ').trim();
    }
  }

  const { date } = extractDateFromText(raw, context.todayKey || null);
  const hintParsed = parseEntry(`${kind === 'income' ? '+' : ''}100 ${merchant} ${raw}`, {
    ...context,
    todayKey: date,
    skipBankAlertCheck: true,
  });

  const resolvedKind = kind === 'income' ? 'income' : hintParsed?.kind || 'expense';
  const resolvedCat =
    resolvedKind === 'income' ? 'Income' : hintParsed?.category || 'Food and drink';
  const confidence = merchant ? hintParsed?.confidence || 0.85 : 0.45;
  const needsClarification = !merchant || Boolean(hintParsed?.needsClarification);

  return {
    amount,
    amountMinor: Math.round(amount * 100),
    type: resolvedKind,
    kind: resolvedKind,
    direction: kindToDirection(resolvedKind),
    category: resolvedCat,
    subcategory: hintParsed?.subcategory || '',
    forWhom: hintParsed?.forWhom || '',
    recipient: hintParsed?.recipient || 'me',
    merchant: merchant || (resolvedKind === 'income' ? 'Bank credit alert' : 'Bank debit alert'),
    note: merchant ? `Bank alert: ${merchant}` : 'Parsed from bank alert',
    rawText: raw,
    date,
    source: 'parsed',
    detectedBy: 'keyword',
    conflict: null,
    confidence,
    needsClarification,
    alternatives: buildAlternatives({
      primaryKind: resolvedKind,
      primaryCategory: resolvedCat,
      categories: context.categories || [],
    }),
  };
}

export function parseFinanceEntryText(text = '', context = {}) {
  return parseEntry(text, { ...context, source: 'telegram' });
}

export function matchCategoryFromReply(replyText = '', categories = []) {
  const lower = normalizeText(replyText);
  if (!lower) return null;

  const eligible = getEligibleCategories(categories);
  const pool = eligible.length > 0 ? eligible : categories;

  for (const cat of pool) {
    const name = normalizeText(cat.name || '');
    const slug = normalizeText(cat.slug || '');
    if (lower === name || lower === slug || (name && (name.includes(lower) || lower.includes(name)))) {
      const kind = cat.defaultKind || (cat.direction === 'income' ? 'income' : 'expense');
      return {
        kind,
        category: cat.name,
        recipient: cat.defaultRecipient || 'me',
        direction: kindToDirection(kind),
      };
    }
  }

  for (const cat of pool) {
    const tokens = normalizeText(cat.name || '')
      .split(/\s+/)
      .filter((t) => t.length >= 3 && !['and', 'the', 'for'].includes(t));
    if (tokens.some((tok) => new RegExp(`\\b${tok}\\b`, 'i').test(lower))) {
      const kind = cat.defaultKind || (cat.direction === 'income' ? 'income' : 'expense');
      return {
        kind,
        category: cat.name,
        recipient: cat.defaultRecipient || 'me',
        direction: kindToDirection(kind),
      };
    }
  }

  const stripped = lower
    .replace(/^(how\s+much|what\s+did|where\s+did)(\s+i)?(\s+spend)?(\s+on)?/i, '')
    .replace(/\?+$/, '')
    .trim();
  if (stripped) {
    const probed = parseEntry(`100 ${stripped}`, { categories, skipBankAlertCheck: true });
    if (probed && !probed.needsClarification) {
      return {
        kind: probed.kind || 'expense',
        category: probed.category,
        forWhom: probed.forWhom || '',
        recipient: probed.recipient || 'me',
        direction: probed.direction || 'expense',
      };
    }
  }

  return null;
}
