/**
 * Pure, framework-free Treasury Expense & Nigerian Bank Alert Parser.
 * Designed with zero Node/Express dependencies so the exact same module can be reused
 * inside a future Android Capacitor app (with explicit user SMS permission) later.
 */

const CATEGORY_RULES = [
  {
    category: 'Data and airtime',
    recipient: 'me',
    direction: 'expense',
    keywords: [
      /\b(data|airtime|mtn|airtel|glo|9mobile|etisalat|mifi|wifi|wi-fi|internet|recharge|sub|subscription|spectranet|starlink)\b/i,
    ],
    subcategoryFor: (t) => (/\b(airtime|recharge)\b/i.test(t) ? 'Airtime' : 'Data bundle'),
  },
  {
    category: 'Girlfriend',
    recipient: 'girlfriend',
    direction: 'expense',
    keywords: [
      /\b(gf|girlfriend|babe|baby|bae|my\s+girl|date\s+night|her\s+hair|her\s+gift|for\s+her)\b/i,
    ],
    subcategoryFor: (t) =>
      /\b(dinner|lunch|food|eat|date|cinema|movie)\b/i.test(t)
        ? 'Dinner & dates'
        : /\b(gift|perfume|bag|flower|hair|cake)\b/i.test(t)
        ? 'Gifts'
        : 'Support',
  },
  {
    category: 'Responsibilities',
    recipient: 'responsibilities',
    direction: 'expense',
    keywords: [
      /\b(dad|father|mom|mum|mother|family|parents|sibling|brother|sister|nepa|phcn|ekedc|ikedc|light\s+bill|electricity|house\s+rent|rent|gas\s+refill|fridge|stove|plates|medicine|hospital|clinic|drugs|school\s+fees)\b/i,
    ],
    subcategoryFor: (t) =>
      /\b(dad|father)\b/i.test(t)
        ? 'Dad'
        : /\b(mom|mum|mother)\b/i.test(t)
        ? 'Mom'
        : /\b(rent|nepa|light|electricity|gas|house|fridge|stove|plates)\b/i.test(t)
        ? 'House & bills'
        : 'Family',
  },
  {
    category: 'Good deeds',
    recipient: 'others',
    direction: 'expense',
    keywords: [
      /\b(charity|tithe|offering|church|mosque|zakat|alms|beggar|orphan|good\s+deed|help(?:ed)?\s+(?:someone|a\s+stranger|neighbour)|donation|donated)\b/i,
    ],
    subcategoryFor: (t) =>
      /\b(church|tithe|offering|mosque|zakat)\b/i.test(t) ? 'Church / giving' : 'Charity',
  },
  {
    category: 'Investment',
    recipient: 'me',
    direction: 'expense',
    keywords: [
      /\b(invest|invested|investment|mmf|money\s+market|treasury\s+bill|t-?bill|fgn\s+bond|cowrywise|piggyvest\s+invest|risevest|bamboo|trove|stocks?|etf|shares)\b/i,
    ],
    subcategoryFor: (t) =>
      /\b(mmf|money\s+market|cowrywise)\b/i.test(t)
        ? 'Money market fund'
        : /\b(t-?bill|treasury\s+bill)\b/i.test(t)
        ? 'Treasury bills'
        : /\b(bond)\b/i.test(t)
        ? 'FGN bonds'
        : 'Equities / ETF',
  },
  {
    category: 'Savings',
    recipient: 'me',
    direction: 'expense',
    keywords: [
      /\b(save|saved|saving|savings|vault|safelock|piggybank|emergency\s+fund|stash|put\s+aside)\b/i,
    ],
    subcategoryFor: () => 'Emergency fund',
  },
  {
    category: 'Learning',
    recipient: 'me',
    direction: 'expense',
    keywords: [
      /\b(book|books|course|udemy|coursera|tutorial|domain|hosting|vercel|openai|capcut|chatgpt|claude|gemini|software|tool|notebook|textbook)\b/i,
    ],
    subcategoryFor: (t) =>
      /\b(book|textbook)\b/i.test(t)
        ? 'Books'
        : /\b(course|udemy|coursera)\b/i.test(t)
        ? 'Courses'
        : 'Tools & software',
  },
  {
    category: 'Food and transport',
    recipient: 'me',
    direction: 'expense',
    keywords: [
      /\b(food|lunch|breakfast|dinner|meal|rice|shawarma|suya|amala|ewa|bread|grocer(?:y|ies)|supermarket|market|chowdeck|glovo|chicken\s+republic|kfc|bolt|uber|indrive|keke|danfo|bus|bike|okada|fuel|petrol|transport|tfare|t-fare|fare|commute|brt)\b/i,
    ],
    subcategoryFor: (t) =>
      /\b(bolt|uber|indrive|keke|danfo|bus|bike|okada|transport|tfare|t-fare|fare|commute|brt)\b/i.test(t)
        ? 'Transport'
        : /\b(fuel|petrol)\b/i.test(t)
        ? 'Fuel'
        : /\b(grocer|supermarket|market)\b/i.test(t)
        ? 'Groceries'
        : 'Food',
  },
  {
    category: 'Others and gifts',
    recipient: 'others',
    direction: 'expense',
    keywords: [
      /\b(gift|gifts|birthday|friend|friends|guy|guys|bro|boys|treat\s+for|lent|loaned|favour|favor|split\s+bill)\b/i,
    ],
    subcategoryFor: (t) => (/\b(gift|birthday)\b/i.test(t) ? 'Gifts' : 'Friends'),
  },
  {
    category: 'Myself',
    recipient: 'me',
    direction: 'expense',
    keywords: [
      /\b(perfume|cologne|attar|oil|barber|haircut|salon|clothes|shirt|shoes|sneakers|gym|creatine|whey|snack|ice\s+cream|craving|cravings|treat|myself|self|game|ps5|spotify|netflix|soap|cream|lotion)\b/i,
    ],
    subcategoryFor: (t) =>
      /\b(perfume|cologne|attar|barber|haircut|salon|soap|cream|lotion)\b/i.test(t)
        ? 'Grooming & perfume'
        : /\b(clothes|shirt|shoes|sneakers)\b/i.test(t)
        ? 'Clothing'
        : 'Cravings & treats',
  },
];

