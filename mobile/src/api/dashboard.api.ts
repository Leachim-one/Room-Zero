import { apiRequest } from './auth.api';

export type ChecklistItemKey = 'bodyweight' | 'chess' | 'biology';

export interface DashboardAppState {
  currentDay?: number;
  streak?: number;
  todayLog?: {
    date?: string;
    closed?: boolean;
    csQuota?: number;
    csQuotaMet?: boolean;
    topicsCompleted?: string[];
    checklist?: Record<string, boolean>;
  };
  [key: string]: unknown;
}

export interface CrucibleIndexData {
  score: number;
  band: 'underloaded' | 'balanced' | 'high' | 'overload' | string;
  bandLabel: string;
  advice: string;
  recoveryGuardrailActive?: boolean;
  recoveryReasons?: string[];
  trend?: {
    direction?: 'up' | 'down' | 'steady';
    deltaPts?: number;
  };
}

export interface TodaysWhyData {
  enabled: boolean;
  showTextInApp?: boolean;
  whys: Array<{
    _id?: string;
    id?: string;
    key?: string;
    title?: string;
    text: string;
  }>;
}

export interface TreasuryOverviewSnapshot {
  todayKey?: string;
  savingsPolicy?: {
    defaultCurrency?: 'NGN' | 'XOF';
  };
  categories?: Array<Record<string, unknown>>;
  parserRules?: Array<Record<string, unknown>>;
  metrics?: {
    month?: {
      totalIncome?: number;
      totalExpense?: number;
      totalInvested?: number;
      totalSaved?: number;
      unallocated?: number;
    };
  };
}

export function fetchAppState() {
  return apiRequest<{ state: DashboardAppState }>('/state');
}

export function fetchCrucibleIndex() {
  return apiRequest<CrucibleIndexData>('/state/crucible-index');
}

export function fetchProgressSummary() {
  return apiRequest<Record<string, unknown>>('/progress/summary');
}

export function fetchTodaysWhy() {
  return apiRequest<TodaysWhyData>('/motivation/why');
}

export function sendMotivationTelegram() {
  return apiRequest('/motivation/send', {
    method: 'POST',
    body: { trigger: 'button' },
  });
}

export function toggleDayChecklist(
  item: ChecklistItemKey,
  completed: boolean,
  idempotencyKey?: string
) {
  return apiRequest<{ dayLog: DashboardAppState['todayLog'] }>('/day/checklist', {
    method: 'PATCH',
    body: { item, completed },
    idempotencyKey,
  });
}

export function closeCrucibleDay() {
  return apiRequest('/day/close', { method: 'POST' });
}

export function fetchTreasuryMonthlySnapshot() {
  return apiRequest<TreasuryOverviewSnapshot>('/treasury/overview?period=month');
}

export function createQuickTreasuryTransaction(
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
  },
  idempotencyKey?: string
) {
  return apiRequest('/treasury/transactions', {
    method: 'POST',
    body: payload,
    idempotencyKey,
  });
}
