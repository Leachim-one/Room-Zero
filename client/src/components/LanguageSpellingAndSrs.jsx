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
import TimePressureChip from './TimePressureChip';
import voiceAudioService from '../services/voiceAudioService';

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
    if (!text) return;
    voiceAudioService.speakLanguageWord(text, isFrench ? 'french' : 'english');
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
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <button
            type="button"
            onClick={() => setSubMode('drill')}
            className={`min-h-[44px] px-4 py-2 rounded-[var(--r-md)] font-semibold inline-flex items-center gap-2 transition-colors ${
              subMode === 'drill'
                ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                : 'border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <BookOpen className="w-4 h-4 shrink-0" />
            <span>{isFrench ? 'French Spelling Crucible' : 'English Spelling Crucible'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSubMode('srs');
              fetchSrsQueue();
            }}
            className={`min-h-[44px] px-4 py-2 rounded-[var(--r-md)] font-semibold inline-flex items-center gap-2 transition-colors ${
              subMode === 'srs'
                ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                : 'border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Brain className="w-4 h-4 shrink-0" />
            <span>Missed Words SRS</span>
            <span
              className={`px-2 py-0.5 rounded-[var(--r-sm)] text-xs rz-num font-semibold ${
                subMode === 'srs'
                  ? 'bg-black/20 text-[var(--accent-ink)]'
                  : 'bg-[var(--bg-inset)] text-[var(--text-secondary)]'
              }`}
            >
              {srsQueue.dueCount || 0} due
            </span>
          </button>
        </div>

        {session && subMode === 'drill' && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 text-xs text-[var(--text-secondary)]">
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <span className="min-h-[44px] px-3.5 py-2 rounded-[var(--r-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold rz-num inline-flex items-center">
                Lv {session.level}
              </span>
              {session.offlineFallback && (
                <span className="min-h-[44px] px-3.5 py-2 rounded-[var(--r-md)] border border-[var(--warning-border)] bg-[var(--warning-tint)] text-[var(--warning-text)] font-semibold inline-flex items-center">
                  Cached Offline Mode
                </span>
              )}
            </div>
            <div className="w-full sm:flex-1 sm:max-w-sm min-w-0">
              <TimePressureChip
                pressurePct={session.timePressurePct}
                variant="compact"
                testId="spelling-pressure-chip"
              />
            </div>
          </div>
        )}
      </div>

      {/* MODE A: LIVE SPELLING CRUCIBLE */}
      {subMode === 'drill' && (
        <div className="rounded-[var(--r-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 shadow-[var(--shadow-sm)] space-y-5">
          {drillError && (
            <div className="p-4 rounded-[var(--r-md)] border border-[var(--danger-border)] bg-[var(--danger-tint)] text-[var(--danger-text)] text-xs flex flex-wrap items-center justify-between gap-3">
              <span>{drillError}</span>
              <button
                type="button"
                onClick={initSession}
                className="min-h-[44px] px-4 py-2 rounded-[var(--r-md)] bg-[var(--danger)] text-[var(--accent-fg)] font-semibold text-xs"
              >
                Retry
              </button>
            </div>
          )}

          {isLoadingSession && (
            <div className="py-10 text-center text-sm text-[var(--text-secondary)]">
              Fetching dynamic frequency-graded words...
            </div>
          )}

          {/* Pre-Drill Ready State */}
          {!isLoadingSession && session && !isDrillActive && !result && (
            <div className="text-center space-y-4 py-4">
              <h3 className="text-xl font-bold text-[var(--text-primary)] font-display">
                {isFrench ? 'French Orthography Session' : 'English Spelling Session'} · Level{' '}
                {session.level}
              </h3>
              <p className="text-sm text-[var(--text-secondary)] max-w-md mx-auto leading-relaxed">
                8 words fetched dynamically at runtime. Missed words are automatically saved to your
                SM-2 review deck with breakdown, meaning, example, and audio. Every word answered—right
                or wrong—can be inspected for dictionary meaning &amp; use case.
              </p>
              {session.recycledCount > 0 && (
                <span className="inline-block px-3 py-1 rounded-[var(--r-sm)] border border-[var(--warning-border)] bg-[var(--warning-tint)] text-[var(--warning-text)] text-xs font-semibold">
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
                  className="min-h-[44px] px-6 py-2.5 rounded-[var(--r-md)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] font-semibold text-sm inline-flex items-center gap-2 transition-colors"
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
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span>
                  Word <strong className="text-[var(--text-primary)] rz-num">{currentIdx + 1}</strong> /{' '}
                  <span className="rz-num">{session.questions.length}</span>
                </span>
                <span className="flex items-center gap-1.5 rz-mono font-bold text-sm text-[var(--warning-text)]">
                  <Timer className="w-4 h-4" />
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
                  className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2 rounded-full border border-[var(--info-border)] bg-[var(--info-tint)] text-[var(--info-text)] text-sm font-semibold hover:opacity-90 transition-opacity"
                >
                  <Volume2 className="w-4 h-4" />
                  <span>Pronounce Word</span>
                </button>

                <div className="text-lg sm:text-xl font-bold text-[var(--text-primary)] max-w-lg mx-auto">
                  "
                  {session.questions[currentIdx].englishMeaning ||
                    session.questions[currentIdx].definition ||
                    session.questions[currentIdx].prompt}
                  "
                </div>

                {session.questions[currentIdx].phonetic && (
                  <p className="text-xs font-mono text-[var(--text-secondary)]">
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
                  className="w-full min-h-[48px] text-center py-2.5 px-4 text-base sm:text-lg font-mono font-semibold rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-inset)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
                />

                {isFrench && (
                  <div className="grid grid-cols-5 min-[360px]:grid-cols-6 gap-1.5">
                    {FRENCH_ACCENTS.map((ch) => (
                      <button
                        key={ch}
                        type="button"
                        onClick={() => {
                          setInputValue((p) => p + ch);
                          inputRef.current?.focus();
                        }}
                        className="min-h-[44px] w-full rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:bg-[var(--bg-inset)] font-semibold text-base transition-colors"
                      >
                        {ch}
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    onClick={() => submitQuestionAnswer(false)}
                    className="min-h-[44px] w-full sm:w-auto px-6 py-2.5 rounded-[var(--r-md)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] font-semibold text-sm transition-colors"
                  >
                    Submit Answer [Enter]
                  </button>
                </div>
              </div>
            </div>
          )}

          {isSubmitting && (
            <div className="py-10 text-center text-sm text-[var(--text-secondary)]">
              Grading answers &amp; updating SM-2 Missed Words deck...
            </div>
          )}

          {/* Post-Session Results + "Meaning / Use Case" Button on EVERY Word (Right & Wrong) */}
          {result && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
                <div>
                  <span className="text-xs font-medium text-[var(--text-secondary)] block">
                    Session Complete
                  </span>
                  <span className="text-xl font-bold text-[var(--text-primary)] rz-num">
                    {result.correctCount} / {result.totalQuestions} (
                    {Math.round(result.accuracy * 100)}%)
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {result.savedMissedCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setSubMode('srs');
                        fetchSrsQueue();
                      }}
                      className="min-h-[44px] px-3.5 py-2 rounded-[var(--r-md)] border border-[var(--warning-border)] bg-[var(--warning-tint)] text-[var(--warning-text)] font-semibold"
                    >
                      Study {result.savedMissedCount} Missed Word(s) in SRS →
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={initSession}
                    className="min-h-[44px] px-4 py-2 rounded-[var(--r-md)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] font-semibold inline-flex items-center gap-1.5"
                  >
                    <span>Next Session</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="space-y-2.5">
                {result.breakdown.map((item) => {
                  const cleanKey = String(item.expectedAnswer || '').trim().toLowerCase();
                  const usage = usageByWord[cleanKey];
                  const isLoadingThis = loadingUsageWord === cleanKey;

                  return (
                    <div
                      key={item.id}
                      className={`p-3.5 rounded-[var(--r-md)] border text-xs space-y-2 ${
                        item.isCorrect
                          ? 'border-[var(--success-border)] bg-[var(--success-tint)]'
                          : 'border-[var(--danger-border)] bg-[var(--danger-tint)]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          {item.isCorrect ? (
                            <CheckCircle2 className="w-4 h-4 text-[var(--success)] shrink-0" />
                          ) : (
                            <XCircle className="w-4 h-4 text-[var(--danger)] shrink-0" />
                          )}
                          <span className="font-mono font-bold text-sm text-[var(--text-primary)]">
                            {item.expectedAnswer}
                          </span>
                          {!item.isCorrect && (
                            <span className="text-[var(--danger-text)] font-mono text-xs">
                              (you typed: {item.submittedAnswer || 'blank'})
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => speakWord(item.expectedAnswer)}
                            className="min-w-[44px] min-h-[44px] p-2 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-inset)] inline-flex items-center justify-center"
                            title="Listen"
                            aria-label={`Pronounce ${item.expectedAnswer}`}
                          >
                            <Volume2 className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            disabled={isLoadingThis}
                            onClick={() => handleLookupMeaningUsage(item.expectedAnswer)}
                            className="min-h-[44px] px-3.5 py-2 rounded-[var(--r-md)] border border-[var(--info-border)] bg-[var(--info-tint)] text-[var(--info-text)] font-semibold text-xs hover:opacity-90 inline-flex items-center gap-1.5"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>{isLoadingThis ? 'Loading...' : 'Meaning / Use Case'}</span>
                          </button>
                        </div>
                      </div>

                      {!item.isCorrect && item.why && (
                        <p className="text-xs text-[var(--danger-text)] flex items-center gap-1.5">
                          <AlertCircle className="w-4 h-4 shrink-0" />
                          <span>{item.why}</span>
                        </p>
                      )}

                      {usage && (
                        <div className="p-3 rounded-[var(--r-md)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-1.5 text-xs">
                          <div>
                            <strong className="text-[var(--text-primary)]">Meaning:</strong>{' '}
                            <span className="text-[var(--text-secondary)]">{usage.meaning}</span>
                            {usage.ipa && (
                              <span className="ml-2 font-mono text-[var(--info-text)]">{usage.ipa}</span>
                            )}
                          </div>
                          {usage.useCase && (
                            <div>
                              <strong className="text-[var(--text-primary)]">
                                Use Case:
                              </strong>{' '}
                              <span className="text-[var(--text-secondary)]">
                                {usage.useCase}
                              </span>
                            </div>
                          )}
                          {usage.exampleSentence && (
                            <div className="italic text-[var(--text-secondary)]">
                              " {usage.exampleSentence} "
                            </div>
                          )}
                          {usage.spellingBreakdown && (
                            <div className="font-mono text-[var(--warning-text)]">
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
        <div className="rounded-[var(--r-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 shadow-[var(--shadow-sm)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
            <div>
              <h3 className="text-lg font-bold text-[var(--text-primary)] font-display">
                Missed Words — SM-2 Spaced Repetition Deck
              </h3>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5 rz-num">
                Due now: <strong className="text-[var(--warning-text)]">{srsQueue.dueCount || 0}</strong> ·
                Total saved: <strong className="text-[var(--text-primary)]">{srsQueue.totalSaved || 0}</strong>
              </p>
            </div>
            <button
              type="button"
              onClick={fetchSrsQueue}
              className="min-h-[44px] px-4 py-2 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:bg-[var(--bg-inset)] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Refresh</span>
            </button>
          </div>

          {isLoadingSrs ? (
            <div className="py-8 text-center text-sm text-[var(--text-secondary)]">Loading SRS deck...</div>
          ) : !activeCard ? (
            <div className="py-8 text-center text-sm text-[var(--text-secondary)] space-y-2">
              <p>No missed {language} words recorded yet.</p>
              <p className="text-xs text-[var(--text-muted)]">
                When you miss any word in the spelling crucible or dictation, it is automatically
                taught and scheduled here.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Teaching Panel */}
              <div className="p-4 rounded-[var(--r-lg)] border border-[var(--warning-border)] bg-[var(--warning-tint)] space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs rz-num font-semibold text-[var(--warning-text)]">
                    Card {activeCardIdx + 1} of {deckCards.length} · Interval{' '}
                    {activeCard.intervalDays}d · Reps {activeCard.repetitions}
                  </span>
                  <button
                    type="button"
                    onClick={() => speakWord(activeCard.word, activeCard.audioUrl)}
                    className="min-h-[44px] px-3.5 py-2 rounded-[var(--r-md)] border border-[var(--info-border)] bg-[var(--bg-surface)] text-[var(--info-text)] font-semibold inline-flex items-center gap-1.5"
                  >
                    <Volume2 className="w-4 h-4" />
                    <span>Listen</span>
                  </button>
                </div>

                <div className="text-sm">
                  <strong className="text-[var(--text-primary)]">Meaning:</strong>{' '}
                  <span className="text-[var(--text-secondary)]">
                    {activeCard.meaning || activeCard.translation || 'Listen & recall spelling'}
                  </span>
                </div>

                {activeCard.spellingBreakdown && (
                  <div className="font-mono text-xs text-[var(--warning-text)]">
                    Spelling Hint: {activeCard.spellingBreakdown}
                  </div>
                )}

                {activeCard.exampleSentence && (
                  <div className="italic text-xs text-[var(--text-secondary)]">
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
                className="flex flex-col sm:flex-row gap-2.5"
              >
                <input
                  type="text"
                  value={srsInput}
                  onChange={(e) => setSrsInput(e.target.value)}
                  placeholder={`Retype "${activeCard.word.slice(0, 1)}..." from memory`}
                  className="flex-1 min-h-[44px] px-4 py-2 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-inset)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] font-mono font-semibold text-base focus:outline-none focus:border-[var(--accent)]"
                />
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2.5 rounded-[var(--r-md)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] font-semibold text-sm shrink-0"
                >
                  Check &amp; Grade
                </button>
              </form>

              {srsFeedback && (
                <div
                  className={`p-3.5 rounded-[var(--r-md)] border text-xs flex flex-wrap items-center justify-between gap-2 ${
                    srsFeedback.passed
                      ? 'border-[var(--success-border)] bg-[var(--success-tint)] text-[var(--success-text)]'
                      : 'border-[var(--danger-border)] bg-[var(--danger-tint)] text-[var(--danger-text)]'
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
                    className="min-h-[44px] px-4 py-2 rounded-[var(--r-md)] bg-[var(--accent)] text-[var(--accent-ink)] font-semibold text-xs inline-flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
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
