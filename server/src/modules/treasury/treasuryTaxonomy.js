/**
 * Single Source of Truth for Treasury Taxonomy:
 * - Transaction types (flows)
 * - Categories per type (stored in DB, editable by user)
 * - Optional for_whom tags (separate from purpose categories)
 * - Legacy category metadata (hidden for new entries, auto-archived when empty)
 */

export const TREASURY_TYPES = Object.freeze([
  'expense',
  'income',
  'investment',
  'savings',
  'transfer',
]);

export const TYPE_META_LIST = Object.freeze([
  { id: 'expense', label: 'Expense', direction: 'expense' },
  { id: 'income', label: 'Income', direction: 'income' },
  { id: 'investment', label: 'Investment', direction: 'transfer' },
  { id: 'savings', label: 'Savings', direction: 'transfer' },
  { id: 'transfer', label: 'Transfer', direction: 'transfer' },
]);

export const FOR_WHOM_VALUES = Object.freeze([
  '',
  'myself',
  'girlfriend',
  'family',
  'others',
]);

export const FOR_WHOM_OPTIONS = Object.freeze([
  { value: '', label: 'None' },
  { value: 'myself', label: 'Myself' },
  { value: 'girlfriend', label: 'Girlfriend' },
  { value: 'family', label: 'Family' },
  { value: 'others', label: 'Others' },
]);

export const LEGACY_CATEGORY_SLUGS = Object.freeze([
  'myself',
  'girlfriend',
  'food_transport',
]);

export const LEGACY_CATEGORY_NAMES = Object.freeze([
  'Myself',
  'Girlfriend',
  'Food and transport',
]);

