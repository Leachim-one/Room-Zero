import React, { useState } from 'react';
import { Sparkles, TrendingUp, BarChart3, PieChart, Shield } from 'lucide-react';
import { fmtMoney, KIND_META } from './treasuryUi';

const CHART_COLORS = [
  '#C2410C',
  '#0284C7',
  '#15803D',
  '#7C3AED',
  '#DB2777',
  '#B45309',
  '#0D9488',
  '#4F46E5',
];

function CategoryDonut({ items = [] }) {
  const total = items.reduce((sum, item) => sum + item.amount, 0);
  if (total <= 0) return null;
  let offset = 0;
  const r = 46;
  const c = 2 * Math.PI * r;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-5">
      <svg width="128" height="128" viewBox="0 0 120 120" className="shrink-0 -rotate-90" aria-label="Spending by category chart">
        {items.slice(0, 7).map((item, idx) => {
          const share = item.amount / total;
          const len = share * c;
          const gap = Math.max(0, c - len);
          const strokeDashoffset = -offset;
          offset += len;
          return (
            <circle
              key={item.name}
              cx="60"
              cy="60"
              r={r}
              fill="none"
              stroke={CHART_COLORS[idx % CHART_COLORS.length]}
              strokeWidth="16"
              strokeDasharray={`${len} ${gap}`}
              strokeDashoffset={strokeDashoffset}
            />
          );
        })}
      </svg>
      <div className="flex-1 w-full space-y-2 text-xs">
        {items.slice(0, 6).map((item, idx) => {
          const pct = total > 0 ? Math.round((item.amount / total) * 100) : 0;
          return (
            <div key={item.name} className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-[var(--text-primary)] font-medium truncate">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                  />
                  <span className="truncate">{item.name}</span>
                </span>
                <span className="font-mono tabular-nums text-[var(--text-secondary)] shrink-0">
                  {pct}% · {item.formatted}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-[var(--bg-inset)] overflow-hidden">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${pct}%`,
                    backgroundColor: CHART_COLORS[idx % CHART_COLORS.length],
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function InsightsInvestmentsTab({ data }) {
  const currency = data?.savingsPolicy?.defaultCurrency || 'NGN';
  const m = data?.metrics?.month || {};
  const pm = data?.metrics?.prevMonth || {};
  const series = data?.series || { daily: [], weekly: [], monthly: [] };
  const investments = data?.investments || { total: 0, monthTotal: 0, allocation: [], entries: [] };

  const [trendSpan, setTrendSpan] = useState('daily'); // 'daily' | 'weekly' | 'monthly'

  // Strict separation: Top Categories donut counts ONLY Expense categories
  const catBreakdown = Object.entries(m.byCategory || {})
    .filter(([, val]) => Number(val || 0) > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([name, amount]) => ({
      name,
      amount,
      formatted: fmtMoney(amount, currency),
    }));

  const flowBars = [
    { key: 'income', label: 'Earned', val: m.totalIncome || 0, color: '#15803D' },
    { key: 'expense', label: 'Spent', val: m.totalExpense || 0, color: '#C2410C' },
    { key: 'investment', label: 'Invested', val: m.totalInvested || 0, color: '#2563EB' },
    { key: 'savings', label: 'Saved', val: m.totalSaved || 0, color: '#059669' },
  ];
  const maxFlow = Math.max(1, ...flowBars.map((b) => b.val));

  const trendRows = series[trendSpan] || [];
  const maxTrend = Math.max(
    1,
    ...trendRows.map((r) => Math.max(r.expense || 0, r.income || 0, r.investment || 0, r.savings || 0))
  );

  const monthChangePct =
    pm.totalExpense > 0
      ? Math.round(((m.totalExpense - pm.totalExpense) / pm.totalExpense) * 100)
      : null;

  return (
    <div data-testid="treasury-insights-tab" className="space-y-6">
      {/* 1. Cashflow Comparison + Savings Rate & Month Change (T4) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <section className="lg:col-span-7 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)] space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[var(--accent)]" />
              <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                Earned vs Spent vs Invested vs Saved (This Month)
              </h2>
            </div>
            <span className="text-xs font-mono font-semibold text-[var(--text-secondary)]">
              Savings Rate: {m.savingsRatePct ?? 0}%
            </span>
          </div>

          <div className="space-y-3 text-xs">
            {flowBars.map((fb) => (
              <div key={fb.key} className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-[var(--text-primary)]">{fb.label}</span>
                  <span className="font-mono font-bold tabular-nums text-[var(--text-primary)]">
                    {fmtMoney(fb.val, currency)}
                  </span>
                </div>
                <div className="h-3 rounded-full bg-[var(--bg-inset)] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300 motion-reduce:transition-none"
                    style={{
                      width: `${Math.max(fb.val > 0 ? 4 : 0, Math.round((fb.val / maxFlow) * 100))}%`,
                      backgroundColor: fb.color,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="pt-2 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[var(--text-muted)]">Month-over-month spending change:</span>
            <span className="font-mono font-semibold text-[var(--text-primary)]">
              {monthChangePct === null
                ? 'First month baseline'
                : `${monthChangePct >= 0 ? `+${monthChangePct}%` : `${monthChangePct}%`} vs last month`}
            </span>
          </div>
        </section>

        <section className="lg:col-span-5 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)] space-y-4">
          <div className="flex items-center gap-2">
            <PieChart className="w-4 h-4 text-[var(--accent)]" />
            <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              Top Expense Categories This Month
            </h2>
          </div>
          <p className="text-[11px] text-[var(--text-muted)]">
            Expense entries only. Income, Savings, and Investments appear in the flow panel.
          </p>
          {catBreakdown.length === 0 ? (
            <div className="p-6 text-center rounded-[10px] border border-dashed border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
              Log expense transactions this month to unlock category distribution charts.
            </div>
          ) : (
            <CategoryDonut items={catBreakdown} />
          )}
        </section>
      </div>

      {/* 2. Trend Over Time (Daily, Weekly, Monthly) */}
      <section className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
            Trend Over Time
          </h2>
          <div className="inline-flex rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-0.5">
            {['daily', 'weekly', 'monthly'].map((span) => (
              <button
                key={span}
                type="button"
                onClick={() => setTrendSpan(span)}
                className={`min-h-[44px] px-3 rounded-[8px] text-xs font-semibold capitalize cursor-pointer ${
                  trendSpan === span
                    ? 'bg-[var(--bg-surface)] text-[var(--accent-text)] shadow-sm'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                {span}
              </button>
            ))}
          </div>
        </div>

        {trendRows.length === 0 ? (
          <div className="p-6 text-center rounded-[10px] border border-dashed border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
            No timeline points recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto pb-1">
            <div className="min-w-[320px] grid grid-flow-col auto-cols-fr gap-2 items-end h-40 pt-4">
              {trendRows.map((row) => {
                const expH = Math.round(((row.expense || 0) / maxTrend) * 100);
                const incH = Math.round(((row.income || 0) / maxTrend) * 100);
                return (
                  <div key={row.key} className="flex flex-col items-center gap-1.5 h-full justify-end">
                    <div className="w-full max-w-[36px] flex items-end justify-center gap-1 h-28">
                      <div
                        title={`Earned: ${fmtMoney(row.income, currency)}`}
                        className="w-2.5 rounded-t bg-[#15803D]"
                        style={{ height: `${Math.max(row.income > 0 ? 6 : 0, incH)}%` }}
                      />
                      <div
                        title={`Spent: ${fmtMoney(row.expense, currency)}`}
                        className="w-2.5 rounded-t bg-[var(--accent)]"
                        style={{ height: `${Math.max(row.expense > 0 ? 6 : 0, expH)}%` }}
                      />
                    </div>
                    <span className="text-[10px] font-mono text-[var(--text-muted)] truncate max-w-[60px]">
                      {row.key.slice(5)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* 3. Plain-Language Rule-Based Insights (Warm & Factual) */}
      <section className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)] space-y-3">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[var(--accent)]" />
          <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
            Grounded Insights (Real Database Numbers)
          </h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {(data?.liveAdvice || []).map((card) => (
            <div
              key={card.topicKey}
              className={`p-4 rounded-[12px] border space-y-2 text-xs ${
                card.strategyTier === 'firmer'
                  ? 'border-[var(--warning-border)] bg-[var(--warning-soft)]/50'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-inset)]'
              }`}
            >
              <div className="font-semibold text-sm text-[var(--text-primary)]">{card.title}</div>
              <p className="text-[var(--text-secondary)] leading-relaxed">{card.body}</p>
              <div className="p-2.5 rounded-[8px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)]">
                <strong>Next step:</strong> {card.alternative}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 4. Real Investments Ledger & Nigerian Reference (Zero Fabricated Returns) */}
      <section className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-blue-500" />
            <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              Investments Portfolio (Logged Contributions Only)
            </h2>
          </div>
          <div className="flex items-center gap-4 font-mono tabular-nums text-xs">
            <span>
              Month: <strong className="text-[var(--text-primary)]">{fmtMoney(investments.monthTotal, currency)}</strong>
            </span>
            <span>
              Total Invested: <strong className="text-blue-600 dark:text-blue-400">{fmtMoney(investments.total, currency)}</strong>
            </span>
          </div>
        </div>

        {(investments.allocation || []).length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {investments.allocation.map((alloc) => (
              <div
                key={alloc.label}
                className="p-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-xs space-y-1"
              >
                <div className="text-[var(--text-muted)] truncate">{alloc.label}</div>
                <div className="font-mono font-bold tabular-nums text-[var(--text-primary)]">
                  {fmtMoney(alloc.amount, currency)} ({alloc.pct}%)
                </div>
              </div>
            ))}
          </div>
        )}

        {(investments.entries || []).length === 0 ? (
          <div className="p-5 rounded-[12px] border border-dashed border-[var(--border-subtle)] text-xs text-center text-[var(--text-muted)]">
            No investment entries yet. Log one via Quick Log (for example: &ldquo;invest 20000&rdquo;) to track contributions separately from spending. Market returns are never fabricated.
          </div>
        ) : (
          <div className="space-y-2">
            {investments.entries.slice(0, 12).map((inv) => (
              <div
                key={inv.id}
                className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-xs"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-[var(--text-primary)] truncate">
                    {inv.subcategory || inv.category}
                  </div>
                  <div className="text-[var(--text-muted)] truncate">
                    {inv.date} {inv.note ? `· ${inv.note}` : ''}
                  </div>
                </div>
                <span className={`font-mono font-bold tabular-nums shrink-0 ${KIND_META.investment.amountClass}`}>
                  {fmtMoney(inv.amount, inv.currency || currency)}
                </span>
              </div>
            ))}
          </div>
        )}

        <div className="pt-3 border-t border-[var(--border-subtle)] space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
            <Shield className="w-4 h-4 text-[var(--accent)]" />
            <span>Nigerian Investment Options Reference (Plain Risk Notes)</span>
          </div>
          <p className="p-3 rounded-[10px] border border-[var(--warning-border)] bg-[var(--warning-soft)]/50 text-xs text-[var(--text-primary)]">
            {data?.investmentOptions?.disclaimer}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            {(data?.investmentOptions?.options || []).map((opt) => (
              <div
                key={opt.name}
                className="p-3.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-1.5"
              >
                <div className="font-semibold text-[var(--text-primary)]">{opt.name}</div>
                <div className="text-[var(--text-muted)]">{opt.examples}</div>
                <p className="text-[var(--text-secondary)]">
                  <strong>Use:</strong> {opt.typicalUse}
                </p>
                <p className="text-[var(--text-secondary)]">
                  <strong>Risks:</strong> {opt.risks}
                </p>
                <div className="text-[11px] text-[var(--text-muted)]">Liquidity: {opt.liquidity}</div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
