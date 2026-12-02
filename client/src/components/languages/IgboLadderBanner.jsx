import React from 'react';
import { Lock, CheckCircle2, Sparkles } from 'lucide-react';

/**
 * Displays the 5-stage graded Igbo difficulty ladder (Words -> Phrases -> Sentences -> Dialogues -> Stories)
 * with current level, unlock requirements, and what's next.
 */
export default function IgboLadderBanner({ ladder, activeLevel, onSelectLevel }) {
  if (!ladder || !Array.isArray(ladder.levels)) return null;

  return (
    <div
      data-testid="igbo-ladder-banner"
      className="p-4 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wide text-[var(--accent)] flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            Graded Mastery Ladder · Current Level: L{ladder.currentLevel} ({ladder.currentLevelTitle})
          </span>
          {ladder.whatsNext?.summary && (
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              <strong>Next:</strong> {ladder.whatsNext.summary}
            </p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {ladder.levels.map((lvl) => {
          const isSelected = Number(activeLevel) === Number(lvl.level);
          const locked = !lvl.unlocked;
          return (
            <button
              key={lvl.level}
              type="button"
              data-testid={`igbo-ladder-level-${lvl.level}`}
              disabled={locked}
              title={locked ? `Locked: ${lvl.unlockRuleText}` : `${lvl.title} — ${lvl.subtitle}`}
              onClick={() => !locked && onSelectLevel(lvl.level)}
              className={`min-h-[58px] p-2.5 rounded-[12px] border text-left transition-colors flex flex-col justify-between ${
                isSelected
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                  : locked
                  ? 'border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-tertiary)] opacity-70 cursor-not-allowed'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
              }`}
            >
              <div className="flex items-center justify-between gap-1 w-full">
                <span className="font-mono text-xs font-bold">L{lvl.level}</span>
                {locked ? (
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                ) : lvl.completedCount >= (lvl.requiredCount || 1) ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[var(--success)] shrink-0" />
                ) : (
                  <span className="text-[10px] font-mono text-[var(--text-muted)]">
                    {lvl.itemCount} items
                  </span>
                )}
              </div>
              <div className="mt-1">
                <div className="text-xs font-semibold truncate">{lvl.title}</div>
                <div className="text-[10px] text-[var(--text-muted)] truncate">
                  {locked ? lvl.unlockRuleText : `${lvl.completedCount} done`}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
