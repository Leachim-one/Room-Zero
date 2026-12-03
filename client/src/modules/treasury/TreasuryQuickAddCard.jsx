import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Wallet, ArrowRight, ArrowDownLeft, ArrowUpRight, TrendingUp } from 'lucide-react';
import api from '../../api/axios';
import { useModuleRegistry } from '../navigation/ModuleRegistryContext';
import SmartQuickLog from './SmartQuickLog';
import { TREASURY_UPDATED_EVENT, fmtMoney } from './treasuryUi';

export default function TreasuryQuickAddCard() {
  const { isModuleEnabled } = useModuleRegistry();
  const enabled = isModuleEnabled('treasury');
  const [meta, setMeta] = useState({
    month: { totalIncome: 0, totalExpense: 0, totalInvested: 0 },
    categories: [],
    taxonomy: null,
    learnedRules: [],
    historyMap: {},
    todayKey: null,
    currency: 'NGN',
  });

  const loadSnapshot = useCallback(async () => {
    if (!enabled) return;
    try {
      const res = await api.get('/treasury/overview?period=month');
      const d = res.data?.data;
      if (d) {
        setMeta({
          month: d.metrics?.month || { totalIncome: 0, totalExpense: 0, totalInvested: 0 },
          categories: d.categories || [],
          taxonomy: d.taxonomy || null,
          learnedRules: d.parserRules || [],
          historyMap: d.historyMap || {},
          todayKey: d.todayKey || null,
          currency: d.savingsPolicy?.defaultCurrency || 'NGN',
        });
      }
    } catch {
      // Graceful non-blocking load on Dashboard
    }
  }, [enabled]);

  useEffect(() => {
    loadSnapshot();
    const handler = () => loadSnapshot();
    window.addEventListener(TREASURY_UPDATED_EVENT, handler);
    return () => window.removeEventListener(TREASURY_UPDATED_EVENT, handler);
  }, [loadSnapshot]);

  if (!enabled) return null;

  const summaryItems = [
    {
      key: 'earned',
      label: 'Earned',
      val: fmtMoney(meta.month.totalIncome || 0, meta.currency),
      icon: ArrowDownLeft,
      tone: 'text-[var(--success)]',
    },
    {
      key: 'spent',
      label: 'Spent',
      val: fmtMoney(meta.month.totalExpense || 0, meta.currency),
      icon: ArrowUpRight,
      tone: 'text-[var(--text-primary)]',
    },
    {
      key: 'invested',
      label: 'Invested',
      val: fmtMoney(meta.month.totalInvested || 0, meta.currency),
      icon: TrendingUp,
      tone: 'text-blue-600 dark:text-blue-400',
    },
  ];

  return (
    <section
      data-testid="dashboard-treasury-quick-add"
      aria-label="Treasury quick add and monthly snapshot"
      className="h-full rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)] flex flex-col justify-between gap-3.5 min-w-0"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Wallet className="w-4 h-4 text-[var(--accent)] shrink-0" />
          <h3 className="font-display text-sm font-semibold text-[var(--text-primary)] truncate">
            Treasury · Quick Log
          </h3>
        </div>
        <Link
          to="/treasury"
          className="inline-flex items-center gap-1 min-h-[44px] px-2 rounded-[8px] text-xs font-semibold text-[var(--accent-text)] hover:underline shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
        >
          <span>Open Treasury</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* Dashboard Treasury Tile: Earned, Spent & Invested (T5) */}
      <div
        data-testid="dashboard-treasury-tile-stats"
        className="grid grid-cols-3 gap-2"
      >
        {summaryItems.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.key}
              className="p-2.5 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] min-w-0"
            >
              <div className="flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                <Icon className={`w-3 h-3 shrink-0 ${item.tone}`} />
                <span className="truncate">{item.label}</span>
              </div>
              <div className={`text-xs sm:text-sm font-mono font-bold tabular-nums truncate mt-0.5 ${item.tone}`}>
                {item.val}
              </div>
            </div>
          );
        })}
      </div>

      <SmartQuickLog
        compact
        categories={meta.categories}
        taxonomy={meta.taxonomy}
        learnedRules={meta.learnedRules}
        historyMap={meta.historyMap}
        todayKey={meta.todayKey}
        currency={meta.currency}
        onSaved={loadSnapshot}
      />
    </section>
  );
}