export const DEFAULT_TAXONOMY_CATEGORIES = Object.freeze([
  // Expense categories (purposes — people are tracked separately via forWhom)
  {
    slug: 'food_drink',
    name: 'Food and drink',
    direction: 'expense',
    defaultKind: 'expense',
    icon: 'utensils',
    color: '#EA580C',
    defaultRecipient: 'me',
    subcategories: ['Meals', 'Groceries', 'Drinks & water', 'Snacks'],
    legacy: false,
    hiddenForNewEntries: false,
    sortOrder: 1,
  },
  {
    slug: 'transport',
    name: 'Transport',
    direction: 'expense',
    defaultKind: 'expense',
    icon: 'car',
    color: '#0284C7',
    defaultRecipient: 'me',
    subcategories: ['Ride-hailing', 'Public transit', 'Fuel', 'Bike'],
    legacy: false,
    hiddenForNewEntries: false,
    sortOrder: 2,
  },
  {
    slug: 'data_airtime',
    name: 'Data and airtime',
    direction: 'expense',
    defaultKind: 'expense',
    icon: 'wifi',
    color: '#7C3AED',
    defaultRecipient: 'me',
    subcategories: ['Data bundle', 'Airtime', 'Wi-Fi / MiFi'],
    legacy: false,
    hiddenForNewEntries: false,
    sortOrder: 3,
  },
  {
    slug: 'bills',
    name: 'Bills',
    direction: 'expense',
    defaultKind: 'expense',
    icon: 'home',
    color: '#B45309',
    defaultRecipient: 'responsibilities',
    subcategories: ['Electricity', 'Rent', 'Utilities', 'Internet'],
    legacy: false,
    hiddenForNewEntries: false,
    sortOrder: 4,
  },
  {
    slug: 'responsibilities',
    name: 'Responsibilities',
    direction: 'expense',
    defaultKind: 'expense',
    icon: 'home',
    color: '#B45309',
    defaultRecipient: 'responsibilities',
    subcategories: ['Family', 'Dad', 'Mom', 'House & bills'],
    legacy: false,
    hiddenForNewEntries: false,
    sortOrder: 5,
  },
  {
    slug: 'personal',
    name: 'Personal',
    direction: 'expense',
    defaultKind: 'expense',
    icon: 'user',
    color: '#C2410C',
    defaultRecipient: 'me',
    subcategories: ['Grooming & perfume', 'Clothing', 'Cravings & treats', 'Health'],
    legacy: false,
    hiddenForNewEntries: false,
    sortOrder: 6,
  },
  {
    slug: 'good_deeds',
    name: 'Good deeds',
    direction: 'expense',
    defaultKind: 'expense',
    icon: 'hand-heart',
    color: '#0D9488',
    defaultRecipient: 'others',
    subcategories: ['Charity', 'Church / giving', 'Helping someone in need'],
    legacy: false,
    hiddenForNewEntries: false,
    sortOrder: 7,
  },
  {
    slug: 'others_gifts',
    name: 'Others and gifts',
    direction: 'expense',
    defaultKind: 'expense',
    icon: 'gift',
    color: '#6366F1',
    defaultRecipient: 'others',
    subcategories: ['Friends', 'Gifts', 'Favours', 'Celebrations'],
    legacy: false,
    hiddenForNewEntries: false,
    sortOrder: 8,
  },
  {
    slug: 'learning',
    name: 'Learning',
    direction: 'expense',
    defaultKind: 'expense',
    icon: 'book-open',
    color: '#4F46E5',
    defaultRecipient: 'me',
    subcategories: ['Books', 'Courses', 'Tools & software'],
    legacy: false,
    hiddenForNewEntries: false,
    sortOrder: 9,
  },

  // Income categories
  {
    slug: 'income',
    name: 'Income',
    direction: 'income',
    defaultKind: 'income',
    icon: 'arrow-down-left',
    color: '#15803D',
    defaultRecipient: 'me',
    subcategories: ['Salary', 'Meta Ads', 'Freelance', 'Allowance', 'Other'],
    legacy: false,
    hiddenForNewEntries: false,
    sortOrder: 10,
  },
  {
    slug: 'salary',
    name: 'Salary',
    direction: 'income',
    defaultKind: 'income',
    icon: 'arrow-down-left',
    color: '#15803D',
    defaultRecipient: 'me',
    subcategories: ['Monthly salary', 'Retainer', 'Stipend'],
    legacy: false,
    hiddenForNewEntries: false,
    sortOrder: 11,
  },
  {
    slug: 'freelance',
    name: 'Freelance',
    direction: 'income',
    defaultKind: 'income',
    icon: 'arrow-down-left',
    color: '#16A34A',
    defaultRecipient: 'me',
    subcategories: ['Meta Ads', 'Client project', 'Consulting'],
    legacy: false,
    hiddenForNewEntries: false,
    sortOrder: 12,
  },
  {
    slug: 'gift',
    name: 'Gift',
    direction: 'income',
    defaultKind: 'income',
    icon: 'gift',
    color: '#0D9488',
    defaultRecipient: 'me',
    subcategories: ['Family gift', 'Bonus gift'],
    legacy: false,
    hiddenForNewEntries: false,
    sortOrder: 13,
  },
  {
    slug: 'gain',
    name: 'Gain',
    direction: 'income',
    defaultKind: 'income',
    icon: 'trending-up',
    color: '#15803D',
    defaultRecipient: 'me',
    subcategories: ['Dividend', 'Interest', 'Money gain', 'Refund'],
    legacy: false,
    hiddenForNewEntries: false,
    sortOrder: 14,
  },
  {
    slug: 'other_income',
    name: 'Other',
    direction: 'income',
    defaultKind: 'income',
    icon: 'tag',
    color: '#64748B',
    defaultRecipient: 'me',
    subcategories: ['Miscellaneous inflow'],
    legacy: false,
    hiddenForNewEntries: false,
    sortOrder: 15,
  },

  // Investment, Savings, Transfer categories
  {
    slug: 'investments',
    name: 'Investments',
    direction: 'both',
    defaultKind: 'investment',
    icon: 'trending-up',
    color: '#2563EB',
    defaultRecipient: 'me',
    subcategories: ['Money market fund', 'Treasury bills', 'FGN bonds', 'Equities / ETF'],
    legacy: false,
    hiddenForNewEntries: false,
    sortOrder: 16,
  },
  {
    slug: 'savings',
    name: 'Savings',
    direction: 'both',
    defaultKind: 'savings',
    icon: 'piggy-bank',
    color: '#059669',
    defaultRecipient: 'me',
    subcategories: ['Emergency fund', 'Family car / house fund', 'Short-term reserve'],
    legacy: false,
    hiddenForNewEntries: false,
    sortOrder: 17,
  },
  {
    slug: 'transfer',
    name: 'Transfer',
    direction: 'both',
    defaultKind: 'transfer',
    icon: 'arrow-left-right',
    color: '#475569',
    defaultRecipient: 'me',
    subcategories: ['Account transfer', 'Internal move'],
    legacy: false,
    hiddenForNewEntries: false,
    sortOrder: 18,
  },

  // Legacy categories: hidden for new entries, existing entries show "legacy" badge, auto-archived once empty
  {
    slug: 'myself',
    name: 'Myself',
    direction: 'expense',
    defaultKind: 'expense',
    icon: 'user',
    color: '#C2410C',
    defaultRecipient: 'me',
    subcategories: ['Cravings & treats', 'Grooming & perfume', 'Clothing', 'Health'],
    legacy: true,
    hiddenForNewEntries: true,
    archived: false,
    sortOrder: 90,
  },
  {
    slug: 'girlfriend',
    name: 'Girlfriend',
    direction: 'expense',
    defaultKind: 'expense',
    icon: 'heart',
    color: '#DB2777',
    defaultRecipient: 'girlfriend',
    subcategories: ['Dinner & dates', 'Gifts', 'Support', 'Transport'],
    legacy: true,
    hiddenForNewEntries: true,
    archived: false,
    sortOrder: 91,
  },
  {
    slug: 'food_transport',
    name: 'Food and transport',
    direction: 'expense',
    defaultKind: 'expense',
    icon: 'utensils',
    color: '#D97706',
    defaultRecipient: 'me',
    subcategories: ['Food', 'Transport', 'Fuel', 'Groceries'],
    legacy: true,
    hiddenForNewEntries: true,
    archived: true,
    sortOrder: 92,
  },
]);

