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
        <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
          <Palette size={13} className="text-sky-500" />
          Board Theme
        </span>
        <span
          data-testid="active-board-theme-name"
          className="text-[11px] font-mono font-bold text-sky-600 dark:text-sky-400"
        >
          {active.name}
        </span>
      </div>

      <div
        className={`grid gap-1.5 ${
          compact ? 'grid-cols-4 sm:grid-cols-6' : 'grid-cols-4 sm:grid-cols-6'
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
              className={`group relative flex flex-col items-center gap-1 p-1.5 rounded-xl border text-center transition-all ${
                isSelected
                  ? 'border-sky-500 bg-sky-500/10 ring-1 ring-sky-500/40 shadow-xs'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 hover:border-slate-400 dark:hover:border-slate-600'
              }`}
            >
              {/* 2x2 mini square preview */}
              <div
                className="relative w-8 h-8 rounded-md overflow-hidden grid grid-cols-2 grid-rows-2 border shadow-2xs shrink-0"
                style={{ borderColor: theme.border }}
              >
                <span style={{ backgroundColor: theme.lightSquare }} />
                <span style={{ backgroundColor: theme.darkSquare }} />
                <span style={{ backgroundColor: theme.darkSquare }} />
                <span style={{ backgroundColor: theme.lightSquare }} />
                {isSelected && (
                  <span className="absolute inset-0 flex items-center justify-center bg-slate-950/25">
                    <span className="w-4 h-4 rounded-full bg-sky-500 text-white flex items-center justify-center shadow">
                      <Check size={10} strokeWidth={3} />
                    </span>
                  </span>
                )}
              </div>
              <span className="w-full truncate text-[9px] font-mono font-semibold text-slate-700 dark:text-slate-300">
                {theme.name.split(' ')[0]}
              </span>
            </button>
          );
        })}
      </div>

      {typeof onToggleApplyToLearn === 'function' && (
        <label className="flex items-center gap-2 text-[11px] font-mono text-slate-500 dark:text-slate-400 cursor-pointer pt-0.5">
          <input
            type="checkbox"
            data-testid="apply-theme-to-learn-toggle"
            checked={Boolean(applyToLearn)}
            onChange={(e) => onToggleApplyToLearn(e.target.checked)}
            className="rounded text-sky-600 focus:ring-sky-500"
          />
          <span>Apply board theme to Learn lessons too (default keeps Slate Blue)</span>
        </label>
      )}
    </div>
  );
}
