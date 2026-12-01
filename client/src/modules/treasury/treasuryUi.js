import {
  User,
  Heart,
  Utensils,
  Car,
  ArrowDownLeft,
  TrendingUp,
  HandHeart,
  Wifi,
  Home,
  PiggyBank,
  Gift,
  BookOpen,
  Tag,
  ArrowUpRight,
} from 'lucide-react';
import { shiftDateKey } from './treasuryParser';

export const TREASURY_UPDATED_EVENT = 'rz:treasury-updated';

export const KIND_META = {
  expense: {
    key: 'expense',
    label: 'Expense',
    shortLabel: 'Spent',
    icon: ArrowUpRight,
    badgeClass:
      'border-[var(--danger-border)] bg-[var(--danger-tint)] text-[var(--danger-text)]',
    chipActiveClass:
      'border-[var(--accent)] bg-[var(--accent-tint)] text-[var(--accent-text)]',
    amountClass: 'text-[var(--text-primary)]',
    sign: '-',
  },
  income: {
    key: 'income',
    label: 'Income',
    shortLabel: 'Earned',
    icon: ArrowDownLeft,
    badgeClass:
      'border-[var(--success-border)] bg-[var(--success-soft)] text-[var(--success)]',
    chipActiveClass:
      'border-[var(--success-border)] bg-[var(--success-soft)] text-[var(--success)]',
    amountClass: 'text-[var(--success)]',
    sign: '+',
  },
  investment: {
    key: 'investment',
    label: 'Investment',
    shortLabel: 'Invested',
    icon: TrendingUp,
    badgeClass:
      'border-blue-500/40 bg-blue-500/10 text-blue-600 dark:text-blue-400',
    chipActiveClass:
      'border-blue-500/50 bg-blue-500/15 text-blue-600 dark:text-blue-400',
    amountClass: 'text-blue-600 dark:text-blue-400',
    sign: '',
  },
  savings: {
    key: 'savings',
    label: 'Savings',
    shortLabel: 'Saved',
    icon: PiggyBank,
    badgeClass:
      'border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
    chipActiveClass:
      'border-emerald-500/50 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
    amountClass: 'text-emerald-600 dark:text-emerald-400',
    sign: '',
  },
};

export const CATEGORY_ICON_MAP = {
  user: User,
  heart: Heart,
  utensils: Utensils,
  car: Car,
  'arrow-down-left': ArrowDownLeft,
  'trending-up': TrendingUp,
  'hand-heart': HandHeart,
  wifi: Wifi,
  home: Home,
  'piggy-bank': PiggyBank,
  gift: Gift,
  'book-open': BookOpen,
  tag: Tag,
};

export function getCategoryIcon(iconKey, categoryName = '') {
  if (iconKey && CATEGORY_ICON_MAP[iconKey]) return CATEGORY_ICON_MAP[iconKey];
  const low = String(categoryName || '').toLowerCase();
  if (low.includes('girlfriend')) return Heart;
  if (low.includes('food')) return Utensils;
  if (low.includes('transport')) return Car;
  if (low.includes('income')) return ArrowDownLeft;
  if (low.includes('invest')) return TrendingUp;
  if (low.includes('good')) return HandHeart;
  if (low.includes('data') || low.includes('airtime')) return Wifi;
  if (low.includes('responsib')) return Home;
  if (low.includes('saving')) return PiggyBank;
  if (low.includes('myself')) return User;
  if (low.includes('learning')) return BookOpen;
  if (low.includes('gift') || low.includes('other')) return Gift;
  return Tag;
}

export function fmtMoney(amount, currency = 'NGN') {
  const n = Number(amount || 0);
  const safe = Number.isFinite(n) ? n : 0;
  const hasKobo = Math.abs(Math.round(safe * 100) % 100) > 0;
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: hasKobo ? 2 : 0,
    maximumFractionDigits: hasKobo ? 2 : 0,
  }).format(Math.abs(safe));
  const prefix = currency === 'XOF' ? 'XOF ' : '₦';
  return safe < 0 ? `-${prefix}${formatted}` : `${prefix}${formatted}`;
}

export function resolveDatePresetRange(preset, todayKey = '2026-12-01') {
  const y = Number(todayKey.slice(0, 4));
  const m = Number(todayKey.slice(5, 7));
  if (preset === 'today') return { from: todayKey, to: todayKey };
  if (preset === 'yesterday') {
    const yKey = shiftDateKey(todayKey, -1) || todayKey;
    return { from: yKey, to: yKey };
  }
  if (preset === 'last7') {
    return { from: shiftDateKey(todayKey, -6) || todayKey, to: todayKey };
  }
  if (preset === 'last30') {
    return { from: shiftDateKey(todayKey, -29) || todayKey, to: todayKey };
  }
  if (preset === 'thisMonth') {
    return { from: `${todayKey.slice(0, 7)}-01`, to: todayKey };
  }
  if (preset === 'lastMonth') {
    const firstPrev = new Date(Date.UTC(y, m - 2, 1));
    const lastPrev = new Date(Date.UTC(y, m - 1, 0));
    return {
      from: firstPrev.toISOString().slice(0, 10),
      to: lastPrev.toISOString().slice(0, 10),
    };
  }
  return { from: '', to: '' };
}
