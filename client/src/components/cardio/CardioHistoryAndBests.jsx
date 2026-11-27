import React, { useState, useEffect, useCallback } from 'react';
import api from '../../api/axios.js';
import {
  formatDuration,
  formatPace,
} from '../../utils/cardioTrackingUtils.js';
import CardioSummaryModal from './CardioSummaryModal.jsx';
import {
  Award,
  Trophy,
  Zap,
  TrendingUp,
  Clock,
  Calendar,
  Flame,
  Trash2,
  RefreshCw,
  ExternalLink,
  MapPin,
  Sparkles,
  ChevronRight,
  Shield,
  Activity,
} from 'lucide-react';

/**
 * Generate lightweight SVG path from downsampled GPS track points
 */
const renderMiniTrackSvg = (track = []) => {
  if (!Array.isArray(track) || track.length < 2) {
    return (
      <div className="w-full h-full flex items-center justify-center text-xs font-mono text-[var(--text-secondary)]">
        Free Run
      </div>
    );
  }

  const lats = track.map((p) => p.lat);
  const lngs = track.map((p) => p.lng);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);

  const deltaLat = maxLat - minLat || 0.0001;
  const deltaLng = maxLng - minLng || 0.0001;

  const width = 100;
  const height = 60;
  const pad = 6;

  const points = track.map((p) => {
    const x = pad + ((p.lng - minLng) / deltaLng) * (width - pad * 2);
    // Invert Y because latitude grows northward (upward)
    const y = height - pad - ((p.lat - minLat) / deltaLat) * (height - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const pathData = `M ${points.join(' L ')}`;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-full fill-none" preserveAspectRatio="xMidYMid meet">
      <path
        d={pathData}
        stroke="#E06D3B"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={points[0].split(',')[0]} cy={points[0].split(',')[1]} r="2.5" fill="#3E9E72" />
      <circle
        cx={points[points.length - 1].split(',')[0]}
        cy={points[points.length - 1].split(',')[1]}
        r="2.5"
        fill="#E06D3B"
      />
    </svg>
  );
};

export const CardioHistoryAndBests = ({ onReturnToPlanner }) => {
  const [bests, setBests] = useState(null);
  const [runs, setRuns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [inspectedRun, setInspectedRun] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const fetchHistoryAndBests = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [bestsRes, runsRes] = await Promise.all([
        api.get('/cardio/bests'),
        api.get('/cardio/runs'),
      ]);

      if (bestsRes.data?.data) {
        setBests(bestsRes.data.data);
      }
      if (runsRes.data?.data) {
        setRuns(runsRes.data.data);
      }
    } catch (err) {
      console.error('[CardioHistory] Failed to fetch cardio telemetry:', err);
      setError('Unable to load cardio history. Ensure local server is reachable.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchHistoryAndBests();
  }, [fetchHistoryAndBests]);

  const handleDeleteRun = async (runId) => {
    if (!window.confirm('Delete this road work session record? This action cannot be undone.')) {
      return;
    }
    setDeletingId(runId);
    try {
      await api.delete(`/cardio/runs/${runId}`);
      // Refresh bests and history list dynamically
      await fetchHistoryAndBests();
    } catch (err) {
      console.error('[CardioHistory] Delete failed:', err);
      alert('Failed to delete run session.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6 max-w-full min-w-0" data-testid="cardio-history-bests-container">
      {/* Header Bar */}
      <div className="p-4 sm:p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-sm)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
            <Trophy className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)]">
                Derived benchmarks
              </span>
              <span className="text-xs font-mono tabular-nums text-[var(--text-secondary)]">
                {runs.length} Sessions Logged
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)] mt-1 tracking-tight font-display">
              Personal Bests &amp; Road Work History
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <button
            type="button"
            data-testid="refresh-cardio-history-btn"
            onClick={fetchHistoryAndBests}
            disabled={loading}
            className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-surface)] text-[var(--text-primary)] text-xs font-semibold transition-colors flex items-center gap-1.5"
            title="Refresh Benchmarks"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Sync</span>
          </button>

          {onReturnToPlanner && (
            <button
              type="button"
              data-testid="back-to-planner-btn"
              onClick={onReturnToPlanner}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-xs font-semibold flex items-center gap-1.5 transition-colors"
            >
              <Activity className="w-4 h-4" />
              <span>Back to Road Work</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-soft)] text-[var(--danger)] text-xs font-medium">
          {error}
        </div>
      )}

      {/* ========================================================= */}
      {/* PERSONAL BESTS BENCHMARK CARDS                            */}
      {/* ========================================================= */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Rolling Window Personal Bests
            </h3>
          </div>
          <span className="text-xs text-[var(--text-secondary)]">
            Calculated over best consecutive segment
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {/* 1K PR */}
          <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-sm)] flex flex-col justify-between" data-testid="pr-card-1k">
            <div>
              <span className="text-xs font-medium text-[var(--text-secondary)] block">Fastest 1K</span>
              <span className="text-xl font-bold font-mono tabular-nums text-[var(--text-primary)] mt-1 block">
                {bests?.fastest1k ? formatDuration(bests.fastest1k.timeSec) : '--:--'}
              </span>
            </div>
            <span className="text-xs font-mono tabular-nums text-[var(--accent)] mt-2 block font-semibold">
              {bests?.fastest1k ? `${formatPace(bests.fastest1k.timeSec)}/km` : 'Unclaimed'}
            </span>
          </div>

          {/* 2K PR */}
          <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-sm)] flex flex-col justify-between" data-testid="pr-card-2k">
            <div>
              <span className="text-xs font-medium text-[var(--text-secondary)] block">Fastest 2K</span>
              <span className="text-xl font-bold font-mono tabular-nums text-[var(--text-primary)] mt-1 block">
                {bests?.fastest2k ? formatDuration(bests.fastest2k.timeSec) : '--:--'}
              </span>
            </div>
            <span className="text-xs font-mono tabular-nums text-[var(--accent)] mt-2 block font-semibold">
              {bests?.fastest2k ? `${formatPace(bests.fastest2k.timeSec / 2)}/km` : 'Unclaimed'}
            </span>
          </div>

          {/* 3K PR */}
          <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-sm)] flex flex-col justify-between" data-testid="pr-card-3k">
            <div>
              <span className="text-xs font-medium text-[var(--text-secondary)] block">Fastest 3K</span>
              <span className="text-xl font-bold font-mono tabular-nums text-[var(--text-primary)] mt-1 block">
                {bests?.fastest3k ? formatDuration(bests.fastest3k.timeSec) : '--:--'}
              </span>
            </div>
            <span className="text-xs font-mono tabular-nums text-[var(--accent)] mt-2 block font-semibold">
              {bests?.fastest3k ? `${formatPace(bests.fastest3k.timeSec / 3)}/km` : 'Unclaimed'}
            </span>
          </div>

          {/* 5K PR */}
          <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-sm)] flex flex-col justify-between" data-testid="pr-card-5k">
            <div>
              <span className="text-xs font-medium text-[var(--text-secondary)] block">Fastest 5K</span>
              <span className="text-xl font-bold font-mono tabular-nums text-[var(--text-primary)] mt-1 block">
                {bests?.fastest5k ? formatDuration(bests.fastest5k.timeSec) : '--:--'}
              </span>
            </div>
            <span className="text-xs font-mono tabular-nums text-[var(--accent)] mt-2 block font-semibold">
              {bests?.fastest5k ? `${formatPace(bests.fastest5k.timeSec / 5)}/km` : 'Unclaimed'}
            </span>
          </div>

          {/* Best Avg Pace (>=1km) */}
          <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-sm)] flex flex-col justify-between" data-testid="pr-card-pace">
            <div>
              <span className="text-xs font-medium text-[var(--text-secondary)] block">Best Pace (≥1K)</span>
              <span className="text-xl font-bold font-mono tabular-nums text-[var(--text-primary)] mt-1 block">
                {bests?.bestAveragePace ? formatPace(bests.bestAveragePace.secPerKm) : '--:--'}
              </span>
            </div>
            <span className="text-xs font-mono text-[var(--success)] mt-2 block font-semibold">
              {bests?.bestAveragePace ? 'Per Kilometre' : 'Min. 1 km Run'}
            </span>
          </div>

          {/* Longest Run */}
          <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-sm)] flex flex-col justify-between" data-testid="pr-card-longest">
            <div>
              <span className="text-xs font-medium text-[var(--text-secondary)] block">Longest Distance</span>
              <span className="text-xl font-bold font-mono tabular-nums text-[var(--text-primary)] mt-1 block">
                {bests?.longestRunMeters ? (bests.longestRunMeters / 1000).toFixed(2) : '0.00'} km
              </span>
            </div>
            <span className="text-xs font-mono tabular-nums text-[var(--info)] mt-2 block font-semibold">
              {bests?.longestRunMeters ? `${Math.round(bests.longestRunMeters)} metres` : '0 m'}
            </span>
          </div>
        </div>
      </div>

      {/* ========================================================= */}
      {/* RUN HISTORY LIST                                          */}
      {/* ========================================================= */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-[var(--success)] shrink-0" />
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Logged Road Work Sessions ({runs.length})
            </h3>
          </div>
          <span className="text-xs font-mono tabular-nums text-[var(--text-secondary)]">
            Total mileage: {(bests?.totalDistanceMeters ? bests.totalDistanceMeters / 1000 : 0).toFixed(1)} km
          </span>
        </div>

        {loading && runs.length === 0 ? (
          <div className="p-8 text-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] text-xs">
            Loading session history...
          </div>
        ) : runs.length === 0 ? (
          <div className="p-8 text-center rounded-2xl border border-dashed border-[var(--border-default)] bg-[var(--bg-surface)] space-y-2" data-testid="no-runs-message">
            <Award className="w-8 h-8 text-[var(--text-secondary)] mx-auto opacity-60" />
            <h4 className="text-sm font-semibold text-[var(--text-primary)]">No Road Work Logged Yet</h4>
            <p className="text-xs text-[var(--text-secondary)] max-w-sm mx-auto">
              Complete a planned route or free run to record your first track, establish personal bests, and analyze splits.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5" data-testid="runs-history-list">
            {runs.map((run) => {
              const runDate = new Date(run.startedAt);
              const isDeleting = deletingId === run._id;

              return (
                <div
                  key={run._id}
                  data-testid={`run-history-item-${run._id}`}
                  className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-sm)] hover:border-[var(--accent-border)] transition-colors flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  {/* Left: SVG Thumbnail + Metadata */}
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-16 h-12 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] p-1 shrink-0 overflow-hidden" data-testid="mini-track-thumbnail">
                      {renderMiniTrackSvg(run.track)}
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] capitalize">
                          {run.mode || 'Circuit'}
                        </span>
                        <span className="text-xs font-mono tabular-nums text-[var(--text-secondary)] flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 shrink-0" />
                          {runDate.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}
                        </span>
                        <span className="text-xs font-mono tabular-nums text-[var(--text-secondary)]">
                          {runDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums">
                        <span className="font-bold text-[var(--text-primary)] text-sm">
                          {(run.distanceMeters / 1000).toFixed(2)} km
                        </span>
                        <span className="text-[var(--text-secondary)]">•</span>
                        <span className="text-[var(--text-secondary)] flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                          {formatDuration(run.movingTimeSec)}
                        </span>
                        <span className="text-[var(--text-secondary)]">•</span>
                        <span className="text-[var(--accent)] font-semibold">
                          {formatPace(run.avgPaceSecPerKm)}/km
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Right: Actions */}
                  <div className="flex items-center gap-2 self-end md:self-center shrink-0">
                    <button
                      type="button"
                      data-testid={`inspect-run-btn-${run._id}`}
                      onClick={() =>
                        setInspectedRun({
                          coveredMeters: run.distanceMeters,
                          movingSec: run.movingTimeSec,
                          elapsedSec: run.elapsedTimeSec,
                          avgPaceSec: run.avgPaceSecPerKm,
                          trackPoints: run.track,
                          splits: run.splits || [],
                          mode: run.mode,
                        })
                      }
                      className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-surface)] text-[var(--text-primary)] text-xs font-semibold transition-colors flex items-center gap-1.5"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
                      <span>Debrief</span>
                    </button>

                    <button
                      type="button"
                      data-testid={`delete-run-btn-${run._id}`}
                      disabled={isDeleting}
                      onClick={() => handleDeleteRun(run._id)}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[var(--text-secondary)] hover:text-[var(--danger)] hover:bg-[var(--danger-soft)] transition-colors disabled:opacity-50"
                      title="Delete Run"
                      aria-label="Delete Run"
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

      {/* Inspect Modal if clicked */}
      {inspectedRun && (
        <CardioSummaryModal
          runData={inspectedRun}
          onClose={() => setInspectedRun(null)}
        />
      )}
    </div>
  );
};

export default CardioHistoryAndBests;