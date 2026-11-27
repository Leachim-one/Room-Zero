import React, { useState } from 'react';
import { TrendingUp, Plus, Trash2, Calendar, Scale, Info, ArrowUpRight, ArrowDownRight } from 'lucide-react';
import { DEFAULT_TIMEZONE, formatLocalDateKey } from '../../utils/liveClock';

export const WeightLogChart = ({
  weightLogs = [],
  currentWeight = 72,
  units = 'metric',
  onLogWeight,
  onDeleteWeightLog,
  isSubmitting = false,
}) => {
  const [showLogModal, setShowLogModal] = useState(false);
  const [inputWeight, setInputWeight] = useState(currentWeight || '');
  const [inputDate, setInputDate] = useState(() => formatLocalDateKey(Date.now(), DEFAULT_TIMEZONE));
  const [inputNote, setInputNote] = useState('');

  const isImperial = units === 'imperial';
  const unitLabel = isImperial ? 'lbs' : 'kg';
  const toDisplayUnit = (kg) => (kg ? (isImperial ? Math.round(kg * 2.20462 * 10) / 10 : kg) : 0);

  // Sort logs chronologically for chart
  const sortedLogs = [...weightLogs].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  // Derive latest 7-day average and rate of change
  const latestEntry = sortedLogs[sortedLogs.length - 1];
  const latestAvg = latestEntry?.movingAverage7Day || currentWeight;
  const firstEntry = sortedLogs[0];
  const totalChangeKg = latestEntry && firstEntry ? Math.round((latestEntry.weight - firstEntry.weight) * 10) / 10 : 0;

  // Chart dimensions & coordinates
  const svgWidth = 600;
  const svgHeight = 220;
  const padding = { top: 20, right: 30, bottom: 40, left: 45 };

  const weights = sortedLogs.map((l) => toDisplayUnit(l.weight));
  const avgWeights = sortedLogs.map((l) => toDisplayUnit(l.movingAverage7Day || l.weight));
  const allValues = [...weights, ...avgWeights];

  const minVal = allValues.length > 0 ? Math.floor(Math.min(...allValues) - 2) : 60;
  const maxVal = allValues.length > 0 ? Math.ceil(Math.max(...allValues) + 2) : 90;
  const valRange = maxVal - minVal || 1;

  const getX = (index) => {
    if (sortedLogs.length <= 1) return padding.left + (svgWidth - padding.left - padding.right) / 2;
    return padding.left + (index / (sortedLogs.length - 1)) * (svgWidth - padding.left - padding.right);
  };

  const getY = (val) => {
    return svgHeight - padding.bottom - ((val - minVal) / valRange) * (svgHeight - padding.top - padding.bottom);
  };

  // Build SVG path strings
  const dailyPoints = sortedLogs.map((l, i) => `${getX(i)},${getY(toDisplayUnit(l.weight))}`);
  const avgPoints = sortedLogs.map((l, i) => `${getX(i)},${getY(toDisplayUnit(l.movingAverage7Day || l.weight))}`);

  const avgPathD = avgPoints.length > 1 ? `M ${avgPoints.join(' L ')}` : '';

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!inputWeight || isNaN(Number(inputWeight))) return;

    await onLogWeight({
      date: inputDate,
      weight: Number(inputWeight),
      note: inputNote,
      unit: units,
    });

    setInputNote('');
    setShowLogModal(false);
  };

  return (
    <div className="p-5 sm:p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--shadow-sm)] space-y-6">
      {/* Header & Quick Stats */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[var(--border-subtle)]">
        <div className="min-w-0">
          <h3 className="font-bold text-lg flex items-center gap-2 text-[var(--text-primary)]">
            <Scale className="w-5 h-5 text-[var(--accent)] shrink-0" />
            Weight Trend &amp; 7-Day Moving Average
          </h3>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Daily logs smoothened by rolling 7-day average to isolate genuine mass kinetics from water fluctuations.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setInputWeight(toDisplayUnit(currentWeight));
            setShowLogModal(true);
          }}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] font-semibold text-xs flex items-center gap-1.5 transition-colors self-start sm:self-auto shrink-0"
        >
          <Plus className="w-4 h-4 shrink-0" />
          Log Weight
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
          <div className="text-xs font-medium text-[var(--text-secondary)]">
            Current weight
          </div>
          <div className="text-xl font-bold font-mono tabular-nums text-[var(--text-primary)] mt-1">
            {toDisplayUnit(currentWeight)} <span className="text-xs font-medium text-[var(--text-secondary)]">{unitLabel}</span>
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)]">
          <div className="text-xs font-semibold text-[var(--accent)]">
            7-day rolling avg
          </div>
          <div className="text-xl font-bold font-mono tabular-nums text-[var(--accent)] mt-1">
            {toDisplayUnit(latestAvg)} <span className="text-xs font-semibold">{unitLabel}</span>
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
          <div className="text-xs font-medium text-[var(--text-secondary)]">
            Total net shift
          </div>
          <div className="text-xl font-bold font-mono tabular-nums text-[var(--text-primary)] mt-1 flex items-center gap-1">
            {totalChangeKg > 0 ? '+' : ''}
            {toDisplayUnit(totalChangeKg)}{' '}
            <span className="text-xs font-medium text-[var(--text-secondary)]">{unitLabel}</span>
            {totalChangeKg > 0 ? (
              <ArrowUpRight className="w-4 h-4 text-[var(--success)]" />
            ) : totalChangeKg < 0 ? (
              <ArrowDownRight className="w-4 h-4 text-[var(--info)]" />
            ) : null}
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
          <div className="text-xs font-medium text-[var(--text-secondary)]">
            Logs recorded
          </div>
          <div className="text-xl font-bold font-mono tabular-nums text-[var(--text-primary)] mt-1">
            {weightLogs.length} <span className="text-xs font-sans font-medium text-[var(--text-secondary)]">entries</span>
          </div>
        </div>
      </div>

      {/* SVG Interactive Chart */}
      <div className="p-4 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
        {sortedLogs.length === 0 ? (
          <div className="h-44 flex flex-col items-center justify-center text-xs text-[var(--text-secondary)]">
            <Scale className="w-8 h-8 text-[var(--text-muted)] mb-2" />
            No weight logs recorded yet. Tap &quot;Log Weight&quot; above to start your trend tracker.
          </div>
        ) : (
          <div className="w-full overflow-x-auto">
            <svg viewBox={`0 0 ${svgWidth} ${svgHeight}`} className="w-full h-48 sm:h-56">
              {/* Horizontal Reference Gridlines */}
              {[minVal, Math.round((minVal + maxVal) / 2), maxVal].map((val) => {
                const y = getY(val);
                return (
                  <g key={val}>
                    <line
                      x1={padding.left}
                      y1={y}
                      x2={svgWidth - padding.right}
                      y2={y}
                      stroke="var(--border-subtle)"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={padding.left - 6}
                      y={y + 3}
                      textAnchor="end"
                      fill="var(--text-secondary)"
                      fontSize="10"
                      className="font-mono"
                    >
                      {val}
                    </text>
                  </g>
                );
              })}

              {/* 7-Day Moving Average Line */}
              {avgPathD && (
                <path
                  d={avgPathD}
                  fill="none"
                  stroke="#E06D3B"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {/* Daily Raw Data Points (evenly thinned X-axis date labels to <= 6 ticks) */}
              {sortedLogs.map((l, i) => {
                const cx = getX(i);
                const cy = getY(toDisplayUnit(l.weight));
                const dayLabel = l.date.slice(5); // MM-DD
                const labelStep = sortedLogs.length > 6 ? Math.ceil(sortedLogs.length / 6) : 1;
                const isFirst = i === 0;
                const isLast = i === sortedLogs.length - 1;
                const showTick =
                  sortedLogs.length <= 6 ||
                  isFirst ||
                  isLast ||
                  (i % labelStep === 0 && sortedLogs.length - 1 - i >= Math.ceil(labelStep / 2));
                return (
                  <g key={l._id || i} className="group cursor-pointer">
                    <circle
                      cx={cx}
                      cy={cy}
                      r="4"
                      fill="var(--text-secondary)"
                      stroke="var(--bg-surface)"
                      strokeWidth="2"
                    />
                    {showTick && (
                      <text
                        x={cx}
                        y={svgHeight - 12}
                        textAnchor={isFirst && sortedLogs.length > 3 ? 'start' : isLast && sortedLogs.length > 3 ? 'end' : 'middle'}
                        data-testid="weight-x-tick"
                        fill="var(--text-secondary)"
                        fontSize="10"
                        className="font-mono hidden sm:block"
                      >
                        {dayLabel}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)] pt-3 border-t border-[var(--border-subtle)]">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-[var(--accent)] rounded"></span> 7-Day Rolling Trend
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[var(--text-secondary)]"></span> Raw Daily Check-ins
            </span>
          </div>
          <span className="text-xs font-mono text-[var(--text-secondary)]">Unit: {unitLabel}</span>
        </div>
      </div>

      {/* Recent Log Records List with Delete */}
      <div className="space-y-2">
        <div className="text-xs font-semibold text-[var(--text-secondary)]">
          Recent log history
        </div>

        <div className="divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-xl overflow-hidden max-h-56 overflow-y-auto">
          {[...sortedLogs].reverse().map((entry) => (
            <div
              key={entry._id || entry.date}
              className="p-3 flex flex-wrap items-center justify-between gap-2 text-xs bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Calendar className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
                <div className="min-w-0">
                  <span className="font-mono font-semibold text-[var(--text-primary)]">{entry.date}</span>
                  {entry.note && (
                    <span className="ml-2 text-[var(--text-secondary)] italic">&quot;{entry.note}&quot;</span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-3 font-mono tabular-nums shrink-0">
                <span className="font-bold text-[var(--text-primary)]">
                  {toDisplayUnit(entry.weight)} {unitLabel}
                </span>
                <span className="text-xs text-[var(--accent)]">
                  Avg: {toDisplayUnit(entry.movingAverage7Day || entry.weight)} {unitLabel}
                </span>
                {onDeleteWeightLog && (
                  <button
                    type="button"
                    onClick={() => onDeleteWeightLog(entry._id)}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[var(--text-secondary)] hover:text-[var(--danger)] hover:bg-[var(--danger-soft)] transition-colors"
                    title="Delete log"
                    aria-label={`Delete weight log for ${entry.date}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Quick Log Modal */}
      {showLogModal && (
        <div className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" role="dialog" aria-modal="true">
          <div className="w-full max-w-sm rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--shadow-lg)] p-6 space-y-4">
            <h4 className="font-bold text-base text-[var(--text-primary)] flex items-center gap-2">
              <Scale className="w-4 h-4 text-[var(--accent)]" /> Log Daily Bodyweight
            </h4>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label className="text-xs font-semibold text-[var(--text-primary)] block mb-1">
                  Date
                </label>
                <input
                  type="date"
                  value={inputDate}
                  onChange={(e) => setInputDate(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-base font-mono text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                  required
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-[var(--text-primary)] block mb-1">
                  Weight ({unitLabel})
                </label>
                <input
                  type="number"
                  step="0.1"
                  min={isImperial ? 45 : 20}
                  max={isImperial ? 900 : 400}
                  value={inputWeight}
                  onChange={(e) => setInputWeight(e.target.value)}
                  placeholder={`e.g. ${isImperial ? '160.5' : '72.8'}`}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-base font-mono font-bold text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                  required
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-[var(--text-primary)] block mb-1">
                  Note (optional)
                </label>
                <input
                  type="text"
                  value={inputNote}
                  onChange={(e) => setInputNote(e.target.value)}
                  placeholder="e.g. Morning fasting, post workout"
                  maxLength={100}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-base text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                />
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowLogModal(false)}
                  className="flex-1 min-h-[44px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-xs font-semibold transition-colors disabled:opacity-50"
                >
                  {isSubmitting ? 'Saving...' : 'Save Log'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default WeightLogChart;
