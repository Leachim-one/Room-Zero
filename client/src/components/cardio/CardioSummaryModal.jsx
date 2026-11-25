import React, { useMemo, useState } from 'react';
import { useNow } from '../../context/NowContext.jsx';
import { formatDuration, formatPace } from '../../utils/cardioTrackingUtils.js';
import { computeExactKmPoints } from '../../utils/cardioKmMarkers.js';
import {
  Award,
  X,
  Sparkles,
  BookmarkCheck,
  BookmarkPlus,
  Route as RouteIcon,
} from 'lucide-react';

const buildSvgPreviewGeometry = (plannedLngLat = [], trackLngLat = []) => {
  const allPts = [...plannedLngLat, ...trackLngLat].filter(
    (p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])
  );
  if (allPts.length === 0) return null;

  let minLng = Infinity;
  let maxLng = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  for (const [lng, lat] of allPts) {
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }

  const width = 420;
  const height = 200;
  const pad = 24;
  const spanLng = Math.max(0.0005, maxLng - minLng);
  const spanLat = Math.max(0.0005, maxLat - minLat);
  const scale = Math.min((width - pad * 2) / spanLng, (height - pad * 2) / spanLat);
  const offsetX = (width - spanLng * scale) / 2;
  const offsetY = (height - spanLat * scale) / 2;

  const project = ([lng, lat]) => [
    Number((offsetX + (lng - minLng) * scale).toFixed(1)),
    Number((height - offsetY - (lat - minLat) * scale).toFixed(1)),
  ];

  const toPath = (pts) =>
    pts.length >= 2 ? `M ${pts.map((p) => project(p).join(',')).join(' L ')}` : '';

  const primaryTrack = trackLngLat.length >= 2 ? trackLngLat : plannedLngLat;
  const kmDots = computeExactKmPoints(primaryTrack, { mode: 'free', stepMeters: 1000 }).map((m) => ({
    km: m.km,
    xy: project(m.coordinates),
  }));

  return {
    width,
    height,
    plannedPath: toPath(plannedLngLat),
    trackPath: toPath(trackLngLat),
    startXY: primaryTrack[0] ? project(primaryTrack[0]) : null,
    endXY: primaryTrack[primaryTrack.length - 1]
      ? project(primaryTrack[primaryTrack.length - 1])
      : null,
    kmDots,
  };
};

