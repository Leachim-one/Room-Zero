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
    <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
        <div>
          <h3 className="font-bold text-base flex items-center gap-2 text-slate-900 dark:text-white">
            <Droplets className="w-5 h-5 text-blue-500" />
            Hydration Tracker
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Calibrated to 35 ml per kg bodyweight + 500 ml calisthenic workout recovery buffer.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {undoPreviousMl > 0 && waterIntakeMl === 0 && (
            <button
              type="button"
              data-testid="undo-water-reset-btn"
              onClick={handleUndoReset}
              disabled={isUpdating}
              className="px-2.5 py-1 rounded-lg bg-blue-500/10 hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 text-xs font-bold transition-colors"
            >
              Undo Reset ({undoPreviousMl} ml)
            </button>
          )}
          <button
            type="button"
            data-testid="reset-water-btn"
            onClick={handleResetWater}
            disabled={isUpdating}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            title="Reset today's water"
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
              className="text-slate-100 dark:text-slate-800"
              strokeWidth="10"
              stroke="currentColor"
              fill="transparent"
            />
            <circle
              cx="72"
              cy="72"
              r={radius}
              className="text-blue-500 transition-all duration-500"
              strokeWidth="10"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              strokeLinecap="round"
              stroke="currentColor"
              fill="transparent"
            />
          </svg>

          <div className="absolute flex flex-col items-center justify-center text-center">
            <span className="text-2xl font-black text-slate-900 dark:text-white">
              {percent}%
            </span>
            <span className="text-[10px] font-bold text-blue-500 tracking-wider uppercase">
              {waterIntakeMl >= waterTargetMl ? 'Goal Met' : 'Hydrated'}
            </span>
          </div>
        </div>

        {/* Status & Quick Increment Buttons */}
        <div className="flex-1 space-y-4 w-full">
          <div className="flex items-center justify-between text-xs font-mono">
            <div>
              <span className="text-slate-400">Intake: </span>
              <strong data-testid="water-intake-val" className="text-slate-900 dark:text-white text-base">
                {waterIntakeMl}
              </strong>
              <span className="text-slate-400"> / {waterTargetMl} ml</span>
            </div>
            {remainingMl > 0 ? (
              <span className="text-slate-500 dark:text-slate-400">
                {remainingMl} ml left
              </span>
            ) : (
              <span className="text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1">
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
              className="py-2.5 px-3 rounded-xl bg-blue-500/10 hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 font-bold text-xs flex items-center justify-center gap-1 transition-all border border-blue-500/20 shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" /> 250 ml
            </button>
            <button
              type="button"
              data-testid="add-water-500"
              disabled={isUpdating}
              onClick={() => onLogWater(500, 'increment')}
              className="py-2.5 px-3 rounded-xl bg-blue-500/10 hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 font-bold text-xs flex items-center justify-center gap-1 transition-all border border-blue-500/20 shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" /> 500 ml
            </button>
            <button
              type="button"
              onClick={() => setShowCustom(!showCustom)}
              className="py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs flex items-center justify-center gap-1 transition-all"
            >
              Custom
            </button>
          </div>

          {/* Custom Input Dropdown */}
          {showCustom && (
            <form onSubmit={handleCustomSubmit} className="flex items-center gap-2 pt-1 animate-fadeIn">
              <input
                type="number"
                min="50"
                max="2000"
                step="50"
                placeholder="ml amount (e.g. 350)"
                value={customAmount}
                onChange={(e) => setCustomAmount(e.target.value)}
                className="flex-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-mono"
              />
              <button
                type="submit"
                disabled={!customAmount || isUpdating}
                className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold shadow-sm"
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
