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
    <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-6">
      {/* Header & Quick Stats */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div>
          <h3 className="font-bold text-lg flex items-center gap-2 text-slate-900 dark:text-white">
            <Scale className="w-5 h-5 text-orange-600 dark:text-orange-400" />
            Weight Trend & 7-Day Moving Average
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Daily logs smoothened by rolling 7-day average to isolate genuine mass kinetics from water fluctuations.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setInputWeight(toDisplayUnit(currentWeight));
            setShowLogModal(true);
          }}
          className="px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition-all self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Log Weight
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-800">
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            Current Weight
          </div>
          <div className="text-xl font-black text-slate-900 dark:text-white mt-1">
            {toDisplayUnit(currentWeight)} <span className="text-xs font-bold text-slate-400">{unitLabel}</span>
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-orange-500/10 border border-orange-500/20">
          <div className="text-[11px] font-semibold text-orange-600 dark:text-orange-400 uppercase tracking-wider">
            7-Day Rolling Avg
          </div>
          <div className="text-xl font-black text-orange-600 dark:text-orange-400 mt-1">
            {toDisplayUnit(latestAvg)} <span className="text-xs font-bold">{unitLabel}</span>
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-800">
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            Total Net Shift
          </div>
          <div className="text-xl font-black text-slate-900 dark:text-white mt-1 flex items-center gap-1">
            {totalChangeKg > 0 ? '+' : ''}
            {toDisplayUnit(totalChangeKg)}{' '}
            <span className="text-xs font-bold text-slate-400">{unitLabel}</span>
            {totalChangeKg > 0 ? (
              <ArrowUpRight className="w-4 h-4 text-emerald-500" />
            ) : totalChangeKg < 0 ? (
              <ArrowDownRight className="w-4 h-4 text-blue-500" />
            ) : null}
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-800">
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            Logs Recorded
          </div>
          <div className="text-xl font-black text-slate-900 dark:text-white mt-1">
            {weightLogs.length} <span className="text-xs font-bold text-slate-400">entries</span>
          </div>
        </div>
      </div>

      {/* SVG Interactive Chart */}
      <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
        {sortedLogs.length === 0 ? (
          <div className="h-44 flex flex-col items-center justify-center text-xs text-slate-400">
            <Scale className="w-8 h-8 text-slate-300 dark:text-slate-700 mb-2" />
            No weight logs recorded yet. Tap "Log Weight" above to start your trend tracker.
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
                      stroke="currentColor"
                      strokeDasharray="3 3"
                      className="text-slate-200 dark:text-slate-800"
                    />
                    <text
                      x={padding.left - 6}
                      y={y + 3}
                      textAnchor="end"
                      className="text-[10px] fill-slate-400 font-mono"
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
                  stroke="#ea580c"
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
                const prevTick = Math.floor(i / labelStep) * labelStep;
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
                      className="fill-slate-400 dark:fill-slate-600 stroke-white dark:stroke-slate-900 stroke-2 hover:fill-orange-600 transition-colors"
                    />
                    {showTick && (
                      <text
                        x={cx}
                        y={svgHeight - 12}
                        textAnchor={isFirst && sortedLogs.length > 3 ? 'start' : isLast && sortedLogs.length > 3 ? 'end' : 'middle'}
                        data-testid="weight-x-tick"
                        className="text-[9px] fill-slate-400 font-mono hidden sm:block"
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

        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pt-3 border-t border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-orange-600 rounded"></span> 7-Day Rolling Trend
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-slate-400 dark:bg-slate-600"></span> Raw Daily Check-ins
            </span>
          </div>
          <span className="text-[11px] font-mono text-slate-400">Unit: {unitLabel}</span>
        </div>
      </div>

      {/* Recent Log Records List with Delete */}
      <div className="space-y-2">
        <div className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
          Recent Log History
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden max-h-48 overflow-y-auto">
          {[...sortedLogs].reverse().map((entry) => (
            <div
              key={entry._id || entry.date}
              className="p-3 flex items-center justify-between text-xs bg-white dark:bg-slate-900/40 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
            >
              <div className="flex items-center gap-3">
                <Calendar className="w-4 h-4 text-slate-400" />
                <div>
                  <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{entry.date}</span>
                  {entry.note && (
                    <span className="ml-2 text-slate-500 italic dark:text-slate-400">"{entry.note}"</span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-4">
                <span className="font-bold text-slate-900 dark:text-white">
                  {toDisplayUnit(entry.weight)} {unitLabel}
                </span>
                <span className="text-[11px] text-orange-600 dark:text-orange-400 font-mono">
                  Avg: {toDisplayUnit(entry.movingAverage7Day || entry.weight)} {unitLabel}
                </span>
                {onDeleteWeightLog && (
                  <button
                    type="button"
                    onClick={() => onDeleteWeightLog(entry._id)}
                    className="p-1 rounded-md text-slate-400 hover:text-red-500 transition-colors"
                    title="Delete log"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Quick Log Modal */}
      {showLogModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4">
            <h4 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
              <Scale className="w-4 h-4 text-orange-600" /> Log Daily Bodyweight
            </h4>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Date
                </label>
                <input
                  type="date"
                  value={inputDate}
                  onChange={(e) => setInputDate(e.target.value)}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-mono"
                  required
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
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
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm font-bold"
                  required
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Note (optional)
                </label>
                <input
                  type="text"
                  value={inputNote}
                  onChange={(e) => setInputNote(e.target.value)}
                  placeholder="e.g. Morning fasting, post workout"
                  maxLength={100}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
                />
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowLogModal(false)}
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 px-3 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold shadow-sm"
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
