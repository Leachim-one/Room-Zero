import React, { useCallback, useEffect, useState } from 'react';
import { Wallet, PiggyBank, Sparkles, MessageSquare, Lock } from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import LedgerCaptureTab from './LedgerCaptureTab';
import BudgetsGoalsTab from './BudgetsGoalsTab';
import InsightsInvestmentsTab from './InsightsInvestmentsTab';
import TelegramPrivacyTab from './TelegramPrivacyTab';
import { TREASURY_UPDATED_EVENT, fmtMoney } from './treasuryUi';

const TABS = [
  { id: 'ledger', label: 'Ledger & Capture', icon: Wallet },
  { id: 'budgets', label: 'Budgets & Family Goals', icon: PiggyBank },
  { id: 'advice', label: 'Insight & Investments', icon: Sparkles },
  { id: 'telegram', label: 'Telegram /finance & Privacy', icon: MessageSquare },
];

export default function TreasuryPage() {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('ledger');
  const [period, setPeriod] = useState('month');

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
  const currency = data.savingsPolicy?.defaultCurrency || 'NGN';

  const headerKpis = [
    { label: 'Month Earned', val: fmtMoney(m.totalIncome || 0, currency), tone: 'text-[var(--success)]' },
    { label: 'Month Spent', val: fmtMoney(m.totalExpense || 0, currency), tone: 'text-[var(--text-primary)]' },
    { label: 'Month Invested', val: fmtMoney(m.totalInvested || 0, currency), tone: 'text-blue-600 dark:text-blue-400' },
    { label: 'Left to use', val: fmtMoney(m.leftToUse || 0, currency), tone: 'text-[var(--accent-text)]' },
  ];

  return (
    <div data-testid="treasury-page" className="space-y-6 animate-fade-in motion-reduce:animate-none">
      {/* Header + Primary Month Snapshot */}
      <header className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 shadow-[var(--shadow-sm)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--accent-text)]">
              <Wallet className="w-4 h-4 shrink-0" />
              <span>Treasury · Private Encrypted Finance</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)] mt-1">
              Clear Numbers. Calm Control.
            </h1>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] border border-[var(--success-border)] bg-[var(--success-soft)] text-xs font-semibold text-[var(--success)]">
            <Lock className="w-3.5 h-3.5 shrink-0" />
            <span>{data.encryption?.algorithm || 'AES-256-GCM'} Encrypted</span>
          </span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {headerKpis.map((k) => (
            <div
              key={k.label}
              className="p-3.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-1 min-w-0"
            >
              <div className="text-xs text-[var(--text-muted)] truncate">{k.label}</div>
              <div className={`text-lg sm:text-xl font-bold font-mono tabular-nums text-right ${k.tone}`}>
                {k.val}
              </div>
            </div>
          ))}
        </div>
      </header>

      {/* Primary Area Navigation Tabs */}
      <nav aria-label="Treasury sections" className="flex flex-wrap gap-2 border-b border-[var(--border-subtle)] pb-3">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              aria-current={active ? 'page' : undefined}
              className={`min-h-[44px] px-4 rounded-[10px] border text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer ${
                active
                  ? 'border-[var(--accent)] bg-[var(--accent-tint)] text-[var(--accent-text)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </nav>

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
    </div>
  );
}
