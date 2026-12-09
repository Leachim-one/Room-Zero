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
        className="w-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[var(--r-lg)] p-4 animate-pulse"
      >
        <div className="h-5 w-48 bg-[var(--bg-elevated)] rounded mb-2" />
        <div className="h-2 w-full bg-[var(--bg-elevated)] rounded" />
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
      className="w-full text-left bg-[var(--bg-surface)] hover:border-[var(--accent-border)] border border-[var(--border-subtle)] rounded-[var(--r-lg)] p-4 sm:px-5 transition-colors shadow-[var(--shadow-sm)] cursor-pointer space-y-3"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-[var(--r-md)] bg-[var(--accent)] text-[var(--text-on-accent)] flex items-center justify-center font-bold font-mono text-base shadow-[var(--shadow-sm)] shrink-0">
            L{ratingData.overallLevel}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold font-display text-sm text-[var(--text-primary)]">
                Level {ratingData.overallLevel} — {ratingData.tier}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-[var(--accent-tint)] border border-[var(--accent-border)] text-[var(--accent-text)] text-xs font-mono font-semibold tabular-nums">
                {ratingData.rating} Rating
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] text-xs font-mono font-semibold tabular-nums">
                {ratingData.totalXp || 0} Total XP
              </span>
              {deloadCount > 0 && (
                <span className="px-2.5 py-0.5 rounded-full bg-[var(--warning-tint)] border border-[var(--warning-border)] text-[var(--warning-text)] text-xs font-semibold">
                  {deloadCount} Deload active
                </span>
              )}
            </div>

            {!compact && (
              <div className="mt-2 flex items-center gap-2 max-w-md">
                <div className="flex-1 h-2 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                  <div
                    className="h-full bg-[var(--accent)] rounded-full transition-all duration-500"
                    style={{ width: `${ratingData.progressPercent || 0}%` }}
                  />
                </div>
                <span className="text-xs font-mono tabular-nums text-[var(--text-muted)] shrink-0">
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
          className="min-h-[44px] px-4 py-2 rounded-[var(--r-md)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-sm font-semibold flex items-center gap-1.5 shadow-[var(--shadow-sm)] transition-colors self-start sm:self-center shrink-0"
        >
          <GitBranch className="w-4 h-4 shrink-0" />
          <span>Skill tree &amp; ladders</span>
          <ChevronRight className="w-4 h-4 shrink-0" />
        </button>
      </div>

      {/* Full 7-pattern strip only when not in compact mode */}
      {!compact && patterns.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 pt-3 border-t border-[var(--border-subtle)]">
          {patterns.map((p) => (
            <div
              key={p.patternId}
              className="p-2.5 rounded-[var(--r-md)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-1"
            >
              <div className="flex items-start justify-between gap-1 text-xs font-medium text-[var(--text-muted)]">
                <span className="break-words leading-snug">{p.name}</span>
                <span className="text-[var(--accent-text)] font-mono tabular-nums font-semibold shrink-0">
                  L{p.currentLevel}/{p.maxLevel}
                </span>
              </div>
              <div className="text-xs font-semibold text-[var(--text-primary)] flex items-start gap-1">
                <Flame className="w-3.5 h-3.5 text-[var(--accent)] shrink-0 mt-0.5" />
                <span className="break-words leading-snug">{p.exerciseName}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default BodyForgeLevelBar;
