import React, { useEffect, useState, useCallback } from 'react';
import {
  Wallet,
  Plus,
  Trash2,
  ShieldCheck,
  Download,
  MessageSquare,
  Sparkles,
  PiggyBank,
  FileText,
  AlertTriangle,
  Lock,
  Send,
} from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';

const TABS = [
  { id: 'ledger', label: 'Ledger & Capture', icon: Wallet },
  { id: 'budgets', label: 'Budgets & Family Goals', icon: PiggyBank },
  { id: 'advice', label: 'Insight & Investments', icon: Sparkles },
  { id: 'telegram', label: 'Telegram /finance & Privacy', icon: MessageSquare },
];

const RECIPIENTS = [
  { id: 'all', label: 'Everyone' },
  { id: 'me', label: 'Me' },
  { id: 'girlfriend', label: 'Girlfriend' },
  { id: 'responsibilities', label: 'Responsibilities' },
  { id: 'others', label: 'Others' },
];

const REASON_TAGS = ['planned', 'responsibility', 'craving', 'generosity', 'other'];

function fmt(amount, currency = 'NGN') {
  const n = Math.round(Number(amount || 0));
  return currency === 'XOF' ? `XOF ${n.toLocaleString('en-US')}` : `₦${n.toLocaleString('en-US')}`;
}

