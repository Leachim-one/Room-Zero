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
      <div className="w-full h-full flex items-center justify-center text-[10px] font-mono text-slate-400">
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
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-full stroke-orange-500 fill-none" preserveAspectRatio="xMidYMid meet">
      <path
        d={pathData}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="drop-shadow-[0_0_4px_rgba(249,115,22,0.6)]"
      />
      {/* Start Dot (Green) */}
      <circle cx={points[0].split(',')[0]} cy={points[0].split(',')[1]} r="2.5" className="fill-emerald-400" />
      {/* Finish Dot (Orange) */}
      <circle
        cx={points[points.length - 1].split(',')[0]}
        cy={points[points.length - 1].split(',')[1]}
        r="2.5"
        className="fill-orange-400"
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
      <div className="p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-orange-500/10 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
            <Trophy className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-500/20">
                Derived Benchmarks
              </span>
              <span className="text-xs font-mono text-slate-400">
                {runs.length} Sessions Logged
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-0.5 tracking-tight">
              Personal Bests & Road Work History
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="refresh-cardio-history-btn"
            onClick={fetchHistoryAndBests}
            disabled={loading}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-mono font-bold uppercase transition-colors flex items-center gap-1.5"
            title="Refresh Benchmarks"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Sync</span>
          </button>

          {onReturnToPlanner && (
            <button
              type="button"
              data-testid="back-to-planner-btn"
              onClick={onReturnToPlanner}
              className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-mono font-bold uppercase tracking-wider flex items-center gap-1.5 shadow-sm transition-all"
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Back to Road Work</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs font-mono">
          {error}
        </div>
      )}

      {/* ========================================================= */}
      {/* PERSONAL BESTS BENCHMARK CARDS                            */}
      {/* ========================================================= */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-orange-500" />
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 font-mono">
              Rolling Window Personal Bests
            </h3>
          </div>
          <span className="text-[11px] font-mono text-slate-400">
            Calculated over best consecutive segment
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {/* 1K PR */}
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-card flex flex-col justify-between" data-testid="pr-card-1k">
            <div>
              <span className="text-[10px] font-mono font-bold uppercase text-slate-400 block">Fastest 1K</span>
              <span className="text-xl font-black font-mono text-slate-900 dark:text-white mt-1 block">
                {bests?.fastest1k ? formatDuration(bests.fastest1k.timeSec) : '--:--'}
              </span>
            </div>
            <span className="text-[10px] font-mono text-orange-600 dark:text-orange-400 mt-2 block font-semibold">
              {bests?.fastest1k ? `${formatPace(bests.fastest1k.timeSec)}/km` : 'Unclaimed'}
            </span>
          </div>

          {/* 2K PR */}
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-card flex flex-col justify-between" data-testid="pr-card-2k">
            <div>
              <span className="text-[10px] font-mono font-bold uppercase text-slate-400 block">Fastest 2K</span>
              <span className="text-xl font-black font-mono text-slate-900 dark:text-white mt-1 block">
                {bests?.fastest2k ? formatDuration(bests.fastest2k.timeSec) : '--:--'}
              </span>
            </div>
            <span className="text-[10px] font-mono text-orange-600 dark:text-orange-400 mt-2 block font-semibold">
              {bests?.fastest2k ? `${formatPace(bests.fastest2k.timeSec / 2)}/km` : 'Unclaimed'}
            </span>
          </div>

          {/* 3K PR */}
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-card flex flex-col justify-between" data-testid="pr-card-3k">
            <div>
              <span className="text-[10px] font-mono font-bold uppercase text-slate-400 block">Fastest 3K</span>
              <span className="text-xl font-black font-mono text-slate-900 dark:text-white mt-1 block">
                {bests?.fastest3k ? formatDuration(bests.fastest3k.timeSec) : '--:--'}
              </span>
            </div>
            <span className="text-[10px] font-mono text-orange-600 dark:text-orange-400 mt-2 block font-semibold">
              {bests?.fastest3k ? `${formatPace(bests.fastest3k.timeSec / 3)}/km` : 'Unclaimed'}
            </span>
          </div>

          {/* 5K PR */}
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-card flex flex-col justify-between" data-testid="pr-card-5k">
            <div>
              <span className="text-[10px] font-mono font-bold uppercase text-slate-400 block">Fastest 5K</span>
              <span className="text-xl font-black font-mono text-slate-900 dark:text-white mt-1 block">
                {bests?.fastest5k ? formatDuration(bests.fastest5k.timeSec) : '--:--'}
              </span>
            </div>
            <span className="text-[10px] font-mono text-orange-600 dark:text-orange-400 mt-2 block font-semibold">
              {bests?.fastest5k ? `${formatPace(bests.fastest5k.timeSec / 5)}/km` : 'Unclaimed'}
            </span>
          </div>

          {/* Best Avg Pace (>=1km) */}
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-card flex flex-col justify-between" data-testid="pr-card-pace">
            <div>
              <span className="text-[10px] font-mono font-bold uppercase text-slate-400 block">Best Pace (≥1K)</span>
              <span className="text-xl font-black font-mono text-slate-900 dark:text-white mt-1 block">
                {bests?.bestAveragePace ? formatPace(bests.bestAveragePace.secPerKm) : '--:--'}
              </span>
            </div>
            <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 mt-2 block font-semibold">
              {bests?.bestAveragePace ? 'Per Kilometre' : 'Min. 1 km Run'}
            </span>
          </div>

          {/* Longest Run */}
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-card flex flex-col justify-between" data-testid="pr-card-longest">
            <div>
              <span className="text-[10px] font-mono font-bold uppercase text-slate-400 block">Longest Distance</span>
              <span className="text-xl font-black font-mono text-slate-900 dark:text-white mt-1 block">
                {bests?.longestRunMeters ? (bests.longestRunMeters / 1000).toFixed(2) : '0.00'} km
              </span>
            </div>
            <span className="text-[10px] font-mono text-sky-600 dark:text-sky-400 mt-2 block font-semibold">
              {bests?.longestRunMeters ? `${Math.round(bests.longestRunMeters)} metres` : '0 m'}
            </span>
          </div>
        </div>
      </div>

      {/* ========================================================= */}
      {/* RUN HISTORY LIST                                          */}
      {/* ========================================================= */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-emerald-500" />
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 font-mono">
              Logged Road Work Sessions ({runs.length})
            </h3>
          </div>
          <span className="text-[11px] font-mono text-slate-400">
            Total Mileage: {(bests?.totalDistanceMeters ? bests.totalDistanceMeters / 1000 : 0).toFixed(1)} km
          </span>
        </div>

        {loading && runs.length === 0 ? (
          <div className="p-8 text-center rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] text-slate-400 font-mono text-xs">
            Loading session history...
          </div>
        ) : runs.length === 0 ? (
          <div className="p-8 text-center rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 bg-white dark:bg-[#0c1220] space-y-2" data-testid="no-runs-message">
            <Award className="w-8 h-8 text-slate-400 mx-auto opacity-50" />
            <h4 className="text-sm font-bold text-slate-700 dark:text-slate-300">No Road Work Logged Yet</h4>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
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
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-card hover:border-orange-500/40 transition-all flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  {/* Left: SVG Thumbnail + Metadata */}
                  <div className="flex items-center gap-3.5 min-w-0">
                    {/* Mini SVG Route Thumbnail */}
                    <div className="w-16 h-12 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-1 shrink-0 overflow-hidden" data-testid="mini-track-thumbnail">
                      {renderMiniTrackSvg(run.track)}
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-500/20">
                          {run.mode || 'Circuit'}
                        </span>
                        <span className="text-xs font-mono text-slate-500 dark:text-slate-400 flex items-center gap-1">
                          <Calendar className="w-3 h-3" />
                          {runDate.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}
                        </span>
                        <span className="text-xs font-mono text-slate-400">
                          {runDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>

                      <div className="flex items-center gap-3 text-xs font-mono">
                        <span className="font-black text-slate-900 dark:text-white text-sm">
                          {(run.distanceMeters / 1000).toFixed(2)} km
                        </span>
                        <span className="text-slate-400">•</span>
                        <span className="text-slate-600 dark:text-slate-300 flex items-center gap-1">
                          <Clock className="w-3 h-3 text-slate-400" />
                          {formatDuration(run.movingTimeSec)}
                        </span>
                        <span className="text-slate-400">•</span>
                        <span className="text-orange-600 dark:text-orange-400 font-bold">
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
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-mono font-bold uppercase transition-colors flex items-center gap-1"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-orange-500" />
                      <span>Debrief</span>
                    </button>

                    <button
                      type="button"
                      data-testid={`delete-run-btn-${run._id}`}
                      disabled={isDeleting}
                      onClick={() => handleDeleteRun(run._id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors disabled:opacity-50"
                      title="Delete Run"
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