export function isLegacyCategory(cat = {}) {
  if (!cat) return false;
  if (cat.legacy) return true;
  const slug = String(cat.slug || '').trim().toLowerCase();
  const name = String(cat.name || '').trim().toLowerCase();
  return (
    LEGACY_CATEGORY_SLUGS.includes(slug) ||
    LEGACY_CATEGORY_NAMES.some((n) => n.toLowerCase() === name)
  );
}

export function normalizeForWhom(val = '') {
  const clean = String(val || '').trim().toLowerCase();
  if (clean === 'me') return 'myself';
  if (clean === 'responsibilities') return 'family';
  return FOR_WHOM_VALUES.includes(clean) ? clean : '';
}

export function mapForWhomToRecipient(forWhom = '', categoryName = '') {
  const fw = normalizeForWhom(forWhom);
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

export function mapRecipientToForWhom(recipient = '') {
  const r = String(recipient || '').trim().toLowerCase();
  if (r === 'girlfriend') return 'girlfriend';
  if (r === 'responsibilities') return 'family';
  if (r === 'others') return 'others';
  return '';
}

export function serializeTaxonomyCategory(c) {
  const legacy = isLegacyCategory(c);
  const hiddenForNewEntries =
    typeof c.hiddenForNewEntries === 'boolean' ? c.hiddenForNewEntries : legacy;
  return {
    id: String(c._id || c.id || ''),
    slug: c.slug,
    name: c.name,
    direction: c.direction || 'expense',
    defaultKind: c.defaultKind || 'expense',
    icon: c.icon || 'tag',
    color: c.color || '#C2410C',
    archived: Boolean(c.archived),
    legacy,
    hiddenForNewEntries,
    defaultRecipient: c.defaultRecipient || 'me',
    subcategories: Array.isArray(c.subcategories) ? c.subcategories : [],
    isDefault: c.isDefault !== false,
    sortOrder: Number(c.sortOrder || 0),
  };
}

/**
 * Builds the single unified taxonomy consumed by Web UI, Quick-Log, and Telegram buttons.
 */
export function buildUserTaxonomy(categoryDocs = []) {
  const serialized = (categoryDocs || [])
    .map(serializeTaxonomyCategory)
    .sort((a, b) => (a.sortOrder - b.sortOrder) || a.name.localeCompare(b.name));

  const categoriesByType = {};
  for (const type of TREASURY_TYPES) {
    categoriesByType[type] = serialized.filter(
      (c) => !c.archived && !c.hiddenForNewEntries && (c.defaultKind || 'expense') === type
    );
  }

  return {
    types: TYPE_META_LIST,
    forWhomOptions: FOR_WHOM_OPTIONS,
    legacySlugs: [...LEGACY_CATEGORY_SLUGS],
    categories: serialized,
    categoriesByType,
  };
}
