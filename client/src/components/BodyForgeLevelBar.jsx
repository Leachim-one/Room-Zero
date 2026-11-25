import React from 'react';
import { Award, ChevronRight, Flame, GitBranch, ShieldCheck } from 'lucide-react';

export function BodyForgeLevelBar({
  progressionData,
  progression,
  isLoading,
  loading,
  compact = false,
  onOpenSkillTree,
}) {
  const snapshot = progressionData || progression;
  const busy = isLoading ?? loading;

  if (busy && !snapshot) {
    return (
      <div
        id="bodyforge-level-bar"
        data-testid="bodyforge-level-bar"
        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 animate-pulse"
      >
        <div className="h-5 w-48 bg-slate-200 dark:bg-slate-800 rounded mb-2" />
        <div className="h-2 w-full bg-slate-100 dark:bg-slate-800/70 rounded" />
      </div>
    );
  }

  const ratingData = snapshot?.ratingData || {
    overallLevel: 1,
    tier: 'Novice Initiate',
    rating: 860,
    totalXp: 0,
    nextTierRating: 1000,
    progressPercent: 0,
    totalVerifiedSessions: 0,
    weeklyVolumeCapPct: 10,
  };

  const patterns = snapshot?.patterns || [];
  const deloadCount = patterns.filter((p) => p.deloadActive).length;

  return (
    <div
      id="bodyforge-level-bar"
      data-testid="bodyforge-level-bar"
      role="button"
      tabIndex={0}
      onClick={onOpenSkillTree}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (onOpenSkillTree) onOpenSkillTree();
        }
      }}
      className="w-full text-left bg-white dark:bg-slate-900 hover:border-orange-500/50 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:px-5 transition-all shadow-sm cursor-pointer space-y-3"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-500 to-amber-600 text-white flex items-center justify-center font-black text-base shadow-sm shrink-0">
            L{ratingData.overallLevel}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-black text-sm text-slate-900 dark:text-white">
                Level {ratingData.overallLevel} — {ratingData.tier}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-orange-500/10 border border-orange-500/20 text-orange-600 dark:text-orange-400 text-[10px] font-bold font-mono">
                {ratingData.rating} Rating
              </span>
              <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-bold font-mono">
                {ratingData.totalXp || 0} Total XP
              </span>
              {deloadCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[10px] font-bold">
                  {deloadCount} Deload Active
                </span>
              )}
            </div>

            {!compact && (
              <div className="mt-1.5 flex items-center gap-2 max-w-md">
                <div className="flex-1 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-orange-500 to-amber-500 rounded-full transition-all duration-500"
                    style={{ width: `${ratingData.progressPercent || 0}%` }}
                  />
                </div>
                <span className="text-[10px] font-mono text-slate-400 shrink-0">
                  {ratingData.progressPercent || 0}% to {ratingData.nextTierRating}
                </span>
              </div>
            )}
          </div>
        </div>

        <button
          type="button"
          data-testid="open-skill-tree-btn"
          onClick={(e) => {
            e.stopPropagation();
            if (onOpenSkillTree) onOpenSkillTree();
          }}
          className="px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors self-start sm:self-center shrink-0"
        >
          <GitBranch className="w-3.5 h-3.5" />
          Open Skill Tree &amp; Movement Ladders
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Full 7-pattern strip only when not in compact mode */}
      {!compact && patterns.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          {patterns.map((p) => (
            <div
              key={p.patternId}
              className="p-2 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800/80 space-y-0.5"
            >
              <div className="flex items-center justify-between text-[10px] font-bold text-slate-400">
                <span className="truncate">{p.name}</span>
                <span className="text-orange-600 dark:text-orange-400 font-mono">
                  L{p.currentLevel}/{p.maxLevel}
                </span>
              </div>
              <div className="text-[11px] font-bold text-slate-800 dark:text-slate-200 truncate flex items-center gap-1">
                <Flame className="w-3 h-3 text-orange-500 shrink-0" />
                <span className="truncate">{p.exerciseName}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default BodyForgeLevelBar;
