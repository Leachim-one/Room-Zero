import React from 'react';
import { AlertTriangle, RefreshCw, ArrowLeft, ShieldAlert } from 'lucide-react';

/**
 * Robust ErrorBoundary component for White Room.
 * Guarantees that no error produces a white screen.
 * Supports root/route level ('page') and per-section level ('section').
 */
export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
      errorId: null,
    };
  }

  static getDerivedStateFromError(error) {
    const errorId = `ERR-BF-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
    return { hasError: true, error, errorId };
  }

  componentDidCatch(error, errorInfo) {
    this.setState({ errorInfo });
    const name = this.props.name || this.props.title || 'Component';
    const errorId = this.state.errorId || 'UNKNOWN';
    console.error(`[White Room ErrorBoundary] [${errorId}] Error caught in "${name}":`, error, errorInfo);
    if (this.props.onError) {
      this.props.onError(error, errorInfo, errorId);
    }
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null, errorInfo: null, errorId: null });
    if (this.props.onRetry) {
      this.props.onRetry();
    }
  };

  handleBackToDashboard = () => {
    this.setState({ hasError: false, error: null, errorInfo: null, errorId: null });
    if (typeof window !== 'undefined') {
      window.location.href = '/';
    }
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    if (this.props.fallback) {
      if (typeof this.props.fallback === 'function') {
        return this.props.fallback({
          error: this.state.error,
          errorId: this.state.errorId,
          resetError: this.handleRetry,
        });
      }
      return this.props.fallback;
    }

    const { variant = 'page', title, name } = this.props;
    const displayName = title || name || 'Sector';
    const errorMessage =
      this.state.error?.message || 'An unexpected runtime anomaly interrupted this operation.';
    const errorId = this.state.errorId || 'ERR-BF-000';

    // Section-level Error Boundary fallback
    if (variant === 'section') {
      return (
        <div
          data-testid="tab-error-boundary-fallback"
          className="p-5 rounded-2xl border border-rose-500/30 bg-rose-500/5 dark:bg-rose-950/20 text-rose-700 dark:text-rose-300 font-mono text-xs space-y-3 animate-fade-in my-3"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
              <ShieldAlert className="w-4 h-4 text-rose-500 shrink-0" />
              <span>{displayName} // Tab Offline</span>
              <span className="text-[10px] px-2 py-0.5 rounded bg-rose-500/10 border border-rose-500/20 text-rose-500 font-normal">
                {errorId}
              </span>
            </div>
            <button
              type="button"
              data-testid="error-boundary-retry-btn"
              onClick={this.handleRetry}
              className="px-2.5 py-1 rounded-lg border border-rose-500/30 hover:bg-rose-500/10 text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 transition-colors active:scale-95"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Retry Tab</span>
            </button>
          </div>
          <p className="text-[11px] text-slate-600 dark:text-slate-400 font-sans leading-relaxed">
            {displayName} encountered an issue while rendering: {errorMessage}. The rest of Body Forge remains fully operational.
          </p>
        </div>
      );
    }

    // Page-level and Root Error Boundary fallback
    return (
      <div className="min-h-[50vh] flex items-center justify-center p-6 font-mono animate-fade-in">
        <div className="max-w-md w-full p-8 rounded-2xl border border-rose-500/30 bg-white dark:bg-[#0c1220] shadow-xl text-center space-y-5">
          <div className="w-14 h-14 rounded-2xl bg-rose-500/10 text-rose-500 flex items-center justify-center mx-auto border border-rose-500/20 shadow-sm">
            <AlertTriangle className="w-7 h-7" />
          </div>

          <div className="space-y-2">
            <span className="px-2 py-0.5 text-[10px] uppercase font-bold tracking-widest bg-rose-500/10 text-rose-500 rounded border border-rose-500/20">
              Crucible Anomaly Shielded
            </span>
            <h2 className="text-base font-bold text-slate-900 dark:text-white uppercase tracking-wider">
              {displayName} Encountered an Error
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-sans leading-relaxed break-words">
              {errorMessage}
            </p>
          </div>

          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={this.handleRetry}
              className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-mono text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-all active:scale-95 shadow-sm"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Try Again</span>
            </button>

            <button
              type="button"
              onClick={this.handleBackToDashboard}
              className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-all active:scale-95"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Dashboard</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;
