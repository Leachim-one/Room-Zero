import React, { useEffect, useState } from 'react';
import {
  X,
  ClipboardCheck,
  Play,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RefreshCw,
  ShieldCheck,
  ArrowRight,
} from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import { runCodeInSandbox } from '../../utils/csSandboxRunner';

const TYPE_LABELS = {
  mcq: 'Multiple Choice',
  predict_output: 'Predict Output',
  fix_bug: 'Fix the Bug',
  short_explanation: 'Explain in Your Words',
  coding: 'Write Small Code',
};

function renderInlineCodeText(text) {
  const parts = String(text || '').split(/(`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
      return (
        <code
          key={idx}
          className="px-1 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 font-mono text-[0.9em]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export default function CsStageTestModal({
  isOpen,
  stageId,
  onClose,
  onPassed,
  onFailedRevision,
  onOpenRevisions,
}) {
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [gateError, setGateError] = useState(null);
  const [attempt, setAttempt] = useState(null);
  const [answers, setAnswers] = useState({});
  const [sandboxOutputs, setSandboxOutputs] = useState({});
  const [runningQId, setRunningQId] = useState(null);
  const [gradedResult, setGradedResult] = useState(null);

  useEffect(() => {
    if (!isOpen || !stageId) return undefined;
    let active = true;
    setLoading(true);
    setAttempt(null);
    setGateError(null);
    setGradedResult(null);
    setSandboxOutputs({});

    api
      .post('/cs-mentor/tests/start', { stageId })
      .then((res) => {
        if (!active) return;
        const att = res.data?.data?.attempt || null;
        setAttempt(att);
        const initAnswers = {};
        for (const q of att?.questions || []) {
          initAnswers[q.qId] = q.starterCode || '';
        }
        setAnswers(initAnswers);
      })
      .catch((err) => {
        if (!active) return;
        const details =
          err?.response?.data?.details ||
          err?.response?.data?.errors?.[0] ||
          err?.details ||
          {};
        setGateError({
          message: err?.message || 'Could not start stage test yet.',
          blockedByRevision: Boolean(details.blockedByRevision),
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, stageId]);

  if (!isOpen) return null;

  const handleRunPublicSandbox = async (q) => {
    try {
      setRunningQId(q.qId);
      const code = String(answers[q.qId] ?? q.starterCode ?? '');
      const report = await runCodeInSandbox({
        code,
        functionName: q.functionName,
        testCases: q.publicTestCases || [],
        timeoutMs: 2000,
      });
      setSandboxOutputs((prev) => ({ ...prev, [q.qId]: report }));
    } catch (err) {
      toast.error(err?.message || 'Could not run sandbox test');
    } finally {
      setRunningQId(null);
    }
  };

  const handleSubmitTest = async () => {
    if (!attempt || submitting) return;
    try {
      setSubmitting(true);
      const finalAnswers = [];

      for (const q of attempt.questions || []) {
        const val = answers[q.qId];
        if (q.type === 'fix_bug' || q.type === 'coding') {
          const allCases = [
            ...(q.publicTestCases || []),
            ...(q.sandboxHiddenCases || []),
          ];
          const code = String(val ?? '');
          const sandboxReport = await runCodeInSandbox({
            code,
            functionName: q.functionName,
            testCases: allCases,
            timeoutMs: 2000,
          });
          setSandboxOutputs((prev) => ({ ...prev, [q.qId]: sandboxReport }));
          finalAnswers.push({
            qId: q.qId,
            response: code,
            sandboxReport,
          });
        } else {
          finalAnswers.push({
            qId: q.qId,
            response: val ?? '',
          });
        }
      }

      const res = await api.post(`/cs-mentor/tests/${attempt._id}/submit`, {
        answers: finalAnswers,
      });
      const data = res.data?.data || null;
      setGradedResult(data);
      if (data?.attempt) setAttempt(data.attempt);

      if (data?.passed) {
        toast.success(`Passed ${attempt.stageTitle} with ${data.scorePct}%!`);
        onPassed?.(data);
      } else {
        toast.info(`Scored ${data?.scorePct ?? 0}% — revision tasks added for missed concepts.`);
        onFailedRevision?.(data);
      }
    } catch (err) {
      toast.error(err?.message || 'Could not submit stage test');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      data-testid="cs-stage-test-modal"
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4 overflow-x-hidden"
    >
      <div className="w-full max-w-2xl max-h-[92dvh] rounded-[14px] border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-[var(--shadow-lg)] flex flex-col overflow-hidden text-sm">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <ClipboardCheck className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <div className="min-w-0">
              <div className="font-display font-semibold text-base text-[var(--text-primary)] truncate">
                {attempt?.stageTitle || 'Stage Check'}
              </div>
              <div className="text-xs text-[var(--text-secondary)] flex flex-wrap items-center gap-2">
                {attempt && (
                  <>
                    <span className="tabular-nums">Attempt #{attempt.attemptNumber}</span>
                    <span className="tabular-nums">· Pass mark: {attempt.passMarkPct ?? 75}%</span>
                    <span className="inline-flex items-center gap-1 text-[var(--success)] font-medium">
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" /> Isolated Browser Sandbox
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close stage test"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] shrink-0 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {loading ? (
            <div className="py-12 text-center text-sm text-[var(--text-secondary)]">
              Preparing your non-repeating stage questions...
            </div>
          ) : gateError ? (
            <div
              data-testid="stage-test-gate-error"
              className="p-4 rounded-[12px] border border-[var(--border-default)] bg-[var(--warning-soft)] space-y-2.5 text-xs sm:text-sm"
            >
              <div className="font-semibold text-[var(--warning)] flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>Complete Revision Before Retest</span>
              </div>
              <p className="text-[var(--text-primary)] leading-relaxed">{gateError.message}</p>
              <button
                type="button"
                onClick={() => {
                  onOpenRevisions?.();
                  onClose();
                }}
                className="min-h-[44px] px-4 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-xs font-semibold transition-colors"
              >
                Go Back to Revision Tasks
              </button>
            </div>
          ) : attempt ? (
            <>
              {gradedResult && (
                <div
                  data-testid="stage-test-result"
                  className={`p-4 rounded-[12px] border space-y-2 ${
                    gradedResult.passed
                      ? 'border-[var(--success-border)] bg-[var(--success-soft)]'
                      : 'border-[var(--warning-border)] bg-[var(--warning-soft)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="font-display font-semibold text-base text-[var(--text-primary)] flex items-center gap-2">
                      {gradedResult.passed ? (
                        <CheckCircle2 className="w-5 h-5 text-[var(--success)] shrink-0" />
                      ) : (
                        <RefreshCw className="w-5 h-5 text-[var(--warning)] shrink-0" />
                      )}
                      <span className="tabular-nums">
                        {gradedResult.passed
                          ? `Stage Passed — ${gradedResult.scorePct}%`
                          : `Revision Needed — ${gradedResult.scorePct}% (need ${gradedResult.passMarkPct}%)`}
                      </span>
                    </div>
                  </div>
                  {gradedResult.passed ? (
                    <p className="text-xs sm:text-sm text-[var(--success)]">
                      {gradedResult.unlockedNextStage
                        ? `Next stage unlocked: ${gradedResult.unlockedNextStage.title}`
                        : 'Stage passed and recorded cleanly.'}
                    </p>
                  ) : (
                    <p className="text-xs sm:text-sm text-[var(--text-primary)]">
                      We logged this attempt cleanly and created{' '}
                      <strong>{gradedResult.revisionTasks?.length || 1} revision task(s)</strong> on missed concepts. Complete them on your Roadmap to unlock a fresh, non-repeating retest.
                    </p>
                  )}
                </div>
              )}

              {(attempt.questions || []).map((q, idx) => {
                const sbReport = sandboxOutputs[q.qId];
                const gradedAns = gradedResult?.attempt?.answers?.find((a) => a.qId === q.qId);
                return (
                  <div
                    key={q.qId}
                    data-testid={`test-q-${q.qId}`}
                    className="p-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-mono text-xs font-semibold text-[var(--accent)]">
                        Q{idx + 1} · {TYPE_LABELS[q.type] || q.type}
                      </span>
                      <span className="text-xs font-mono tabular-nums text-[var(--text-tertiary)]">
                        {gradedAns
                          ? `${gradedAns.earnedPoints}/${gradedAns.maxPoints} pts`
                          : `${q.maxPoints || 20} pts`}
                      </span>
                    </div>

                    <p className="text-sm font-medium text-[var(--text-primary)] leading-relaxed">
                      {renderInlineCodeText(q.prompt)}
                    </p>

                    {q.codeSnippet && (
                      <pre className="p-3 rounded-[10px] bg-[#141210] border border-[var(--border-subtle)] text-[#F4F1EA] font-mono text-xs overflow-x-auto leading-relaxed">
                        {q.codeSnippet}
                      </pre>
                    )}

                    {/* MCQ */}
                    {q.type === 'mcq' && (
                      <div className="space-y-2">
                        {(q.choices || []).map((choice, cIdx) => {
                          const selected = String(answers[q.qId]) === String(cIdx);
                          return (
                            <button
                              key={cIdx}
                              type="button"
                              disabled={Boolean(gradedResult)}
                              data-testid={`test-mcq-${q.qId}-${cIdx}`}
                              onClick={() => setAnswers((prev) => ({ ...prev, [q.qId]: cIdx }))}
                              className={`w-full min-h-[44px] text-left px-3.5 py-2 rounded-[10px] border text-xs sm:text-sm transition-colors ${
                                selected
                                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)] font-semibold'
                                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                              }`}
                            >
                              {choice}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Predict Output */}
                    {q.type === 'predict_output' && (
                      <input
                        type="text"
                        disabled={Boolean(gradedResult)}
                        data-testid={`test-predict-${q.qId}`}
                        value={answers[q.qId] ?? ''}
                        onChange={(e) => setAnswers((prev) => ({ ...prev, [q.qId]: e.target.value }))}
                        placeholder="Type the exact output..."
                        className="w-full min-h-[44px] px-3.5 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] font-mono text-base text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:border-[var(--accent)]"
                      />
                    )}

                    {/* Fix Bug & Coding Challenge (Opaque Sandbox) */}
                    {(q.type === 'fix_bug' || q.type === 'coding') && (
                      <div className="space-y-2.5">
                        <textarea
                          rows={5}
                          disabled={Boolean(gradedResult)}
                          data-testid={`test-code-${q.qId}`}
                          value={answers[q.qId] ?? ''}
                          onChange={(e) => setAnswers((prev) => ({ ...prev, [q.qId]: e.target.value }))}
                          className="w-full p-3 rounded-[10px] border border-[var(--border-default)] bg-[#141210] text-[#F4F1EA] font-mono text-base leading-relaxed focus:outline-none focus:border-[var(--accent)]"
                        />
                        {q.publicTestCases?.length > 0 && (
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs text-[var(--text-secondary)]">
                              Public checks: {q.publicTestCases.map((tc) => tc.label).join(' · ')}
                            </span>
                            {!gradedResult && (
                              <button
                                type="button"
                                disabled={runningQId === q.qId}
                                data-testid={`test-run-sandbox-${q.qId}`}
                                onClick={() => handleRunPublicSandbox(q)}
                                className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)] text-[var(--text-primary)] text-xs font-semibold transition-colors"
                              >
                                <Play className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                                {runningQId === q.qId ? 'Running...' : 'Run in Sandbox'}
                              </button>
                            )}
                          </div>
                        )}
                        {sbReport && (
                          <div
                            data-testid={`test-sandbox-output-${q.qId}`}
                            className={`p-3 rounded-[10px] border text-xs space-y-1.5 ${
                              sbReport.timedOut || sbReport.error
                                ? 'border-[var(--danger-border)] bg-[var(--danger-soft)] text-[var(--danger)]'
                                : sbReport.passedCount === sbReport.totalCount
                                ? 'border-[var(--success-border)] bg-[var(--success-soft)] text-[var(--success)]'
                                : 'border-[var(--warning-border)] bg-[var(--warning-soft)] text-[var(--warning)]'
                            }`}
                          >
                            <div className="font-semibold">
                              {sbReport.error
                                ? sbReport.error
                                : `Sandbox checks passed: ${sbReport.passedCount}/${sbReport.totalCount}`}
                            </div>
                            {Array.isArray(sbReport.results) &&
                              sbReport.results.map((r, rIdx) => (
                                <div key={rIdx} className="font-mono text-xs leading-relaxed">
                                  {r.passed ? 'PASS' : 'FAIL'} · {r.label} (got {JSON.stringify(r.actual)}, expected {JSON.stringify(r.expected)})
                                </div>
                              ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Short Explanation */}
                    {q.type === 'short_explanation' && (
                      <div className="space-y-2">
                        <textarea
                          rows={3}
                          disabled={Boolean(gradedResult)}
                          data-testid={`test-explain-${q.qId}`}
                          value={answers[q.qId] ?? ''}
                          onChange={(e) => setAnswers((prev) => ({ ...prev, [q.qId]: e.target.value }))}
                          placeholder="Explain simply in 2-3 sentences..."
                          className="w-full p-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-base text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:border-[var(--accent)]"
                        />
                        {q.rubricCriteria?.length > 0 && (
                          <div className="text-xs text-[var(--text-secondary)]">
                            Looked for: {q.rubricCriteria.map((c) => c.description).join(' · ')}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Graded feedback per question */}
                    {gradedAns && (
                      <div
                        className={`p-3 rounded-[10px] text-xs flex items-start gap-2 ${
                          gradedAns.deterministicPassed
                            ? 'bg-[var(--success-soft)] text-[var(--success)]'
                            : 'bg-[var(--danger-soft)] text-[var(--danger)]'
                        }`}
                      >
                        {gradedAns.deterministicPassed ? (
                          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                        ) : (
                          <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        )}
                        <span className="leading-relaxed">{gradedAns.graderReason}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </>
          ) : null}
        </div>

        {/* Footer */}
        {attempt && !gateError && (
          <div className="px-4 sm:px-5 py-3 border-t border-[var(--border-subtle)] flex items-center justify-end gap-2 shrink-0 bg-[var(--bg-inset)]">
            {!gradedResult ? (
              <button
                type="button"
                disabled={submitting}
                data-testid="stage-test-submit-btn"
                onClick={handleSubmitTest}
                className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-[var(--text-on-accent)] font-semibold text-sm transition-colors"
              >
                <ClipboardCheck className="w-4 h-4 shrink-0" />
                {submitting ? 'Running Sandbox & Grading...' : 'Submit Stage Test'}
              </button>
            ) : gradedResult.passed ? (
              <button
                type="button"
                data-testid="stage-test-done-btn"
                onClick={onClose}
                className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] font-semibold text-sm transition-colors"
              >
                <span>Continue Roadmap</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            ) : (
              <button
                type="button"
                data-testid="stage-test-goto-revisions-btn"
                onClick={() => {
                  onOpenRevisions?.();
                  onClose();
                }}
                className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] font-semibold text-sm transition-colors"
              >
                <span>Open Revision Tasks</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
