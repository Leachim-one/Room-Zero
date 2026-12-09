import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Search,
  X,
  FileText,
  Trash2,
  Pencil,
  Check,
  RotateCcw,
  Layers,
  List,
  ArrowDownLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  ShieldCheck,
  History,
  RefreshCw,
} from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import SmartQuickLog from './SmartQuickLog';
import { PARSER_KINDS } from './treasuryParser';
import {
  KIND_META,
  FOR_WHOM_OPTIONS,
  TREASURY_UPDATED_EVENT,
  fmtMoney,
  forWhomLabel,
  getCategoryIcon,
  resolveDatePresetRange,
} from './treasuryUi';

const METRIC_BUCKET_LABEL = {
  income: 'Earned',
  expense: 'Spent',
  investment: 'Invested',
  savings: 'Saved',
  transfer: 'Transfers',
};

const DATE_PRESETS = [
  { id: 'all', label: 'All dates' },
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: 'last7', label: 'Last 7 days' },
  { id: 'last30', label: 'Last 30 days' },
  { id: 'thisMonth', label: 'This month' },
  { id: 'lastMonth', label: 'Last month' },
  { id: 'custom', label: 'Custom range' },
];

function csvParamToArray(raw) {
  if (!raw) return [];
  return String(raw)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export default function LedgerCaptureTab({
  data,
  period,
  onPeriodChange,
  onRefreshOverview,
}) {
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const todayKey = data?.todayKey || '2026-12-01';
  const currency = data?.savingsPolicy?.defaultCurrency || 'NGN';
  const categories = data?.categories || [];
  const taxonomy = data?.taxonomy || null;
  const activeCategories = useMemo(
    () => categories.filter((c) => !c.archived && !c.hiddenForNewEntries && !c.legacy),
    [categories]
  );

  // URL-synced Spending Log filter state (T7)
  const q = searchParams.get('q') || '';
  const datePreset = searchParams.get('datePreset') || 'all';
  const fromParam = searchParams.get('from') || '';
  const toParam = searchParams.get('to') || '';
  const selectedKinds = useMemo(
    () => csvParamToArray(searchParams.get('kinds')),
    [searchParams]
  );
  const selectedCats = useMemo(
    () => csvParamToArray(searchParams.get('categories')),
    [searchParams]
  );
  const minAmount = searchParams.get('min') || '';
  const maxAmount = searchParams.get('max') || '';
  const sortMode = searchParams.get('sort') || 'newest';
  const viewMode = searchParams.get('view') || 'grouped'; // 'grouped' | 'flat'
  const page = Math.max(1, Number(searchParams.get('page') || 1));

  const effectiveRange = useMemo(() => {
    if (datePreset === 'custom') return { from: fromParam, to: toParam };
    if (datePreset === 'all') return { from: '', to: '' };
    return resolveDatePresetRange(datePreset, todayKey);
  }, [datePreset, fromParam, toParam, todayKey]);

  const updateFilterParams = useCallback(
    (patch, { resetPage = true } = {}) => {
      const next = new URLSearchParams(searchParams);
      if (resetPage) next.delete('page');
      for (const [k, v] of Object.entries(patch)) {
        if (v === null || v === undefined || v === '' || (Array.isArray(v) && v.length === 0)) {
          next.delete(k);
        } else if (Array.isArray(v)) {
          next.set(k, v.join(','));
        } else {
          next.set(k, String(v));
        }
      }
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  // Filtered list data fetched cleanly from server
  const [listState, setListState] = useState({
    loading: true,
    transactions: [],
    totalCount: 0,
    filteredCount: 0,
    filteredTotal: 0,
    totalPages: 1,
  });

  // Alert parser state
  const [alertOpen, setAlertOpen] = useState(false);
  const [alertText, setAlertText] = useState('');
  const [parsedPreview, setParsedPreview] = useState(null);
  const [parsingAlert, setParsingAlert] = useState(false);

  // Row edit, re-type confirmation, delete-undo, bulk, review & reset-test-data state
  const [editingId, setEditingId] = useState(null);
  const [editDraft, setEditDraft] = useState({
    amount: '',
    kind: 'expense',
    category: 'Food and drink',
    forWhom: '',
    note: '',
    date: '',
    rememberMapping: false,
  });
  const [retypeConfirmId, setRetypeConfirmId] = useState(null);
  const [expandedHistoryId, setExpandedHistoryId] = useState(null);
  const [deletedUndo, setDeletedUndo] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkCat, setBulkCat] = useState('');
  const [bulkKind, setBulkKind] = useState('');

  // Review suspicious / re-typed / legacy entries state
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewData, setReviewData] = useState({ flaggedTransactions: [], flaggedRules: [] });
  const [reviewTxSelections, setReviewTxSelections] = useState({});
  const [reviewRuleSelections, setReviewRuleSelections] = useState({});

  // Reset test data state
  const [resetOpen, setResetOpen] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState('');
  const [resetSeedMode, setResetSeedMode] = useState('empty');

  const fetchFilteredTransactions = useCallback(async () => {
    setListState((prev) => ({ ...prev, loading: true }));
    try {
      const qs = new URLSearchParams();
      if (q) qs.set('q', q);
      if (effectiveRange.from) qs.set('from', effectiveRange.from);
      if (effectiveRange.to) qs.set('to', effectiveRange.to);
      if (selectedKinds.length > 0) qs.set('kinds', selectedKinds.join(','));
      if (selectedCats.length > 0) qs.set('categories', selectedCats.join(','));
      if (minAmount) qs.set('minAmount', minAmount);
      if (maxAmount) qs.set('maxAmount', maxAmount);
      qs.set('sort', sortMode);
      qs.set('page', String(page));
      qs.set('limit', '50');

      const res = await api.get(`/treasury/transactions?${qs.toString()}`);
      const d = res.data?.data || {};
      setListState({
        loading: false,
        transactions: d.transactions || [],
        totalCount: d.totalCount ?? 0,
        filteredCount: d.filteredCount ?? (d.transactions?.length || 0),
        filteredTotal: d.filteredTotal ?? 0,
        totalPages: d.totalPages ?? 1,
      });
    } catch {
      setListState((prev) => ({ ...prev, loading: false }));
    }
  }, [
    q,
    effectiveRange.from,
    effectiveRange.to,
    selectedKinds,
    selectedCats,
    minAmount,
    maxAmount,
    sortMode,
    page,
  ]);

  useEffect(() => {
    fetchFilteredTransactions();
  }, [fetchFilteredTransactions]);

  useEffect(() => {
    const handler = () => fetchFilteredTransactions();
    window.addEventListener(TREASURY_UPDATED_EVENT, handler);
    return () => window.removeEventListener(TREASURY_UPDATED_EVENT, handler);
  }, [fetchFilteredTransactions]);

  const handleClearAllFilters = () => {
    setSearchParams(new URLSearchParams(), { replace: true });
  };

  const toggleKindFilter = (kind) => {
    const exists = selectedKinds.includes(kind);
    const next = exists
      ? selectedKinds.filter((k) => k !== kind)
      : [...selectedKinds, kind];
    updateFilterParams({ kinds: next });
  };

  const toggleCatFilter = (catName) => {
    const exists = selectedCats.includes(catName);
    const next = exists
      ? selectedCats.filter((c) => c !== catName)
      : [...selectedCats, catName];
    updateFilterParams({ categories: next });
  };

  const handleParseAlert = async (saveNow = false) => {
    if (!alertText.trim()) return;
    setParsingAlert(true);
    try {
      const res = await api.post('/treasury/parse-alert', {
        text: alertText.trim(),
        save: saveNow,
      });
      setParsedPreview(res.data?.data?.parsed || null);
      if (saveNow) {
        setAlertText('');
        setParsedPreview(null);
        toast.success('Bank alert parsed and logged.');
        await Promise.all([onRefreshOverview(), fetchFilteredTransactions()]);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not parse text.');
    } finally {
      setParsingAlert(false);
    }
  };

  const beginEditRow = (tx) => {
    setEditingId(tx.id);
    setRetypeConfirmId(null);
    setEditDraft({
      amount: String(tx.amount),
      kind: tx.kind || 'expense',
      category: tx.category || '',
      forWhom: tx.forWhom || '',
      note: tx.note || '',
      date: tx.date || todayKey,
      rememberMapping: false,
    });
  };

  const commitSaveEditRow = async (tx) => {
    try {
      await api.patch(`/treasury/transactions/${tx.id}`, {
        amount: Number(editDraft.amount) || tx.amount,
        type: editDraft.kind,
        kind: editDraft.kind,
        category: editDraft.category,
        forWhom: editDraft.forWhom,
        note: editDraft.note,
        date: editDraft.date,
        learnMapping: Boolean(editDraft.rememberMapping),
        learnKeyword: editDraft.note || tx.note,
      });
      setEditingId(null);
      setRetypeConfirmId(null);
      toast.success('Entry updated.');
      await Promise.all([onRefreshOverview(), fetchFilteredTransactions()]);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not update entry.');
    }
  };

  const handleSaveEditClick = (tx) => {
    const oldKind = tx.kind || 'expense';
    if (editDraft.kind !== oldKind && retypeConfirmId !== tx.id) {
      setRetypeConfirmId(tx.id);
      return;
    }
    commitSaveEditRow(tx);
  };

  const loadReviewEntries = async () => {
    setReviewLoading(true);
    try {
      const res = await api.get('/treasury/review-entries');
      const d = res.data?.data || { flaggedTransactions: [], flaggedRules: [] };
      setReviewData(d);
      const txSel = {};
      for (const item of d.flaggedTransactions || []) {
        txSel[item.id] = {
          checked: true,
          type: item.suggestion?.type || item.kind,
          category: item.suggestion?.category || item.category || '',
          forWhom: item.suggestion?.forWhom ?? item.forWhom ?? '',
        };
      }
      const ruleSel = {};
      for (const r of d.flaggedRules || []) {
        ruleSel[r.id] = {
          checked: true,
          keyword: r.suggestion?.keyword || r.keyword,
          kind: r.suggestion?.kind || r.kind,
          category: r.suggestion?.category || r.category || '',
          forWhom: r.suggestion?.forWhom ?? r.forWhom ?? '',
        };
      }
      setReviewTxSelections(txSel);
      setReviewRuleSelections(ruleSel);
    } catch {
      toast.error('Could not load review entries.');
    } finally {
      setReviewLoading(false);
    }
  };

  const handleToggleReview = async () => {
    const next = !reviewOpen;
    setReviewOpen(next);
    if (next) await loadReviewEntries();
  };

  const handleApplyReviewFixes = async () => {
    const transactionFixes = Object.entries(reviewTxSelections)
      .filter(([, v]) => v.checked)
      .map(([id, v]) => ({
        id,
        type: v.type,
        kind: v.type,
        category: v.category,
        forWhom: v.forWhom,
      }));
    const ruleFixes = Object.entries(reviewRuleSelections)
      .filter(([, v]) => v.checked)
      .map(([id, v]) => ({
        id,
        keyword: v.keyword,
        kind: v.kind,
        category: v.category,
        forWhom: v.forWhom,
      }));
    if (transactionFixes.length === 0 && ruleFixes.length === 0) {
      toast.error('Select at least one fix to approve.');
      return;
    }
    try {
      const res = await api.post('/treasury/review-entries/apply', {
        transactionFixes,
        ruleFixes,
      });
      const rData = res.data?.data || {};
      toast.success(
        `Applied ${rData.updatedTransactions || 0} entry fix(es) and ${rData.updatedRules || 0} mapping fix(es).`
      );
      setReviewOpen(false);
      await Promise.all([onRefreshOverview(), fetchFilteredTransactions()]);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not apply review fixes.');
    }
  };

  const handleResetTestData = async () => {
    if (resetConfirmText !== 'RESET') {
      toast.error('Type RESET exactly to reset test data.');
      return;
    }
    try {
      await api.post('/treasury/reset-test-data', {
        confirmation: 'RESET',
        seedFixture: resetSeedMode,
      });
      setResetConfirmText('');
      setResetOpen(false);
      toast.success(
        resetSeedMode === 'clean'
          ? 'Test data reset and clean fixture loaded (backup saved).'
          : 'Test data cleared cleanly (backup saved).'
      );
      await Promise.all([onRefreshOverview(), fetchFilteredTransactions()]);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not reset test data.');
    }
  };

  const handleDeleteTx = async (tx) => {
    try {
      await api.delete(`/treasury/transactions/${tx.id}`);
      setDeletedUndo(tx);
      setSelectedIds((prev) => prev.filter((id) => id !== tx.id));
      toast.info('Transaction deleted.');
      await Promise.all([onRefreshOverview(), fetchFilteredTransactions()]);
    } catch {
      toast.error('Could not delete transaction.');
    }
  };

  const handleUndoDelete = async () => {
    if (!deletedUndo) return;
    try {
      await api.post('/treasury/transactions', {
        amount: deletedUndo.amount,
        currency: deletedUndo.currency || currency,
        kind: deletedUndo.kind || 'expense',
        direction: deletedUndo.direction || 'expense',
        category: deletedUndo.category,
        subcategory: deletedUndo.subcategory || '',
        recipient: deletedUndo.recipient || 'me',
        note: deletedUndo.note || '',
        merchant: deletedUndo.merchant || '',
        date: deletedUndo.date,
      });
      setDeletedUndo(null);
      toast.success('Transaction restored.');
      await Promise.all([onRefreshOverview(), fetchFilteredTransactions()]);
    } catch {
      toast.error('Could not restore entry.');
    }
  };

  const handleBulkApply = async () => {
    if (selectedIds.length === 0 || (!bulkCat && !bulkKind)) return;
    try {
      const updates = {};
      if (bulkKind) updates.kind = bulkKind;
      if (bulkCat) updates.category = bulkCat;
      await api.patch('/treasury/transactions/bulk', { ids: selectedIds, updates });
      setSelectedIds([]);
      setBulkCat('');
      setBulkKind('');
      toast.success('Selected entries updated.');
      await Promise.all([onRefreshOverview(), fetchFilteredTransactions()]);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Bulk update failed.');
    }
  };

  // Unfiltered period totals (T8: strictly unaffected by Spending Log search/date/kind filters)
  const periodMetrics = data?.metrics?.period || data?.metrics?.month || {};
  const totalsByCategory = data?.totalsByCategory || periodMetrics.byCategory || {};
  const categoryTotalRows = useMemo(
    () =>
      Object.entries(totalsByCategory)
        .filter(([, amt]) => Number(amt || 0) > 0)
        .sort((a, b) => b[1] - a[1]),
    [totalsByCategory]
  );

  // Day-by-day grouping for viewMode === 'grouped' with signed NET subtotal (inflows - outflows)
  const groupedDays = useMemo(() => {
    const map = new Map();
    for (const tx of listState.transactions) {
      const dk = tx.date || 'Unknown';
      if (!map.has(dk)) {
        map.set(dk, { date: dk, items: [], netMinor: 0, transferMinor: 0 });
      }
      const grp = map.get(dk);
      grp.items.push(tx);
      const minor = tx.amountMinor ?? Math.round((tx.amount || 0) * 100);
      if (tx.kind === 'income') grp.netMinor += minor;
      else if (tx.kind === 'expense') grp.netMinor -= minor;
      else grp.transferMinor += minor;
    }
    return [...map.values()];
  }, [listState.transactions]);

  const activeFilterChips = useMemo(() => {
    const chips = [];
    if (q) chips.push({ key: 'q', label: `Search: "${q}"`, clear: () => updateFilterParams({ q: '' }) });
    if (datePreset !== 'all') {
      chips.push({
        key: 'date',
        label:
          datePreset === 'custom'
            ? `Date: ${fromParam || '...'} to ${toParam || '...'}`
            : `Date: ${DATE_PRESETS.find((p) => p.id === datePreset)?.label || datePreset}`,
        clear: () => updateFilterParams({ datePreset: '', from: '', to: '' }),
      });
    }
    for (const k of selectedKinds) {
      chips.push({
        key: `kind:${k}`,
        label: `Kind: ${KIND_META[k]?.label || k}`,
        clear: () => toggleKindFilter(k),
      });
    }
    for (const c of selectedCats) {
      chips.push({
        key: `cat:${c}`,
        label: `Category: ${c}`,
        clear: () => toggleCatFilter(c),
      });
    }
    if (minAmount) {
      chips.push({
        key: 'min',
        label: `Min: ${fmtMoney(Number(minAmount), currency)}`,
        clear: () => updateFilterParams({ min: '' }),
      });
    }
    if (maxAmount) {
      chips.push({
        key: 'max',
        label: `Max: ${fmtMoney(Number(maxAmount), currency)}`,
        clear: () => updateFilterParams({ max: '' }),
      });
    }
    return chips;
  }, [q, datePreset, fromParam, toParam, selectedKinds, selectedCats, minAmount, maxAmount, currency]);

  const recentThree = (data?.transactions || []).slice(0, 3);

  const reviewSummary = data?.reviewSummary || { flaggedTxCount: 0, flaggedRuleCount: 0, totalFlagged: 0 };

  const renderTransactionRow = (tx) => {
    const kindKey = tx.kind || 'expense';
    const meta = KIND_META[kindKey] || KIND_META.expense;
    const KindIcon = meta.icon;
    const catObj = categories.find((c) => c.name === tx.category);
    const CatIcon = getCategoryIcon(catObj?.icon, tx.category);
    const isEditing = editingId === tx.id;
    const isConfirmingRetype = retypeConfirmId === tx.id;
    const isHistoryOpen = expandedHistoryId === tx.id;
    const checked = selectedIds.includes(tx.id);
    const fwText = forWhomLabel(tx.forWhom);
    const retypeEffectAmt = fmtMoney(Number(editDraft.amount) || tx.amount, tx.currency || currency);

    return (
      <div
        key={tx.id}
        data-testid={`tx-row-${tx.id}`}
        className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3 sm:p-3.5 text-xs space-y-2.5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0 w-full sm:flex-1">
            <label className="min-w-[44px] min-h-[44px] -ml-1.5 inline-flex items-center justify-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={checked}
                aria-label={`Select ${tx.category || meta.label} entry`}
                onChange={(e) => {
                  setSelectedIds((prev) =>
                    e.target.checked ? [...prev, tx.id] : prev.filter((id) => id !== tx.id)
                  );
                }}
                className="w-4 h-4 accent-[var(--accent)] cursor-pointer"
              />
            </label>

            <span
              className="w-9 h-9 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-center shrink-0"
              style={catObj?.color ? { borderColor: `${catObj.color}55` } : undefined}
            >
              <CatIcon className="w-4 h-4 text-[var(--accent)]" />
            </span>

            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-semibold text-[var(--text-primary)] truncate">
                  {tx.category || meta.label}
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] border text-[11px] font-semibold ${meta.badgeClass}`}
                >
                  <KindIcon className="w-3 h-3 shrink-0" />
                  <span>{meta.label}</span>
                </span>
                {fwText && (
                  <span
                    data-testid={`tx-forwhom-${tx.id}`}
                    className="inline-flex items-center px-2 py-0.5 rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-[11px] font-medium text-[var(--text-secondary)]"
                  >
                    for {fwText}
                  </span>
                )}
                {tx.isLegacyCategory && (
                  <span
                    data-testid={`tx-legacy-badge-${tx.id}`}
                    className="inline-flex items-center px-1.5 py-0.5 rounded-[6px] border border-[var(--warning-border)] bg-[var(--warning-soft)]/60 text-[10px] font-semibold text-[var(--warning)]"
                  >
                    legacy
                  </span>
                )}
                {tx.retyped && (
                  <button
                    type="button"
                    data-testid={`tx-edited-badge-${tx.id}`}
                    onClick={() => setExpandedHistoryId(isHistoryOpen ? null : tx.id)}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[6px] border border-[var(--warning-border)] bg-[var(--warning-soft)] text-[10px] font-semibold text-[var(--warning)] cursor-pointer"
                    title="View edit history"
                  >
                    <History className="w-3 h-3" />
                    <span>edited</span>
                  </button>
                )}
                {tx.subcategory && (
                  <span className="text-[11px] text-[var(--text-muted)]">· {tx.subcategory}</span>
                )}
              </div>
              <div className="text-[var(--text-secondary)] truncate">
                <span>{tx.date}</span>
                {tx.note ? <span> · {tx.note}</span> : null}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-1.5 shrink-0 pl-11 sm:pl-0 sm:ml-auto">
            <span
              className={`font-mono font-bold tabular-nums text-sm text-right min-w-[84px] ${meta.amountClass}`}
            >
              {meta.sign}
              {fmtMoney(tx.amount, tx.currency || currency)}
            </span>

            <button
              type="button"
              onClick={() => (isEditing ? setEditingId(null) : beginEditRow(tx))}
              aria-label="Edit transaction"
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-[10px] text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <Pencil className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => handleDeleteTx(tx)}
              aria-label="Delete transaction"
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-[10px] text-[var(--text-muted)] hover:bg-[var(--danger-tint)] hover:text-[var(--danger-text)] cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Decrypted Edit History Viewer */}
        {isHistoryOpen && Array.isArray(tx.editHistory) && tx.editHistory.length > 0 && (
          <div className="p-2.5 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-1 text-[11px]">
            <div className="font-semibold text-[var(--text-primary)]">Edit history</div>
            {tx.editHistory.map((ev, idx) => (
              <div key={idx} className="text-[var(--text-secondary)] font-mono">
                {String(ev.at || '').slice(0, 16)} · {(ev.changes || []).map((c) => `${c.field}: ${c.from || 'none'} -> ${c.to || 'none'}`).join(', ')}
              </div>
            ))}
          </div>
        )}

        {/* Inline Edit & Guardrailed Re-typing Controls */}
        {isEditing && (
          <div className="space-y-2.5 pt-2 border-t border-[var(--border-subtle)]">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="number"
                inputMode="decimal"
                min="1"
                step="any"
                value={editDraft.amount}
                onChange={(e) => setEditDraft((p) => ({ ...p, amount: e.target.value }))}
                aria-label="Edit amount"
                className="sm:col-span-2 min-h-[44px] px-2.5 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] font-mono text-base sm:text-xs text-[var(--text-primary)]"
              />
              <select
                value={editDraft.kind}
                onChange={(e) => {
                  setRetypeConfirmId(null);
                  setEditDraft((p) => ({ ...p, kind: e.target.value }));
                }}
                aria-label="Edit type"
                className="sm:col-span-2 min-h-[44px] px-2.5 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs text-[var(--text-primary)]"
              >
                {PARSER_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {KIND_META[k].label}
                  </option>
                ))}
              </select>
              <select
                value={editDraft.category}
                onChange={(e) => setEditDraft((p) => ({ ...p, category: e.target.value }))}
                aria-label="Edit category"
                className="sm:col-span-3 min-h-[44px] px-2.5 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs text-[var(--text-primary)]"
              >
                <option value="">Optional / None</option>
                {tx.isLegacyCategory && editDraft.category === tx.category && (
                  <option value={tx.category}>{tx.category} (legacy)</option>
                )}
                {activeCategories.map((c) => (
                  <option key={c.slug} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                value={editDraft.forWhom}
                onChange={(e) => setEditDraft((p) => ({ ...p, forWhom: e.target.value }))}
                aria-label="Edit for whom"
                className="sm:col-span-2 min-h-[44px] px-2.5 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs text-[var(--text-primary)]"
              >
                {FOR_WHOM_OPTIONS.map((fw) => (
                  <option key={fw.value || 'none'} value={fw.value}>
                    {fw.value ? `For: ${fw.label}` : 'For: None'}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={editDraft.note}
                onChange={(e) => setEditDraft((p) => ({ ...p, note: e.target.value }))}
                aria-label="Edit note"
                className="sm:col-span-3 min-h-[44px] px-2.5 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs text-[var(--text-primary)]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={Boolean(editDraft.rememberMapping)}
                  onChange={(e) => setEditDraft((p) => ({ ...p, rememberMapping: e.target.checked }))}
                  className="w-4 h-4 accent-[var(--accent)]"
                />
                <span>Remember this mapping (off by default when editing)</span>
              </label>

              {!isConfirmingRetype && (
                <button
                  type="button"
                  data-testid={`save-edit-tx-${tx.id}`}
                  onClick={() => handleSaveEditClick(tx)}
                  className="min-h-[44px] px-4 rounded-[8px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>Save</span>
                </button>
              )}
            </div>

            {isConfirmingRetype && (
              <div
                data-testid="retype-confirm-box"
                className="p-3 rounded-[8px] border border-[var(--warning-border)] bg-[var(--warning-soft)]/70 flex flex-wrap items-center justify-between gap-2"
              >
                <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                  <AlertTriangle className="w-4 h-4 text-[var(--warning)] shrink-0" />
                  <span>
                    This moves {retypeEffectAmt} out of {METRIC_BUCKET_LABEL[tx.kind || 'expense']} and into{' '}
                    {METRIC_BUCKET_LABEL[editDraft.kind]}.
                  </span>
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    data-testid="confirm-retype-btn"
                    onClick={() => commitSaveEditRow(tx)}
                    className="min-h-[38px] px-3 rounded-[8px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold cursor-pointer"
                  >
                    Confirm re-type
                  </button>
                  <button
                    type="button"
                    onClick={() => setRetypeConfirmId(null)}
                    className="min-h-[38px] px-3 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs text-[var(--text-secondary)] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div data-testid="treasury-ledger-tab" className="space-y-6">
      {/* 1. Capture Card First: Smart Quick Log + Recent Entries + Collapsible Bank Alert Parser */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <section className="lg:col-span-7 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                Smart Capture
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Live preview as you type. Press Enter or Log Entry to confirm.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                data-testid="review-entries-toggle"
                onClick={handleToggleReview}
                className={`min-h-[38px] px-3 rounded-[10px] border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                  reviewSummary.totalFlagged > 0
                    ? 'border-[var(--warning-border)] bg-[var(--warning-soft)]/70 text-[var(--warning)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-secondary)]'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Review entries
                  {reviewSummary.totalFlagged > 0 ? ` (${reviewSummary.totalFlagged})` : ''}
                </span>
              </button>
              <button
                type="button"
                data-testid="reset-test-data-toggle"
                onClick={() => setResetOpen((v) => !v)}
                className="min-h-[38px] px-2.5 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Reset test data</span>
              </button>
            </div>
          </div>

          <SmartQuickLog
            categories={categories}
            taxonomy={taxonomy}
            learnedRules={data?.parserRules || []}
            historyMap={data?.historyMap || {}}
            todayKey={todayKey}
            currency={currency}
            onSaved={async () => {
              await Promise.all([onRefreshOverview(), fetchFilteredTransactions()]);
            }}
          />

          {recentThree.length > 0 && (
            <div className="pt-2 border-t border-[var(--border-subtle)] space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Latest Entries
              </div>
              <div className="space-y-1.5">
                {recentThree.map((r) => {
                  const km = KIND_META[r.kind || 'expense'] || KIND_META.expense;
                  return (
                    <div
                      key={r.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[8px] bg-[var(--bg-inset)] text-xs"
                    >
                      <span className="truncate text-[var(--text-secondary)]">
                        <strong className="text-[var(--text-primary)]">{r.category || km.label}</strong>
                        {r.forWhom ? ` · for ${forWhomLabel(r.forWhom)}` : ''}
                        {r.note ? ` · ${r.note}` : ''}
                      </span>
                      <span className={`font-mono font-semibold tabular-nums shrink-0 ${km.amountClass}`}>
                        {km.sign}
                        {fmtMoney(r.amount, r.currency || currency)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        <section className="lg:col-span-5 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)] flex flex-col justify-between gap-3">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-[var(--accent)] shrink-0" />
                <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                  Paste Bank Alert or SMS
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setAlertOpen((v) => !v)}
                className="min-h-[44px] px-2.5 rounded-[8px] text-xs font-semibold text-[var(--accent-text)] lg:hidden cursor-pointer"
              >
                {alertOpen ? 'Hide' : 'Open'}
              </button>
            </div>
            <div className={`${alertOpen ? 'block' : 'hidden lg:block'} space-y-2.5`}>
              <textarea
                rows={4}
                value={alertText}
                onChange={(e) => setAlertText(e.target.value)}
                placeholder="Paste a GTBank, OPay, Kuda, Access debit/credit alert or natural entry..."
                className="w-full p-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-xs text-[var(--text-primary)]"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={parsingAlert}
                  onClick={() => handleParseAlert(false)}
                  className="min-h-[44px] px-3.5 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-elevated)] text-xs font-semibold text-[var(--text-primary)] cursor-pointer"
                >
                  Preview Parse
                </button>
                <button
                  type="button"
                  disabled={parsingAlert}
                  onClick={() => handleParseAlert(true)}
                  className="min-h-[44px] px-4 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold cursor-pointer"
                >
                  Parse &amp; Log
                </button>
              </div>
              {parsedPreview && (
                <div className="p-3 rounded-[10px] bg-[var(--bg-inset)] border border-[var(--accent-border)] text-xs space-y-0.5">
                  <div className="font-semibold text-[var(--text-primary)]">
                    {(parsedPreview.kind || parsedPreview.direction).toUpperCase()} ·{' '}
                    {fmtMoney(parsedPreview.amount, currency)} · {parsedPreview.category}
                  </div>
                  <div className="text-[var(--text-muted)]">
                    Note: {parsedPreview.note || parsedPreview.merchant} · Confidence:{' '}
                    {Math.round((parsedPreview.confidence || 0) * 100)}%
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* Review Suspicious / Legacy / Re-typed Entries Drawer (Never changes anything without approval) */}
      {reviewOpen && (
        <section
          data-testid="review-entries-panel"
          className="rounded-[14px] border border-[var(--warning-border)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)] space-y-4 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                Review Entries &amp; Learned Mappings
              </h2>
              <p className="text-[var(--text-muted)]">
                These entries look inconsistent with their category or note, use a legacy category, or were re-typed manually. Approve only what you want fixed.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setReviewOpen(false)}
              className="min-h-[38px] px-3 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] font-semibold cursor-pointer"
            >
              Close
            </button>
          </div>

          {reviewLoading ? (
            <div className="py-4 text-center text-[var(--text-muted)]">Checking entries…</div>
          ) : (reviewData.flaggedTransactions || []).length === 0 && (reviewData.flaggedRules || []).length === 0 ? (
            <div className="p-4 rounded-[10px] border border-dashed border-[var(--border-subtle)] text-center text-[var(--text-muted)]">
              No suspicious entries or legacy mappings found. Everything looks clean.
            </div>
          ) : (
            <div className="space-y-4">
              {(reviewData.flaggedTransactions || []).length > 0 && (
                <div className="space-y-2">
                  <div className="font-semibold text-[var(--text-primary)]">
                    Flagged Entries ({reviewData.flaggedTransactions.length})
                  </div>
                  {reviewData.flaggedTransactions.map((tx) => {
                    const sel = reviewTxSelections[tx.id] || {};
                    return (
                      <div
                        key={tx.id}
                        data-testid={`review-tx-${tx.id}`}
                        className="p-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="inline-flex items-center gap-2 font-semibold text-[var(--text-primary)] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(sel.checked)}
                              onChange={(e) =>
                                setReviewTxSelections((p) => ({
                                  ...p,
                                  [tx.id]: { ...sel, checked: e.target.checked },
                                }))
                              }
                              className="w-4 h-4 accent-[var(--accent)]"
                            />
                            <span>
                              {tx.date} · {fmtMoney(tx.amount, tx.currency || currency)} · &ldquo;{tx.note || tx.merchant}&rdquo;
                            </span>
                          </label>
                          <span className="text-[11px] text-[var(--warning)] font-medium">
                            {(tx.reasons || []).join(' · ')}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pl-6">
                          <select
                            aria-label="Suggested type"
                            value={sel.type || tx.kind}
                            onChange={(e) =>
                              setReviewTxSelections((p) => ({
                                ...p,
                                [tx.id]: { ...sel, type: e.target.value },
                              }))
                            }
                            className="min-h-[38px] px-2.5 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs"
                          >
                            {PARSER_KINDS.map((k) => (
                              <option key={k} value={k}>
                                {KIND_META[k].label}
                              </option>
                            ))}
                          </select>
                          <select
                            aria-label="Suggested category"
                            value={sel.category || ''}
                            onChange={(e) =>
                              setReviewTxSelections((p) => ({
                                ...p,
                                [tx.id]: { ...sel, category: e.target.value },
                              }))
                            }
                            className="min-h-[38px] px-2.5 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs"
                          >
                            <option value="">Optional / None</option>
                            {activeCategories.map((c) => (
                              <option key={c.slug} value={c.name}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                          <select
                            aria-label="Suggested for whom"
                            value={sel.forWhom || ''}
                            onChange={(e) =>
                              setReviewTxSelections((p) => ({
                                ...p,
                                [tx.id]: { ...sel, forWhom: e.target.value },
                              }))
                            }
                            className="min-h-[38px] px-2.5 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs"
                          >
                            {FOR_WHOM_OPTIONS.map((fw) => (
                              <option key={fw.value || 'none'} value={fw.value}>
                                {fw.value ? `For: ${fw.label}` : 'For: None'}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {(reviewData.flaggedRules || []).length > 0 && (
                <div className="space-y-2">
                  <div className="font-semibold text-[var(--text-primary)]">
                    Flagged Learned Mappings ({reviewData.flaggedRules.length})
                  </div>
                  {reviewData.flaggedRules.map((r) => {
                    const sel = reviewRuleSelections[r.id] || {};
                    return (
                      <div
                        key={r.id}
                        data-testid={`review-rule-${r.id}`}
                        className="p-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="inline-flex items-center gap-2 font-semibold text-[var(--text-primary)] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(sel.checked)}
                              onChange={(e) =>
                                setReviewRuleSelections((p) => ({
                                  ...p,
                                  [r.id]: { ...sel, checked: e.target.checked },
                                }))
                              }
                              className="w-4 h-4 accent-[var(--accent)]"
                            />
                            <span>
                              Rule &ldquo;{r.keyword}&rdquo; → {r.category} ({r.kind})
                            </span>
                          </label>
                          <span className="text-[11px] text-[var(--warning)] font-medium">
                            {(r.reasons || []).join(' · ')}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 pl-6">
                          <input
                            type="text"
                            aria-label="Clean keyword"
                            value={sel.keyword || ''}
                            onChange={(e) =>
                              setReviewRuleSelections((p) => ({
                                ...p,
                                [r.id]: { ...sel, keyword: e.target.value },
                              }))
                            }
                            className="min-h-[38px] px-2.5 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs"
                          />
                          <select
                            aria-label="Rule type"
                            value={sel.kind || 'expense'}
                            onChange={(e) =>
                              setReviewRuleSelections((p) => ({
                                ...p,
                                [r.id]: { ...sel, kind: e.target.value },
                              }))
                            }
                            className="min-h-[38px] px-2.5 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs"
                          >
                            {PARSER_KINDS.map((k) => (
                              <option key={k} value={k}>
                                {KIND_META[k].label}
                              </option>
                            ))}
                          </select>
                          <select
                            aria-label="Rule category"
                            value={sel.category || ''}
                            onChange={(e) =>
                              setReviewRuleSelections((p) => ({
                                ...p,
                                [r.id]: { ...sel, category: e.target.value },
                              }))
                            }
                            className="min-h-[38px] px-2.5 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs"
                          >
                            {activeCategories.map((c) => (
                              <option key={c.slug} value={c.name}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                          <select
                            aria-label="Rule for whom"
                            value={sel.forWhom || ''}
                            onChange={(e) =>
                              setReviewRuleSelections((p) => ({
                                ...p,
                                [r.id]: { ...sel, forWhom: e.target.value },
                              }))
                            }
                            className="min-h-[38px] px-2.5 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs"
                          >
                            {FOR_WHOM_OPTIONS.map((fw) => (
                              <option key={fw.value || 'none'} value={fw.value}>
                                {fw.value ? `For: ${fw.label}` : 'For: None'}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
                <button
                  type="button"
                  data-testid="review-apply-approved-btn"
                  onClick={handleApplyReviewFixes}
                  className="min-h-[44px] px-4 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] font-semibold cursor-pointer"
                >
                  Apply approved fixes
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Reset Test Data Panel (Guarded; takes DB backup first) */}
      {resetOpen && (
        <section
          data-testid="reset-test-data-panel"
          className="rounded-[14px] border border-[var(--danger-border)] bg-[var(--danger-soft)]/30 p-4 space-y-3 text-xs"
        >
          <div className="font-semibold text-[var(--text-primary)]">
            Reset Test Data (creates automatic JSON backup first)
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="radio"
                name="resetSeedMode"
                checked={resetSeedMode === 'empty'}
                onChange={() => setResetSeedMode('empty')}
              />
              <span>Start completely blank</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="radio"
                name="resetSeedMode"
                checked={resetSeedMode === 'clean'}
                onChange={() => setResetSeedMode('clean')}
              />
              <span>Load clean Phase 1 fixture (Earned ₦1.25m / Spent ₦20k / Invested ₦599k)</span>
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={resetConfirmText}
              onChange={(e) => setResetConfirmText(e.target.value)}
              placeholder='Type "RESET"'
              aria-label='Confirm reset by typing RESET'
              className="min-h-[40px] px-3 rounded-[8px] border border-[var(--danger-border)] bg-[var(--bg-surface)] font-mono text-xs sm:w-36"
            />
            <button
              type="button"
              data-testid="confirm-reset-test-data-btn"
              onClick={handleResetTestData}
              className="min-h-[40px] px-4 rounded-[8px] bg-[var(--danger)] text-white font-semibold cursor-pointer"
            >
              Reset Test Data
            </button>
            <button
              type="button"
              onClick={() => setResetOpen(false)}
              className="min-h-[40px] px-3 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </section>
      )}

      {/* 2. Total Expenses by Category Panel (Expenses ONLY — no Income, Savings, or Investments mixed in) */}
      <section
        data-testid="totals-by-category-panel"
        aria-label="Totals by expense category"
        className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)] space-y-3.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              Total Expenses by Category
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Includes Expense entries only (Income, Savings &amp; Investments are tracked separately). Tap a card to filter the Spending Log.
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {[
              { id: 'week', label: 'Week' },
              { id: 'month', label: 'Month' },
              { id: 'all', label: 'All Time' },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                data-testid={`totals-period-${p.id}`}
                onClick={() => onPeriodChange(p.id)}
                className={`min-h-[44px] px-3 rounded-[10px] border text-xs font-semibold cursor-pointer ${
                  period === p.id
                    ? 'border-[var(--accent)] bg-[var(--accent-tint)] text-[var(--accent-text)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-secondary)]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {categoryTotalRows.length === 0 ? (
          <div className="p-4 rounded-[10px] border border-dashed border-[var(--border-subtle)] text-xs text-[var(--text-muted)] text-center">
            No category totals in this period yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {categoryTotalRows.map(([catName, amt]) => {
              const catObj = categories.find((c) => c.name === catName);
              const Icon = getCategoryIcon(catObj?.icon, catName);
              const isFilteringThis = selectedCats.includes(catName);
              return (
                <button
                  key={catName}
                  type="button"
                  data-testid={`category-total-card-${catName}`}
                  onClick={() => toggleCatFilter(catName)}
                  className={`min-h-[44px] p-3 rounded-[10px] border text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                    isFilteringThis
                      ? 'border-[var(--accent)] bg-[var(--accent-tint)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0 text-xs font-medium text-[var(--text-primary)]">
                    <Icon className="w-4 h-4 shrink-0 text-[var(--accent)]" />
                    <span className="truncate">{catName}</span>
                  </span>
                  <span className="font-mono font-bold tabular-nums text-xs text-[var(--text-primary)] shrink-0">
                    {fmtMoney(amt, currency)}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* 4. Spending Log with Full Search, Date Presets, Kind/Category Filters & Day-by-Day View (T7) */}
      <section
        data-testid="spending-log-panel"
        aria-label="Spending Log"
        className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)] space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              Spending Log
            </h2>
            <p
              data-testid="spending-log-showing-strip"
              className="text-xs font-mono tabular-nums text-[var(--text-secondary)] mt-0.5"
            >
              Showing {listState.filteredCount} of {listState.totalCount} entries, total{' '}
              <strong className="text-[var(--text-primary)]">
                {fmtMoney(listState.filteredTotal, currency)}
              </strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-0.5">
              <button
                type="button"
                data-testid="view-mode-grouped"
                onClick={() => updateFilterParams({ view: 'grouped' }, { resetPage: false })}
                className={`min-h-[44px] px-3 rounded-[8px] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                  viewMode === 'grouped'
                    ? 'bg-[var(--bg-surface)] text-[var(--accent-text)] shadow-sm'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Day by day</span>
              </button>
              <button
                type="button"
                data-testid="view-mode-flat"
                onClick={() => updateFilterParams({ view: 'flat' }, { resetPage: false })}
                className={`min-h-[44px] px-3 rounded-[8px] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                  viewMode === 'flat'
                    ? 'bg-[var(--bg-surface)] text-[var(--accent-text)] shadow-sm'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>Flat list</span>
              </button>
            </div>

            <select
              aria-label="Sort entries"
              data-testid="spending-log-sort"
              value={sortMode}
              onChange={(e) => updateFilterParams({ sort: e.target.value })}
              className="min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-xs font-semibold text-[var(--text-primary)]"
            >
              <option value="newest">Sort: Newest</option>
              <option value="oldest">Sort: Oldest</option>
              <option value="largest">Sort: Largest</option>
            </select>
          </div>
        </div>

        {/* Search + Amount Range + Date Preset Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
          <div className="lg:col-span-5 relative">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              data-testid="spending-log-search"
              aria-label="Search Spending Log by note, category, or amount"
              placeholder="Search note, category, or amount..."
              value={q}
              onChange={(e) => updateFilterParams({ q: e.target.value })}
              className="w-full min-h-[44px] pl-9 pr-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-xs text-[var(--text-primary)]"
            />
          </div>

          <select
            aria-label="Date preset filter"
            data-testid="spending-log-date-preset"
            value={datePreset}
            onChange={(e) => {
              const preset = e.target.value;
              if (preset === 'custom') {
                updateFilterParams({ datePreset: 'custom', from: fromParam || todayKey, to: toParam || todayKey });
              } else {
                updateFilterParams({ datePreset: preset === 'all' ? '' : preset, from: '', to: '' });
              }
            }}
            className="lg:col-span-3 min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-xs text-[var(--text-primary)]"
          >
            {DATE_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>

          <input
            type="number"
            min="0"
            placeholder="Min ₦"
            aria-label="Minimum amount"
            value={minAmount}
            onChange={(e) => updateFilterParams({ min: e.target.value })}
            className="lg:col-span-2 min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] font-mono text-xs text-[var(--text-primary)]"
          />
          <input
            type="number"
            min="0"
            placeholder="Max ₦"
            aria-label="Maximum amount"
            value={maxAmount}
            onChange={(e) => updateFilterParams({ max: e.target.value })}
            className="lg:col-span-2 min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] font-mono text-xs text-[var(--text-primary)]"
          />
        </div>

        {/* Custom Range Picker */}
        {datePreset === 'custom' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
              <span className="shrink-0">From</span>
              <input
                type="date"
                data-testid="spending-log-from-date"
                value={fromParam}
                onChange={(e) => updateFilterParams({ datePreset: 'custom', from: e.target.value })}
                className="flex-1 min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-xs text-[var(--text-primary)]"
              />
            </label>
            <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
              <span className="shrink-0">To</span>
              <input
                type="date"
                data-testid="spending-log-to-date"
                value={toParam}
                onChange={(e) => updateFilterParams({ datePreset: 'custom', to: e.target.value })}
                className="flex-1 min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-xs text-[var(--text-primary)]"
              />
            </label>
          </div>
        )}

        {/* Kind Multi-Select Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {PARSER_KINDS.map((k) => {
            const km = KIND_META[k];
            const Icon = km.icon;
            const active = selectedKinds.includes(k);
            return (
              <button
                key={k}
                type="button"
                data-testid={`filter-kind-${k}`}
                aria-pressed={active}
                onClick={() => toggleKindFilter(k)}
                className={`min-h-[44px] px-3 rounded-[10px] border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                  active
                    ? km.chipActiveClass
                    : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-secondary)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{km.label}</span>
              </button>
            );
          })}
        </div>

        {/* Active Filter Chips + Clear All */}
        {activeFilterChips.length > 0 && (
          <div
            data-testid="active-filter-chips"
            className="flex flex-wrap items-center gap-1.5 pt-1"
          >
            {activeFilterChips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={chip.clear}
                className="min-h-[44px] px-3 rounded-[10px] border border-[var(--accent-border)] bg-[var(--accent-tint)] text-xs font-semibold text-[var(--accent-text)] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>{chip.label}</span>
                <X className="w-3.5 h-3.5 shrink-0" />
              </button>
            ))}
            <button
              type="button"
              data-testid="filters-clear-all"
              onClick={handleClearAllFilters}
              className="min-h-[44px] px-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              Clear all
            </button>
          </div>
        )}

        {/* Delete Undo Banner */}
        {deletedUndo && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-[10px] border border-[var(--warning-border)] bg-[var(--warning-soft)]/50 text-xs">
            <span>
              Removed {deletedUndo.category} ({fmtMoney(deletedUndo.amount, deletedUndo.currency || currency)}).
            </span>
            <button
              type="button"
              onClick={handleUndoDelete}
              className="min-h-[44px] px-3 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Undo delete</span>
            </button>
          </div>
        )}

        {/* Bulk Re-categorise Toolbar */}
        {selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 p-3 rounded-[10px] border border-[var(--accent-border)] bg-[var(--accent-tint)] text-xs">
            <span className="font-semibold text-[var(--accent-text)]">
              {selectedIds.length} selected:
            </span>
            <select
              value={bulkKind}
              onChange={(e) => setBulkKind(e.target.value)}
              aria-label="Bulk change kind"
              className="min-h-[44px] px-2.5 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs"
            >
              <option value="">Keep kind</option>
              {PARSER_KINDS.map((k) => (
                <option key={k} value={k}>
                  {KIND_META[k].label}
                </option>
              ))}
            </select>
            <select
              value={bulkCat}
              onChange={(e) => setBulkCat(e.target.value)}
              aria-label="Bulk change category"
              className="min-h-[44px] px-2.5 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs"
            >
              <option value="">Pick category...</option>
              {activeCategories.map((c) => (
                <option key={c.slug} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleBulkApply}
              className="min-h-[44px] px-3.5 rounded-[8px] bg-[var(--accent)] text-[var(--accent-ink)] font-semibold cursor-pointer"
            >
              Apply to Selected
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="min-h-[44px] px-3 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] cursor-pointer"
            >
              Cancel
            </button>
          </div>
        )}

        {/* Loading Skeletons */}
        {listState.loading ? (
          <div className="space-y-2.5" aria-busy="true">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-16 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] animate-pulse"
              />
            ))}
          </div>
        ) : listState.transactions.length === 0 ? (
          <div className="p-8 text-center rounded-[12px] border border-dashed border-[var(--border-subtle)] space-y-2 text-xs">
            <div className="font-semibold text-[var(--text-primary)]">
              No entries match these filters yet.
            </div>
            <p className="text-[var(--text-muted)]">
              Try clearing your search or selecting a wider date window.
            </p>
            {activeFilterChips.length > 0 && (
              <button
                type="button"
                onClick={handleClearAllFilters}
                className="min-h-[44px] px-4 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-elevated)] font-semibold text-[var(--text-primary)] cursor-pointer"
              >
                Reset Filters
              </button>
            )}
          </div>
        ) : viewMode === 'grouped' ? (
          <div className="space-y-4">
            {groupedDays.map((grp) => {
              const netVal = grp.netMinor / 100;
              const isPos = netVal > 0;
              const isNeg = netVal < 0;
              return (
                <div key={grp.date} className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs">
                    <span className="font-semibold text-[var(--text-primary)]">{grp.date}</span>
                    <span
                      data-testid={`daily-net-${grp.date}`}
                      className={`inline-flex items-center gap-1 font-mono font-bold tabular-nums ${
                        isPos
                          ? 'text-[var(--success)]'
                          : isNeg
                          ? 'text-[var(--text-primary)]'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {isPos ? (
                        <ArrowDownLeft className="w-3.5 h-3.5" />
                      ) : isNeg ? (
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      ) : null}
                      <span>
                        Net: {isPos ? '+' : ''}
                        {fmtMoney(netVal, currency)}
                      </span>
                      {grp.transferMinor > 0 && (
                        <span className="font-normal text-[var(--text-muted)]">
                          · {fmtMoney(grp.transferMinor / 100, currency)} transfers
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="space-y-2">{grp.items.map(renderTransactionRow)}</div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="space-y-2">{listState.transactions.map(renderTransactionRow)}</div>
        )}

        {/* Pagination */}
        {listState.totalPages > 1 && (
          <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)] text-xs">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => updateFilterParams({ page: page - 1 }, { resetPage: false })}
              className="min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Previous</span>
            </button>
            <span className="font-mono text-[var(--text-muted)]">
              Page {page} of {listState.totalPages}
            </span>
            <button
              type="button"
              disabled={page >= listState.totalPages}
              onClick={() => updateFilterParams({ page: page + 1 }, { resetPage: false })}
              className="min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
            >
              <span>Next</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
