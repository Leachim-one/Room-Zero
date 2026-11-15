import React, { useState, useEffect, useRef } from 'react';
import {
  Play,
  Volume2,
  Timer,
  CheckCircle2,
  XCircle,
  BookOpen,
  RotateCcw,
  Sparkles,
  Brain,
  ArrowRight,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import api from '../api/axios';
import { useToast } from '../context/ToastContext';

const FRENCH_ACCENTS = ['é', 'è', 'ê', 'à', 'ç', 'ù', 'î', 'ô', 'â', 'ë', 'ï', 'œ', '’'];

/**
 * Interactive Adaptive Spelling Drill + Meaning/Use-Case Lookup + SM-2 Missed Words SRS Deck
 * Used in both the French and English sections of LanguagesPage (TG4).
 */
export default function LanguageSpellingAndSrs({ language = 'french' }) {
  const toast = useToast();
  const isFrench = language === 'french';
  const track = isFrench ? 'french_spelling' : 'english_spelling';

  // View sub-mode inside Spelling & SRS
  const [subMode, setSubMode] = useState('drill'); // 'drill' | 'srs'

  // Spelling Drill state
  const [session, setSession] = useState(null);
  const [isLoadingSession, setIsLoadingSession] = useState(false);
  const [isDrillActive, setIsDrillActive] = useState(false);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [inputValue, setInputValue] = useState('');
  const [userAnswers, setUserAnswers] = useState([]);
  const [timeRemainingMs, setTimeRemainingMs] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [drillError, setDrillError] = useState('');

  // Lookup "Meaning / Use Case" state (available on ANY answered word — right or wrong)
  const [usageByWord, setUsageByWord] = useState({});
  const [loadingUsageWord, setLoadingUsageWord] = useState('');

  // Missed Words SM-2 SRS Deck state
  const [srsQueue, setSrsQueue] = useState({ due: [], dueCount: 0, totalSaved: 0, all: [] });
  const [isLoadingSrs, setIsLoadingSrs] = useState(false);
  const [activeCardIdx, setActiveCardIdx] = useState(0);
  const [srsInput, setSrsInput] = useState('');
  const [srsFeedback, setSrsFeedback] = useState(null);

  const inputRef = useRef(null);
  const timerRef = useRef(null);
  const questionStartRef = useRef(null);

  const speakWord = (text, audioUrl = '') => {
    if (!text && !audioUrl) return;
    if (audioUrl) {
      try {
        const audio = new Audio(audioUrl);
        audio.play().catch(() => {});
        return;
      } catch {
        // fallback to SpeechSynthesis
      }
    }
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = isFrench ? 'fr-FR' : 'en-US';
      utterance.rate = 0.88;
      const prefix = isFrench ? 'fr' : 'en';
      const voice = window.speechSynthesis
        .getVoices()
        .find((v) => v.lang.toLowerCase().startsWith(prefix));
      if (voice) utterance.voice = voice;
      window.speechSynthesis.speak(utterance);
    } catch {
      // ignore TTS errors
    }
  };

  const fetchSrsQueue = async () => {
    setIsLoadingSrs(true);
    try {
      const res = await api.get(`/languages/srs/due?language=${language}`);
      setSrsQueue(res.data.data || { due: [], dueCount: 0, totalSaved: 0, all: [] });
      setActiveCardIdx(0);
      setSrsFeedback(null);
      setSrsInput('');
    } catch {
      // silent
    } finally {
      setIsLoadingSrs(false);
    }
  };

  const initSession = async () => {
    setIsLoadingSession(true);
    setDrillError('');
    setResult(null);
    setIsDrillActive(false);
    setCurrentIdx(0);
    setUserAnswers([]);
    setInputValue('');
    try {
      const res = await api.post(`/drills/${track}/start`);
      setSession(res.data.data);
    } catch (err) {
      setDrillError(err.response?.data?.message || err.message || 'Could not initialize spelling session.');
    } finally {
      setIsLoadingSession(false);
    }
  };

  useEffect(() => {
    initSession();
    fetchSrsQueue();
  }, [language]);

  useEffect(() => {
    if (!isDrillActive || !session?.questions?.[currentIdx]) return;

    const q = session.questions[currentIdx];
    const limitMs = q.questionTimeLimitMs || 18000;
    setTimeRemainingMs(limitMs);
    questionStartRef.current = Date.now();

    setTimeout(() => inputRef.current?.focus(), 60);
    if (q.spokenWord || q.audioUrl) {
      speakWord(q.spokenWord, q.audioUrl);
    }

    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      const elapsed = Date.now() - questionStartRef.current;
      const left = Math.max(0, limitMs - elapsed);
      setTimeRemainingMs(left);
      if (left <= 0) {
        clearInterval(timerRef.current);
        submitQuestionAnswer(true);
      }
    }, 60);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isDrillActive, currentIdx, session]);

  const submitQuestionAnswer = async (forcedTimeout = false) => {
    if (timerRef.current) clearInterval(timerRef.current);
    const q = session?.questions?.[currentIdx];
    if (!q) return;

    const elapsedMs = questionStartRef.current
      ? Math.min(q.questionTimeLimitMs, Date.now() - questionStartRef.current)
      : q.questionTimeLimitMs;

    const cleanVal = inputValue.replace(/[\u2018\u2019\u201A\u201B\u2032\u2035]/g, "'").trim();
    const nextAnswers = [
      ...userAnswers,
      {
        id: q.id,
        answer: forcedTimeout && !cleanVal ? null : cleanVal,
        clientElapsedMs: Math.max(100, elapsedMs),
      },
    ];

    setUserAnswers(nextAnswers);
    setInputValue('');

    if (currentIdx + 1 < session.questions.length) {
      setCurrentIdx((prev) => prev + 1);
    } else {
      setIsDrillActive(false);
      setIsSubmitting(true);
      try {
        const res = await api.post(`/drills/${track}/submit`, {
          sessionId: session.sessionId,
          answers: nextAnswers,
        });
        setResult(res.data.data);
        fetchSrsQueue();
      } catch (err) {
        setDrillError(err.response?.data?.message || err.message || 'Submission failed.');
      } finally {
        setIsSubmitting(false);
      }
    }
  };

  const handleLookupMeaningUsage = async (word) => {
    const clean = String(word || '').trim().toLowerCase();
    if (!clean) return;
    if (usageByWord[clean]) return;

    setLoadingUsageWord(clean);
    try {
      const res = await api.get(
        `/languages/words/lookup?word=${encodeURIComponent(clean)}&language=${language}`
      );
      setUsageByWord((prev) => ({ ...prev, [clean]: res.data.data }));
    } catch {
      toast.error('Meaning lookup failed offline.');
    } finally {
      setLoadingUsageWord('');
    }
  };

  const handleGradeSrsCard = async (card, qualityOverride = null) => {
    if (!card) return;
    const expected = String(card.word || '').trim().toLowerCase();
    const submitted = srsInput
      .replace(/[\u2018\u2019\u201A\u201B\u2032\u2035]/g, "'")
      .trim()
      .toLowerCase();

    const passed = qualityOverride !== null ? qualityOverride >= 3 : submitted === expected;
    const quality = qualityOverride !== null ? qualityOverride : passed ? 4 : 1;

    try {
      const res = await api.post(`/languages/srs/${card._id}/review`, { passed, quality });
      const updated = res.data.data;
      setSrsFeedback({
        passed,
        expected: card.word,
        submitted: srsInput.trim(),
        intervalDays: updated.intervalDays,
        repetitions: updated.repetitions,
        easeFactor: updated.easeFactor,
      });
      if (passed) toast.success(`Scheduled next review in ${updated.intervalDays}d!`);
      else toast.warning('Marked for re-study tomorrow.');
    } catch {
      toast.error('Failed to update spaced repetition schedule.');
    }
  };

  const dueCards = srsQueue.due || [];
  const deckCards = dueCards.length > 0 ? dueCards : srsQueue.all || [];
  const activeCard = deckCards[activeCardIdx] || null;

  return (
    <div className="space-y-4">
      {/* Sub-mode Toggle: Live Spelling Drill vs Missed Words SM-2 SRS Deck */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2 text-xs">
          <button
            type="button"
            onClick={() => setSubMode('drill')}
            className={`px-3.5 py-2 rounded-lg font-bold flex items-center gap-1.5 transition-all ${
              subMode === 'drill'
                ? isFrench
                  ? 'bg-sky-600 text-white shadow-sm'
                  : 'bg-indigo-600 text-white shadow-sm'
                : 'border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>{isFrench ? 'French Spelling Crucible' : 'English Spelling Crucible'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSubMode('srs');
              fetchSrsQueue();
            }}
            className={`px-3.5 py-2 rounded-lg font-bold flex items-center gap-1.5 transition-all ${
              subMode === 'srs'
                ? 'bg-amber-600 text-white shadow-sm'
                : 'border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
            }`}
          >
            <Brain className="w-3.5 h-3.5" />
            <span>Missed Words SRS</span>
            <span className="px-1.5 py-0.5 rounded bg-black/20 text-[10px] font-mono">
              {srsQueue.dueCount || 0} due
            </span>
          </button>
        </div>

        {session && subMode === 'drill' && (
          <div className="flex items-center gap-2 text-[11px] text-slate-400 font-mono">
            <span>Lv {session.level}</span>
            <span>•</span>
            <span>{session.timePressurePct}% pressure</span>
            {session.offlineFallback && (
              <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-400 font-semibold">
                Cached Offline Mode
              </span>
            )}
          </div>
        )}
      </div>

      {/* MODE A: LIVE SPELLING CRUCIBLE */}
      {subMode === 'drill' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-6 shadow-sm space-y-5">
          {drillError && (
            <div className="p-4 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-500 text-xs flex items-center justify-between gap-3">
              <span>{drillError}</span>
              <button
                type="button"
                onClick={initSession}
                className="px-3 py-1 rounded bg-rose-600 text-white font-bold uppercase text-[10px]"
              >
                Retry
              </button>
            </div>
          )}

          {isLoadingSession && (
            <div className="py-10 text-center text-xs text-slate-400 font-mono">
              Fetching dynamic frequency-graded words...
            </div>
          )}

          {/* Pre-Drill Ready State */}
          {!isLoadingSession && session && !isDrillActive && !result && (
            <div className="text-center space-y-4 py-4">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                {isFrench ? 'French Orthography Session' : 'English Spelling Session'} // Level{' '}
                {session.level}
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                8 words fetched dynamically at runtime. Missed words are automatically saved to your
                SM-2 review deck with breakdown, meaning, example, and audio. Every word answered—right
                or wrong—can be inspected for dictionary meaning & use case.
              </p>
              {session.recycledCount > 0 && (
                <span className="inline-block px-2.5 py-1 rounded bg-amber-500/15 text-amber-500 text-[10px] font-bold uppercase">
                  Recycled {session.recycledCount} SRS due word(s)
                </span>
              )}
              <div>
                <button
                  type="button"
                  onClick={() => {
                    setIsDrillActive(true);
                    setCurrentIdx(0);
                    setUserAnswers([]);
                    setInputValue('');
                  }}
                  className="px-6 py-2.5 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950 font-bold text-xs uppercase tracking-wider inline-flex items-center gap-2 hover:opacity-90"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Start Spelling Session</span>
                </button>
              </div>
            </div>
          )}

          {/* Active Question Card */}
          {isDrillActive && session?.questions?.[currentIdx] && (
            <div className="space-y-5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>
                  Word <strong className="text-slate-900 dark:text-white">{currentIdx + 1}</strong> /{' '}
                  {session.questions.length}
                </span>
                <span className="flex items-center gap-1 font-mono font-bold text-amber-500">
                  <Timer className="w-3.5 h-3.5" />
                  {(timeRemainingMs / 1000).toFixed(1)}s
                </span>
              </div>

              <div className="text-center space-y-3 py-2">
                <button
                  type="button"
                  onClick={() =>
                    speakWord(
                      session.questions[currentIdx].spokenWord,
                      session.questions[currentIdx].audioUrl
                    )
                  }
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-sky-500/40 bg-sky-500/10 text-sky-600 dark:text-sky-400 text-xs font-bold uppercase tracking-wider"
                >
                  <Volume2 className="w-4 h-4" />
                  <span>Pronounce Word</span>
                </button>

                <div className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white max-w-lg mx-auto">
                  "
                  {session.questions[currentIdx].englishMeaning ||
                    session.questions[currentIdx].definition ||
                    session.questions[currentIdx].prompt}
                  "
                </div>

                {session.questions[currentIdx].phonetic && (
                  <p className="text-xs font-mono text-slate-400">
                    {session.questions[currentIdx].phonetic}
                  </p>
                )}
              </div>

              <div className="max-w-md mx-auto space-y-3">
                <input
                  ref={inputRef}
                  type="text"
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      submitQuestionAnswer(false);
                    }
                  }}
                  placeholder={isFrench ? 'Tapez le mot exact...' : 'Type exact spelling...'}
                  className="w-full text-center py-2.5 px-4 text-xl font-mono font-bold rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                />

                {isFrench && (
                  <div className="flex items-center justify-center gap-1 flex-wrap">
                    {FRENCH_ACCENTS.map((ch) => (
                      <button
                        key={ch}
                        type="button"
                        onClick={() => {
                          setInputValue((p) => p + ch);
                          inputRef.current?.focus();
                        }}
                        className="w-7 h-7 rounded border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 font-bold text-xs"
                      >
                        {ch}
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex justify-center">
                  <button
                    type="button"
                    onClick={() => submitQuestionAnswer(false)}
                    className="px-5 py-2 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950 font-bold text-xs uppercase tracking-wider"
                  >
                    Submit Answer [Enter]
                  </button>
                </div>
              </div>
            </div>
          )}

          {isSubmitting && (
            <div className="py-10 text-center text-xs text-slate-400 font-mono">
              Grading answers & updating SM-2 Missed Words deck...
            </div>
          )}

          {/* Post-Session Results + "Meaning / Use Case" Button on EVERY Word (Right & Wrong) */}
          {result && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                <div>
                  <span className="text-[10px] font-mono uppercase text-slate-400 block">
                    Session Complete
                  </span>
                  <span className="text-xl font-bold text-slate-900 dark:text-white">
                    {result.correctCount} / {result.totalQuestions} (
                    {Math.round(result.accuracy * 100)}%)
                  </span>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  {result.savedMissedCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setSubMode('srs');
                        fetchSrsQueue();
                      }}
                      className="px-3 py-1.5 rounded-lg bg-amber-500/15 text-amber-500 font-bold"
                    >
                      Study {result.savedMissedCount} Missed Word(s) in SRS →
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={initSession}
                    className="px-3.5 py-1.5 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950 font-bold inline-flex items-center gap-1.5"
                  >
                    <span>Next Session</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                {result.breakdown.map((item) => {
                  const cleanKey = String(item.expectedAnswer || '').trim().toLowerCase();
                  const usage = usageByWord[cleanKey];
                  const isLoadingThis = loadingUsageWord === cleanKey;

                  return (
                    <div
                      key={item.id}
                      className={`p-3.5 rounded-xl border text-xs space-y-2 ${
                        item.isCorrect
                          ? 'border-emerald-500/25 bg-emerald-500/5'
                          : 'border-rose-500/25 bg-rose-500/5'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          {item.isCorrect ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                          ) : (
                            <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
                          )}
                          <span className="font-mono font-bold text-sm text-slate-900 dark:text-white">
                            {item.expectedAnswer}
                          </span>
                          {!item.isCorrect && (
                            <span className="text-rose-500 font-mono text-[11px]">
                              (you typed: {item.submittedAnswer || 'blank'})
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => speakWord(item.expectedAnswer)}
                            className="p-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                            title="Listen"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            disabled={isLoadingThis}
                            onClick={() => handleLookupMeaningUsage(item.expectedAnswer)}
                            className="px-2.5 py-1 rounded-md border border-sky-500/40 bg-sky-500/10 text-sky-600 dark:text-sky-400 font-bold text-[11px] hover:bg-sky-500/20 inline-flex items-center gap-1"
                          >
                            <Sparkles className="w-3 h-3" />
                            <span>{isLoadingThis ? 'Loading...' : 'Meaning / Use Case'}</span>
                          </button>
                        </div>
                      </div>

                      {!item.isCorrect && item.why && (
                        <p className="text-[11px] text-rose-500 flex items-center gap-1.5">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>{item.why}</span>
                        </p>
                      )}

                      {usage && (
                        <div className="p-3 rounded-lg bg-white/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 space-y-1.5 text-[11px]">
                          <div>
                            <strong className="text-slate-700 dark:text-slate-200">Meaning:</strong>{' '}
                            <span className="text-slate-600 dark:text-slate-300">{usage.meaning}</span>
                            {usage.ipa && (
                              <span className="ml-2 font-mono text-sky-500">{usage.ipa}</span>
                            )}
                          </div>
                          {usage.useCase && (
                            <div>
                              <strong className="text-slate-700 dark:text-slate-200">
                                Use Case:
                              </strong>{' '}
                              <span className="text-slate-600 dark:text-slate-300">
                                {usage.useCase}
                              </span>
                            </div>
                          )}
                          {usage.exampleSentence && (
                            <div className="italic text-slate-500">
                              " {usage.exampleSentence} "
                            </div>
                          )}
                          {usage.spellingBreakdown && (
                            <div className="font-mono text-amber-500">
                              Breakdown: {usage.spellingBreakdown}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* MODE B: MISSED WORDS SM-2 SPACED REPETITION DECK */}
      {subMode === 'srs' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Missed Words // SM-2 Spaced Repetition Deck
              </h3>
              <p className="text-xs text-slate-400">
                Due now: <strong className="text-amber-500">{srsQueue.dueCount || 0}</strong> •
                Total saved: <strong>{srsQueue.totalSaved || 0}</strong>
              </p>
            </div>
            <button
              type="button"
              onClick={fetchSrsQueue}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-semibold flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </button>
          </div>

          {isLoadingSrs ? (
            <div className="py-8 text-center text-xs text-slate-400">Loading SRS deck...</div>
          ) : !activeCard ? (
            <div className="py-8 text-center text-xs text-slate-500 space-y-2">
              <p>No missed {language} words recorded yet.</p>
              <p className="text-[11px] text-slate-400">
                When you miss any word in the spelling crucible or dictation, it is automatically
                taught and scheduled here.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Teaching Panel */}
              <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/5 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono uppercase text-amber-500 font-bold">
                    Card {activeCardIdx + 1} of {deckCards.length} • Interval{' '}
                    {activeCard.intervalDays}d • Reps {activeCard.repetitions}
                  </span>
                  <button
                    type="button"
                    onClick={() => speakWord(activeCard.word, activeCard.audioUrl)}
                    className="px-2.5 py-1 rounded bg-sky-500/15 text-sky-500 font-bold inline-flex items-center gap-1"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>Listen</span>
                  </button>
                </div>

                <div>
                  <strong className="text-slate-700 dark:text-slate-200">Meaning:</strong>{' '}
                  <span className="text-slate-600 dark:text-slate-300">
                    {activeCard.meaning || activeCard.translation || 'Listen & recall spelling'}
                  </span>
                </div>

                {activeCard.spellingBreakdown && (
                  <div className="font-mono text-amber-500">
                    Spelling Hint: {activeCard.spellingBreakdown}
                  </div>
                )}

                {activeCard.exampleSentence && (
                  <div className="italic text-slate-500">
                    Example: "{activeCard.exampleSentence}"
                  </div>
                )}
              </div>

              {/* Re-Test Form */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleGradeSrsCard(activeCard);
                }}
                className="flex flex-col sm:flex-row gap-2"
              >
                <input
                  type="text"
                  value={srsInput}
                  onChange={(e) => setSrsInput(e.target.value)}
                  placeholder={`Retype "${activeCard.word.slice(0, 1)}..." from memory`}
                  className="flex-1 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-mono font-bold text-sm"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950 font-bold text-xs uppercase"
                >
                  Check & Grade
                </button>
              </form>

              {srsFeedback && (
                <div
                  className={`p-3 rounded-lg border text-xs flex flex-wrap items-center justify-between gap-2 ${
                    srsFeedback.passed
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300'
                      : 'border-rose-500/30 bg-rose-500/10 text-rose-500'
                  }`}
                >
                  <span>
                    {srsFeedback.passed ? 'Recalled cleanly!' : `Expected "${srsFeedback.expected}".`}{' '}
                    Next review in <strong>{srsFeedback.intervalDays} day(s)</strong>.
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSrsFeedback(null);
                      setSrsInput('');
                      if (activeCardIdx + 1 < deckCards.length) {
                        setActiveCardIdx((p) => p + 1);
                      } else {
                        fetchSrsQueue();
                      }
                    }}
                    className="px-3 py-1 rounded bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950 font-bold text-[11px] inline-flex items-center gap-1"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Next Card</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