export const CardioSummaryModal = ({
  runData,
  brokenBests = [],
  onClose,
  onSaveToLog,
  isSaving = false,
  onSaveAsRoute = null,
  isSavingRoute = false,
  isRouteSaved = false,
}) => {
  const { date: nowDate } = useNow(60000);
  const [activeTab, setActiveTab] = useState('splits'); // 'splits' | 'chart'

  const totalMeters = runData?.coveredMeters ?? runData?.distanceMeters ?? 0;
  const distKm = Number((totalMeters / 1000).toFixed(2));
  const [routeName, setRouteName] = useState(() => {
    const label = runData?.mode === 'free' ? 'Free Run' : 'Saved Route';
    return `${label} — ${distKm.toFixed(2)} km`;
  });

  const plannedLngLat = useMemo(
    () => runData?.routeData?.geometry?.coordinates || [],
    [runData]
  );
  const trackLngLat = useMemo(
    () =>
      (runData?.trackPoints || runData?.track || []).map((p) => [
        Number(p.lng),
        Number(p.lat),
      ]),
    [runData]
  );
  const svgPreview = useMemo(
    () => buildSvgPreviewGeometry(plannedLngLat, trackLngLat),
    [plannedLngLat, trackLngLat]
  );

  if (!runData) return null;

  const movingTimeSec = runData.movingSec ?? runData.movingTimeSec ?? 0;
  const elapsedTimeSec = runData.elapsedSec ?? runData.elapsedTimeSec ?? 0;
  const avgPaceSec = runData.avgPaceSec ?? runData.avgPaceSecPerKm ?? 0;
  const splits = runData.splits || [];
  const isAdequateForRoute = totalMeters >= 300 && trackLngLat.length >= 3;

  const formattedCompletedTime = new Intl.DateTimeFormat('en-NG', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Africa/Lagos',
  }).format(nowDate);

  const maxPaceSec = Math.max(...splits.map((s) => s.splitPaceSecPerKm), 450);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/80 backdrop-blur-sm overflow-y-auto"
      data-testid="cardio-summary-modal"
    >
      <div className="relative w-full max-w-2xl bg-white dark:bg-[#0c1220] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-auto space-y-5 p-5 sm:p-6 text-slate-900 dark:text-white">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-500/10 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
              <Award className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                  Road Work Completed
                </span>
                <span className="text-xs font-mono text-slate-400">
                  {formattedCompletedTime} WAT
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black tracking-tight mt-0.5">
                Session Performance Debrief
              </h2>
            </div>
          </div>

          <button
            type="button"
            data-testid="close-summary-modal-btn"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* PR Celebrations (If Any Broken) */}
        {brokenBests && brokenBests.length > 0 && (
          <div
            data-testid="summary-pr-celebrations"
            className="p-4 rounded-xl border border-amber-500/40 bg-gradient-to-r from-amber-500/15 via-orange-500/10 to-transparent space-y-2 animate-bounce-subtle"
          >
            <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400 font-black font-mono text-xs uppercase tracking-wider">
              <Sparkles className="w-4 h-4 fill-current" />
              <span>Personal Record Achieved!</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {brokenBests.map((pr, idx) => (
                <span
                  key={idx}
                  data-testid="pr-badge"
                  className="px-3 py-1 rounded-lg bg-amber-500/20 border border-amber-500/30 text-amber-900 dark:text-amber-200 font-mono text-xs font-bold flex items-center gap-1.5"
                >
                  <Award className="w-3.5 h-3.5 text-amber-500" />
                  <span>
                    {pr.category}: {pr.timeSec ? formatPace(pr.timeSec) : `${(pr.meters / 1000).toFixed(2)} km`}
                  </span>
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Main 4 Metric Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40">
            <span className="text-[10px] font-mono uppercase text-slate-400 block">Distance</span>
            <span className="text-xl sm:text-2xl font-black font-mono text-orange-600 dark:text-orange-400 mt-0.5 block" data-testid="summary-modal-distance">
              {distKm.toFixed(2)} km
            </span>
            <span className="text-[10px] font-mono text-slate-500">
              ({Math.round(totalMeters).toLocaleString()} m)
            </span>
          </div>

          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40">
            <span className="text-[10px] font-mono uppercase text-slate-400 block">Moving Time</span>
            <span className="text-xl sm:text-2xl font-black font-mono text-slate-900 dark:text-white mt-0.5 block" data-testid="summary-modal-moving-time">
              {formatDuration(movingTimeSec)}
            </span>
            <span className="text-[10px] font-mono text-slate-500">
              Elapsed: {formatDuration(elapsedTimeSec)}
            </span>
          </div>

          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40">
            <span className="text-[10px] font-mono uppercase text-slate-400 block">Average Pace</span>
            <span className="text-xl sm:text-2xl font-black font-mono text-slate-900 dark:text-white mt-0.5 block" data-testid="summary-modal-avg-pace">
              {formatPace(avgPaceSec)}
            </span>
            <span className="text-[10px] font-mono text-slate-500">Rolling base</span>
          </div>

          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40">
            <span className="text-[10px] font-mono uppercase text-slate-400 block">Caloric Output</span>
            <span className="text-xl sm:text-2xl font-black font-mono text-slate-900 dark:text-white mt-0.5 block">
              ~{Math.round(distKm * 65)} kcal
            </span>
            <span className="text-[10px] font-mono text-slate-500">Cadence burn</span>
          </div>
        </div>

        {/* Offline-Safe Vector SVG Route & Track Preview */}
        <div
          className="relative w-full h-[200px] rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-100 dark:bg-[#070a12] flex items-center justify-center"
          data-testid="summary-svg-preview"
        >
          {svgPreview ? (
            <svg
              viewBox={`0 0 ${svgPreview.width} ${svgPreview.height}`}
              className="w-full h-full"
              preserveAspectRatio="xMidYMid meet"
            >
              <defs>
                <pattern id="cardio-grid" width="24" height="24" patternUnits="userSpaceOnUse">
                  <path
                    d="M 24 0 L 0 0 0 24"
                    fill="none"
                    stroke="currentColor"
                    className="text-slate-300/40 dark:text-slate-800/60"
                    strokeWidth="0.75"
                  />
                </pattern>
              </defs>
              <rect width={svgPreview.width} height={svgPreview.height} fill="url(#cardio-grid)" />
              {svgPreview.plannedPath && (
                <path
                  d={svgPreview.plannedPath}
                  fill="none"
                  stroke="#f97316"
                  strokeWidth="3"
                  strokeDasharray="6 5"
                  strokeLinecap="round"
                  opacity="0.7"
                />
              )}
              {svgPreview.trackPath && (
                <path
                  d={svgPreview.trackPath}
                  fill="none"
                  stroke="#10b981"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
              {svgPreview.kmDots.map((dot) => (
                <g key={dot.km} transform={`translate(${dot.xy[0]}, ${dot.xy[1]})`}>
                  <circle r="8" fill="#0b1220" stroke="#34d399" strokeWidth="1.5" />
                  <text
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill="#ecfdf5"
                    fontSize="8"
                    fontFamily="monospace"
                    fontWeight="bold"
                  >
                    {dot.km}
                  </text>
                </g>
              ))}
              {svgPreview.startXY && (
                <circle
                  cx={svgPreview.startXY[0]}
                  cy={svgPreview.startXY[1]}
                  r="5.5"
                  fill="#10b981"
                  stroke="#ffffff"
                  strokeWidth="2"
                />
              )}
              {svgPreview.endXY && (
                <circle
                  cx={svgPreview.endXY[0]}
                  cy={svgPreview.endXY[1]}
                  r="5.5"
                  fill="#f97316"
                  stroke="#ffffff"
                  strokeWidth="2"
                />
              )}
            </svg>
          ) : (
            <span className="text-xs font-mono text-slate-400">
              GPS Track Preview Unavailable
            </span>
          )}
          <div className="absolute bottom-2 left-2 z-10 px-2.5 py-1 rounded bg-black/75 text-[10px] font-mono text-white backdrop-blur-sm">
            <span>● Start • ● Finish • Track Trace</span>
          </div>
        </div>

        {/* Save Track as Reusable Route (Free Run & Custom) */}
        {onSaveAsRoute && (
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              <RouteIcon className="w-4 h-4 text-emerald-500" />
              <span>Save GPS Track as Reusable Route</span>
            </div>

            {isAdequateForRoute ? (
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <input
                  type="text"
                  data-testid="save-route-name-input"
                  value={routeName}
                  onChange={(e) => setRouteName(e.target.value)}
                  placeholder="Route name (e.g. Evening Marina 5K)"
                  disabled={isRouteSaved || isSavingRoute}
                  className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0c1220] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <button
                  type="button"
                  data-testid="save-as-route-btn"
                  disabled={isRouteSaved || isSavingRoute}
                  onClick={() => onSaveAsRoute(routeName)}
                  className={`min-h-[38px] px-4 py-2 rounded-lg font-mono text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all ${
                    isRouteSaved
                      ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/40'
                      : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm'
                  }`}
                >
                  <BookmarkPlus className="w-4 h-4" />
                  <span>
                    {isRouteSaved
                      ? 'Saved to Routes'
                      : isSavingRoute
                      ? 'Saving Route...'
                      : 'Save as Reusable Route'}
                  </span>
                </button>
              </div>
            ) : (
              <div
                data-testid="free-run-inadequate-notice"
                className="text-xs text-slate-500 dark:text-slate-400 font-sans"
              >
                Cover at least 0.30 km (300 m) with 3+ GPS points to save this track as a reusable route.
              </div>
            )}
          </div>
        )}

        {/* Tab Toggle: Per-Kilometre Splits vs. Pace Chart */}
        <div className="space-y-3">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="summary-tab-splits"
                onClick={() => setActiveTab('splits')}
                className={`text-xs font-mono font-bold uppercase tracking-wider pb-1 transition-colors border-b-2 ${
                  activeTab === 'splits'
                    ? 'border-orange-500 text-orange-600 dark:text-orange-400'
                    : 'border-transparent text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'
                }`}
              >
                Kilometre Splits ({splits.length})
              </button>
              <button
                type="button"
                data-testid="summary-tab-chart"
                onClick={() => setActiveTab('chart')}
                className={`text-xs font-mono font-bold uppercase tracking-wider pb-1 transition-colors border-b-2 ${
                  activeTab === 'chart'
                    ? 'border-orange-500 text-orange-600 dark:text-orange-400'
                    : 'border-transparent text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'
                }`}
              >
                Pace Progression Chart
              </button>
            </div>
          </div>

          {activeTab === 'splits' ? (
            <div className="space-y-1.5 max-h-[160px] overflow-y-auto pr-1 font-mono text-xs [scrollbar-width:thin]" data-testid="splits-list">
              {splits.length === 0 ? (
                <div className="text-center py-4 text-slate-400 font-sans text-xs">
                  Run duration was under 1 kilometre; single split logged.
                </div>
              ) : (
                splits.map((s, idx) => (
                  <div
                    key={idx}
                    data-testid={`split-row-${s.km}`}
                    className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 flex items-center justify-between"
                  >
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-md bg-orange-500/10 text-orange-600 dark:text-orange-400 flex items-center justify-center font-bold text-[11px]">
                        {s.km}
                      </span>
                      <span className="font-bold text-slate-800 dark:text-slate-200">
                        Kilometre {s.km}
                      </span>
                    </div>

                    <div className="flex items-center gap-4 text-right">
                      <div>
                        <span className="text-[10px] text-slate-400 block">Split Time</span>
                        <span className="font-bold">{formatDuration(s.splitTimeSec)}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 block">Pace</span>
                        <span className="font-bold text-orange-600 dark:text-orange-400">
                          {formatPace(s.splitPaceSecPerKm)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          ) : (
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 space-y-2" data-testid="pace-chart">
              <span className="text-[10px] font-mono uppercase text-slate-400 block">
                Pace Consistency (Lower is Faster)
              </span>
              <div className="flex items-end gap-3 h-24 pt-2 pb-1">
                {splits.map((s, idx) => {
                  const paceRatio = Math.min(1, Math.max(0.2, (s.splitPaceSecPerKm || 300) / maxPaceSec));
                  const barHeightPercent = Math.round(paceRatio * 100);
                  return (
                    <div key={idx} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                      <span className="text-[9px] font-mono text-slate-400">
                        {Math.floor((s.splitPaceSecPerKm || 300) / 60)}:{String(Math.round((s.splitPaceSecPerKm || 300) % 60)).padStart(2, '0')}
                      </span>
                      <div
                        className="w-full bg-orange-500 dark:bg-orange-600 rounded-t-md transition-all"
                        style={{ height: `${barHeightPercent}%` }}
                      />
                      <span className="text-[10px] font-mono font-bold text-slate-700 dark:text-slate-300">
                        K{s.km}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Modal Actions */}
        <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-mono font-bold uppercase tracking-wider transition-colors"
          >
            Close
          </button>

          {onSaveToLog && (
            <button
              type="button"
              data-testid="save-run-log-btn"
              onClick={onSaveToLog}
              disabled={isSaving}
              className="px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-mono font-bold uppercase tracking-wider flex items-center gap-2 shadow-sm transition-all disabled:opacity-50"
            >
              <BookmarkCheck className="w-4 h-4" />
              <span>{isSaving ? 'Logging to DB...' : 'Save & Log Run'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default CardioSummaryModal;
