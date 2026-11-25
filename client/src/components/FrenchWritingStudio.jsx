import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/axios';
import { DrillSkeleton } from './Skeleton';
import { InstructorCard } from './InstructorCard';
import TimePressureChip from './TimePressureChip';
import { useNow } from '../context/NowContext';
import { useFeatureToggles } from '../context/FeatureTogglesContext';
import {
  detectTargetWordInText,
  getAcceptedFormsBannerText,
} from '../utils/frenchMatching';
import {
  PenTool,
  Sparkles,
  Lock,
  Timer,
  CheckCircle2,
  XCircle,
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  RotateCcw,
  Check,
  HelpCircle,
  BookOpen,
  Copy,
  RefreshCw,
} from 'lucide-react';

const FRENCH_ACCENTS = ['é', 'è', 'ê', 'ë', 'à', 'â', 'î', 'ï', 'ô', 'ù', 'û', 'ç', 'œ', '«', '»', "'"];

const CATEGORY_LABELS = {
  daily_narration: 'Raconte ta journée',
  identity: 'Identity',
  daily_life: 'Daily Life',
  preferences: 'Preferences',
  environment: 'Environment',
  career: 'Career',
  reflection: 'Reflection',
  discipline: 'Discipline',
  internship: 'Internship',
  mindset: 'Mindset',
  analysis: 'Analysis',
  lifestyle: 'Lifestyle',
  engineering: 'Engineering',
  philosophy: 'Philosophy',
  vision: 'Vision',
  epistemology: 'Epistemology',
};

