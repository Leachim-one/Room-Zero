import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  BookOpen,
  Sparkles,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Shield,
  Lightbulb,
  Target,
  Dumbbell,
  Compass,
  Award,
} from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import { Tabs, SwipeableTabArea } from '../../components/ui';

const STUDY_TAB_ITEMS = [
  { id: 'quiz', label: '1. Quiz', icon: Target },
  { id: 'teaching', label: '2. Teaching', icon: Lightbulb },
  { id: 'exercises', label: '3. Exercises', icon: Dumbbell },
  { id: 'examples', label: '4. Real-life Examples', icon: Compass },
  { id: 'moral', label: '5. Moral', icon: Award },
];

export default function ChapterStudyView({ bookId, chapterIndex }) {
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const suppliedFromReader = location.state?.suppliedChapterText || '';
  const idx = Math.max(0, Number(chapterIndex) || 0);

  const [book, setBook] = useState(null);
  const [study, setStudy] = useState(null);
  const [aiAllowed, setAiAllowed] = useState(false);
  const [activeTab, setActiveTab] = useState('quiz');
  const [quizAnswers, setQuizAnswers] = useState({});
  const [gradingResult, setGradingResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [generatingAi, setGeneratingAi] = useState(false);
  const [loadingDeeper, setLoadingDeeper] = useState('');
  const [expandedModelAnswers, setExpandedModelAnswers] = useState({});
  const [selfChecks, setSelfChecks] = useState({});
  const [commitmentText, setCommitmentText] = useState('');
  const [savingCommitment, setSavingCommitment] = useState(false);
  const [loadError, setLoadError] = useState('');

  const loadStudy = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const bookRes = await api.get(`/reading/books/${bookId}`);
      const { book: loadedBook, studies } = bookRes.data?.data || {};
      if (!loadedBook) {
        setLoadError('Book not found.');
        setLoading(false);
        return;
      }
      setBook(loadedBook);

      const existing = (studies || []).find((s) => Number(s.chapterIndex) === idx);
      if (
        existing &&
        !(
          existing.mode === 'manual_privacy' &&
          loadedBook.allowAiReadBookText === true
        ) &&
        !(
          existing.mode === 'ai_study' &&
          (!existing.realLifeExamples || existing.realLifeExamples.length === 0)
        )
      ) {
        setStudy(existing);
        setAiAllowed(existing.mode === 'ai_study');
        setCommitmentText(existing.userCommitment || '');
        setActiveTab(existing.quiz?.length ? 'quiz' : 'teaching');
        setLoading(false);
        return;
      }

      const genRes = await api.post(`/reading/books/${bookId}/chapters/${idx}/complete`, {
        chapterText: suppliedFromReader,
        forceRegenerate: Boolean(existing),
      });
      const createdStudy = genRes.data?.data?.study;
      setAiAllowed(Boolean(genRes.data?.data?.aiAllowed));
      setStudy(createdStudy || null);
      setCommitmentText(createdStudy?.userCommitment || '');
      setActiveTab(createdStudy?.quiz?.length ? 'quiz' : 'teaching');
    } catch (err) {
      setLoadError(
        err.response?.data?.message ||
          'Could not generate chapter study right now. Check your connection and retry.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStudy();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookId, idx]);

  const handleEnableAiForBook = async () => {
    setGeneratingAi(true);
    setLoadError('');
    try {
      const res = await api.post(`/reading/books/${bookId}/chapters/${idx}/complete`, {
        chapterText: suppliedFromReader,
        forceRegenerate: true,
        enableBookAi: true,
      });
      const nextStudy = res.data?.data?.study;
      if (nextStudy) {
        setStudy(nextStudy);
        setAiAllowed(true);
        setBook((prev) => (prev ? { ...prev, allowAiReadBookText: true } : prev));
        setCommitmentText(nextStudy.userCommitment || '');
        setActiveTab(nextStudy.quiz?.length ? 'quiz' : 'teaching');
        toast.success('AI teaching enabled and generated for this chapter.');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not enable AI study right now.');
    } finally {
      setGeneratingAi(false);
    }
  };

  const handleGoDeeper = async (mode) => {
    if (!study) return;
    setLoadingDeeper(mode);
    try {
      const res = await api.post(`/reading/books/${bookId}/chapters/${idx}/deeper`, { mode });
      const nextStudy = res.data?.data?.study;
      if (nextStudy) {
        setStudy(nextStudy);
        toast.success(
          mode === 'explain_differently'
            ? 'Fresh analogy added below.'
            : 'Deeper synthesis added below.'
        );
      }
    } catch {
      toast.error('Could not generate deeper explanation right now.');
    } finally {
      setLoadingDeeper('');
    }
  };

  const handleGradeQuiz = async () => {
    if (!study) return;
    try {
      const res = await api.post(`/reading/books/${bookId}/chapters/${idx}/grade`, {
        answers: quizAnswers,
      });
      setGradingResult(res.data?.data || null);
      if (res.data?.data?.study) setStudy(res.data.data.study);
      toast.success(`Quiz graded: ${res.data?.data?.scorePct ?? 0}%`);
    } catch {
      toast.error('Grading failed.');
    }
  };

  const handleToggleExercise = async (exerciseId, done, sendToCalendar = false) => {
    if (!study) return;
    try {
      const res = await api.patch(`/reading/studies/${study._id}/exercises/${exerciseId}`, {
        done,
        sendToCalendar,
      });
      if (res.data?.data) setStudy(res.data.data);
      if (sendToCalendar) toast.success('Exercise added to your Calendar.');
    } catch {
      toast.error('Could not update exercise.');
    }
  };

  const handleSaveCommitment = async (e) => {
    e.preventDefault();
    if (!study) return;
    setSavingCommitment(true);
    try {
      const res = await api.patch(`/reading/studies/${study._id}/commitment`, {
        userCommitment: commitmentText,
      });
      if (res.data?.data) setStudy(res.data.data);
      toast.success("Today's commitment saved.");
    } catch {
      toast.error('Could not save commitment.');
    } finally {
      setSavingCommitment(false);
    }
  };

  const handleContinueNextChapter = async () => {
    const totalChapters = Math.max(1, book?.chapters?.length || 1);
    const nextIdx = Math.min(totalChapters - 1, idx + 1);
    await api
      .patch(`/reading/books/${bookId}/position`, {
        currentChapterIndex: nextIdx,
        progressPct: Math.min(100, Math.round(((nextIdx + 1) / totalChapters) * 100)),
      })
      .catch(() => {});
    navigate(`/reading/${bookId}`);
  };

  if (loading || generatingAi) {
    return (
      <div className="max-w-4xl mx-auto p-6 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
          <Sparkles className="w-4 h-4 text-[var(--accent)] animate-pulse" />
          <span>
            {generatingAi
              ? 'Generating your quiz, lesson, exercises & real-life examples...'
              : 'Preparing chapter study...'}
          </span>
        </div>
        <div className="h-3 w-3/4 rounded bg-[var(--bg-inset)] animate-pulse" />
        <div className="h-24 w-full rounded-xl bg-[var(--bg-inset)] animate-pulse" />
      </div>
    );
  }

  if (loadError || !study) {
    return (
      <div className="max-w-4xl mx-auto p-6 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
        <p className="text-sm text-[var(--danger)]">{loadError || 'Chapter study unavailable.'}</p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={loadStudy}
            className="min-h-[40px] px-4 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" /> Retry
          </button>
          <button
            type="button"
            onClick={() => navigate(`/reading/${bookId}`)}
            className="min-h-[40px] px-4 rounded-[10px] border border-[var(--border-subtle)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Reader
          </button>
        </div>
      </div>
    );
  }

  const isPrivacyOff = study.mode === 'manual_privacy';
  const structured = study.teachingStructured || {};

  const renderEnableAiBanner = () => (
    <div
      data-testid="study-ai-off-banner"
      className="p-4 rounded-[12px] border border-[var(--accent-border)] bg-[var(--accent-tint)] space-y-3"
    >
      <div className="flex items-start gap-2.5">
        <Shield className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            AI reading is currently OFF for this book (manual reflection mode)
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            Only the chapter text you choose to study is sent, solely to generate your teaching content.
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          data-testid="enable-book-ai-btn"
          onClick={handleEnableAiForBook}
          className="min-h-[42px] px-4 py-2 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Sparkles className="w-4 h-4" />
          <span>Enable AI for this book</span>
        </button>
        <button
          type="button"
          onClick={() => navigate('/settings')}
          className="min-h-[42px] px-3.5 py-2 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-secondary)] cursor-pointer"
        >
          Reading AI Settings
        </button>
      </div>
    </div>
  );

  return (
    <div
      data-testid="reading-study-flow"
      className="max-w-4xl mx-auto space-y-4 min-w-0 max-w-full"
    >
      {/* Top Study Bar */}
      <div className="p-4 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-base sm:text-lg font-bold text-[var(--text-primary)] break-words">
              {study.chapterTitle || `Chapter ${idx + 1}`}
            </h1>
            <span className="px-2 py-0.5 rounded-[6px] bg-[var(--accent-tint)] text-[var(--accent-text)] text-[11px] font-semibold">
              {study.aiGeneratedLabel}
            </span>
          </div>
          {book?.title && (
            <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
              {book.title} {book.author ? `· ${book.author}` : ''}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="study-back-to-reader"
            onClick={() => navigate(`/reading/${bookId}`)}
            className="min-h-[38px] px-3 py-1.5 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-xs font-semibold inline-flex items-center gap-1.5 text-[var(--text-primary)] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Reader</span>
          </button>
          <button
            type="button"
            data-testid="study-back-to-shelf"
            onClick={() => navigate('/reading')}
            className="min-h-[38px] px-3 py-1.5 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-xs font-semibold inline-flex items-center gap-1.5 text-[var(--text-secondary)] cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Shelf</span>
          </button>
        </div>
      </div>

      {/* 5-Stage Swipeable Study Body */}
      <div className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
        <Tabs
          sticky
          items={STUDY_TAB_ITEMS}
          activeId={activeTab}
          onChange={setActiveTab}
          ariaLabel="Chapter Study Sections"
          overflowSheetTitle="Study Sections"
        />

        <SwipeableTabArea
          items={STUDY_TAB_ITEMS}
          activeId={activeTab}
          onChange={setActiveTab}
          className="p-4 sm:p-5 space-y-4"
        >
          {activeTab === 'quiz' && (
            <div className="space-y-3">
              {isPrivacyOff ? (
                renderEnableAiBanner()
              ) : study.quiz?.length > 0 ? (
                <>
                  {study.quiz.map((q, qIdx) => (
                    <div
                      key={q.id}
                      className="p-3.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-[var(--text-primary)] flex-1 min-w-0">
                          {qIdx + 1}. {q.question}
                        </p>
                        {q.kind && (
                          <span className="px-2 py-0.5 rounded text-[10px] uppercase tracking-wider font-mono bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] shrink-0">
                            {q.kind}
                          </span>
                        )}
                      </div>
                      <div className="space-y-1.5">
                        {q.options.map((opt, optIdx) => (
                          <label
                            key={optIdx}
                            className="flex items-start gap-2 text-xs text-[var(--text-secondary)] cursor-pointer py-0.5"
                          >
                            <input
                              type="radio"
                              name={q.id}
                              checked={Number(quizAnswers[q.id]) === optIdx}
                              onChange={() =>
                                setQuizAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                              }
                              className="mt-0.5 accent-[var(--accent)]"
                            />
                            <span>{opt}</span>
                          </label>
                        ))}
                      </div>
                      {q.isCorrect !== null && q.isCorrect !== undefined && (
                        <p
                          className={`text-xs font-medium ${
                            q.isCorrect ? 'text-[var(--success)]' : 'text-[var(--danger)]'
                          }`}
                        >
                          {q.isCorrect ? `Correct — ${q.explanation}` : `Review: ${q.explanation}`}
                        </p>
                      )}
                    </div>
                  ))}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleGradeQuiz}
                      className="min-h-[42px] px-4 py-2 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold cursor-pointer"
                    >
                      Grade Quiz ({study.quiz.length} Qs)
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('teaching')}
                      className="min-h-[42px] px-4 py-2 rounded-[10px] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)] cursor-pointer"
                    >
                      Next: Teaching
                    </button>
                  </div>

                  {gradingResult && (
                    <div className="p-3 rounded-[10px] bg-[var(--info-soft)] text-xs text-[var(--text-primary)]">
                      Score: <strong>{gradingResult.scorePct}%</strong> ({gradingResult.correctCount}/
                      {gradingResult.totalQuestions}).{' '}
                      {gradingResult.wrongReviewItems?.length > 0 &&
                        `${gradingResult.wrongReviewItems.length} missed question(s) saved to your review list.`}
                    </div>
                  )}
                </>
              ) : (
                <div className="p-4 rounded-[12px] bg-[var(--bg-inset)] space-y-2 text-xs sm:text-sm text-[var(--text-secondary)]">
                  <p>
                    {aiAllowed
                      ? 'No quiz generated for this section.'
                      : 'AI quiz skipped because AI reading is OFF.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('teaching')}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold cursor-pointer"
                  >
                    Continue to Teaching
                  </button>
                </div>
              )}
            </div>
          )}

          {activeTab === 'teaching' && (
            <div className="space-y-4">
              {isPrivacyOff && renderEnableAiBanner()}

              {structured.summary ? (
                <div className="space-y-3">
                  <div className="p-4 rounded-[12px] bg-[var(--bg-inset)] border border-[var(--border-subtle)] space-y-2">
                    <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">
                      Patient Lesson Summary
                    </h2>
                    <p className="text-sm text-[var(--text-primary)] leading-relaxed">
                      {structured.summary}
                    </p>
                  </div>

                  {Array.isArray(structured.keyIdeas) && structured.keyIdeas.length > 0 && (
                    <div className="p-4 rounded-[12px] bg-[var(--bg-inset)] border border-[var(--border-subtle)] space-y-2">
                      <h3 className="font-display text-xs uppercase tracking-wider font-bold text-[var(--text-secondary)]">
                        Core Ideas
                      </h3>
                      <ul className="space-y-1.5 text-sm text-[var(--text-primary)]">
                        {structured.keyIdeas.map((idea, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <CheckCircle2 className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
                            <span>{idea}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {structured.howAuthorArgues && (
                    <div className="p-4 rounded-[12px] bg-[var(--bg-inset)] border border-[var(--border-subtle)] space-y-1.5">
                      <h3 className="font-display text-xs uppercase tracking-wider font-bold text-[var(--text-secondary)]">
                        How the Author Builds the Case
                      </h3>
                      <p className="text-sm text-[var(--text-primary)] leading-relaxed">
                        {structured.howAuthorArgues}
                      </p>
                    </div>
                  )}

                  {structured.criticalTake && (
                    <div className="p-4 rounded-[12px] bg-[var(--warning-soft)] border border-[var(--border-subtle)] space-y-1.5">
                      <h3 className="font-display text-xs uppercase tracking-wider font-bold text-[var(--warning)]">
                        Nuance & Critical Take
                      </h3>
                      <p className="text-sm text-[var(--text-primary)] leading-relaxed">
                        {structured.criticalTake}
                      </p>
                    </div>
                  )}

                  {structured.deeperExplanation && (
                    <div className="p-4 rounded-[12px] bg-[var(--accent-tint)] border border-[var(--accent-border)] space-y-1.5">
                      <h3 className="font-display text-xs uppercase tracking-wider font-bold text-[var(--accent)]">
                        Deep Intuition & Systems Analogy
                      </h3>
                      <p className="text-sm text-[var(--text-primary)] leading-relaxed whitespace-pre-line">
                        {structured.deeperExplanation}
                      </p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-4 rounded-[12px] bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] leading-relaxed whitespace-pre-line">
                  {study.teaching}
                </div>
              )}

              {!isPrivacyOff && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      data-testid="study-go-deeper-btn"
                      disabled={Boolean(loadingDeeper)}
                      onClick={() => handleGoDeeper('go_deeper')}
                      className="min-h-[40px] px-3.5 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-xs font-semibold text-[var(--text-primary)] cursor-pointer disabled:opacity-60"
                    >
                      {loadingDeeper === 'go_deeper' ? 'Thinking...' : 'Go deeper'}
                    </button>
                    <button
                      type="button"
                      data-testid="study-explain-differently-btn"
                      disabled={Boolean(loadingDeeper)}
                      onClick={() => handleGoDeeper('explain_differently')}
                      className="min-h-[40px] px-3.5 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-xs font-semibold text-[var(--text-primary)] cursor-pointer disabled:opacity-60"
                    >
                      {loadingDeeper === 'explain_differently'
                        ? 'Reframing...'
                        : 'Explain differently'}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('exercises')}
                    className="min-h-[42px] px-4 py-2 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold cursor-pointer"
                  >
                    Next: Exercises
                  </button>
                </div>
              )}
            </div>
          )}

          {activeTab === 'exercises' && (
            <div className="space-y-3">
              {isPrivacyOff && renderEnableAiBanner()}
              {(study.exercises || []).map((ex) => {
                const showModel = Boolean(expandedModelAnswers[ex.id]);
                return (
                  <div
                    key={ex.id}
                    className="p-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-2.5"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                      <label className="flex items-start gap-2.5 cursor-pointer flex-1 min-w-0">
                        <input
                          type="checkbox"
                          checked={Boolean(ex.done)}
                          onChange={(e) => handleToggleExercise(ex.id, e.target.checked, false)}
                          className="mt-1 accent-[var(--accent)]"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p
                              className={`text-sm font-semibold ${
                                ex.done
                                  ? 'line-through text-[var(--text-muted)]'
                                  : 'text-[var(--text-primary)]'
                              }`}
                            >
                              {ex.title}
                            </p>
                            {ex.kind && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] uppercase font-mono bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                                {ex.kind.replace('_', ' ')}
                              </span>
                            )}
                            <span className="text-[11px] font-medium text-[var(--accent-text)]">
                              ({ex.goalLink})
                            </span>
                          </div>
                          <p className="text-xs text-[var(--text-secondary)] mt-1">{ex.action}</p>
                        </div>
                      </label>
                      <button
                        type="button"
                        disabled={Boolean(ex.calendarEventId)}
                        onClick={() => handleToggleExercise(ex.id, Boolean(ex.done), true)}
                        className="min-h-[38px] px-3 py-1.5 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60"
                      >
                        <Calendar className="w-3.5 h-3.5 text-[var(--accent)]" />
                        <span>{ex.calendarEventId ? 'In Calendar' : 'Send to Calendar'}</span>
                      </button>
                    </div>

                    {Array.isArray(ex.steps) && ex.steps.length > 0 && (
                      <ol className="list-decimal list-inside space-y-1 text-xs text-[var(--text-secondary)] pl-6">
                        {ex.steps.map((st, sIdx) => (
                          <li key={sIdx}>{st}</li>
                        ))}
                      </ol>
                    )}

                    {Array.isArray(ex.selfCheck) && ex.selfCheck.length > 0 && (
                      <div className="pl-6 space-y-1">
                        {ex.selfCheck.map((item, cIdx) => {
                          const key = `${ex.id}_${cIdx}`;
                          return (
                            <label
                              key={key}
                              className="flex items-center gap-2 text-[11px] text-[var(--text-secondary)] cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={Boolean(selfChecks[key])}
                                onChange={(e) =>
                                  setSelfChecks((prev) => ({
                                    ...prev,
                                    [key]: e.target.checked,
                                  }))
                                }
                                className="accent-[var(--success)]"
                              />
                              <span>Check: {item}</span>
                            </label>
                          );
                        })}
                      </div>
                    )}

                    {ex.modelAnswer && (
                      <div className="pl-6">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedModelAnswers((prev) => ({
                              ...prev,
                              [ex.id]: !prev[ex.id],
                            }))
                          }
                          className="text-xs font-semibold text-[var(--accent)] inline-flex items-center gap-1 cursor-pointer"
                        >
                          {showModel ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          <span>{showModel ? 'Hide Model Answer' : 'Show Model Answer'}</span>
                        </button>
                        {showModel && (
                          <p className="mt-1.5 p-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]">
                            {ex.modelAnswer}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setActiveTab('examples')}
                  className="min-h-[42px] px-4 py-2 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold cursor-pointer"
                >
                  Next: Real-life Examples
                </button>
              </div>
            </div>
          )}

          {activeTab === 'examples' && (
            <div className="space-y-3">
              {isPrivacyOff ? (
                renderEnableAiBanner()
              ) : (study.realLifeExamples || []).length > 0 ? (
                <>
                  {study.realLifeExamples.map((exm, i) => (
                    <div
                      key={exm.id || i}
                      className="p-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-2"
                    >
                      <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
                        {i + 1}. {exm.title}
                      </h3>
                      <div className="space-y-1.5 text-xs sm:text-sm">
                        <p className="text-[var(--text-secondary)]">
                          <strong className="text-[var(--text-primary)]">Situation:</strong>{' '}
                          {exm.scenario}
                        </p>
                        <p className="text-[var(--text-secondary)]">
                          <strong className="text-[var(--text-primary)]">Apply the Chapter:</strong>{' '}
                          {exm.howPrincipleApplies}
                        </p>
                        {exm.outcome && (
                          <p className="text-[var(--success)] font-medium">
                            Outcome: {exm.outcome}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setActiveTab('moral')}
                      className="min-h-[42px] px-4 py-2 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold cursor-pointer"
                    >
                      Next: Chapter Moral
                    </button>
                  </div>
                </>
              ) : (
                <p className="text-xs text-[var(--text-secondary)]">
                  Real-life scenarios will appear here once generated for this chapter.
                </p>
              )}
            </div>
          )}

          {activeTab === 'moral' && (
            <div className="space-y-4">
              <div className="p-5 rounded-[12px] bg-[var(--accent-tint)] border border-[var(--accent-border)] text-base font-display font-semibold text-[var(--text-primary)]">
                &ldquo;{study.moral}&rdquo;
              </div>

              <form
                onSubmit={handleSaveCommitment}
                className="p-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-2.5"
              >
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--text-primary)] block">
                    {study.commitmentPrompt ||
                      "Today's Commitment: What single concrete step will you finish before bed?"}
                  </span>
                  <textarea
                    rows={2}
                    value={commitmentText}
                    onChange={(e) => setCommitmentText(e.target.value)}
                    placeholder="Write your concrete commitment for today..."
                    className="w-full p-2.5 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-sm text-[var(--text-primary)]"
                  />
                </label>
                <button
                  type="submit"
                  disabled={savingCommitment || !commitmentText.trim()}
                  className="min-h-[40px] px-4 py-1.5 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {savingCommitment ? 'Saving...' : "Save Today's Commitment"}
                </button>
              </form>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => navigate(`/reading/${bookId}`)}
                  className="min-h-[42px] px-4 py-2 rounded-[10px] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)] cursor-pointer"
                >
                  Back to Reader
                </button>
                <button
                  type="button"
                  onClick={handleContinueNextChapter}
                  className="min-h-[42px] px-4 py-2 rounded-[10px] bg-[var(--success)] text-white text-xs font-semibold cursor-pointer"
                >
                  Continue to Next Chapter
                </button>
              </div>
            </div>
          )}
        </SwipeableTabArea>
      </div>
    </div>
  );
}
