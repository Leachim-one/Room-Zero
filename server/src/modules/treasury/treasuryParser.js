/**
 * Pure, framework-free Treasury Entry & Nigerian Bank Alert Parser.
 * Identical logic mirrored on client & server with zero Node/Express dependencies.
 */

export const PARSER_KINDS = Object.freeze(['expense', 'income', 'investment', 'savings']);

export const DEFAULT_SEED_CATEGORY_MAP = Object.freeze({
  Myself: { kind: 'expense', recipient: 'me' },
  Girlfriend: { kind: 'expense', recipient: 'girlfriend' },
  'Food and drink': { kind: 'expense', recipient: 'me' },
  Transport: { kind: 'expense', recipient: 'me' },
  Income: { kind: 'income', recipient: 'me' },
  Investments: { kind: 'investment', recipient: 'me' },
  'Good deeds': { kind: 'expense', recipient: 'others' },
  'Data and airtime': { kind: 'expense', recipient: 'me' },
  Responsibilities: { kind: 'expense', recipient: 'responsibilities' },
  Savings: { kind: 'savings', recipient: 'me' },
});

export const DEFAULT_KEYWORD_DICTIONARY = [
  {
    kind: 'income',
    category: 'Income',
    recipient: 'me',
    explicitMarker: true,
    patterns: [
      /\b(income|salary|salaries|paycheck|earned|earning|wage|wages|allowance|stipend|upkeep|freelance|commission|payout|payroll|retainer|client\s+(?:paid|payment)|deposit\s+from|got\s+paid|received|credit(?:ed)?|inflow|dividend|profit|refund|cashback|bonus|salaire|revenu)\b/i,
    ],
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
    recipient: 'me',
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
    recipient: 'me',
    explicitMarker: true,
    patterns: [
      /\b(save|saved|saving|savings|vault|safelock|piggybank|piggyvest|emergency\s+fund|rainy\s+day|stash|put\s+aside|put\s+away|reserve|set\s+aside|epargne)\b/i,
    ],
    subcategoryFor: () => 'Emergency fund',
  },
  {
    kind: 'expense',
    category: 'Girlfriend',
    recipient: 'girlfriend',
    patterns: [
      /\b(gf|girlfriend|babe|baby|bae|my\s+girl|date\s+night|her\s+hair|her\s+gift|for\s+her|partner|copine|anniversary|her\s+wig|wigs?)\b/i,
    ],
    subcategoryFor: (n) =>
      /\b(dinner|lunch|food|eat|date|cinema|movie)\b/i.test(n)
        ? 'Dinner & dates'
        : /\b(gift|perfume|bag|flower|hair|cake)\b/i.test(n)
        ? 'Gifts'
        : 'Support',
  },
  {
    kind: 'expense',
    category: 'Good deeds',
    recipient: 'others',
    patterns: [
      /\b(good\s+deed|good\s+deeds|charity|tithe|offering|church|mosque|zakat|alms|sadaka|sadaqah|beggar|orphan|donation|donated|helpful|giveaway|helped\s+(?:someone|a\s+stranger|neighbour|neighbor)|offrande|charite|gave\s+\d+\s+(?:offering|charity|alms)|offering)\b/i,
    ],
    subcategoryFor: (n) =>
      /\b(church|tithe|offering|mosque|zakat|offrande)\b/i.test(n) ? 'Church / giving' : 'Charity',
  },
  {
    kind: 'expense',
    category: 'Data and airtime',
    recipient: 'me',
    patterns: [
      /\b(data|airtime|mtn|airtel|glo|9mobile|etisalat|mifi|wifi|wi-fi|internet|recharge|sub|subscription|spectranet|starlink|megabyte|gigabyte|gb|mb|credit\s+card\s+topup|top\s*up)\b/i,
    ],
    subcategoryFor: (n) => (/\b(airtime|recharge|top\s*up)\b/i.test(n) ? 'Airtime' : 'Data bundle'),
  },
  {
    kind: 'expense',
    category: 'Responsibilities',
    recipient: 'responsibilities',
    patterns: [
      /\b(dad|father|mom|mum|mother|family|parents|sibling|brother|sister|nepa|phcn|ekedc|ikedc|light\s+bill|electricity|generator|water\s+bill|bills?|utilities|house\s+rent|rent|gas\s+refill|fridge|stove|plates|medicine|hospital|clinic|drugs|school\s+fees|tuition|famille|loyer)\b/i,
    ],
    subcategoryFor: (n) =>
      /\b(dad|father)\b/i.test(n)
        ? 'Dad'
        : /\b(mom|mum|mother)\b/i.test(n)
        ? 'Mom'
        : /\b(rent|nepa|light|electricity|gas|bills?|utilities|loyer)\b/i.test(n)
        ? 'House & bills'
        : 'Family',
  },
  {
    kind: 'expense',
    category: 'Transport',
    recipient: 'me',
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
    recipient: 'me',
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
    category: 'Myself',
    recipient: 'me',
    patterns: [
      /\b(perfume|cologne|attar|oil|barber|haircut|salon|clothes|shirt|trousers|shoes|sneakers|gym|creatine|whey|ice\s+cream|craving|cravings|treat|myself|self\s*care|ps5|spotify|netflix|game|soap|cream|lotion|grooming|book|books|course|parfum|coiffeur)\b/i,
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
    category: 'Others and gifts',
    recipient: 'others',
    patterns: [
      /\b(gift|gifts|birthday|friend|friends|guy|guys|bro|boys|treat\s+for|lent|loaned|favour|favor|split\s+bill|cadeau)\b/i,
    ],
    subcategoryFor: (n) => (/\b(gift|gifts|birthday|cadeau)\b/i.test(n) ? 'Gifts' : 'Friends'),
  },
];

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
    .replace(/[^a-z0-9\s]/g, ' ')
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
  // Remove ISO / DMY date tokens before scanning numbers so '2026' or '12' isn't picked as amount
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
  // Prefer amounts >= 10 when standalone small integers like "2" appear alongside a real money value
  const preferred = matches.find((c) => c.amount >= 10) || matches[0];
  return preferred;
}

