import React, { useState, useEffect, useRef } from 'react';
import api from '../api/axios';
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
  ShieldAlert,
} from 'lucide-react';

export const DrillPage = () => {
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

  // Start a new drill session from server
  const initDrill = async () => {
    try {
      setError(null);
      setResult(null);
      setUserAnswers([]);
      setCurrentIdx(0);
      setInputValue('');
      setIsDrillActive(false);

      const res = await api.post('/drills/maths/start');
      setSession(res.data.data);
    } catch (err) {
      setError(err.message || 'Failed to start maths drill.');
    }
  };

  useEffect(() => {
    initDrill();
  }, []);

  // When drill becomes active or question advances, reset question timer & auto-focus input
  useEffect(() => {
    if (!isDrillActive || !session || !session.questions[currentIdx]) return;

    const currentQuestion = session.questions[currentIdx];
    const limitMs = currentQuestion.questionTimeLimitMs;
    setTimeRemainingMs(limitMs);
    questionStartTimeRef.current = Date.now();

    // Auto focus
    setTimeout(() => {
      inputRef.current?.focus();
    }, 50);

    // High-resolution interval for smooth countdown bar
    if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);

    timerIntervalRef.current = setInterval(() => {
      const elapsed = Date.now() - questionStartTimeRef.current;
      const remaining = Math.max(0, limitMs - elapsed);
      setTimeRemainingMs(remaining);

      // Auto-submit when time expires
      if (remaining <= 0) {
        clearInterval(timerIntervalRef.current);
        handleAnswerSubmit(true);
      }
    }, 40);

    return () => {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    };
  }, [isDrillActive, currentIdx, session]);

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

    const answerPayload = {
      id: currentQ.id,
      answer: forcedTimeout && inputValue === '' ? null : inputValue.trim(),
      clientElapsedMs,
    };

    const nextAnswers = [...userAnswers, answerPayload];
    setUserAnswers(nextAnswers);
    setInputValue('');

    if (currentIdx + 1 < session.questions.length) {
      setCurrentIdx((prev) => prev + 1);
    } else {
      // All questions completed; submit to server
      finalizeDrill(nextAnswers);
    }
  };

  const finalizeDrill = async (finalAnswers) => {
    setIsDrillActive(false);
    setIsSubmitting(true);
    try {
      const res = await api.post('/drills/maths/submit', {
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

  if (error && !session) {
    return (
      <div className="p-6 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/20 text-rose-800 dark:text-rose-200 font-mono text-xs">
        <div className="flex items-center gap-2 mb-2 font-bold uppercase">
          <AlertCircle className="w-4 h-4 text-rose-500" />
          <span>Drill Engine Initialization Error</span>
        </div>
        <p className="mb-4">{error}</p>
        <button
          onClick={initDrill}
          className="px-3 py-1.5 rounded bg-rose-600 text-white font-semibold text-xs uppercase"
        >
          Retry Connection
        </button>
      </div>
    );
  }

  // Outcome banner styles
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

  return (
    <div className="max-w-3xl mx-auto space-y-8 animate-fadeIn font-mono">
      {/* Track Header */}
      <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-slate-500 mb-1">
            <Zap className="w-3.5 h-3.5 text-amber-500" />
            <span>Track 02 // Cognitive Drills</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight">Mental Arithmetic Crucible</h1>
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

      {/* STATE 1: PRE-DRILL BRIEFING */}
      {!isDrillActive && !result && session && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-8 shadow-sm space-y-6 text-center">
          <div className="w-14 h-14 rounded-2xl bg-amber-500/10 text-amber-500 flex items-center justify-center mx-auto border border-amber-500/20">
            <Flame className="w-7 h-7" />
          </div>

          <div className="space-y-2">
            <h2 className="text-xl font-bold">10 Rapid Arithmetic Queries</h2>
            <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
              Calculations are generated and timed on the server. Fast, accurate execution drives up time pressure; hesitation or mistakes relax it.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 max-w-md mx-auto text-xs py-2">
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800">
              <span className="text-[10px] text-slate-400 block uppercase">Time Limit</span>
              <span className="font-bold text-sm">{session.timeLimitSeconds}s</span>
              <span className="text-[10px] text-slate-400 block">/ question</span>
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
          {/* Top Drill Telemetry */}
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
          <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className={`h-full transition-all duration-75 ${
                timeRemainingMs < 2000 ? 'bg-rose-500' : 'bg-amber-500'
              }`}
              style={{
                width: `${Math.min(
                  100,
                  (timeRemainingMs / session.questions[currentIdx].questionTimeLimitMs) * 100
                )}%`,
              }}
            ></div>
          </div>

          {/* Current Arithmetic Prompt */}
          <div className="text-center py-6">
            <div className="text-5xl sm:text-6xl font-extrabold tracking-wider select-none text-slate-900 dark:text-white">
              {session.questions[currentIdx].prompt}
            </div>
          </div>

          {/* Keyboard-First Input */}
          <div className="max-w-xs mx-auto">
            <input
              ref={inputRef}
              type="text"
              inputMode="numeric"
              pattern="[0-9\-]*"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Answer..."
              autoFocus
              className="w-full text-center py-3 text-2xl font-bold rounded-lg border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/80 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-slate-900 dark:focus:border-slate-100 transition-all font-mono"
            />
            <span className="text-[10px] text-slate-400 block text-center mt-2">
              Press [Enter] to submit instantly
            </span>
          </div>
        </div>
      )}

      {/* STATE 3: SUBMITTING / EVALUATION IN FLIGHT */}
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
              <span className="text-xl font-bold mt-1 block">
                {result.newTimeScale}
              </span>
              <span className="text-[10px] text-slate-500">
                Prev: {result.previousTimeScale}
              </span>
            </div>
          </div>

          {/* Breakdown Table */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-6 shadow-sm space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Query Breakdown
            </h3>

            <div className="space-y-2">
              {result.breakdown.map((item, idx) => (
                <div
                  key={item.id}
                  className={`p-3 rounded-lg border text-xs flex items-center justify-between ${
                    item.isCorrect
                      ? 'border-emerald-500/20 bg-emerald-500/5'
                      : 'border-rose-500/20 bg-rose-500/5'
                  }`}
                >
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
                      <span className={item.isCorrect ? 'text-emerald-500' : 'text-rose-500 font-bold'}>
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
              ))}
            </div>
          </div>

          {/* Next Drill Action */}
          <div className="flex justify-end gap-3 pt-2">
            <button
              onClick={initDrill}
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
