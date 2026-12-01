import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Upload,
  FolderOpen,
  Bookmark,
  Highlighter,
  CheckCircle2,
  Shield,
  ShieldOff,
  Sparkles,
  Calendar,
  Flame,
  ChevronLeft,
  ChevronRight,
  Trash2,
  List,
  Type,
  ArrowLeft,
} from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';

const READER_THEMES = {
  paper: 'bg-[#fcfbf7] text-[#1f2937]',
  sepia: 'bg-[#f4ecd8] text-[#3d2e1e]',
  night: 'bg-[#12141a] text-[#e5e7eb]',
};

export default function LibraryPage() {
  const toast = useToast();
  const [books, setBooks] = useState([]);
  const [settings, setSettings] = useState({
    allowAiReadBookText: false,
    sendTelegramMoral: false,
    fontSizePx: 17,
    lineHeight: 1.7,
    readerTheme: 'paper',
    streakDays: 0,
    totalMinutesRead: 0,
  });
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);

  // Active reader state
  const [activeBook, setActiveBook] = useState(null);
  const [studies, setStudies] = useState([]);
  const [chapterIndex, setChapterIndex] = useState(0);
  const [chapterText, setChapterText] = useState('');
  const [pdfPage, setPdfPage] = useState(1);
  const [pdfTotalPages, setPdfTotalPages] = useState(1);
  const [pdfExtractedText, setPdfExtractedText] = useState('');
  const [showToc, setShowToc] = useState(false);
  const [highlightInput, setHighlightInput] = useState('');

  // Post-chapter 4-stage flow state
  const [activeStudy, setActiveStudy] = useState(null);
  const [studyStage, setStudyStage] = useState(0); // 0=quiz, 1=teaching, 2=exercises, 3=moral
  const [quizAnswers, setQuizAnswers] = useState({});
  const [gradingResult, setGradingResult] = useState(null);
  const [completingChapter, setCompletingChapter] = useState(false);

  const epubMountRef = useRef(null);
  const epubRenditionRef = useRef(null);
  const pdfCanvasRef = useRef(null);
  const pdfDocRef = useRef(null);
  const openStartedAtRef = useRef(Date.now());

  const loadOverview = async () => {
    try {
      const res = await api.get('/reading/overview');
      const d = res.data?.data;
      setBooks(d?.books || []);
      if (d?.settings) setSettings(d.settings);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load Reading library.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

  const updateSettings = async (patch) => {
    try {
      const res = await api.patch('/reading/settings', patch);
      if (res.data?.data) setSettings(res.data.data);
    } catch {
      toast.error('Failed to update reading settings.');
    }
  };

  const uploadBookFile = async (file) => {
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('book', file);
      const res = await api.post('/reading/books/upload', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success(`Added "${res.data?.data?.title || file.name}" to your private shelf.`);
      await loadOverview();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Upload failed. Only valid .epub, .pdf, or .txt files are accepted.');
    } finally {
      setUploading(false);
    }
  };

  const handleOpenLocalFilePicker = async () => {
    if (typeof window !== 'undefined' && typeof window.showOpenFilePicker === 'function') {
      try {
        const [handle] = await window.showOpenFilePicker({
          multiple: false,
          types: [
            {
              description: 'Books (.epub, .pdf, .txt)',
              accept: {
                'application/epub+zip': ['.epub'],
                'application/pdf': ['.pdf'],
                'text/plain': ['.txt'],
              },
            },
          ],
        });
        const file = await handle.getFile();
        await uploadBookFile(file);
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
    }
    document.getElementById('reading-hidden-file-input')?.click();
  };

  const openBook = async (bookSummary) => {
    try {
      const res = await api.get(`/reading/books/${bookSummary._id}`);
      const { book, studies: bookStudies } = res.data?.data || {};
      if (!book) return;
      setActiveBook(book);
      setStudies(bookStudies || []);
      setChapterIndex(book.currentChapterIndex || 0);
      setPdfPage(book.currentPage || 1);
      setActiveStudy(null);
      setGradingResult(null);
      openStartedAtRef.current = Date.now();

      if (book.format === 'txt') {
        const txtRes = await api.get(`/reading/books/${book._id}/chapters/${book.currentChapterIndex || 0}/text`);
        setChapterText(txtRes.data?.data?.text || '');
      }
    } catch {
      toast.error('Could not open book.');
    }
  };

  // Load TXT chapter when chapterIndex changes
  useEffect(() => {
    if (!activeBook || activeBook.format !== 'txt') return;
    api
      .get(`/reading/books/${activeBook._id}/chapters/${chapterIndex}/text`)
      .then((res) => setChapterText(res.data?.data?.text || ''))
      .catch(() => {});
  }, [activeBook?._id, activeBook?.format, chapterIndex]);

  // Mount epub.js dynamically when opening an EPUB
  useEffect(() => {
    if (!activeBook || activeBook.format !== 'epub' || !epubMountRef.current) return undefined;
    let destroyed = false;
    let bookInstance = null;

    (async () => {
      try {
        const [{ default: ePub }, fileResp] = await Promise.all([
          import('epubjs'),
          api.get(`/reading/books/${activeBook._id}/file`, { responseType: 'arraybuffer' }),
        ]);
        if (destroyed || !epubMountRef.current) return;
        epubMountRef.current.innerHTML = '';
        bookInstance = ePub(fileResp.data);
        const rendition = bookInstance.renderTo(epubMountRef.current, {
          width: '100%',
          height: '520px',
          spread: 'none',
        });
        epubRenditionRef.current = rendition;
        rendition.themes.fontSize(`${settings.fontSizePx}px`);
        if (activeBook.positionLocation) {
          await rendition.display(activeBook.positionLocation);
        } else {
          await rendition.display();
        }
        rendition.on('relocated', (loc) => {
          const cfi = loc?.start?.cfi || '';
          const pct = Math.round((loc?.start?.percentage || 0) * 100);
          api.patch(`/reading/books/${activeBook._id}/position`, {
            positionLocation: cfi,
            progressPct: pct,
          }).catch(() => {});
        });
      } catch {
        // Fallback to extracted chapter text if epub rendering fails
        const txtRes = await api
          .get(`/reading/books/${activeBook._id}/chapters/${chapterIndex}/text`)
          .catch(() => null);
        if (!destroyed && txtRes?.data?.data?.text) {
          setChapterText(txtRes.data.data.text);
        }
      }
    })();

    return () => {
      destroyed = true;
      try {
        epubRenditionRef.current?.destroy?.();
        bookInstance?.destroy?.();
      } catch {}
    };
  }, [activeBook?._id, activeBook?.format]);

  // Mount pdfjs-dist dynamically when opening a PDF
  useEffect(() => {
    if (!activeBook || activeBook.format !== 'pdf') return undefined;
    let cancelled = false;

    (async () => {
      try {
        const [pdfjsLib, fileResp] = await Promise.all([
          import('pdfjs-dist'),
          api.get(`/reading/books/${activeBook._id}/file`, { responseType: 'arraybuffer' }),
        ]);
        if (cancelled) return;
        if (pdfjsLib.GlobalWorkerOptions) {
          pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
            'pdfjs-dist/build/pdf.worker.min.mjs',
            import.meta.url
          ).toString();
        }
        const loadingTask = pdfjsLib.getDocument({ data: fileResp.data });
        const pdfDoc = await loadingTask.promise;
        if (cancelled) return;
        pdfDocRef.current = pdfDoc;
        setPdfTotalPages(pdfDoc.numPages);
        await renderPdfPage(pdfDoc, Math.min(pdfPage, pdfDoc.numPages));
      } catch {
        setPdfExtractedText('PDF loaded in fallback mode.');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeBook?._id, activeBook?.format]);

  const renderPdfPage = async (pdfDoc, pageNum) => {
    if (!pdfDoc || !pdfCanvasRef.current) return;
    const page = await pdfDoc.getPage(pageNum);
    const viewport = page.getViewport({ scale: 1.35 });
    const canvas = pdfCanvasRef.current;
    const ctx = canvas.getContext('2d');
    canvas.height = viewport.height;
    canvas.width = viewport.width;
    await page.render({ canvasContext: ctx, viewport }).promise;

    try {
      const content = await page.getTextContent();
      const text = content.items.map((it) => it.str).join(' ');
      setPdfExtractedText(text);
    } catch {}
  };

  useEffect(() => {
    if (activeBook?.format === 'pdf' && pdfDocRef.current) {
      renderPdfPage(pdfDocRef.current, pdfPage);
      const pct = Math.round((pdfPage / Math.max(1, pdfTotalPages)) * 100);
      api
        .patch(`/reading/books/${activeBook._id}/position`, {
          currentPage: pdfPage,
          totalPages: pdfTotalPages,
          progressPct: pct,
          positionLocation: `page:${pdfPage}`,
        })
        .catch(() => {});
    }
  }, [pdfPage]);

  const savePosition = async (nextIdx = chapterIndex) => {
    if (!activeBook) return;
    const elapsedSec = Math.max(5, Math.round((Date.now() - openStartedAtRef.current) / 1000));
    openStartedAtRef.current = Date.now();
    const total = Math.max(1, activeBook.chapters?.length || 1);
    const pct = Math.min(100, Math.round(((nextIdx + 1) / total) * 100));
    try {
      const res = await api.patch(`/reading/books/${activeBook._id}/position`, {
        currentChapterIndex: nextIdx,
        progressPct: pct,
        addedSeconds: elapsedSec,
      });
      if (res.data?.data) setActiveBook(res.data.data);
    } catch {}
  };

  const handleAddBookmark = async () => {
    if (!activeBook) return;
    try {
      const res = await api.post(`/reading/books/${activeBook._id}/bookmarks`, {
        label: activeBook.chapters?.[chapterIndex]?.title || `Page ${pdfPage}`,
        location: activeBook.format === 'pdf' ? `page:${pdfPage}` : `chapter:${chapterIndex}`,
        chapterIndex,
      });
      setActiveBook((prev) => ({ ...prev, bookmarks: [...(prev.bookmarks || []), res.data.data] }));
      toast.success('Bookmark saved.');
    } catch {}
  };

  const handleAddHighlight = async () => {
    if (!activeBook || !highlightInput.trim()) return;
    try {
      const res = await api.post(`/reading/books/${activeBook._id}/highlights`, {
        text: highlightInput.trim(),
        chapterIndex,
      });
      setActiveBook((prev) => ({ ...prev, highlights: [...(prev.highlights || []), res.data.data] }));
      setHighlightInput('');
      toast.success('Highlight saved.');
    } catch {}
  };

  const handleFinishChapter = async () => {
    if (!activeBook) return;
    setCompletingChapter(true);
    try {
      const suppliedText = activeBook.format === 'pdf' ? pdfExtractedText : chapterText;
      const res = await api.post(`/reading/books/${activeBook._id}/chapters/${chapterIndex}/complete`, {
        chapterText: suppliedText,
      });
      const study = res.data?.data?.study;
      setActiveStudy(study);
      setStudyStage(study?.quiz?.length ? 0 : 1);
      setQuizAnswers({});
      setGradingResult(null);
      toast.success(
        res.data?.data?.aiAllowed
          ? 'Chapter study ready: Quiz → Teaching → 3 Exercises → Moral.'
          : 'Chapter completed privately (AI reading is OFF).'
      );
      await loadOverview();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not complete chapter.');
    } finally {
      setCompletingChapter(false);
    }
  };

  const handleGradeQuiz = async () => {
    if (!activeBook || !activeStudy) return;
    try {
      const res = await api.post(`/reading/books/${activeBook._id}/chapters/${chapterIndex}/grade`, {
        answers: quizAnswers,
      });
      setGradingResult(res.data?.data || null);
      if (res.data?.data?.study) setActiveStudy(res.data.data.study);
      toast.success(`Quiz graded: ${res.data?.data?.scorePct ?? 0}%`);
    } catch {
      toast.error('Grading failed.');
    }
  };

  const handleToggleExercise = async (exerciseId, done, sendToCalendar = false) => {
    if (!activeStudy) return;
    try {
      const res = await api.patch(`/reading/studies/${activeStudy._id}/exercises/${exerciseId}`, {
        done,
        sendToCalendar,
      });
      setActiveStudy(res.data?.data || activeStudy);
      if (sendToCalendar) toast.success('Exercise added to your Calendar!');
    } catch {
      toast.error('Could not update exercise.');
    }
  };

  const handleDeleteBook = async (bookId) => {
    try {
      await api.delete(`/reading/books/${bookId}`);
      toast.success('Book removed.');
      await loadOverview();
    } catch {}
  };

  if (loading) {
    return (
      <div className="p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm text-[var(--text-secondary)]">
        Loading Reading shelf...
      </div>
    );
  }

  // =========================================================
  // ACTIVE BOOK READER + POST-CHAPTER 4-STAGE STUDY VIEW
  // =========================================================
  if (activeBook) {
    return (
      <div className="space-y-4 max-w-5xl mx-auto min-w-0" data-testid="reading-active-view">
        {/* Top Reader Bar */}
        <div className="p-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => {
                savePosition();
                setActiveBook(null);
              }}
              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-xs font-semibold inline-flex items-center gap-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Shelf
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-sm sm:text-base font-bold text-[var(--text-primary)] truncate">
                {activeBook.title}
              </h1>
              <p className="text-[11px] text-[var(--text-secondary)] truncate">
                {activeBook.author} • {activeBook.format.toUpperCase()} • {activeBook.progressPct}% complete
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowToc((v) => !v)}
              className="min-h-[36px] px-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-xs inline-flex items-center gap-1"
            >
              <List className="w-3.5 h-3.5" /> TOC
            </button>
            <button
              type="button"
              onClick={handleAddBookmark}
              className="min-h-[36px] px-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-xs inline-flex items-center gap-1"
            >
              <Bookmark className="w-3.5 h-3.5" /> Bookmark
            </button>
            <select
              value={settings.readerTheme}
              onChange={(e) => updateSettings({ readerTheme: e.target.value })}
              className="min-h-[36px] px-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-xs"
              aria-label="Reader theme"
            >
              <option value="paper">Paper</option>
              <option value="sepia">Sepia</option>
              <option value="night">Night</option>
            </select>
            <button
              type="button"
              onClick={() => updateSettings({ fontSizePx: Math.max(13, settings.fontSizePx - 1) })}
              className="min-h-[36px] px-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-xs font-bold"
              title="Smaller text"
            >
              A-
            </button>
            <button
              type="button"
              onClick={() => updateSettings({ fontSizePx: Math.min(26, settings.fontSizePx + 1) })}
              className="min-h-[36px] px-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-xs font-bold"
              title="Larger text"
            >
              A+
            </button>
          </div>
        </div>

        {/* TOC & Bookmarks Drawer */}
        {showToc && (
          <div className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5 max-h-60 overflow-y-auto">
              <p className="text-xs font-bold text-[var(--text-primary)]">Chapters</p>
              {(activeBook.chapters || []).map((ch) => (
                <button
                  key={ch.index}
                  type="button"
                  onClick={() => {
                    setChapterIndex(ch.index);
                    setActiveStudy(null);
                    savePosition(ch.index);
                    setShowToc(false);
                  }}
                  className={`w-full text-left px-3 py-2 rounded-lg text-xs flex items-center justify-between ${
                    chapterIndex === ch.index
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                      : 'hover:bg-[var(--bg-inset)] text-[var(--text-secondary)]'
                  }`}
                >
                  <span className="truncate">{ch.title}</span>
                  {ch.completedAt && <CheckCircle2 className="w-3.5 h-3.5 text-[var(--success)] shrink-0" />}
                </button>
              ))}
            </div>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              <p className="text-xs font-bold text-[var(--text-primary)]">
                Bookmarks ({activeBook.bookmarks?.length || 0}) &amp; Highlights ({activeBook.highlights?.length || 0})
              </p>
              {(activeBook.bookmarks || []).map((b) => (
                <div key={b.id} className="text-xs px-2.5 py-1.5 rounded-lg bg-[var(--bg-inset)]">
                  {b.label}
                </div>
              ))}
              {(activeBook.highlights || []).map((h) => (
                <div key={h.id} className="text-xs px-2.5 py-1.5 rounded-lg bg-[var(--warning-soft)] text-[var(--text-primary)]">
                  &ldquo;{h.text}&rdquo;
                </div>
              ))}
            </div>
          </div>
        )}

        {/* POST-CHAPTER 4-STAGE STUDY FLOW */}
        {activeStudy ? (
          <div
            data-testid="reading-study-flow"
            className="p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                  Chapter Complete: {activeStudy.chapterTitle}
                </h2>
                <span className="inline-block mt-1 px-2 py-0.5 rounded-md bg-[var(--warning-soft)] text-[var(--warning)] text-[11px] font-semibold">
                  {activeStudy.aiGeneratedLabel}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveStudy(null)}
                className="px-3 py-1.5 rounded-xl border border-[var(--border-subtle)] text-xs font-semibold"
              >
                Back to Reader
              </button>
            </div>

            {/* Strict 4-Stage Stepper: Quiz -> Teaching -> 3 Exercises -> Moral */}
            <div className="grid grid-cols-4 gap-1.5">
              {['1. Quiz', '2. Teaching', '3. 3 Exercises', '4. Moral'].map((label, idx) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => setStudyStage(idx)}
                  className={`min-h-[38px] px-2 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                    studyStage === idx
                      ? 'bg-[var(--accent)] text-[var(--text-on-accent)]'
                      : 'bg-[var(--bg-inset)] text-[var(--text-secondary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {studyStage === 0 && (
              <div className="space-y-3">
                {activeStudy.quiz?.length > 0 ? (
                  <>
                    {activeStudy.quiz.map((q, idx) => (
                      <div key={q.id} className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-2">
                        <p className="text-sm font-semibold text-[var(--text-primary)]">
                          {idx + 1}. {q.question}
                        </p>
                        <div className="space-y-1.5">
                          {q.options.map((opt, optIdx) => (
                            <label
                              key={optIdx}
                              className="flex items-start gap-2 text-xs text-[var(--text-secondary)] cursor-pointer"
                            >
                              <input
                                type="radio"
                                name={q.id}
                                checked={Number(quizAnswers[q.id]) === optIdx}
                                onChange={() => setQuizAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                                className="mt-0.5"
                              />
                              <span>{opt}</span>
                            </label>
                          ))}
                        </div>
                        {q.isCorrect !== null && q.isCorrect !== undefined && (
                          <p className={`text-xs font-medium ${q.isCorrect ? 'text-[var(--success)]' : 'text-[var(--danger)]'}`}>
                            {q.isCorrect ? 'Correct!' : `Review: ${q.explanation}`}
                          </p>
                        )}
                      </div>
                    ))}
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={handleGradeQuiz}
                        className="min-h-[42px] px-4 py-2 rounded-xl bg-[var(--accent)] text-[var(--text-on-accent)] text-xs font-semibold"
                      >
                        Grade Quiz
                      </button>
                      <button
                        type="button"
                        onClick={() => setStudyStage(1)}
                        className="min-h-[42px] px-4 py-2 rounded-xl border border-[var(--border-subtle)] text-xs font-semibold"
                      >
                        Next: Plain-Language Teaching →
                      </button>
                    </div>
                    {gradingResult && (
                      <div className="p-3 rounded-xl bg-[var(--info-soft)] text-xs text-[var(--text-primary)]">
                        Score: <strong>{gradingResult.scorePct}%</strong> ({gradingResult.correctCount}/{gradingResult.totalQuestions}).{' '}
                        {gradingResult.wrongReviewItems?.length > 0 &&
                          `${gradingResult.wrongReviewItems.length} missed question(s) saved to your review list.`}
                      </div>
                    )}
                  </>
                ) : (
                  <p className="text-sm text-[var(--text-secondary)]">
                    AI quiz skipped because &ldquo;Allow AI to read uploaded book text&rdquo; is OFF. Continue to Step 2.
                  </p>
                )}
              </div>
            )}

            {studyStage === 1 && (
              <div className="space-y-3">
                <div className="p-4 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] leading-relaxed whitespace-pre-line">
                  {activeStudy.teaching}
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setStudyStage(2)}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-[var(--accent)] text-[var(--text-on-accent)] text-xs font-semibold"
                  >
                    Next: 3 Do-It-Today Exercises →
                  </button>
                </div>
              </div>
            )}

            {studyStage === 2 && (
              <div className="space-y-3">
                {(activeStudy.exercises || []).map((ex) => (
                  <div
                    key={ex.id}
                    className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <label className="flex items-start gap-2.5 cursor-pointer flex-1">
                      <input
                        type="checkbox"
                        checked={Boolean(ex.done)}
                        onChange={(e) => handleToggleExercise(ex.id, e.target.checked, false)}
                        className="mt-1"
                      />
                      <div>
                        <p className={`text-sm font-semibold ${ex.done ? 'line-through text-[var(--text-tertiary)]' : 'text-[var(--text-primary)]'}`}>
                          {ex.title} <span className="text-[11px] font-normal text-[var(--accent)]">({ex.goalLink})</span>
                        </p>
                        <p className="text-xs text-[var(--text-secondary)]">{ex.action}</p>
                      </div>
                    </label>
                    <button
                      type="button"
                      disabled={Boolean(ex.calendarEventId)}
                      onClick={() => handleToggleExercise(ex.id, Boolean(ex.done), true)}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-semibold inline-flex items-center gap-1 shrink-0"
                    >
                      <Calendar className="w-3.5 h-3.5 text-[var(--accent)]" />
                      {ex.calendarEventId ? 'In Calendar' : 'Send to Calendar'}
                    </button>
                  </div>
                ))}
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setStudyStage(3)}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-[var(--accent)] text-[var(--text-on-accent)] text-xs font-semibold"
                  >
                    Next: Chapter Moral →
                  </button>
                </div>
              </div>
            )}

            {studyStage === 3 && (
              <div className="space-y-3">
                <div className="p-5 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] text-base font-display font-semibold text-[var(--text-primary)]">
                  &ldquo;{activeStudy.moral}&rdquo;
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      const nextIdx = Math.min((activeBook.chapters?.length || 1) - 1, chapterIndex + 1);
                      setChapterIndex(nextIdx);
                      setActiveStudy(null);
                      savePosition(nextIdx);
                    }}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-[var(--success)] text-white text-xs font-semibold"
                  >
                    Continue to Next Chapter
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          /* READER SURFACE */
          <div className="space-y-3">
            <div
              className={`p-5 sm:p-8 rounded-2xl border border-[var(--border-subtle)] min-h-[480px] transition-colors ${
                READER_THEMES[settings.readerTheme] || READER_THEMES.paper
              }`}
              style={{ fontSize: `${settings.fontSizePx}px`, lineHeight: settings.lineHeight }}
            >
              {activeBook.format === 'epub' && (
                <div className="space-y-3">
                  <div ref={epubMountRef} className="w-full min-h-[460px] rounded-xl overflow-hidden bg-white" />
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => epubRenditionRef.current?.prev?.()}
                      className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs text-[var(--text-primary)] inline-flex items-center gap-1"
                    >
                      <ChevronLeft className="w-4 h-4" /> Prev Page
                    </button>
                    <button
                      type="button"
                      onClick={() => epubRenditionRef.current?.next?.()}
                      className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs text-[var(--text-primary)] inline-flex items-center gap-1"
                    >
                      Next Page <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {activeBook.format === 'pdf' && (
                <div className="space-y-3 text-center">
                  <canvas ref={pdfCanvasRef} className="max-w-full mx-auto rounded-lg shadow-sm" />
                  <div className="flex items-center justify-center gap-3">
                    <button
                      type="button"
                      disabled={pdfPage <= 1}
                      onClick={() => setPdfPage((p) => Math.max(1, p - 1))}
                      className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs text-[var(--text-primary)]"
                    >
                      Prev Page
                    </button>
                    <span className="text-xs font-mono">
                      Page {pdfPage} / {pdfTotalPages}
                    </span>
                    <button
                      type="button"
                      disabled={pdfPage >= pdfTotalPages}
                      onClick={() => setPdfPage((p) => Math.min(pdfTotalPages, p + 1))}
                      className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs text-[var(--text-primary)]"
                    >
                      Next Page
                    </button>
                  </div>
                </div>
              )}

              {activeBook.format === 'txt' && (
                <article className="max-w-3xl mx-auto whitespace-pre-wrap font-serif">
                  <h2 className="font-display text-xl font-bold mb-4">
                    {activeBook.chapters?.[chapterIndex]?.title || `Chapter ${chapterIndex + 1}`}
                  </h2>
                  {chapterText || 'Empty chapter text.'}
                </article>
              )}
            </div>

            {/* Highlight Quick Save + Chapter Footer */}
            <div className="p-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 flex-1">
                <input
                  type="text"
                  value={highlightInput}
                  onChange={(e) => setHighlightInput(e.target.value)}
                  placeholder="Paste a quote to save as a highlight..."
                  className="flex-1 min-h-[38px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-xs text-[var(--text-primary)]"
                />
                <button
                  type="button"
                  onClick={handleAddHighlight}
                  className="min-h-[38px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Highlighter className="w-3.5 h-3.5" /> Save
                </button>
              </div>

              <div className="flex items-center gap-2">
                {activeBook.format === 'txt' && chapterIndex > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const prev = chapterIndex - 1;
                      setChapterIndex(prev);
                      savePosition(prev);
                    }}
                    className="min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] text-xs font-semibold"
                  >
                    Prev Ch.
                  </button>
                )}
                <button
                  type="button"
                  disabled={completingChapter}
                  onClick={handleFinishChapter}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[var(--accent)] text-[var(--text-on-accent)] text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Sparkles className="w-4 h-4" />
                  {completingChapter ? 'Preparing Study...' : 'Finish Chapter → Quiz & Exercises'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================
  // BOOKSHELF VIEW
  // =========================================================
  return (
    <div className="space-y-5 max-w-6xl mx-auto min-w-0" data-testid="reading-shelf-page">
      <input
        id="reading-hidden-file-input"
        type="file"
        accept=".epub,.pdf,.txt"
        className="hidden"
        onChange={(e) => uploadBookFile(e.target.files?.[0])}
      />

      {/* Header */}
      <div className="p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-sm)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold text-[var(--text-primary)] flex items-center gap-2">
              <BookOpen className="w-6 h-6 text-[var(--accent)]" />
              Reading
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-0.5">
              Private EPUB, PDF &amp; TXT reader with post-chapter quiz, plain-language teaching, 3 today exercises, and moral.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-3 py-1.5 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-semibold inline-flex items-center gap-1">
              <Flame className="w-3.5 h-3.5" />
              {settings.streakDays || 0}d streak • {Math.round(settings.totalMinutesRead || 0)}m read
            </span>
            <button
              type="button"
              disabled={uploading}
              onClick={handleOpenLocalFilePicker}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[var(--accent)] text-[var(--text-on-accent)] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <FolderOpen className="w-4 h-4" />
              {uploading ? 'Uploading...' : 'Add Book (.epub / .pdf / .txt)'}
            </button>
          </div>
        </div>

        {/* AI Privacy Switch */}
        <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            {settings.allowAiReadBookText ? (
              <Shield className="w-4 h-4 text-[var(--success)] shrink-0 mt-0.5" />
            ) : (
              <ShieldOff className="w-4 h-4 text-[var(--warning)] shrink-0 mt-0.5" />
            )}
            <div className="text-xs">
              <p className="font-semibold text-[var(--text-primary)]">
                Allow AI to read uploaded book text: {settings.allowAiReadBookText ? 'ON' : 'OFF (Private)'}
              </p>
              <p className="text-[var(--text-secondary)]">
                Your books are always stored privately per account. When OFF, zero chapter text is sent to any AI model and chapters finish in manual-reflection mode.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => updateSettings({ allowAiReadBookText: !settings.allowAiReadBookText })}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold shrink-0 ${
              settings.allowAiReadBookText
                ? 'bg-[var(--success)] text-white'
                : 'border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
            }`}
          >
            {settings.allowAiReadBookText ? 'Turn AI Reading OFF' : 'Enable AI Chapter Study'}
          </button>
        </div>
      </div>

      {/* Shelf Grid */}
      {books.length === 0 ? (
        <div className="p-10 rounded-2xl border border-dashed border-[var(--border-default)] bg-[var(--bg-surface)] text-center space-y-3">
          <Upload className="w-8 h-8 text-[var(--accent)] mx-auto" />
          <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">Your private bookshelf is empty</h2>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] max-w-md mx-auto">
            Upload an EPUB, PDF, or TXT book from your phone or computer. It stays private to your account and never enters public storage.
          </p>
          <button
            type="button"
            onClick={handleOpenLocalFilePicker}
            className="min-h-[42px] px-5 py-2 rounded-xl bg-[var(--accent)] text-[var(--text-on-accent)] text-xs font-semibold"
          >
            Choose a Book
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {books.map((book) => (
            <div
              key={book._id}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden shadow-[var(--shadow-sm)] flex flex-col"
            >
              <div
                className="h-24 p-4 flex flex-col justify-between text-white"
                style={{ backgroundColor: book.coverAccent || '#6366f1' }}
              >
                <span className="text-[10px] uppercase tracking-wider font-bold bg-black/25 px-2 py-0.5 rounded w-fit">
                  {book.format} • {book.status.replace('_', ' ')}
                </span>
                <h3 className="font-display text-base font-bold line-clamp-2 leading-tight">{book.title}</h3>
              </div>
              <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                <div className="space-y-1.5">
                  <p className="text-xs text-[var(--text-secondary)]">{book.author}</p>
                  <div className="w-full h-2 rounded-full bg-[var(--bg-inset)] overflow-hidden">
                    <div
                      className="h-full bg-[var(--accent)] rounded-full transition-all"
                      style={{ width: `${book.progressPct || 0}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-[var(--text-tertiary)]">
                    {book.progressPct || 0}% complete • {book.chapters?.length || 1} chapters
                  </p>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => openBook(book)}
                    className="flex-1 min-h-[38px] px-3 py-1.5 rounded-xl bg-[var(--accent)] text-[var(--text-on-accent)] text-xs font-semibold"
                  >
                    {book.progressPct > 0 ? 'Continue Reading' : 'Start Reading'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteBook(book._id)}
                    className="min-h-[38px] p-2 rounded-xl border border-[var(--border-subtle)] text-[var(--text-tertiary)] hover:text-[var(--danger)]"
                    title="Delete book"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