export default function TreasuryPage() {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('ledger');
  const [period, setPeriod] = useState('month');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [recipientFilter, setRecipientFilter] = useState('all');

  // Quick add state
  const [txForm, setTxForm] = useState({
    amount: '',
    currency: 'NGN',
    direction: 'expense',
    category: 'Food and transport',
    recipient: 'me',
    reasonTag: 'planned',
    note: '',
    date: '',
  });
  const [alertText, setAlertText] = useState('');
  const [parsedPreview, setParsedPreview] = useState(null);
  const [saving, setSaving] = useState(false);

  // Budget & Goal forms
  const [budgetForm, setBudgetForm] = useState({
    category: 'Food and transport',
    period: 'monthly',
    limit: 40000,
    envelopeMode: false,
    waitRule24h: false,
  });
  const [goalForm, setGoalForm] = useState({
    name: '',
    kind: 'family',
    target: 200000,
    current: 0,
    note: '',
  });

  // Telegram /finance simulator & delete confirmation
  const [chatInput, setChatInput] = useState('');
  const [chatLog, setChatLog] = useState([]);
  const [deleteConfirm, setDeleteConfirm] = useState('');

  const loadOverview = useCallback(async () => {
    try {
      const qs = new URLSearchParams({
        period,
        category: categoryFilter,
        recipient: recipientFilter,
      }).toString();
      const res = await api.get(`/treasury/overview?${qs}`);
      setData(res.data?.data || null);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not load Treasury.');
    } finally {
      setLoading(false);
    }
  }, [period, categoryFilter, recipientFilter]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleCreateTx = async (e) => {
    e.preventDefault();
    const num = Number(txForm.amount);
    if (!Number.isFinite(num) || num <= 0) {
      toast.error('Enter a valid amount.');
      return;
    }
    setSaving(true);
    try {
      await api.post('/treasury/transactions', {
        amount: num,
        currency: txForm.currency,
        direction: txForm.direction,
        category: txForm.category,
        recipient: txForm.recipient,
        reasonTag: txForm.reasonTag,
        note: txForm.note.trim(),
        date: txForm.date || undefined,
      });
      setTxForm((p) => ({ ...p, amount: '', note: '' }));
      toast.success('Entry encrypted & saved.');
      await loadOverview();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save entry.');
    } finally {
      setSaving(false);
    }
  };

  const handleParseAlert = async (saveNow = false) => {
    if (!alertText.trim()) return;
    setSaving(true);
    try {
      const res = await api.post('/treasury/parse-alert', { text: alertText.trim(), save: saveNow });
      setParsedPreview(res.data?.data?.parsed || null);
      if (saveNow) {
        setAlertText('');
        setParsedPreview(null);
        toast.success('Bank alert parsed & logged.');
        await loadOverview();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not parse text.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTx = async (id) => {
    try {
      await api.delete(`/treasury/transactions/${id}`);
      toast.success('Transaction deleted.');
      await loadOverview();
    } catch {
      toast.error('Could not delete transaction.');
    }
  };

  const handleSaveBudget = async (e) => {
    e.preventDefault();
    try {
      await api.put('/treasury/budgets', {
        ...budgetForm,
        limit: Number(budgetForm.limit) || 0,
      });
      toast.success('Budget saved.');
      await loadOverview();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save budget.');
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
      });
      setGoalForm({ name: '', kind: 'family', target: 200000, current: 0, note: '' });
      toast.success('Goal created.');
      await loadOverview();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not create goal.');
    }
  };

  const handleSendFinanceChat = async (e) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    const msg = chatInput.trim();
    setChatInput('');
    try {
      const res = await api.post('/treasury/telegram/chat', { message: msg });
      const reply = res.data?.data;
      setChatLog((prev) => [
        { id: Date.now(), user: msg, botTitle: reply?.title, botText: reply?.text },
        ...prev,
      ]);
      await loadOverview();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not process /finance command.');
    }
  };

  const handleTogglePrivacy = async (patch) => {
    try {
      await api.put('/treasury/policy', patch);
      toast.success('Privacy preference saved.');
      await loadOverview();
    } catch {
      toast.error('Could not update privacy setting.');
    }
  };

  const handleExport = async (kind) => {
    try {
      const res = await api.get(`/treasury/export.${kind}`, {
        responseType: kind === 'csv' ? 'blob' : 'json',
      });
      const blob =
        kind === 'csv'
          ? new Blob([res.data], { type: 'text/csv;charset=utf-8;' })
          : new Blob([JSON.stringify(res.data?.data || res.data, null, 2)], {
              type: 'application/json',
            });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `treasury-export.${kind}`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(`Exported Treasury ${kind.toUpperCase()}.`);
    } catch {
      toast.error('Export failed.');
    }
  };

  const handleDeleteAll = async () => {
    if (deleteConfirm !== 'DELETE') {
      toast.error('Type DELETE exactly to confirm.');
      return;
    }
    try {
      await api.delete('/treasury/all', { data: { confirmation: 'DELETE' } });
      setDeleteConfirm('');
      toast.success('All Treasury finance data deleted.');
      await loadOverview();
    } catch {
      toast.error('Could not delete finance data.');
    }
  };

  if (loading || !data) {
    return (
      <div className="p-8 text-center text-sm text-[var(--text-muted)]">
        Decrypting Treasury ledger…
      </div>
    );
  }

  const m = data.metrics?.month || {};
  const filteredMetrics = data.metrics?.filtered || {};
  const categories = data.categories || [];

  return (
    <div data-testid="treasury-page" className="space-y-6 animate-fade-in">
      {/* Header + Month KPIs */}
      <div className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 shadow-[var(--shadow-sm)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--accent-text)]">
              <Wallet className="w-4 h-4 shrink-0" />
              <span>Treasury · Private Encrypted Finance &amp; Telegram /finance</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)] mt-1">
              Clear Numbers. Zero Guilt.
            </h1>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[8px] border border-[var(--success-border)] bg-[var(--success-soft)] text-xs font-semibold text-[var(--success)]">
            <Lock className="w-3.5 h-3.5" />
            {data.encryption?.algorithm || 'AES-256-GCM'} At Rest
          </span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: 'Month Spent', val: fmt(m.totalExpense), tone: 'text-[var(--text-primary)]' },
            { label: 'Month Income', val: fmt(m.totalIncome), tone: 'text-[var(--success)]' },
            { label: 'Saved & Invested', val: fmt(m.savingsAndInvestmentTotal), tone: 'text-[var(--accent-text)]' },
            { label: 'Savings Rate', val: `${m.savingsRatePct ?? 0}%`, tone: 'text-[var(--text-primary)]' },
          ].map((k) => (
            <div
              key={k.label}
              className="p-3.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-1"
            >
              <div className="text-xs text-[var(--text-muted)]">{k.label}</div>
              <div className={`text-xl font-bold font-mono tabular-nums ${k.tone}`}>{k.val}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[var(--border-subtle)] pb-3">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`min-h-[44px] px-4 rounded-[10px] border text-xs font-semibold inline-flex items-center gap-2 ${
                active
                  ? 'border-[var(--accent)] bg-[var(--accent-tint)] text-[var(--accent-text)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: Ledger & Capture */}
      {activeTab === 'ledger' && (
        <div className="space-y-6">
          {/* Manual Capture + Bank Alert Parser */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <form
              onSubmit={handleCreateTx}
              className="lg:col-span-7 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3"
            >
              <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                Log Expense or Income
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <input
                  type="number"
                  min="1"
                  step="any"
                  required
                  placeholder="Amount *"
                  value={txForm.amount}
                  onChange={(e) => setTxForm((p) => ({ ...p, amount: e.target.value }))}
                  className="min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] font-mono text-sm text-[var(--text-primary)]"
                />
                <select
                  value={txForm.currency}
                  onChange={(e) => setTxForm((p) => ({ ...p, currency: e.target.value }))}
                  className="min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-xs text-[var(--text-primary)]"
                >
                  <option value="NGN">NGN (₦)</option>
                  <option value="XOF">XOF (CFA)</option>
                </select>
                <select
                  value={txForm.direction}
                  onChange={(e) => setTxForm((p) => ({ ...p, direction: e.target.value }))}
                  className="min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-xs text-[var(--text-primary)]"
                >
                  <option value="expense">Expense</option>
                  <option value="income">Income</option>
                </select>
                <input
                  type="date"
                  value={txForm.date}
                  onChange={(e) => setTxForm((p) => ({ ...p, date: e.target.value }))}
                  className="min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-xs text-[var(--text-primary)]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <select
                  value={txForm.category}
                  onChange={(e) => setTxForm((p) => ({ ...p, category: e.target.value }))}
                  className="min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-xs text-[var(--text-primary)]"
                >
                  {categories.map((c) => (
                    <option key={c.slug} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <select
                  value={txForm.recipient}
                  onChange={(e) => setTxForm((p) => ({ ...p, recipient: e.target.value }))}
                  className="min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-xs text-[var(--text-primary)]"
                >
                  <option value="me">For: Me</option>
                  <option value="girlfriend">For: Girlfriend</option>
                  <option value="responsibilities">For: Responsibilities</option>
                  <option value="others">For: Others</option>
                </select>
                <select
                  value={txForm.reasonTag}
                  onChange={(e) => setTxForm((p) => ({ ...p, reasonTag: e.target.value }))}
                  className="min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-xs text-[var(--text-primary)] capitalize"
                >
                  {REASON_TAGS.map((r) => (
                    <option key={r} value={r}>
                      Why: {r}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  placeholder="Encrypted note (e.g. MTN 10GB data, dinner with her...)"
                  value={txForm.note}
                  onChange={(e) => setTxForm((p) => ({ ...p, note: e.target.value }))}
                  className="flex-1 min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-xs text-[var(--text-primary)]"
                />
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[44px] px-5 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  Save Entry
                </button>
              </div>
            </form>

            {/* Paste Bank Alert Parser */}
            <div className="lg:col-span-5 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-[var(--accent)]" />
                <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                  Paste Bank Alert or Shorthand
                </h2>
              </div>
              <textarea
                rows={3}
                value={alertText}
                onChange={(e) => setAlertText(e.target.value)}
                placeholder="Paste a GTBank/OPay/Access/Kuda debit alert or type 'gf dinner 8500'..."
                className="w-full p-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-xs text-[var(--text-primary)]"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleParseAlert(false)}
                  className="min-h-[44px] px-3.5 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-elevated)] text-xs font-semibold text-[var(--text-primary)]"
                >
                  Preview Parse
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleParseAlert(true)}
                  className="min-h-[44px] px-4 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold"
                >
                  Parse &amp; Log
                </button>
              </div>
              {parsedPreview && (
                <div className="p-3 rounded-[10px] bg-[var(--bg-inset)] border border-[var(--accent-border)] text-xs space-y-0.5">
                  <div className="font-semibold text-[var(--text-primary)]">
                    {parsedPreview.direction.toUpperCase()} · {fmt(parsedPreview.amount)} ·{' '}
                    {parsedPreview.category}
                  </div>
                  <div className="text-[var(--text-muted)]">
                    Merchant: {parsedPreview.merchant} · Confidence:{' '}
                    {Math.round((parsedPreview.confidence || 0) * 100)}%
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Where My Money Goes + Filters + Transactions Table */}
          <section className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {['week', 'month', 'all'].map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPeriod(p)}
                    className={`min-h-[40px] px-3 rounded-[8px] border text-xs font-semibold capitalize ${
                      period === p
                        ? 'border-[var(--accent)] bg-[var(--accent-tint)] text-[var(--accent-text)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {p}
                  </button>
                ))}
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="min-h-[40px] px-2.5 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-xs text-[var(--text-primary)]"
                >
                  <option value="all">All Categories</option>
                  {categories.map((c) => (
                    <option key={c.slug} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <select
                  value={recipientFilter}
                  onChange={(e) => setRecipientFilter(e.target.value)}
                  className="min-h-[40px] px-2.5 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-xs text-[var(--text-primary)]"
                >
                  {RECIPIENTS.map((r) => (
                    <option key={r.id} value={r.id}>
                      Who: {r.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="text-xs font-mono tabular-nums text-[var(--text-secondary)]">
                Filtered Spent: <strong className="text-[var(--text-primary)]">{fmt(filteredMetrics.totalExpense)}</strong> ·
                Income: <strong className="text-[var(--success)]">{fmt(filteredMetrics.totalIncome)}</strong>
              </div>
            </div>

            {/* Recipient Breakdown Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              {[
                ['Me', m.byRecipient?.me || 0],
                ['Girlfriend', m.byRecipient?.girlfriend || 0],
                ['Responsibilities', m.byRecipient?.responsibilities || 0],
                ['Others & Gifts', m.byRecipient?.others || 0],
              ].map(([lbl, val]) => (
                <div
                  key={lbl}
                  className="p-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] flex items-center justify-between"
                >
                  <span className="text-[var(--text-secondary)]">{lbl}</span>
                  <span className="font-mono font-bold text-[var(--text-primary)]">{fmt(val)}</span>
                </div>
              ))}
            </div>

            {data.transactions?.length === 0 ? (
              <div className="p-6 text-center rounded-[12px] border border-dashed border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
                No entries match this filter yet.
              </div>
            ) : (
              <div className="space-y-2">
                {data.transactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-[var(--text-primary)]">{tx.category}</span>
                        {tx.subcategory && (
                          <span className="text-[var(--text-muted)]">· {tx.subcategory}</span>
                        )}
                        <span className="px-1.5 py-0.5 rounded bg-[var(--bg-surface)] text-[10px] text-[var(--text-muted)] capitalize">
                          {tx.recipient} · {tx.reasonTag} · {tx.source}
                        </span>
                      </div>
                      <div className="text-[var(--text-secondary)]">
                        {tx.date} {tx.note ? `— ${tx.note}` : ''}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={`font-mono font-bold tabular-nums text-sm ${
                          tx.direction === 'income' ? 'text-[var(--success)]' : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {tx.direction === 'income' ? '+' : '-'}
                        {fmt(tx.amount, tx.currency)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteTx(tx.id)}
                        aria-label="Delete transaction"
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:text-[var(--danger)]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: Budgets & Family Goals */}
      {activeTab === 'budgets' && (
        <div className="space-y-6">
          <section className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
            <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              Category Budgets (With Envelope &amp; 24-Hour Wait Rule Guardrails)
            </h2>
            <form onSubmit={handleSaveBudget} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
              <select
                value={budgetForm.category}
                onChange={(e) => setBudgetForm((p) => ({ ...p, category: e.target.value }))}
                className="sm:col-span-3 min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-xs text-[var(--text-primary)]"
              >
                {categories.filter((c) => c.direction !== 'income').map((c) => (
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
                placeholder="Monthly Limit (₦)"
                className="sm:col-span-3 min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] font-mono text-sm text-[var(--text-primary)]"
              />
              <label className="sm:col-span-2 inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={budgetForm.envelopeMode}
                  onChange={(e) => setBudgetForm((p) => ({ ...p, envelopeMode: e.target.checked }))}
                />
                Envelope
              </label>
              <label className="sm:col-span-2 inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={budgetForm.waitRule24h}
                  onChange={(e) => setBudgetForm((p) => ({ ...p, waitRule24h: e.target.checked }))}
                />
                24h Wait
              </label>
              <button
                type="submit"
                className="sm:col-span-2 min-h-[44px] px-4 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold"
              >
                Save Budget
              </button>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {(m.budgetStatuses || []).map((b) => (
                <div
                  key={b.id}
                  className="p-3.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[var(--text-primary)]">{b.category}</span>
                    <span className="font-mono tabular-nums">
                      {fmt(b.spent)} / {fmt(b.limit)} ({b.pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--bg-surface)] overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        b.overLimit ? 'bg-[var(--danger)]' : 'bg-[var(--accent)]'
                      }`}
                      style={{ width: `${Math.min(100, b.pct)}%` }}
                    />
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    {b.envelopeMode ? 'Envelope ON · ' : ''}
                    {b.waitRule24h ? '24h Wait Rule ON' : 'Standard tracking'}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Family & Savings Goals */}
          <section className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
            <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              Family &amp; Savings Goals (Connected to Your Why)
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {(data.goals || []).map((g) => (
                <div
                  key={g.id}
                  className="p-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-2 text-xs"
                >
                  <div className="font-semibold text-[var(--text-primary)]">{g.name}</div>
                  <div className="font-mono text-[var(--text-secondary)]">
                    {fmt(g.current)} / {fmt(g.target)} ({g.progressPct}%)
                  </div>
                  <div className="h-2 rounded-full bg-[var(--bg-surface)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[var(--success)]"
                      style={{ width: `${g.progressPct}%` }}
                    />
                  </div>
                  {g.note && <p className="text-[var(--text-muted)]">{g.note}</p>}
                </div>
              ))}
            </div>

            <form onSubmit={handleCreateGoal} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <input
                type="text"
                required
                placeholder="New goal name *"
                value={goalForm.name}
                onChange={(e) => setGoalForm((p) => ({ ...p, name: e.target.value }))}
                className="sm:col-span-4 min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-xs text-[var(--text-primary)]"
              />
              <input
                type="number"
                min="1"
                placeholder="Target ₦"
                value={goalForm.target}
                onChange={(e) => setGoalForm((p) => ({ ...p, target: e.target.value }))}
                className="sm:col-span-3 min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] font-mono text-xs text-[var(--text-primary)]"
              />
              <input
                type="text"
                placeholder="Why note"
                value={goalForm.note}
                onChange={(e) => setGoalForm((p) => ({ ...p, note: e.target.value }))}
                className="sm:col-span-3 min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-xs text-[var(--text-primary)]"
              />
              <button
                type="submit"
                className="sm:col-span-2 min-h-[44px] px-3 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold"
              >
                Add Goal
              </button>
            </form>
          </section>
        </div>
      )}

      {/* TAB 3: Insight & Nigerian Investments */}
      {activeTab === 'advice' && (
        <div className="space-y-6">
          <section className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
            <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              Non-Judgmental Insights (100% Grounded in Your Database)
            </h2>
            <div className="space-y-3">
              {(data.liveAdvice || []).map((card) => (
                <div
                  key={card.topicKey}
                  className={`p-4 rounded-[12px] border space-y-2 text-xs ${
                    card.strategyTier === 'firmer'
                      ? 'border-[var(--warning-border)] bg-[var(--warning-soft)]/60'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-inset)]'
                  }`}
                >
                  <div className="font-semibold text-sm text-[var(--text-primary)]">{card.title}</div>
                  <p className="text-[var(--text-secondary)] leading-relaxed">{card.body}</p>
                  <div className="p-2.5 rounded-[8px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)]">
                    <strong>Concrete alternative:</strong> {card.alternative}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Nigerian Investment Options Reference */}
          <section className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
            <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              Nigerian Savings &amp; Investment Options (Plain Risks Stated)
            </h2>
            <p className="p-3 rounded-[10px] border border-[var(--warning-border)] bg-[var(--warning-soft)] text-xs text-[var(--text-primary)]">
              {data.investmentOptions?.disclaimer}
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {(data.investmentOptions?.options || []).map((opt) => (
                <div
                  key={opt.name}
                  className="p-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-1.5"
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
          </section>
        </div>
      )}

      {/* TAB 4: Telegram /finance, Privacy & Data */}
      {activeTab === 'telegram' && (
        <div className="space-y-6">
          {/* Interactive /finance Command Chat */}
          <section className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                Talk to Treasury (`/finance` on Telegram or right here)
              </h2>
              <div className="flex flex-wrap gap-2 text-xs">
                <button
                  type="button"
                  onClick={() =>
                    handleTogglePrivacy({
                      maskedTelegramAmounts: !data.savingsPolicy?.maskedTelegramAmounts,
                    })
                  }
                  className="min-h-[38px] px-3 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-elevated)] font-medium text-[var(--text-primary)]"
                >
                  Telegram Mask Mode: {data.savingsPolicy?.maskedTelegramAmounts ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleTogglePrivacy({
                      neverSendToAi: !data.savingsPolicy?.neverSendToAi,
                    })
                  }
                  className="min-h-[38px] px-3 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-elevated)] font-medium text-[var(--text-primary)]"
                >
                  Never Send Finance Data to AI: {data.savingsPolicy?.neverSendToAi ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>

            <p className="text-xs text-[var(--text-muted)]">
              Privacy note: standard Telegram bot chats are not end-to-end encrypted. Turn on{' '}
              <strong>Telegram Mask Mode</strong> anytime to hide exact figures in Telegram replies.
            </p>

            <form onSubmit={handleSendFinanceChat} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder='Try: "bought data 2000", "gf dinner 8500", or "how much did I spend on data this month?"'
                className="flex-1 min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-xs text-[var(--text-primary)]"
              />
              <button
                type="submit"
                className="min-h-[44px] px-4 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                Send /finance
              </button>
            </form>

            {chatLog.length > 0 && (
              <div className="space-y-2">
                {chatLog.map((turn) => (
                  <div
                    key={turn.id}
                    className="p-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-xs space-y-1.5"
                  >
                    <div className="font-mono text-[var(--text-muted)]">You: /finance {turn.user}</div>
                    <div className="font-semibold text-[var(--accent-text)]">{turn.botTitle}</div>
                    <p className="whitespace-pre-line text-[var(--text-primary)]">{turn.botText}</p>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* SMS & Nigerian Bank Aggregation Honesty Report */}
          <section className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3 text-xs">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[var(--accent)]" />
              <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                SMS Reading &amp; Nigerian Bank Aggregation (Honest Status)
              </h2>
            </div>
            <p className="text-[var(--text-secondary)] leading-relaxed">
              {data.bankAggregationResearch?.smsHonestyNote}
            </p>
            <p className="p-2.5 rounded-[8px] bg-[var(--bg-inset)] border border-[var(--border-subtle)] font-medium text-[var(--text-primary)]">
              {data.bankAggregationResearch?.statusNote}
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {(data.bankAggregationResearch?.providers || []).map((p) => (
                <div
                  key={p.name}
                  className="p-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-1"
                >
                  <div className="font-semibold text-[var(--text-primary)]">{p.name}</div>
                  <div className="text-[var(--text-secondary)]">{p.coverage}</div>
                  <div className="text-[var(--text-muted)]">{p.limitationsAndRisks}</div>
                </div>
              ))}
            </div>
          </section>

          {/* Export & Delete All Finance Data */}
          <section className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                Export or Delete All Finance Data
              </h2>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleExport('csv')}
                  className="min-h-[44px] px-3.5 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-elevated)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export CSV
                </button>
                <button
                  type="button"
                  onClick={() => handleExport('json')}
                  className="min-h-[44px] px-3.5 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-elevated)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export JSON
                </button>
              </div>
            </div>

            <div className="p-4 rounded-[12px] border border-[var(--danger-border)] bg-[var(--danger-soft)]/40 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <div className="flex-1 text-xs text-[var(--text-primary)] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-[var(--danger)] shrink-0" />
                <span>Permanently erase all Treasury accounts, transactions, budgets, goals &amp; advice logs:</span>
              </div>
              <input
                type="text"
                value={deleteConfirm}
                onChange={(e) => setDeleteConfirm(e.target.value)}
                placeholder='Type "DELETE"'
                className="min-h-[44px] px-3 rounded-[10px] border border-[var(--danger-border)] bg-[var(--bg-surface)] text-xs font-mono text-[var(--text-primary)] sm:w-36"
              />
              <button
                type="button"
                onClick={handleDeleteAll}
                className="min-h-[44px] px-4 rounded-[10px] bg-[var(--danger)] text-white text-xs font-semibold"
              >
                Delete All
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