export function kindToDirection(kind = 'expense') {
  if (kind === 'income') return 'income';
  return 'expense';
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
    const key = `${kind}:${category.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ kind, category, reason });
  };

  for (const c of candidates) {
    if (out.length < 3) pushOpt(c.kind, c.category, c.reason || 'Suggested match');
  }
  if (primaryCategory) pushOpt(primaryKind || 'expense', primaryCategory, 'Best match');

  const fallbackDefaults = [
    { kind: 'expense', category: 'Myself', reason: 'Personal spend' },
    { kind: 'expense', category: 'Food and drink', reason: 'Food & drinks' },
    { kind: 'expense', category: 'Responsibilities', reason: 'Family or bills' },
    { kind: 'income', category: 'Income', reason: 'Money received' },
    { kind: 'investment', category: 'Investments', reason: 'Investment contribution' },
    { kind: 'savings', category: 'Savings', reason: 'Savings reserve' },
  ];
  for (const fb of fallbackDefaults) {
    if (out.length >= 3) break;
    const validCat = categories.find(
      (c) => !c.archived && normalizeText(c.name) === normalizeText(fb.category)
    );
    pushOpt(validCat?.defaultKind || fb.kind, validCat?.name || fb.category, fb.reason);
  }
  return out.slice(0, 3);
}

/**
 * Shared parser used by Web Quick Log AND Telegram /finance bot.
 * Priority:
 *  1) Explicit markers (+, income/salary/earned, inv/invest/shares, save/saving)
 *  2) User-learned parser rules (explicit corrections)
 *  3) Keyword dictionary (English + Nigerian/Pidgin + French + custom keywords)
 *  4) User history (most frequent kind+category for same normalized note)
 *  5) Low-confidence fallback returning top 3 alternatives (never guesses blindly)
 */
export function parseEntry(text = '', context = {}) {
  const raw = String(text || '').trim();
  if (!raw) return null;

  // Reject pure questions (so "how much did I spend on data this month?" is handled as a query)
  if (
    /^(how\s+much|what\s+did|total|summary|report|advice|help|show|list|compare|where\s+did)\b/i.test(
      raw
    ) ||
    raw.endsWith('?')
  ) {
    return null;
  }

  // Delegate Nigerian bank alerts automatically when detected cleanly
  if (!context.skipBankAlertCheck && looksLikeBankAlert(raw)) {
    const alert = parseBankAlertText(raw, context);
    if (alert) return alert;
  }

  const todayKey = context.todayKey || null;
  const { date, matchedDateSpan } = extractDateFromText(raw, todayKey);
  const amtInfo = extractAmountFromText(raw);
  if (!amtInfo) return null;

  const categories = Array.isArray(context.categories) ? context.categories : [];
  const learnedRules = Array.isArray(context.learnedRules) ? context.learnedRules : [];
  const historyMap = context.historyMap || {};
  const customDict = Array.isArray(context.keywordDict) ? context.keywordDict : [];

  let cleanedNote = raw;
  if (amtInfo.span) cleanedNote = cleanedNote.replace(amtInfo.span, ' ');
  if (matchedDateSpan) cleanedNote = cleanedNote.replace(matchedDateSpan, ' ');
  cleanedNote = cleanedNote.replace(/\s+/g, ' ').trim();

  const normNote = normalizeNoteKey(cleanedNote || raw);
  const normRaw = normalizeText(raw);

  const candidates = [];

  // 1) Explicit + marker for income
  let explicitKind = null;
  if (amtInfo.hasPlusPrefix) {
    explicitKind = 'income';
  }

  // 2) Check user learned rules first for exact/keyword overrides (except explicit inv/save override conflicts cleanly)
  let learnedMatch = null;
  let bestRuleLen = 0;
  for (const rule of learnedRules) {
    const rk = normalizeNoteKey(rule.normalizedKeyword || rule.keyword || '');
    if (!rk) continue;
    if (normNote === rk || normNote.includes(rk) || normRaw.includes(rk)) {
      if (rk.length > bestRuleLen) {
        bestRuleLen = rk.length;
        learnedMatch = rule;
      }
    }
  }

  // Check explicit markers & keyword dictionary
  const activeDict = [...customDict, ...DEFAULT_KEYWORD_DICTIONARY];
  const explicitMatches = [];
  const dictMatches = [];

  for (const rule of activeDict) {
    const matched = rule.patterns.some((rx) => rx.test(normRaw) || rx.test(normNote));
    if (!matched) continue;
    const item = {
      kind: explicitKind || rule.kind,
      category: explicitKind === 'income' ? 'Income' : rule.category,
      recipient: rule.recipient || 'me',
      subcategory: rule.subcategoryFor ? rule.subcategoryFor(normRaw) : '',
      reason: rule.explicitMarker ? 'Explicit keyword' : 'Keyword match',
      explicitMarker: Boolean(rule.explicitMarker),
    };
    if (rule.explicitMarker) explicitMatches.push(item);
    else dictMatches.push(item);
  }

  let chosen = null;
  let confidence = 0.35;
  let needsClarification = true;

  if (explicitKind === 'income' && !learnedMatch) {
    const inc = explicitMatches.find((m) => m.kind === 'income');
    chosen = inc || {
      kind: 'income',
      category: 'Income',
      recipient: 'me',
      subcategory: 'Other',
      reason: 'Plus income prefix',
    };
    confidence = 0.95;
    needsClarification = false;
  } else if (learnedMatch && (!explicitKind || learnedMatch.kind === explicitKind)) {
    const catMeta = DEFAULT_SEED_CATEGORY_MAP[learnedMatch.category];
    chosen = {
      kind: learnedMatch.kind,
      category: learnedMatch.category,
      recipient: catMeta?.recipient || 'me',
      subcategory: '',
      reason: 'Learned preference',
    };
    confidence = 0.94;
    needsClarification = false;
  } else if (explicitMatches.length > 0) {
    chosen = explicitMatches[0];
    confidence = 0.93;
    needsClarification = false;
    candidates.push(...explicitMatches.slice(1), ...dictMatches);
  } else if (dictMatches.length > 0) {
    chosen = dictMatches[0];
    confidence = 0.91;
    needsClarification = false;
    candidates.push(...dictMatches.slice(1));
  } else if (normNote && historyMap[normNote]) {
    const hist = historyMap[normNote];
    const catMeta = DEFAULT_SEED_CATEGORY_MAP[hist.category];
    chosen = {
      kind: hist.kind || 'expense',
      category: hist.category,
      recipient: hist.recipient || catMeta?.recipient || 'me',
      subcategory: '',
      reason: 'Past history match',
    };
    confidence = 0.86;
    needsClarification = false;
  } else {
    // Check direct category name match in user's live categories
    const liveCat = categories.find(
      (c) =>
        !c.archived &&
        normNote &&
        (normalizeText(c.name) === normNote ||
          normalizeText(c.slug).replace(/_/g, ' ') === normNote ||
          normNote.includes(normalizeText(c.name)))
    );
    if (liveCat) {
      chosen = {
        kind: liveCat.defaultKind || (liveCat.direction === 'income' ? 'income' : 'expense'),
        category: liveCat.name,
        recipient: liveCat.defaultRecipient || 'me',
        subcategory: '',
        reason: 'Matched category name',
      };
      confidence = 0.88;
      needsClarification = false;
    } else {
      chosen = {
        kind: explicitKind || 'expense',
        category: explicitKind === 'income' ? 'Income' : 'Myself',
        recipient: 'me',
        subcategory: '',
        reason: 'Low confidence',
      };
      confidence = 0.35;
      needsClarification = true;
    }
  }

  // Reconcile category name against user's configured active categories if exact match exists
  const activeMatch = categories.find(
    (c) => !c.archived && normalizeText(c.name) === normalizeText(chosen.category)
  );
  const resolvedCategory = activeMatch ? activeMatch.name : chosen.category;

  const alternatives = buildAlternatives({
    primaryKind: chosen.kind,
    primaryCategory: resolvedCategory,
    candidates,
    categories,
  });

  return {
    amount: amtInfo.amount,
    amountMinor: amtInfo.amountMinor,
    kind: chosen.kind,
    direction: kindToDirection(chosen.kind),
    category: resolvedCategory,
    subcategory: chosen.subcategory || '',
    recipient: chosen.recipient || 'me',
    merchant: cleanedNote || resolvedCategory,
    note: cleanedNote || raw,
    rawText: raw,
    date,
    source: context.source || 'telegram',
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
      category: direction === 'income' ? 'Income' : 'Myself',
      subcategory: '',
      recipient: 'me',
      confidence: 0.4,
      needsClarification: true,
    };
  }
  return {
    kind: res.kind,
    category: res.category,
    subcategory: res.subcategory,
    recipient: res.recipient,
    confidence: res.confidence,
    needsClarification: res.needsClarification,
  };
}

/**
 * Detects whether a pasted/forwarded message looks like a Nigerian bank alert (SMS or email).
 */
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

/**
 * Parses Nigerian bank SMS or forwarded email alerts cleanly into structured fields.
 */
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
    resolvedKind === 'income' ? 'Income' : hintParsed?.category || 'Myself';
  const confidence = merchant ? hintParsed?.confidence || 0.85 : 0.45;
  const needsClarification = !merchant || Boolean(hintParsed?.needsClarification);

  return {
    amount,
    amountMinor: Math.round(amount * 100),
    kind: resolvedKind,
    direction: kindToDirection(resolvedKind),
    category: resolvedCat,
    subcategory: hintParsed?.subcategory || '',
    recipient: hintParsed?.recipient || 'me',
    merchant: merchant || (resolvedKind === 'income' ? 'Bank credit alert' : 'Bank debit alert'),
    note: merchant ? `Bank alert: ${merchant}` : 'Parsed from bank alert',
    rawText: raw,
    date,
    source: 'parsed',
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

  for (const cat of categories) {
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

  // Match meaningful category name tokens (e.g. "data" -> "Data and airtime", "food" -> "Food and drink")
  for (const cat of categories) {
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

  // Fall back to shared keyword matching on a stripped subject phrase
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
        recipient: probed.recipient || 'me',
        direction: probed.direction || 'expense',
      };
    }
  }

  return null;
}
