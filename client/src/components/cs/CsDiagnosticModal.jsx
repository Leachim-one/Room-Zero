import React, { useEffect, useState } from 'react';
import { X, CheckCircle2, HelpCircle } from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';

export default function CsDiagnosticModal({
  isOpen = false,
  onClose,
  onCompleted,
  onSkipped,
}) {
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  const [questions, setQuestions] = useState([]);
  const [note, setNote] = useState('');
  const [answers, setAnswers] = useState({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setLoading(true);
    setAnswers({});
    api
      .get('/cs-mentor/diagnostic')
      .then((res) => {
        if (!active) return;
        setQuestions(res.data?.data?.questions || []);
        setNote(res.data?.data?.note || '');
      })
      .catch((err) => {
        if (active) toast.error(err.message || 'Could not load placement check');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, toast]);

  if (!isOpen) return null;

  const answeredCount = Object.keys(answers).length;

  const handleSelect = (qId, idx) => {
    setAnswers((prev) => ({ ...prev, [qId]: idx }));
  };

  const handleSkip = async () => {
    try {
      setSubmitting(true);
      await api.post('/cs-mentor/diagnostic/skip');
      toast.info('Starting right at Stage 1: JavaScript Variables.');
      onSkipped?.();
      onClose?.();
    } catch (err) {
      toast.error(err.message || 'Could not skip placement check');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      const res = await api.post('/cs-mentor/diagnostic/submit', { answers });
      const data = res.data?.data;
      toast.success(
        `Placement complete (${data?.summary?.scorePct ?? 0}%) — starting at ${data?.recommendedStageId || 's1_js_vars'}`
      );
      onCompleted?.(data);
      onClose?.();
    } catch (err) {
      toast.error(err.message || 'Could not submit placement answers');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-3"
      role="dialog"
      aria-modal="true"
      aria-label="Optional JavaScript placement check"
      data-testid="cs-diagnostic-modal"
    >
      <div className="w-full max-w-lg max-h-[88dvh] bg-white dark:bg-[#0c1220] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2 min-w-0">
            <HelpCircle className="w-4 h-4 text-sky-500 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                Optional JavaScript Placement Check
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {answeredCount} of {questions.length} answered · Absolute beginners should skip to Stage 1
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close placement check"
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 text-xs">
          {note && (
            <div className="p-3 rounded-xl bg-sky-500/10 border border-sky-500/20 text-sky-900 dark:text-sky-200 leading-relaxed">
              {note}
            </div>
          )}

          {loading ? (
            <div className="py-10 text-center text-slate-500 dark:text-slate-400">
              Loading placement questions...
            </div>
          ) : (
            <div className="space-y-4">
              {questions.map((q, qIdx) => (
                <div
                  key={q.id}
                  data-testid={`diag-q-${q.id}`}
                  className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    <span>Question {qIdx + 1}</span>
                    <span className="uppercase">{q.stageId.replace('_', ' · ')}</span>
                  </div>
                  <p className="text-xs sm:text-sm font-medium text-slate-900 dark:text-slate-100 leading-relaxed">
                    {q.prompt}
                  </p>
                  <div className="space-y-1.5">
                    {(q.options || []).map((opt, optIdx) => {
                      const selected = answers[q.id] === optIdx;
                      return (
                        <button
                          key={optIdx}
                          type="button"
                          data-testid={`diag-opt-${q.id}-${optIdx}`}
                          onClick={() => handleSelect(q.id, optIdx)}
                          className={`w-full text-left px-3 py-2 rounded-lg border flex items-center gap-2 transition-colors min-h-[38px] ${
                            selected
                              ? 'border-sky-500 bg-sky-500/15 text-slate-900 dark:text-white font-medium'
                              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/60 text-slate-700 dark:text-slate-300 hover:border-slate-300'
                          }`}
                        >
                          <CheckCircle2
                            className={`w-3.5 h-3.5 shrink-0 ${
                              selected ? 'text-sky-500' : 'text-slate-300 dark:text-slate-700'
                            }`}
                          />
                          <span className="break-words min-w-0">{opt}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              disabled={submitting}
              data-testid="diag-skip-btn"
              onClick={handleSkip}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium"
            >
              Skip — Start at JS Variables
            </button>
            <button
              type="submit"
              disabled={submitting || loading}
              data-testid="diag-submit-btn"
              className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-semibold"
            >
              {submitting ? 'Checking...' : 'Submit Placement Check'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
