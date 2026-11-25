import React from 'react';
import { Inbox, AlertCircle, RefreshCw, ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';

export const EmptyState = ({
  icon: Icon = Inbox,
  title = 'No Records Found',
  description = 'There are no active records in this sector yet.',
  actionText,
  onAction,
  actionLink,
}) => {
  return (
    <div className="p-8 sm:p-12 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 shadow-sm text-center font-mono max-w-md mx-auto my-8 space-y-4 animate-fade-in">
      <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 flex items-center justify-center mx-auto">
        <Icon className="w-6 h-6" />
      </div>

      <div className="space-y-1">
        <h3 className="text-sm font-bold uppercase tracking-wider text-slate-900 dark:text-white">
          {title}
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          {description}
        </p>
      </div>

      {(actionText && onAction) && (
        <button
          type="button"
          onClick={onAction}
          className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-950 font-mono text-xs font-bold uppercase tracking-wider transition-all inline-flex items-center gap-2"
        >
          {actionText}
        </button>
      )}

      {(actionText && actionLink) && (
        <Link
          to={actionLink}
          className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-950 font-mono text-xs font-bold uppercase tracking-wider transition-all inline-flex items-center gap-2"
        >
          {actionText}
        </Link>
      )}
    </div>
  );
};

export const ErrorState = ({
  title = 'Encountered Telemetry Error',
  error = 'Unable to synchronize crucible state.',
  onRetry,
}) => {
  return (
    <div className="p-8 rounded-2xl border border-rose-500/30 bg-rose-500/5 text-center font-mono max-w-md mx-auto my-8 space-y-4 animate-fade-in">
      <div className="w-12 h-12 rounded-2xl bg-rose-500/10 text-rose-500 flex items-center justify-center mx-auto">
        <AlertCircle className="w-6 h-6" />
      </div>

      <div className="space-y-1">
        <h3 className="text-sm font-bold uppercase tracking-wider text-rose-700 dark:text-rose-400">
          {title}
        </h3>
        <p className="text-xs text-rose-600/80 dark:text-rose-300/80 leading-relaxed">
          {typeof error === 'string' ? error : error?.message || 'Unknown network error occurred.'}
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
