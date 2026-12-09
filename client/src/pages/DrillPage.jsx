import React, { useState, useEffect, useRef, useMemo } from 'react';
import api from '../api/axios';
import { useToast } from '../context/ToastContext';
import { DrillSkeleton } from '../components/Skeleton';
import { InstructorCard } from '../components/InstructorCard';
import TimePressureChip from '../components/TimePressureChip';
import { Tabs } from '../components/ui';
import { InSessionLayout, AnswerPad } from '../components/mobile';
import {
  Flame,
  Zap,
  Timer,
  CheckCircle2,
  XCircle,
  ArrowRight,
  RotateCcw,
  Play,
  TrendingUp,
  TrendingDown,
  AlertCircle,
  Brain,
  Cpu,
} from 'lucide-react';

export const DrillPage = () => {
  const toast = useToast();
  const [activeTrack, setActiveTrack] = useState('maths'); // 'maths' | 'working_memory' | 'logic' | 'processing_speed'
  const [memoryVisible, setMemoryVisible] = useState(false);
  const memoryTimerRef = useRef(null);
  const [systemState, setSystemState] = useState(null);
  const [session, setSession] = useState(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [inputValue, setInputValue] = useState('');
  const [userAnswers, setUserAnswers] = useState([]);
  const [isDrillActive, setIsDrillActive] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [useSystemKeyboard, setUseSystemKeyboard] = useState(false);

  // Per-question timer state
  const [timeRemainingMs, setTimeRemainingMs] = useState(0);
  const questionStartTimeRef = useRef(null);
  const inputRef = useRef(null);
  const timerIntervalRef = useRef(null);

  const handleCancelDrill = () => {
    if (!isDrillActive) return;
    if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    setIsDrillActive(false);
    setUserAnswers([]);
    setCurrentIdx(0);
    setInputValue('');
    toast.info('Crucible drill session aborted.');
  };

  useEffect(() => {
    const handleGlobalKey = (e) => {
      if (e.key === 'Escape') {
        if (isDrillActive) {
          e.preventDefault();
          handleCancelDrill();
        }
      }
    };
    window.addEventListener('keydown', handleGlobalKey);
    return () => window.removeEventListener('keydown', handleGlobalKey);
  }, [isDrillActive]);

  // Fetch user state to check unlocked tracks
  const fetchState = async () => {
    try {
      const res = await api.get('/state');
      if (res.data?.data?.state) {
        setSystemState(res.data.data.state);
      }
    } catch (err) {
      console.warn('Failed to load state for drills:', err);
    }
  };

  useEffect(() => {
    fetchState();
  }, []);

  // Initialize cognitive drill session from server
  const initDrill = async (track = activeTrack) => {
    try {
      setError(null);
      setResult(null);
      setUserAnswers([]);
      setCurrentIdx(0);
      setInputValue('');
      setIsDrillActive(false);

      const res = await api.post(`/drills/${track}/start`);
      setSession(res.data.data);
    } catch (err) {
      setError(err.message || `Failed to start ${track} drill.`);
    }
  };

  useEffect(() => {
    initDrill(activeTrack, 'word');
  }, [activeTrack]);

  // When question advances: reset timer, focus input, and flash Working Memory sequence if applicable
  useEffect(() => {
    if (!isDrillActive || !session || !session.questions[currentIdx]) return;

    const currentQuestion = session.questions[currentIdx];
    const limitMs = currentQuestion.questionTimeLimitMs;
    setTimeRemainingMs(limitMs);
    questionStartTimeRef.current = Date.now();

    if (memoryTimerRef.current) clearTimeout(memoryTimerRef.current);
    if (currentQuestion.displayMode === 'working_memory' && currentQuestion.flashSequence) {
      setMemoryVisible(true);
      memoryTimerRef.current = setTimeout(() => {
        setMemoryVisible(false);
        inputRef.current?.focus();
      }, currentQuestion.flashDurationMs || 2000);
    } else {
      setMemoryVisible(false);
      setTimeout(() => {
        inputRef.current?.focus();
      }, 50);
    }

    if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);

    timerIntervalRef.current = setInterval(() => {
      const elapsed = Date.now() - questionStartTimeRef.current;
      const remaining = Math.max(0, limitMs - elapsed);
      setTimeRemainingMs(remaining);

      if (remaining <= 0) {
        clearInterval(timerIntervalRef.current);
        handleAnswerSubmit(true);
      }
    }, 40);

    return () => {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
      if (memoryTimerRef.current) clearTimeout(memoryTimerRef.current);
    };
  }, [isDrillActive, currentIdx, session, activeTrack]);

  const handleStartDrill = () => {
    setIsDrillActive(true);
    setCurrentIdx(0);
    setUserAnswers([]);
    setInputValue('');
    setUseSystemKeyboard(false);
  };

  const handleAnswerSubmit = (forcedTimeout = false, overrideVal = undefined) => {
    if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);

    const now = Date.now();
    const currentQ = session.questions[currentIdx];
    const clientElapsedMs = questionStartTimeRef.current
      ? Math.min(currentQ.questionTimeLimitMs, now - questionStartTimeRef.current)
      : currentQ.questionTimeLimitMs;

    const rawVal = overrideVal !== undefined ? String(overrideVal) : inputValue;
    // Automatically normalize curly apostrophes before sending
    const normalizedInput = rawVal
      .replace(/[\u2018\u2019\u201A\u201B\u2032\u2035]/g, "'")
      .trim();

    const answerPayload = {
      id: currentQ.id,
      answer: forcedTimeout && normalizedInput === '' ? null : normalizedInput,
      clientElapsedMs,
    };

    const nextAnswers = [...userAnswers, answerPayload];
    setUserAnswers(nextAnswers);
    setInputValue('');
    setUseSystemKeyboard(false);

    if (currentIdx + 1 < session.questions.length) {
      setCurrentIdx((prev) => prev + 1);
    } else {
      finalizeDrill(nextAnswers);
    }
  };

  const finalizeDrill = async (finalAnswers) => {
    setIsDrillActive(false);
    setIsSubmitting(true);
    try {
      const res = await api.post(`/drills/${activeTrack}/submit`, {
        sessionId: session.sessionId,
        answers: finalAnswers,
      });
      setResult(res.data.data);
    } catch (err) {
      setError(err.message || 'Drill submission failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAnswerSubmit(false);
    }
  };

  const insertAccent = (char) => {
    setInputValue((prev) => prev + char);
    inputRef.current?.focus();
  };

  const getOutcomeBadge = (outcome) => {
    switch (outcome) {
      case 'up':
        return {
          label: 'Level up — faster pace unlocked',
          color: 'border-[var(--success-border)] bg-[var(--success-tint)] text-[var(--success-text)]',
          icon: <TrendingUp className="w-5 h-5 text-[var(--success)] shrink-0" />,
        };
      case 'hold-tight':
        return {
          label: 'Steady — tighter clock next round',
          color: 'border-[var(--info-border)] bg-[var(--info-tint)] text-[var(--info-text)]',
          icon: <Zap className="w-5 h-5 text-[var(--info)] shrink-0" />,
        };
      case 'down':
        return {
          label: 'Step down — eased pace for accuracy',
          color: 'border-[var(--danger-border)] bg-[var(--danger-tint)] text-[var(--danger-text)]',
          icon: <TrendingDown className="w-5 h-5 text-[var(--danger)] shrink-0" />,
        };
      default:
        return {
          label: 'Steady — holding current pace',
          color: 'border-[var(--warning-border)] bg-[var(--warning-tint)] text-[var(--warning-text)]',
          icon: <RotateCcw className="w-5 h-5 text-[var(--warning)] shrink-0" />,
        };
    }
  };

  const activeQuestion = isDrillActive && session?.questions ? session.questions[currentIdx] : null;
  const activePromptLower = String(activeQuestion?.prompt || '').toLowerCase();
  const activePadMode = useMemo(() => {
    if (!activeQuestion) return 'numeric';
    if (activePromptLower.includes('y or n') || activePromptLower.includes('y/n')) return 'yn';
    if (activePromptLower.includes('l or r') || activePromptLower.includes('l/r')) return 'lr';
    if (
      activeTrack === 'logic' &&
      !/^\s*-?\d+(\.\d+)?\s*$/.test(String(activeQuestion.expectedAnswer ?? '')) &&
      (activePromptLower.includes('cipher') ||
        activePromptLower.includes('letter') ||
        activePromptLower.includes('word') ||
        activePromptLower.includes('shift') ||
        activePromptLower.includes('next letter'))
    ) {
      return 'text';
    }
    return 'numeric';
  }, [activeQuestion, activeTrack, activePromptLower]);

  if (!session && !error) {
    return <DrillSkeleton />;
  }

  const drillTrackTabs = [
    { id: 'maths', label: 'Mental Maths', icon: Flame, testId: 'drill-tab-maths' },
    { id: 'working_memory', label: 'Working Memory', icon: Brain, testId: 'drill-tab-memory' },
    { id: 'logic', label: 'Logic', icon: Cpu, testId: 'drill-tab-logic' },
    { id: 'processing_speed', label: 'Processing Speed', icon: Zap, testId: 'drill-tab-speed' },
  ];

  return (
    <div data-testid="drill-page" className="max-w-3xl w-full min-w-0 mx-auto space-y-6 animate-fadeIn">
      {/* Cognitive Track Selector Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
        <div className="min-w-0 flex-1">
          <Tabs
            items={drillTrackTabs}
            activeId={activeTrack}
            onChange={(nextTrack) => {
              if (!isDrillActive) setActiveTrack(nextTrack);
            }}
            ariaLabel="Cognitive drill tracks"
            overflowSheetTitle="Cognitive Drill Tracks"
            moreTestId="drill-tabs-more-btn"
          />
        </div>

        {session && (
          <div className="flex flex-wrap items-center gap-2.5 text-sm shrink-0">
            <div className="min-h-[40px] px-3 py-1.5 rounded-[var(--r-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center gap-1.5">
              <span className="text-xs text-[var(--text-muted)]">Level</span>
              <span className="font-mono tabular-nums font-bold text-[var(--accent-text)]">
                {session.level}
              </span>
            </div>
            <TimePressureChip
              pressurePct={session.timePressurePct}
              testId="drill-pressure-chip"
            />
          </div>
        )}
      </div>

      {/* General Error Alert */}
      {error && !session && (
        <div className="p-6 rounded-[var(--r-lg)] border border-[var(--danger-border)] bg-[var(--danger-tint)] text-[var(--danger-text)] text-sm">
          <div className="flex items-center gap-2 mb-2 font-semibold">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>Could not load drill</span>
          </div>
          <p className="mb-4 text-[var(--text-primary)]">{error}</p>
          <button
            type="button"
            onClick={() => initDrill(activeTrack)}
            className="min-h-[44px] px-4 py-2 rounded-[var(--r-md)] bg-[var(--danger)] text-[var(--accent-fg)] font-semibold text-sm hover:opacity-90 transition-opacity"
          >
            Try again
          </button>
        </div>
      )}

      {/* STATE 1: PRE-DRILL BRIEFING */}
      {!isDrillActive && !result && session && (
        <div className="rounded-[var(--r-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-8 shadow-[var(--shadow-sm)] space-y-6 text-center">
          <div className="w-12 h-12 rounded-[var(--r-lg)] bg-[var(--accent-tint)] text-[var(--accent-text)] border border-[var(--accent-border)] flex items-center justify-center mx-auto">
            {activeTrack === 'working_memory' ? (
              <Brain className="w-6 h-6" />
            ) : activeTrack === 'logic' ? (
              <Cpu className="w-6 h-6" />
            ) : activeTrack === 'processing_speed' ? (
              <Zap className="w-6 h-6" />
            ) : (
              <Flame className="w-6 h-6" />
            )}
          </div>

          <div className="space-y-2">
            <h1 className="text-xl sm:text-2xl font-bold font-display text-[var(--text-primary)]">
              {activeTrack === 'working_memory'
                ? `Working Memory Span — Level ${session.level}`
                : activeTrack === 'logic'
                ? `Logic & Pattern Induction — Level ${session.level}`
                : activeTrack === 'processing_speed'
                ? `Processing Speed — Level ${session.level}`
                : `Mental Arithmetic — Level ${session.level}`}
            </h1>
            <p className="text-sm text-[var(--text-secondary)] max-w-md mx-auto leading-relaxed">
              {activeTrack === 'working_memory'
                ? '10 memory sequences flashed briefly before hiding. Recall forward, reverse, or edge-digit sums under time pressure.'
                : activeTrack === 'logic'
                ? '10 pattern induction and deductive logic problems generated server-side. Deduce sequences, cipher shifts, and orderings.'
                : activeTrack === 'processing_speed'
                ? '10 rapid visual discrimination, threshold scan, and quick product inequality checks for neural agility.'
                : '10 rapid calculations generated on the server. Fast, accurate answers increase time pressure; mistakes ease it.'}
            </p>
          </div>

          <div className="grid grid-cols-1 min-[360px]:grid-cols-3 gap-3 max-w-md mx-auto py-1">
            <div className="p-3.5 rounded-[var(--r-md)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
              <span className="text-xs text-[var(--text-muted)] block">Questions</span>
              <span className="font-mono tabular-nums font-bold text-lg text-[var(--text-primary)] mt-0.5 block">
                {session.questions.length}
              </span>
              <span className="text-xs text-[var(--text-secondary)] block">in set</span>
            </div>

            <div className="p-3.5 rounded-[var(--r-md)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
              <span className="text-xs text-[var(--text-muted)] block">Target pace</span>
              <span className="font-mono tabular-nums font-bold text-lg text-[var(--success-text)] mt-0.5 block">
                {session.targetAvgSeconds}s
              </span>
              <span className="text-xs text-[var(--text-secondary)] block">60% of limit</span>
            </div>

            <div className="p-3.5 rounded-[var(--r-md)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
              <span className="text-xs text-[var(--text-muted)] block">Level-up goal</span>
              <span className="font-mono tabular-nums font-bold text-lg text-[var(--accent-text)] mt-0.5 block">
                ≥ 90%
              </span>
              <span className="text-xs text-[var(--text-secondary)] block">accuracy</span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleStartDrill}
            className="w-full max-w-sm mx-auto min-h-[48px] py-3 px-6 rounded-[var(--r-md)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] font-semibold text-sm transition-colors flex items-center justify-center gap-2 shadow-[var(--shadow-sm)]"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>
              Start Drill<span className="sr-only"> (Engage Crucible)</span>
            </span>
          </button>
        </div>
      )}

      {/* STATE 2: ACTIVE DRILL IN PROGRESS (InSessionLayout hides bottom nav & acquires keepAwake) */}
      {isDrillActive && session && (
        <InSessionLayout
          active={isDrillActive}
          keepScreenOn={true}
          confirmExitMessage="Cancel this active drill session? Progress on the current set will be cleared."
          onConfirmExit={handleCancelDrill}
          header={(
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
              <span>Drill In Progress</span>
            </div>
          )}
        >
          <div
            data-testid="drill-active-card"
            className="rounded-[var(--r-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-8 shadow-[var(--shadow-sm)] space-y-3 sm:space-y-6"
          >
            {/* Top Telemetry */}
            <div className="flex items-center justify-between text-sm">
              <span className="text-[var(--text-secondary)]">
                Question{' '}
                <strong className="text-[var(--text-primary)] font-mono tabular-nums">
                  {currentIdx + 1}
                </strong>{' '}
                of{' '}
                <span className="font-mono tabular-nums">{session.questions.length}</span>
              </span>

              <div
                data-testid="drill-active-timer"
                className="flex items-center gap-1.5 font-mono tabular-nums font-bold text-[var(--accent-text)]"
              >
                <Timer className="w-4 h-4" />
                <span>{(timeRemainingMs / 1000).toFixed(1)}s</span>
              </div>
            </div>

            {/* Countdown Progress Bar */}
            <div className="w-full h-2 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
              <div
                className={`h-full transition-all duration-100 ease-linear ${
                  timeRemainingMs < 2000
                    ? 'bg-[var(--danger)]'
                    : timeRemainingMs < 4000
                    ? 'bg-[var(--warning)]'
                    : 'bg-[var(--success)]'
                }`}
                style={{
                  width: `${Math.min(
                    100,
                    Math.max(0, (timeRemainingMs / session.questions[currentIdx].questionTimeLimitMs) * 100)
                  )}%`,
                }}
              />
            </div>

            {/* Working Memory Flash Prompt, Logic Sequence, Processing Speed, or Mental Maths */}
            <div className="text-center py-1 sm:py-4 space-y-2 sm:space-y-3">
              {session.questions[currentIdx].displayMode === 'working_memory' ? (
                <div className="space-y-3">
                  <div className="min-h-[60px] sm:min-h-[76px] flex items-center justify-center rounded-[var(--r-md)] border border-[var(--accent-border)] bg-[var(--accent-tint)] px-4 py-3 max-w-md mx-auto">
                    {memoryVisible ? (
                      <span className="text-2xl sm:text-4xl font-mono tabular-nums font-bold tracking-[0.28em] text-[var(--accent-text)]">
                        {session.questions[currentIdx].flashSequence}
                      </span>
                    ) : (
                      <span className="text-xs font-medium text-[var(--text-secondary)]">
                        Sequence hidden — recall from memory
                      </span>
                    )}
                  </div>
                  <p className="text-sm sm:text-base font-semibold text-[var(--text-primary)] max-w-md mx-auto">
                    {session.questions[currentIdx].prompt}
                  </p>
                </div>
              ) : (
                <div
                  data-testid="drill-active-prompt"
                  className="text-xl sm:text-4xl font-bold font-mono tabular-nums tracking-wide select-none text-[var(--text-primary)] max-w-2xl mx-auto leading-snug break-words"
                >
                  {session.questions[currentIdx].prompt}
                </div>
              )}
            </div>

            {/* Input & Adaptive Mobile AnswerPad */}
            <div className="max-w-md mx-auto space-y-3">
              <input
                ref={inputRef}
                type="text"
                data-testid="drill-answer-input"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={handleKeyDown}
                readOnly={!useSystemKeyboard && activePadMode !== 'text'}
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                placeholder={
                  activeTrack === 'working_memory'
                    ? 'Recall sequence...'
                    : activeTrack === 'logic'
                    ? 'Answer...'
                    : activeTrack === 'processing_speed'
                    ? 'Y / N, L / R, or number'
                    : 'Your answer...'
                }
                autoFocus={useSystemKeyboard || activePadMode === 'text'}
                className="w-full min-h-[48px] text-center px-4 py-2.5 text-xl font-bold font-mono rounded-[var(--r-md)] border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
              />

              {activePadMode !== 'text' && !useSystemKeyboard && (
                <AnswerPad
                  mode={activePadMode}
                  value={inputValue}
                  onChange={setInputValue}
                  onSubmit={(directVal) => handleAnswerSubmit(false, directVal)}
                  onToggleKeyboard={() => {
                    setUseSystemKeyboard(true);
                    setTimeout(() => inputRef.current?.focus(), 60);
                  }}
                />
              )}

              {(useSystemKeyboard || activePadMode === 'text') && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    data-testid="drill-text-submit-btn"
                    onClick={() => handleAnswerSubmit(false)}
                    className="flex-1 min-h-[48px] rounded-[var(--r-md)] bg-[var(--accent)] text-[var(--accent-ink)] font-semibold text-sm"
                  >
                    Submit Answer
                  </button>
                  {activePadMode !== 'text' && (
                    <button
                      type="button"
                      onClick={() => setUseSystemKeyboard(false)}
                      className="min-h-[48px] px-3 rounded-[var(--r-md)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)]"
                    >
                      Pad
                    </button>
                  )}
                </div>
              )}

              {/* Keyboard Shortcuts Footer (desktop/hardware keyboard only on hints) */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
                <div className="hidden md:flex items-center gap-3">
                  <span className="flex items-center gap-1.5">
                    <kbd className="px-2 py-0.5 rounded bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] font-mono font-semibold text-xs">
                      Enter ↵
                    </kbd>
                    <span>Submit</span>
                  </span>
                  <span className="flex items-center gap-1.5">
                    <kbd className="px-2 py-0.5 rounded bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] font-mono font-semibold text-xs">
                      Esc
                    </kbd>
                    <span>Stop</span>
                  </span>
                </div>
                <button
                  type="button"
                  data-testid="drill-cancel-btn"
                  onClick={handleCancelDrill}
                  className="min-h-[48px] px-3 ml-auto rounded-[var(--r-md)] text-[var(--danger-text)] hover:bg-[var(--danger-tint)] font-semibold text-xs transition-colors"
                >
                  Cancel Drill
                </button>
              </div>
            </div>
          </div>
        </InSessionLayout>
      )}

      {/* STATE 3: SUBMISSION IN FLIGHT */}
      {isSubmitting && (
        <div className="min-h-[40dvh] flex flex-col items-center justify-center gap-3">
          <div className="w-8 h-8 border-2 border-[var(--border-strong)] border-t-[var(--accent)] rounded-full animate-spin" />
          <span className="text-sm font-medium text-[var(--text-secondary)]">
            Scoring your answers...
          </span>
        </div>
      )}

      {/* STATE 4: POST-DRILL RESULTS & BREAKDOWN */}
      {result && (
        <div className="space-y-6">
          {/* Outcome Header Banner */}
          <div
            className={`p-5 rounded-[var(--r-lg)] border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
              getOutcomeBadge(result.outcome).color
            }`}
          >
            <div className="flex items-center gap-3">
              {getOutcomeBadge(result.outcome).icon}
              <div>
                <span className="text-xs font-medium block opacity-85">
                  Session result
                </span>
                <span className="text-base font-bold font-display">
                  {getOutcomeBadge(result.outcome).label}
                </span>
              </div>
            </div>

            <TimePressureChip
              pressurePct={result.timePressurePct}
              variant="compact"
              testId="drill-result-pressure-chip"
            />
          </div>

          {/* Performance Metrics Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-4 rounded-[var(--r-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <span className="text-xs text-[var(--text-muted)] block">Accuracy</span>
              <span className="text-xl font-bold font-mono tabular-nums text-[var(--text-primary)] mt-1 block">
                {result.correctCount} / {result.totalQuestions}
              </span>
              <span className="text-xs text-[var(--text-secondary)] font-mono tabular-nums">
                {Math.round(result.accuracy * 100)}%
              </span>
            </div>

            <div className="p-4 rounded-[var(--r-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <span className="text-xs text-[var(--text-muted)] block">Avg response</span>
              <span className="text-xl font-bold font-mono tabular-nums text-[var(--text-primary)] mt-1 block">
                {result.avgSeconds}s
              </span>
              <span className="text-xs text-[var(--text-secondary)] font-mono tabular-nums">
                Target: {result.targetSeconds}s
              </span>
            </div>

            <div className="p-4 rounded-[var(--r-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <span className="text-xs text-[var(--text-muted)] block">Track level</span>
              <span className="text-xl font-bold font-mono tabular-nums text-[var(--text-primary)] mt-1 block">
                {result.previousLevel} → {result.newLevel}
              </span>
              <span className="text-xs text-[var(--text-secondary)]">
                {result.newLevel > result.previousLevel ? 'Level up' : 'Steady'}
              </span>
            </div>

            <div className="p-4 rounded-[var(--r-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <span className="text-xs text-[var(--text-muted)] block">Pace multiplier</span>
              <span className="text-xl font-bold font-mono tabular-nums text-[var(--text-primary)] mt-1 block">
                {result.newTimeScale}
              </span>
              <span className="text-xs text-[var(--text-secondary)] font-mono tabular-nums">
                Prev: {result.previousTimeScale}
              </span>
            </div>
          </div>

          {/* Instructor Debrief */}
          {result.instructors && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <InstructorCard
                type="mentor"
                variant="compact"
                title="Mentor review"
                quote={result.instructors.mentor}
              />
              <InstructorCard
                type="drill"
                variant="compact"
                title="Coach review"
                quote={result.instructors.drill}
              />
            </div>
          )}

          {/* Breakdown Table */}
          <div className="rounded-[var(--r-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 shadow-[var(--shadow-sm)] space-y-4">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Question breakdown
            </h2>

            <div className="space-y-2.5">
              {result.breakdown.map((item, idx) => (
                <div
                  key={item.id}
                  className={`p-3.5 rounded-[var(--r-md)] border text-sm flex flex-col gap-2 ${
                    item.isCorrect
                      ? 'border-[var(--success-border)] bg-[var(--success-tint)]'
                      : 'border-[var(--danger-border)] bg-[var(--danger-tint)]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {item.isCorrect ? (
                        <CheckCircle2 className="w-4 h-4 text-[var(--success)] shrink-0" />
                      ) : (
                        <XCircle className="w-4 h-4 text-[var(--danger)] shrink-0" />
                      )}
                      <span className="font-semibold text-[var(--text-primary)] font-mono tabular-nums">
                        #{idx + 1}: {item.prompt}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums">
                      <div>
                        <span className="text-[var(--text-muted)]">You: </span>
                        <span
                          className={
                            item.isCorrect
                              ? 'text-[var(--success-text)] font-semibold'
                              : 'text-[var(--danger-text)] font-bold'
                          }
                        >
                          {item.submittedAnswer ?? 'Timeout'}
                        </span>
                      </div>

                      {!item.isCorrect && (
                        <div>
                          <span className="text-[var(--text-muted)]">Answer: </span>
                          <span className="text-[var(--text-primary)] font-bold">
                            {item.expectedAnswer}
                          </span>
                        </div>
                      )}

                      <div className="text-[var(--text-muted)]">
                        {(item.clientElapsedMs / 1000).toFixed(1)}s
                      </div>
                    </div>
                  </div>

                  {!item.isCorrect && item.why && (
                    <div className="pt-2 border-t border-[var(--danger-border)] text-xs text-[var(--danger-text)] flex items-start gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                      <span>
                        <strong className="font-semibold">Note:</strong> {item.why}
                      </span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Next Drill Action */}
          <div className="flex justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={() => initDrill(activeTrack)}
              className="min-h-[44px] py-2.5 px-5 rounded-[var(--r-md)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] font-semibold text-sm transition-colors flex items-center gap-2 shadow-[var(--shadow-sm)]"
            >
              <span>Start next set</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
