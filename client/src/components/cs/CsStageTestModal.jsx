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
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4 overflow-x-hidden"
    >
      <div className="w-full max-w-2xl max-h-[92vh] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-2xl flex flex-col overflow-hidden text-xs sm:text-sm">
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <ClipboardCheck className="w-4 h-4 text-sky-500 shrink-0" />
            <div className="min-w-0">
              <div className="font-semibold text-slate-900 dark:text-white truncate">
                {attempt?.stageTitle || 'Stage Check'}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2">
                {attempt && (
                  <>
                    <span>Attempt #{attempt.attemptNumber}</span>
                    <span>· Pass mark: {attempt.passMarkPct ?? 75}%</span>
                    <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                      <ShieldCheck className="w-3 h-3" /> Isolated Browser Sandbox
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
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {loading ? (
            <div className="py-12 text-center text-slate-500 dark:text-slate-400">
              Preparing your non-repeating stage questions...
            </div>
          ) : gateError ? (
            <div
              data-testid="stage-test-gate-error"
              className="p-4 rounded-xl border border-amber-500/35 bg-amber-500/10 space-y-2 text-xs"
            >
              <div className="font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>Complete Revision Before Retest</span>
              </div>
              <p className="text-slate-700 dark:text-slate-200">{gateError.message}</p>
              <button
                type="button"
                onClick={() => {
                  onOpenRevisions?.();
                  onClose();
                }}
                className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-medium"
              >
                Go Back to Revision Tasks
              </button>
            </div>
          ) : attempt ? (
            <>
              {gradedResult && (
                <div
                  data-testid="stage-test-result"
                  className={`p-4 rounded-xl border space-y-2 ${
                    gradedResult.passed
                      ? 'border-emerald-500/40 bg-emerald-500/10'
                      : 'border-amber-500/40 bg-amber-500/10'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                      {gradedResult.passed ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                      ) : (
                        <RefreshCw className="w-5 h-5 text-amber-500" />
                      )}
                      <span>
                        {gradedResult.passed
                          ? `Stage Passed — ${gradedResult.scorePct}%`
                          : `Revision Needed — ${gradedResult.scorePct}% (need ${gradedResult.passMarkPct}%)`}
                      </span>
                    </div>
                  </div>
                  {gradedResult.passed ? (
                    <p className="text-xs text-emerald-800 dark:text-emerald-200">
                      {gradedResult.unlockedNextStage
                        ? `Next stage unlocked: ${gradedResult.unlockedNextStage.title}`
                        : 'Stage passed and recorded cleanly.'}
                    </p>
                  ) : (
                    <p className="text-xs text-amber-900 dark:text-amber-200">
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
                    className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-mono text-[11px] font-semibold text-sky-600 dark:text-sky-400">
                        Q{idx + 1} · {TYPE_LABELS[q.type] || q.type}
                      </span>
                      <span className="text-[11px] font-mono text-slate-400">
                        {gradedAns
                          ? `${gradedAns.earnedPoints}/${gradedAns.maxPoints} pts`
                          : `${q.maxPoints || 20} pts`}
                      </span>
                    </div>

                    <p className="text-xs sm:text-sm font-medium text-slate-900 dark:text-slate-100 leading-relaxed">
                      {renderInlineCodeText(q.prompt)}
                    </p>

                    {q.codeSnippet && (
                      <pre className="p-3 rounded-lg bg-slate-950 text-slate-100 font-mono text-[11px] overflow-x-auto leading-relaxed">
                        {q.codeSnippet}
                      </pre>
                    )}

                    {/* MCQ */}
                    {q.type === 'mcq' && (
                      <div className="space-y-1.5">
                        {(q.choices || []).map((choice, cIdx) => {
                          const selected = String(answers[q.qId]) === String(cIdx);
                          return (
                            <button
                              key={cIdx}
                              type="button"
                              disabled={Boolean(gradedResult)}
                              data-testid={`test-mcq-${q.qId}-${cIdx}`}
                              onClick={() => setAnswers((prev) => ({ ...prev, [q.qId]: cIdx }))}
                              className={`w-full text-left px-3 py-2 rounded-lg border text-xs transition-colors ${
                                selected
                                  ? 'border-sky-500 bg-sky-500/10 text-sky-900 dark:text-sky-100 font-medium'
                                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/60 text-slate-700 dark:text-slate-300'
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
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs text-slate-900 dark:text-white"
                      />
                    )}

                    {/* Fix Bug & Coding Challenge (Opaque Sandbox) */}
                    {(q.type === 'fix_bug' || q.type === 'coding') && (
                      <div className="space-y-2">
                        <textarea
                          rows={5}
                          disabled={Boolean(gradedResult)}
                          data-testid={`test-code-${q.qId}`}
                          value={answers[q.qId] ?? ''}
                          onChange={(e) => setAnswers((prev) => ({ ...prev, [q.qId]: e.target.value }))}
                          className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-950 text-slate-100 font-mono text-[11px] leading-relaxed"
                        />
                        {q.publicTestCases?.length > 0 && (
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">
                              Public checks: {q.publicTestCases.map((tc) => tc.label).join(' · ')}
                            </span>
                            {!gradedResult && (
                              <button
                                type="button"
                                disabled={runningQId === q.qId}
                                data-testid={`test-run-sandbox-${q.qId}`}
                                onClick={() => handleRunPublicSandbox(q)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-[11px] font-medium"
                              >
                                <Play className="w-3 h-3" />
                                {runningQId === q.qId ? 'Running...' : 'Run in Sandbox'}
                              </button>
                            )}
                          </div>
                        )}
                        {sbReport && (
                          <div
                            data-testid={`test-sandbox-output-${q.qId}`}
                            className={`p-2.5 rounded-lg border text-[11px] space-y-1 ${
                              sbReport.timedOut || sbReport.error
                                ? 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                                : sbReport.passedCount === sbReport.totalCount
                                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                : 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                            }`}
                          >
                            <div className="font-semibold">
                              {sbReport.error
                                ? sbReport.error
                                : `Sandbox checks passed: ${sbReport.passedCount}/${sbReport.totalCount}`}
                            </div>
                            {Array.isArray(sbReport.results) &&
                              sbReport.results.map((r, rIdx) => (
                                <div key={rIdx} className="font-mono text-[10px]">
                                  {r.passed ? 'PASS' : 'FAIL'} · {r.label} (got {JSON.stringify(r.actual)}, expected {JSON.stringify(r.expected)})
                                </div>
                              ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Short Explanation */}
                    {q.type === 'short_explanation' && (
                      <div className="space-y-1.5">
                        <textarea
                          rows={3}
                          disabled={Boolean(gradedResult)}
                          data-testid={`test-explain-${q.qId}`}
                          value={answers[q.qId] ?? ''}
                          onChange={(e) => setAnswers((prev) => ({ ...prev, [q.qId]: e.target.value }))}
                          placeholder="Explain simply in 2-3 sentences..."
                          className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                        />
                        {q.rubricCriteria?.length > 0 && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            Looked for: {q.rubricCriteria.map((c) => c.description).join(' · ')}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Graded feedback per question */}
                    {gradedAns && (
                      <div
                        className={`p-2 rounded-lg text-[11px] flex items-start gap-1.5 ${
                          gradedAns.deterministicPassed
                            ? 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                            : 'bg-rose-500/10 text-rose-800 dark:text-rose-200'
                        }`}
                      >
                        {gradedAns.deterministicPassed ? (
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        )}
                        <span>{gradedAns.graderReason}</span>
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
          <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2 shrink-0 bg-slate-50/70 dark:bg-slate-950/60">
            {!gradedResult ? (
              <button
                type="button"
                disabled={submitting}
                data-testid="stage-test-submit-btn"
                onClick={handleSubmitTest}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-semibold text-xs sm:text-sm"
              >
                <ClipboardCheck className="w-4 h-4" />
                {submitting ? 'Running Sandbox & Grading...' : 'Submit Stage Test'}
              </button>
            ) : gradedResult.passed ? (
              <button
                type="button"
                data-testid="stage-test-done-btn"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs sm:text-sm"
              >
                <span>Continue Roadmap</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                data-testid="stage-test-goto-revisions-btn"
                onClick={() => {
                  onOpenRevisions?.();
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-semibold text-xs sm:text-sm"
              >
                <span>Open Revision Tasks</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
