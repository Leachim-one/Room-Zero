import React, { useState } from 'react';
import { Droplets, Plus, RotateCcw, Check, Sparkles } from 'lucide-react';

export const WaterTrackerCard = ({
  waterIntakeMl = 0,
  waterTargetMl = 2800,
  onLogWater,
  isUpdating = false,
}) => {
  const [customAmount, setCustomAmount] = useState('');
  const [showCustom, setShowCustom] = useState(false);
  const [undoPreviousMl, setUndoPreviousMl] = useState(null);

  const percent = Math.min(100, Math.round((waterIntakeMl / Math.max(1, waterTargetMl)) * 100));
  const remainingMl = Math.max(0, waterTargetMl - waterIntakeMl);

  const handleResetWater = async () => {
    if (waterIntakeMl > 0) {
      setUndoPreviousMl(waterIntakeMl);
    }
    await onLogWater(0, 'set');
  };

  const handleUndoReset = async () => {
    if (!undoPreviousMl) return;
    const restore = undoPreviousMl;
    setUndoPreviousMl(null);
    await onLogWater(restore, 'set');
  };

  // SVG Circular Ring geometry
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (percent / 100) * circumference;

  const handleCustomSubmit = (e) => {
    e.preventDefault();
    if (!customAmount || isNaN(Number(customAmount))) return;
    onLogWater(Number(customAmount), 'increment');
    setCustomAmount('');
    setShowCustom(false);
  };

  return (
    <div className="p-5 sm:p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--shadow-sm)] space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
        <div className="min-w-0">
          <h3 className="font-bold text-base flex items-center gap-2 text-[var(--text-primary)]">
            <Droplets className="w-5 h-5 text-[var(--info)] shrink-0" />
            Hydration Tracker
          </h3>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Calibrated to 35 ml per kg bodyweight + 500 ml calisthenic workout recovery buffer.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {undoPreviousMl > 0 && waterIntakeMl === 0 && (
            <button
              type="button"
              data-testid="undo-water-reset-btn"
              onClick={handleUndoReset}
              disabled={isUpdating}
              className="min-h-[44px] px-3 py-1.5 rounded-xl bg-[var(--info-soft)] text-[var(--info)] text-xs font-semibold transition-opacity hover:opacity-90"
            >
              Undo Reset ({undoPreviousMl} ml)
            </button>
          )}
          <button
            type="button"
            data-testid="reset-water-btn"
            onClick={handleResetWater}
            disabled={isUpdating}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors"
            title="Reset today's water"
            aria-label="Reset today's water"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-6">
        {/* Circular Progress Ring */}
        <div className="relative w-36 h-36 flex items-center justify-center shrink-0">
          <svg className="w-full h-full -rotate-90">
            <circle
              cx="72"
              cy="72"
              r={radius}
              stroke="var(--bg-elevated)"
              strokeWidth="10"
              fill="transparent"
            />
            <circle
              cx="72"
              cy="72"
              r={radius}
              stroke="var(--info)"
              className="transition-all duration-500"
              strokeWidth="10"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              strokeLinecap="round"
              fill="transparent"
            />
          </svg>

          <div className="absolute flex flex-col items-center justify-center text-center">
            <span className="text-2xl font-bold font-mono tabular-nums text-[var(--text-primary)]">
              {percent}%
            </span>
            <span className="text-xs font-semibold text-[var(--info)]">
              {waterIntakeMl >= waterTargetMl ? 'Goal Met' : 'Hydrated'}
            </span>
          </div>
        </div>

        {/* Status & Quick Increment Buttons */}
        <div className="flex-1 space-y-4 w-full min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums">
            <div>
              <span className="text-[var(--text-secondary)] font-sans">Intake: </span>
              <strong data-testid="water-intake-val" className="text-[var(--text-primary)] text-base">
                {waterIntakeMl}
              </strong>
              <span className="text-[var(--text-secondary)]"> / {waterTargetMl} ml</span>
            </div>
            {remainingMl > 0 ? (
              <span className="text-[var(--text-secondary)]">
                {remainingMl} ml left
              </span>
            ) : (
              <span className="text-[var(--success)] font-semibold flex items-center gap-1 font-sans">
                <Check className="w-4 h-4" /> Target Saturated
              </span>
            )}
          </div>

          {/* Quick Taps (+250ml, +500ml, custom) */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              data-testid="add-water-250"
              disabled={isUpdating}
              onClick={() => onLogWater(250, 'increment')}
              className="min-h-[44px] py-2 px-3 rounded-xl bg-[var(--info-soft)] hover:opacity-90 text-[var(--info)] font-semibold text-xs flex items-center justify-center gap-1 transition-opacity border border-[var(--info-border)]"
            >
              <Plus className="w-3.5 h-3.5" /> 250 ml
            </button>
            <button
              type="button"
              data-testid="add-water-500"
              disabled={isUpdating}
              onClick={() => onLogWater(500, 'increment')}
              className="min-h-[44px] py-2 px-3 rounded-xl bg-[var(--info-soft)] hover:opacity-90 text-[var(--info)] font-semibold text-xs flex items-center justify-center gap-1 transition-opacity border border-[var(--info-border)]"
            >
              <Plus className="w-3.5 h-3.5" /> 500 ml
            </button>
            <button
              type="button"
              onClick={() => setShowCustom(!showCustom)}
              className="min-h-[44px] py-2 px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-canvas)] text-[var(--text-primary)] font-semibold text-xs flex items-center justify-center gap-1 transition-colors"
            >
              Custom
            </button>
          </div>

          {/* Custom Input Dropdown */}
          {showCustom && (
            <form onSubmit={handleCustomSubmit} className="flex items-center gap-2 pt-1">
              <input
                type="number"
                min="50"
                max="2000"
                step="50"
                placeholder="ml amount (e.g. 350)"
                value={customAmount}
                onChange={(e) => setCustomAmount(e.target.value)}
                className="flex-1 min-h-[44px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-base font-mono text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              />
              <button
                type="submit"
                disabled={!customAmount || isUpdating}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-xs font-semibold transition-colors disabled:opacity-50"
              >
                Add
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

export default WaterTrackerCard;
