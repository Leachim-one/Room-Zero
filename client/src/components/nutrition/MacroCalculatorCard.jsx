import React from 'react';
import {
  Flame,
  Zap,
  Target,
  AlertTriangle,
  Award,
  ShieldAlert,
  Info,
  Activity,
  Heart,
} from 'lucide-react';

export const MacroCalculatorCard = ({
  targets,
  totals = { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 },
  adherenceScore = 0,
}) => {
  if (!targets) return null;

  const {
    bmr,
    tdee,
    targetCalories = 2200,
    proteinTargetG = 140,
    carbTargetG = 250,
    fatTargetG = 65,
    primaryGoal = 'superhuman',
    safetyWarning,
    goalAdjustmentNotice,
  } = targets;

  const calPercent = Math.min(100, Math.round((totals.calories / Math.max(1, targetCalories)) * 100));
  const proteinPercent = Math.min(100, Math.round((totals.protein / Math.max(1, proteinTargetG)) * 100));
  const carbPercent = Math.min(100, Math.round((totals.carbs / Math.max(1, carbTargetG)) * 100));
  const fatPercent = Math.min(100, Math.round((totals.fat / Math.max(1, fatTargetG)) * 100));

  return (
    <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-6">
      {/* Header & Adherence Score */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="font-black text-lg text-slate-900 dark:text-white flex items-center gap-2">
              <Flame className="w-5 h-5 text-orange-600 dark:text-orange-400" />
              Daily Fuel & Macro Calculator
            </h3>
            <span className="px-2.5 py-0.5 rounded-full bg-orange-500/10 border border-orange-500/20 text-orange-600 dark:text-orange-400 text-[10px] font-bold uppercase">
              {primaryGoal?.replace('_', ' ')}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Mifflin-St Jeor BMR ({bmr} kcal) • TDEE ({tdee} kcal) • {goalAdjustmentNotice}
          </p>
        </div>

        {/* Adherence Score Badge */}
        <div className="p-2.5 px-3.5 rounded-2xl bg-gradient-to-br from-slate-50 to-orange-500/10 dark:from-slate-800/80 dark:to-orange-500/10 border border-orange-500/20 flex items-center gap-3 self-start sm:self-auto shadow-sm">
          <div className="w-9 h-9 rounded-xl bg-orange-600 text-white flex items-center justify-center font-black text-sm shadow">
            {adherenceScore}%
          </div>
          <div>
            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              Adherence Score
            </div>
            <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
              {adherenceScore >= 80 ? '🎯 On Target' : adherenceScore >= 50 ? '📈 In Progress' : '⚡ Building Momentum'}
            </div>
          </div>
        </div>
      </div>

      {/* Underweight Safety Alert */}
      {safetyWarning && (
        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
          <div>
            <strong className="font-bold">Medical Safety Notice:</strong> {safetyWarning}
          </div>
        </div>
      )}

      {/* Macro Tracking Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* Calories Card */}
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5 text-orange-500" /> Calories
            </span>
            <span className="font-mono text-slate-400">{calPercent}%</span>
          </div>

          <div className="text-xl font-black text-slate-900 dark:text-white">
            {totals.calories} <span className="text-xs font-bold text-slate-400">/ {targetCalories} kcal</span>
          </div>

          <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-orange-600 transition-all duration-300 rounded-full"
              style={{ width: `${calPercent}%` }}
            />
          </div>
        </div>

        {/* Protein Card */}
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-blue-500" /> Protein
            </span>
            <span className="font-mono text-slate-400">{proteinPercent}%</span>
          </div>

          <div className="text-xl font-black text-slate-900 dark:text-white">
            {totals.protein}g <span className="text-xs font-bold text-slate-400">/ {proteinTargetG}g</span>
          </div>

          <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-blue-500 transition-all duration-300 rounded-full"
              style={{ width: `${proteinPercent}%` }}
            />
          </div>
        </div>

        {/* Carbohydrates Card */}
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-amber-500" /> Carbs
            </span>
            <span className="font-mono text-slate-400">{carbPercent}%</span>
          </div>

          <div className="text-xl font-black text-slate-900 dark:text-white">
            {totals.carbs}g <span className="text-xs font-bold text-slate-400">/ {carbTargetG}g</span>
          </div>

          <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-amber-500 transition-all duration-300 rounded-full"
              style={{ width: `${carbPercent}%` }}
            />
          </div>
        </div>

        {/* Dietary Fats Card */}
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Heart className="w-3.5 h-3.5 text-emerald-500" /> Healthy Fats
            </span>
            <span className="font-mono text-slate-400">{fatPercent}%</span>
          </div>

          <div className="text-xl font-black text-slate-900 dark:text-white">
            {totals.fat}g <span className="text-xs font-bold text-slate-400">/ {fatTargetG}g</span>
          </div>

          <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-emerald-500 transition-all duration-300 rounded-full"
              style={{ width: `${fatPercent}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export default MacroCalculatorCard;
