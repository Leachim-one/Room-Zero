import { apiRequest } from './auth.api';

export type TreasuryPeriod = 'today' | 'week' | 'month' | 'all';

export interface TreasuryMetricsSlice {
  totalIncome?: number;
  totalExpense?: number;
  totalInvested?: number;
  totalSaved?: number;
  unallocated?: number;
  leftToUse?: number;
  budgetStatuses?: Array<{
    id?: string;
    category: string;
    period?: 'weekly' | 'monthly';
    limit: number;
    spent: number;
    pct?: number;
    status?: 'on_track' | 'near_limit' | 'over_limit';
  }>;
  expenseCategories?: Array<{
    name: string;
    amount: number;
    pct?: number;
  }>;
  ratioFlags?: {
    setAsidePctOfIncome?: number;
    setAsideExceedsIncome?: boolean;
  };
}

export interface TreasuryGoalItem {
  id?: string;
  _id?: string;
  name: string;
  kind?: 'savings' | 'family' | 'emergency' | 'investment';
  target: number;
  current: number;
  pct?: number;
  status?: 'active' | 'done';
  note?: string;
}

export interface TreasuryAdviceCard {
  id?: string;
  title: string;
  body?: string;
  detail?: string;
  tone?: string;
}

export interface TreasuryOverviewResponse {
  todayKey?: string;
  period?: TreasuryPeriod;
  categories?: Array<Record<string, unknown>>;
  budgets?: Array<Record<string, unknown>>;
  goals?: TreasuryGoalItem[];
  parserRules?: Array<Record<string, unknown>>;
  metrics?: {
    today?: TreasuryMetricsSlice;
    week?: TreasuryMetricsSlice;
    month?: TreasuryMetricsSlice;
    period?: TreasuryMetricsSlice;
  };
  investments?: {
    total?: number;
    monthTotal?: number;
  };
  savingsPolicy?: {
    defaultCurrency?: 'NGN' | 'XOF';
    maskedTelegramAmounts?: boolean;
    neverSendToAi?: boolean;
    savingsRatePct?: number;
  };
  reviewSummary?: {
    totalFlagged?: number;
  };
  liveAdvice?: TreasuryAdviceCard[];
}

export interface TreasuryTransactionItem {
  id?: string;
  _id?: string;
  amount: number;
  currency: 'NGN' | 'XOF' | string;
  date: string;
  direction: 'expense' | 'income' | 'transfer';
  kind: string;
  category: string;
  subcategory?: string;
  forWhom?: string;
  recipient?: string;
  note?: string;
}

export interface TreasuryTransactionListResponse {
  transactions: TreasuryTransactionItem[];
  total?: number;
  page?: number;
  pages?: number;
}

export function fetchTreasuryOverview(period: TreasuryPeriod = 'month') {
  return apiRequest<TreasuryOverviewResponse>(`/treasury/overview?period=${period}`);
}

export function fetchTreasuryTransactions(params: {
  q?: string;
  kind?: string;
  category?: string;
  sort?: 'newest' | 'oldest' | 'amount_desc' | 'amount_asc';
  page?: number;
  limit?: number;
}) {
  const qs = new URLSearchParams();
  if (params.q?.trim()) qs.set('q', params.q.trim());
  if (params.kind && params.kind !== 'all') qs.set('kind', params.kind);
  if (params.category && params.category !== 'all') qs.set('category', params.category);
  qs.set('sort', params.sort || 'newest');
  qs.set('page', String(params.page || 1));
  qs.set('limit', String(params.limit || 25));
  return apiRequest<TreasuryTransactionListResponse>(`/treasury/transactions?${qs.toString()}`);
}

export function createTreasuryTx(
  payload: {
    amount: number;
    currency: 'NGN' | 'XOF';
    date: string;
    direction: 'expense' | 'income' | 'transfer';
    kind: string;
    category: string;
    subcategory?: string;
    forWhom?: string;
    recipient?: string;
    note?: string;
    learnMapping?: boolean;
    learnKeyword?: string;
  },
  idempotencyKey?: string
) {
  return apiRequest<{ transaction: TreasuryTransactionItem }>('/treasury/transactions', {
    method: 'POST',
    body: payload,
    idempotencyKey,
  });
}

export function deleteTreasuryTx(id: string) {
  return apiRequest(`/treasury/transactions/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function upsertTreasuryBudget(payload: {
  category: string;
  period?: 'weekly' | 'monthly';
  limit: number;
  envelopeMode?: boolean;
  waitRule24h?: boolean;
}) {
  return apiRequest('/treasury/budgets', {
    method: 'PUT',
    body: payload,
  });
}

export function createTreasuryGoal(
  payload: {
    name: string;
    kind?: 'savings' | 'family' | 'emergency' | 'investment';
    target: number;
    current?: number;
    note?: string;
  },
  idempotencyKey?: string
) {
  return apiRequest('/treasury/goals', {
    method: 'POST',
    body: payload,
    idempotencyKey,
  });
}

export function contributeTreasuryGoal(
  goalId: string,
  payload: { amount: number; date?: string; note?: string },
  idempotencyKey?: string
) {
  return apiRequest(`/treasury/goals/${encodeURIComponent(goalId)}/contributions`, {
    method: 'POST',
    body: payload,
    idempotencyKey,
  });
}

export function updateTreasuryPolicy(payload: {
  maskedTelegramAmounts?: boolean;
  neverSendToAi?: boolean;
  defaultCurrency?: 'NGN' | 'XOF';
  savingsRatePct?: number;
}) {
  return apiRequest('/treasury/policy', {
    method: 'PUT',
    body: payload,
  });
}

export function generateTreasuryReview(kind: 'nightly_summary' | 'weekly_review' = 'weekly_review') {
  return apiRequest<{ review: { title?: string; text?: string } }>('/treasury/reviews', {
    method: 'POST',
    body: { kind },
  });
}

export function fetchTreasuryReviewEntries() {
  return apiRequest<{ summary?: { totalFlagged?: number } }>('/treasury/review-entries');
}
