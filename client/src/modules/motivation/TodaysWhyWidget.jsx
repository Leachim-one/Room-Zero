import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Flame,
  ThumbsUp,
  ThumbsDown,
  Sparkles,
  RefreshCw,
  ShieldCheck,
  HeartHandshake,
  SlidersHorizontal,
} from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';

export const MOTIVATION_CHANGED_EVENT = 'rz:motivation-updated';

const INTENSITY_LABEL = {
  1: 'Calm',
  2: 'Steady',
  3: 'Fire',
};

export default function TodaysWhyWidget() {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [composing, setComposing] = useState(false);
  const [sendingFeedback, setSendingFeedback] = useState(false);

  const handleMotivateMe = async () => {
    if (composing) return;
    setComposing(true);
    try {
      const res = await api.post('/motivation/compose', { trigger: 'morning' });
      const composed = res.data?.data;
      if (composed?.text) {
        setData((prev) => ({
          ...(prev || { enabled: true }),
          recoveryMode: Boolean(composed.exhaustion?.exhausted),
          todayWhy: {
            deliveryId: composed.deliveryId,
            messageId: null,
            title: composed.exhaustion?.exhausted ? 'Tactical Retreat' : 'Motivate Me',
            text: composed.text,
            trigger: 'compose',
            module: 'all',
            intensity: composed.intensityUsed === 'gentle' ? 1 : composed.intensityUsed === 'fire' ? 3 : 2,
            isPrivate: true,
            isRecoveryMode: Boolean(composed.exhaustion?.exhausted),
            feedback: 'none',
          },
        }));
        toast.success('Fresh motivation composed from your real progress.');
      }
    } catch {
      toast.error('Could not compose motivation right now.');
    } finally {
      setComposing(false);
    }
  };

  const loadTodayWhy = useCallback(async ({ refresh = false } = {}) => {
    try {
      if (refresh) setRefreshing(true);
      const res = await api.get(`/motivation/today${refresh ? '?refresh=1' : ''}`);
      setData(res.data?.data || null);
    } catch {
      // Never block Dashboard if Motivation API is temporarily unavailable
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadTodayWhy();
    const onUpdated = () => loadTodayWhy();
    window.addEventListener(MOTIVATION_CHANGED_EVENT, onUpdated);
    return () => window.removeEventListener(MOTIVATION_CHANGED_EVENT, onUpdated);
  }, [loadTodayWhy]);

  const handleFeedback = async (action) => {
    const why = data?.todayWhy;
    if (!why?.messageId || sendingFeedback) return;
    setSendingFeedback(true);
    try {
      await api.post(`/motivation/messages/${why.messageId}/feedback`, {
        action,
        deliveryId: why.deliveryId,
      });
      setData((prev) =>
        prev?.todayWhy
          ? { ...prev, todayWhy: { ...prev.todayWhy, feedback: action } }
          : prev
      );
      const label =
        action === 'up'
          ? 'Weight boosted.'
          : action === 'down'
          ? 'Noted — will show less like this.'
          : 'Boosted more like this.';
      toast.success(label);
    } catch {
      toast.error('Could not save feedback.');
    } finally {
      setSendingFeedback(false);
    }
  };

  if (loading || !data || !data.enabled) return null;

  const why = data.todayWhy;

  return (
    <section
      data-testid="dashboard-todays-why"
      aria-label="Today's why"
      className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 shadow-[var(--shadow-sm)] space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Flame className="w-4 h-4 text-[var(--accent)] shrink-0" />
          <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
            Today&apos;s why
          </h2>
          {why && (
            <span className="px-2 py-0.5 rounded-[6px] text-xs font-medium bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
              {INTENSITY_LABEL[why.intensity] || 'Steady'}
            </span>
          )}
          {data.recoveryMode && (
            <span
              data-testid="todays-why-recovery-badge"
              className="px-2 py-0.5 rounded-[6px] text-xs font-medium bg-[var(--info-tint)] border border-[var(--info-border)] text-[var(--info-text)]"
            >
              Recovery pace
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {data.settings?.lockscreen_safe && (
            <span
              title="Lock-screen notifications show neutral copy only"
              className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-[8px] text-xs text-[var(--text-muted)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)]"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[var(--success)]" />
              Lock-screen safe
            </span>
          )}
          <button
            type="button"
            data-testid="todays-why-motivate-me-btn"
            disabled={composing}
            onClick={handleMotivateMe}
            className="min-h-[44px] px-3 inline-flex items-center gap-1.5 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold disabled:opacity-50 transition-colors"
          >
            <Flame className="w-3.5 h-3.5" />
            <span>{composing ? 'Composing…' : 'Motivate me'}</span>
          </button>
          <button
            type="button"
            data-testid="todays-why-refresh-btn"
            disabled={refreshing}
            onClick={() => loadTodayWhy({ refresh: true })}
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
            title="Show another message"
            aria-label="Show another motivation message"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
          <Link
            to="/motivation"
            data-testid="todays-why-manage-link"
            className="min-h-[44px] px-3 inline-flex items-center gap-1.5 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors no-underline"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Manage</span>
          </Link>
        </div>
      </div>

      {why ? (
        <div className="space-y-3">
          <p
            data-testid="todays-why-text"
            className="text-base sm:text-[17px] font-medium text-[var(--text-primary)] leading-relaxed max-w-[65ch]"
          >
            {why.text}
          </p>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="todays-why-thumbs-up"
                disabled={sendingFeedback || !why.messageId}
                onClick={() => handleFeedback('up')}
                className={`min-h-[44px] px-3 py-1.5 rounded-[10px] border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  why.feedback === 'up'
                    ? 'bg-[var(--success-tint)] border-[var(--success-border)] text-[var(--success-text)]'
                    : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <ThumbsUp className="w-3.5 h-3.5" />
                <span>Helped</span>
              </button>
              <button
                type="button"
                data-testid="todays-why-thumbs-down"
                disabled={sendingFeedback || !why.messageId}
                onClick={() => handleFeedback('down')}
                className={`min-h-[44px] px-3 py-1.5 rounded-[10px] border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  why.feedback === 'down'
                    ? 'bg-[var(--danger-tint)] border-[var(--danger-border)] text-[var(--danger-text)]'
                    : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <ThumbsDown className="w-3.5 h-3.5" />
                <span>Less</span>
              </button>
              <button
                type="button"
                data-testid="todays-why-more-like-this"
                disabled={sendingFeedback || !why.messageId}
                onClick={() => handleFeedback('more_like_this')}
                className={`min-h-[44px] px-3 py-1.5 rounded-[10px] border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  why.feedback === 'more_like_this'
                    ? 'bg-[var(--accent-tint)] border-[var(--accent-border)] text-[var(--accent-text)]'
                    : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>More like this</span>
              </button>
            </div>

            {why.isPrivate && (
              <span className="text-xs text-[var(--text-muted)] font-mono">
                In-app only · Private anchor
              </span>
            )}
          </div>
        </div>
      ) : (
        <p className="text-sm text-[var(--text-secondary)]">
          All messages for this pool were recently shown. Add more or adjust intensity in Manage.
        </p>
      )}

      {data.heavySupportBanner && (
        <div
          data-testid="todays-why-heavy-support"
          className="p-3.5 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] flex items-start gap-2.5 text-xs text-[var(--text-secondary)]"
        >
          <HeartHandshake className="w-4 h-4 text-[var(--accent-text)] shrink-0 mt-0.5" />
          <p className="leading-relaxed">{data.heavySupportBanner.message}</p>
        </div>
      )}
    </section>
  );
}
