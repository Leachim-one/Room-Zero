import React, { useState, useEffect } from 'react';
import {
  Search,
  Sparkles,
  Plus,
  Edit3,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  BookOpen,
} from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import IgboSpeakButton from './IgboSpeakButton';

const IGBO_DIACRITICS = ['ị', 'ọ', 'ụ', 'ṅ', 'á', 'à', 'é', 'è', 'í', 'ì', 'ó', 'ò', 'ú', 'ù'];

export default function IgboVocabBankPanel({
  level = 1,
  items = [],
  isLoading = false,
  onItemsChanged,
  onAddToSrs,
}) {
  const toast = useToast();
  const [englishQuery, setEnglishQuery] = useState('');
  const [lookingUp, setLookingUp] = useState(false);
  const [draft, setDraft] = useState(null);
  const [savingDraft, setSavingDraft] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [bankFilter, setBankFilter] = useState('level'); // level | mine | packs
  const [searchTerm, setSearchTerm] = useState('');
  const [curatedPacks, setCuratedPacks] = useState({ packs: [], items: [] });
  const [selectedPack, setSelectedPack] = useState('all');
  const [visibleLimit, setVisibleLimit] = useState(60);

  useEffect(() => {
    setVisibleLimit(60);
  }, [level, bankFilter, searchTerm]);

  useEffect(() => {
    if (bankFilter === 'packs') {
      api
        .get(`/languages/igbo/packs?pack=${encodeURIComponent(selectedPack)}&search=${encodeURIComponent(searchTerm)}`)
        .then((res) => setCuratedPacks(res.data?.data || { packs: [], items: [] }))
        .catch(() => {});
    }
  }, [bankFilter, selectedPack, searchTerm]);

  const handleLookup = async (e) => {
    e?.preventDefault?.();
    const q = englishQuery.trim();
    if (!q) return;
    setLookingUp(true);
    try {
      const res = await api.get(`/languages/igbo/vocab/lookup?english=${encodeURIComponent(q)}`);
      const d = res.data?.data;
      if (d) {
        setDraft({
          igbo: d.igbo || '',
          english: d.english || q,
          partOfSpeech: d.partOfSpeech || 'noun',
          exampleIgbo: d.exampleIgbo || '',
          exampleEnglish: d.exampleEnglish || '',
          alternatives: d.alternatives || [],
          uncertain: Boolean(d.uncertain),
          uncertaintyNote: d.uncertaintyNote || '',
          confidence: d.confidence || 'curated',
          source: d.source || 'curated_dictionary',
          level: Math.min(3, Math.max(1, Number(level) || 1)),
          type: (d.igbo || '').trim().split(/\s+/).length <= 1 ? 'word' : 'phrase',
          addToSrs: true,
        });
      }
    } catch (err) {
      toast.error(err.message || 'Lookup failed.');
    } finally {
      setLookingUp(false);
    }
  };

  const handleSaveDraft = async (e) => {
    e.preventDefault();
    if (!draft?.igbo?.trim() || !draft?.english?.trim()) {
      toast.error('Both Igbo and English fields are required.');
      return;
    }
    setSavingDraft(true);
    try {
      const res = await api.post('/languages/igbo/items', {
        igbo: draft.igbo.trim(),
        english: draft.english.trim(),
        partOfSpeech: draft.partOfSpeech,
        exampleIgbo: draft.exampleIgbo,
        exampleEnglish: draft.exampleEnglish,
        alternatives: draft.alternatives,
        uncertaintyNote: draft.uncertaintyNote,
        confidence: draft.confidence,
        level: draft.level,
        type: draft.type,
        verified: draft.source === 'igbo_api' || draft.source === 'curated_dictionary',
        source: draft.source === 'groq_ai_fallback' ? 'ai' : draft.source === 'igbo_api' ? 'dictionary' : 'user',
        addToSrs: draft.addToSrs !== false,
      });
      toast.success(
        `Saved "${res.data?.data?.igbo}" to Vocabulary Bank${
          draft.addToSrs !== false ? ' & queued into daily SRS!' : '.'
        }`
      );
      setDraft(null);
      setEnglishQuery('');
      onItemsChanged?.();
    } catch (err) {
      toast.error(err.message || 'Could not save entry.');
    } finally {
      setSavingDraft(false);
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingItem?._id) return;
    try {
      await api.patch(`/languages/igbo/items/${editingItem._id}`, {
        igbo: editingItem.igbo,
        english: editingItem.english,
        partOfSpeech: editingItem.partOfSpeech || '',
        exampleIgbo: editingItem.exampleIgbo || '',
        exampleEnglish: editingItem.exampleEnglish || '',
        notes: editingItem.notes || '',
        level: editingItem.level,
        verified: editingItem.verified,
      });
      toast.success('Vocabulary entry updated.');
      setEditingItem(null);
      onItemsChanged?.();
    } catch (err) {
      toast.error(err.message || 'Update failed.');
    }
  };

  const handleDelete = async (item) => {
    try {
      await api.delete(`/languages/igbo/items/${item._id}`);
      toast.success(`Deleted "${item.igbo}".`);
      onItemsChanged?.();
    } catch (err) {
      toast.error(err.message || 'Could not delete item.');
    }
  };

  const visibleItems = items.filter((item) => {
    if (bankFilter === 'mine' && !item.userId) return false;
    if (item.type === 'dialogue' || item.type === 'story') return false;
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      return (
        String(item.igbo || '').toLowerCase().includes(q) ||
        String(item.english || '').toLowerCase().includes(q) ||
        String(item.exampleIgbo || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div
      data-testid="igbo-vocab-bank-panel"
      className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 shadow-[var(--shadow-sm)] space-y-4"
    >
      {/* 5.3 English -> Igbo Auto-Lookup Bar */}
      <form
        onSubmit={handleLookup}
        className="p-4 rounded-[12px] border border-[var(--accent-border)] bg-[var(--accent-soft)] space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display font-semibold text-sm sm:text-base text-[var(--text-primary)] flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[var(--accent)]" />
              <span>English → Igbo Auto-Lookup &amp; Add</span>
            </h3>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Type an English word to fetch Igbo with tone marks, part of speech, example sentence &amp; audio — then confirm or edit before saving.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              data-testid="ig-vocab-lookup-input"
              value={englishQuery}
              onChange={(e) => setEnglishQuery(e.target.value)}
              placeholder='Type an English word (e.g. "water", "market", "thank you", "peace")...'
              className="w-full min-h-[44px] pl-9 pr-3 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-sm text-[var(--text-primary)]"
            />
          </div>
          <button
            type="submit"
            data-testid="ig-vocab-lookup-btn"
            disabled={lookingUp || !englishQuery.trim()}
            className="min-h-[44px] px-4 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-[var(--text-on-accent)] text-xs sm:text-sm font-semibold"
          >
            {lookingUp ? 'Looking up...' : 'Lookup Igbo'}
          </button>
        </div>

        {/* Confirm / Edit Preview Card before Saving */}
        {draft && (
          <form
            onSubmit={handleSaveDraft}
            data-testid="ig-vocab-draft-preview"
            className="p-4 rounded-[12px] border border-[var(--border-default)] bg-[var(--bg-surface)] space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2 py-0.5 rounded-md bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-[11px] font-semibold text-[var(--text-secondary)]">
                  Source: {draft.source.replace(/_/g, ' ')}
                </span>
                {draft.uncertain ? (
                  <span
                    data-testid="ig-vocab-uncertain-badge"
                    className="px-2 py-0.5 rounded-md bg-[var(--warning-soft)] border border-[var(--warning-border)] text-[var(--warning)] text-[11px] font-semibold inline-flex items-center gap-1"
                  >
                    <AlertTriangle className="w-3 h-3" /> Uncertain / Verify Tones
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-md bg-[var(--success-soft)] text-[var(--success)] text-[11px] font-semibold inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" /> Dictionary Match
                  </span>
                )}
              </div>

              {draft.igbo && <IgboSpeakButton text={draft.igbo} compact label="Preview Audio" />}
            </div>

            {draft.uncertaintyNote && (
              <p className="text-xs text-[var(--warning)] bg-[var(--warning-soft)] border border-[var(--warning-border)] rounded-lg px-3 py-2">
                {draft.uncertaintyNote}
              </p>
            )}

            {draft.alternatives?.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-[var(--text-secondary)] font-medium">Alternatives:</span>
                {draft.alternatives.map((alt) => (
                  <button
                    key={alt}
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, igbo: alt }))}
                    className="px-2.5 py-1 rounded-lg border border-[var(--border-default)] bg-[var(--bg-inset)] hover:border-[var(--accent)] text-[var(--text-primary)] font-semibold"
                  >
                    {alt}
                  </button>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <label className="block text-xs font-medium text-[var(--text-secondary)]">
                Igbo (tone-marked)
                <input
                  type="text"
                  required
                  data-testid="ig-vocab-draft-igbo"
                  value={draft.igbo}
                  onChange={(e) => setDraft({ ...draft, igbo: e.target.value })}
                  className="mt-1 w-full min-h-[40px] px-3 rounded-lg border border-[var(--border-default)] bg-[var(--bg-inset)] text-sm font-mono font-semibold text-[var(--text-primary)]"
                />
              </label>
              <label className="block text-xs font-medium text-[var(--text-secondary)]">
                English Meaning
                <input
                  type="text"
                  required
                  value={draft.english}
                  onChange={(e) => setDraft({ ...draft, english: e.target.value })}
                  className="mt-1 w-full min-h-[40px] px-3 rounded-lg border border-[var(--border-default)] bg-[var(--bg-inset)] text-sm text-[var(--text-primary)]"
                />
              </label>
              <label className="block text-xs font-medium text-[var(--text-secondary)]">
                Part of Speech
                <input
                  type="text"
                  value={draft.partOfSpeech}
                  onChange={(e) => setDraft({ ...draft, partOfSpeech: e.target.value })}
                  className="mt-1 w-full min-h-[40px] px-3 rounded-lg border border-[var(--border-default)] bg-[var(--bg-inset)] text-sm text-[var(--text-primary)]"
                />
              </label>
            </div>

            <div className="grid grid-cols-7 gap-1 max-w-sm">
              {IGBO_DIACRITICS.map((ch) => (
                <button
                  key={`draft-${ch}`}
                  type="button"
                  onClick={() => setDraft((prev) => ({ ...prev, igbo: `${prev.igbo}${ch}` }))}
                  className="min-h-[34px] rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-xs font-semibold text-[var(--text-primary)]"
                >
                  {ch}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="block text-xs font-medium text-[var(--text-secondary)]">
                Example Sentence (Igbo)
                <input
                  type="text"
                  value={draft.exampleIgbo}
                  onChange={(e) => setDraft({ ...draft, exampleIgbo: e.target.value })}
                  className="mt-1 w-full min-h-[40px] px-3 rounded-lg border border-[var(--border-default)] bg-[var(--bg-inset)] text-xs text-[var(--text-primary)]"
                />
              </label>
              <label className="block text-xs font-medium text-[var(--text-secondary)]">
                Example Translation (English)
                <input
                  type="text"
                  value={draft.exampleEnglish}
                  onChange={(e) => setDraft({ ...draft, exampleEnglish: e.target.value })}
                  className="mt-1 w-full min-h-[40px] px-3 rounded-lg border border-[var(--border-default)] bg-[var(--bg-inset)] text-xs text-[var(--text-primary)]"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={draft.addToSrs !== false}
                  onChange={(e) => setDraft({ ...draft, addToSrs: e.target.checked })}
                />
                <span>Also add to daily SM-2 SRS review queue</span>
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDraft(null)}
                  className="min-h-[40px] px-3.5 py-1.5 rounded-lg border border-[var(--border-default)] text-xs font-semibold text-[var(--text-secondary)]"
                >
                  Discard
                </button>
                <button
                  type="submit"
                  data-testid="ig-vocab-save-draft-btn"
                  disabled={savingDraft}
                  className="min-h-[40px] px-4 py-1.5 rounded-lg bg-[var(--accent)] text-[var(--text-on-accent)] text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{savingDraft ? 'Saving...' : 'Confirm & Save to Bank'}</span>
                </button>
              </div>
            </div>
          </form>
        )}
      </form>

      {/* Bank View Controls & Search */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex items-center gap-1.5 p-1 rounded-[10px] bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-xs">
          {[
            { id: 'level', label: `Level ${level} Bank` },
            { id: 'mine', label: 'My Added Words' },
            { id: 'packs', label: 'Curated 330 Packs' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setBankFilter(t.id)}
              className={`min-h-[38px] px-3 py-1 rounded-lg font-semibold transition-colors ${
                bankFilter === t.id
                  ? 'bg-[var(--accent)] text-[var(--text-on-accent)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Filter words..."
          className="min-h-[40px] px-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-xs text-[var(--text-primary)]"
        />
      </div>

      {/* Curated 330 Packs Unified View */}
      {bankFilter === 'packs' ? (
        <div className="space-y-3">
          <select
            value={selectedPack}
            onChange={(e) => setSelectedPack(e.target.value)}
            className="min-h-[40px] px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-xs text-[var(--text-primary)]"
          >
            <option value="all">All 11 Topic Packs ({curatedPacks.items?.length || 0})</option>
            {(curatedPacks.packs || []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-[480px] overflow-y-auto pr-1">
            {(curatedPacks.items || []).map((entry, i) => (
              <div
                key={`${entry.igbo}-${i}`}
                className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-display text-base font-bold text-[var(--text-primary)]">
                        {entry.igbo}
                      </span>
                      <span className="text-[11px] px-1.5 py-0.5 rounded bg-[var(--bg-surface)] text-[var(--text-muted)]">
                        {entry.partOfSpeech}
                      </span>
                    </div>
                    <p className="text-xs font-medium text-[var(--success)]">{entry.english}</p>
                  </div>
                  <IgboSpeakButton text={entry.igbo} compact />
                </div>
                {entry.exampleIgbo && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)] pt-1 border-t border-[var(--border-subtle)]">
                    <span>
                      {entry.exampleIgbo} — <em>{entry.exampleEnglish}</em>
                    </span>
                    <IgboSpeakButton text={entry.exampleIgbo} compact showSlow={false} />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
          {isLoading ? (
            <p className="py-8 text-center text-sm text-[var(--text-secondary)]">Loading vocabulary...</p>
          ) : visibleItems.length === 0 ? (
            <p className="py-8 text-center text-sm text-[var(--text-secondary)]">
              No vocabulary entries match this filter yet. Use English → Igbo Lookup above to add words!
            </p>
          ) : (
            <>
              {visibleItems.slice(0, visibleLimit).map((item) => (
              <div key={item._id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-display text-base font-bold text-[var(--text-primary)]">
                      {item.igbo}
                    </span>
                    {item.partOfSpeech && (
                      <span className="text-[11px] px-1.5 py-0.5 rounded bg-[var(--bg-inset)] text-[var(--text-muted)]">
                        {item.partOfSpeech}
                      </span>
                    )}
                    {item.confidence === 'ai_estimated' || !item.verified ? (
                      <span className="px-2 py-0.5 rounded-[6px] text-[11px] font-medium bg-[var(--warning-soft)] text-[var(--warning)]">
                        Unverified
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-[6px] text-[11px] font-medium bg-[var(--success-soft)] text-[var(--success)]">
                        Verified
                      </span>
                    )}
                  </div>
                  <p className="text-xs sm:text-sm font-medium text-[var(--text-secondary)]">
                    &ldquo;{item.english}&rdquo;
                  </p>
                  {item.exampleIgbo && (
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                      <BookOpen className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {item.exampleIgbo}
                        {item.exampleEnglish ? ` — "${item.exampleEnglish}"` : ''}
                      </span>
                      <IgboSpeakButton text={item.exampleIgbo} compact showSlow={false} />
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <IgboSpeakButton text={item.igbo} itemId={item._id} compact />
                  <button
                    type="button"
                    onClick={() => onAddToSrs?.(item)}
                    className="min-h-[38px] px-2.5 py-1 rounded-lg border border-[var(--border-default)] bg-[var(--bg-elevated)] text-xs font-semibold text-[var(--accent)]"
                  >
                    + SRS
                  </button>
                  <button
                    type="button"
                    aria-label={`Edit ${item.igbo}`}
                    onClick={() => setEditingItem({ ...item })}
                    className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  {(item.userId || item.source === 'user' || item.source === 'ai') && (
                    <button
                      type="button"
                      aria-label={`Delete ${item.igbo}`}
                      onClick={() => handleDelete(item)}
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--danger)]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
              ))}
              {visibleItems.length > visibleLimit && (
                <div className="pt-3 flex justify-center">
                  <button
                    type="button"
                    onClick={() => setVisibleLimit((n) => n + 60)}
                    className="min-h-[40px] px-4 rounded-xl border border-[var(--border-default)] bg-[var(--bg-elevated)] text-xs font-semibold text-[var(--text-primary)]"
                  >
                    Show more ({visibleItems.length - visibleLimit} remaining)
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Edit Modal */}
      {editingItem && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-md rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 space-y-3"
          >
            <h4 className="font-display text-base font-bold text-[var(--text-primary)]">
              Edit Vocabulary Entry
            </h4>
            <label className="block text-xs font-medium text-[var(--text-secondary)]">
              Igbo Text
              <input
                type="text"
                required
                value={editingItem.igbo}
                onChange={(e) => setEditingItem({ ...editingItem, igbo: e.target.value })}
                className="mt-1 w-full min-h-[40px] px-3 rounded-lg border border-[var(--border-default)] bg-[var(--bg-inset)] text-sm font-mono text-[var(--text-primary)]"
              />
            </label>
            <label className="block text-xs font-medium text-[var(--text-secondary)]">
              English Meaning
              <input
                type="text"
                required
                value={editingItem.english}
                onChange={(e) => setEditingItem({ ...editingItem, english: e.target.value })}
                className="mt-1 w-full min-h-[40px] px-3 rounded-lg border border-[var(--border-default)] bg-[var(--bg-inset)] text-sm text-[var(--text-primary)]"
              />
            </label>
            <label className="block text-xs font-medium text-[var(--text-secondary)]">
              Example Sentence (Igbo)
              <input
                type="text"
                value={editingItem.exampleIgbo || ''}
                onChange={(e) => setEditingItem({ ...editingItem, exampleIgbo: e.target.value })}
                className="mt-1 w-full min-h-[40px] px-3 rounded-lg border border-[var(--border-default)] bg-[var(--bg-inset)] text-xs text-[var(--text-primary)]"
              />
            </label>
            <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)]">
              <input
                type="checkbox"
                checked={Boolean(editingItem.verified)}
                onChange={(e) => setEditingItem({ ...editingItem, verified: e.target.checked })}
              />
              <span>Mark as verified Igbo spelling/tones</span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="px-3.5 py-2 rounded-lg border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[var(--accent)] text-[var(--text-on-accent)] text-xs font-semibold"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
