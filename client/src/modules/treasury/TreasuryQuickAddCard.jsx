import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Wallet, Plus, ArrowRight } from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import { useModuleRegistry } from '../navigation/ModuleRegistryContext';

const QUICK_CATS = [
  'Data and airtime',
  'Food and transport',
  'Girlfriend',
  'Myself',
  'Responsibilities',
  'Savings',
];

export default function TreasuryQuickAddCard() {
  const { isModuleEnabled } = useModuleRegistry();
  const toast = useToast();
  const enabled = isModuleEnabled('treasury');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Food and transport');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  if (!enabled) return null;

  const handleQuickLog = async (e) => {
    e.preventDefault();
    const num = Number(amount);
    if (!Number.isFinite(num) || num <= 0) {
      toast.error('Enter a valid amount.');
      return;
    }
    setSaving(true);
    try {
      await api.post('/treasury/transactions', {
        amount: num,
        direction: category === 'Income' ? 'income' : 'expense',
        category,
        note: note.trim(),
      });
      setAmount('');
      setNote('');
      toast.success(`Logged ₦${Math.round(num).toLocaleString('en-US')} under ${category}.`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not log entry.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      data-testid="dashboard-treasury-quick-add"
      aria-label="Treasury quick add"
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

      <form onSubmit={handleQuickLog} className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <input
          type="number"
          min="1"
          step="any"
          required
          aria-label="Amount in Naira"
          placeholder="Amount (₦)"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] font-mono text-sm text-[var(--text-primary)] min-w-0"
        />
        <select
          aria-label="Transaction category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-xs font-medium text-[var(--text-primary)] min-w-0"
        >
          {QUICK_CATS.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
          <option value="Others and gifts">Others and gifts</option>
          <option value="Investment">Investment</option>
          <option value="Good deeds">Good deeds</option>
          <option value="Income">Income</option>
        </select>
        <input
          type="text"
          aria-label="Short note"
          placeholder="Short note (optional)"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className="min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-xs text-[var(--text-primary)] min-w-0"
        />
        <button
          type="submit"
          disabled={saving}
          className="min-h-[44px] px-3 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-xs font-semibold inline-flex items-center justify-center gap-1 disabled:opacity-50 transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{saving ? 'Logging…' : 'Log Entry'}</span>
        </button>
      </form>
    </section>
  );
}
