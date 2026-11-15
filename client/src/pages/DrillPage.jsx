import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/axios';
import { useToast } from '../context/ToastContext';
import { DrillSkeleton } from '../components/Skeleton';
import { InstructorCard } from '../components/InstructorCard';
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
  Languages,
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
  };

  const handleAnswerSubmit = (forcedTimeout = false) => {
    if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);

    const now = Date.now();
    const currentQ = session.questions[currentIdx];
    const clientElapsedMs = questionStartTimeRef.current
      ? Math.min(currentQ.questionTimeLimitMs, now - questionStartTimeRef.current)
      : currentQ.questionTimeLimitMs;

    // Automatically normalize curly apostrophes before sending
    const normalizedInput = inputValue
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
    } else if (e.ctrlKey && e.code === 'Space') {
      // Shortcut Ctrl+Space to repeat pronunciation
      e.preventDefault();
      const currentQ = session?.questions[currentIdx];
      if (currentQ?.spokenWord) {
        if (activeTrack === 'french_spelling') {
          speakFrenchWord(currentQ.spokenWord);
        } else if (activeTrack === 'english_spelling') {
          speakEnglishWord(currentQ.spokenWord);
        }
      }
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
          label: 'LEVEL UP // ACCELERATED',
          color: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
          icon: <TrendingUp className="w-5 h-5 text-emerald-500" />,
        };
      case 'hold-tight':
        return {
          label: 'HOLD TIGHT // TIGHTENED TIME PRESSURE',
          color: 'border-sky-500/40 bg-sky-500/10 text-sky-600 dark:text-sky-400',
          icon: <Zap className="w-5 h-5 text-sky-500" />,
        };
      case 'down':
        return {
          label: 'LEVEL DOWN // PRESSURE EASED',
          color: 'border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400',
          icon: <TrendingDown className="w-5 h-5 text-rose-500" />,
        };
      default:
        return {
          label: 'HOLD // MARGINAL DRIFT',
          color: 'border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400',
          icon: <RotateCcw className="w-5 h-5 text-amber-500" />,
        };
    }
  };

  if (!session && !error) {
    return <DrillSkeleton />;
  }

  return (
    <div className="max-w-3xl w-full min-w-0 mx-auto space-y-8 animate-fadeIn font-mono overflow-x-hidden">
      {/* Cognitive Track Selector Tabs + Link to Languages */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isDrillActive}
            onClick={() => setActiveTrack('maths')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all flex items-center gap-2 ${
              activeTrack === 'maths'
                ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950 font-bold shadow-sm'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Flame className="w-3.5 h-3.5 text-amber-500" />
            <span>Mental Maths</span>
          </button>

          <button
            type="button"
            disabled={isDrillActive}
            onClick={() => setActiveTrack('working_memory')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all flex items-center gap-2 ${
              activeTrack === 'working_memory'
                ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950 font-bold shadow-sm'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Brain className="w-3.5 h-3.5 text-indigo-500" />
            <span>Working Memory</span>
          </button>

          <button
            type="button"
            disabled={isDrillActive}
            onClick={() => setActiveTrack('logic')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all flex items-center gap-2 ${
              activeTrack === 'logic'
                ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950 font-bold shadow-sm'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Cpu className="w-3.5 h-3.5 text-sky-500" />
            <span>Logic</span>
          </button>

          <button
            type="button"
            disabled={isDrillActive}
            onClick={() => setActiveTrack('processing_speed')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all flex items-center gap-2 ${
              activeTrack === 'processing_speed'
                ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950 font-bold shadow-sm'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Zap className="w-3.5 h-3.5 text-emerald-500" />
            <span>Processing Speed</span>
          </button>
        </div>

        {session && (
          <div className="flex items-center gap-3 text-xs">
            <div className="px-3 py-1 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220]">
              <span className="text-slate-400">Level: </span>
              <span className="font-bold text-amber-500">{session.level}</span>
            </div>
            <div className="px-3 py-1 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220]">
              <span className="text-slate-400">Pressure: </span>
              <span className="font-bold text-sky-500">{session.timePressurePct}%</span>
            </div>
          </div>
        )}
      </div>

      {/* Clear separation notice for French/English spelling */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 text-xs">
        <span className="text-slate-500">
          Drills is dedicated to non-language mental training. Looking for French or English spelling?
        </span>
        <Link
          to="/languages"
          className="inline-flex items-center gap-1.5 font-bold text-sky-600 dark:text-sky-400 hover:underline"
        >
          <Languages className="w-3.5 h-3.5" />
          <span>Go to Languages →</span>
        </Link>
      </div>

      {/* General Error Alert */}
      {error && !session && (
        <div className="p-6 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/20 text-rose-800 dark:text-rose-200 text-xs">
          <div className="flex items-center gap-2 mb-2 font-bold uppercase">
            <AlertCircle className="w-4 h-4 text-rose-500" />
            <span>Crucible Error</span>
          </div>
          <p className="mb-4">{error}</p>
          <button
            onClick={() => initDrill(activeTrack)}
            className="px-3 py-1.5 rounded bg-rose-600 text-white font-semibold text-xs uppercase"
          >
            Retry Connection
          </button>
        </div>
      )}

      {/* STATE 1: PRE-DRILL BRIEFING */}
      {!isDrillActive && !result && session && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-8 shadow-sm space-y-6 text-center">
          <div className="w-14 h-14 rounded-2xl bg-amber-500/10 text-amber-500 flex items-center justify-center mx-auto border border-amber-500/20">
            {activeTrack === 'working_memory' ? (
              <Brain className="w-7 h-7 text-indigo-500" />
            ) : activeTrack === 'logic' ? (
              <Cpu className="w-7 h-7 text-sky-500" />
            ) : activeTrack === 'processing_speed' ? (
              <Zap className="w-7 h-7 text-emerald-500" />
            ) : (
              <Flame className="w-7 h-7" />
            )}
          </div>

          <div className="space-y-2">
            <h2 className="text-xl font-bold">
              {activeTrack === 'working_memory'
                ? `Working Memory Span // Level ${session.level}`
                : activeTrack === 'logic'
                ? `Logic & Pattern Induction // Level ${session.level}`
                : activeTrack === 'processing_speed'
                ? `Processing Speed // Level ${session.level}`
                : `Mental Arithmetic // Level ${session.level}`}
            </h2>
            <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
              {activeTrack === 'working_memory'
                ? '10 memory sequences flashed briefly before hiding. Recall forward, reverse, or edge-digit sums under time pressure.'
                : activeTrack === 'logic'
                ? '10 pattern induction and deductive logic problems generated server-side. Deduce sequences, cipher shifts, and orderings.'
                : activeTrack === 'processing_speed'
                ? '10 rapid visual discrimination, threshold scan, and quick product inequality checks for neural agility.'
                : '10 rapid calculations generated on the server. Fast, accurate answers increase time pressure; mistakes ease it.'}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 max-w-md mx-auto text-xs py-2">
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800">
              <span className="text-[10px] text-slate-400 block uppercase">Queries</span>
              <span className="font-bold text-sm">{session.questions.length}</span>
              <span className="text-[10px] text-slate-400 block">challenges</span>
            </div>

            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800">
              <span className="text-[10px] text-slate-400 block uppercase">Target Pace</span>
              <span className="font-bold text-sm text-emerald-500">{session.targetAvgSeconds}s</span>
              <span className="text-[10px] text-slate-400 block">60% of limit</span>
            </div>

            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800">
              <span className="text-[10px] text-slate-400 block uppercase">Target Acc</span>
              <span className="font-bold text-sm text-sky-500">≥ 90%</span>
              <span className="text-[10px] text-slate-400 block">for level-up</span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleStartDrill}
            className="w-full max-w-sm mx-auto py-3 px-6 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950 font-bold text-xs uppercase tracking-widest hover:opacity-90 active:scale-[0.99] transition-all flex items-center justify-center gap-2 shadow-sm"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Engage Crucible [Enter]</span>
          </button>
        </div>
      )}

      {/* STATE 2: ACTIVE DRILL IN PROGRESS */}
      {isDrillActive && session && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-8 shadow-sm space-y-8">
          {/* Top Telemetry */}
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400">
              Query <strong className="text-slate-900 dark:text-white">{currentIdx + 1}</strong> of{' '}
              {session.questions.length}
            </span>

            <div className="flex items-center gap-1.5 font-bold text-amber-500">
              <Timer className="w-4 h-4" />
              <span>{(timeRemainingMs / 1000).toFixed(1)}s</span>
            </div>
          </div>

          {/* Countdown Progress Bar */}
          <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden shadow-inner">
            <div
              className={`h-full transition-all duration-100 ease-linear ${
                timeRemainingMs < 2000
                  ? 'bg-rose-500 animate-pulse'
                  : timeRemainingMs < 4000
                  ? 'bg-amber-500'
                  : 'bg-emerald-500'
              }`}
              style={{
                width: `${Math.min(
                  100,
                  Math.max(0, (timeRemainingMs / session.questions[currentIdx].questionTimeLimitMs) * 100)
                )}%`,
              }}
            ></div>
          </div>

          {/* Working Memory Flash Prompt, Logic Sequence, Processing Speed, or Mental Maths */}
          <div className="text-center py-4 space-y-3">
            {session.questions[currentIdx].displayMode === 'working_memory' ? (
              <div className="space-y-4">
                <div className="min-h-[72px] flex items-center justify-center rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-6 py-4 max-w-md mx-auto">
                  {memoryVisible ? (
                    <span className="text-3xl sm:text-4xl font-mono font-black tracking-[0.35em] text-indigo-400">
                      {session.questions[currentIdx].flashSequence}
                    </span>
                  ) : (
                    <span className="text-xs font-mono uppercase tracking-widest text-slate-400">
                      Sequence hidden — recall from working memory
                    </span>
                  )}
                </div>
                <p className="text-sm sm:text-base font-bold text-slate-700 dark:text-slate-200 max-w-md mx-auto">
                  {session.questions[currentIdx].prompt}
                </p>
              </div>
            ) : (
              <div className="text-2xl sm:text-4xl font-extrabold tracking-wide select-none text-slate-900 dark:text-white max-w-2xl mx-auto leading-snug">
                {session.questions[currentIdx].prompt}
              </div>
            )}
          </div>

          {/* Input */}
          <div className="max-w-md mx-auto space-y-3">
            <input
              ref={inputRef}
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={
                activeTrack === 'working_memory'
                  ? 'Recall sequence...'
                  : activeTrack === 'logic'
                  ? 'Next value / letter...'
                  : activeTrack === 'processing_speed'
                  ? 'Fast answer (number, Y/N, L/R)...'
                  : 'Answer...'
              }
              autoFocus
              className="w-full text-center py-3 text-2xl font-bold rounded-lg border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/80 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-slate-900 dark:focus:border-slate-100 transition-all font-mono"
            />

            {/* Keyboard Shortcuts Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-4 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-400">
              <div className="flex items-center gap-3">
                <span className="flex items-center gap-1">
                  <kbd className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-bold text-[10px]">
                    Enter ↵
                  </kbd>
                  <span>Submit</span>
                </span>
                <span className="flex items-center gap-1">
                  <kbd className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-bold text-[10px]">
                    Esc
                  </kbd>
                  <span>Abort</span>
                </span>
              </div>
              <button
                type="button"
                onClick={handleCancelDrill}
                className="text-slate-400 hover:text-rose-500 transition-colors uppercase font-bold text-[10px]"
              >
                Cancel Drill [Esc]
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STATE 3: SUBMISSION IN FLIGHT */}
      {isSubmitting && (
        <div className="min-h-[40vh] flex flex-col items-center justify-center gap-3">
          <div className="w-8 h-8 border-2 border-slate-300 dark:border-slate-700 border-t-slate-900 dark:border-t-slate-100 rounded-full animate-spin"></div>
          <span className="text-xs uppercase tracking-widest text-slate-500">
            Evaluating Neural Adaptation & Accuracy...
          </span>
        </div>
      )}

      {/* STATE 4: POST-DRILL RESULTS & BREAKDOWN */}
      {result && (
        <div className="space-y-6">
          {/* Outcome Header Banner */}
          <div
            className={`p-5 rounded-xl border flex items-center justify-between ${
              getOutcomeBadge(result.outcome).color
            }`}
          >
            <div className="flex items-center gap-3">
              {getOutcomeBadge(result.outcome).icon}
              <div>
                <span className="text-[10px] uppercase tracking-wider block opacity-75">
                  Adaptation Outcome
                </span>
                <span className="text-base font-bold">
                  {getOutcomeBadge(result.outcome).label}
                </span>
              </div>
            </div>

            <div className="text-right text-xs">
              <span className="block opacity-75">Time Pressure</span>
              <span className="font-bold text-sm">{result.timePressurePct}%</span>
            </div>
          </div>

          {/* Performance Metrics Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220]">
              <span className="text-slate-400 block text-[10px] uppercase">Accuracy</span>
              <span className="text-xl font-bold mt-1 block">
                {result.correctCount} / {result.totalQuestions}
              </span>
              <span className="text-[10px] text-slate-500">
                {Math.round(result.accuracy * 100)}%
              </span>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220]">
              <span className="text-slate-400 block text-[10px] uppercase">Avg Response</span>
              <span className="text-xl font-bold mt-1 block">{result.avgSeconds}s</span>
              <span className="text-[10px] text-slate-500">Target: {result.targetSeconds}s</span>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220]">
              <span className="text-slate-400 block text-[10px] uppercase">Track Level</span>
              <span className="text-xl font-bold mt-1 block">
                {result.previousLevel} → {result.newLevel}
              </span>
              <span className="text-[10px] text-slate-500">
                {result.newLevel > result.previousLevel ? 'Ascended' : 'Maintained'}
              </span>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220]">
              <span className="text-slate-400 block text-[10px] uppercase">Time Scale (ts)</span>
              <span className="text-xl font-bold mt-1 block">{result.newTimeScale}</span>
              <span className="text-[10px] text-slate-500">Prev: {result.previousTimeScale}</span>
            </div>
          </div>

          {/* AI Instructor Debrief (if available) */}
          {result.instructors && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <InstructorCard
                type="mentor"
                variant="compact"
                title="The Mentor // Diagnosis"
                quote={result.instructors.mentor}
              />
              <InstructorCard
                type="drill"
                variant="compact"
                title="The Drill Instructor // Verdict"
                quote={result.instructors.drill}
              />
            </div>
          )}

          {/* Breakdown Table */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-6 shadow-sm space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Query Breakdown
            </h3>

            <div className="space-y-2">
              {result.breakdown.map((item, idx) => (
                <div
                  key={item.id}
                  className={`p-3 rounded-lg border text-xs flex flex-col gap-2 ${
                    item.isCorrect
                      ? 'border-emerald-500/20 bg-emerald-500/5'
                      : 'border-rose-500/20 bg-rose-500/5'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      {item.isCorrect ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                      ) : (
                        <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
                      )}
                      <span className="font-bold text-slate-900 dark:text-white">
                        #{idx + 1}: {item.prompt}
                      </span>
                    </div>

                    <div className="flex items-center gap-4 text-[11px]">
                      <div>
                        <span className="text-slate-400">Your: </span>
                        <span
                          className={
                            item.isCorrect ? 'text-emerald-500' : 'text-rose-500 font-bold'
                          }
                        >
                          {item.submittedAnswer ?? 'Timeout'}
                        </span>
                      </div>

                      {!item.isCorrect && (
                        <div>
                          <span className="text-slate-400">Correct: </span>
                          <span className="text-slate-900 dark:text-white font-bold">
                            {item.expectedAnswer}
                          </span>
                        </div>
                      )}

                      <div className="text-slate-400 text-[10px]">
                        {(item.clientElapsedMs / 1000).toFixed(1)}s
                      </div>
                    </div>
                  </div>

                  {!item.isCorrect && item.why && (
                    <div className="pt-2 border-t border-rose-500/20 text-[11px] text-rose-600 dark:text-rose-400 flex items-start gap-1.5 font-sans">
                      <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0 text-rose-500" />
                      <span>
                        <strong className="uppercase tracking-wider text-[10px] font-bold">
                          Diagnostic:
                        </strong>{' '}
                        {item.why}
                      </span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Next Drill Action */}
          <div className="flex justify-end gap-3 pt-2">
            <button
              onClick={() => initDrill(activeTrack)}
              className="py-2.5 px-6 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950 font-bold text-xs uppercase tracking-wider hover:opacity-90 transition-opacity flex items-center gap-2"
            >
              <span>Commence Next Session</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
