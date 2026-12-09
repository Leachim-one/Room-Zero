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
        className="p-6 rounded-[var(--r-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center space-y-3"
      >
        <p className="text-base font-display font-bold text-[var(--text-primary)]">
          French Writing Studio is currently turned off.
        </p>
        <p className="text-xs text-[var(--text-secondary)]">
          Turn on French Writing Studio in Settings to resume your 3-word daily narration practice.
        </p>
        <Link
          to="/settings"
          className="inline-flex min-h-[44px] items-center justify-center px-5 py-2.5 rounded-[var(--r-md)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-sm font-semibold transition-colors"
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
        <div className="inline-flex p-3.5 rounded-[var(--r-lg)] bg-[var(--warning-tint)] border border-[var(--warning-border)] text-[var(--warning)] mb-4">
          <Lock className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-bold mb-2 font-display text-[var(--text-primary)]">
          French Writing unlocks at Day 11
        </h2>
        <p className="text-[var(--text-secondary)] mb-4 text-sm leading-relaxed">
          The schedule unlocks French Writing at{' '}
          <span className="font-semibold text-[var(--warning-text)]">Day 11</span>.
          Current progress: <span className="font-semibold text-[var(--text-primary)] rz-num">Day {systemState?.dayNumber || 1}</span>.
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
      <div className="flex flex-col gap-3 p-4 rounded-[var(--r-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-1 text-xs font-semibold bg-[var(--accent-tint)] text-[var(--accent-text)] border border-[var(--accent-border)] rounded-[var(--r-sm)]">
              French Writing Studio
            </span>
            <span className="px-2.5 py-1 text-xs rz-num font-semibold rounded-[var(--r-sm)] bg-[var(--bg-inset)] text-[var(--text-primary)]">
              Level {promptData?.userLevel || 1}
            </span>
            {tenseInfo && (
              <span
                data-testid="writing-tense-badge"
                title={tenseInfo.tenseHintEn}
                className="px-2.5 py-1 text-xs font-semibold rounded-[var(--r-sm)] bg-[var(--info-tint)] text-[var(--info-text)] border border-[var(--info-border)]"
              >
                Tense: {tenseInfo.tenseLabel}
              </span>
            )}
          </div>

          <div
            data-testid="writing-elapsed-pill"
            className="min-h-[44px] px-3.5 py-2 rounded-[var(--r-md)] border border-[var(--border-subtle)] bg-[var(--bg-inset)] rz-mono text-xs flex items-center gap-1.5"
          >
            <Timer className="w-4 h-4 text-[var(--text-secondary)]" />
            <span className="text-[var(--text-secondary)]">Elapsed:</span>
            <span className="font-semibold text-[var(--text-primary)]">
              {formatTime(elapsedSeconds)}
            </span>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {/* Prompt Mode Toggle: Raconte ta journée vs Category */}
            <div className="inline-flex items-center p-1 rounded-[var(--r-md)] bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-xs">
              <button
                type="button"
                data-testid="writing-mode-narration"
                onClick={() => handleSwitchPromptMode('narration')}
                className={`min-h-[44px] px-3.5 py-2 rounded-[var(--r-sm)] font-semibold transition-colors ${
                  promptMode === 'narration'
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                Raconte ta journée
              </button>
              <button
                type="button"
                data-testid="writing-mode-category"
                onClick={() => handleSwitchPromptMode('category')}
                className={`min-h-[44px] px-3.5 py-2 rounded-[var(--r-sm)] font-semibold transition-colors ${
                  promptMode === 'category'
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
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
                className="min-h-[44px] px-3 py-2 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-inset)] text-base font-sans text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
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
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-inset)] text-xs font-semibold text-[var(--text-primary)] transition-colors"
              title="Load fresh 3-word combination"
            >
              <RefreshCw className="w-4 h-4" />
              <span>New</span>
            </button>
          </div>

          <div className="w-full lg:w-72 min-w-0">
            <TimePressureChip
              pressurePct={promptData?.timePressurePct ?? 100}
              variant="compact"
              testId="writing-pressure-pill"
            />
          </div>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-[var(--r-md)] border border-[var(--danger-border)] bg-[var(--danger-tint)] text-[var(--danger-text)] text-xs flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {!result ? (
        <div className="space-y-4">
          {/* Prompt Card + 3 Target Vocabulary Words */}
          <div className="p-4 sm:p-5 rounded-[var(--r-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-sm)] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                <span>
                  Category:{' '}
                  <strong className="text-[var(--text-primary)]">
                    {CATEGORY_LABELS[promptData?.prompt?.category] ||
                      promptData?.prompt?.category ||
                      'General'}
                  </strong>
                </span>
                <span>·</span>
                <span className="inline-flex items-center gap-1 text-[var(--text-primary)] rz-num">
                  <BookOpen className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                  Min Words: <strong>{minWords}</strong>
                </span>
              </div>

              <button
                type="button"
                onClick={() => setShowEnglishGuide((prev) => !prev)}
                className="min-h-[44px] self-start sm:self-auto px-3 py-1.5 rounded-[var(--r-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-text)] hover:bg-[var(--bg-inset)] transition-colors"
              >
                <HelpCircle className="w-4 h-4 shrink-0" />
                <span>{showEnglishGuide ? 'Hide English Translation' : 'Show English Translation'}</span>
              </button>
            </div>

            <div>
              <h2 className="text-lg sm:text-xl font-bold font-display text-[var(--text-primary)]">
                {promptData?.prompt?.title}
              </h2>
              <p className="text-base text-[var(--text-primary)] leading-relaxed mt-1">
                « {promptData?.prompt?.promptText} »
              </p>
            </div>

            {showEnglishGuide && promptData?.prompt?.promptEn && (
              <div className="p-3 rounded-[var(--r-md)] bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] font-sans space-y-1">
                <div>
                  <span className="font-semibold text-[var(--text-primary)]">English:</span> {promptData.prompt.promptEn}
                </div>
                {tenseInfo?.tenseHintEn && (
                  <span className="block text-xs text-[var(--info-text)]">
                    Tense goal: {tenseInfo.tenseHintEn}
                  </span>
                )}
              </div>
            )}

            {requiredWords.length > 0 && (
              <div className="flex items-center gap-2 flex-wrap text-xs pt-2 border-t border-[var(--border-subtle)]">
                <span className="text-[var(--text-secondary)] font-medium">Mandatory Expressions:</span>
                {requiredWordsStatus.map((item) => (
                  <span
                    key={item.word}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[var(--r-sm)] text-xs font-semibold border ${
                      item.missingAccent
                        ? 'bg-[var(--warning-tint)] text-[var(--warning-text)] border-[var(--warning-border)]'
                        : item.present
                        ? 'bg-[var(--success-tint)] text-[var(--success-text)] border-[var(--success-border)]'
                        : 'bg-[var(--bg-inset)] text-[var(--text-primary)] border-[var(--border-subtle)]'
                    }`}
                  >
                    {item.present ? <Check className="w-3.5 h-3.5" /> : <span className="w-1.5 h-1.5 rounded-full bg-[var(--warning)]" />}
                    "{item.word}"
                  </span>
                ))}
              </div>
            )}

            {/* 3 Target Words Cards */}
            {targetCatalogueWords.length > 0 && (
              <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    data-testid="target-vocab-counter"
                    className="text-xs font-semibold text-[var(--text-primary)] rz-num"
                  >
                    Target Vocabulary ({targetCatalogueWordsStatus.filter((w) => w.present).length} /{' '}
                    {targetCatalogueWords.length} detected)
                  </span>
                  <span
                    data-testid="accepted-forms-banner"
                    className="text-xs text-[var(--text-secondary)]"
                  >
                    {acceptedBannerText}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {targetCatalogueWordsStatus.map((target) => {
                    const cardCls = target.missingAccent
                      ? 'border-[var(--warning-border)] bg-[var(--warning-tint)] text-[var(--warning-text)]'
                      : target.present
                      ? 'border-[var(--success-border)] bg-[var(--success-tint)] text-[var(--success-text)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-secondary)]';

                    return (
                      <div
                        key={target.word}
                        data-testid={`target-word-card-${target.word}`}
                        className={`p-3 rounded-[var(--r-md)] border text-xs transition-colors ${cardCls}`}
                      >
                        <div className="flex items-center justify-between gap-1.5 mb-1">
                          <div className="flex items-center gap-1.5 font-bold font-mono text-sm min-w-0 text-[var(--text-primary)]">
                            {target.missingAccent ? (
                              <AlertTriangle className="w-3.5 h-3.5 text-[var(--warning)] shrink-0" />
                            ) : target.present ? (
                              <Check className="w-3.5 h-3.5 text-[var(--success)] shrink-0" />
                            ) : (
                              <div className="w-2 h-2 rounded-full bg-[var(--text-muted)] shrink-0" />
                            )}
                            <span className="truncate">{target.word}</span>
                            {target.source === 'srs' && (
                              <span className="px-1.5 py-0.5 text-xs rounded bg-[var(--warning-tint)] text-[var(--warning-text)] font-semibold shrink-0">
                                SRS
                              </span>
                            )}
                          </div>
                          <span className="text-xs px-2 py-0.5 rounded-[var(--r-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] font-medium shrink-0">
                            {target.partOfSpeech}
                          </span>
                        </div>

                        <p className="text-xs text-[var(--text-secondary)] line-clamp-1">
                          {target.english}
                        </p>

                        <div className="text-xs mt-1.5 leading-snug">
                          {target.missingAccent ? (
                            <span className="text-[var(--warning-text)] font-semibold">
                              ! "{target.matchedForm}" detected — add accent: "{target.expectedForm}"
                            </span>
                          ) : target.present ? (
                            <span className="text-[var(--success-text)] font-semibold">
                              ✓ "{target.matchedForm}" {target.isInflected ? '(inflected)' : '(exact)'}
                            </span>
                          ) : (
                            <span className="text-[var(--text-muted)] italic">Hint: {target.targetFormHint}</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Symmetric Accent Toolbar */}
          <div className="p-3 rounded-[var(--r-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2">
            <span className="text-xs font-medium text-[var(--text-secondary)] block select-none">
              French Accents &amp; Punctuation
            </span>
            <div className="grid grid-cols-4 min-[360px]:grid-cols-6 sm:grid-cols-8 gap-1.5">
              {FRENCH_ACCENTS.map((char) => (
                <button
                  key={char}
                  type="button"
                  onClick={() => insertAccent(char)}
                  className="min-h-[44px] w-full rounded-[var(--r-md)] bg-[var(--bg-elevated)] border border-[var(--border-strong)] text-base font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-inset)] hover:border-[var(--accent)] transition-colors flex items-center justify-center"
                  title={`Insert ${char}`}
                >
                  {char}
                </button>
              ))}
            </div>
          </div>

          {/* Writing Workspace */}
          <form onSubmit={handleSubmit} className="space-y-3">
            <textarea
              ref={textareaRef}
              data-testid="writing-textarea"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Racontez votre journée en français ici en intégrant naturellement les 3 mots cibles..."
              rows={7}
              className="w-full p-4 rounded-[var(--r-lg)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)] font-sans text-base leading-relaxed resize-y transition-colors"
            />

            <div className="p-3.5 rounded-[var(--r-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="w-full sm:w-auto flex items-center gap-2.5 rz-num">
                <span className="text-[var(--text-secondary)]">Words:</span>
                <span
                  data-testid="writing-word-count"
                  className={`font-bold ${
                    currentWordCount >= minWords
                      ? 'text-[var(--success-text)]'
                      : 'text-[var(--text-primary)]'
                  }`}
                >
                  {currentWordCount} / {minWords}
                </span>
                <div className="w-24 h-2 bg-[var(--bg-inset)] rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      currentWordCount >= minWords ? 'bg-[var(--success)]' : 'bg-[var(--accent)]'
                    }`}
                    style={{ width: `${wordCountProgress}%` }}
                  />
                </div>
              </div>

              <div className="flex items-center gap-3 flex-wrap">
                <div
                  className={`flex items-center gap-1.5 text-xs ${
                    hasAllCapitalized ? 'text-[var(--success-text)]' : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {hasAllCapitalized ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <div className="w-2 h-2 rounded-full border border-[var(--text-muted)]" />
                  )}
                  Capitalization
                </div>

                <div
                  className={`flex items-center gap-1.5 text-xs ${
                    hasFinalPunctuation ? 'text-[var(--success-text)]' : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {hasFinalPunctuation ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <div className="w-2 h-2 rounded-full border border-[var(--text-muted)]" />
                  )}
                  Punctuation (.!?)
                </div>
              </div>

              <div className="w-full sm:w-auto flex items-center gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => setText('')}
                  disabled={!text || isSubmitting}
                  className="min-h-[44px] px-3.5 py-2 rounded-[var(--r-md)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--danger-text)] disabled:opacity-40"
                >
                  Clear
                </button>
                <button
                  type="submit"
                  data-testid="writing-submit-btn"
                  disabled={!text.trim() || isSubmitting}
                  className="min-h-[44px] flex-1 sm:flex-none px-5 py-2.5 rounded-[var(--r-md)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  {isSubmitting ? (
                    <>
                      <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                      Grading...
                    </>
                  ) : (
                    <>
                      <PenTool className="w-4 h-4" />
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
          <div className="p-5 rounded-[var(--r-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-sm)] flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <div
                className={`w-16 h-16 rounded-[var(--r-lg)] flex flex-col items-center justify-center rz-mono font-bold text-2xl border shrink-0 ${
                  result.score >= 90
                    ? 'bg-[var(--success-tint)] text-[var(--success-text)] border-[var(--success-border)]'
                    : result.score >= 70
                    ? 'bg-[var(--info-tint)] text-[var(--info-text)] border-[var(--info-border)]'
                    : result.score >= 55
                    ? 'bg-[var(--warning-tint)] text-[var(--warning-text)] border-[var(--warning-border)]'
                    : 'bg-[var(--danger-tint)] text-[var(--danger-text)] border-[var(--danger-border)]'
                }`}
              >
                <span>{result.score}</span>
                <span className="text-xs font-sans font-normal text-[var(--text-secondary)]">
                  / 100
                </span>
              </div>

              <div className="min-w-0 space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2.5 py-0.5 rounded-[var(--r-sm)] text-xs font-semibold bg-[var(--accent-tint)] text-[var(--accent-text)] border border-[var(--accent-border)]">
                    Outcome: {result.adaptation.outcome.toUpperCase()}
                  </span>
                  {result.passed !== undefined && (
                    <span
                      className={`px-2.5 py-0.5 rounded-[var(--r-sm)] text-xs font-semibold border ${
                        result.passed
                          ? 'bg-[var(--success-tint)] text-[var(--success-text)] border-[var(--success-border)]'
                          : 'bg-[var(--danger-tint)] text-[var(--danger-text)] border-[var(--danger-border)]'
                      }`}
                    >
                      {result.passed ? '✓ Passed Criteria' : '✗ Needs Revision'}
                    </span>
                  )}
                  {result.isFallback && (
                    <span className="px-2.5 py-0.5 rounded-[var(--r-sm)] text-xs bg-[var(--bg-inset)] text-[var(--text-secondary)]">
                      Offline Deterministic Check
                    </span>
                  )}
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 text-xs text-[var(--text-secondary)] rz-num">
                  <span className="shrink-0 font-medium text-[var(--text-primary)]">
                    Level {result.adaptation.previousLevel} → Level {result.adaptation.newLevel}
                  </span>
                  <div className="w-full sm:w-64 min-w-0">
                    <TimePressureChip
                      pressurePct={result.adaptation.timePressurePct}
                      variant="compact"
                      testId="writing-result-pressure-chip"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-5 border-t md:border-t-0 md:border-l border-[var(--border-subtle)] pt-3 md:pt-0 md:pl-5 rz-num text-xs shrink-0">
              <div className="text-center">
                <div className="text-[var(--text-secondary)]">Deterministic</div>
                <div className="text-base font-bold text-[var(--text-primary)]">{result.deterministicScore}</div>
              </div>
              <div className="text-center">
                <div className="text-[var(--text-secondary)]">Rubric AI</div>
                <div className="text-base font-bold text-[var(--text-primary)]">{result.aiScore}</div>
              </div>
            </div>
          </div>

          {result.instructors && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <InstructorCard
                type="mentor"
                variant="compact"
                title="The Mentor — Socratic Analysis"
                quote={result.instructors.mentor}
                font="serif"
              />
              <InstructorCard
                type="drill"
                variant="compact"
                title="The Drill Instructor — Verdict"
                quote={result.instructors.drill}
                font="serif"
              />
            </div>
          )}

          {/* Natural 3-Word Usage & Morphology Evaluation */}
          {result.deterministicBreakdown?.targetCatalogueWords?.length > 0 && (
            <div className="p-4 sm:p-5 rounded-[var(--r-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h3 className="font-display text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-[var(--accent)]" />
                  3-Word Target Usage &amp; Naturalness
                </h3>
                {result.srsQueuedWords?.length > 0 && (
                  <span className="text-xs px-2.5 py-1 rounded-[var(--r-sm)] bg-[var(--warning-tint)] text-[var(--warning-text)] font-medium">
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
                      className={`p-3 rounded-[var(--r-md)] border text-xs space-y-1.5 ${
                        ok
                          ? 'border-[var(--success-border)] bg-[var(--success-tint)]'
                          : item.missingAccent
                          ? 'border-[var(--warning-border)] bg-[var(--warning-tint)]'
                          : 'border-[var(--danger-border)] bg-[var(--danger-tint)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 font-mono font-bold text-sm text-[var(--text-primary)]">
                        <span>{item.word}</span>
                        <span className="text-xs font-sans font-medium px-2 py-0.5 rounded-[var(--r-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                          {item.partOfSpeech}
                        </span>
                      </div>
                      <div className="text-xs text-[var(--text-secondary)]">{item.english}</div>
                      <p className="text-xs text-[var(--text-primary)] leading-snug">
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
            <div className="p-4 sm:p-5 rounded-[var(--r-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
              <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
                Criteria Breakdown &amp; Pass Thresholds
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {Object.entries(result.criteriaBreakdown).map(([key, item]) => (
                  <div
                    key={key}
                    className={`p-3 rounded-[var(--r-md)] border text-xs space-y-1.5 ${
                      item.passed
                        ? 'border-[var(--success-border)] bg-[var(--success-tint)]'
                        : 'border-[var(--danger-border)] bg-[var(--danger-tint)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 font-bold text-[var(--text-primary)]">
                      <span className="flex items-center gap-1.5">
                        {item.passed ? (
                          <CheckCircle2 className="w-4 h-4 text-[var(--success)] shrink-0" />
                        ) : (
                          <XCircle className="w-4 h-4 text-[var(--danger)] shrink-0" />
                        )}
                        {item.label}
                      </span>
                      <span className="text-xs rz-num font-semibold">
                        {item.passed ? 'PASS' : 'FAIL'}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)]">{item.reason}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Corrections & Rewrite */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-[var(--r-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2.5">
              <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
                Orthographic &amp; Grammar Corrections ({result.corrections?.length || 0})
              </h3>
              {!result.corrections?.length ? (
                <p className="text-xs text-[var(--success-text)]">
                  Flawless orthography. No accent or agreement errors flagged.
                </p>
              ) : (
                <div className="divide-y divide-[var(--border-subtle)]">
                  {result.corrections.map((corr, idx) => (
                    <div key={idx} className="py-2.5 first:pt-0 last:pb-0 space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap font-mono text-xs">
                        <span className="text-[var(--danger-text)] line-through bg-[var(--danger-tint)] px-2 py-0.5 rounded-[var(--r-sm)]">
                          {corr.original}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                        <span className="text-[var(--success-text)] font-semibold bg-[var(--success-tint)] px-2 py-0.5 rounded-[var(--r-sm)]">
                          {corr.fixed}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--text-secondary)]">{corr.reason}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-4 rounded-[var(--r-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[var(--accent)]" />
                  Polished Rewrite &amp; Strengths
                </h3>
                {result.rewrite && (
                  <button
                    type="button"
                    onClick={() => handleCopyRewrite(result.rewrite)}
                    className="min-h-[44px] px-3 py-1.5 rounded-[var(--r-md)] border border-[var(--border-subtle)] inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copiedRewrite ? 'Copied' : 'Copy'}
                  </button>
                )}
              </div>
              <p className="text-sm italic bg-[var(--bg-inset)] p-3.5 rounded-[var(--r-md)] border border-[var(--border-subtle)] text-[var(--text-primary)] leading-relaxed">
                « {result.rewrite || text} »
              </p>
              {result.strengths?.length > 0 && (
                <ul className="space-y-1.5 text-xs text-[var(--text-secondary)] pt-1">
                  {result.strengths.map((str, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[var(--success)] shrink-0 mt-0.5" />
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
              className="min-h-[44px] px-5 py-2.5 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-inset)] text-[var(--text-primary)] text-sm font-semibold inline-flex items-center gap-2 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Next Narration Prompt
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
