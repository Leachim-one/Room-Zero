import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Calendar, BookOpen } from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';

const STUDY_TABS = ['1. Quiz', '2. Teaching', '3. 3 Exercises', '4. Moral'];

export default function ChapterStudyView({ bookId, chapterIndex }) {
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const suppliedFromReader = location.state?.suppliedChapterText || '';
  const idx = Math.max(0, Number(chapterIndex) || 0);

  const [book, setBook] = useState(null);
  const [study, setStudy] = useState(null);
  const [aiAllowed, setAiAllowed] = useState(false);
  const [studyStage, setStudyStage] = useState(0);
  const [quizAnswers, setQuizAnswers] = useState({});
  const [gradingResult, setGradingResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError('');

    (async () => {
      try {
        const bookRes = await api.get(`/reading/books/${bookId}`);
        if (!active) return;
        const { book: loadedBook, studies } = bookRes.data?.data || {};
        if (!loadedBook) {
          setLoadError('Book not found.');
          setLoading(false);
          return;
        }
        setBook(loadedBook);

        const existing = (studies || []).find((s) => Number(s.chapterIndex) === idx);
        if (existing) {
          setStudy(existing);
          setStudyStage(existing.quiz?.length ? 0 : 1);
          setLoading(false);
          return;
        }

        const genRes = await api.post(`/reading/books/${bookId}/chapters/${idx}/complete`, {
          chapterText: suppliedFromReader,
        });
        if (!active) return;
        const createdStudy = genRes.data?.data?.study;
        setAiAllowed(Boolean(genRes.data?.data?.aiAllowed));
        setStudy(createdStudy || null);
        setStudyStage(createdStudy?.quiz?.length ? 0 : 1);
      } catch (err) {
        if (active) {
          setLoadError(err.response?.data?.message || 'Could not load chapter study.');
        }
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [bookId, idx]);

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

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto p-6 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm text-[var(--text-secondary)]">
        Preparing chapter study...
      </div>
    );
  }

  if (loadError || !study) {
    return (
      <div className="max-w-4xl mx-auto p-6 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
        <p className="text-sm text-[var(--danger)]">{loadError || 'Chapter study unavailable.'}</p>
        <button
          type="button"
          onClick={() => navigate(`/reading/${bookId}`)}
          className="min-h-[40px] px-4 rounded-[10px] border border-[var(--border-subtle)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Reader
        </button>
      </div>
    );
  }

  return (
    <div
      data-testid="reading-study-flow"
      className="max-w-4xl mx-auto space-y-4 min-w-0"
    >
      {/* Top Study Bar */}
      <div className="p-4 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-base sm:text-lg font-bold text-[var(--text-primary)] truncate">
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

      {/* 4-Stage Study Body */}
      <div className="p-4 sm:p-5 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          {STUDY_TABS.map((label, stageIdx) => (
            <button
              key={label}
              type="button"
              onClick={() => setStudyStage(stageIdx)}
              className={`min-h-[40px] px-2.5 py-1.5 rounded-[10px] text-xs font-semibold transition-colors cursor-pointer ${
                studyStage === stageIdx
                  ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                  : 'bg-[var(--bg-inset)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {studyStage === 0 && (
          <div className="space-y-3">
            {study.quiz?.length > 0 ? (
              <>
                {study.quiz.map((q, qIdx) => (
                  <div
                    key={q.id}
                    className="p-3.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-2"
                  >
                    <p className="text-sm font-semibold text-[var(--text-primary)]">
                      {qIdx + 1}. {q.question}
                    </p>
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
                            onChange={() => setQuizAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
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
                        {q.isCorrect ? 'Correct.' : `Review: ${q.explanation}`}
                      </p>
                    )}
                  </div>
                ))}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={handleGradeQuiz}
                    className="min-h-[42px] px-4 py-2 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold cursor-pointer"
                  >
                    Grade Quiz
                  </button>
                  <button
                    type="button"
                    onClick={() => setStudyStage(1)}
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
                    : 'AI quiz skipped because "Allow AI to read uploaded book text" is OFF.'}
                </p>
                <button
                  type="button"
                  onClick={() => setStudyStage(1)}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold cursor-pointer"
                >
                  Continue to Teaching
                </button>
              </div>
            )}
          </div>
        )}

        {studyStage === 1 && (
          <div className="space-y-3">
            <div className="p-4 rounded-[12px] bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] leading-relaxed whitespace-pre-line">
              {study.teaching}
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setStudyStage(2)}
                className="min-h-[42px] px-4 py-2 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold cursor-pointer"
              >
                Next: 3 Today Exercises
              </button>
            </div>
          </div>
        )}

        {studyStage === 2 && (
          <div className="space-y-3">
            {(study.exercises || []).map((ex) => (
              <div
                key={ex.id}
                className="p-3.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <label className="flex items-start gap-2.5 cursor-pointer flex-1">
                  <input
                    type="checkbox"
                    checked={Boolean(ex.done)}
                    onChange={(e) => handleToggleExercise(ex.id, e.target.checked, false)}
                    className="mt-1 accent-[var(--accent)]"
                  />
                  <div>
                    <p
                      className={`text-sm font-semibold ${
                        ex.done ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {ex.title}{' '}
                      <span className="text-[11px] font-normal text-[var(--accent-text)]">
                        ({ex.goalLink})
                      </span>
                    </p>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5">{ex.action}</p>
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
            ))}
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setStudyStage(3)}
                className="min-h-[42px] px-4 py-2 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold cursor-pointer"
              >
                Next: Chapter Moral
              </button>
            </div>
          </div>
        )}

        {studyStage === 3 && (
          <div className="space-y-4">
            <div className="p-5 rounded-[12px] bg-[var(--accent-tint)] border border-[var(--accent-border)] text-base font-display font-semibold text-[var(--text-primary)]">
              &ldquo;{study.moral}&rdquo;
            </div>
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
      </div>
    </div>
  );
}
