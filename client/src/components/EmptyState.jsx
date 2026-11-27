import React from 'react';
import { Inbox, AlertCircle, RefreshCw, ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';

export const EmptyState = ({
  icon: Icon = Inbox,
  title = 'Nothing here yet',
  description = 'Once you start a session or log your first entry, your progress will appear here.',
  actionText,
  onAction,
  actionLink,
}) => {
  return (
    <div className="p-6 sm:p-8 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center max-w-md mx-auto my-6 space-y-4">
      <div className="w-11 h-11 rounded-[10px] bg-[var(--bg-elevated)] text-[var(--text-secondary)] flex items-center justify-center mx-auto border border-[var(--border-subtle)]">
        <Icon className="w-5 h-5" strokeWidth={1.75} />
      </div>

      <div className="space-y-1.5">
        <h3 className="text-base font-bold tracking-tight text-[var(--text-primary)] font-display">
          {title}
        </h3>
        <p className="text-sm text-[var(--text-secondary)] leading-relaxed font-sans">
          {description}
        </p>
      </div>

      {actionText && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="min-h-[44px] px-4 py-2.5 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          {actionText}
        </button>
      )}

      {actionText && actionLink && (
        <Link
          to={actionLink}
          className="min-h-[44px] px-4 py-2.5 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2"
        >
          {actionText}
        </Link>
      )}
    </div>
  );
};

export const ErrorState = ({
  title = "Couldn't load this right now",
  error = 'Something paused on the server. Give it another quick try.',
  onRetry,
}) => {
  return (
    <div className="p-6 sm:p-8 rounded-[14px] border border-[var(--danger-border)] bg-[var(--danger-tint)] text-center max-w-md mx-auto my-6 space-y-4">
      <div className="w-11 h-11 rounded-[10px] bg-[var(--bg-surface)] text-[var(--danger-text)] flex items-center justify-center mx-auto border border-[var(--danger-border)]">
        <AlertCircle className="w-5 h-5" strokeWidth={1.75} />
      </div>

      <div className="space-y-1.5">
        <h3 className="text-base font-bold tracking-tight text-[var(--danger-text)] font-display">
          {title}
        </h3>
        <p className="text-sm text-[var(--text-secondary)] leading-relaxed font-sans">
          {typeof error === 'string' ? error : error?.message || 'Unable to connect cleanly.'}
        </p>
      </div>

      <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5">
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="min-h-[44px] px-4 py-2.5 rounded-[10px] bg-[var(--danger)] hover:opacity-90 text-[var(--accent-fg)] text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" strokeWidth={1.75} />
            <span>Try again</span>
          </button>
        )}

        <Link
          to="/"
          className="min-h-[44px] px-4 py-2.5 rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-[var(--text-primary)] text-sm font-medium transition-colors inline-flex items-center justify-center gap-2"
        >
          <ArrowLeft className="w-4 h-4" strokeWidth={1.75} />
          <span>Back to Dashboard</span>
        </Link>
      </div>
    </div>
  );
};
