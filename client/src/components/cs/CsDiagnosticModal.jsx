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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Optional JavaScript placement check"
      data-testid="cs-diagnostic-modal"
    >
      <div className="w-full max-w-lg max-h-[88dvh] bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-[14px] shadow-[var(--shadow-lg)] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <HelpCircle className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-semibold text-[var(--text-primary)] truncate">
                Optional JavaScript Placement Check
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                {answeredCount} of {questions.length} answered · Absolute beginners should skip to Stage 1
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close placement check"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[10px] hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)] shrink-0 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 text-sm">
          {note && (
            <div className="p-3.5 rounded-[12px] bg-[var(--info-soft)] border border-[var(--border-subtle)] text-xs sm:text-sm text-[var(--text-primary)] leading-relaxed">
              {note}
            </div>
          )}

          {loading ? (
            <div className="py-10 text-center text-sm text-[var(--text-secondary)]">
              Loading placement questions...
            </div>
          ) : (
            <div className="space-y-4">
              {questions.map((q, qIdx) => (
                <div
                  key={q.id}
                  data-testid={`diag-q-${q.id}`}
                  className="p-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-mono text-[var(--text-tertiary)]">
                    <span>Question {qIdx + 1}</span>
                    <span>{q.stageId.replace('_', ' · ')}</span>
                  </div>
                  <p className="text-sm font-medium text-[var(--text-primary)] leading-relaxed">
                    {q.prompt}
                  </p>
                  <div className="space-y-2">
                    {(q.options || []).map((opt, optIdx) => {
                      const selected = answers[q.id] === optIdx;
                      return (
                        <button
                          key={optIdx}
                          type="button"
                          data-testid={`diag-opt-${q.id}-${optIdx}`}
                          onClick={() => handleSelect(q.id, optIdx)}
                          className={`w-full text-left px-3.5 py-2.5 rounded-[10px] border flex items-center gap-2.5 transition-colors min-h-[44px] text-xs sm:text-sm ${
                            selected
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)] font-semibold'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                          }`}
                        >
                          <CheckCircle2
                            className={`w-4 h-4 shrink-0 ${
                              selected ? 'text-[var(--accent)]' : 'text-[var(--text-tertiary)]'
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

          <div className="pt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)]">
            <button
              type="button"
              disabled={submitting}
              data-testid="diag-skip-btn"
              onClick={handleSkip}
              className="min-h-[44px] px-3.5 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--border-strong)] text-xs sm:text-sm font-medium transition-colors"
            >
              Skip — Start at JS Variables
            </button>
            <button
              type="submit"
              disabled={submitting || loading}
              data-testid="diag-submit-btn"
              className="min-h-[44px] px-4 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-[var(--text-on-accent)] text-xs sm:text-sm font-semibold transition-colors"
            >
              {submitting ? 'Checking...' : 'Submit Placement Check'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
