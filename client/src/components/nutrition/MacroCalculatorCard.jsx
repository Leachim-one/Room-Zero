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
    <div className="p-5 sm:p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--shadow-sm)] space-y-6">
      {/* Header & Adherence Score */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[var(--border-subtle)]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-bold text-lg text-[var(--text-primary)] flex items-center gap-2">
              <Flame className="w-5 h-5 text-[var(--accent)] shrink-0" />
              Daily Fuel &amp; Macro Calculator
            </h3>
            <span className="px-2.5 py-0.5 rounded-md bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent)] text-xs font-semibold uppercase">
              {primaryGoal?.replace('_', ' ')}
            </span>
          </div>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Mifflin-St Jeor BMR ({bmr} kcal) • TDEE ({tdee} kcal) • {goalAdjustmentNotice}
          </p>
        </div>

        {/* Adherence Score Badge */}
        <div className="p-2.5 px-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center gap-3 self-start sm:self-auto shrink-0">
          <div className="w-10 h-10 rounded-xl bg-[var(--accent)] text-[var(--text-on-accent)] flex items-center justify-center font-mono tabular-nums font-bold text-sm">
            {adherenceScore}%
          </div>
          <div>
            <div className="text-xs font-medium text-[var(--text-secondary)]">
              Adherence score
            </div>
            <div className="text-xs font-semibold text-[var(--text-primary)]">
              {adherenceScore >= 80 ? 'On Target' : adherenceScore >= 50 ? 'In Progress' : 'Building Momentum'}
            </div>
          </div>
        </div>
      </div>

      {/* Underweight Safety Alert */}
      {safetyWarning && (
        <div className="p-4 rounded-xl bg-[var(--warning-soft)] border border-[var(--warning-border)] text-[var(--text-primary)] text-xs flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-[var(--warning)] shrink-0 mt-0.5" />
          <div>
            <strong className="font-semibold text-[var(--warning)]">Medical safety notice:</strong> {safetyWarning}
          </div>
        </div>
      )}

      {/* Macro Tracking Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* Calories Card */}
        <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5 text-[var(--accent)]" /> Calories
            </span>
            <span className="font-mono tabular-nums text-[var(--text-secondary)]">{calPercent}%</span>
          </div>

          <div className="text-xl font-bold font-mono tabular-nums text-[var(--text-primary)]">
            {totals.calories} <span className="text-xs font-medium text-[var(--text-secondary)]">/ {targetCalories} kcal</span>
          </div>

          <div className="w-full h-2 rounded-full bg-[var(--bg-surface)] overflow-hidden">
            <div
              className="h-full bg-[var(--accent)] transition-all duration-300 rounded-full"
              style={{ width: `${calPercent}%` }}
            />
          </div>
        </div>

        {/* Protein Card */}
        <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-[var(--info)]" /> Protein
            </span>
            <span className="font-mono tabular-nums text-[var(--text-secondary)]">{proteinPercent}%</span>
          </div>

          <div className="text-xl font-bold font-mono tabular-nums text-[var(--text-primary)]">
            {totals.protein}g <span className="text-xs font-medium text-[var(--text-secondary)]">/ {proteinTargetG}g</span>
          </div>

          <div className="w-full h-2 rounded-full bg-[var(--bg-surface)] overflow-hidden">
            <div
              className="h-full bg-[var(--info)] transition-all duration-300 rounded-full"
              style={{ width: `${proteinPercent}%` }}
            />
          </div>
        </div>

        {/* Carbohydrates Card */}
        <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-[var(--warning)]" /> Carbs
            </span>
            <span className="font-mono tabular-nums text-[var(--text-secondary)]">{carbPercent}%</span>
          </div>

          <div className="text-xl font-bold font-mono tabular-nums text-[var(--text-primary)]">
            {totals.carbs}g <span className="text-xs font-medium text-[var(--text-secondary)]">/ {carbTargetG}g</span>
          </div>

          <div className="w-full h-2 rounded-full bg-[var(--bg-surface)] overflow-hidden">
            <div
              className="h-full bg-[var(--warning)] transition-all duration-300 rounded-full"
              style={{ width: `${carbPercent}%` }}
            />
          </div>
        </div>

        {/* Dietary Fats Card */}
        <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
              <Heart className="w-3.5 h-3.5 text-[var(--success)]" /> Healthy Fats
            </span>
            <span className="font-mono tabular-nums text-[var(--text-secondary)]">{fatPercent}%</span>
          </div>

          <div className="text-xl font-bold font-mono tabular-nums text-[var(--text-primary)]">
            {totals.fat}g <span className="text-xs font-medium text-[var(--text-secondary)]">/ {fatTargetG}g</span>
          </div>

          <div className="w-full h-2 rounded-full bg-[var(--bg-surface)] overflow-hidden">
            <div
              className="h-full bg-[var(--success)] transition-all duration-300 rounded-full"
              style={{ width: `${fatPercent}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export default MacroCalculatorCard;
