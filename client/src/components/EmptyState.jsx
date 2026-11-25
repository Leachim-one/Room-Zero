import React from 'react';
import { Inbox, AlertCircle, RefreshCw, ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';

export const EmptyState = ({
  icon: Icon = Inbox,
  title = 'Nothing Here Yet',
  description = 'Once you start a session or log your first entry, your real progress will show up here.',
  actionText,
  onAction,
  actionLink,
}) => {
  return (
    <div className="p-8 sm:p-10 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0e1524] shadow-card text-center max-w-md mx-auto my-8 space-y-4 animate-fade-in">
      <div className="w-12 h-12 rounded-2xl bg-orange-500/10 text-orange-600 dark:text-orange-400 flex items-center justify-center mx-auto">
        <Icon className="w-6 h-6" />
      </div>

      <div className="space-y-1.5">
        <h3 className="text-base font-bold tracking-tight text-slate-900 dark:text-white font-display">
          {title}
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed font-sans">
          {description}
        </p>
      </div>

      {(actionText && onAction) && (
        <button
          type="button"
          onClick={onAction}
          className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold tracking-wide transition-all inline-flex items-center gap-2 shadow-sm"
        >
          {actionText}
        </button>
      )}

      {(actionText && actionLink) && (
        <Link
          to={actionLink}
          className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold tracking-wide transition-all inline-flex items-center gap-2 shadow-sm"
        >
          {actionText}
        </Link>
      )}
    </div>
  );
};

export const ErrorState = ({
  title = "Couldn't Load This Right Now",
  error = 'Something paused cleanly on the server. Give it another quick try.',
  onRetry,
}) => {
  return (
    <div className="p-8 rounded-2xl border border-rose-500/30 bg-rose-500/5 text-center max-w-md mx-auto my-8 space-y-4 animate-fade-in">
      <div className="w-12 h-12 rounded-2xl bg-rose-500/10 text-rose-500 flex items-center justify-center mx-auto">
        <AlertCircle className="w-6 h-6" />
      </div>

      <div className="space-y-1.5">
        <h3 className="text-base font-bold tracking-tight text-rose-700 dark:text-rose-400 font-display">
          {title}
        </h3>
        <p className="text-xs text-rose-600/80 dark:text-rose-300/80 leading-relaxed font-sans">
          {typeof error === 'string' ? error : error?.message || 'Unable to connect cleanly.'}
        </p>
      </div>

      <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="w-full sm:w-auto px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-mono text-xs font-bold uppercase tracking-wider transition-all inline-flex items-center justify-center gap-2 shadow-sm"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Try Again</span>
          </button>
        )}

        <Link
          to="/"
          className="w-full sm:w-auto px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono text-xs font-bold uppercase tracking-wider transition-all inline-flex items-center justify-center gap-2"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Dashboard</span>
        </Link>
      </div>
    </div>
  );
};
