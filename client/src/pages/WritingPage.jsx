import React, { useState, useEffect, useRef } from 'react';
import api from '../api/axios';
import { DrillSkeleton } from '../components/Skeleton';
import { InstructorCard } from '../components/InstructorCard';
import {
  PenTool,
  Sparkles,
  Lock,
  Timer,
  CheckCircle2,
  XCircle,
  AlertCircle,
  TrendingUp,
  TrendingDown,
  ArrowRight,
  RotateCcw,
  Check,
  HelpCircle,
  BookOpen,
  Bot,
  ShieldAlert,
  Copy,
} from 'lucide-react';

export const WritingPage = () => {
  const [systemState, setSystemState] = useState(null);
  const [promptData, setPromptData] = useState(null);
  const [text, setText] = useState('');
  const [isLoadingPrompt, setIsLoadingPrompt] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [showEnglishGuide, setShowEnglishGuide] = useState(false);
  const [copiedRewrite, setCopiedRewrite] = useState(false);

  // Timing tracking
  const [startTime, setStartTime] = useState(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const timerRef = useRef(null);
  const textareaRef = useRef(null);

  // French accent toolbar characters
  const FRENCH_ACCENTS = ['é', 'è', 'ê', 'ë', 'à', 'â', 'î', 'ï', 'ô', 'ù', 'û', 'ç', 'œ', '«', '»', "'"];

  // Fetch trainee state & unlock schedule
  const fetchStateAndPrompt = async () => {
    setIsLoadingPrompt(true);
    setError(null);
    try {
      const stateRes = await api.get('/state');
      const state = stateRes.data?.data?.state;
      setSystemState(state);

      const isUnlocked =
        Boolean(state?.unlockAll) ||
        Boolean(state?.unlockedTracks?.includes('french_writing')) ||
        Boolean(state?.unlocks?.french_writing) ||
        (state?.dayNumber >= 11);

      if (isUnlocked) {
        await loadPrompt();
      }
    } catch (err) {
      setError(err.message || 'Failed to initialize French writing chamber');
    } finally {
      setIsLoadingPrompt(false);
    }
  };

  const loadPrompt = async (promptId = null) => {
    setError(null);
    try {
      const url = promptId ? `/writing/prompt?promptId=${promptId}` : '/writing/prompt';
      const res = await api.get(url);
      setPromptData(res.data.data);
      setText('');
      setResult(null);
      setStartTime(Date.now());
      setElapsedSeconds(0);
    } catch (err) {
      setError(err.message || 'Failed to load writing prompt');
    }
  };

  useEffect(() => {
    fetchStateAndPrompt();
  }, []);

  // Elapsed timer tracking
  useEffect(() => {
    if (promptData && !result) {
      timerRef.current = setInterval(() => {
        if (startTime) {
          setElapsedSeconds(Math.floor((Date.now() - startTime) / 1000));
        }
      }, 1000);
    } else {
      clearInterval(timerRef.current);
    }
    return () => clearInterval(timerRef.current);
  }, [promptData, result, startTime]);

  // Insert accent at cursor position in textarea
  const insertAccent = (char) => {
    const el = textareaRef.current;
    if (!el) {
      setText((prev) => prev + char);
      return;
    }

    const start = el.selectionStart;
    const end = el.selectionEnd;
    const newText = text.substring(0, start) + char + text.substring(end);
    setText(newText);

    // Restore cursor position immediately after inserted character
    setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + char.length, start + char.length);
    }, 0);
  };

  // Real-time live analysis calculations
  const trimmed = text.trim();
  const words = trimmed.length > 0 ? trimmed.split(/\s+/).filter(Boolean) : [];
  const currentWordCount = words.length;
  const minWords = promptData?.prompt?.minWords || 15;
  const wordCountProgress = Math.min(100, Math.round((currentWordCount / minWords) * 100));

  // Check required words in real-time
  const requiredWords = promptData?.prompt?.requiredWords || [];
  const normalizedText = text.toLowerCase().replace(/[’`]/g, "'");

  const requiredWordsStatus = requiredWords.map((word) => {
    const normReq = word.toLowerCase().replace(/[’`]/g, "'").trim();
    return {
      word,
      present: normalizedText.includes(normReq),
    };
  });

  // Check target catalogue words in real-time
  const targetCatalogueWords = promptData?.prompt?.targetCatalogueWords || [];
  const targetCatalogueWordsStatus = targetCatalogueWords.map((target) => {
    const accepted = (target.acceptedForms && target.acceptedForms.length > 0
      ? target.acceptedForms
      : [target.word]
    ).map((f) => f.toLowerCase().replace(/[’`]/g, "'").trim());
    const normLemma = (target.word || '').toLowerCase().replace(/[’`]/g, "'").trim();

    let matchedForm = null;
    let isInflected = false;

    for (const form of accepted) {
      const regex = new RegExp(`(^|\\s|[.,!?;:«»"'’])${form}($|\\s|[.,!?;:«»"'’])`, 'i');
      if (regex.test(normalizedText) || normalizedText.includes(form)) {
        matchedForm = form;
        if (form !== normLemma) {
          isInflected = true;
        }
        break;
      }
    }

    return {
      ...target,
      matchedForm,
      isInflected,
      present: Boolean(matchedForm),
    };
  });

  const hasFinalPunctuation = /[.!?…]["'»]?\s*$/.test(trimmed);

  // Sentence capitalization check
  const sentences = trimmed
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  const capitalizedSentencesCount = sentences.filter((s) => {
    const clean = s.replace(/^[«"'\-\s]+/, '');
    return /^[A-ZÀ-ÖØ-Þ]/.test(clean.charAt(0));
  }).length;

  const hasAllCapitalized =
    sentences.length > 0 && capitalizedSentencesCount === sentences.length;

  // Submit writing for grading
  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    if (!text.trim() || isSubmitting) return;

    setIsSubmitting(true);
    setError(null);

    const clientElapsedMs = startTime ? Date.now() - startTime : elapsedSeconds * 1000;

    try {
      const payload = {
        promptId: promptData.prompt.id,
        text: text.trim(),
        clientElapsedMs,
      };

      const res = await api.post('/writing/submit', payload);
      setResult(res.data.data);
    } catch (err) {
      setError(err.message || 'Error evaluating writing submission');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle Ctrl+Enter submission shortcut
  const handleKeyDown = (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      handleSubmit();
    }
  };

  // Copy AI rewrite to clipboard
  const handleCopyRewrite = (rewriteText) => {
    navigator.clipboard.writeText(rewriteText);
    setCopiedRewrite(true);
    setTimeout(() => setCopiedRewrite(false), 2000);
  };

  // Format seconds into MM:SS
  const formatTime = (totalSeconds) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  // Check if locked
  const isTrackUnlocked =
    Boolean(systemState?.unlockAll) ||
    Boolean(systemState?.unlockedTracks?.includes('french_writing')) ||
    Boolean(systemState?.unlocks?.french_writing) ||
    (systemState?.dayNumber >= 11);

  if (isLoadingPrompt) {
    return <DrillSkeleton />;
  }

  // Locked State Screen
  if (!isTrackUnlocked) {
    return (
      <div className="max-w-2xl w-full min-w-0 mx-auto py-12 px-4 text-center overflow-x-hidden">
        <div className="inline-flex p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-500 mb-6">
          <Lock className="w-10 h-10 animate-pulse" />
        </div>
        <h1 className="text-2xl font-bold uppercase tracking-wider mb-2 font-mono">
          Track Locked: French Writing
        </h1>
        <p className="text-slate-600 dark:text-slate-400 mb-6 text-sm leading-relaxed">
          The Crucible unlock schedule holds French Writing locked until{' '}
          <span className="font-semibold text-amber-600 dark:text-amber-400">Day 11</span> of your training.
          Your current progress: <span className="font-semibold text-slate-900 dark:text-slate-100">Day {systemState?.dayNumber || 1}</span>.
        </p>
        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 text-left font-mono text-xs space-y-3">
          <div className="text-slate-500 font-semibold tracking-wider uppercase border-b border-slate-200 dark:border-slate-800 pb-2">
            Why Day 11?
          </div>
          <p className="text-slate-600 dark:text-slate-400">
            Room Zero enforces deliberate sequence. Mental maths and CS logic build baseline focus; French spelling (Day 4) cements orthographic accuracy. French Writing then activates at Day 11 to combine vocabulary, syntax, and time pressure into coherent written expression.
          </p>
          <div className="text-[11px] text-slate-400 pt-1">
            Focus on your active tracks today. Day 11 will unlock automatically.
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl w-full min-w-0 mx-auto space-y-8 overflow-x-hidden">
      {/* Header & Crucible Metrics */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2 py-0.5 text-[10px] font-mono uppercase tracking-widest font-bold bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 rounded">
              Track 04 // Francophone Writing
            </span>
            <span className="text-xs font-mono text-slate-400">Level {promptData?.userLevel || 1}</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight">Writing Chamber & Orthography</h1>
        </div>

        {/* Real-time Telemetry Pills */}
        <div className="flex items-center gap-3">
          <div className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 font-mono text-xs flex items-center gap-2">
            <Timer className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-slate-400">Elapsed:</span>
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {formatTime(elapsedSeconds)}
            </span>
          </div>

          <div className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 font-mono text-xs flex items-center gap-2">
            <span className="text-slate-400">Pressure:</span>
            <span className="font-semibold text-amber-500">
              {promptData?.timePressurePct || 100}%
            </span>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400 text-sm flex items-start gap-3">
          <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Main Mode: Active Composition vs Results View */}
      {!result ? (
        <div className="space-y-6">
          {/* Prompt Specification Card */}
          <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono uppercase tracking-wider text-slate-400">
                Category: {promptData?.prompt?.category || 'General'}
              </span>
              <button
                type="button"
                onClick={() => setShowEnglishGuide((prev) => !prev)}
                className="flex items-center gap-1.5 text-xs font-mono text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                {showEnglishGuide ? 'Hide English Guide' : 'Show English Translation'}
              </button>
            </div>

            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 mb-1">
                {promptData?.prompt?.title}
              </h2>
              <p className="text-base text-slate-700 dark:text-slate-200 font-serif leading-relaxed">
                « {promptData?.prompt?.promptText} »
              </p>
            </div>

            {showEnglishGuide && promptData?.prompt?.promptEn && (
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 text-xs text-slate-600 dark:text-slate-400 font-sans italic">
                English Guide: {promptData.prompt.promptEn}
              </div>
            )}

            {/* Prompt Constraints */}
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1.5 text-xs font-mono text-slate-600 dark:text-slate-400">
                <BookOpen className="w-3.5 h-3.5 text-slate-400" />
                <span>Min Words:</span>
                <span className="font-bold text-slate-900 dark:text-slate-100">{minWords}</span>
              </div>

              {requiredWords.length > 0 && (
                <div className="flex items-center gap-2 flex-wrap text-xs font-mono">
                  <span className="text-slate-400">Mandatory Vocabulary:</span>
                  {requiredWordsStatus.map(({ word, present }) => (
                    <span
                      key={word}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold transition-colors ${
                        present
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                          : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30'
                      }`}
                    >
                      {present ? <Check className="w-3 h-3" /> : <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />}
                      "{word}"
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Target Catalogue Vocabulary & Grammatical Inflections */}
            {targetCatalogueWords.length > 0 && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between flex-wrap gap-1">
                  <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Target Catalogue Vocabulary ({targetCatalogueWordsStatus.filter((w) => w.present).length} / {targetCatalogueWords.length} detected)
                  </span>
                  <span className="text-[10px] text-slate-400 font-mono">Inflected and conjugated forms accepted</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {targetCatalogueWordsStatus.map((target) => (
                    <div
                      key={target.word}
                      className={`p-2.5 rounded-xl border text-xs transition-all ${
                        target.present
                          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <div className="flex items-center gap-1.5 font-bold font-mono">
                          {target.present ? (
                            <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                          ) : (
                            <div className="w-2 h-2 rounded-full bg-slate-400 shrink-0" />
                          )}
                          <span>{target.word}</span>
                        </div>
                        <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold">
                          {target.partOfSpeech}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                        {target.english}
                      </p>
                      <div className="text-[10px] mt-1.5">
                        {target.present ? (
                          <span className="text-emerald-600 dark:text-emerald-400 font-bold font-mono">
                            ✓ Detected: "{target.matchedForm}" {target.isInflected ? '(inflected form)' : '(base form)'}
                          </span>
                        ) : (
                          <span className="text-slate-400 italic">Hint: {target.targetFormHint}</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Accent Helper Toolbar */}
          <div className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/60 dark:bg-slate-900/40 flex items-center gap-1.5 flex-wrap">
            <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 mr-1.5 select-none">
              Accents:
            </span>
            {FRENCH_ACCENTS.map((char) => (
              <button
                key={char}
                type="button"
                onClick={() => insertAccent(char)}
                className="w-7 h-7 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 hover:text-indigo-600 dark:hover:text-indigo-400 hover:border-indigo-400 transition-all flex items-center justify-center active:scale-95 shadow-2xs"
                title={`Insert ${char}`}
              >
                {char}
              </button>
            ))}
          </div>

          {/* Writing Textarea Workspace */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="relative">
              <textarea
                ref={textareaRef}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Rédigez votre texte en français ici..."
                rows={9}
                className="w-full p-4 rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 font-sans text-base leading-relaxed resize-y shadow-inner transition-colors"
              />
            </div>

            {/* Live Metrics & Compliance Bar */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 flex flex-col sm:flex-row items-center justify-between gap-4 font-mono text-xs">
              {/* Word Count Indicator with Progress Bar */}
              <div className="w-full sm:w-auto flex items-center gap-3">
                <span className="text-slate-500">Words:</span>
                <span className={`font-bold ${currentWordCount >= minWords ? 'text-emerald-500' : 'text-slate-700 dark:text-slate-300'}`}>
                  {currentWordCount} / {minWords}
                </span>
                <div className="w-24 h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      currentWordCount >= minWords ? 'bg-emerald-500' : 'bg-indigo-500'
                    }`}
                    style={{ width: `${wordCountProgress}%` }}
                  />
                </div>
              </div>

              {/* Quality Checklist Pills */}
              <div className="flex items-center gap-3 flex-wrap">
                <div
                  className={`flex items-center gap-1 px-2 py-0.5 rounded text-[11px] ${
                    hasAllCapitalized
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-400'
                  }`}
                >
                  {hasAllCapitalized ? <CheckCircle2 className="w-3.5 h-3.5" /> : <div className="w-2 h-2 rounded-full border border-slate-400" />}
                  Capitalization
                </div>

                <div
                  className={`flex items-center gap-1 px-2 py-0.5 rounded text-[11px] ${
                    hasFinalPunctuation
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-400'
                  }`}
                >
                  {hasFinalPunctuation ? <CheckCircle2 className="w-3.5 h-3.5" /> : <div className="w-2 h-2 rounded-full border border-slate-400" />}
                  Punctuation (.!?)
                </div>
              </div>

              {/* Submit Button */}
              <div className="w-full sm:w-auto flex items-center gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => setText('')}
                  disabled={!text || isSubmitting}
                  className="px-3 py-2 text-xs font-mono text-slate-500 hover:text-rose-500 disabled:opacity-40 transition-colors"
                >
                  Clear
                </button>
                <button
                  type="submit"
                  disabled={!text.trim() || isSubmitting}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-mono text-xs font-bold tracking-wider uppercase flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed shadow-md transition-all active:scale-95"
                >
                  {isSubmitting ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      Grading...
                    </>
                  ) : (
                    <>
                      <PenTool className="w-3.5 h-3.5" />
                      Evaluate (Ctrl+Enter)
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>
        </div>
      ) : (
        /* Evaluation & Results Panel */
        <div className="space-y-8 animate-fadeIn">
          {/* Top Score Banner */}
          <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="flex items-center gap-5">
              {/* Score Dial */}
              <div
                className={`w-20 h-20 rounded-2xl flex flex-col items-center justify-center font-mono font-bold text-2xl border shadow-inner ${
                  result.score >= 90
                    ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/30'
                    : result.score >= 80
                    ? 'bg-blue-500/10 text-blue-500 border-blue-500/30'
                    : result.score >= 55
                    ? 'bg-amber-500/10 text-amber-500 border-amber-500/30'
                    : 'bg-rose-500/10 text-rose-500 border-rose-500/30'
                }`}
              >
                <span>{result.score}</span>
                <span className="text-[10px] font-sans font-normal uppercase text-slate-400">
                  / 100
                </span>
              </div>

              <div>
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  <span
                    className={`px-2 py-0.5 rounded text-[11px] font-mono uppercase font-bold tracking-wider ${
                      result.adaptation.outcome === 'up'
                        ? 'bg-emerald-500/20 text-emerald-500'
                        : result.adaptation.outcome === 'hold-tight'
                        ? 'bg-blue-500/20 text-blue-500'
                        : result.adaptation.outcome === 'down'
                        ? 'bg-rose-500/20 text-rose-500'
                        : 'bg-amber-500/20 text-amber-500'
                    }`}
                  >
                    Outcome: {result.adaptation.outcome.toUpperCase()}
                  </span>
                  {result.passed !== undefined && (
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-mono uppercase font-bold tracking-wider ${
                        result.passed
                          ? 'bg-emerald-500/20 text-emerald-500'
                          : 'bg-rose-500/20 text-rose-500'
                      }`}
                    >
                      {result.passed ? '✓ Passed Criteria' : '✗ Failed Criteria'}
                    </span>
                  )}
                  {result.isFallback && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-slate-100 dark:bg-slate-800 text-slate-500">
                      Deterministic Fallback Mode
                    </span>
                  )}
                </div>
                <h2 className="text-xl font-bold tracking-tight">
                  {result.adaptation.outcome === 'up'
                    ? 'Criteria Exceeded: Level Promoted'
                    : result.adaptation.outcome === 'hold-tight'
                    ? 'Accurate: Time Pressure Tightened'
                    : result.adaptation.outcome === 'down'
                    ? 'Sub-Threshold: Level Eased for Baseline Rebuilding'
                    : 'Threshold Maintained'}
                </h2>
                <p className="text-xs font-mono text-slate-500 mt-0.5">
                  Level {result.adaptation.previousLevel} → Level {result.adaptation.newLevel} | Time Scale: {result.adaptation.newTimeScale}x ({result.adaptation.timePressurePct}% pressure)
                </p>
              </div>
            </div>

            {/* Score Split Metrics */}
            <div className="flex items-center gap-4 border-t md:border-t-0 md:border-l border-slate-200 dark:border-slate-800 pt-4 md:pt-0 md:pl-6 w-full md:w-auto justify-around md:justify-start">
              <div className="text-center font-mono">
                <div className="text-xs text-slate-400">Deterministic (50%)</div>
                <div className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  {result.deterministicScore}
                </div>
              </div>
              <div className="text-center font-mono">
                <div className="text-xs text-slate-400">Linguistic AI (50%)</div>
                <div className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  {result.aiScore}
                </div>
              </div>
            </div>
          </div>

          {/* Dual Instructors Feedback Section */}
          {result.instructors && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <InstructorCard
                type="mentor"
                variant="compact"
                title="The Mentor // Socratic Analysis"
                quote={result.instructors.mentor}
                font="serif"
              />
              <InstructorCard
                type="drill"
                variant="compact"
                title="The Drill Instructor // Execution Verdict"
                quote={result.instructors.drill}
                font="serif"
              />
            </div>
          )}

          {/* Criteria Breakdown Evaluation Matrix */}
          {result.criteriaBreakdown && (
            <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                  Criteria Breakdown & Pass Thresholds
                </h3>
                <span className="text-[11px] font-mono text-slate-400">
                  Word Threshold: {result.criteriaBreakdown.wordCount?.actual ?? 0} / {result.criteriaBreakdown.wordCount?.required ?? 15} words
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {Object.entries(result.criteriaBreakdown).map(([key, item]) => (
                  <div
                    key={key}
                    className={`p-3.5 rounded-xl border text-xs space-y-1.5 ${
                      item.passed
                        ? 'border-emerald-500/30 bg-emerald-500/5 dark:bg-emerald-950/20'
                        : 'border-rose-500/30 bg-rose-500/5 dark:bg-rose-950/20'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        {item.passed ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                        )}
                        {item.label}
                      </span>
                      <span
                        className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${
                          item.passed
                            ? 'bg-emerald-500/15 text-emerald-500'
                            : 'bg-rose-500/15 text-rose-500'
                        }`}
                      >
                        {item.passed ? 'PASS' : 'FAIL'}
                        {item.score !== undefined ? ` (${item.score}/${item.maxScore})` : ''}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                      {item.reason}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Target Catalogue Vocabulary Inspection Card */}
          {result.deterministicBreakdown?.targetCatalogueWords?.length > 0 && (
            <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-sky-500" />
                  <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                    Catalogue Vocabulary & Grammatical Form Evaluation
                  </h3>
                </div>
                <span className="text-[11px] font-mono text-slate-400">
                  {result.deterministicBreakdown.catalogueWordsFound} / {result.deterministicBreakdown.catalogueWordsTotal} target words used
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {result.deterministicBreakdown.targetCatalogueWords.map((item, idx) => (
                  <div
                    key={idx}
                    className={`p-4 rounded-xl border text-xs space-y-2 ${
                      item.status === 'form_correct'
                        ? 'border-emerald-500/30 bg-emerald-500/5 dark:bg-emerald-950/20 text-emerald-900 dark:text-emerald-200'
                        : item.status === 'lemma_used'
                        ? 'border-sky-500/30 bg-sky-500/5 dark:bg-sky-950/20 text-sky-900 dark:text-sky-200'
                        : 'border-rose-500/30 bg-rose-500/5 dark:bg-rose-950/20 text-rose-900 dark:text-rose-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1.5 font-bold font-mono">
                        {item.status !== 'missing' ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                        ) : (
                          <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
                        )}
                        <span>{item.word}</span>
                      </div>
                      <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                        {item.partOfSpeech}
                      </span>
                    </div>

                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Meaning: "{item.english}"
                    </div>

                    <div className="pt-1 border-t border-slate-200/40 dark:border-slate-800/60 text-[11px]">
                      {item.status === 'form_correct' ? (
                        <div className="text-emerald-600 dark:text-emerald-400 font-bold">
                          ✓ Form: <span className="font-mono">"{item.matchedForm}"</span> (inflected / conjugated)
                        </div>
                      ) : item.status === 'lemma_used' ? (
                        <div className="text-sky-600 dark:text-sky-400 font-bold">
                          ✓ Form: <span className="font-mono">"{item.matchedForm}"</span> (base lemma)
                        </div>
                      ) : (
                        <div className="text-rose-500 font-bold">
                          ✗ Word missing from composition
                        </div>
                      )}
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                        {item.grammarNote}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Orthographic Corrections (Explained in English) */}
          <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-slate-500">
                Orthographic & Grammatical Corrections ({result.corrections?.length || 0})
              </h3>
              <span className="text-[11px] font-mono text-slate-400">
                Explanations provided in English
              </span>
            </div>

            {result.corrections?.length === 0 ? (
              <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-sm flex items-center gap-3">
                <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
                <span>Flawless orthography. No grammatical or agreement errors detected.</span>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {result.corrections.map((corr, idx) => (
                  <div key={idx} className="py-3.5 first:pt-0 last:pb-0 space-y-1.5">
                    <div className="flex items-baseline gap-2 font-mono text-sm">
                      <span className="text-rose-500 line-through bg-rose-500/10 px-1.5 py-0.5 rounded">
                        {corr.original}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                      <span className="text-emerald-600 dark:text-emerald-400 font-semibold bg-emerald-500/10 px-1.5 py-0.5 rounded">
                        {corr.fixed}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed pl-1">
                      {corr.reason}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Strengths & AI Polished Rewrite */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Strengths Card */}
            <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
              <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-500" />
                Linguistic Strengths Observed
              </h3>
              {result.strengths?.length > 0 ? (
                <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
                  {result.strengths.map((str, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="text-emerald-500 mt-0.5">✦</span>
                      <span>{str}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-slate-500 italic">No specific highlights recorded.</p>
              )}
            </div>

            {/* AI Polish / Native Rewrite */}
            <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-2">
                  <PenTool className="w-4 h-4 text-indigo-500" />
                  Polished French Version
                </h3>
                {result.rewrite && (
                  <button
                    type="button"
                    onClick={() => handleCopyRewrite(result.rewrite)}
                    className="flex items-center gap-1 text-[11px] font-mono text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copiedRewrite ? 'Copied' : 'Copy'}
                  </button>
                )}
              </div>
              <p className="text-xs font-serif leading-relaxed text-slate-700 dark:text-slate-300 italic bg-slate-50 dark:bg-slate-800/40 p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                « {result.rewrite || text} »
              </p>
            </div>
          </div>

          {/* Action Navigation Buttons */}
          <div className="flex items-center justify-between pt-4 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                setResult(null);
                setText('');
                loadPrompt();
              }}
              className="px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-mono text-xs font-bold tracking-wider uppercase flex items-center gap-2 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Next Writing Prompt
            </button>

            <a
              href="/"
              className="px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 font-mono text-xs font-bold tracking-wider uppercase flex items-center gap-2 hover:opacity-90 transition-opacity"
            >
              Return to Crucible
              <ArrowRight className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      )}
    </div>
  );
};
