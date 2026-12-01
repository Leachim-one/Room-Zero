import React, { useEffect, useState, useCallback } from 'react';
import {
  CalendarClock,
  BookOpen,
  Sparkles,
  AlertTriangle,
  Gauge,
  Save,
  ShieldCheck,
} from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';

export default function VenturePlaybookCapacityTab({ activeTrack, todayKey, onRefresh }) {
  const toast = useToast();
  const [ext, setExt] = useState(null);
  const [rebaseDate, setRebaseDate] = useState(todayKey);
  const [rebaseResult, setRebaseResult] = useState(null);
  const [rebasing, setRebasing] = useState(false);
  const [draftingId, setDraftingId] = useState(null);
  const [chapterDrafts, setChapterDrafts] = useState({});
  const [capForm, setCapForm] = useState({
    internshipHoursPerWeek: 24,
    csHoursPerWeek: 12,
    languagesHoursPerWeek: 4,
    workoutsHoursPerWeek: 4,
    ventureHoursPerWeek: 13,
  });
  const [capResult, setCapResult] = useState(null);

  const loadExt = useCallback(async () => {
    try {
      const res = await api.get('/conquest/extensions');
      const d = res.data?.data || null;
      setExt(d);
      if (d?.capacity) setCapResult(d.capacity);
    } catch {
      // Non-blocking
    }
  }, []);

  useEffect(() => {
    loadExt();
  }, [loadExt]);

  const handleRebase = async (e) => {
    e.preventDefault();
    if (!activeTrack?._id) return;
    setRebasing(true);
    try {
      const res = await api.post(`/conquest/tracks/${activeTrack._id}/rebase`, {
        newStartDate: rebaseDate,
      });
      setRebaseResult(res.data?.data || null);
      toast.success('Timeline rebased and Calendar synced.');
      await onRefresh();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not rebase timeline.');
    } finally {
      setRebasing(false);
    }
  };

  const handleCheckCapacity = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/conquest/capacity', {
        internshipHoursPerWeek: Number(capForm.internshipHoursPerWeek),
        csHoursPerWeek: Number(capForm.csHoursPerWeek),
        languagesHoursPerWeek: Number(capForm.languagesHoursPerWeek),
        workoutsHoursPerWeek: Number(capForm.workoutsHoursPerWeek),
        ventureHoursPerWeek: Number(capForm.ventureHoursPerWeek),
      });
      setCapResult(res.data?.data || null);
    } catch {
      toast.error('Could not compute capacity.');
    }
  };

  const handleImportChapter = async (ch) => {
    const content = chapterDrafts[ch._id] ?? ch.content ?? '';
    if (!content.trim()) {
      toast.error('Paste chapter content before saving.');
      return;
    }
    try {
      await api.patch(`/conquest/chapters/${ch._id}`, {
        content,
        sourceStatus: 'user_imported',
        reviewedByUser: true,
      });
      toast.success(`Chapter ${ch.chapterNumber} imported.`);
      await loadExt();
    } catch {
      toast.error('Could not save chapter.');
    }
  };

  const handleDraftWithAi = async (ch) => {
    setDraftingId(ch._id);
    try {
      await api.post(`/conquest/chapters/${ch._id}/draft-ai`);
      toast.success(`AI draft generated for Chapter ${ch.chapterNumber} (needs review).`);
      await loadExt();
    } catch {
      toast.error('Could not generate AI draft.');
    } finally {
      setDraftingId(null);
    }
  };

  if (!ext) {
    return (
      <div className="p-6 text-center text-xs text-[var(--text-muted)]">
        Loading Playbook Chapters, Rebase &amp; Capacity tools…
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Rebase Plan & Catch-up */}
      {activeTrack && (
        <section className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-[var(--accent)]" />
              <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                Rebase Plan &amp; Catch-Up ({activeTrack.name})
              </h3>
            </div>
            <span className="text-xs text-[var(--text-muted)]">
              Shifts incomplete steps &amp; checkpoints to your real start date
            </span>
          </div>

          <form onSubmit={handleRebase} className="flex flex-wrap items-end gap-3">
            <label className="space-y-1">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                Real Start Date
              </span>
              <input
                type="date"
                value={rebaseDate}
                onChange={(e) => setRebaseDate(e.target.value)}
                className="min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-sm text-[var(--text-primary)]"
              />
            </label>
            <button
              type="submit"
              disabled={rebasing}
              className="min-h-[44px] px-4 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold disabled:opacity-50"
            >
              {rebasing ? 'Rebasing…' : 'Rebase Plan & Sync Calendar'}
            </button>
          </form>

          {rebaseResult && (
            <div className="p-3.5 rounded-[10px] border border-[var(--accent-border)] bg-[var(--accent-tint)] text-xs space-y-1.5">
              <div className="font-semibold text-[var(--text-primary)]">
                Shifted {rebaseResult.stepsRebased} steps &amp; {rebaseResult.checkpointsRebased}{' '}
                checkpoints by {rebaseResult.deltaDays >= 0 ? '+' : ''}
                {rebaseResult.deltaDays} days (from {rebaseResult.originalBase} →{' '}
                {rebaseResult.newStartDate}).
              </div>
              {rebaseResult.catchUpPlan?.length > 0 && (
                <ul className="list-disc pl-4 space-y-0.5 text-[var(--text-secondary)]">
                  {rebaseResult.catchUpPlan.map((c) => (
                    <li key={c.stepId}>
                      <strong>{c.title}</strong> → catch up {c.suggestedCatchUpDate}: {c.tip}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
      )}

      {/* Weekly Capacity Check */}
      <section className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Gauge className="w-4 h-4 text-[var(--accent)]" />
          <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
            Weekly Capacity Guard (Protects ≥7h Sleep &amp; 3 Non-Negotiables)
          </h3>
        </div>

        <form onSubmit={handleCheckCapacity} className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 items-end">
          {[
            ['internshipHoursPerWeek', 'Internship (h)'],
            ['csHoursPerWeek', 'CS Track (h)'],
            ['languagesHoursPerWeek', 'Languages (h)'],
            ['workoutsHoursPerWeek', 'Body Forge (h)'],
            ['ventureHoursPerWeek', 'Venture (h)'],
          ].map(([k, label]) => (
            <label key={k} className="space-y-1">
              <span className="text-xs text-[var(--text-secondary)]">{label}</span>
              <input
                type="number"
                min="0"
                max="80"
                value={capForm[k]}
                onChange={(e) => setCapForm((p) => ({ ...p, [k]: e.target.value }))}
                className="w-full min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] font-mono text-sm text-[var(--text-primary)]"
              />
            </label>
          ))}
          <button
            type="submit"
            className="min-h-[44px] px-4 rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-xs font-semibold text-[var(--text-primary)]"
          >
            Check Load
          </button>
        </form>

        {capResult && (
          <div
            className={`p-3.5 rounded-[10px] border text-xs space-y-1.5 ${
              capResult.overloaded
                ? 'border-[var(--warning-border)] bg-[var(--warning-soft)]'
                : 'border-[var(--success-border)] bg-[var(--success-soft)]/50'
            }`}
          >
            <div className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
              {capResult.overloaded && <AlertTriangle className="w-4 h-4 text-[var(--warning)]" />}
              Total Weekly Load: {capResult.totalHours}h / {capResult.healthyMaxHours}h healthy cap
              {capResult.overloaded ? ` (+${capResult.excessHours}h over)` : ' (Sustainable)'}
            </div>
            <ul className="list-disc pl-4 space-y-0.5 text-[var(--text-secondary)]">
              {capResult.suggestions.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Three-Track Split + No Sensitive ID Notice */}
      <section className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
            AI Meta Ads — Three-Track Time Split
          </h3>
          <span className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
            <ShieldCheck className="w-3.5 h-3.5 text-[var(--success)]" />
            Never store BVN, NIN, or card numbers
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          {(ext.threeTracks || []).map((t) => (
            <div
              key={t.key}
              className="p-3.5 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-1"
            >
              <div className="font-semibold text-[var(--accent-text)]">
                {t.sharePct}% · {t.label}
              </div>
              <p className="text-[var(--text-secondary)] leading-relaxed">{t.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 14-Chapter Meta AI Ads Playbook Structure */}
      <section className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-[var(--accent)]" />
          <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
            AI Meta Ads Playbook (14-Chapter Structure)
          </h3>
        </div>
        <div className="space-y-3">
          {(ext.chapters || []).map((ch) => {
            const val = chapterDrafts[ch._id] !== undefined ? chapterDrafts[ch._id] : ch.content || '';
            return (
              <div
                key={ch._id}
                className="p-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold text-[var(--text-primary)]">
                    Chapter {ch.chapterNumber}: {ch.title}
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-[6px] border text-[11px] font-semibold ${
                      ch.sourceStatus === 'imported_from_source' || ch.sourceStatus === 'user_imported'
                        ? 'border-[var(--success-border)] bg-[var(--success-soft)] text-[var(--success)]'
                        : ch.sourceStatus === 'ai_drafted_needs_review'
                        ? 'border-[var(--warning-border)] bg-[var(--warning-soft)] text-[var(--warning)]'
                        : 'border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-muted)]'
                    }`}
                  >
                    {ch.sourceStatus === 'not_in_source_pdf'
                      ? 'Not in the source PDF'
                      : ch.sourceStatus === 'ai_drafted_needs_review'
                      ? 'AI-drafted (needs review)'
                      : ch.sourceStatus === 'user_imported'
                      ? 'User imported'
                      : 'Imported from source'}
                  </span>
                </div>

                {ch.aiDisclaimer && (
                  <div className="p-2 rounded-[8px] bg-[var(--warning-soft)] border border-[var(--warning-border)] text-[11px] text-[var(--text-primary)]">
                    {ch.aiDisclaimer}
                  </div>
                )}

                {ch.sourceStatus === 'imported_from_source' ? (
                  <p className="whitespace-pre-line text-[var(--text-secondary)] leading-relaxed">
                    {ch.content}
                  </p>
                ) : (
                  <div className="space-y-2">
                    <textarea
                      rows={3}
                      value={val}
                      onChange={(e) =>
                        setChapterDrafts((p) => ({ ...p, [ch._id]: e.target.value }))
                      }
                      placeholder="Not in the source PDF — paste your notes/chapter here or click Draft with AI."
                      className="w-full p-2.5 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs text-[var(--text-primary)]"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleImportChapter(ch)}
                        className="min-h-[40px] px-3 rounded-[8px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Save className="w-3.5 h-3.5" />
                        Save Imported Text
                      </button>
                      <button
                        type="button"
                        disabled={draftingId === ch._id}
                        onClick={() => handleDraftWithAi(ch)}
                        className="min-h-[40px] px-3 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 disabled:opacity-50"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
                        {draftingId === ch._id ? 'Drafting…' : 'Draft with AI'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Researched Perfume E-commerce Guide (Nigeria & Benin) */}
      <section className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
            Perfume E-commerce — Nigeria &amp; Benin Research Notes
          </h3>
          <span className="text-xs font-mono text-[var(--text-muted)]">
            Reviewed: {ext.perfumeResearch?.lastReviewed}
          </span>
        </div>
        <p className="p-3 rounded-[10px] border border-[var(--warning-border)] bg-[var(--warning-soft)] text-xs text-[var(--text-primary)]">
          {ext.perfumeResearch?.honestyBanner}
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {(ext.perfumeResearch?.sections || []).map((sec) => (
            <div
              key={sec.title}
              className="p-3.5 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-1.5"
            >
              <div className="font-semibold text-[var(--text-primary)]">{sec.title}</div>
              <p className="text-[var(--text-secondary)] leading-relaxed">{sec.summary}</p>
              <div className="text-[11px] text-[var(--text-muted)]">
                Sources: {sec.sources.join(' · ')}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