const INCOME_PATTERNS = [
  { regex: /\b(allowance|pocket\s+money|stipend|upkeep)\b/i, subcategory: 'Allowance' },
  { regex: /\b(meta\s+ads?|ad\s+client|video\s+ad|deposit\s+from|client\s+paid)\b/i, subcategory: 'Meta Ads' },
  { regex: /\b(freelance|gig|fiverr|upwork|project\s+pay|salary|wages|bonus|commission)\b/i, subcategory: 'Freelance' },
  { regex: /\b(received|got\s+paid|income|earned|credit(?:ed)?|inflow|salary|refund)\b/i, subcategory: 'Other' },
];

export function parseNumericAmount(rawStr = '') {
  const clean = String(rawStr || '')
    .replace(/,/g, '')
    .trim();
  const m = clean.match(/^(\d+(?:\.\d{1,2})?)\s*([km])?$/i);
  if (!m) return null;
  let val = Number(m[1]);
  if (!Number.isFinite(val) || val <= 0) return null;
  const suffix = (m[2] || '').toLowerCase();
  if (suffix === 'k') val *= 1000;
  if (suffix === 'm') val *= 1000000;
  return Math.round(val * 100) / 100;
}

export function inferCategoryAndRecipient(text = '', direction = 'expense') {
  const raw = String(text || '').trim();
  if (direction === 'income') {
    for (const p of INCOME_PATTERNS) {
      if (p.regex.test(raw)) {
        return {
          category: 'Income',
          subcategory: p.subcategory,
          recipient: 'me',
          confidence: 0.92,
          needsClarification: false,
        };
      }
    }
    return {
      category: 'Income',
      subcategory: 'Other',
      recipient: 'me',
      confidence: 0.85,
      needsClarification: false,
    };
  }

  for (const rule of CATEGORY_RULES) {
    if (rule.keywords.some((rx) => rx.test(raw))) {
      return {
        category: rule.category,
        subcategory: rule.subcategoryFor ? rule.subcategoryFor(raw) : '',
        recipient: rule.recipient,
        confidence: 0.92,
        needsClarification: false,
      };
    }
  }

  return {
    category: 'Myself',
    subcategory: '',
    recipient: 'me',
    confidence: 0.4,
    needsClarification: true,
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
 * Reusable in future Android mobile app SMS reader with explicit user permission.
 */
export function parseBankAlertText(text = '') {
  const raw = String(text || '')
    .replace(/\r\n/g, '\n')
    .trim();
  if (!raw) return null;

  // Direction detection
  let direction = 'expense';
  if (
    /\b(credit\s+alert|credited|cr\b|inflow|transfer\s+from|you\s+received|received\s+(?:ngn|₦|n)?\s*\d)/i.test(
      raw
    ) &&
    !/\b(debit\s+alert|debited|\bdr\b)\b/i.test(raw)
  ) {
    direction = 'income';
  } else if (/\b(debit|debited|\bdr\b|outflow|pos|purchase|withdrawal|transfer\s+to|sent)\b/i.test(raw)) {
    direction = 'expense';
  }

  // Extract transaction amount (prefer labelled Amt/Amount or currency-prefixed number NOT preceded by Bal)
  let amount = null;
  const labelledAmt = raw.match(
    /(?:amt|amount|debit|credit|dr|cr|transfer(?:red)?|sent|received)\s*[:\-]?\s*(?:ngn|₦|n)?\s*(\d[\d,]*(?:\.\d{1,2})?\s*[km]?)/i
  );
  if (labelledAmt) {
    amount = parseNumericAmount(labelledAmt[1]);
  }

  if (!amount) {
    // Find currency amounts excluding balance lines
    const strippedBal = raw.replace(/(?:avail(?:able)?\s*)?bal(?:ance)?\s*[:\-]?\s*(?:ngn|₦|n)?\s*[\d,]+(?:\.\d{1,2})?/gi, '');
    const currMatch = strippedBal.match(/(?:ngn|₦|\bN)\s*(\d[\d,]*(?:\.\d{1,2})?\s*[km]?)/i);
    if (currMatch) {
      amount = parseNumericAmount(currMatch[1]);
    }
  }

  if (!amount) return null;

  // Extract merchant / narration / description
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

  // Extract optional date (YYYY-MM-DD or DD/MM/YYYY or DD-MM-YYYY)
  let date = null;
  const isoDate = raw.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (isoDate) {
    date = isoDate[1];
  } else {
    const dmy = raw.match(/\b(\d{1,2})[/-](\d{1,2})[/-](20\d{2})\b/);
    if (dmy) {
      const dd = String(Number(dmy[1])).padStart(2, '0');
      const mm = String(Number(dmy[2])).padStart(2, '0');
      if (Number(mm) >= 1 && Number(mm) <= 12 && Number(dd) >= 1 && Number(dd) <= 31) {
        date = `${dmy[3]}-${mm}-${dd}`;
      }
    }
  }

  const hintText = `${merchant} ${raw}`;
  const inferred = inferCategoryAndRecipient(hintText, direction);

  return {
    amount,
    direction,
    category: inferred.category,
    subcategory: inferred.subcategory,
    recipient: inferred.recipient,
    merchant: merchant || (direction === 'income' ? 'Bank credit alert' : 'Bank debit alert'),
    note: merchant ? `Bank alert: ${merchant}` : 'Parsed from bank alert',
    date,
    source: 'parsed',
    confidence: merchant ? inferred.confidence : Math.min(inferred.confidence, 0.55),
    needsClarification: inferred.needsClarification,
  };
}

/**
 * Parses short natural-language Telegram or quick-add entries like:
 * - "bought data 2000"
 * - "gf dinner 8500"
 * - "sent mom 15k"
 * - "allowance 50000"
 * - "spent 4500" (flags needsClarification = true)
 */
export function parseFinanceEntryText(text = '') {
  const raw = String(text || '').trim();
  if (!raw) return null;

  // If it looks like a bank alert, delegate to the alert parser first
  if (looksLikeBankAlert(raw)) {
    const parsedAlert = parseBankAlertText(raw);
    if (parsedAlert) return parsedAlert;
  }

  // Reject pure questions (so "how much did I spend on data this month?" isn't logged as an expense)
  if (
    /^(how\s+much|what\s+did|total|summary|report|advice|help|show|list|compare|where\s+did)\b/i.test(
      raw
    ) ||
    raw.endsWith('?')
  ) {
    return null;
  }

  // Extract amount token (supports 2000, 8,500, 15k, 2.5k, ₦5000, NGN 8500)
  const amountRegex = /(?:^|[\s:₦])(?:ngn|₦|n)?\s*(\d[\d,]*(?:\.\d{1,2})?\s*[km]?)(?=\s|$|[.,!])/gi;
  const matches = [...raw.matchAll(amountRegex)];
  let amount = null;
  let matchedSpan = '';

  for (const m of matches) {
    const candidate = parseNumericAmount(m[1]);
    // Avoid picking tiny standalone day/ordinal numbers like "2" if a larger money amount exists
    if (candidate && candidate >= 10) {
      amount = candidate;
      matchedSpan = m[0];
      break;
    }
  }
  if (!amount && matches.length > 0) {
    amount = parseNumericAmount(matches[0][1]);
    matchedSpan = matches[0][0];
  }
  if (!amount) return null;

  // Determine direction
  const isIncome = INCOME_PATTERNS.some((p) => p.regex.test(raw));
  const direction = isIncome ? 'income' : 'expense';

  const inferred = inferCategoryAndRecipient(raw, direction);

  // Clean description note (remove leading filler verbs if helpful, keep readable)
  const cleanNote = raw
    .replace(matchedSpan, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return {
    amount,
    direction,
    category: inferred.category,
    subcategory: inferred.subcategory,
    recipient: inferred.recipient,
    merchant: cleanNote || inferred.category,
    note: raw,
    date: null,
    source: 'telegram',
    confidence: inferred.confidence,
    needsClarification: inferred.needsClarification,
  };
}

/**
 * Matches a short user reply to a valid Treasury category (for follow-up clarification).
 */
export function matchCategoryFromReply(replyText = '', categories = []) {
  const lower = String(replyText || '').trim().toLowerCase();
  if (!lower) return null;

  // Exact or substring match against user's configured categories
  for (const cat of categories) {
    const name = String(cat.name || '').toLowerCase();
    const slug = String(cat.slug || '').toLowerCase();
    if (lower === name || lower === slug || name.includes(lower) || lower.includes(name)) {
      return {
        category: cat.name,
        recipient: cat.defaultRecipient || 'me',
        direction: cat.direction === 'income' ? 'income' : 'expense',
      };
    }
  }

  // Fallback keyword inference
  const isIncome = INCOME_PATTERNS.some((p) => p.regex.test(lower));
  const inferred = inferCategoryAndRecipient(lower, isIncome ? 'income' : 'expense');
  if (!inferred.needsClarification || isIncome) {
    return {
      category: inferred.category,
      recipient: inferred.recipient,
      direction: isIncome ? 'income' : 'expense',
    };
  }
  return null;
}
