import React, { useEffect, useState, useCallback } from 'react';
import { Lock, Plus, Trash2, BookOpen, Shield, Sparkles } from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';

export default function MotivationVaultWisdomPanel() {
  const toast = useToast();
  const [vault, setVault] = useState(null);
  const [wisdom, setWisdom] = useState([]);
  const [reasonText, setReasonText] = useState('');
  const [reasonTheme, setReasonTheme] = useState('family');
  const [noteForm, setNoteForm] = useState({
    text: '',
    source: 'channel_note',
    attribution: '@thepawnwise takeaway',
    sourceUrl: '',
    tags: 'pawnwise,strategy',
  });

  const load = useCallback(async () => {
    try {
      const [vRes, wRes] = await Promise.all([
        api.get('/motivation/vault'),
        api.get('/motivation/wisdom'),
      ]);
      setVault(vRes.data?.data || null);
      setWisdom(wRes.data?.data?.entries || []);
    } catch {
      // Non-blocking
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleAddReason = async (e) => {
    e.preventDefault();
    if (!reasonText.trim()) return;
    try {
      await api.post('/motivation/vault/entries', {
        text: reasonText.trim(),
        theme: reasonTheme,
      });
      setReasonText('');
      toast.success('Reason encrypted & saved to your vault.');
      await load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not add reason.');
    }
  };

  const handleDeleteReason = async (id) => {
    try {
      await api.delete(`/motivation/vault/entries/${id}`);
      toast.success('Reason removed.');
      await load();
    } catch {
      toast.error('Could not remove reason.');
    }
  };

  const handleToggleVaultOption = async (patch) => {
    try {
      await api.patch('/motivation/vault', patch);
      toast.success('Vault preference updated.');
      await load();
    } catch {
      toast.error('Could not update vault preference.');
    }
  };

  const handleAddWisdom = async (e) => {
    e.preventDefault();
    if (!noteForm.text.trim()) return;
    try {
      await api.post('/motivation/wisdom', {
        text: noteForm.text.trim(),
        source: noteForm.source,
        attribution: noteForm.attribution.trim(),
        sourceUrl: noteForm.sourceUrl.trim(),
        tags: noteForm.tags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
      });
      setNoteForm((p) => ({ ...p, text: '', sourceUrl: '' }));
      toast.success('Takeaway added to Wisdom Library.');
      await load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not add takeaway.');
    }
  };

  const handleDeleteWisdom = async (id) => {
    try {
      await api.delete(`/motivation/wisdom/${id}`);
      toast.success('Wisdom entry removed.');
      await load();
    } catch {
      toast.error('Could not delete wisdom entry.');
    }
  };

  const hardshipExcluded = (vault?.excludedThemes || []).includes('family_hardship');

  return (
    <div className="space-y-6">
      {/* Encrypted "My Reasons" Vault */}
      <section className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-[var(--accent)]" />
            <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              My Reasons Vault (Encrypted at Rest · AES-256-GCM)
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() =>
                handleToggleVaultOption({
                  excludedThemes: hardshipExcluded ? [] : ['family_hardship'],
                })
              }
              className="min-h-[38px] px-3 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-elevated)] font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5"
            >
              <Shield className="w-3.5 h-3.5 text-[var(--success)]" />
              Family hardship in push: {hardshipExcluded ? 'Excluded (Safe)' : 'Opted In'}
            </button>
            <button
              type="button"
              onClick={() =>
                handleToggleVaultOption({
                  chessMetaphorsEnabled: !vault?.chessMetaphorsEnabled,
                })
              }
              className="min-h-[38px] px-3 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-elevated)] font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
              Chess metaphors: {vault?.chessMetaphorsEnabled ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>

        <form onSubmit={handleAddReason} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={reasonText}
            onChange={(e) => setReasonText(e.target.value)}
            placeholder="Write a personal reason in your own words..."
            className="flex-1 min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-sm text-[var(--text-primary)]"
          />
          <select
            value={reasonTheme}
            onChange={(e) => setReasonTheme(e.target.value)}
            className="min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-xs text-[var(--text-primary)]"
          >
            <option value="family">Family</option>
            <option value="identity">Identity</option>
            <option value="ambition">Ambition</option>
            <option value="resilience">Resilience</option>
            <option value="family_hardship">Family Hardship (Sensitive)</option>
            <option value="custom">Custom</option>
          </select>
          <button
            type="submit"
            className="min-h-[44px] px-4 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            Encrypt &amp; Save
          </button>
        </form>

        <div className="space-y-2">
          {(vault?.entries || []).map((entry) => (
            <div
              key={entry.id}
              className="flex items-start justify-between gap-3 p-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-xs"
            >
              <div className="space-y-1">
                <p className="text-sm text-[var(--text-primary)]">{entry.text}</p>
                <span className="inline-block px-2 py-0.5 rounded bg-[var(--bg-surface)] text-[11px] text-[var(--text-muted)]">
                  Theme: {entry.theme}
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleDeleteReason(entry.id)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:text-[var(--danger)]"
                aria-label="Delete reason"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Wisdom Library + @thepawnwise Takeaway Importer */}
      <section className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-[var(--accent)]" />
          <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
            Wisdom Library &amp; @thepawnwise Note Importer ({wisdom.length})
          </h2>
        </div>

        <form onSubmit={handleAddWisdom} className="p-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-3">
          <div className="text-xs font-semibold text-[var(--text-secondary)]">
            Add a paraphrased video takeaway (e.g. @thepawnwise) or note
          </div>
          <textarea
            rows={2}
            value={noteForm.text}
            onChange={(e) => setNoteForm((p) => ({ ...p, text: e.target.value }))}
            placeholder="Short paraphrased takeaway in your own words (no verbatim transcripts)..."
            className="w-full p-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-sm text-[var(--text-primary)]"
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              value={noteForm.attribution}
              onChange={(e) => setNoteForm((p) => ({ ...p, attribution: e.target.value }))}
              placeholder="Source / Attribution (e.g. @thepawnwise)"
              className="min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs text-[var(--text-primary)]"
            />
            <input
              type="url"
              value={noteForm.sourceUrl}
              onChange={(e) => setNoteForm((p) => ({ ...p, sourceUrl: e.target.value }))}
              placeholder="Optional YouTube link"
              className="min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs text-[var(--text-primary)]"
            />
            <button
              type="submit"
              className="min-h-[44px] px-4 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              Add Takeaway
            </button>
          </div>
        </form>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {wisdom.map((w) => (
            <div
              key={w._id}
              className="p-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] flex items-start justify-between gap-2 text-xs"
            >
              <div className="space-y-1">
                <p className="text-[var(--text-primary)] leading-relaxed">{w.text}</p>
                <div className="text-[11px] text-[var(--text-muted)]">
                  {w.attribution || w.source} · used {w.useCount || 0}×
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleDeleteWisdom(w._id)}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:text-[var(--danger)] shrink-0"
                aria-label="Delete wisdom entry"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
