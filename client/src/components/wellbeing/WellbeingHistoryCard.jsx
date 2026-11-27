import React, { useState, useEffect } from 'react';
import {
  Heart,
  Moon,
  Zap,
  Activity,
  AlertTriangle,
  Trash2,
  Calendar,
  Sparkles,
  ShieldCheck,
  RefreshCw,
  Plus,
  VolumeX,
  Info,
} from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';

export const WellbeingHistoryCard = ({
  onCheckInRequested,
  onFeelDownRequested,
  refreshTrigger = 0,
}) => {
  const toast = useToast();
  const [days, setDays] = useState(14);
  const [logs, setLogs] = useState([]);
  const [averages, setAverages] = useState({ avgMood: null, avgEnergy: null, avgSleep: null });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [isClearing, setIsClearing] = useState(false);

  const fetchHistory = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await api.get(`/bodyweight/wellbeing/history?days=${days}`);
      const payload = res.data?.data;
      const historyList = Array.isArray(payload)
        ? payload
        : Array.isArray(payload?.history)
          ? payload.history
          : [];
      setLogs(historyList);
      if (payload?.averages) {
        setAverages(payload.averages);
      }
    } catch (err) {
      console.error('[WellbeingHistoryCard] Failed to fetch wellbeing history:', err);
      setError(err.message || 'Failed to load wellbeing history from server.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHistory();
  }, [days, refreshTrigger]);

  const handleDeleteEntry = async (id, date) => {
    if (!window.confirm(`Delete check-in entry for ${date}?`)) return;
    try {
      setDeletingId(id);
      await api.delete(`/bodyweight/wellbeing/entry/${id}`);
      toast.success(`Check-in for ${date} deleted.`);
      setLogs((prev) => (Array.isArray(prev) ? prev.filter((item) => item && item._id !== id) : []));
    } catch (err) {
      toast.error(err.message || 'Failed to delete entry.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleClearHistory = async () => {
    if (!window.confirm('Are you sure you want to purge all wellbeing check-in history? This cannot be undone.')) {
      return;
    }
    try {
      setIsClearing(true);
      await api.delete('/bodyweight/wellbeing/history');
      toast.success('Wellbeing history completely cleared.');
      setLogs([]);
      setAverages({ avgMood: null, avgEnergy: null, avgSleep: null });
    } catch (err) {
      toast.error(err.message || 'Failed to clear wellbeing history.');
    } finally {
      setIsClearing(false);
    }
  };

  const safeLogs = Array.isArray(logs) ? logs : [];

  // Compute Averages defensively
  const computedAvgMood = safeLogs.length
    ? (safeLogs.reduce((acc, l) => acc + (Number(l?.mood) || 0), 0) / safeLogs.length).toFixed(1)
    : '-';
  const computedAvgEnergy = safeLogs.length
    ? (safeLogs.reduce((acc, l) => acc + (Number(l?.energy) || 0), 0) / safeLogs.length).toFixed(1)
    : '-';
  const computedAvgSleep = safeLogs.length
    ? (safeLogs.reduce((acc, l) => acc + (Number(l?.sleepHours) || 0), 0) / safeLogs.length).toFixed(1)
    : '-';

  const hasLogs = safeLogs.length > 0;
  const avgMood = hasLogs ? computedAvgMood : averages?.avgMood != null ? Number(averages.avgMood).toFixed(1) : '--';
  const avgEnergy = hasLogs ? computedAvgEnergy : averages?.avgEnergy != null ? Number(averages.avgEnergy).toFixed(1) : '--';
  const avgSleep = hasLogs ? computedAvgSleep : averages?.avgSleep != null ? Number(averages.avgSleep).toFixed(1) : '--';
  const sharpPainCount = safeLogs.filter((l) => l && l.painSeverity === 'sharp').length;

  // Chart rendering coordinates (backend already returns chronological oldest -> newest order)
  const sortedLogs = safeLogs;
  const svgWidth = 560;
  const svgHeight = 160;
  const padding = { top: 20, right: 25, bottom: 30, left: 35 };

  const getX = (idx) => {
    if (sortedLogs.length <= 1) return padding.left + (svgWidth - padding.left - padding.right) / 2;
    return padding.left + (idx / (sortedLogs.length - 1)) * (svgWidth - padding.left - padding.right);
  };

  // Scales: Sleep is 0 to 12h, Mood/Energy is 1 to 5
  const getSleepY = (val) => {
    const clamped = Math.max(0, Math.min(12, Number(val) || 0));
    return svgHeight - padding.bottom - (clamped / 12) * (svgHeight - padding.top - padding.bottom);
  };

  const getFiveScaleY = (val) => {
    const clamped = Math.max(1, Math.min(5, Number(val) || 3));
    return svgHeight - padding.bottom - ((clamped - 1) / 4) * (svgHeight - padding.top - padding.bottom);
  };

  const moodPoints = sortedLogs.map((l, i) => `${getX(i)},${getFiveScaleY(l?.mood)}`);
  const energyPoints = sortedLogs.map((l, i) => `${getX(i)},${getFiveScaleY(l?.energy)}`);
  const sleepPoints = sortedLogs.map((l, i) => `${getX(i)},${getSleepY(l?.sleepHours)}`);

  return (
    <div
      data-testid="wellbeing-tab-container"
      className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-6"
    >
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[var(--danger-soft)] text-[var(--danger)] border border-[var(--danger-border)] flex items-center justify-center shrink-0">
            <Heart className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-[var(--text-primary)] font-display">
                Wellbeing & Recovery Tracker
              </h2>
              <span className="px-2.5 py-0.5 rounded-lg text-xs bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] font-medium">
                Private & Adaptive
              </span>
            </div>
            <p className="text-[var(--text-muted)] text-xs mt-1">
              Autonomous physiological checks that calibrate volume, protect joints, and silence harsh cues when fatigued.
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
          <div className="flex items-center bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-xl p-1 text-xs">
            <button
              type="button"
              data-testid="filter-14-days-btn"
              onClick={() => setDays(14)}
              className={`min-h-[44px] px-3 py-1.5 rounded-lg font-medium transition-colors ${
                days === 14
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-subtle)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              14 Days
            </button>
            <button
              type="button"
              data-testid="filter-30-days-btn"
              onClick={() => setDays(30)}
              className={`min-h-[44px] px-3 py-1.5 rounded-lg font-medium transition-colors ${
                days === 30
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-subtle)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              30 Days
            </button>
          </div>

          <button
            type="button"
            data-testid="header-checkin-btn"
            onClick={onCheckInRequested}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold flex items-center gap-1.5 transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Check In</span>
          </button>

          <button
            type="button"
            data-testid="header-feel-down-btn"
            onClick={onFeelDownRequested}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--danger-soft)] hover:opacity-90 text-[var(--danger)] border border-[var(--danger-border)] text-xs font-semibold flex items-center gap-1.5 transition-opacity"
          >
            <Heart className="w-4 h-4" />
            <span>I Feel Down</span>
          </button>
        </div>
      </div>

      {/* Error State with Retry Button */}
      {error && (
        <div
          data-testid="wellbeing-error-state"
          className="p-4 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-soft)] text-[var(--danger)] text-xs flex flex-wrap items-center justify-between gap-3 animate-fadeIn"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            data-testid="wellbeing-retry-btn"
            onClick={fetchHistory}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--danger)] text-[var(--accent-fg)] font-semibold flex items-center gap-1.5 transition-opacity hover:opacity-90"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && safeLogs.length === 0 ? (
        <div data-testid="wellbeing-loading-skeleton" className="space-y-6 animate-pulse">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-24 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]"
              />
            ))}
          </div>
          <div className="h-44 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]" />
          <div className="h-32 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]" />
        </div>
      ) : (
        <>
          {/* Metric Stat Tiles */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
              <div className="flex items-center justify-between text-[var(--text-muted)] text-xs mb-1">
                <span>Average Mood</span>
                <Heart className="w-3.5 h-3.5 text-[var(--danger)] shrink-0" />
              </div>
              <div className="text-xl font-bold tabular-nums text-[var(--text-primary)]">
                {avgMood} <span className="text-xs text-[var(--text-muted)] font-normal">/ 5</span>
              </div>
              <div className="text-xs text-[var(--text-muted)] mt-1">
                {avgMood !== '-' && Number(avgMood) >= 3.5
                  ? 'Balanced & resilient'
                  : avgMood !== '-'
                    ? 'Gentle pace needed'
                    : 'No data yet'}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
              <div className="flex items-center justify-between text-[var(--text-muted)] text-xs mb-1">
                <span>Average Energy</span>
                <Zap className="w-3.5 h-3.5 text-[var(--warning)] shrink-0" />
              </div>
              <div className="text-xl font-bold tabular-nums text-[var(--text-primary)]">
                {avgEnergy} <span className="text-xs text-[var(--text-muted)] font-normal">/ 5</span>
              </div>
              <div className="text-xs text-[var(--text-muted)] mt-1">
                {avgEnergy !== '-' && Number(avgEnergy) >= 3
                  ? 'Readiness intact'
                  : avgEnergy !== '-'
                    ? 'Fatigue signaled'
                    : 'No data yet'}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
              <div className="flex items-center justify-between text-[var(--text-muted)] text-xs mb-1">
                <span>Average Sleep</span>
                <Moon className="w-3.5 h-3.5 text-[var(--info)] shrink-0" />
              </div>
              <div className="text-xl font-bold tabular-nums text-[var(--text-primary)]">
                {avgSleep} <span className="text-xs text-[var(--text-muted)] font-normal">hrs</span>
              </div>
              <div className="text-xs text-[var(--text-muted)] mt-1">
                {avgSleep !== '-' && Number(avgSleep) >= 7
                  ? 'Full CNS recovery'
                  : avgSleep !== '-'
                    ? 'Sub-optimal recovery'
                    : 'No data yet'}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
              <div className="flex items-center justify-between text-[var(--text-muted)] text-xs mb-1">
                <span>Sharp Pain Events</span>
                <AlertTriangle className="w-3.5 h-3.5 text-[var(--danger)] shrink-0" />
              </div>
              <div className="text-xl font-bold tabular-nums text-[var(--text-primary)]">
                {sharpPainCount}
              </div>
              <div className="text-xs text-[var(--text-muted)] mt-1">
                {sharpPainCount === 0 ? 'Connective tissue safe' : 'Progression halted for joint care'}
              </div>
            </div>
          </div>

          {/* SVG Trend Chart */}
          {sortedLogs.length > 1 ? (
            <div className="p-4 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[var(--text-primary)]">
                  Trajectory ({days} Days)
                </span>
                <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--text-muted)]">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[var(--danger)] inline-block" /> Mood (1-5)
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[var(--warning)] inline-block" /> Energy (1-5)
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[var(--info)] inline-block" /> Sleep (0-12h)
                  </span>
                </div>
              </div>

              <div className="w-full overflow-x-auto">
                <svg
                  viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                  className="w-full h-44 select-none font-sans"
                >
                  {/* Grid lines */}
                  {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                    const y = svgHeight - padding.bottom - ratio * (svgHeight - padding.top - padding.bottom);
                    return (
                      <line
                        key={ratio}
                        x1={padding.left}
                        y1={y}
                        x2={svgWidth - padding.right}
                        y2={y}
                        stroke="var(--border-subtle)"
                        strokeDasharray="3 3"
                      />
                    );
                  })}

                  {/* Paths */}
                  {sleepPoints.length > 1 && (
                    <path
                      d={`M ${sleepPoints.join(' L ')}`}
                      fill="none"
                      stroke="var(--info, #3b82f6)"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}
                  {energyPoints.length > 1 && (
                    <path
                      d={`M ${energyPoints.join(' L ')}`}
                      fill="none"
                      stroke="var(--warning, #f59e0b)"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}
                  {moodPoints.length > 1 && (
                    <path
                      d={`M ${moodPoints.join(' L ')}`}
                      fill="none"
                      stroke="var(--danger, #f43f5e)"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}

                  {/* Data Dots & X-axis labels */}
                  {sortedLogs.map((l, i) => {
                    const x = getX(i);
                    const isFirstOrLast = i === 0 || i === sortedLogs.length - 1 || i % 4 === 0;
                    return (
                      <g key={l?._id || i}>
                        <circle cx={x} cy={getFiveScaleY(l?.mood)} r="3.5" fill="var(--danger, #f43f5e)" />
                        <circle cx={x} cy={getFiveScaleY(l?.energy)} r="3.5" fill="var(--warning, #f59e0b)" />
                        <circle cx={x} cy={getSleepY(l?.sleepHours)} r="3.5" fill="var(--info, #3b82f6)" />
                        {isFirstOrLast && (
                          <text
                            x={x}
                            y={svgHeight - 8}
                            textAnchor="middle"
                            fontSize="12"
                            fill="var(--text-muted)"
                            className="font-mono"
                          >
                            {l?.date ? String(l.date).slice(5) : ''}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>
          ) : null}

          {/* Log History Entries List */}
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[var(--text-primary)]">
                Recent Check-Ins ({safeLogs.length})
              </span>
              {safeLogs.length > 0 && (
                <button
                  type="button"
                  data-testid="purge-history-btn"
                  onClick={handleClearHistory}
                  disabled={isClearing}
                  className="min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-medium text-[var(--danger)] hover:bg-[var(--danger-soft)] transition-colors flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Purge History</span>
                </button>
              )}
            </div>

            {safeLogs.length === 0 ? (
              <div
                data-testid="wellbeing-empty-state"
                className="py-8 text-center rounded-xl bg-[var(--bg-elevated)] border border-dashed border-[var(--border-subtle)] space-y-3 p-6"
              >
                <Heart className="w-8 h-8 text-[var(--text-muted)] mx-auto" />
                <h3 className="font-bold text-sm text-[var(--text-primary)]">
                  No check-ins recorded yet
                </h3>
                <p className="text-xs text-[var(--text-muted)] max-w-sm mx-auto">
                  Daily check-ins calibrate your volume, protect your joints, and keep the Drill Instructor grounded.
                </p>
                <button
                  type="button"
                  data-testid="checkin-now-btn"
                  onClick={onCheckInRequested}
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-sm font-semibold transition-colors inline-flex items-center justify-center"
                >
                  Check In Now
                </button>
              </div>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {[...safeLogs].reverse().map((log) => {
                  if (!log) return null;
                  const isEased = (log.intensityReduction || 0) > 0 || log.sessionAdjustment !== 'normal';
                  const isRest = log.sessionAdjustment === 'mandatory_rest';

                  return (
                    <div
                      key={log._id || log.date}
                      className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--border-default)] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-1.5 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-[var(--text-primary)] font-mono tabular-nums text-xs">
                            {log.date}
                          </span>

                          {/* Status Badges */}
                          {isRest ? (
                            <span className="px-2.5 py-0.5 rounded-lg text-xs bg-[var(--danger-soft)] text-[var(--danger)] border border-[var(--danger-border)] font-semibold inline-flex items-center gap-1">
                              <AlertTriangle className="w-3.5 h-3.5" /> Mandatory Rest
                            </span>
                          ) : isEased ? (
                            <span className="px-2.5 py-0.5 rounded-lg text-xs bg-[var(--warning-soft)] text-[var(--warning)] border border-[var(--warning-border)] font-semibold inline-flex items-center gap-1">
                              <Activity className="w-3.5 h-3.5" /> Volume -{Math.round((log.intensityReduction || 0) * 100)}%
                            </span>
                          ) : (
                            <span className="px-2.5 py-0.5 rounded-lg text-xs bg-[var(--success-soft)] text-[var(--success)] border border-[var(--success-border)] font-medium">
                              Full Protocol
                            </span>
                          )}

                          {log.drillInstructorSilenced && (
                            <span className="px-2.5 py-0.5 rounded-lg text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] inline-flex items-center gap-1">
                              <VolumeX className="w-3.5 h-3.5" /> Drill Instructor Muted
                            </span>
                          )}
                        </div>

                        {/* Metrics Row */}
                        <div className="flex items-center gap-3 text-xs text-[var(--text-secondary)] flex-wrap tabular-nums">
                          <span className="flex items-center gap-1">
                            <Heart className="w-3.5 h-3.5 text-[var(--danger)]" /> Mood: <strong className="text-[var(--text-primary)]">{log.mood || '-'}/5</strong>
                          </span>
                          <span className="flex items-center gap-1">
                            <Zap className="w-3.5 h-3.5 text-[var(--warning)]" /> Energy: <strong className="text-[var(--text-primary)]">{log.energy || '-'}/5</strong>
                          </span>
                          <span className="flex items-center gap-1">
                            <Moon className="w-3.5 h-3.5 text-[var(--info)]" /> Sleep: <strong className="text-[var(--text-primary)]">{log.sleepHours || '-'}h</strong>
                          </span>
                          {log.sorenessAreas && Array.isArray(log.sorenessAreas) && log.sorenessAreas.length > 0 && !log.sorenessAreas.includes('none') && (
                            <span className="text-[var(--text-muted)]">
                              Sore: {log.sorenessAreas.join(', ')}
                            </span>
                          )}
                        </div>

                        {log.notes && (
                          <p className="text-xs text-[var(--text-muted)] italic">
                            "{log.notes}"
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 self-end sm:self-center">
                        <button
                          type="button"
                          data-testid="delete-entry-btn"
                          onClick={() => handleDeleteEntry(log._id, log.date)}
                          disabled={deletingId === log._id}
                          aria-label="Delete this check-in"
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--danger)] rounded-xl hover:bg-[var(--danger-soft)] transition-colors"
                          title="Delete this check-in"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}

      {/* Safety & Reset Footer Guarantee */}
      <div className="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs text-[var(--text-muted)] flex items-start gap-2.5">
        <ShieldCheck className="w-4 h-4 text-[var(--success)] shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="leading-relaxed">
            <strong className="text-[var(--text-primary)]">White Room Privacy & Safety Standard:</strong> Check-in logs are encrypted with your account. They are never sold or shared. Resetting the Bodyweight module completely wipes every wellbeing record and reset entry from the database.
          </p>
        </div>
      </div>
    </div>
  );
};

export default WellbeingHistoryCard;
