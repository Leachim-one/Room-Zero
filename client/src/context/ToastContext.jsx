import React, { createContext, useContext, useState, useCallback, useMemo } from 'react';
import { CheckCircle2, AlertTriangle, AlertCircle, Info, X } from 'lucide-react';

const ToastContext = createContext(null);

export const ToastProvider = ({ children }) => {
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    ({ type = 'info', title, message, duration = 3500 }) => {
      const id = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
      const newToast = { id, type, title, message };

      setToasts((prev) => [...prev.slice(-4), newToast]); // keep at most 5

      if (duration > 0) {
        setTimeout(() => {
          removeToast(id);
        }, duration);
      }

      return id;
    },
    [removeToast]
  );

  const toast = useMemo(
    () => ({
      success: (message, title = 'Success') => addToast({ type: 'success', title, message }),
      error: (message, title = 'Error') => addToast({ type: 'error', title, message }),
      warning: (message, title = 'Warning') => addToast({ type: 'warning', title, message }),
      info: (message, title = 'Information') => addToast({ type: 'info', title, message }),
    }),
    [addToast]
  );

  const getToastStyles = (type) => {
    switch (type) {
      case 'success':
        return {
          border: 'border-emerald-500/40 bg-white dark:bg-slate-900 text-emerald-800 dark:text-emerald-300',
          icon: <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />,
        };
      case 'error':
        return {
          border: 'border-rose-500/40 bg-white dark:bg-slate-900 text-rose-800 dark:text-rose-300',
          icon: <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />,
        };
      case 'warning':
        return {
          border: 'border-amber-500/40 bg-white dark:bg-slate-900 text-amber-800 dark:text-amber-300',
          icon: <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />,
        };
      default:
        return {
          border: 'border-sky-500/40 bg-white dark:bg-slate-900 text-sky-800 dark:text-sky-300',
          icon: <Info className="w-4 h-4 text-sky-500 shrink-0" />,
        };
    }
  };

  return (
    <ToastContext.Provider value={toast}>
      {children}
      {/* Toast Render Portal / Container */}
      <div
        aria-live="polite"
        className="fixed bottom-20 sm:bottom-6 right-4 sm:right-6 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none"
      >
        {toasts.map((t) => {
          const { border, icon } = getToastStyles(t.type);
          return (
            <div
              key={t.id}
              className={`p-3.5 rounded-xl border shadow-lg pointer-events-auto flex items-start gap-3 animate-fade-in font-mono text-xs ${border}`}
            >
              <div className="mt-0.5">{icon}</div>
              <div className="flex-1">
                {t.title && (
                  <h5 className="font-bold uppercase tracking-wider text-[11px] mb-0.5">
                    {t.title}
                  </h5>
                )}
                <p className="text-slate-600 dark:text-slate-300 text-[11px] leading-relaxed">
                  {t.message}
                </p>
              </div>
              <button
                type="button"
                onClick={() => removeToast(t.id)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 rounded"
                aria-label="Dismiss notification"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};

export const useToast = () => {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
};

export default ToastProvider;
