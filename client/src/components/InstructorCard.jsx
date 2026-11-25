import React from 'react';
import { Sparkles, Flame, MessageSquare } from 'lucide-react';

/**
 * InstructorCard — Single source of truth for The Mentor & The Drill Instructor cards.
 * Enforces unified design tokens, dark/light theme surfaces, and WCAG AA contrast.
 *
 * @param {'mentor' | 'drill'} type - The instructor persona.
 * @param {'full' | 'compact' | 'inline'} [variant='full'] - Card layout presentation.
 * @param {string} [title] - Header title.
 * @param {string} [subtitle] - Header subtitle.
 * @param {string} quote - Instructor message text.
 * @param {boolean} [isFallback] - Whether fallback rules generated this message.
 * @param {string} [fallbackReason] - Diagnostic info for fallback.
 * @param {string} [model] - Source model/engine identifier.
 * @param {'sans' | 'serif' | 'mono'} [font='sans'] - Font styling for the quote.
 * @param {string} [className] - Additional class overrides.
 */
export const InstructorCard = ({
  type = 'mentor',
  variant = 'full',
  title,
  subtitle,
  quote,
  isFallback = false,
  fallbackReason,
  model,
  font = 'sans',
  className = '',
}) => {
  const isMentor = type === 'mentor';

  const defaultTitle = isMentor ? 'The Mentor' : 'The Drill Instructor';
  const defaultSubtitle = isMentor ? 'Socratic • Supportive' : 'Blunt • Demanding';
  const displayTitle = title || defaultTitle;
  const displaySubtitle = subtitle !== undefined ? subtitle : defaultSubtitle;

  const IconComponent = isMentor ? Sparkles : Flame;

  // Design Token Class Sets
  const cardTokenClasses = isMentor
    ? 'instructor-card-mentor'
    : 'instructor-card-drill';

  const headerTextClasses = isMentor
    ? 'text-mentor-900 dark:text-mentor-100'
    : 'text-drill-900 dark:text-drill-100';

  const subtitleClasses = isMentor
    ? 'text-mentor-700/80 dark:text-mentor-300/80'
    : 'text-drill-700/80 dark:text-drill-300/80';

  const iconBgClasses = isMentor
    ? 'bg-mentor-500/10 text-mentor-600 dark:text-mentor-400'
    : 'bg-drill-500/10 text-drill-600 dark:text-drill-400';

  const quoteBorderClasses = isMentor
    ? 'border-mentor-400 dark:border-mentor-400'
    : 'border-drill-500 dark:border-drill-400';

  const footerBorderClasses = isMentor
    ? 'border-mentor-500/20'
    : 'border-drill-500/20';

  const fontClass =
    font === 'serif'
      ? 'font-serif'
      : font === 'mono'
      ? 'font-mono'
      : 'font-sans';

  // Variant: Inline (used in Chess review & Project modals)
  if (variant === 'inline') {
    return (
      <div
        className={`p-3.5 rounded-xl border transition-all ${cardTokenClasses} ${className}`}
      >
        <div className="flex items-center gap-1.5 mb-1 font-mono font-bold text-[10px] uppercase tracking-wider">
          <IconComponent className={`w-3.5 h-3.5 ${isMentor ? 'text-sky-500 dark:text-sky-400' : 'text-rose-500 dark:text-rose-400'}`} />
          <span className={headerTextClasses}>{displayTitle}</span>
        </div>
        <p className={`text-xs text-slate-800 dark:text-slate-200 leading-relaxed italic ${fontClass}`}>
          {quote ? (quote.startsWith('"') ? quote : `"${quote}"`) : '—'}
        </p>
      </div>
    );
  }

  // Variant: Compact (used in Drills & Writing debriefs)
  if (variant === 'compact') {
    return (
      <div
        className={`p-4 rounded-xl border space-y-2 transition-all ${cardTokenClasses} ${className}`}
      >
        <div className="flex items-center gap-2">
          <div className={`w-6 h-6 rounded-md ${iconBgClasses} flex items-center justify-center shrink-0`}>
            <IconComponent className="w-3.5 h-3.5" />
          </div>
          <span className={`font-mono text-xs uppercase font-bold tracking-wider ${headerTextClasses}`}>
            {displayTitle}
          </span>
        </div>
        <p className={`text-xs sm:text-sm text-slate-800 dark:text-slate-200 italic leading-relaxed border-l-2 ${quoteBorderClasses} pl-3 py-0.5 ${fontClass}`}>
          {quote ? (quote.startsWith('"') ? quote : `"${quote}"`) : '—'}
        </p>
      </div>
    );
  }

  // Variant: Full (Dashboard cards)
  return (
    <div
      data-testid={isMentor ? 'mentor-card' : 'drill-instructor-card'}
      className={`rounded-2xl border p-5 shadow-card relative overflow-hidden flex flex-col justify-between transition-all hover:shadow-elevation ${cardTokenClasses} ${className}`}
    >
      <div>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2.5">
            <div className={`w-8 h-8 rounded-lg ${iconBgClasses} flex items-center justify-center shrink-0`}>
              <IconComponent className="w-4 h-4" />
            </div>
            <div>
              <h3 className={`text-sm font-semibold uppercase tracking-wider ${headerTextClasses}`}>
                {displayTitle}
              </h3>
              {displaySubtitle && (
                <span className={`text-[11px] block ${subtitleClasses}`}>
                  {displaySubtitle}
                </span>
              )}
            </div>
          </div>

          <span
            className={`px-2 py-0.5 rounded text-[10px] uppercase font-bold tracking-wide ${
              isFallback
                ? 'bg-amber-500/15 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                : 'bg-emerald-500/15 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
            }`}
          >
            {isFallback ? 'Engine Fallback' : 'Groq AI Active'}
          </span>
        </div>

        <p className={`text-xs text-slate-800 dark:text-slate-200 italic leading-relaxed border-l-2 ${quoteBorderClasses} pl-3 py-1 my-2 ${fontClass}`}>
          {quote ? (quote.startsWith('"') ? quote : `"${quote}"`) : '—'}
        </p>

        {isFallback && fallbackReason && (
          <div className="mt-2 p-2 rounded-lg bg-amber-500/10 border border-amber-500/25 text-[10px] text-amber-900 dark:text-amber-200">
            <span className="font-bold">Diagnostics:</span> {fallbackReason}
          </div>
        )}
      </div>

      <span className={`text-[10px] text-slate-500 dark:text-slate-400 pt-2 block border-t ${footerBorderClasses}`}>
        Source: {model || 'room-zero-engine'}
      </span>
    </div>
  );
};

export default InstructorCard;