export default function FrenchWritingStudio() {
  const { isFeatureEnabled, saving: togglesSaving } = useFeatureToggles();
  const writeEnabled = isFeatureEnabled('languages.write');

  const [systemState, setSystemState] = useState(null);
  const [promptData, setPromptData] = useState(null);
  const [promptMode, setPromptMode] = useState('narration'); // 'narration' | 'category'
  const [selectedCategory, setSelectedCategory] = useState('');
  const [text, setText] = useState('');
  const [isLoadingPrompt, setIsLoadingPrompt] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [showEnglishGuide, setShowEnglishGuide] = useState(false);
  const [copiedRewrite, setCopiedRewrite] = useState(false);

  const { epochMs: nowMs, getNowMs } = useNow(1000);
  const [startTimeMs, setStartTimeMs] = useState(null);
  const [finalElapsedSeconds, setFinalElapsedSeconds] = useState(0);
  const rawStartMsRef = useRef(null);
  const textareaRef = useRef(null);

  const elapsedSeconds = result
    ? finalElapsedSeconds
    : startTimeMs
    ? Math.max(0, Math.floor((nowMs - startTimeMs) / 1000))
    : 0;

  const loadPrompt = async (
    {
      promptId = null,
      mode = promptMode,
      category = selectedCategory,
      excludePromptId = null,
    } = {},
    isCancelled = () => false
  ) => {
    setError(null);
    try {
      const params = new URLSearchParams();
      if (promptId) params.set('promptId', promptId);
      if (mode) params.set('mode', mode);
      if (category) params.set('category', category);
      if (excludePromptId) params.set('excludePromptId', excludePromptId);

      const url = `/writing/prompt${params.toString() ? `?${params.toString()}` : ''}`;
      const res = await api.get(url);
      if (isCancelled()) return;

      const currentNowMs = getNowMs();
      setPromptData(res.data.data);
      setText('');
      setResult(null);
      rawStartMsRef.current = currentNowMs;
      setStartTimeMs(Math.floor(currentNowMs / 1000) * 1000);
      setFinalElapsedSeconds(0);
    } catch (err) {
      if (!isCancelled()) {
        setError(err.message || 'Failed to load writing prompt');
      }
    }
  };

  useEffect(() => {
    if (togglesSaving || !writeEnabled) {
      setIsLoadingPrompt(false);
      return;
    }

    let cancelled = false;
    const init = async () => {
      setIsLoadingPrompt(true);
      setError(null);
      try {
        const stateRes = await api.get('/state');
        if (cancelled) return;
        const state = stateRes.data?.data?.state;
        setSystemState(state);

        const isUnlocked =
          Boolean(state?.unlockAll) ||
          Boolean(state?.unlockedTracks?.includes('french_writing')) ||
          Boolean(state?.unlocks?.french_writing) ||
          state?.dayNumber >= 11;

        if (isUnlocked) {
          await loadPrompt({ mode: 'narration', category: '' }, () => cancelled);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || 'Failed to initialize French Writing Studio');
        }
      } finally {
        if (!cancelled) {
          setIsLoadingPrompt(false);
        }
      }
    };

    init();
    return () => {
      cancelled = true;
    };
  }, [writeEnabled, togglesSaving]);

  const handleSwitchPromptMode = async (nextMode) => {
    setPromptMode(nextMode);
    const nextCat = nextMode === 'narration' ? '' : selectedCategory;
    if (nextMode === 'narration') setSelectedCategory('');
    await loadPrompt({ mode: nextMode, category: nextCat });
  };

  const handleSelectCategory = async (cat) => {
    setSelectedCategory(cat);
    const nextMode = cat ? 'category' : 'narration';
    setPromptMode(nextMode);
    await loadPrompt({ mode: nextMode, category: cat });
  };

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

    setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + char.length, start + char.length);
    }, 0);
  };

  const trimmed = text.trim();
  const words = trimmed.length > 0 ? trimmed.split(/\s+/).filter(Boolean) : [];
  const currentWordCount = words.length;
  const minWords = promptData?.prompt?.minWords || 15;
  const wordCountProgress = Math.min(100, Math.round((currentWordCount / minWords) * 100));

  const requiredWords = promptData?.prompt?.requiredWords || [];
  const requiredWordsStatus = requiredWords.map((word) => {
    const det = detectTargetWordInText(text, { word, partOfSpeech: 'expression' });
    return {
      word,
      present: det.detected,
      missingAccent: det.missingAccent,
      expectedForm: det.expectedForm,
    };
  });

  const targetCatalogueWords = promptData?.prompt?.targetCatalogueWords || [];
  const targetCatalogueWordsStatus = targetCatalogueWords.map((target) => {
    const det = detectTargetWordInText(text, target);
    return {
      ...target,
      present: det.detected,
      missingAccent: det.missingAccent,
      matchedForm: det.matchedText || det.matchedForm,
      expectedForm: det.expectedForm,
      isInflected: det.isInflected,
    };
  });

  const acceptedBannerText =
    promptData?.acceptedFormsNote || getAcceptedFormsBannerText(targetCatalogueWords);

  const hasFinalPunctuation = /[.!?…]["'»]?\s*$/.test(trimmed);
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

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    if (!text.trim() || isSubmitting || !promptData?.prompt?.id) return;

    setIsSubmitting(true);
    setError(null);

    const clientElapsedMs = rawStartMsRef.current
      ? Math.max(0, getNowMs() - rawStartMsRef.current)
      : elapsedSeconds * 1000;

    try {
      const payload = {
        promptId: promptData.prompt.id,
        text: text.trim(),
        clientElapsedMs,
        targetWords: targetCatalogueWords.map((t) => ({
          word: t.word,
          english: t.english,
          partOfSpeech: t.partOfSpeech,
          gender: t.gender,
          theme: t.theme,
          irregularPlural: t.irregularPlural,
          acceptedForms: t.acceptedForms,
          source: t.source,
        })),
      };

      const res = await api.post('/writing/submit', payload);
      setFinalElapsedSeconds(Math.floor(clientElapsedMs / 1000));
      setResult(res.data.data);
    } catch (err) {
      setError(err.message || 'Error evaluating writing submission');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleKeyDown = (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleCopyRewrite = (rewriteText) => {
    navigator.clipboard?.writeText(rewriteText);
    setCopiedRewrite(true);
    setTimeout(() => setCopiedRewrite(false), 2000);
  };

  const formatTime = (totalSeconds) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  const isTrackUnlocked =
    Boolean(systemState?.unlockAll) ||
    Boolean(systemState?.unlockedTracks?.includes('french_writing')) ||
    Boolean(systemState?.unlocks?.french_writing) ||
    systemState?.dayNumber >= 11;

  if (!writeEnabled) {
    return (
      <div
        data-testid="writing-feature-disabled"
        className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] text-center space-y-3"
      >
        <p className="text-sm font-mono font-bold text-slate-900 dark:text-white">
          French Writing Studio is currently turned off.
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Turn on French Writing Studio in Settings to resume your 3-word daily narration practice.
        </p>
        <Link
          to="/settings"
          className="inline-flex px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-mono text-xs font-bold uppercase"
        >
          Open Settings
        </Link>
      </div>
    );
  }

  if (isLoadingPrompt) {
    return <DrillSkeleton />;
  }

  if (!isTrackUnlocked) {
    return (
      <div className="max-w-2xl w-full min-w-0 mx-auto py-8 px-4 text-center overflow-x-hidden">
        <div className="inline-flex p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-500 mb-4">
          <Lock className="w-8 h-8 animate-pulse" />
        </div>
        <h2 className="text-xl font-bold uppercase tracking-wider mb-2 font-mono">
          Track Locked: French Writing
        </h2>
        <p className="text-slate-600 dark:text-slate-400 mb-4 text-xs leading-relaxed">
          The Crucible schedule unlocks French Writing at{' '}
          <span className="font-semibold text-amber-600 dark:text-amber-400">Day 11</span>.
          Current progress: <span className="font-semibold text-slate-900 dark:text-slate-100">Day {systemState?.dayNumber || 1}</span>.
        </p>
      </div>
    );
  }

  const categoryChoices = (promptData?.availableCategories || []).filter(
    (c) => c !== 'daily_narration'
  );
  const tenseInfo = promptData?.tenseRequirement;

  return (
    <div data-testid="french-writing-studio" className="space-y-4 min-w-0 max-w-full">
      {/* Compact Studio Status & Mode Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider font-bold bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 rounded">
            French Writing Studio
          </span>
          <span className="px-2 py-0.5 text-[11px] font-mono font-semibold rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
            Level {promptData?.userLevel || 1}
          </span>
          {tenseInfo && (
            <span
              data-testid="writing-tense-badge"
              title={tenseInfo.tenseHintEn}
              className="px-2 py-0.5 text-[11px] font-mono font-semibold rounded bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20"
            >
              Tense: {tenseInfo.tenseLabel}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Prompt Mode Toggle: Raconte ta journée vs Category */}
          <div className="flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px] font-mono">
            <button
              type="button"
              data-testid="writing-mode-narration"
              onClick={() => handleSwitchPromptMode('narration')}
              className={`px-2.5 py-1 rounded-md font-bold transition-all ${
                promptMode === 'narration'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Raconte ta journée
            </button>
            <button
              type="button"
              data-testid="writing-mode-category"
              onClick={() => handleSwitchPromptMode('category')}
              className={`px-2.5 py-1 rounded-md font-bold transition-all ${
                promptMode === 'category'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Topics
            </button>
          </div>

          {promptMode === 'category' && categoryChoices.length > 0 && (
            <select
              aria-label="Prompt topic category"
              value={selectedCategory}
              onChange={(e) => handleSelectCategory(e.target.value)}
              className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-[11px] font-mono text-slate-700 dark:text-slate-200"
            >
              <option value="">All Topics</option>
              {categoryChoices.map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORY_LABELS[cat] || cat}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            data-testid="writing-new-prompt-btn"
            onClick={() =>
              loadPrompt({
                mode: promptMode,
                category: selectedCategory,
                excludePromptId: promptData?.prompt?.id,
              })
            }
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-indigo-500 text-[11px] font-mono text-slate-600 dark:text-slate-300"
            title="Load fresh 3-word combination"
          >
            <RefreshCw className="w-3 h-3" />
            <span>New</span>
          </button>

          {/* Live Elapsed Timer */}
          <div
            data-testid="writing-elapsed-pill"
            className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 font-mono text-xs flex items-center gap-1.5"
          >
            <Timer className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-slate-400">Elapsed:</span>
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {formatTime(elapsedSeconds)}
            </span>
          </div>

          {/* Adaptive Pressure */}
          <TimePressureChip
            pressurePct={promptData?.timePressurePct ?? 100}
            testId="writing-pressure-pill"
          />
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {!result ? (
        <div className="space-y-4">
          {/* Prompt Card + 3 Target Vocabulary Words */}
          <div className="p-4 sm:p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-xs space-y-3.5">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-slate-400">
                <span>
                  Category:{' '}
                  <strong className="text-slate-700 dark:text-slate-200">
                    {CATEGORY_LABELS[promptData?.prompt?.category] ||
                      promptData?.prompt?.category ||
                      'General'}
                  </strong>
                </span>
                <span>•</span>
                <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300">
                  <BookOpen className="w-3 h-3 text-slate-400" />
                  Min Words: <strong>{minWords}</strong>
                </span>
              </div>

              <button
                type="button"
                onClick={() => setShowEnglishGuide((prev) => !prev)}
                className="flex items-center gap-1 text-xs font-mono text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                {showEnglishGuide ? 'Hide English Translation' : 'Show English Translation'}
              </button>
            </div>

            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
                {promptData?.prompt?.title}
              </h2>
              <p className="text-sm sm:text-base text-slate-700 dark:text-slate-200 font-serif leading-relaxed mt-0.5">
                « {promptData?.prompt?.promptText} »
              </p>
            </div>

            {showEnglishGuide && promptData?.prompt?.promptEn && (
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 text-xs text-slate-600 dark:text-slate-400 font-sans">
                <span className="font-semibold">English:</span> {promptData.prompt.promptEn}
                {tenseInfo?.tenseHintEn && (
                  <span className="block mt-1 text-[11px] text-sky-600 dark:text-sky-400">
                    Tense goal: {tenseInfo.tenseHintEn}
                  </span>
                )}
              </div>
            )}

            {requiredWords.length > 0 && (
              <div className="flex items-center gap-2 flex-wrap text-xs font-mono pt-1 border-t border-slate-100 dark:border-slate-800/70">
                <span className="text-slate-400">Mandatory Expressions:</span>
                {requiredWordsStatus.map((item) => (
                  <span
                    key={item.word}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold ${
                      item.missingAccent
                        ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-500/30'
                        : item.present
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {item.present ? <Check className="w-3 h-3" /> : <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />}
                    "{item.word}"
                  </span>
                ))}
              </div>
            )}

            {/* 3 Target Words Cards */}
            {targetCatalogueWords.length > 0 && (
              <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between flex-wrap gap-1">
                  <span
                    data-testid="target-vocab-counter"
                    className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                  >
                    Target Vocabulary ({targetCatalogueWordsStatus.filter((w) => w.present).length} /{' '}
                    {targetCatalogueWords.length} detected)
                  </span>
                  <span
                    data-testid="accepted-forms-banner"
                    className="text-[10px] text-slate-400 font-mono"
                  >
                    {acceptedBannerText}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {targetCatalogueWordsStatus.map((target) => {
                    const cardCls = target.missingAccent
                      ? 'border-amber-500/50 bg-amber-500/10 text-amber-900 dark:text-amber-200'
                      : target.present
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-600 dark:text-slate-400';

                    return (
                      <div
                        key={target.word}
                        data-testid={`target-word-card-${target.word}`}
                        className={`p-2.5 rounded-xl border text-xs transition-all ${cardCls}`}
                      >
                        <div className="flex items-center justify-between gap-1 mb-0.5">
                          <div className="flex items-center gap-1.5 font-bold font-mono min-w-0">
                            {target.missingAccent ? (
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                            ) : target.present ? (
                              <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                            ) : (
                              <div className="w-2 h-2 rounded-full bg-slate-400 shrink-0" />
                            )}
                            <span className="truncate">{target.word}</span>
                            {target.source === 'srs' && (
                              <span className="px-1 py-0.2 text-[9px] rounded bg-amber-500/20 text-amber-600 dark:text-amber-300 font-bold uppercase shrink-0">
                                SRS
                              </span>
                            )}
                          </div>
                          <span className="text-[9px] uppercase font-mono px-1.5 py-0.5 rounded bg-white/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold shrink-0">
                            {target.partOfSpeech}
                          </span>
                        </div>

                        <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                          {target.english}
                        </p>

                        <div className="text-[10px] mt-1 leading-snug">
                          {target.missingAccent ? (
                            <span className="text-amber-600 dark:text-amber-300 font-bold font-mono">
                              ! "{target.matchedForm}" detected — add accent: "{target.expectedForm}"
                            </span>
                          ) : target.present ? (
                            <span className="text-emerald-600 dark:text-emerald-400 font-bold font-mono">
                              ✓ "{target.matchedForm}" {target.isInflected ? '(inflected)' : '(exact)'}
                            </span>
                          ) : (
                            <span className="text-slate-400 italic">Hint: {target.targetFormHint}</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Compact Accent Toolbar */}
          <div className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/60 dark:bg-slate-900/40 flex items-center gap-1 flex-wrap">
            <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 mr-1 select-none">
              Accents:
            </span>
            {FRENCH_ACCENTS.map((char) => (
              <button
                key={char}
                type="button"
                onClick={() => insertAccent(char)}
                className="w-7 h-7 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 hover:text-indigo-600 dark:hover:text-indigo-400 transition-all flex items-center justify-center active:scale-95"
                title={`Insert ${char}`}
              >
                {char}
              </button>
            ))}
          </div>

          {/* Writing Workspace */}
          <form onSubmit={handleSubmit} className="space-y-3">
            <textarea
              ref={textareaRef}
              data-testid="writing-textarea"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Racontez votre journée en français ici en intégrant naturellement les 3 mots cibles..."
              rows={7}
              className="w-full p-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 font-sans text-sm sm:text-base leading-relaxed resize-y shadow-inner transition-colors"
            />

            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 flex flex-col sm:flex-row items-center justify-between gap-3 font-mono text-xs">
              <div className="w-full sm:w-auto flex items-center gap-2.5">
                <span className="text-slate-500">Words:</span>
                <span
                  data-testid="writing-word-count"
                  className={`font-bold ${
                    currentWordCount >= minWords
                      ? 'text-emerald-500'
                      : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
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

              <div className="flex items-center gap-2.5 flex-wrap">
                <div
                  className={`flex items-center gap-1 px-2 py-0.5 rounded text-[11px] ${
                    hasAllCapitalized ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'
                  }`}
                >
                  {hasAllCapitalized ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : (
                    <div className="w-2 h-2 rounded-full border border-slate-400" />
                  )}
                  Capitalization
                </div>

                <div
                  className={`flex items-center gap-1 px-2 py-0.5 rounded text-[11px] ${
                    hasFinalPunctuation ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'
                  }`}
                >
                  {hasFinalPunctuation ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : (
                    <div className="w-2 h-2 rounded-full border border-slate-400" />
                  )}
                  Punctuation (.!?)
                </div>
              </div>

              <div className="w-full sm:w-auto flex items-center gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => setText('')}
                  disabled={!text || isSubmitting}
                  className="px-2.5 py-1.5 text-xs font-mono text-slate-500 hover:text-rose-500 disabled:opacity-40"
                >
                  Clear
                </button>
                <button
                  type="submit"
                  data-testid="writing-submit-btn"
                  disabled={!text.trim() || isSubmitting}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-mono text-xs font-bold tracking-wider uppercase flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed shadow-sm transition-all active:scale-95"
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
        /* Evaluation & Results View */
        <div data-testid="writing-results-panel" className="space-y-5 animate-fade-in">
          {/* Score Banner */}
          <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-xs flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div
                className={`w-16 h-16 rounded-2xl flex flex-col items-center justify-center font-mono font-bold text-2xl border shrink-0 ${
                  result.score >= 90
                    ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/30'
                    : result.score >= 70
                    ? 'bg-blue-500/10 text-blue-500 border-blue-500/30'
                    : result.score >= 55
                    ? 'bg-amber-500/10 text-amber-500 border-amber-500/30'
                    : 'bg-rose-500/10 text-rose-500 border-rose-500/30'
                }`}
              >
                <span>{result.score}</span>
                <span className="text-[9px] font-sans font-normal uppercase text-slate-400">
                  / 100
                </span>
              </div>

              <div>
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono uppercase font-bold tracking-wider bg-indigo-500/15 text-indigo-500">
                    Outcome: {result.adaptation.outcome.toUpperCase()}
                  </span>
                  {result.passed !== undefined && (
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase font-bold tracking-wider ${
                        result.passed
                          ? 'bg-emerald-500/20 text-emerald-500'
                          : 'bg-rose-500/20 text-rose-500'
                      }`}
                    >
                      {result.passed ? '✓ Passed Criteria' : '✗ Needs Revision'}
                    </span>
                  )}
                  {result.isFallback && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-slate-100 dark:bg-slate-800 text-slate-500">
                      Offline Deterministic Check
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono text-slate-500">
                  <span>
                    Level {result.adaptation.previousLevel} → Level {result.adaptation.newLevel}
                  </span>
                  <TimePressureChip
                    pressurePct={result.adaptation.timePressurePct}
                    variant="compact"
                    testId="writing-result-pressure-chip"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center gap-4 border-t md:border-t-0 md:border-l border-slate-200 dark:border-slate-800 pt-3 md:pt-0 md:pl-5 font-mono text-xs">
              <div className="text-center">
                <div className="text-slate-400">Deterministic</div>
                <div className="text-base font-bold">{result.deterministicScore}</div>
              </div>
              <div className="text-center">
                <div className="text-slate-400">Rubric AI</div>
                <div className="text-base font-bold">{result.aiScore}</div>
              </div>
            </div>
          </div>

          {result.instructors && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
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
                title="The Drill Instructor // Verdict"
                quote={result.instructors.drill}
                font="serif"
              />
            </div>
          )}

          {/* Natural 3-Word Usage & Morphology Evaluation */}
          {result.deterministicBreakdown?.targetCatalogueWords?.length > 0 && (
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-1.5">
                  <BookOpen className="w-4 h-4 text-sky-500" />
                  3-Word Target Usage &amp; Naturalness
                </h3>
                {result.srsQueuedWords?.length > 0 && (
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-300">
                    Queued to SM-2 SRS: {result.srsQueuedWords.join(', ')}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                {result.deterministicBreakdown.targetCatalogueWords.map((item, idx) => {
                  const ctxUsage = (result.wordUsage || []).find(
                    (u) => u.word?.toLowerCase() === item.word?.toLowerCase()
                  );
                  const ok =
                    item.status !== 'missing' &&
                    !item.missingAccent &&
                    (ctxUsage ? ctxUsage.usedCorrectly : true);

                  return (
                    <div
                      key={idx}
                      className={`p-3 rounded-xl border text-xs space-y-1.5 ${
                        ok
                          ? 'border-emerald-500/30 bg-emerald-500/5'
                          : item.missingAccent
                          ? 'border-amber-500/30 bg-amber-500/5'
                          : 'border-rose-500/30 bg-rose-500/5'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 font-mono font-bold">
                        <span>{item.word}</span>
                        <span className="text-[9px] uppercase px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                          {item.partOfSpeech}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500">{item.english}</div>
                      <p className="text-[11px] text-slate-700 dark:text-slate-300 leading-snug">
                        {ctxUsage?.note || item.grammarNote}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Criteria Matrix */}
          {result.criteriaBreakdown && (
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] space-y-3">
              <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                Criteria Breakdown &amp; Pass Thresholds
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {Object.entries(result.criteriaBreakdown).map(([key, item]) => (
                  <div
                    key={key}
                    className={`p-3 rounded-xl border text-xs space-y-1 ${
                      item.passed
                        ? 'border-emerald-500/30 bg-emerald-500/5'
                        : 'border-rose-500/30 bg-rose-500/5'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 font-bold">
                      <span className="flex items-center gap-1">
                        {item.passed ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                        )}
                        {item.label}
                      </span>
                      <span className="text-[10px] font-mono">
                        {item.passed ? 'PASS' : 'FAIL'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">{item.reason}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Corrections & Rewrite */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] space-y-2.5">
              <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-slate-500">
                Orthographic &amp; Grammar Corrections ({result.corrections?.length || 0})
              </h3>
              {!result.corrections?.length ? (
                <p className="text-xs text-emerald-600 dark:text-emerald-400">
                  Flawless orthography. No accent or agreement errors flagged.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {result.corrections.map((corr, idx) => (
                    <div key={idx} className="py-2 first:pt-0 last:pb-0 space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap font-mono text-xs">
                        <span className="text-rose-500 line-through bg-rose-500/10 px-1.5 py-0.5 rounded">
                          {corr.original}
                        </span>
                        <ArrowRight className="w-3 h-3 text-slate-400" />
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold bg-emerald-500/10 px-1.5 py-0.5 rounded">
                          {corr.fixed}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400">{corr.reason}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  Polished Rewrite &amp; Strengths
                </h3>
                {result.rewrite && (
                  <button
                    type="button"
                    onClick={() => handleCopyRewrite(result.rewrite)}
                    className="flex items-center gap-1 text-[11px] font-mono text-slate-500 hover:text-slate-900 dark:hover:text-white"
                  >
                    <Copy className="w-3 h-3" />
                    {copiedRewrite ? 'Copied' : 'Copy'}
                  </button>
                )}
              </div>
              <p className="text-xs font-serif italic bg-slate-50 dark:bg-slate-800/40 p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200">
                « {result.rewrite || text} »
              </p>
              {result.strengths?.length > 0 && (
                <ul className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300 pt-1">
                  {result.strengths.map((str, i) => (
                    <li key={i} className="flex items-start gap-1.5">
                      <span className="text-emerald-500">✦</span>
                      <span>{str}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => {
                setResult(null);
                setText('');
                loadPrompt({
                  mode: promptMode,
                  category: selectedCategory,
                  excludePromptId: promptData?.prompt?.id,
                });
              }}
              className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-mono text-xs font-bold uppercase flex items-center gap-2"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Next Narration Prompt
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
