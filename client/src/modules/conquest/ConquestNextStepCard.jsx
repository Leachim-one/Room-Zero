import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Flag, ArrowRight, Bell, Calendar, CheckCircle2 } from 'lucide-react';
import api from '../../api/axios';
import { useModuleRegistry } from '../navigation/ModuleRegistryContext';

export default function ConquestNextStepCard() {
  const { isModuleEnabled } = useModuleRegistry();
  const enabled = isModuleEnabled('conquest');
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!enabled) {
      setSummary(null);
      setLoading(false);
      return;
    }
    try {
      const res = await api.get('/conquest/next-step');
      setSummary(res.data?.data || null);
    } catch {
      // Never block Dashboard rendering if Conquest API is unreachable
    } finally {
      setLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    load();
  }, [load]);

  if (!enabled || loading || !summary) return null;

  const { activeTrack, nextStep, nextCheckpoint, readyTrackAlert, followupsDueCount } = summary;

  return (
    <section
      data-testid="dashboard-conquest-next-step"
      aria-label="Conquest next step"
      className="h-full rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)] flex flex-col justify-between gap-3.5 min-w-0"
    >
      <div className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Flag className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <h3 className="font-display text-sm font-semibold text-[var(--text-primary)] truncate">
              Ventures · Next Step
            </h3>
            {activeTrack && (
              <span className="px-2 py-0.5 rounded-[6px] text-xs font-medium bg-[var(--accent-tint)] border border-[var(--accent-border)] text-[var(--accent-text)] shrink-0">
                {activeTrack.name} · {activeTrack.progressPct}%
              </span>
            )}
          </div>

          <Link
            to="/ventures"
            className="inline-flex items-center gap-1 min-h-[44px] px-2 rounded-[8px] text-xs font-semibold text-[var(--accent-text)] hover:underline shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
          >
            <span>Open Ventures</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {readyTrackAlert?.active && (
          <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-[10px] border border-[var(--warning-border)] bg-[var(--warning-soft)] text-xs text-[var(--text-primary)]">
            <span className="inline-flex items-center gap-2 font-medium">
              <Bell className="w-4 h-4 text-[var(--warning)] shrink-0" />
              {readyTrackAlert.message}
            </span>
            <Link
              to="/ventures"
              className="min-h-[36px] inline-flex items-center px-3 rounded-[8px] bg-[var(--accent)] text-[var(--accent-ink)] font-semibold"
            >
              Review &amp; Accept
            </Link>
          </div>
        )}

        {activeTrack && nextStep ? (
          <div className="p-3.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[var(--accent-text)]">
                Phase {nextStep.phase}: {nextStep.phaseTitle}
              </span>
              {nextStep.due_date && (
                <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[var(--text-secondary)]">
                  <Calendar className="w-3.5 h-3.5" />
                  Due {nextStep.due_date}
                </span>
              )}
            </div>
            <div className="text-sm font-semibold text-[var(--text-primary)]">{nextStep.title}</div>
            {nextStep.details && (
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed line-clamp-2">
                {nextStep.details}
              </p>
            )}
          </div>
        ) : activeTrack ? (
          <div className="flex items-center gap-2 text-sm text-[var(--success)] font-medium">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            All steps on {activeTrack.name} are complete.
          </div>
        ) : (
          <p className="text-xs text-[var(--text-secondary)]">
            No active exclusive track right now. Open Ventures to review ready tracks.
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
        {nextCheckpoint ? (
          <span className="truncate">
            Next checkpoint:{' '}
            <strong className="text-[var(--text-primary)]">{nextCheckpoint.title}</strong>
            {nextCheckpoint.date ? ` (${nextCheckpoint.date})` : ''}
          </span>
        ) : (
          <span className="text-[var(--text-tertiary)]">1 active track limit enforced</span>
        )}
        {followupsDueCount > 0 && (
          <span className="px-2 py-0.5 rounded-[6px] bg-[var(--warning-soft)] border border-[var(--warning-border)] text-[var(--text-primary)] font-semibold shrink-0">
            {followupsDueCount} follow-up{followupsDueCount === 1 ? '' : 's'} due
          </span>
        )}
      </div>
    </section>
  );
}
