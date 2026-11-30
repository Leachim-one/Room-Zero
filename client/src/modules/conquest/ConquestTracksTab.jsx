import React, { useState, useEffect } from 'react';
import {
  CheckCircle2,
  Circle,
  Calendar,
  Flag,
  AlertTriangle,
  Clock,
  Save,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';

export default function ConquestTracksTab({
  track,
  todayKey,
  dailyLogs = [],
  onRefresh,
}) {
  const toast = useToast();
  const [expandedStepId, setExpandedStepId] = useState(null);
  const [noteDrafts, setNoteDrafts] = useState({});
  const [savingStepId, setSavingStepId] = useState(null);

  const [cpActualDrafts, setCpActualDrafts] = useState({});
  const [savingCpId, setSavingCpId] = useState(null);

  const existingTodayLog = dailyLogs.find(
    (l) => l.date === todayKey && String(l.track_id) === String(track?._id)
  );

  const [logForm, setLogForm] = useState({
    date: todayKey,
    hours: 0,
    messages: 0,
    replies: 0,
    previews: 0,
    quotes: 0,
    deposits: 0,
    income: 0,
    lesson: '',
  });
  const [savingLog, setSavingLog] = useState(false);

  useEffect(() => {
    setLogForm({
      date: todayKey,
      hours: existingTodayLog?.hours ?? 0,
      messages: existingTodayLog?.counters?.messages ?? 0,
      replies: existingTodayLog?.counters?.replies ?? 0,
      previews: existingTodayLog?.counters?.previews ?? 0,
      quotes: existingTodayLog?.counters?.quotes ?? 0,
      deposits: existingTodayLog?.counters?.deposits ?? 0,
      income: existingTodayLog?.counters?.income ?? 0,
      lesson: existingTodayLog?.lesson ?? '',
    });
  }, [todayKey, track?._id, existingTodayLog?._id]);

  if (!track) return null;

  const isEditable = track.status === 'active' || track.status === 'done';

  const handleToggleStep = async (step) => {
    if (!isEditable) {
      toast.error(`Accept "${track.name}" before checking off steps.`);
      return;
    }
    setSavingStepId(step._id);
    try {
      const nextDone = !step.done_at;
      const res = await api.patch(`/conquest/steps/${step._id}`, { done: nextDone });
      if (res.data?.data?.trackCompletion?.alert) {
        toast.success(res.data.data.trackCompletion.alert.message);
      } else {
        toast.success(nextDone ? 'Step completed.' : 'Step marked pending.');
      }
      await onRefresh();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not update step.');
    } finally {
      setSavingStepId(null);
    }
  };

  const handleSaveNote = async (step) => {
    setSavingStepId(step._id);
    try {
      await api.patch(`/conquest/steps/${step._id}`, {
        evidence_note: noteDrafts[step._id] ?? step.evidence_note ?? '',
      });
      toast.success('Evidence note saved.');
      await onRefresh();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save note.');
    } finally {
      setSavingStepId(null);
    }
  };

  const handleUpdateCheckpoint = async (cp, status) => {
    setSavingCpId(cp._id);
    try {
      await api.patch(`/conquest/checkpoints/${cp._id}`, {
        status,
        actual: cpActualDrafts[cp._id] !== undefined ? cpActualDrafts[cp._id] : cp.actual || '',
      });
      toast.success(
        status === 'hit'
          ? 'Checkpoint marked hit.'
          : status === 'missed'
          ? 'Checkpoint logged as missed — review the comeback action.'
          : 'Checkpoint updated.'
      );
      await onRefresh();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not update checkpoint.');
    } finally {
      setSavingCpId(null);
    }
  };

  const handleSaveDailyLog = async (e) => {
    e.preventDefault();
    setSavingLog(true);
    try {
      await api.put('/conquest/daily-log', {
        track_id: track._id,
        date: logForm.date || todayKey,
        hours: Number(logForm.hours) || 0,
        counters: {
          messages: Number(logForm.messages) || 0,
          replies: Number(logForm.replies) || 0,
          previews: Number(logForm.previews) || 0,
          quotes: Number(logForm.quotes) || 0,
          deposits: Number(logForm.deposits) || 0,
          income: Number(logForm.income) || 0,
        },
        lesson: logForm.lesson || '',
      });
      toast.success('Daily log saved.');
      await onRefresh();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save daily log.');
    } finally {
      setSavingLog(false);
    }
  };

  const trackLogs = dailyLogs.filter((l) => String(l.track_id) === String(track._id));

  return (
    <div className="space-y-6">
      {/* Phase Progress Overview */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {(track.phases || []).map((phase) => (
          <div
            key={phase.phase}
            className="p-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2"
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[var(--accent-text)]">Phase {phase.phase}</span>
              <span className="font-mono tabular-nums text-[var(--text-secondary)]">
                {phase.doneSteps}/{phase.totalSteps} ({phase.progressPct}%)
              </span>
            </div>
            <div className="text-sm font-semibold text-[var(--text-primary)]">
              {phase.phaseTitle}
            </div>
            {phase.phaseWindow && (
              <div className="text-xs text-[var(--text-muted)]">{phase.phaseWindow}</div>
            )}
            <div className="h-2 rounded-full bg-[var(--bg-inset)] overflow-hidden">
              <div
                className="h-full rounded-full bg-[var(--accent)] transition-all"
                style={{ width: `${phase.progressPct}%` }}
              />
            </div>
          </div>
        ))}
      </div>

      {/* Checklist Per Phase */}
      <div className="space-y-4">
        {(track.phases || []).map((phase) => (
          <section
            key={phase.phase}
            className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--border-subtle)]">
              <div>
                <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                  Phase {phase.phase}: {phase.phaseTitle}
                </h3>
                {phase.phaseWindow && (
                  <p className="text-xs text-[var(--text-muted)]">{phase.phaseWindow}</p>
                )}
              </div>
              <span className="px-2.5 py-1 rounded-[8px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-mono tabular-nums text-[var(--text-secondary)]">
                {phase.doneSteps} / {phase.totalSteps} done
              </span>
            </div>

            <div className="space-y-2">
              {phase.steps.map((step) => {
                const isDone = Boolean(step.done_at);
                const isOpen = expandedStepId === step._id;
                const draftVal =
                  noteDrafts[step._id] !== undefined ? noteDrafts[step._id] : step.evidence_note || '';
                return (
                  <div
                    key={step._id}
                    data-testid={`conquest-step-${step.seedKey || step._id}`}
                    className={`rounded-[12px] border transition-colors ${
                      isDone
                        ? 'border-[var(--success-border)] bg-[var(--success-soft)]/40'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-inset)]'
                    }`}
                  >
                    <div className="flex items-start gap-2.5 p-3">
                      <button
                        type="button"
                        disabled={!isEditable || savingStepId === step._id}
                        onClick={() => handleToggleStep(step)}
                        aria-label={isDone ? `Mark "${step.title}" pending` : `Complete "${step.title}"`}
                        className="min-h-[44px] min-w-[44px] -m-1.5 flex items-center justify-center rounded-[10px] text-[var(--accent)] disabled:opacity-40 shrink-0"
                      >
                        {isDone ? (
                          <CheckCircle2 className="w-5 h-5 text-[var(--success)]" />
                        ) : (
                          <Circle className="w-5 h-5 text-[var(--text-muted)]" />
                        )}
                      </button>

                      <div className="flex-1 min-w-0 pt-0.5 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`text-sm font-medium ${
                              isDone
                                ? 'line-through text-[var(--text-secondary)]'
                                : 'text-[var(--text-primary)]'
                            }`}
                          >
                            {step.title}
                          </span>
                          {!step.required && (
                            <span className="px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] text-[11px] text-[var(--text-muted)]">
                              Optional
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-muted)]">
                          {step.due_date ? (
                            <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                              <Calendar className="w-3.5 h-3.5" />
                              {step.due_date}
                            </span>
                          ) : (
                            <span>Schedules on Accept</span>
                          )}
                          {step.evidence_note && (
                            <span className="text-[var(--text-secondary)] truncate max-w-md">
                              Note: {step.evidence_note}
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setExpandedStepId(isOpen ? null : step._id)}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0"
                        aria-label="Toggle step details"
                      >
                        {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </button>
                    </div>

                    {isOpen && (
                      <div className="px-4 pb-4 pt-1 border-t border-[var(--border-subtle)] space-y-3">
                        {step.details && (
                          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                            {step.details}
                          </p>
                        )}
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={draftVal}
                            disabled={!isEditable}
                            onChange={(e) =>
                              setNoteDrafts((prev) => ({ ...prev, [step._id]: e.target.value }))
                            }
                            placeholder="Add evidence note (link, lead count, sample exported...)"
                            className="flex-1 min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs text-[var(--text-primary)]"
                          />
                          <button
                            type="button"
                            disabled={!isEditable || savingStepId === step._id}
                            onClick={() => handleSaveNote(step)}
                            className="min-h-[44px] px-4 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-elevated)] text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                          >
                            <Save className="w-3.5 h-3.5" />
                            Save Note
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      {/* Friday Checkpoint View */}
      <section
        data-testid="conquest-checkpoints-section"
        className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4"
      >
        <div className="flex items-center gap-2">
          <Flag className="w-4 h-4 text-[var(--accent)] shrink-0" />
          <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
            Checkpoints (Target vs Actual + If Missed Action)
          </h3>
        </div>

        <div className="space-y-3">
          {(track.checkpoints || []).map((cp) => {
            const actualVal =
              cpActualDrafts[cp._id] !== undefined ? cpActualDrafts[cp._id] : cp.actual || '';
            const statusChip =
              cp.status === 'hit'
                ? 'bg-[var(--success-soft)] text-[var(--success)] border-[var(--success-border)]'
                : cp.status === 'missed'
                ? 'bg-[var(--warning-soft)] text-[var(--warning)] border-[var(--warning-border)]'
                : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]';

            return (
              <div
                key={cp._id}
                className="p-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-[var(--text-primary)]">{cp.title}</div>
                    <div className="text-xs font-mono tabular-nums text-[var(--text-muted)]">
                      {cp.date ? `Date: ${cp.date}` : 'Date set on Accept'}
                    </div>
                  </div>
                  <span className={`px-2.5 py-0.5 rounded-[6px] border text-xs font-semibold capitalize ${statusChip}`}>
                    {cp.status}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-[10px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-1">
                    <div className="font-semibold text-[var(--text-secondary)]">Target</div>
                    <p className="text-[var(--text-primary)] leading-relaxed">{cp.target}</p>
                  </div>
                  <div className="p-3 rounded-[10px] bg-[var(--warning-soft)]/50 border border-[var(--warning-border)] space-y-1">
                    <div className="font-semibold text-[var(--warning)] inline-flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      If you miss it
                    </div>
                    <p className="text-[var(--text-primary)] leading-relaxed">{cp.action_if_missed}</p>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={actualVal}
                    onChange={(e) =>
                      setCpActualDrafts((prev) => ({ ...prev, [cp._id]: e.target.value }))
                    }
                    placeholder="Record actual result (e.g. 2 samples done, 44 leads, 12 warm messages sent)"
                    className="flex-1 min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs text-[var(--text-primary)]"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={savingCpId === cp._id}
                      onClick={() => handleUpdateCheckpoint(cp, 'hit')}
                      className="min-h-[44px] px-3.5 rounded-[10px] bg-[var(--success)] text-white text-xs font-semibold disabled:opacity-50"
                    >
                      Mark Hit
                    </button>
                    <button
                      type="button"
                      disabled={savingCpId === cp._id}
                      onClick={() => handleUpdateCheckpoint(cp, 'missed')}
                      className="min-h-[44px] px-3.5 rounded-[10px] border border-[var(--warning-border)] bg-[var(--warning-soft)] text-[var(--text-primary)] text-xs font-semibold disabled:opacity-50"
                    >
                      Mark Missed
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3-Minute Daily Log Form */}
      <section
        data-testid="conquest-daily-log-section"
        className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              3-Minute Daily Log (Rule 9: Log numbers daily)
            </h3>
          </div>
          <span className="text-xs font-mono tabular-nums text-[var(--text-muted)]">
            Date: {logForm.date}
          </span>
        </div>

        <form onSubmit={handleSaveDailyLog} className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            {[
              { key: 'hours', label: 'Hours', step: '0.25' },
              { key: 'messages', label: 'Messages', step: '1' },
              { key: 'replies', label: 'Replies', step: '1' },
              { key: 'previews', label: 'Previews', step: '1' },
              { key: 'quotes', label: 'Quotes', step: '1' },
              { key: 'deposits', label: 'Deposits', step: '1' },
              { key: 'income', label: 'Income (NGN)', step: '100' },
            ].map((field) => (
              <label key={field.key} className="block space-y-1">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  {field.label}
                </span>
                <input
                  type="number"
                  min="0"
                  step={field.step}
                  value={logForm[field.key]}
                  onChange={(e) =>
                    setLogForm((prev) => ({ ...prev, [field.key]: e.target.value }))
                  }
                  className="w-full min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-sm font-mono tabular-nums text-[var(--text-primary)]"
                />
              </label>
            ))}
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              One honest lesson or observation from today
            </span>
            <textarea
              rows={2}
              value={logForm.lesson}
              onChange={(e) => setLogForm((prev) => ({ ...prev, lesson: e.target.value }))}
              placeholder="What got replies? What stalled? What will you tweak tomorrow?"
              className="w-full p-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-sm text-[var(--text-primary)]"
            />
          </label>

          <button
            type="submit"
            disabled={savingLog}
            className="min-h-[44px] px-5 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {savingLog ? 'Saving...' : 'Save Daily Log'}
          </button>
        </form>

        {trackLogs.length > 0 && (
          <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2">
            <div className="text-xs font-semibold text-[var(--text-secondary)]">Recent Logs</div>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {trackLogs.slice(0, 7).map((l) => (
                <div
                  key={l._id}
                  className="p-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-xs space-y-1"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 font-mono tabular-nums">
                    <span className="font-semibold text-[var(--text-primary)]">{l.date}</span>
                    <span className="text-[var(--text-secondary)]">
                      {l.hours}h · {l.counters?.messages || 0} msg · {l.counters?.replies || 0} rep ·{' '}
                      {l.counters?.previews || 0} prev · {l.counters?.quotes || 0} q ·{' '}
                      {l.counters?.deposits || 0} dep
                    </span>
                  </div>
                  {l.lesson && <p className="text-[var(--text-secondary)]">{l.lesson}</p>}
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
