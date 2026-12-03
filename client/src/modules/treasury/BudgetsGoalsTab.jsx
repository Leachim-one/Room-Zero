import React, { useState } from 'react';
import {
  PiggyBank,
  CheckCircle2,
  AlertTriangle,
  Flame,
  Plus,
  Trash2,
  ChevronDown,
  ChevronUp,
  Award,
  Sparkles,
  Tag,
  Archive,
  Pencil,
  Check,
} from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import { PARSER_KINDS } from './treasuryParser';
import { KIND_META, FOR_WHOM_OPTIONS, fmtMoney, forWhomLabel, getCategoryIcon } from './treasuryUi';

function ProgressRing({ pct = 0, size = 56, stroke = 5 }) {
  const clamped = Math.max(0, Math.min(100, Number(pct || 0)));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (clamped / 100) * c;
  return (
    <svg width={size} height={size} className="shrink-0 -rotate-90" aria-hidden="true">
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="var(--border-subtle)"
        strokeWidth={stroke}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={clamped >= 100 ? 'var(--success)' : 'var(--accent)'}
        strokeWidth={stroke}
        strokeDasharray={c}
        strokeDashoffset={offset}
        strokeLinecap="round"
        className="transition-all duration-300 motion-reduce:transition-none"
      />
    </svg>
  );
}

const STATUS_BADGE = {
  on_track: {
    label: 'On track',
    icon: CheckCircle2,
    cls: 'border-[var(--success-border)] bg-[var(--success-soft)] text-[var(--success)]',
    bar: 'bg-[var(--success)]',
  },
  near_limit: {
    label: 'Near limit',
    icon: AlertTriangle,
    cls: 'border-[var(--warning-border)] bg-[var(--warning-soft)] text-[var(--warning)]',
    bar: 'bg-[var(--warning)]',
  },
  over_limit: {
    label: 'Over limit',
    icon: Flame,
    cls: 'border-[var(--danger-border)] bg-[var(--danger-tint)] text-[var(--danger-text)]',
    bar: 'bg-[var(--danger)]',
  },
};

