import React, { useState, useEffect } from 'react';
import { Layers, Sparkles, BookmarkPlus, Trash2, ArrowRight, Info } from 'lucide-react';
import { formatNgn } from './scentUtils';

export default function ScentCombinationsView({
  items = [],
  combosData,
  setCombosData,
  initialPair = null,
  api,
  toast,
  onOpenDetail,
}) {
  const [firstSlug, setFirstSlug] = useState(initialPair?.firstSlug || items[0]?.slug || '');
  const [secondSlug, setSecondSlug] = useState(initialPair?.secondSlug || items[1]?.slug || '');
  const [occasion, setOccasion] = useState('versatile');
  const [generating, setGenerating] = useState(false);
  const [suggestion, setSuggestion] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (initialPair?.firstSlug && initialPair?.secondSlug) {
      setFirstSlug(initialPair.firstSlug);
      setSecondSlug(initialPair.secondSlug);
    }
  }, [initialPair]);

  useEffect(() => {
    if (!firstSlug && items.length >= 2) {
      setFirstSlug(items[0].slug);
      setSecondSlug(items[1].slug);
    }
  }, [items, firstSlug]);

  const handleSuggest = async () => {
    if (!firstSlug || !secondSlug || firstSlug === secondSlug) {
      toast.error('Choose two different perfumes to combine.');
      return;
    }
    setGenerating(true);
    try {
      const res = await api.post('/scent-guide/combos/suggest', {
        firstSlug,
        secondSlug,
        occasion,
      });
      setSuggestion(res.data?.data || null);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not generate layering guide.');
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveCombo = async (comboToSave) => {
    if (!comboToSave) return;
    setSaving(true);
    try {
      await api.post('/scent-guide/combos', comboToSave);
      const refreshed = await api.get('/scent-guide/combos');
      setCombosData(refreshed.data?.data || { curated: [], saved: [] });
      toast.success('Layering combination saved!');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save combination.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSaved = async (comboId) => {
    const prev = combosData;
    setCombosData((curr) => ({
      ...curr,
      saved: (curr.saved || []).filter((c) => c._id !== comboId),
    }));
    try {
      await api.delete(`/scent-guide/combos/${comboId}`);
      toast.success('Saved combination removed.');
    } catch {
      setCombosData(prev);
      toast.error('Could not delete combination.');
    }
  };

  const sortedOptions = [...items].sort((a, b) =>
    `${a.house} ${a.name}`.localeCompare(`${b.house} ${b.name}`)
  );

  return (
    <div className="space-y-6">
      {/* Layering Studio */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold flex items-center gap-2">
              <Layers className="w-4 h-4 text-[var(--accent-text)]" />
              Layering Studio (Build & Test Combinations)
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Pick two perfumes to preview how their notes blend and a suggested spray order. Treat every blend as a flexible starting suggestion.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] bg-[var(--accent-tint)] text-[var(--accent-text)] font-medium">
            <Info className="w-3 h-3" />
            Suggestions · Always skin-test first
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <label className="md:col-span-4 space-y-1">
            <span className="text-xs font-medium text-[var(--text-secondary)]">First Perfume</span>
            <select
              value={firstSlug}
              onChange={(e) => setFirstSlug(e.target.value)}
              className="w-full px-3 py-2 rounded-lg text-sm border border-[var(--border-subtle)] bg-[var(--bg-inset)]"
            >
              {sortedOptions.map((it) => (
                <option key={it.slug} value={it.slug}>
                  {it.house} — {it.name} ({formatNgn(it.effectiveMinNgn ?? it.minNgn)})
                </option>
              ))}
            </select>
          </label>

          <label className="md:col-span-4 space-y-1">
            <span className="text-xs font-medium text-[var(--text-secondary)]">Second Perfume</span>
            <select
              value={secondSlug}
              onChange={(e) => setSecondSlug(e.target.value)}
              className="w-full px-3 py-2 rounded-lg text-sm border border-[var(--border-subtle)] bg-[var(--bg-inset)]"
            >
              {sortedOptions.map((it) => (
                <option key={it.slug} value={it.slug}>
                  {it.house} — {it.name} ({formatNgn(it.effectiveMinNgn ?? it.minNgn)})
                </option>
              ))}
            </select>
          </label>

          <label className="md:col-span-2 space-y-1">
            <span className="text-xs font-medium text-[var(--text-secondary)]">Setting</span>
            <select
              value={occasion}
              onChange={(e) => setOccasion(e.target.value)}
              className="w-full px-3 py-2 rounded-lg text-sm border border-[var(--border-subtle)] bg-[var(--bg-inset)]"
            >
              <option value="versatile">Versatile / Daily</option>
              <option value="office">Office / Class</option>
              <option value="date">Date / Evening</option>
              <option value="formal">Formal Event</option>
            </select>
          </label>

          <button
            type="button"
            onClick={handleSuggest}
            disabled={generating}
            className="md:col-span-2 h-[38px] px-4 rounded-lg text-xs font-semibold bg-[var(--accent)] text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] inline-flex items-center justify-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {generating ? 'Blending...' : 'Preview Blend'}
          </button>
        </div>

        {/* Live Suggestion Result */}
        {suggestion && (
          <div
            data-testid="combo-suggestion-card"
            className="rounded-xl border border-[var(--accent)]/30 bg-[var(--accent-tint)]/40 p-4 space-y-3"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                    Suggested Blend ({suggestion.source === 'curated' ? 'Curated' : suggestion.source === 'ai' ? 'AI Suggestion' : 'Note Balance'})
                  </span>
                  <h3 className="text-sm font-bold">{suggestion.title}</h3>
                </div>
                <p className="text-sm text-[var(--text-primary)] mt-1.5">{suggestion.expectedVibe}</p>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSaveCombo(suggestion)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[var(--accent)] text-[var(--accent-ink)] hover:bg-[var(--accent-hover)]"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                {saving ? 'Saving...' : 'Save Combo'}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-3">
                <div className="font-semibold text-[var(--accent-text)] mb-1">Which to spray first (Suggestion)</div>
                <p className="text-[var(--text-secondary)]">{suggestion.sprayOrder}</p>
                {suggestion.ratioTip && (
                  <p className="text-[var(--text-muted)] mt-1">Ratio tip: {suggestion.ratioTip}</p>
                )}
              </div>
              <div className="rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-3 space-y-1.5">
                <div className="font-semibold">Combined Notes Profile</div>
                <div className="flex flex-wrap gap-1.5">
                  {(suggestion.blendedNotes || []).map((n) => (
                    <span
                      key={n}
                      className="px-2 py-0.5 rounded-full bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-[11px]"
                    >
                      {n}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Saved User Combos */}
      <section className="space-y-3">
        <h3 className="text-sm font-bold">
          Your Saved Combinations ({(combosData?.saved || []).length})
        </h3>
        {(combosData?.saved || []).length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border-subtle)] p-5 text-center text-xs text-[var(--text-muted)]">
            No saved combos yet — preview a pair above and click &ldquo;Save Combo&rdquo; to keep it here.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {combosData.saved.map((combo) => (
              <div
                key={combo._id}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-semibold text-sm">{combo.title}</div>
                    <button
                      type="button"
                      onClick={() => handleDeleteSaved(combo._id)}
                      className="p-1.5 rounded-lg text-[var(--danger)] hover:bg-[var(--danger-tint)]"
                      aria-label={`Delete ${combo.title}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">{combo.expectedVibe}</p>
                  <p className="text-[11px] text-[var(--text-muted)]">{combo.sprayOrder}</p>
                </div>
                <div className="flex items-center justify-between text-[11px] pt-2 border-t border-[var(--border-subtle)]">
                  <span className="text-[var(--text-muted)]">
                    Pair est. total: {formatNgn(combo.combinedMinNgn)}
                  </span>
                  <div className="flex items-center gap-2">
                    {combo.firstItem && (
                      <button
                        type="button"
                        onClick={() => onOpenDetail(combo.firstItem)}
                        className="text-[var(--accent-text)] hover:underline"
                      >
                        {combo.firstItem.name}
                      </button>
                    )}
                    <ArrowRight className="w-3 h-3 text-[var(--text-muted)]" />
                    {combo.secondItem && (
                      <button
                        type="button"
                        onClick={() => onOpenDetail(combo.secondItem)}
                        className="text-[var(--accent-text)] hover:underline"
                      >
                        {combo.secondItem.name}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Curated Layering Ideas */}
      <section className="space-y-3">
        <h3 className="text-sm font-bold">
          Curated Nigerian-Climate Layering Ideas ({(combosData?.curated || []).length})
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {(combosData?.curated || []).map((combo) => (
            <div
              key={combo.id}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 flex flex-col justify-between gap-2.5"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold">{combo.title}</span>
                  <span className="text-[11px] tabular-nums font-medium text-[var(--accent-text)]">
                    from {formatNgn(combo.combinedMinNgn)}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-secondary)]">{combo.expectedVibe}</p>
                <p className="text-[11px] text-[var(--text-muted)]">{combo.sprayOrder}</p>
                <div className="flex flex-wrap gap-1 pt-1">
                  {(combo.blendedNotes || []).slice(0, 4).map((note) => (
                    <span
                      key={note}
                      className="px-2 py-0.5 rounded-full text-[10px] bg-[var(--bg-inset)] border border-[var(--border-subtle)]"
                    >
                      {note}
                    </span>
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleSaveCombo(combo)}
                className="w-full py-1.5 rounded-lg text-xs font-medium border border-[var(--border-subtle)] bg-[var(--bg-inset)] hover:border-[var(--accent)] hover:text-[var(--accent-text)] transition-colors"
              >
                Save to My Combos
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
