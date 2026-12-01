import React, { useState } from 'react';
import { ShieldCheck, Send, Download, AlertTriangle, Lock, Eye, EyeOff } from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';

export default function TelegramPrivacyTab({ data, onRefresh }) {
  const toast = useToast();
  const [chatInput, setChatInput] = useState('');
  const [chatLog, setChatLog] = useState([]);
  const [deleteConfirm, setDeleteConfirm] = useState('');

  const maskedOn = Boolean(data?.savingsPolicy?.maskedTelegramAmounts);
  const neverAi = Boolean(data?.savingsPolicy?.neverSendToAi);
  const revealSec = data?.savingsPolicy?.revealSeconds ?? 60;

  const handleTogglePrivacy = async (patch) => {
    try {
      await api.put('/treasury/policy', patch);
      toast.success('Privacy preference saved.');
      await onRefresh();
    } catch {
      toast.error('Could not update privacy setting.');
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
      await onRefresh();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not process /finance command.');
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
      await onRefresh();
    } catch {
      toast.error('Could not delete finance data.');
    }
  };

  return (
    <div data-testid="treasury-telegram-tab" className="space-y-6">
      {/* 1. Telegram Privacy & Interactive Command Tester */}
      <section className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              Telegram /finance and Privacy Controls
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Mask mode replaces money amounts with &ldquo;••••&rdquo; in Telegram while keeping categories and percentages visible. Tap Reveal in Telegram to view numbers for {revealSec}s before auto-hiding.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <button
              type="button"
              data-testid="toggle-telegram-mask-mode"
              onClick={() => handleTogglePrivacy({ maskedTelegramAmounts: !maskedOn })}
              className={`min-h-[44px] px-3.5 rounded-[10px] border font-semibold inline-flex items-center gap-2 cursor-pointer ${
                maskedOn
                  ? 'border-[var(--accent)] bg-[var(--accent-tint)] text-[var(--accent-text)]'
                  : 'border-[var(--border-default)] bg-[var(--bg-elevated)] text-[var(--text-primary)]'
              }`}
            >
              {maskedOn ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              <span>Telegram Mask Mode: {maskedOn ? 'ON' : 'OFF'}</span>
            </button>
            <button
              type="button"
              data-testid="toggle-never-send-ai"
              onClick={() => handleTogglePrivacy({ neverSendToAi: !neverAi })}
              className="min-h-[44px] px-3.5 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-elevated)] font-semibold text-[var(--text-primary)] inline-flex items-center gap-2 cursor-pointer"
            >
              <Lock className="w-4 h-4" />
              <span>Never Send Finance Data to AI: {neverAi ? 'ON' : 'OFF'}</span>
            </button>
          </div>
        </div>

        <div className="p-3.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-xs space-y-1.5 text-[var(--text-secondary)]">
          <div>
            <strong>Telegram commands:</strong>{' '}
            <code className="font-mono">/finance</code> (masked summary + Reveal button),{' '}
            <code className="font-mono">/finance show</code> (reveal temporarily),{' '}
            <code className="font-mono">/finance hide</code>,{' '}
            <code className="font-mono">/mask on</code>,{' '}
            <code className="font-mono">/mask off</code>,{' '}
            <code className="font-mono">/mask status</code>.
          </div>
          <div>
            <strong>Important privacy note:</strong> standard Telegram bot chats use cloud storage and are not end-to-end encrypted. Mask mode only hides amounts in chat text, and you should keep phone/Telegram notification previews set to hide content on a locked screen.
          </div>
        </div>

        <form onSubmit={handleSendFinanceChat} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            aria-label="Test /finance command"
            placeholder='Try "2500 lunch", "invest 20000", "mask off", or "how much did I spend on data this month?"'
            className="flex-1 min-h-[44px] px-3.5 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-xs text-[var(--text-primary)]"
          />
          <button
            type="submit"
            className="min-h-[44px] px-4 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Test /finance</span>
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

      {/* 2. SMS & Nigerian Bank Aggregation Honesty Report */}
      <section className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)] space-y-3 text-xs">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[var(--accent)]" />
          <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
            SMS Reading &amp; Nigerian Bank Aggregation
          </h2>
        </div>
        <p className="text-[var(--text-secondary)] leading-relaxed">
          {data?.bankAggregationResearch?.smsHonestyNote}
        </p>
        <p className="p-2.5 rounded-[8px] bg-[var(--bg-inset)] border border-[var(--border-subtle)] font-medium text-[var(--text-primary)]">
          {data?.bankAggregationResearch?.statusNote}
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {(data?.bankAggregationResearch?.providers || []).map((p) => (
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

      {/* 3. Export & Delete Data */}
      <section className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
            Export or Erase Treasury Data
          </h2>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleExport('csv')}
              className="min-h-[44px] px-3.5 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-elevated)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={() => handleExport('json')}
              className="min-h-[44px] px-3.5 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-elevated)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export JSON</span>
            </button>
          </div>
        </div>

        <div className="p-4 rounded-[12px] border border-[var(--danger-border)] bg-[var(--danger-soft)]/40 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="flex-1 text-xs text-[var(--text-primary)] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-[var(--danger)] shrink-0" />
            <span>Permanently erase all Treasury accounts, transactions, budgets, goals, and rules:</span>
          </div>
          <input
            type="text"
            value={deleteConfirm}
            onChange={(e) => setDeleteConfirm(e.target.value)}
            placeholder='Type "DELETE"'
            aria-label="Confirm deletion by typing DELETE"
            className="min-h-[44px] px-3 rounded-[10px] border border-[var(--danger-border)] bg-[var(--bg-surface)] text-xs font-mono text-[var(--text-primary)] sm:w-36"
          />
          <button
            type="button"
            onClick={handleDeleteAll}
            className="min-h-[44px] px-4 rounded-[10px] bg-[var(--danger)] text-white text-xs font-semibold cursor-pointer"
          >
            Delete All
          </button>
        </div>
      </section>
    </div>
  );
}
