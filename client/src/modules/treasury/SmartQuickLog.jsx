import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, RotateCcw, HelpCircle, CheckCircle2, AlertTriangle } from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import { KeyboardAvoidingContainer } from '../../components/mobile';
import { parseEntry, PARSER_KINDS } from './treasuryParser';
import {
  KIND_META,
  FOR_WHOM_OPTIONS,
  TREASURY_UPDATED_EVENT,
  fmtMoney,
  forWhomLabel,
  getCategoryIcon,
} from './treasuryUi';

export default function SmartQuickLog({
  categories = [],
  taxonomy = null,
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
  const [userSelectedType, setUserSelectedType] = useState(false);
  const [overrideConflict, setOverrideConflict] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedForWhom, setSelectedForWhom] = useState('');
  const [userOverrodeCat, setUserOverrodeCat] = useState(false);
  const [userOverrodeForWhom, setUserOverrodeForWhom] = useState(false);
  const [rememberMapping, setRememberMapping] = useState(false);
  const [saving, setSaving] = useState(false);
  const [clarifyState, setClarifyState] = useState(null);
  const [undoBanner, setUndoBanner] = useState(null);
  const inFlightKeyRef = useRef(null);
  const lastSubmitTextRef = useRef('');
  const undoTimerRef = useRef(null);
  const hadTextRef = useRef(false);

  const forWhomList = taxonomy?.forWhomOptions || FOR_WHOM_OPTIONS;

  const parsed = useMemo(() => {
    if (!text.trim()) return null;
    return parseEntry(text, {
      categories,
      learnedRules,
      historyMap,
      todayKey,
      source: 'manual',
      selectedType: selectedKind,
      userSelectedType,
      overrideConflict,
    });
  }, [
    text,
    categories,
    learnedRules,
    historyMap,
    todayKey,
    selectedKind,
    userSelectedType,
    overrideConflict,
  ]);

  const effectiveType = parsed?.conflict && !overrideConflict ? parsed.kind : selectedKind;

  // Categories dynamically filtered from shared taxonomy for the effective type (excludes legacy categories)
  const activeCategoriesForKind = useMemo(() => {
    const byType = taxonomy?.categoriesByType?.[effectiveType];
    if (Array.isArray(byType) && byType.length > 0) {
      return byType;
    }
    return (categories || []).filter(
      (c) =>
        !c.archived &&
        !c.hiddenForNewEntries &&
        !c.legacy &&
        (c.defaultKind || 'expense') === effectiveType
    );
  }, [taxonomy, categories, effectiveType]);

  const activeCategoryNames = useMemo(
    () => activeCategoriesForKind.map((c) => c.name),
    [activeCategoriesForKind]
  );

  // Synchronize detected preview unless explicitly overridden by user
  useEffect(() => {
    if (!text.trim()) {
      if (hadTextRef.current) {
        setUserSelectedType(false);
        setOverrideConflict(false);
        setUserOverrodeCat(false);
        setUserOverrodeForWhom(false);
        setSelectedForWhom('');
        setClarifyState(null);
        setRememberMapping(false);
        inFlightKeyRef.current = null;
        hadTextRef.current = false;
      }
      return;
    }
    hadTextRef.current = true;
    if (parsed) {
      if (!userSelectedType) {
        setSelectedKind(parsed.kind || 'expense');
      }
      if (!userOverrodeCat) {
        setSelectedCategory(parsed.category || activeCategoryNames[0] || '');
      }
      if (!userOverrodeForWhom) {
        setSelectedForWhom(parsed.forWhom || '');
      }
    }
  }, [text, parsed, userSelectedType, userOverrodeCat, userOverrodeForWhom, activeCategoryNames]);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    };
  }, []);

  const handleKindPick = (kind) => {
    setSelectedKind(kind);
    setUserSelectedType(true);
    setOverrideConflict(false);
    const matchingCats =
      taxonomy?.categoriesByType?.[kind] ||
      (categories || []).filter(
        (c) => !c.archived && !c.hiddenForNewEntries && !c.legacy && (c.defaultKind || 'expense') === kind
      );
    setSelectedCategory(matchingCats[0]?.name || '');
    setUserOverrodeCat(false);
  };

  const handleCategoryPick = (catName) => {
    setSelectedCategory(catName);
    setUserOverrodeCat(true);
  };

  const handleForWhomPick = (val) => {
    setSelectedForWhom(val);
    setUserOverrodeForWhom(true);
  };

  const triggerUndoTimer = () => {
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    undoTimerRef.current = setTimeout(() => {
      setUndoBanner(null);
    }, 10000);
  };

  const submitEntry = async ({
    kindToSave = parsed?.conflict && !overrideConflict ? parsed.kind : selectedKind,
    categoryToSave = selectedCategory || parsed?.category || '',
    forWhomToSave = selectedForWhom,
    learn = rememberMapping,
  } = {}) => {
    if (saving) return;
    if (!parsed || !parsed.amount || parsed.amount <= 0) {
      toast.error('Include an amount to log (for example: "2500 lunch").');
      return;
    }

    const userTouchedAny = userSelectedType || userOverrodeCat || userOverrodeForWhom || overrideConflict;
    if (parsed.needsClarification && !userTouchedAny && !learn) {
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
        type: kindToSave,
        kind: kindToSave,
        direction:
          kindToSave === 'income'
            ? 'income'
            : kindToSave === 'expense'
            ? 'expense'
            : 'transfer',
        category: categoryToSave,
        subcategory: parsed.subcategory || '',
        forWhom: forWhomToSave,
        note: parsed.note || text.trim(),
        merchant: parsed.merchant || categoryToSave || KIND_META[kindToSave]?.label || 'Entry',
        date: parsed.date || undefined,
        source: 'manual',
        confidence: userTouchedAny ? 1 : parsed.confidence,
        needsClarification: false,
        idempotencyKey: idemKey,
        matchedRuleId: parsed.matchedRule?.id || null,
        learnMapping: Boolean(learn),
        learnKeyword: parsed.note || '',
      });

      const savedTx = res.data?.data?.transaction;
      setText('');
      setClarifyState(null);
      setUserSelectedType(false);
      setOverrideConflict(false);
      setUserOverrodeCat(false);
      setUserOverrodeForWhom(false);
      setSelectedForWhom('');
      setRememberMapping(false);
      inFlightKeyRef.current = null;

      const labelParts = [
        KIND_META[kindToSave]?.label || kindToSave,
        categoryToSave || null,
        forWhomLabel(forWhomToSave) || null,
      ]
        .filter(Boolean)
        .join(' · ');

      setUndoBanner({
        id: savedTx?.id,
        label: `Saved: ${fmtMoney(parsed.amount, currency)} (${labelParts})`,
      });
      triggerUndoTimer();
      toast.success(`Saved: ${labelParts}`);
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
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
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

  const effectiveCategory = selectedCategory || parsed?.category || '';
  const detectedByLabel =
    parsed?.detectedBy === 'prefix'
      ? 'prefix'
      : parsed?.detectedBy === 'selected'
      ? 'selected button'
      : parsed?.detectedBy === 'learned'
      ? 'learned mapping'
      : parsed?.detectedBy === 'keyword'
      ? 'keyword'
      : parsed?.detectedBy === 'history'
      ? 'history'
      : 'default';

  return (
    <div data-testid="smart-quick-log" className="space-y-3 min-w-0">
      <form onSubmit={handleSubmitForm} className="space-y-2.5">
        <KeyboardAvoidingContainer>
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1 min-w-0">
              <input
                type="text"
                data-testid="quick-log-input"
                aria-label="Quick financial entry (amount and note)"
                placeholder='Try "2500 lunch", "+150000 salary", or "invest 20000"'
                value={text}
                onChange={(e) => setText(e.target.value)}
                className="w-full min-h-[48px] px-3.5 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-base sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
              />
            </div>
            <button
              type="submit"
              data-testid="quick-log-submit"
              disabled={saving || !text.trim()}
              className="min-h-[48px] px-4 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>{saving ? 'Saving…' : 'Log Entry'}</span>
            </button>
          </div>
        </KeyboardAvoidingContainer>

        {/* Live Capture Preview Chip (Never silent-saves; Enter confirms what you see here) */}
        {parsed && (
          <div
            data-testid="quick-log-preview"
            className="px-3 py-2 rounded-[10px] bg-[var(--bg-inset)] border border-[var(--border-default)] text-xs space-y-1.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                {KIND_META[effectiveType]?.label || effectiveType}
                {effectiveCategory ? ` · ${effectiveCategory}` : ''}
                {selectedForWhom ? ` · ${forWhomLabel(selectedForWhom)}` : ''}
                {` · ${fmtMoney(parsed.amount, currency)}`}
                {parsed.date ? ` · ${parsed.date}` : ''}
              </span>
              <span className="text-[11px] text-[var(--text-secondary)]">
                Detected by: <strong>{detectedByLabel}</strong>
                {parsed.needsClarification && !userSelectedType && !userOverrodeCat
                  ? ' (confirm before saving)'
                  : ' · Enter to save'}
              </span>
            </div>

            {parsed.conflict && !parsed.conflict.overridden && (
              <div
                data-testid="quick-log-conflict"
                className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-[8px] border border-[var(--warning-border)] bg-[var(--warning-soft)]/60 text-xs"
              >
                <span className="inline-flex items-center gap-1.5 text-[var(--text-primary)]">
                  <AlertTriangle className="w-3.5 h-3.5 text-[var(--warning)] shrink-0" />
                  <span>
                    Conflict: {KIND_META[parsed.conflict.selectedType]?.label} selected, but{' '}
                    {parsed.conflict.trigger} sets{' '}
                    <strong>{KIND_META[parsed.conflict.prefixType]?.label}</strong>.
                  </span>
                </span>
                <button
                  type="button"
                  data-testid="quick-log-conflict-override"
                  onClick={() => {
                    setOverrideConflict(true);
                    setSelectedKind(parsed.conflict.selectedType);
                  }}
                  className="px-2.5 py-1 rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent)] cursor-pointer"
                >
                  Use {KIND_META[parsed.conflict.selectedType]?.label} instead
                </button>
              </div>
            )}
          </div>
        )}

        {/* Type Selector Buttons */}
        <div
          data-testid="quick-log-kind-chips"
          role="group"
          aria-label="Entry type"
          className="flex flex-wrap gap-1.5"
        >
          {PARSER_KINDS.map((k) => {
            const meta = KIND_META[k];
            const Icon = meta.icon;
            const active = effectiveType === k;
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

        {/* Category Selector (filtered strictly from shared taxonomy for chosen type; legacy excluded) */}
        {compact ? (
          <div className="flex items-center gap-2">
            <label htmlFor="quick-log-category-select" className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] shrink-0">
              Category
            </label>
            <select
              id="quick-log-category-select"
              data-testid="quick-cat-select"
              aria-label="Category"
              value={effectiveCategory}
              onChange={(e) => handleCategoryPick(e.target.value)}
              className="flex-1 min-w-0 min-h-[44px] px-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-[var(--accent)] cursor-pointer"
            >
              <option value="">Optional / None</option>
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
              const catObj = activeCategoriesForKind.find((c) => c.name === catName);
              const Icon = getCategoryIcon(catObj?.icon, catName);
              const active = effectiveCategory === catName;
              return (
                <button
                  key={catName}
                  type="button"
                  data-testid={`quick-cat-${catName}`}
                  aria-pressed={active}
                  onClick={() => handleCategoryPick(active ? '' : catName)}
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

        {/* Optional For Whom Selector + Optional Remember Mapping toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="For whom">
            <span className="text-[11px] font-semibold text-[var(--text-muted)] mr-0.5">
              For whom:
            </span>
            {forWhomList.map((fw) => {
              const active = selectedForWhom === fw.value;
              return (
                <button
                  key={fw.value || 'none'}
                  type="button"
                  data-testid={`quick-forwhom-${fw.value || 'none'}`}
                  aria-pressed={active}
                  onClick={() => handleForWhomPick(fw.value)}
                  className={`min-h-[36px] px-2.5 rounded-[8px] border text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-tint)] text-[var(--accent-text)] font-semibold'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  {fw.label}
                </button>
              );
            })}
          </div>

          {parsed && parsed.note && (
            <label className="inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)] cursor-pointer select-none">
              <input
                type="checkbox"
                data-testid="quick-log-remember-checkbox"
                checked={rememberMapping}
                onChange={(e) => setRememberMapping(e.target.checked)}
                className="w-4 h-4 accent-[var(--accent)]"
              />
              <span>Remember mapping</span>
            </label>
          )}
        </div>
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
              Where should {fmtMoney(clarifyState.amount, currency)} go? Tap one to save:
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
                  setUserSelectedType(true);
                  setSelectedCategory(alt.category);
                  setUserOverrodeCat(true);
                  submitEntry({
                    kindToSave: alt.kind,
                    categoryToSave: alt.category,
                    learn: rememberMapping,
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

      {/* 10s Undo Banner */}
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
