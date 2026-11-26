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
          border: 'border-[var(--success-border)] bg-[var(--bg-surface)] text-[var(--text-primary)]',
          titleColor: 'text-[var(--success-text)]',
          icon: <CheckCircle2 className="w-4 h-4 text-[var(--success)] shrink-0" strokeWidth={1.75} />,
        };
      case 'error':
        return {
          border: 'border-[var(--danger-border)] bg-[var(--bg-surface)] text-[var(--text-primary)]',
          titleColor: 'text-[var(--danger-text)]',
          icon: <AlertCircle className="w-4 h-4 text-[var(--danger)] shrink-0" strokeWidth={1.75} />,
        };
      case 'warning':
        return {
          border: 'border-[var(--warning-border)] bg-[var(--bg-surface)] text-[var(--text-primary)]',
          titleColor: 'text-[var(--warning-text)]',
          icon: <AlertTriangle className="w-4 h-4 text-[var(--warning)] shrink-0" strokeWidth={1.75} />,
        };
      default:
        return {
          border: 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)]',
          titleColor: 'text-[var(--info-text)]',
          icon: <Info className="w-4 h-4 text-[var(--info)] shrink-0" strokeWidth={1.75} />,
        };
    }
  };

  return (
    <ToastContext.Provider value={toast}>
      {children}
      {/* Toast Render Portal / Container */}
      <div
        aria-live="polite"
        className="fixed bottom-[calc(var(--bottom-nav-h)+var(--safe-bottom)+12px)] md:bottom-6 right-4 sm:right-6 left-4 sm:left-auto z-[70] flex flex-col gap-2 sm:max-w-sm pointer-events-none"
      >
        {toasts.map((t) => {
          const { border, titleColor, icon } = getToastStyles(t.type);
          return (
            <div
              key={t.id}
              className={`p-3.5 rounded-[14px] border pointer-events-auto flex items-start gap-3 font-sans text-sm ${border}`}
              style={{ boxShadow: 'var(--shadow-md)' }}
            >
              <div className="mt-0.5">{icon}</div>
              <div className="flex-1 min-w-0">
                {t.title && (
                  <h5 className={`font-semibold text-sm leading-snug mb-0.5 ${titleColor}`}>
                    {t.title}
                  </h5>
                )}
                <p className="text-[var(--text-secondary)] text-xs leading-relaxed">
                  {t.message}
                </p>
              </div>
              <button
                type="button"
                onClick={() => removeToast(t.id)}
                className="min-w-[44px] min-h-[44px] -my-2 -mr-2 inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] rounded-[10px] cursor-pointer shrink-0"
                aria-label="Dismiss notification"
              >
                <X className="w-4 h-4" strokeWidth={1.75} />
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
