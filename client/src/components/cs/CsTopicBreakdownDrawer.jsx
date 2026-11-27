import React, { useEffect, useState } from 'react';
import {
  X,
  BookOpen,
  CheckCircle2,
  XCircle,
  Sparkles,
  Code,
  Play,
  Lightbulb,
  AlertTriangle,
  HelpCircle,
  MessageSquare,
  RefreshCw,
} from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import { runSnippetInSandbox } from '../../utils/csSandboxRunner';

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

const DEPTH_OPTIONS = [
  { id: 'simpler', label: 'Simpler' },
  { id: 'standard', label: 'Standard' },
  { id: 'deeper', label: 'Deeper' },
];

export default function CsTopicBreakdownDrawer({
  isOpen,
  onClose,
  topicTarget,
  onGenerateProjectFromTopic,
  onQuizCompleted,
  onAskMentor,
}) {
  const toast = useToast();
  const [customQuery, setCustomQuery] = useState('');
  const [depthLevel, setDepthLevel] = useState('standard');
  const [lesson, setLesson] = useState(null);
  const [loading, setLoading] = useState(false);

  const [sandboxRuns, setSandboxRuns] = useState({});
  const [verifyingIdx, setVerifyingIdx] = useState(null);
  const [revealedHints, setRevealedHints] = useState({});

  const [selectedAnswers, setSelectedAnswers] = useState({});
  const [submittingQuiz, setSubmittingQuiz] = useState(false);
  const [quizResult, setQuizResult] = useState(null);

  const fetchLesson = async ({
    topicKey = '',
    topicTitle = '',
    stageId = '',
    depth = 'standard',
    forceRefresh = false,
  }) => {
    if (!topicKey && !topicTitle) return;
    setLoading(true);
    setSandboxRuns({});
    setRevealedHints({});
    setSelectedAnswers({});
    setQuizResult(null);
    try {
      const res = await api.post('/cs-mentor/lessons/open', {
        topicKey,
        topicTitle,
        stageId,
        depthLevel: depth,
        forceRefresh,
      });
      setLesson(res.data?.data?.lesson || null);
    } catch (err) {
      toast.error(err.message || 'Could not load plain-language lesson');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    const initDepth = topicTarget?.depthLevel || 'standard';
    setDepthLevel(initDepth);
    if (topicTarget?.topicKey || topicTarget?.topicId || topicTarget?.topicTitle || topicTarget?.title) {
      fetchLesson({
        topicKey: topicTarget.topicKey || topicTarget.topicId || '',
        topicTitle: topicTarget.topicTitle || topicTarget.title || '',
        stageId: topicTarget.stageId || '',
        depth: initDepth,
      });
    }
  }, [isOpen, topicTarget?.topicKey, topicTarget?.topicId, topicTarget?.topicTitle, topicTarget?.title]);

  if (!isOpen) return null;

  const handleDepthChange = (nextDepth) => {
    if (nextDepth === depthLevel && lesson) return;
    setDepthLevel(nextDepth);
    const activeKey = lesson?.topicKey || topicTarget?.topicKey || topicTarget?.topicId || '';
    const activeTitle = lesson?.title || topicTarget?.topicTitle || topicTarget?.title || '';
    const activeStage = lesson?.stageId || topicTarget?.stageId || '';
    fetchLesson({
      topicKey: activeKey,
      topicTitle: activeTitle,
      stageId: activeStage,
      depth: nextDepth,
    });
  };

  const handleVerifyExample = async (ex, idx) => {
    if (!lesson) return;
    setVerifyingIdx(idx);
    try {
      const runRes = await runSnippetInSandbox({ code: ex.code, timeoutMs: 2500 });
      const actualOutput = runRes.error ? `Error: ${runRes.error}` : runRes.output;
      const verifyRes = await api.post('/cs-mentor/lessons/verify-example', {
        topicKey: lesson.topicKey,
        depthLevel: lesson.depthLevel || depthLevel,
        exampleId: ex.id,
        actualOutput,
        sandboxVersion: runRes.sandboxVersion,
      });
      const vData = verifyRes.data?.data || {};
      setSandboxRuns((prev) => ({
        ...prev,
        [idx]: {
          actualOutput,
          error: runRes.error,
          timedOut: runRes.timedOut,
          matched: Boolean(vData.matched),
          verified: Boolean(vData.verified),
        },
      }));
      setLesson((prev) => {
        if (!prev) return prev;
        const nextExamples = [...(prev.codeExamples || [])];
        if (nextExamples[idx]) {
          nextExamples[idx] = {
            ...nextExamples[idx],
            verified: Boolean(vData.verified),
            sandboxVersion: vData.sandboxVersion || nextExamples[idx].sandboxVersion,
          };
        }
        return { ...prev, codeExamples: nextExamples };
      });
      if (vData.matched) {
        toast.success('Sandbox output matched expected output!');
      } else {
        toast.info('Output did not match expected output yet.');
      }
    } catch (err) {
      toast.error(err.message || 'Could not run sandbox verification');
    } finally {
      setVerifyingIdx(null);
    }
  };

  const handleSubmitQuiz = async () => {
    if (!lesson?.sections?.recapQuiz?.length) return;
    const questions = lesson.sections.recapQuiz;
    const answersPayload = questions.map((q) => ({
      qId: q.qId,
      selectedIndex: selectedAnswers[q.qId] ?? -1,
    }));
    if (answersPayload.some((a) => a.selectedIndex < 0)) {
      toast.info('Pick one answer for all 3 recap questions first.');
      return;
    }
    try {
      setSubmittingQuiz(true);
      const res = await api.post('/cs-mentor/lessons/recap-quiz', {
        topicKey: lesson.topicKey,
        depthLevel: lesson.depthLevel || depthLevel,
        answers: answersPayload,
      });
      const data = res.data?.data || null;
      setQuizResult(data);
      if (data?.passed) {
        toast.success(`Recap passed (${data.scorePct}%) — concept mastery bumped!`);
      } else {
        toast.info(`Scored ${data?.scorePct ?? 0}% — check the explanations below.`);
      }
      onQuizCompleted?.(data);
    } catch (err) {
      toast.error(err.message || 'Could not grade recap quiz');
    } finally {
      setSubmittingQuiz(false);
    }
  };

  const sections = lesson?.sections || {};
  const examples = lesson?.codeExamples || [];

  return (
    <div
      data-testid="cs-topic-breakdown-drawer"
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm overflow-x-hidden"
    >
      <div
        data-testid="cs-lesson-reader"
        className="w-full max-w-2xl bg-[var(--bg-surface)] h-full overflow-y-auto overflow-x-hidden border-l border-[var(--border-default)] shadow-[var(--shadow-lg)] flex flex-col"
      >
        {/* Top Header + Depth Switcher */}
        <div className="sticky top-0 z-10 px-4 sm:px-5 py-3.5 bg-[var(--bg-surface)] backdrop-blur-md border-b border-[var(--border-subtle)] space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[var(--accent)] text-xs font-semibold">
                <BookOpen className="w-4 h-4 shrink-0" />
                <span>Plain-Language Beginner Lesson</span>
              </div>
              <h2 className="font-display text-base sm:text-lg font-semibold text-[var(--text-primary)] leading-snug mt-0.5">
                {lesson?.title || topicTarget?.topicTitle || topicTarget?.title || 'Topic Reader'}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close lesson reader"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[10px] hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] shrink-0 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="inline-flex rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-1 gap-1">
              {DEPTH_OPTIONS.map((opt) => {
                const active = depthLevel === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`lesson-depth-${opt.id}`}
                    disabled={loading}
                    onClick={() => handleDepthChange(opt.id)}
                    className={`min-h-[38px] px-3 py-1.5 rounded-[8px] text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-[var(--accent)] text-[var(--text-on-accent)] shadow-[var(--shadow-sm)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {lesson && (
              <div className="flex items-center gap-2 flex-wrap text-xs">
                <span
                  data-testid="lesson-word-count"
                  className="px-2.5 py-0.5 rounded-[6px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] font-mono tabular-nums"
                >
                  {lesson.wordCount || 0} words
                </span>
                <span
                  data-testid="lesson-fk-grade"
                  className="px-2.5 py-0.5 rounded-[6px] bg-[var(--success-soft)] text-[var(--success)] font-mono tabular-nums font-medium"
                >
                  Grade {Number(lesson.fleschKincaidGrade || 0).toFixed(1)}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Main Scrollable Lesson Body */}
        <div className="p-4 sm:p-5 space-y-5 flex-1">
          {/* Quick Custom Lookup */}
          <div className="flex gap-2">
            <input
              type="text"
              value={customQuery}
              onChange={(e) => setCustomQuery(e.target.value)}
              placeholder="Explain any topic (e.g. Closures, Arrays, Async/Await)..."
              className="flex-1 min-w-0 min-h-[44px] px-3.5 py-2 rounded-[10px] bg-[var(--bg-inset)] border border-[var(--border-default)] text-base text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:border-[var(--accent)]"
            />
            <button
              type="button"
              onClick={() =>
                customQuery.trim() &&
                fetchLesson({
                  topicTitle: customQuery.trim(),
                  depth: depthLevel,
                })
              }
              disabled={loading || !customQuery.trim()}
              className="min-h-[44px] px-4 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-[var(--text-on-accent)] text-sm font-semibold shrink-0 transition-colors"
            >
              Explain
            </button>
          </div>

          {loading ? (
            <div className="py-12 text-center text-sm text-[var(--text-secondary)] space-y-2">
              <RefreshCw className="w-6 h-6 animate-spin mx-auto text-[var(--accent)]" />
              <p>Loading beginner-friendly lesson...</p>
            </div>
          ) : !lesson ? (
            <div className="py-10 text-center text-sm text-[var(--text-secondary)]">
              Select any topic on your Roadmap or enter a topic name above.
            </div>
          ) : (
            <div className="space-y-5">
              {/* 1. What it is */}
              <section className="rounded-[12px] bg-[var(--info-soft)] border border-[var(--border-subtle)] p-4 space-y-1.5">
                <h3 className="font-display text-sm font-semibold text-[var(--info)]">
                  1. What It Is (Plain English)
                </h3>
                <p className="text-sm leading-relaxed text-[var(--text-primary)]">
                  {renderInlineCodeText(sections.whatItIs)}
                </p>
              </section>

              {/* 2. Why it matters */}
              {sections.whyItMatters && (
                <section className="rounded-[12px] bg-[var(--bg-inset)] border border-[var(--border-subtle)] p-4 space-y-1.5">
                  <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                    2. Why It Matters in Real Apps
                  </h3>
                  <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                    {renderInlineCodeText(sections.whyItMatters)}
                  </p>
                </section>
              )}

              {/* 3. Everyday analogy */}
              {sections.analogy && (
                <section className="rounded-[12px] bg-[var(--warning-soft)] border border-[var(--border-subtle)] p-4 space-y-1.5">
                  <h3 className="font-display text-sm font-semibold text-[var(--warning)] inline-flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 shrink-0" />
                    3. Everyday Analogy
                  </h3>
                  <p className="text-sm leading-relaxed text-[var(--text-primary)]">
                    {renderInlineCodeText(sections.analogy)}
                  </p>
                </section>
              )}

              {/* 4. Step-by-step walkthrough */}
              {Array.isArray(sections.walkthroughSteps) && sections.walkthroughSteps.length > 0 && (
                <section className="space-y-2.5">
                  <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                    4. Step-by-Step Walkthrough
                  </h3>
                  <div className="space-y-2.5">
                    {sections.walkthroughSteps.map((step, i) => (
                      <div
                        key={i}
                        className="p-3.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-1"
                      >
                        <div className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
                          <span className="w-6 h-6 rounded-full bg-[var(--accent)] text-[var(--text-on-accent)] text-xs font-semibold tabular-nums flex items-center justify-center shrink-0">
                            {step.stepNumber || i + 1}
                          </span>
                          <span>{renderInlineCodeText(step.heading)}</span>
                        </div>
                        <p className="text-xs sm:text-sm leading-relaxed text-[var(--text-secondary)] pl-8">
                          {renderInlineCodeText(step.explanation)}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* 5. Verified Runnable Code Examples */}
              {examples.length > 0 && (
                <section className="space-y-3">
                  <h3 className="font-display text-sm font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                    <Code className="w-4 h-4 text-[var(--accent)] shrink-0" />
                    5. Try the Code in Sandbox
                  </h3>
                  {examples.map((ex, idx) => {
                    const runState = sandboxRuns[idx];
                    const isVerified = runState ? runState.verified : Boolean(ex.verified);
                    return (
                      <div
                        key={ex.id || idx}
                        className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-4 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-sm font-semibold text-[var(--text-primary)]">
                            {ex.title}
                          </span>
                          <span
                            data-testid={`lesson-example-verified-${idx}`}
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[6px] text-xs font-medium ${
                              isVerified
                                ? 'bg-[var(--success-soft)] text-[var(--success)]'
                                : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                            }`}
                          >
                            {isVerified ? (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> Verified
                              </>
                            ) : (
                              'Unverified'
                            )}
                          </span>
                        </div>

                        <pre className="p-3 rounded-[10px] bg-[#141210] border border-[var(--border-subtle)] text-[#F4F1EA] text-xs overflow-x-auto max-w-full font-mono leading-relaxed">
                          {ex.code}
                        </pre>

                        {Array.isArray(ex.lineByLine) && ex.lineByLine.length > 0 && (
                          <div className="space-y-1.5 text-xs sm:text-sm text-[var(--text-secondary)]">
                            <div className="font-semibold text-xs text-[var(--text-primary)]">
                              Line-by-Line Explanation
                            </div>
                            <ul className="space-y-1 pl-4 list-disc">
                              {ex.lineByLine.map((line, lIdx) => (
                                <li key={lIdx}>{renderInlineCodeText(line)}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                          <div className="p-3 rounded-[10px] bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                            <div className="text-xs text-[var(--text-tertiary)] font-semibold">
                              Expected Output
                            </div>
                            <pre className="mt-1 font-mono text-[var(--text-primary)] whitespace-pre-wrap break-words">
                              {ex.expectedOutput}
                            </pre>
                          </div>
                          <div className="p-3 rounded-[10px] bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                            <div className="text-xs text-[var(--text-tertiary)] font-semibold">
                              Sandbox Run Output
                            </div>
                            <pre
                              data-testid={`lesson-example-output-${idx}`}
                              className="mt-1 font-mono text-[var(--text-primary)] whitespace-pre-wrap break-words"
                            >
                              {runState
                                ? runState.actualOutput || '(no output)'
                                : 'Click Run & Verify to execute safely in browser sandbox'}
                            </pre>
                          </div>
                        </div>

                        <button
                          type="button"
                          data-testid={`lesson-verify-example-${idx}`}
                          disabled={verifyingIdx === idx}
                          onClick={() => handleVerifyExample(ex, idx)}
                          className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-[var(--text-on-accent)] text-xs font-semibold transition-colors"
                        >
                          <Play className="w-4 h-4 shrink-0" />
                          {verifyingIdx === idx ? 'Running Sandbox...' : 'Run & Verify in Sandbox'}
                        </button>
                      </div>
                    );
                  })}
                </section>
              )}

              {/* 6. Common Mistakes & Fixes */}
              {Array.isArray(sections.commonMistakes) && sections.commonMistakes.length > 0 && (
                <section className="space-y-2.5">
                  <h3 className="font-display text-sm font-semibold text-[var(--warning)] inline-flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    6. Common Beginner Mistakes
                  </h3>
                  <div className="space-y-2.5">
                    {sections.commonMistakes.map((m, i) => (
                      <div
                        key={i}
                        className="p-3.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--warning-soft)] text-xs sm:text-sm space-y-1.5"
                      >
                        <div className="font-semibold text-[var(--text-primary)]">
                          {renderInlineCodeText(m.mistake)}
                        </div>
                        <p className="text-[var(--text-secondary)]">
                          Why it happens: {renderInlineCodeText(m.whyItHappens)}
                        </p>
                        <p className="text-[var(--success)] font-medium">
                          Fix: {renderInlineCodeText(m.fix)}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* 7. Tiered Practice Exercises */}
              {Array.isArray(sections.exercises) && sections.exercises.length > 0 && (
                <section className="space-y-2.5">
                  <h3 className="font-display text-sm font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                    <Lightbulb className="w-4 h-4 text-[var(--accent)] shrink-0" />
                    7. Practice Exercises (Easy → Stretch)
                  </h3>
                  <div className="space-y-2.5">
                    {sections.exercises.map((ex, i) => {
                      const hintOpen = Boolean(revealedHints[i]);
                      return (
                        <div
                          key={i}
                          className="p-3.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-xs sm:text-sm space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[var(--text-primary)]">
                              {renderInlineCodeText(ex.title)}
                            </span>
                            <span className="px-2 py-0.5 rounded-[6px] text-xs capitalize font-medium bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                              {ex.difficulty || ex.level || 'practice'}
                            </span>
                          </div>
                          <p className="text-[var(--text-secondary)] leading-relaxed">
                            {renderInlineCodeText(ex.prompt)}
                          </p>
                          {ex.hint && (
                            <div>
                              <button
                                type="button"
                                onClick={() =>
                                  setRevealedHints((prev) => ({ ...prev, [i]: !prev[i] }))
                                }
                                className="min-h-[44px] px-2.5 rounded-[8px] text-xs font-semibold text-[var(--accent)] hover:underline inline-flex items-center"
                              >
                                {hintOpen ? 'Hide Hint' : 'Show Hint'}
                              </button>
                              {hintOpen && (
                                <p className="mt-1 p-3 rounded-[10px] bg-[var(--info-soft)] text-[var(--text-primary)] text-xs">
                                  {renderInlineCodeText(ex.hint)}
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* 8. Interactive 3-Question Recap Quiz */}
              {Array.isArray(sections.recapQuiz) && sections.recapQuiz.length > 0 && (
                <section
                  data-testid="lesson-recap-quiz"
                  className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <h3 className="font-display text-sm font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                      <HelpCircle className="w-4 h-4 text-[var(--accent)] shrink-0" />
                      8. 3-Question Recap Check
                    </h3>
                    <span className="text-xs text-[var(--text-secondary)]">
                      Raises concept mastery up to 65%
                    </span>
                  </div>

                  <div className="space-y-3">
                    {sections.recapQuiz.map((q, qIdx) => {
                      const picked = selectedAnswers[q.qId];
                      const graded = quizResult?.results?.[qIdx];
                      return (
                        <div
                          key={q.qId || qIdx}
                          className="p-3.5 rounded-[12px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-2.5 text-xs sm:text-sm"
                        >
                          <div className="font-semibold text-[var(--text-primary)]">
                            {qIdx + 1}. {renderInlineCodeText(q.prompt)}
                          </div>
                          <div className="space-y-2">
                            {(q.choices || []).map((choice, optIdx) => {
                              const active = picked === optIdx;
                              return (
                                <button
                                  key={optIdx}
                                  type="button"
                                  data-testid={`lesson-quiz-q-${qIdx}-opt-${optIdx}`}
                                  onClick={() =>
                                    setSelectedAnswers((prev) => ({
                                      ...prev,
                                      [q.qId]: optIdx,
                                    }))
                                  }
                                  className={`w-full min-h-[44px] text-left px-3.5 py-2 rounded-[10px] border text-xs sm:text-sm transition-colors ${
                                    active
                                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)] font-semibold'
                                      : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] hover:border-[var(--border-strong)] text-[var(--text-secondary)]'
                                  }`}
                                >
                                  {renderInlineCodeText(choice)}
                                </button>
                              );
                            })}
                          </div>
                          {graded && (
                            <div
                              className={`p-3 rounded-[10px] flex items-start gap-2 text-xs ${
                                graded.isCorrect
                                  ? 'bg-[var(--success-soft)] text-[var(--success)]'
                                  : 'bg-[var(--danger-soft)] text-[var(--danger)]'
                              }`}
                            >
                              {graded.isCorrect ? (
                                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                              ) : (
                                <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                              )}
                              <span>{renderInlineCodeText(graded.explanation)}</span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <button
                      type="button"
                      data-testid="lesson-quiz-submit"
                      disabled={submittingQuiz}
                      onClick={handleSubmitQuiz}
                      className="min-h-[44px] px-4 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-[var(--text-on-accent)] text-xs sm:text-sm font-semibold transition-colors"
                    >
                      {submittingQuiz ? 'Checking...' : 'Check Recap Answers'}
                    </button>

                    {quizResult && (
                      <div
                        data-testid="lesson-quiz-result"
                        className={`text-xs sm:text-sm font-semibold tabular-nums ${
                          quizResult.passed
                            ? 'text-[var(--success)]'
                            : 'text-[var(--warning)]'
                        }`}
                      >
                        Score: {quizResult.scorePct}% ({quizResult.correctCount}/
                        {quizResult.totalQuestions})
                        {quizResult.updatedConcepts?.[0]
                          ? ` · ${quizResult.updatedConcepts[0].conceptId}: ${quizResult.updatedConcepts[0].masteryScore}%`
                          : ''}
                      </div>
                    )}
                  </div>
                </section>
              )}

              {/* 9. Plain-English Glossary */}
              {Array.isArray(sections.glossary) && sections.glossary.length > 0 && (
                <section className="space-y-2.5">
                  <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                    9. Plain-English Mini Glossary
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {sections.glossary.map((g, i) => (
                      <div
                        key={i}
                        className="p-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-xs sm:text-sm space-y-1"
                      >
                        <div className="font-semibold text-[var(--text-primary)]">{g.term}</div>
                        <div className="text-[var(--text-secondary)] leading-relaxed">
                          {renderInlineCodeText(g.plainMeaning)}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* 10. Next Step Footer */}
              <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    if (onAskMentor) {
                      onAskMentor(
                        `Quiz me or give me one short Stage practice drill on "${lesson.title}".`
                      );
                    } else if (onGenerateProjectFromTopic) {
                      onGenerateProjectFromTopic({
                        topicId: lesson.topicKey,
                        topicTitle: lesson.title,
                      });
                    }
                  }}
                  className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-xs sm:text-sm font-semibold transition-colors"
                >
                  <MessageSquare className="w-4 h-4 shrink-0" /> Ask Mentor to Drill This
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] px-4 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-elevated)] text-[var(--text-primary)] text-xs sm:text-sm font-semibold hover:border-[var(--border-strong)] transition-colors"
                >
                  Done Reading
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
