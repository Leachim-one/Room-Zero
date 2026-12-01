import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, RotateCcw, HelpCircle, CheckCircle2 } from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import { parseEntry, PARSER_KINDS } from './treasuryParser';
import {
  KIND_META,
  TREASURY_UPDATED_EVENT,
  fmtMoney,
  getCategoryIcon,
} from './treasuryUi';

const DEFAULT_CHIPS = [
  'Food and drink',
  'Transport',
  'Data and airtime',
  'Myself',
  'Girlfriend',
  'Responsibilities',
  'Good deeds',
  'Income',
  'Investments',
  'Savings',
];

export default function SmartQuickLog({
  categories = [],
  learnedRules = [],
  historyMap = {},
  todayKey = null,
  currency = 'NGN',
  onSaved = null,
  compact = false,
}) {
  const toast = useToast();
  const [text, setText] = useState('');
  const [selectedKind, setSelectedKind] = useState('expense');
  const [selectedCategory, setSelectedCategory] = useState('Food and drink');
  const [userOverrode, setUserOverrode] = useState(false);
  const [saving, setSaving] = useState(false);
  const [clarifyState, setClarifyState] = useState(null);
  const [undoBanner, setUndoBanner] = useState(null);
  const inFlightKeyRef = useRef(null);
  const lastSubmitTextRef = useRef('');

  const activeCategoryNames = useMemo(() => {
    const active = (categories || []).filter((c) => !c.archived).map((c) => c.name);
    if (active.length > 0) return active;
    return DEFAULT_CHIPS;
  }, [categories]);

  const parsed = useMemo(() => {
    if (!text.trim()) return null;
    return parseEntry(text, {
      categories,
      learnedRules,
      historyMap,
      todayKey,
      source: 'manual',
    });
  }, [text, categories, learnedRules, historyMap, todayKey]);

  // Keep detected kind & category chips synchronized as user types unless manually overridden
  useEffect(() => {
    if (!text.trim()) {
      setUserOverrode(false);
      setClarifyState(null);
      inFlightKeyRef.current = null;
      return;
    }
    if (parsed && !userOverrode) {
      setSelectedKind(parsed.kind || 'expense');
      setSelectedCategory(parsed.category || 'Food and drink');
    }
  }, [text, parsed, userOverrode]);

  const handleKindPick = (kind) => {
    setSelectedKind(kind);
    setUserOverrode(true);
    if (kind === 'income' && activeCategoryNames.includes('Income')) {
      setSelectedCategory('Income');
    } else if (kind === 'investment' && activeCategoryNames.includes('Investments')) {
      setSelectedCategory('Investments');
    } else if (kind === 'savings' && activeCategoryNames.includes('Savings')) {
      setSelectedCategory('Savings');
    }
  };

  const handleCategoryPick = (catName) => {
    setSelectedCategory(catName);
    setUserOverrode(true);
    const meta = (categories || []).find((c) => c.name === catName);
    if (meta?.defaultKind) {
      setSelectedKind(meta.defaultKind);
    }
  };

  const submitEntry = async ({
    kindToSave = selectedKind,
    categoryToSave = selectedCategory,
    learn = userOverrode,
  } = {}) => {
    if (saving) return;
    if (!parsed || !parsed.amount || parsed.amount <= 0) {
      toast.error('Include an amount to log (for example: "2500 lunch").');
      return;
    }

    // Low confidence gate: never silently save an ambiguous entry unless user confirmed/overrode
    if (parsed.needsClarification && !userOverrode && !learn) {
      setClarifyState(parsed);
      return;
    }

    const idemKey =
      inFlightKeyRef.current && lastSubmitTextRef.current === text.trim()
        ? inFlightKeyRef.current
        : `ql:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;
    inFlightKeyRef.current = idemKey;
    lastSubmitTextRef.current = text.trim();

    setSaving(true);
    try {
      const res = await api.post('/treasury/transactions', {
        amount: parsed.amount,
        currency,
        kind: kindToSave,
        direction: kindToSave === 'income' ? 'income' : 'expense',
        category: categoryToSave,
        subcategory: parsed.subcategory || '',
        recipient:
          categoryToSave === 'Girlfriend'
            ? 'girlfriend'
            : categoryToSave === 'Responsibilities'
            ? 'responsibilities'
            : categoryToSave === 'Good deeds' || categoryToSave === 'Others and gifts'
            ? 'others'
            : 'me',
        note: parsed.note || text.trim(),
        merchant: parsed.merchant || categoryToSave,
        date: parsed.date || undefined,
        source: 'manual',
        confidence: learn ? 1 : parsed.confidence,
        needsClarification: false,
        idempotencyKey: idemKey,
        learnMapping: Boolean(learn),
        learnKeyword: parsed.note || '',
      });

      const savedTx = res.data?.data?.transaction;
      setText('');
      setClarifyState(null);
      setUserOverrode(false);
      inFlightKeyRef.current = null;

      const msg = `${categoryToSave}, ${kindToSave}`;
      setUndoBanner({
        id: savedTx?.id,
        label: `Saved: ${fmtMoney(parsed.amount, currency)} (${msg})`,
      });
      toast.success(`Saved: ${msg}`);
      window.dispatchEvent(new CustomEvent(TREASURY_UPDATED_EVENT));
      if (typeof onSaved === 'function') await onSaved(savedTx);
    } catch (err) {
      inFlightKeyRef.current = null;
      toast.error(err.response?.data?.message || 'Could not log entry.');
    } finally {
      setSaving(false);
    }
  };

  const handleUndo = async () => {
    if (!undoBanner?.id) {
      setUndoBanner(null);
      return;
    }
    try {
      await api.delete(`/treasury/transactions/${undoBanner.id}`);
      setUndoBanner(null);
      toast.info('Entry undone and removed.');
      window.dispatchEvent(new CustomEvent(TREASURY_UPDATED_EVENT));
      if (typeof onSaved === 'function') await onSaved(null);
    } catch {
      toast.error('Could not undo entry.');
    }
  };

  const handleSubmitForm = (e) => {
    e.preventDefault();
    submitEntry({});
  };

  return (
    <div data-testid="smart-quick-log" className="space-y-3 min-w-0">
      <form onSubmit={handleSubmitForm} className="space-y-2.5">
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1 min-w-0">
            <input
              type="text"
              data-testid="quick-log-input"
              aria-label="Quick financial entry (amount and note)"
              placeholder='Try "2500 lunch", "+150000 salary", or "invest 20000"'
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
            />
          </div>
          <button
            type="submit"
            data-testid="quick-log-submit"
            disabled={saving || !text.trim()}
            className="min-h-[44px] px-4 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 transition-colors cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>{saving ? 'Saving…' : 'Log Entry'}</span>
          </button>
        </div>

        {/* Live Detection Preview (Amount & Date) */}
        {parsed && (
          <div
            data-testid="quick-log-preview"
            className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-[8px] bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-xs"
          >
            <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">
              Detected: {fmtMoney(parsed.amount, currency)}
              {parsed.date ? ` · ${parsed.date}` : ''}
            </span>
            <span className="text-[var(--text-muted)]">
              {parsed.needsClarification && !userOverrode
                ? 'Low confidence: confirm kind & category'
                : `${selectedKind} · ${selectedCategory}`}
            </span>
          </div>
        )}

        {/* Editable Kind Chips (always visible) */}
        <div
          data-testid="quick-log-kind-chips"
          role="group"
          aria-label="Entry kind"
          className="flex flex-wrap gap-1.5"
        >
          {PARSER_KINDS.map((k) => {
            const meta = KIND_META[k];
            const Icon = meta.icon;
            const active = selectedKind === k;
            return (
              <button
                key={k}
                type="button"
                data-testid={`quick-kind-${k}`}
                aria-pressed={active}
                onClick={() => handleKindPick(k)}
                className={`min-h-[44px] px-3 rounded-[10px] border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  active
                    ? meta.chipActiveClass
                    : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{meta.label}</span>
              </button>
            );
          })}
        </div>

        {/* Editable Category Control (Select on compact Dashboard card to avoid clipping; full chips on Treasury page) */}
        {compact ? (
          <div className="flex items-center gap-2">
            <label htmlFor="quick-log-category-select" className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] shrink-0">
              Category
            </label>
            <select
              id="quick-log-category-select"
              data-testid="quick-cat-select"
              aria-label="Category"
              value={selectedCategory}
              onChange={(e) => handleCategoryPick(e.target.value)}
              className="flex-1 min-w-0 min-h-[44px] px-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-[var(--accent)] cursor-pointer"
            >
              {activeCategoryNames.map((catName) => (
                <option key={catName} value={catName}>
                  {catName}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div
            data-testid="quick-log-category-chips"
            role="group"
            aria-label="Category"
            className="flex flex-wrap gap-1.5"
          >
            {activeCategoryNames.map((catName) => {
              const catObj = (categories || []).find((c) => c.name === catName);
              const Icon = getCategoryIcon(catObj?.icon, catName);
              const active = selectedCategory === catName;
              return (
                <button
                  key={catName}
                  type="button"
                  data-testid={`quick-cat-${catName}`}
                  aria-pressed={active}
                  onClick={() => handleCategoryPick(catName)}
                  className={`min-h-[44px] px-2.5 rounded-[10px] border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-tint)] text-[var(--accent-text)] font-semibold'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{catName}</span>
                </button>
              );
            })}
          </div>
        )}
      </form>

      {/* Low-Confidence 3-Option Disambiguation (Never silently guesses) */}
      {clarifyState && (
        <div
          data-testid="quick-log-clarify"
          role="region"
          aria-label="Confirm category suggestion"
          className="p-3 rounded-[10px] border border-[var(--warning-border)] bg-[var(--warning-soft)]/50 space-y-2 text-xs"
        >
          <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
            <HelpCircle className="w-4 h-4 text-[var(--warning)] shrink-0" />
            <span>
              Where should {fmtMoney(clarifyState.amount, currency)} go? Tap one to save and remember:
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {(clarifyState.alternatives || []).map((alt, idx) => (
              <button
                key={`${alt.kind}-${alt.category}-${idx}`}
                type="button"
                data-testid={`quicklog-suggestion-${idx}`}
                onClick={() => {
                  setSelectedKind(alt.kind);
                  setSelectedCategory(alt.category);
                  setUserOverrode(true);
                  submitEntry({
                    kindToSave: alt.kind,
                    categoryToSave: alt.category,
                    learn: true,
                  });
                }}
                className="min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent)] cursor-pointer"
              >
                {alt.category} ({KIND_META[alt.kind]?.label || alt.kind})
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Undo Banner */}
      {undoBanner && (
        <div
          data-testid="quick-log-undo-banner"
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-[10px] border border-[var(--success-border)] bg-[var(--success-soft)] text-xs"
        >
          <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--success)]">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{undoBanner.label}</span>
          </span>
          <button
            type="button"
            data-testid="quick-log-undo-btn"
            onClick={handleUndo}
            className="min-h-[44px] px-3 rounded-[8px] border border-[var(--success-border)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Undo</span>
          </button>
        </div>
      )}
    </div>
  );
}
