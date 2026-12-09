import React, { useCallback, useEffect, useState } from 'react';
import {
  Wallet,
  PiggyBank,
  Sparkles,
  MessageSquare,
  Lock,
  Unlock,
  Eye,
  EyeOff,
  ArrowDownLeft,
  ArrowUpRight,
  TrendingUp,
  Scale,
  HelpCircle,
  AlertTriangle,
} from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import { biometrics, isNative, privacyScreen } from '../../platform';
import LedgerCaptureTab from './LedgerCaptureTab';
import BudgetsGoalsTab from './BudgetsGoalsTab';
import InsightsInvestmentsTab from './InsightsInvestmentsTab';
import TelegramPrivacyTab from './TelegramPrivacyTab';
import { TREASURY_UPDATED_EVENT, fmtMoney } from './treasuryUi';
import { Tabs, SwipeableTabArea } from '../../components/ui';

const TABS = [
  { id: 'ledger', label: 'Ledger & Capture', icon: Wallet, testId: 'treasury-tab-ledger' },
  { id: 'budgets', label: 'Budgets & Family Goals', icon: PiggyBank, testId: 'treasury-tab-budgets' },
  { id: 'advice', label: 'Insight & Investments', icon: Sparkles, testId: 'treasury-tab-advice' },
  { id: 'telegram', label: 'Telegram /finance & Privacy', icon: MessageSquare, testId: 'treasury-tab-telegram' },
];

