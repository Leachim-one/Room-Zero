import React from 'react';
import { Palette, Check } from 'lucide-react';
import { CHESS_BOARD_THEMES, getBoardTheme } from '../../config/chessBoardThemes.js';

/**
 * Reusable Board Theme Swatch Picker for Play Setup & In-Game Settings Modal.
 */
export default function BoardThemePicker({
  selectedThemeId,
  onSelectTheme,
  applyToLearn = false,
  onToggleApplyToLearn,
  compact = false,
}) {
  const active = getBoardTheme(selectedThemeId);

  return (
    <div data-testid="board-theme-picker" className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
          <Palette size={14} className="text-[var(--accent)] shrink-0" />
          Board Theme
        </span>
        <span
          data-testid="active-board-theme-name"
          className="text-xs font-semibold text-[var(--accent)]"
        >
          {active.name}
        </span>
      </div>

      <div
        className={`grid gap-2 ${
          compact ? 'grid-cols-3 sm:grid-cols-6' : 'grid-cols-3 sm:grid-cols-6'
        }`}
      >
        {CHESS_BOARD_THEMES.map((theme) => {
          const isSelected = theme.id === active.id;
          return (
            <button
              key={theme.id}
              type="button"
              data-testid={`board-theme-${theme.id}`}
              aria-pressed={isSelected}
              title={`${theme.name} (${theme.badge})`}
              onClick={() => onSelectTheme?.(theme.id)}
              className={`group relative min-h-[44px] flex flex-col items-center justify-center gap-1.5 p-2 rounded-xl border text-center transition-colors ${
                isSelected
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] ring-1 ring-[var(--focus-ring)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--border-default)]'
              }`}
            >
              {/* 2x2 mini square preview */}
              <div
                className="relative w-8 h-8 rounded-md overflow-hidden grid grid-cols-2 grid-rows-2 border shrink-0"
                style={{ borderColor: theme.border }}
              >
                <span style={{ backgroundColor: theme.lightSquare }} />
                <span style={{ backgroundColor: theme.darkSquare }} />
                <span style={{ backgroundColor: theme.darkSquare }} />
                <span style={{ backgroundColor: theme.lightSquare }} />
                {isSelected && (
                  <span className="absolute inset-0 flex items-center justify-center bg-black/30">
                    <span className="w-4 h-4 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] flex items-center justify-center">
                      <Check size={10} strokeWidth={3} />
                    </span>
                  </span>
                )}
              </div>
              <span className="w-full truncate text-xs font-medium text-[var(--text-secondary)]">
                {theme.name.split(' ')[0]}
              </span>
            </button>
          );
        })}
      </div>

      {typeof onToggleApplyToLearn === 'function' && (
        <label className="min-h-[44px] flex items-center gap-2.5 text-xs text-[var(--text-secondary)] cursor-pointer pt-0.5">
          <input
            type="checkbox"
            data-testid="apply-theme-to-learn-toggle"
            checked={Boolean(applyToLearn)}
            onChange={(e) => onToggleApplyToLearn(e.target.checked)}
            className="w-4 h-4 rounded accent-[var(--accent)]"
          />
          <span>Apply board theme to Learn lessons too (default keeps Slate Blue)</span>
        </label>
      )}
    </div>
  );
}
