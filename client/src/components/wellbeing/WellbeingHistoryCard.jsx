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
      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-6 space-y-6 shadow-sm"
    >
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800/80 pb-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-rose-500/10 text-rose-500 border border-rose-500/20">
            <Heart className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Wellbeing & Recovery Tracker
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium">
                Private & Adaptive
              </span>
            </div>
            <p className="text-slate-500 text-xs">
              Autonomous physiological checks that calibrate volume, protect joints, and silence harsh cues when fatigued.
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
          <div className="flex items-center bg-slate-100 dark:bg-slate-800 rounded-xl p-1 text-xs">
            <button
              type="button"
              data-testid="filter-14-days-btn"
              onClick={() => setDays(14)}
              className={`px-3 py-1 rounded-lg font-medium transition-all ${
                days === 14
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
              }`}
            >
              14 Days
            </button>
            <button
              type="button"
              data-testid="filter-30-days-btn"
              onClick={() => setDays(30)}
              className={`px-3 py-1 rounded-lg font-medium transition-all ${
                days === 30
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
              }`}
            >
              30 Days
            </button>
          </div>

          <button
            type="button"
            data-testid="header-checkin-btn"
            onClick={onCheckInRequested}
            className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium shadow-md shadow-indigo-600/20 flex items-center gap-1.5 transition-all"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Check In</span>
          </button>

          <button
            type="button"
            data-testid="header-feel-down-btn"
            onClick={onFeelDownRequested}
            className="px-3.5 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 border border-rose-500/30 text-xs font-medium flex items-center gap-1.5 transition-all"
          >
            <Heart className="w-3.5 h-3.5" />
            <span>I Feel Down</span>
          </button>
        </div>
      </div>

      {/* Error State with Retry Button */}
      {error && (
        <div
          data-testid="wellbeing-error-state"
          className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs flex items-center justify-between gap-3 animate-fadeIn"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            data-testid="wellbeing-retry-btn"
            onClick={fetchHistory}
            className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-medium flex items-center gap-1 transition-colors active:scale-95"
          >
            <RefreshCw className="w-3 h-3" />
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
                className="h-24 rounded-xl bg-slate-100 dark:bg-slate-800/60 border border-slate-200/50 dark:border-slate-800"
              />
            ))}
          </div>
          <div className="h-44 rounded-xl bg-slate-100 dark:bg-slate-800/40 border border-slate-200/50 dark:border-slate-800" />
          <div className="h-32 rounded-xl bg-slate-100 dark:bg-slate-800/40 border border-slate-200/50 dark:border-slate-800" />
        </div>
      ) : (
        <>
          {/* Metric Stat Tiles */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800">
              <div className="flex items-center justify-between text-slate-500 text-[11px] mb-1">
                <span>Average Mood</span>
                <Heart className="w-3.5 h-3.5 text-rose-500" />
              </div>
              <div className="text-xl font-bold text-slate-900 dark:text-white">
                {avgMood} <span className="text-xs text-slate-400 font-normal">/ 5</span>
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                {avgMood !== '-' && Number(avgMood) >= 3.5
                  ? 'Balanced & resilient'
                  : avgMood !== '-'
                    ? 'Gentle pace needed'
                    : 'No data yet'}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800">
              <div className="flex items-center justify-between text-slate-500 text-[11px] mb-1">
                <span>Average Energy</span>
                <Zap className="w-3.5 h-3.5 text-amber-500" />
              </div>
              <div className="text-xl font-bold text-slate-900 dark:text-white">
                {avgEnergy} <span className="text-xs text-slate-400 font-normal">/ 5</span>
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                {avgEnergy !== '-' && Number(avgEnergy) >= 3
                  ? 'Readiness intact'
                  : avgEnergy !== '-'
                    ? 'Fatigue signaled'
                    : 'No data yet'}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800">
              <div className="flex items-center justify-between text-slate-500 text-[11px] mb-1">
                <span>Average Sleep</span>
                <Moon className="w-3.5 h-3.5 text-blue-500" />
              </div>
              <div className="text-xl font-bold text-slate-900 dark:text-white">
                {avgSleep} <span className="text-xs text-slate-400 font-normal">hrs</span>
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                {avgSleep !== '-' && Number(avgSleep) >= 7
                  ? 'Full CNS recovery'
                  : avgSleep !== '-'
                    ? 'Sub-optimal recovery'
                    : 'No data yet'}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800">
              <div className="flex items-center justify-between text-slate-500 text-[11px] mb-1">
                <span>Sharp Pain Events</span>
                <AlertTriangle className="w-3.5 h-3.5 text-red-500" />
              </div>
              <div className="text-xl font-bold text-slate-900 dark:text-white">
                {sharpPainCount}
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                {sharpPainCount === 0 ? 'Connective tissue safe' : 'Progression halted for joint care'}
              </div>
            </div>
          </div>

          {/* SVG Trend Chart */}
          {sortedLogs.length > 1 ? (
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/30 border border-slate-200/60 dark:border-slate-800/80 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  Trajectory ({days} Days)
                </span>
                <div className="flex items-center gap-4 text-[11px] text-slate-500">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-500 inline-block" /> Mood (1-5)
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" /> Energy (1-5)
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-blue-500 inline-block" /> Sleep (0-12h)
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
                        stroke="currentColor"
                        strokeDasharray="3 3"
                        className="text-slate-200 dark:text-slate-800/80"
                      />
                    );
                  })}

                  {/* Paths */}
                  {sleepPoints.length > 1 && (
                    <path
                      d={`M ${sleepPoints.join(' L ')}`}
                      fill="none"
                      stroke="#3b82f6"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}
                  {energyPoints.length > 1 && (
                    <path
                      d={`M ${energyPoints.join(' L ')}`}
                      fill="none"
                      stroke="#f59e0b"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}
                  {moodPoints.length > 1 && (
                    <path
                      d={`M ${moodPoints.join(' L ')}`}
                      fill="none"
                      stroke="#f43f5e"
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
                        <circle cx={x} cy={getFiveScaleY(l?.mood)} r="3" fill="#f43f5e" />
                        <circle cx={x} cy={getFiveScaleY(l?.energy)} r="3" fill="#f59e0b" />
                        <circle cx={x} cy={getSleepY(l?.sleepHours)} r="3" fill="#3b82f6" />
                        {isFirstOrLast && (
                          <text
                            x={x}
                            y={svgHeight - 10}
                            textAnchor="middle"
                            className="text-[10px] fill-slate-400 font-mono"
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
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                Recent Check-Ins ({safeLogs.length})
              </span>
              {safeLogs.length > 0 && (
                <button
                  type="button"
                  data-testid="purge-history-btn"
                  onClick={handleClearHistory}
                  disabled={isClearing}
                  className="text-[11px] text-red-500 hover:text-red-600 transition-colors flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Purge History</span>
                </button>
              )}
            </div>

            {safeLogs.length === 0 ? (
              <div
                data-testid="wellbeing-empty-state"
                className="py-8 text-center rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-dashed border-slate-200 dark:border-slate-800 space-y-2 p-6"
              >
                <Heart className="w-8 h-8 text-slate-400 mx-auto" />
                <h3 className="font-bold text-sm text-slate-800 dark:text-slate-200">
                  No check-ins recorded yet
                </h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Daily check-ins calibrate your volume, protect your joints, and keep the Drill Instructor grounded.
                </p>
                <button
                  type="button"
                  data-testid="checkin-now-btn"
                  onClick={onCheckInRequested}
                  className="mt-3 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-500 shadow-sm transition-all"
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
                      className="p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-800/40 hover:border-slate-300 dark:hover:border-slate-700 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-1.5 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-slate-900 dark:text-white font-mono text-[11px]">
                            {log.date}
                          </span>

                          {/* Status Badges */}
                          {isRest ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] bg-red-500/10 text-red-500 border border-red-500/20 font-semibold flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3" /> Mandatory Rest
                            </span>
                          ) : isEased ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] bg-amber-500/10 text-amber-500 border border-amber-500/20 font-semibold flex items-center gap-1">
                              <Activity className="w-3 h-3" /> Volume -{Math.round((log.intensityReduction || 0) * 100)}%
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 font-medium">
                              Full Protocol
                            </span>
                          )}

                          {log.drillInstructorSilenced && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-300 flex items-center gap-1">
                              <VolumeX className="w-3 h-3" /> Drill Instructor Muted
                            </span>
                          )}
                        </div>

                        {/* Metrics Row */}
                        <div className="flex items-center gap-3 text-[11px] text-slate-600 dark:text-slate-300 flex-wrap">
                          <span className="flex items-center gap-1">
                            <Heart className="w-3.5 h-3.5 text-rose-500" /> Mood: <strong>{log.mood || '-'}/5</strong>
                          </span>
                          <span className="flex items-center gap-1">
                            <Zap className="w-3.5 h-3.5 text-amber-500" /> Energy: <strong>{log.energy || '-'}/5</strong>
                          </span>
                          <span className="flex items-center gap-1">
                            <Moon className="w-3.5 h-3.5 text-blue-500" /> Sleep: <strong>{log.sleepHours || '-'}h</strong>
                          </span>
                          {log.sorenessAreas && Array.isArray(log.sorenessAreas) && log.sorenessAreas.length > 0 && !log.sorenessAreas.includes('none') && (
                            <span className="text-slate-400">
                              Sore: {log.sorenessAreas.join(', ')}
                            </span>
                          )}
                        </div>

                        {log.notes && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 italic">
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
                          className="p-1.5 text-slate-400 hover:text-red-500 dark:hover:text-red-400 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                          title="Delete this check-in"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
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
      <div className="p-3.5 rounded-xl bg-slate-100 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 flex items-start gap-2.5">
        <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="leading-relaxed">
            <strong className="text-slate-700 dark:text-slate-300">White Room Privacy & Safety Standard:</strong> Check-in logs are encrypted with your account. They are never sold or shared. Resetting the Bodyweight module completely wipes every wellbeing record and reset entry from the database.
          </p>
        </div>
      </div>
    </div>
  );
};

export default WellbeingHistoryCard;