export default function TreasuryPage() {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('ledger');
  const [period, setPeriod] = useState('month');
  const [openFormulaKey, setOpenFormulaKey] = useState(null);
  const [amountsHidden, setAmountsHidden] = useState(() => {
    try {
      return localStorage.getItem('rz_treasury_hide_amounts') === '1';
    } catch {
      return false;
    }
  });
  const [isLocked, setIsLocked] = useState(() => {
    try {
      return isNative() && localStorage.getItem('rz_treasury_bio_lock') !== 'false';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    void privacyScreen.enablePrivacyScreen();
    return () => {
      void privacyScreen.disablePrivacyScreen();
    };
  }, []);

  const handleToggleHideAmounts = () => {
    setAmountsHidden((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('rz_treasury_hide_amounts', next ? '1' : '0');
      } catch {
        // ignore storage failure
      }
      return next;
    });
  };

  const handleUnlockTreasury = async () => {
    const res = await biometrics.authenticate('Unlock Treasury & Private Finance');
    if (res?.success) {
      setIsLocked(false);
    } else {
      toast.error(res?.error || 'Biometric unlock failed.');
    }
  };

  const loadOverview = useCallback(async () => {
    try {
      const qs = new URLSearchParams({ period }).toString();
      const res = await api.get(`/treasury/overview?${qs}`);
      setData(res.data?.data || null);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not load Treasury.');
    } finally {
      setLoading(false);
    }
  }, [period]);

  useEffect(() => {
    loadOverview();
    const handler = () => loadOverview();
    window.addEventListener(TREASURY_UPDATED_EVENT, handler);
    return () => window.removeEventListener(TREASURY_UPDATED_EVENT, handler);
  }, [loadOverview]);

  if (loading || !data) {
    return (
      <div className="space-y-4" aria-busy="true">
        <div className="h-36 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] animate-pulse motion-reduce:animate-none" />
        <div className="h-12 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] animate-pulse motion-reduce:animate-none" />
        <div className="h-64 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] animate-pulse motion-reduce:animate-none" />
      </div>
    );
  }

  const m = data.metrics?.month || {};
  const deltas = data.momDeltas || {};
  const formulas = m.formulas || {
    earned: 'Earned = sum of income',
    spent: 'Spent = sum of expenses',
    invested: 'Invested = sum of investment transfers',
    saved: 'Saved = sum of transfers into Savings accounts',
    unallocated: 'Unallocated = Earned − Spent − Invested − Saved',
  };
  const ratioFlags = m.ratioFlags || {};
  const currency = data.savingsPolicy?.defaultCurrency || 'NGN';

  const formatDeltaText = (deltaObj) => {
    if (!deltaObj?.hasBaseline) return 'First month baseline';
    const d = Number(deltaObj.diff || 0);
    if (d === 0) return `Same as ${data.prevMonthLabel || 'last month'}`;
    const prefix = d > 0 ? '+' : '-';
    const pctPart =
      deltaObj.pct !== null && deltaObj.pct !== undefined
        ? ` (${deltaObj.pct > 0 ? `+${deltaObj.pct}` : deltaObj.pct}%)`
        : '';
    return `${prefix}${fmtMoney(Math.abs(d), currency)}${pctPart} vs prev`;
  };

  const unallocatedVal = m.unallocated ?? m.leftToUse ?? 0;

  const headerKpis = [
    {
      key: 'earned',
      label: 'Earned',
      val: fmtMoney(m.totalIncome || 0, currency),
      sign: m.totalIncome > 0 ? '+' : '',
      icon: ArrowDownLeft,
      tone: 'text-[var(--success)]',
      formula: formulas.earned,
      delta: formatDeltaText(deltas.earned),
      flagText: null,
    },
    {
      key: 'spent',
      label: 'Spent',
      val: fmtMoney(m.totalExpense || 0, currency),
      sign: m.totalExpense > 0 ? '-' : '',
      icon: ArrowUpRight,
      tone: 'text-[var(--text-primary)]',
      formula: formulas.spent,
      delta: formatDeltaText(deltas.spent),
      flagText: null,
    },
    {
      key: 'invested',
      label: 'Invested',
      val: fmtMoney(m.totalInvested || 0, currency),
      sign: '',
      icon: TrendingUp,
      tone: 'text-blue-600 dark:text-blue-400',
      formula: formulas.invested,
      delta: formatDeltaText(deltas.invested),
      flagText: ratioFlags.investedHigh
        ? `${ratioFlags.investedPctOfIncome ?? '>70'}% of income`
        : null,
    },
    {
      key: 'saved',
      label: 'Saved',
      val: fmtMoney(m.totalSaved || 0, currency),
      sign: '',
      icon: PiggyBank,
      tone: 'text-emerald-600 dark:text-emerald-400',
      formula: formulas.saved,
      delta: formatDeltaText(deltas.saved),
      flagText: ratioFlags.savedHigh
        ? `${ratioFlags.savedPctOfIncome ?? '>70'}% of income`
        : null,
    },
    {
      key: 'unallocated',
      label: 'Unallocated',
      val: fmtMoney(unallocatedVal, currency),
      sign: unallocatedVal > 0 ? '+' : '',
      icon: Scale,
      tone: unallocatedVal < 0 ? 'text-[var(--danger-text)]' : 'text-[var(--accent-text)]',
      formula: formulas.unallocated,
      delta: formatDeltaText(deltas.unallocated),
      flagText: ratioFlags.setAsideExceedsIncome ? 'Reserve > 100% of Earned' : null,
    },
  ];

  if (isLocked) {
    return (
      <div
        data-testid="treasury-lock-gate"
        className="max-w-md mx-auto my-8 rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-center space-y-4 shadow-[var(--shadow-sm)]"
      >
        <div className="w-12 h-12 rounded-2xl bg-[var(--accent-tint)] border border-[var(--accent-border)] text-[var(--accent-text)] flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <div className="space-y-1">
          <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
            Treasury Locked
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Your private balances and transaction ledger are protected.
          </p>
        </div>
        <button
          type="button"
          data-testid="treasury-unlock-btn"
          onClick={handleUnlockTreasury}
          className="w-full min-h-[48px] px-4 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <Unlock className="w-4 h-4" />
          <span>Unlock Treasury</span>
        </button>
      </div>
    );
  }

  return (
    <div data-testid="treasury-page" className="space-y-6 animate-fade-in motion-reduce:animate-none">
      {/* Header + Single Primary Month Snapshot */}
      <header className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 shadow-[var(--shadow-sm)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[var(--accent-text)]">
              <Wallet className="w-4 h-4 shrink-0" />
              <span>Treasury · Private Encrypted Finance</span>
              {data.monthLabel && (
                <span
                  data-testid="treasury-month-label"
                  className="px-2 py-0.5 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-primary)]"
                >
                  {data.monthLabel}
                </span>
              )}
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)] mt-1">
              Clear Numbers. Calm Control.
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="treasury-hide-toggle"
              onClick={handleToggleHideAmounts}
              aria-pressed={amountsHidden}
              className="min-h-[44px] px-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] hover:border-[var(--border-default)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              {amountsHidden ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
              <span>{amountsHidden ? 'Show' : 'Hide'}</span>
            </button>
            <button
              type="button"
              data-testid="treasury-lock-btn"
              onClick={() => setIsLocked(true)}
              className="min-h-[44px] px-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] hover:border-[var(--border-default)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Lock className="w-4 h-4" />
              <span>Lock</span>
            </button>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] border border-[var(--success-border)] bg-[var(--success-soft)] text-xs font-semibold text-[var(--success)]">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>{data.encryption?.algorithm || 'AES-256-GCM'} Encrypted</span>
            </span>
          </div>
        </div>

        <div data-testid="treasury-hero-metrics" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {headerKpis.map((k) => {
            const Icon = k.icon;
            const formulaOpen = openFormulaKey === k.key;
            return (
              <div
                key={k.key}
                data-testid={`hero-metric-${k.key}`}
                className="relative p-3 sm:p-3.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-1 min-w-0 box-border flex flex-col justify-between"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-secondary)] truncate">
                    <Icon className={`w-3.5 h-3.5 shrink-0 ${k.tone}`} />
                    <span className="truncate">{k.label}</span>
                  </span>
                  <button
                    type="button"
                    title={k.formula}
                    aria-label={`${k.label} formula: ${k.formula}`}
                    onClick={() => setOpenFormulaKey(formulaOpen ? null : k.key)}
                    className="p-1 -mr-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className={`text-base sm:text-lg font-bold font-mono tabular-nums text-right break-words ${k.tone}`}>
                  {amountsHidden ? '••••••' : `${k.sign}${k.val}`}
                </div>

                <div className="text-[11px] font-mono text-[var(--text-muted)] truncate text-right">
                  {k.delta}
                </div>

                {k.flagText && (
                  <div className="text-[11px] font-semibold text-[var(--warning)] inline-flex items-center justify-end gap-1">
                    <AlertTriangle className="w-3 h-3 shrink-0" />
                    <span className="truncate">{k.flagText}</span>
                  </div>
                )}

                {formulaOpen && (
                  <div
                    role="note"
                    data-testid={`formula-popover-${k.key}`}
                    className="mt-1 p-2 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-[11px] text-[var(--text-primary)] shadow-sm"
                  >
                    {k.formula}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {ratioFlags.unusual && (ratioFlags.warnings || []).length > 0 && (
          <div
            data-testid="treasury-ratio-warning"
            className="flex flex-wrap items-center gap-2 px-3 py-2 rounded-[10px] border border-[var(--warning-border)] bg-[var(--warning-soft)]/50 text-xs text-[var(--text-primary)]"
          >
            <AlertTriangle className="w-4 h-4 text-[var(--warning)] shrink-0" />
            <span>{ratioFlags.warnings.join(' · ')}</span>
          </div>
        )}
      </header>

      {/* Primary Area Navigation Tabs — Single Swipeable Sticky Strip */}
      <Tabs
        sticky
        items={TABS}
        activeId={activeTab}
        onChange={setActiveTab}
        ariaLabel="Treasury sections"
        overflowSheetTitle="Treasury Sections"
        moreTestId="treasury-tabs-more-btn"
      />

      <SwipeableTabArea
        tabs={TABS}
        activeId={activeTab}
        onChange={setActiveTab}
        className="min-w-0 max-w-full box-border"
      >
        {activeTab === 'ledger' && (
          <LedgerCaptureTab
            data={data}
            period={period}
            onPeriodChange={setPeriod}
            onRefreshOverview={loadOverview}
          />
        )}
        {activeTab === 'budgets' && (
          <BudgetsGoalsTab data={data} onRefresh={loadOverview} />
        )}
        {activeTab === 'advice' && <InsightsInvestmentsTab data={data} />}
        {activeTab === 'telegram' && (
          <TelegramPrivacyTab data={data} onRefresh={loadOverview} />
        )}
      </SwipeableTabArea>
    </div>
  );
}
