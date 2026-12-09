import React from 'react';
import { Link } from 'react-router-dom';
import {
  Clock,
  Sparkles,
  Plus,
  Bell,
  Edit3,
  Trash2,
  Flag,
  BookOpen,
} from 'lucide-react';

/**
 * Shared Day Detail panel body used by both desktop sidebar drawer and mobile BottomSheet.
 */
export default function CalendarDayDetailContent({
  selectedDate,
  selectedDayData,
  selectedDayExtra,
  occurrencesByDate,
  observancesByDate,
  trackEventsByDate,
  spendingByDate,
  conquestEnabled,
  treasuryEnabled,
  libraryEnabled,
  showSpendingLayer,
  onToggleSpendingLayer,
  onOpenNewEventModal,
  onEditEvent,
  onRequestDeleteEvent,
  formatDuration,
  moduleMeta,
}) {
  const dayEvents = occurrencesByDate[selectedDate] || [];
  const dayObs = observancesByDate[selectedDate] || [];
  const dayTracks = trackEventsByDate[selectedDate] || [];
  const daySpend = spendingByDate[selectedDate];
  const readingItems = (selectedDayData.items || []).filter((it) => it.module === 'reading');

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2.5 text-xs">
        <div className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
          <div className="text-xs text-[var(--text-muted)]">Events</div>
          <div className="font-bold font-mono tabular-nums text-base text-[var(--text-primary)] mt-0.5">
            {selectedDayData.count || 0}
          </div>
        </div>
        <div className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
          <div className="text-xs text-[var(--text-muted)]">Duration</div>
          <div className="font-bold font-mono tabular-nums text-base text-[var(--text-primary)] mt-0.5">
            {formatDuration(selectedDayData.totalDurationSec)}
          </div>
        </div>
      </div>

      {/* Enriched CS Track Day Ledger */}
      {(selectedDayExtra || selectedDayData.csLedger) && (() => {
        const csDay = selectedDayExtra || selectedDayData.csLedger;
        const hasCsDetail =
          (csDay.hoursLearned || 0) > 0 ||
          (csDay.hoursBuilt || 0) > 0 ||
          (csDay.sessions?.length || 0) > 0 ||
          (csDay.topicsStudied?.length || 0) > 0 ||
          (csDay.projectWork?.length || 0) > 0 ||
          Boolean(csDay.mentorDayVerdict?.summary);
        if (!hasCsDetail) return null;
        return (
          <div
            data-testid="calendar-day-cs-ledger"
            className="p-3.5 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] space-y-2 text-xs"
          >
            <div className="flex items-center justify-between text-xs font-semibold text-[var(--accent)]">
              <span className="flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                CS Track Day Log
              </span>
              <span className="font-mono tabular-nums">
                {csDay.hoursLearned || 0}h Learn · {csDay.hoursBuilt || 0}h Build
              </span>
            </div>

            {csDay.topicsStudied?.length > 0 && (
              <div className="space-y-1">
                {csDay.topicsStudied.slice(0, 4).map((t, i) => (
                  <div key={i} className="text-xs text-[var(--text-primary)] break-words">
                    • <strong>{t.topicName}</strong>
                    {t.userNote || t.mentorSummary ? `: ${t.userNote || t.mentorSummary}` : ''}
                  </div>
                ))}
              </div>
            )}

            {csDay.mentorDayVerdict?.summary && (
              <div className="pt-1.5 border-t border-[var(--accent-border)] text-xs text-[var(--text-secondary)]">
                <strong className="text-[var(--text-primary)]">Mentor Verdict:</strong>{' '}
                {csDay.mentorDayVerdict.summary}
              </div>
            )}

            {csDay.moneyLogs?.length > 0 && (
              <div className="pt-1.5 border-t border-[var(--accent-border)] space-y-1 font-mono text-xs tabular-nums">
                <div className="font-semibold text-[var(--success)]">Money Log (₦)</div>
                {csDay.moneyLogs.map((m) => (
                  <div key={m._id} className="flex justify-between text-[var(--text-primary)]">
                    <span>
                      {m.type === 'cost' ? 'Cost' : 'Received'}: {m.source}
                    </span>
                    <span className={m.type === 'cost' ? 'text-[var(--danger)]' : 'text-[var(--success)]'}>
                      {m.type === 'cost' ? '-' : '+'}
                      {m.displayAmount}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })()}

      {/* Scheduled Events & Observances for Selected Date */}
      <div
        data-testid="calendar-day-scheduled"
        className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2.5 text-xs"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
            <Bell className="w-3.5 h-3.5 text-[var(--accent)]" />
            Events &amp; Observances ({dayEvents.length + dayObs.length})
          </span>
          <button
            type="button"
            onClick={() => onOpenNewEventModal(selectedDate)}
            className="min-h-[44px] px-2.5 text-xs font-semibold text-[var(--accent-text)] hover:underline inline-flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> Add
          </button>
        </div>
        {dayEvents.map((ev) => (
          <div
            key={`${ev.id}-${ev.occurrenceDate}`}
            className="flex items-start justify-between gap-2 p-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
          >
            <div className="min-w-0 flex-1">
              <div
                className={`font-semibold text-[var(--text-primary)] break-words ${
                  ev.completed ? 'line-through opacity-60' : ''
                }`}
              >
                {ev.title}
              </div>
              <div className="text-xs text-[var(--text-muted)]">
                {ev.category} · {ev.allDay ? 'All day' : ev.time}
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => onEditEvent(ev)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--accent)] hover:bg-[var(--bg-elevated)]"
                title="Edit event"
                aria-label="Edit event"
              >
                <Edit3 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onRequestDeleteEvent(ev)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--danger)] hover:bg-[var(--danger-soft)]"
                title="Delete event"
                aria-label="Delete event"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
        {dayObs.map((obs) => (
          <div
            key={obs.id}
            className="p-2.5 rounded-xl bg-[var(--warning-soft)] border border-[var(--warning-border)] text-xs"
          >
            <div className="font-semibold text-[var(--text-primary)] break-words">{obs.title}</div>
            {obs.note && <div className="text-xs text-[var(--text-secondary)] mt-0.5">{obs.note}</div>}
          </div>
        ))}
        {dayEvents.length === 0 && dayObs.length === 0 && (
          <div className="text-xs text-[var(--text-muted)]">
            No events or observances on {selectedDate}.
          </div>
        )}
      </div>

      {/* Conquest Track Steps, Checkpoints & Follow-ups */}
      {conquestEnabled && dayTracks.length > 0 && (
        <div
          data-testid="calendar-day-tracks"
          className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2 text-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
              <Flag className="w-3.5 h-3.5 text-indigo-500" />
              Tracks ({dayTracks.length})
            </span>
            <Link
              to="/conquest"
              className="text-xs font-semibold text-[var(--accent-text)] hover:underline"
            >
              Open Conquest →
            </Link>
          </div>
          {dayTracks.map((te) => (
            <div
              key={te._id || te.sourceKey}
              className="p-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-0.5"
            >
              <div className="flex items-start justify-between gap-2">
                <span
                  className={`font-semibold text-[var(--text-primary)] break-words ${
                    te.completed ? 'line-through opacity-60' : ''
                  }`}
                >
                  {te.title}
                </span>
                <span className="px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] text-[10px] font-medium text-[var(--text-muted)] shrink-0">
                  {te.category || 'Tracks'}
                </span>
              </div>
              {te.details && (
                <div className="text-xs text-[var(--text-muted)] line-clamp-2">{te.details}</div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Treasury Daily Spending Layer */}
      {treasuryEnabled && (
        <div
          data-testid="calendar-day-spending"
          className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2 text-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--text-secondary)]">
              Daily Spending (Treasury)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onToggleSpendingLayer}
                className="min-h-[44px] px-2 text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                {showSpendingLayer ? 'Hide badges' : 'Show badges'}
              </button>
              <Link
                to="/treasury"
                className="min-h-[44px] inline-flex items-center text-xs font-semibold text-[var(--accent-text)] hover:underline"
              >
                Treasury →
              </Link>
            </div>
          </div>
          {daySpend?.items?.length > 0 ? (
            <div className="space-y-1.5">
              {daySpend.items.map((sp) => (
                <div
                  key={sp.id}
                  className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[var(--text-primary)] break-words">
                      {sp.category}
                      {sp.note ? ` · ${sp.note}` : ''}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] capitalize">
                      {sp.recipient} · {sp.reasonTag}
                    </div>
                  </div>
                  <span
                    className={`font-mono font-bold tabular-nums shrink-0 ${
                      sp.direction === 'income'
                        ? 'text-[var(--success)]'
                        : 'text-[var(--text-primary)]'
                    }`}
                  >
                    {sp.direction === 'income' ? '+' : '-'}₦
                    {Math.round(sp.amount || 0).toLocaleString('en-US')}
                  </span>
                </div>
              ))}
              <div className="flex items-center justify-between pt-1.5 border-t border-[var(--border-subtle)] font-mono font-bold text-[var(--text-primary)]">
                <span>Grand Total Spent</span>
                <span>
                  ₦{Math.round(daySpend.totalSpent || 0).toLocaleString('en-US')}
                </span>
              </div>
            </div>
          ) : (
            <div className="text-xs text-[var(--text-muted)]">
              No spending recorded on {selectedDate}.
            </div>
          )}
        </div>
      )}

      {/* Reading Log */}
      {libraryEnabled && readingItems.length > 0 && (() => {
        const totalMins = readingItems.reduce(
          (acc, it) => acc + Number(it.metrics?.minutesRead || Math.round((it.durationSec || 0) / 60) || 0),
          0
        );
        return (
          <div
            data-testid="calendar-day-reading"
            className="p-3.5 rounded-xl border border-violet-500/30 bg-violet-500/10 space-y-2 text-xs"
          >
            <div className="flex items-center justify-between gap-2 text-xs font-semibold text-violet-700 dark:text-violet-300">
              <span className="flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5" />
                Reading Session{readingItems.length === 1 ? '' : 's'} ({readingItems.length})
              </span>
              <span className="font-mono tabular-nums">{totalMins}m read</span>
            </div>
            <div className="space-y-1.5">
              {readingItems.map((it) => {
                const mins = Number(it.metrics?.minutesRead || Math.round((it.durationSec || 0) / 60) || 0);
                const pages = Number(it.metrics?.pagesRead || it.metrics?.currentPage || 0);
                const totalPages = Number(it.metrics?.totalPages || 0);
                const pct = Number(it.metrics?.progressPct || 0);
                return (
                  <div
                    key={it.id}
                    className="p-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-0.5"
                  >
                    <div className="font-semibold text-[var(--text-primary)] break-words">
                      {it.meta?.bookTitle || 'Book'}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-[var(--text-secondary)]">
                      <span>{mins}m</span>
                      {pages > 0 && (
                        <span>
                          · {totalPages > 0 ? `Page ${pages}/${totalPages}` : `${pages} pages`}
                        </span>
                      )}
                      <span>· {pct}%</span>
                      {it.meta?.lastChapter && (
                        <span className="break-words">· {it.meta.lastChapter}</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* Raw Event Activity List */}
      {!selectedDayData.items || selectedDayData.items.length === 0 ? (
        <div
          data-testid="calendar-day-empty"
          className="p-4 rounded-xl border border-dashed border-[var(--border-subtle)] text-xs text-[var(--text-muted)]"
        >
          No activity recorded on this date.
        </div>
      ) : (
        <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
          {selectedDayData.items.map((item) => {
            const meta = moduleMeta[item.module] || {
              label: item.module,
              badge: '',
              dot: 'bg-[var(--text-muted)]',
            };
            const metricEntries = Object.entries(item.metrics || {}).filter(
              ([, v]) => v !== null && v !== undefined && v !== ''
            );
            return (
              <div
                key={item.id}
                className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-1.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`px-2 py-0.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 ${meta.badge}`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${meta.dot || 'bg-current'}`} />
                    {meta.label}
                  </span>
                  <span className="text-xs font-mono tabular-nums text-[var(--text-muted)] flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    {item.localTime || '00:00'}
                  </span>
                </div>

                <div className="flex items-center justify-between text-[var(--text-primary)]">
                  <span>{item.kind}</span>
                  {typeof item.score === 'number' && (
                    <span className="font-bold font-mono tabular-nums text-[var(--success)]">
                      Score: {item.score}
                    </span>
                  )}
                </div>

                {metricEntries.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1 text-xs text-[var(--text-muted)]">
                    {metricEntries.slice(0, 4).map(([k, v]) => (
                      <span
                        key={k}
                        className="px-2 py-0.5 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] font-mono"
                      >
                        {k}: {String(v)}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