export default function BudgetsGoalsTab({ data, onRefresh }) {
  const toast = useToast();
  const currency = data?.savingsPolicy?.defaultCurrency || 'NGN';
  const m = data?.metrics?.month || {};
  const budgets = m.budgetStatuses || [];
  const goals = data?.goals || [];
  const categories = data?.categories || [];
  const parserRules = data?.parserRules || [];

  const [budgetForm, setBudgetForm] = useState({
    category: 'Food and drink',
    period: 'monthly',
    limit: 40000,
    envelopeMode: false,
    waitRule24h: false,
  });

  const [quickBudgetEdit, setQuickBudgetEdit] = useState({});
  const [goalForm, setGoalForm] = useState({
    name: '',
    kind: 'family',
    target: 200000,
    current: 0,
    targetDate: '',
    note: '',
  });

  const [expandedGoalId, setExpandedGoalId] = useState(null);
  const [contribDrafts, setContribDrafts] = useState({});
  const [newCatForm, setNewCatForm] = useState({
    name: '',
    defaultKind: 'expense',
    icon: 'tag',
  });
  const [editingRuleId, setEditingRuleId] = useState(null);
  const [ruleDraft, setRuleDraft] = useState({
    keyword: '',
    kind: 'expense',
    category: 'Food and drink',
    forWhom: '',
  });

  const activeCategories = categories.filter((c) => !c.archived && !c.hiddenForNewEntries && !c.legacy);

  const handleSaveBudget = async (e) => {
    e.preventDefault();
    try {
      await api.put('/treasury/budgets', {
        ...budgetForm,
        limit: Number(budgetForm.limit) || 0,
      });
      toast.success('Monthly budget saved.');
      await onRefresh();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save budget.');
    }
  };

  const handleQuickLimitSave = async (b) => {
    const val = Number(quickBudgetEdit[b.id]);
    if (!Number.isFinite(val) || val < 0) return;
    try {
      await api.put('/treasury/budgets', {
        category: b.category,
        period: b.period,
        limit: val,
        envelopeMode: b.envelopeMode,
        waitRule24h: b.waitRule24h,
      });
      setQuickBudgetEdit((p) => {
        const next = { ...p };
        delete next[b.id];
        return next;
      });
      toast.success(`${b.category} limit updated.`);
      await onRefresh();
    } catch {
      toast.error('Could not update budget limit.');
    }
  };

  const handleDeleteBudget = async (id) => {
    try {
      await api.delete(`/treasury/budgets/${id}`);
      toast.info('Budget removed.');
      await onRefresh();
    } catch {
      toast.error('Could not remove budget.');
    }
  };

  const handleCreateGoal = async (e) => {
    e.preventDefault();
    if (!goalForm.name.trim()) return;
    try {
      await api.post('/treasury/goals', {
        ...goalForm,
        target: Number(goalForm.target) || 1000,
        current: Number(goalForm.current) || 0,
        targetDate: goalForm.targetDate || null,
      });
      setGoalForm({ name: '', kind: 'family', target: 200000, current: 0, targetDate: '', note: '' });
      toast.success('Goal created.');
      await onRefresh();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not create goal.');
    }
  };

  const handleAddContribution = async (goalId) => {
    const draft = contribDrafts[goalId] || {};
    const amt = Number(draft.amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      toast.error('Enter a positive contribution amount.');
      return;
    }
    try {
      const res = await api.post(`/treasury/goals/${goalId}/contributions`, {
        amount: amt,
        note: draft.note || '',
      });
      const updated = res.data?.data?.goal;
      setContribDrafts((p) => ({ ...p, [goalId]: { amount: '', note: '' } }));
      toast.success(
        updated?.reached ? `Celebration! Goal reached: ${updated.name}` : 'Contribution logged.'
      );
      await onRefresh();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not add contribution.');
    }
  };

  const handleCreateCategory = async (e) => {
    e.preventDefault();
    if (!newCatForm.name.trim()) return;
    try {
      await api.post('/treasury/categories', newCatForm);
      setNewCatForm({ name: '', defaultKind: 'expense', icon: 'tag' });
      toast.success('Category added.');
      await onRefresh();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not add category.');
    }
  };

  const handleToggleArchiveCategory = async (cat) => {
    try {
      await api.patch(`/treasury/categories/${cat.id}`, { archived: !cat.archived });
      toast.info(`${cat.name} ${cat.archived ? 'restored' : 'archived'}.`);
      await onRefresh();
    } catch {
      toast.error('Could not update category.');
    }
  };

  const handleDeleteParserRule = async (id) => {
    try {
      await api.delete(`/treasury/parser-rules/${id}`);
      toast.info('Learned keyword mapping removed.');
      await onRefresh();
    } catch {
      toast.error('Could not delete rule.');
    }
  };

  const beginEditRule = (rule) => {
    setEditingRuleId(rule.id);
    setRuleDraft({
      keyword: rule.keyword || '',
      kind: rule.kind || 'expense',
      category: rule.category || '',
      forWhom: rule.forWhom || '',
    });
  };

  const handleSaveRuleEdit = async (ruleId) => {
    if (!ruleDraft.keyword.trim() || ruleDraft.keyword.trim().length < 2) {
      toast.error('Keyword must be at least 2 characters.');
      return;
    }
    try {
      await api.patch(`/treasury/parser-rules/${ruleId}`, {
        keyword: ruleDraft.keyword.trim(),
        kind: ruleDraft.kind,
        category: ruleDraft.category,
        forWhom: ruleDraft.forWhom,
      });
      setEditingRuleId(null);
      toast.success('Learned mapping updated.');
      await onRefresh();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not update mapping.');
    }
  };

  return (
    <div data-testid="treasury-budgets-tab" className="space-y-6">
      {/* 1. Monthly Category Budgets (T3) */}
      <section className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              Category Budgets (Local Month Calendar)
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Near-limit alerts trigger at 80%. Remaining per day spreads what is left evenly over the rest of this month ({m.remainingDaysInMonth || 1} day(s) left including today).
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveBudget} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
          <select
            value={budgetForm.category}
            onChange={(e) => setBudgetForm((p) => ({ ...p, category: e.target.value }))}
            aria-label="Budget category"
            className="sm:col-span-3 min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-xs text-[var(--text-primary)]"
          >
            {activeCategories
              .filter((c) => c.defaultKind !== 'income')
              .map((c) => (
                <option key={c.slug} value={c.name}>
                  {c.name}
                </option>
              ))}
          </select>
          <input
            type="number"
            min="0"
            value={budgetForm.limit}
            onChange={(e) => setBudgetForm((p) => ({ ...p, limit: e.target.value }))}
            aria-label="Monthly budget limit"
            placeholder="Monthly Limit (₦)"
            className="sm:col-span-3 min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] font-mono text-sm text-[var(--text-primary)]"
          />
          <label className="sm:col-span-2 min-h-[44px] px-2.5 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] inline-flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
            <input
              type="checkbox"
              checked={budgetForm.envelopeMode}
              onChange={(e) => setBudgetForm((p) => ({ ...p, envelopeMode: e.target.checked }))}
              className="w-4 h-4 accent-[var(--accent)]"
            />
            <span>Envelope</span>
          </label>
          <label className="sm:col-span-2 min-h-[44px] px-2.5 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] inline-flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
            <input
              type="checkbox"
              checked={budgetForm.waitRule24h}
              onChange={(e) => setBudgetForm((p) => ({ ...p, waitRule24h: e.target.checked }))}
              className="w-4 h-4 accent-[var(--accent)]"
            />
            <span>24h Wait</span>
          </label>
          <button
            type="submit"
            className="sm:col-span-2 min-h-[44px] px-4 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-xs font-semibold cursor-pointer"
          >
            Save Budget
          </button>
        </form>

        {budgets.length === 0 ? (
          <div className="p-6 rounded-[12px] border border-dashed border-[var(--border-subtle)] text-xs text-center space-y-1.5">
            <div className="font-semibold text-[var(--text-primary)]">No category budgets configured yet.</div>
            <p className="text-[var(--text-muted)]">
              Example: set ₦40,000 monthly on Food and drink to track daily remaining pace automatically.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 items-stretch">
            {budgets.map((b) => {
              const st = STATUS_BADGE[b.status] || STATUS_BADGE.on_track;
              const StIcon = st.icon;
              const catObj = categories.find((c) => c.name === b.category);
              const CatIcon = getCategoryIcon(catObj?.icon, b.category);
              const isEditingLimit = quickBudgetEdit[b.id] !== undefined;

              return (
                <div
                  key={b.id}
                  data-testid={`budget-card-${b.category}`}
                  className="p-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] flex flex-col justify-between gap-3 text-xs"
                >
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 font-semibold text-sm text-[var(--text-primary)]">
                        <CatIcon className="w-4 h-4 text-[var(--accent)] shrink-0" />
                        <span>{b.category}</span>
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] border text-[11px] font-semibold ${st.cls}`}
                      >
                        <StIcon className="w-3.5 h-3.5 shrink-0" />
                        <span>{st.label} ({b.pct}%)</span>
                      </span>
                    </div>

                    <div className="h-2.5 rounded-full bg-[var(--bg-surface)] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 motion-reduce:transition-none ${st.bar}`}
                        style={{ width: `${Math.min(100, b.pct)}%` }}
                      />
                    </div>

                    <div className="grid grid-cols-3 gap-2 font-mono tabular-nums text-[11px]">
                      <div>
                        <div className="text-[var(--text-muted)]">Spent / Limit</div>
                        <div className="font-semibold text-[var(--text-primary)]">
                          {fmtMoney(b.spent, currency)} / {fmtMoney(b.limit, currency)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[var(--text-muted)]">Remaining</div>
                        <div className="font-semibold text-[var(--text-primary)]">
                          {b.overLimit ? `Over ${fmtMoney(b.overBy, currency)}` : fmtMoney(b.remaining, currency)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[var(--text-muted)]">Left / Day</div>
                        <div className="font-semibold text-[var(--accent-text)]">
                          {fmtMoney(b.remainingPerDay, currency)}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
                    {isEditingLimit ? (
                      <div className="flex items-center gap-1.5 flex-1">
                        <input
                          type="number"
                          min="0"
                          value={quickBudgetEdit[b.id]}
                          onChange={(e) => setQuickBudgetEdit((p) => ({ ...p, [b.id]: e.target.value }))}
                          aria-label={`Edit limit for ${b.category}`}
                          className="w-28 min-h-[44px] px-2.5 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] font-mono text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => handleQuickLimitSave(b)}
                          className="min-h-[44px] px-3 rounded-[8px] bg-[var(--accent)] text-[var(--accent-ink)] font-semibold cursor-pointer"
                        >
                          Update
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setQuickBudgetEdit((p) => ({ ...p, [b.id]: String(b.limit) }))}
                        className="min-h-[44px] px-2.5 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-semibold cursor-pointer"
                      >
                        Quick Edit Limit
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleDeleteBudget(b.id)}
                      aria-label={`Remove ${b.category} budget`}
                      className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:text-[var(--danger-text)] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 2. Family & Savings Goals (T3) */}
      <section className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)] space-y-4">
        <div>
          <div className="flex items-center gap-2">
            <PiggyBank className="w-4 h-4 text-[var(--accent)]" />
            <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              Family &amp; Savings Goals
            </h2>
          </div>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Track milestones and target pace. Each contribution logs one linked Savings entry so it is counted once.
          </p>
        </div>

        {goals.length === 0 ? (
          <div className="p-6 rounded-[12px] border border-dashed border-[var(--border-subtle)] text-xs text-center space-y-1.5">
            <div className="font-semibold text-[var(--text-primary)]">No goals created yet.</div>
            <p className="text-[var(--text-muted)]">
              Example: add "Emergency Reserve" targeting ₦300,000 by December 2027 to track monthly progress.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 items-stretch">
            {goals.map((g) => {
              const draft = contribDrafts[g.id] || { amount: '', note: '' };
              const expanded = expandedGoalId === g.id;
              return (
                <div
                  key={g.id}
                  data-testid={`goal-card-${g.name}`}
                  className={`p-4 rounded-[12px] border flex flex-col justify-between gap-3 text-xs ${
                    g.reached
                      ? 'border-[var(--success-border)] bg-[var(--success-soft)]/35'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-inset)]'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="font-semibold text-sm text-[var(--text-primary)]">{g.name}</div>
                        <div className="font-mono tabular-nums text-[var(--text-secondary)]">
                          {fmtMoney(g.current, currency)} / {fmtMoney(g.target, currency)} ({g.progressPct}%)
                        </div>
                        {g.targetDate && (
                          <div className="text-[11px] text-[var(--text-muted)]">
                            Deadline: {g.targetDate}
                            {g.neededPerMonth !== null
                              ? ` · Need ${fmtMoney(g.neededPerMonth, currency)}/mo`
                              : ''}
                          </div>
                        )}
                      </div>
                      <ProgressRing pct={g.progressPct} />
                    </div>

                    {g.reached && (
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] border border-[var(--success-border)] bg-[var(--success-soft)] text-[var(--success)] font-semibold">
                        <Award className="w-3.5 h-3.5 shrink-0" />
                        <span>Goal reached. Well done!</span>
                      </div>
                    )}

                    {g.note && <p className="text-[var(--text-muted)] leading-relaxed">{g.note}</p>}
                  </div>

                  <div className="space-y-2.5 pt-2 border-t border-[var(--border-subtle)]">
                    <div className="flex gap-1.5">
                      <input
                        type="number"
                        min="1"
                        placeholder="+ Add ₦"
                        aria-label={`Add contribution to ${g.name}`}
                        value={draft.amount}
                        onChange={(e) =>
                          setContribDrafts((p) => ({
                            ...p,
                            [g.id]: { ...draft, amount: e.target.value },
                          }))
                        }
                        className="w-28 min-h-[44px] px-2.5 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] font-mono text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddContribution(g.id)}
                        className="flex-1 min-h-[44px] px-3 rounded-[8px] bg-[var(--accent)] text-[var(--accent-ink)] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Contribute</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => setExpandedGoalId(expanded ? null : g.id)}
                      className="w-full min-h-[44px] px-2.5 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] inline-flex items-center justify-between cursor-pointer"
                    >
                      <span>History ({(g.contributions || []).length})</span>
                      {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>

                    {expanded && (
                      <div className="space-y-1 max-h-36 overflow-y-auto">
                        {(g.contributions || []).length === 0 ? (
                          <div className="text-[11px] text-[var(--text-muted)] px-1">
                            No contributions recorded yet.
                          </div>
                        ) : (
                          g.contributions.map((c) => (
                            <div
                              key={c.id}
                              className="flex items-center justify-between px-2 py-1 rounded bg-[var(--bg-surface)] font-mono text-[11px]"
                            >
                              <span className="text-[var(--text-muted)]">{c.date}</span>
                              <span className="font-semibold text-[var(--success)]">
                                +{fmtMoney(c.amount, currency)}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <form onSubmit={handleCreateGoal} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-2 border-t border-[var(--border-subtle)]">
          <input
            type="text"
            required
            placeholder="New goal name *"
            aria-label="New goal name"
            value={goalForm.name}
            onChange={(e) => setGoalForm((p) => ({ ...p, name: e.target.value }))}
            className="sm:col-span-4 min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-xs text-[var(--text-primary)]"
          />
          <input
            type="number"
            min="1"
            placeholder="Target ₦"
            aria-label="Goal target amount"
            value={goalForm.target}
            onChange={(e) => setGoalForm((p) => ({ ...p, target: e.target.value }))}
            className="sm:col-span-2 min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] font-mono text-xs text-[var(--text-primary)]"
          />
          <input
            type="date"
            aria-label="Target deadline"
            value={goalForm.targetDate}
            onChange={(e) => setGoalForm((p) => ({ ...p, targetDate: e.target.value }))}
            className="sm:col-span-2 min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-xs text-[var(--text-primary)]"
          />
          <input
            type="text"
            placeholder="Why note"
            aria-label="Goal note"
            value={goalForm.note}
            onChange={(e) => setGoalForm((p) => ({ ...p, note: e.target.value }))}
            className="sm:col-span-2 min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-xs text-[var(--text-primary)]"
          />
          <button
            type="submit"
            className="sm:col-span-2 min-h-[44px] px-3 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold cursor-pointer"
          >
            Add Goal
          </button>
        </form>
      </section>

      {/* 3. Categories & Learned Parser Rules (T6 Settings Management) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)] space-y-3">
          <div className="flex items-center gap-2">
            <Tag className="w-4 h-4 text-[var(--accent)]" />
            <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              Manage Categories
            </h2>
          </div>
          <form onSubmit={handleCreateCategory} className="flex flex-wrap gap-2">
            <input
              type="text"
              placeholder="New category name"
              value={newCatForm.name}
              onChange={(e) => setNewCatForm((p) => ({ ...p, name: e.target.value }))}
              className="flex-1 min-w-[140px] min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-xs"
            />
            <select
              value={newCatForm.defaultKind}
              onChange={(e) => setNewCatForm((p) => ({ ...p, defaultKind: e.target.value }))}
              className="min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-xs"
            >
              {PARSER_KINDS.map((k) => (
                <option key={k} value={k}>
                  {KIND_META[k].label}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="min-h-[44px] px-4 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold cursor-pointer"
            >
              Add
            </button>
          </form>

          <div className="space-y-1.5 max-h-60 overflow-y-auto">
            {categories.map((cat) => (
              <div
                key={cat.id || cat.slug}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-xs"
              >
                <span className={`font-medium ${cat.archived ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text-primary)]'}`}>
                  {cat.name} <span className="text-[11px] text-[var(--text-muted)]">({cat.defaultKind || 'expense'})</span>
                  {cat.legacy && (
                    <span className="ml-1.5 px-1.5 py-0.5 rounded border border-[var(--warning-border)] bg-[var(--warning-soft)]/50 text-[10px] font-semibold text-[var(--warning)]">
                      legacy
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => handleToggleArchiveCategory(cat)}
                  className="min-h-[44px] px-2.5 rounded-[8px] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Archive className="w-3.5 h-3.5" />
                  <span>{cat.archived ? 'Restore' : 'Archive'}</span>
                </button>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)] space-y-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[var(--accent)]" />
            <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              Learned Quick-Log Mappings
            </h2>
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            Keyed on normalized note text (never amount). Pre-fills Capture preview without silent saves.
          </p>
          {parserRules.length === 0 ? (
            <div className="p-4 rounded-[10px] border border-dashed border-[var(--border-subtle)] text-xs text-[var(--text-muted)] text-center">
              No custom keyword mappings saved yet.
            </div>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {parserRules.map((rule) => {
                const isEditingRule = editingRuleId === rule.id;
                const lastUsedLabel = rule.lastUsedAt
                  ? String(rule.lastUsedAt).slice(0, 10)
                  : 'Never';
                const fwText = forWhomLabel(rule.forWhom);
                return (
                  <div
                    key={rule.id}
                    data-testid={`parser-rule-${rule.id}`}
                    className="px-3 py-2.5 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-xs space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-[var(--text-primary)] truncate">
                          <strong>&ldquo;{rule.keyword}&rdquo;</strong> → {KIND_META[rule.kind]?.label || rule.kind} · {rule.category || 'None'}
                          {fwText ? ` · for ${fwText}` : ''}
                        </div>
                        <div className="text-[11px] font-mono text-[var(--text-muted)]">
                          Used {rule.hitCount || 0}× · Last used: {lastUsedLabel}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => (isEditingRule ? setEditingRuleId(null) : beginEditRule(rule))}
                          aria-label={`Edit mapping ${rule.keyword}`}
                          className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-[8px] text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteParserRule(rule.id)}
                          aria-label={`Delete mapping ${rule.keyword}`}
                          className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:text-[var(--danger-text)] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {isEditingRule && (
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-2 border-t border-[var(--border-subtle)]">
                        <input
                          type="text"
                          value={ruleDraft.keyword}
                          onChange={(e) => setRuleDraft((p) => ({ ...p, keyword: e.target.value }))}
                          aria-label="Mapping keyword"
                          className="sm:col-span-4 min-h-[38px] px-2.5 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs"
                        />
                        <select
                          value={ruleDraft.kind}
                          onChange={(e) => setRuleDraft((p) => ({ ...p, kind: e.target.value }))}
                          aria-label="Mapping type"
                          className="sm:col-span-2 min-h-[38px] px-2 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs"
                        >
                          {PARSER_KINDS.map((k) => (
                            <option key={k} value={k}>
                              {KIND_META[k].label}
                            </option>
                          ))}
                        </select>
                        <select
                          value={ruleDraft.category}
                          onChange={(e) => setRuleDraft((p) => ({ ...p, category: e.target.value }))}
                          aria-label="Mapping category"
                          className="sm:col-span-3 min-h-[38px] px-2 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs"
                        >
                          <option value="">Optional / None</option>
                          {activeCategories.map((c) => (
                            <option key={c.slug} value={c.name}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                        <select
                          value={ruleDraft.forWhom}
                          onChange={(e) => setRuleDraft((p) => ({ ...p, forWhom: e.target.value }))}
                          aria-label="Mapping for whom"
                          className="sm:col-span-2 min-h-[38px] px-2 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs"
                        >
                          {FOR_WHOM_OPTIONS.map((fw) => (
                            <option key={fw.value || 'none'} value={fw.value}>
                              {fw.label}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => handleSaveRuleEdit(rule.id)}
                          aria-label="Save mapping edit"
                          className="sm:col-span-1 min-h-[38px] px-2 rounded-[8px] bg-[var(--accent)] text-[var(--accent-ink)] inline-flex items-center justify-center cursor-pointer"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
