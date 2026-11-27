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
      className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center p-3 sm:p-5 bg-black/75 backdrop-blur-sm overflow-y-auto"
      data-testid="cardio-summary-modal"
      role="dialog"
      aria-modal="true"
    >
      <div className="relative w-full max-w-2xl bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] shadow-[var(--shadow-lg)] overflow-hidden my-auto space-y-5 p-5 sm:p-6 text-[var(--text-primary)]">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
              <Award className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-[var(--success-soft)] text-[var(--success)] border border-[var(--success-border)]">
                  Road Work Completed
                </span>
                <span className="text-xs font-mono tabular-nums text-[var(--text-secondary)]">
                  {formattedCompletedTime} WAT
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight mt-1 font-display">
                Session Performance Debrief
              </h2>
            </div>
          </div>

          <button
            type="button"
            data-testid="close-summary-modal-btn"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors shrink-0"
            aria-label="Close session summary"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* PR Celebrations (If Any Broken) */}
        {brokenBests && brokenBests.length > 0 && (
          <div
            data-testid="summary-pr-celebrations"
            className="p-4 rounded-xl border border-[var(--warning-border)] bg-[var(--warning-soft)] space-y-2"
          >
            <div className="flex items-center gap-2 text-[var(--warning)] font-semibold text-xs">
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>Personal Record Achieved!</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {brokenBests.map((pr, idx) => (
                <span
                  key={idx}
                  data-testid="pr-badge"
                  className="px-3 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--warning-border)] text-[var(--text-primary)] font-mono text-xs font-semibold flex items-center gap-1.5"
                >
                  <Award className="w-3.5 h-3.5 text-[var(--warning)] shrink-0" />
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
          <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
            <span className="text-xs font-medium text-[var(--text-secondary)] block">Distance</span>
            <span className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-[var(--accent)] mt-0.5 block" data-testid="summary-modal-distance">
              {distKm.toFixed(2)} km
            </span>
            <span className="text-xs font-mono tabular-nums text-[var(--text-secondary)]">
              ({Math.round(totalMeters).toLocaleString()} m)
            </span>
          </div>

          <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
            <span className="text-xs font-medium text-[var(--text-secondary)] block">Moving Time</span>
            <span className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-[var(--text-primary)] mt-0.5 block" data-testid="summary-modal-moving-time">
              {formatDuration(movingTimeSec)}
            </span>
            <span className="text-xs font-mono tabular-nums text-[var(--text-secondary)]">
              Elapsed: {formatDuration(elapsedTimeSec)}
            </span>
          </div>

          <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
            <span className="text-xs font-medium text-[var(--text-secondary)] block">Average Pace</span>
            <span className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-[var(--text-primary)] mt-0.5 block" data-testid="summary-modal-avg-pace">
              {formatPace(avgPaceSec)}
            </span>
            <span className="text-xs font-mono text-[var(--text-secondary)]">Rolling base</span>
          </div>

          <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
            <span className="text-xs font-medium text-[var(--text-secondary)] block">Energy Burn</span>
            <span className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-[var(--text-primary)] mt-0.5 block">
              ~{Math.round(distKm * 65)} kcal
            </span>
            <span className="text-xs font-mono text-[var(--text-secondary)]">Estimated</span>
          </div>
        </div>

        {/* Offline-Safe Vector SVG Route & Track Preview */}
        <div
          className="relative w-full h-[200px] rounded-xl border border-[var(--border-subtle)] overflow-hidden bg-[var(--bg-canvas)] flex items-center justify-center"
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
                    stroke="var(--border-subtle)"
                    strokeWidth="0.75"
                  />
                </pattern>
              </defs>
              <rect width={svgPreview.width} height={svgPreview.height} fill="url(#cardio-grid)" />
              {svgPreview.plannedPath && (
                <path
                  d={svgPreview.plannedPath}
                  fill="none"
                  stroke="#E06D3B"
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
                  stroke="#3E9E72"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
              {svgPreview.kmDots.map((dot) => (
                <g key={dot.km} transform={`translate(${dot.xy[0]}, ${dot.xy[1]})`}>
                  <circle r="8" fill="#181613" stroke="#3E9E72" strokeWidth="1.5" />
                  <text
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill="#F5F2EC"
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
                  fill="#3E9E72"
                  stroke="#ffffff"
                  strokeWidth="2"
                />
              )}
              {svgPreview.endXY && (
                <circle
                  cx={svgPreview.endXY[0]}
                  cy={svgPreview.endXY[1]}
                  r="5.5"
                  fill="#E06D3B"
                  stroke="#ffffff"
                  strokeWidth="2"
                />
              )}
            </svg>
          ) : (
            <span className="text-xs font-mono text-[var(--text-secondary)]">
              GPS Track Preview Unavailable
            </span>
          )}
          <div className="absolute bottom-2 left-2 z-10 px-2.5 py-1 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-mono text-[var(--text-primary)]">
            <span>Start • Finish • Track Trace</span>
          </div>
        </div>

        {/* Save Track as Reusable Route (Free Run & Custom) */}
        {onSaveAsRoute && (
          <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
              <RouteIcon className="w-4 h-4 text-[var(--success)]" />
              <span>Save GPS track as reusable route</span>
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
                  className="flex-1 min-h-[44px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-base font-mono text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                />
                <button
                  type="button"
                  data-testid="save-as-route-btn"
                  disabled={isRouteSaved || isSavingRoute}
                  onClick={() => onSaveAsRoute(routeName)}
                  className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                    isRouteSaved
                      ? 'bg-[var(--success-soft)] text-[var(--success)] border border-[var(--success-border)]'
                      : 'bg-[var(--success)] hover:opacity-90 text-[var(--accent-fg)]'
                  }`}
                >
                  <BookmarkPlus className="w-4 h-4 shrink-0" />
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
                className="text-xs text-[var(--text-secondary)]"
              >
                Cover at least 0.30 km (300 m) with 3+ GPS points to save this track as a reusable route.
              </div>
            )}
          </div>
        )}

        {/* Tab Toggle: Per-Kilometre Splits vs. Pace Chart */}
        <div className="space-y-3">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-1">
            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="summary-tab-splits"
                onClick={() => setActiveTab('splits')}
                className={`min-h-[44px] px-2 text-xs font-semibold transition-colors border-b-2 ${
                  activeTab === 'splits'
                    ? 'border-[var(--accent)] text-[var(--accent)]'
                    : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                Kilometre Splits ({splits.length})
              </button>
              <button
                type="button"
                data-testid="summary-tab-chart"
                onClick={() => setActiveTab('chart')}
                className={`min-h-[44px] px-2 text-xs font-semibold transition-colors border-b-2 ${
                  activeTab === 'chart'
                    ? 'border-[var(--accent)] text-[var(--accent)]'
                    : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                Pace Progression Chart
              </button>
            </div>
          </div>

          {activeTab === 'splits' ? (
            <div className="space-y-1.5 max-h-[160px] overflow-y-auto pr-1 font-mono text-xs [scrollbar-width:thin]" data-testid="splits-list">
              {splits.length === 0 ? (
                <div className="text-center py-4 text-[var(--text-secondary)] font-sans text-xs">
                  Run duration was under 1 kilometre; single split logged.
                </div>
              ) : (
                splits.map((s, idx) => (
                  <div
                    key={idx}
                    data-testid={`split-row-${s.km}`}
                    className="p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-md bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center font-semibold text-xs">
                        {s.km}
                      </span>
                      <span className="font-semibold text-[var(--text-primary)] font-sans">
                        Kilometre {s.km}
                      </span>
                    </div>

                    <div className="flex items-center gap-4 text-right tabular-nums">
                      <div>
                        <span className="text-xs text-[var(--text-secondary)] font-sans block">Split Time</span>
                        <span className="font-semibold">{formatDuration(s.splitTimeSec)}</span>
                      </div>
                      <div>
                        <span className="text-xs text-[var(--text-secondary)] font-sans block">Pace</span>
                        <span className="font-semibold text-[var(--accent)]">
                          {formatPace(s.splitPaceSecPerKm)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          ) : (
            <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2" data-testid="pace-chart">
              <span className="text-xs font-medium text-[var(--text-secondary)] block">
                Pace consistency (lower bar is faster)
              </span>
              <div className="flex items-end gap-3 h-28 pt-2 pb-1">
                {splits.map((s, idx) => {
                  const paceRatio = Math.min(1, Math.max(0.2, (s.splitPaceSecPerKm || 300) / maxPaceSec));
                  const barHeightPercent = Math.round(paceRatio * 100);
                  return (
                    <div key={idx} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                      <span className="text-xs font-mono tabular-nums text-[var(--text-secondary)]">
                        {Math.floor((s.splitPaceSecPerKm || 300) / 60)}:{String(Math.round((s.splitPaceSecPerKm || 300) % 60)).padStart(2, '0')}
                      </span>
                      <div
                        className="w-full bg-[var(--accent)] rounded-t-md transition-all"
                        style={{ height: `${barHeightPercent}%` }}
                      />
                      <span className="text-xs font-mono font-semibold text-[var(--text-primary)]">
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
        <div className="flex flex-wrap items-center justify-end gap-3 pt-3 border-t border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-surface)] text-[var(--text-primary)] text-xs font-semibold transition-colors"
          >
            Close
          </button>

          {onSaveToLog && (
            <button
              type="button"
              data-testid="save-run-log-btn"
              onClick={onSaveToLog}
              disabled={isSaving}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-xs font-semibold flex items-center gap-2 transition-colors disabled:opacity-50"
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
