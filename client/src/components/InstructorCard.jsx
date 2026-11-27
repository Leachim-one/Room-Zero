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
        className={`p-4 rounded-[12px] border transition-colors ${cardTokenClasses} ${className}`}
      >
        <div className="flex items-center gap-2 mb-1.5 text-xs font-semibold">
          <IconComponent
            className={`w-4 h-4 shrink-0 ${
              isMentor ? 'text-[var(--info)]' : 'text-[var(--accent)]'
            }`}
          />
          <span className={headerTextClasses}>{displayTitle}</span>
        </div>
        <p className={`text-xs sm:text-sm text-[var(--text-primary)] leading-relaxed ${fontClass}`}>
          {quote ? (quote.startsWith('"') ? quote : `"${quote}"`) : '—'}
        </p>
      </div>
    );
  }

  // Variant: Compact (used in Drills & Writing debriefs)
  if (variant === 'compact') {
    return (
      <div
        className={`p-4 rounded-[12px] border space-y-2.5 transition-colors ${cardTokenClasses} ${className}`}
      >
        <div className="flex items-center gap-2.5">
          <div className={`w-7 h-7 rounded-[8px] ${iconBgClasses} flex items-center justify-center shrink-0`}>
            <IconComponent className="w-4 h-4" />
          </div>
          <span className={`font-display text-sm font-semibold ${headerTextClasses}`}>
            {displayTitle}
          </span>
        </div>
        <p className={`text-sm text-[var(--text-primary)] leading-relaxed border-l-2 ${quoteBorderClasses} pl-3.5 py-0.5 ${fontClass}`}>
          {quote ? (quote.startsWith('"') ? quote : `"${quote}"`) : '—'}
        </p>
      </div>
    );
  }

  // Variant: Full (Dashboard cards)
  return (
    <div
      data-testid={isMentor ? 'mentor-card' : 'drill-instructor-card'}
      className={`rounded-[14px] border p-5 relative overflow-hidden flex flex-col justify-between transition-colors shadow-[var(--shadow-sm)] ${cardTokenClasses} ${className}`}
    >
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2.5">
            <div className={`w-9 h-9 rounded-[10px] ${iconBgClasses} flex items-center justify-center shrink-0`}>
              <IconComponent className="w-4 h-4" />
            </div>
            <div>
              <h3 className={`font-display text-base font-semibold ${headerTextClasses}`}>
                {displayTitle}
              </h3>
              {displaySubtitle && (
                <span className={`text-xs block ${subtitleClasses}`}>
                  {displaySubtitle}
                </span>
              )}
            </div>
          </div>

          <span
            className={`px-2.5 py-0.5 rounded-[6px] border text-xs font-medium ${
              isFallback
                ? 'bg-[var(--warning-soft)] border-[var(--border-subtle)] text-[var(--warning)]'
                : 'bg-[var(--success-soft)] border-[var(--border-subtle)] text-[var(--success)]'
            }`}
          >
            {isFallback ? 'Offline rule' : 'Live coach'}
          </span>
        </div>

        <p className={`text-sm text-[var(--text-primary)] leading-relaxed border-l-2 ${quoteBorderClasses} pl-3.5 py-1 my-2 ${fontClass}`}>
          {quote ? (quote.startsWith('"') ? quote : `"${quote}"`) : '—'}
        </p>

        {isFallback && fallbackReason && (
          <div className="mt-2.5 p-2.5 rounded-[8px] bg-[var(--warning-soft)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]">
            <span className="font-semibold">Diagnostics:</span> {fallbackReason}
          </div>
        )}
      </div>

      <span className={`text-xs text-[var(--text-tertiary)] pt-2.5 mt-2 block border-t ${footerBorderClasses}`}>
        Source: {model || 'room-zero-engine'}
      </span>
    </div>
  );
};

export default InstructorCard;
