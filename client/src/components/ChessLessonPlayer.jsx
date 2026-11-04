import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Chessboard } from 'react-chessboard';
import { Chess } from 'chess.js';
import {
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Sparkles,
  ArrowRight,
  RotateCcw,
  Lightbulb,
  Lock,
  HelpCircle,
  Award,
  Layers,
  ChevronDown,
} from 'lucide-react';
import api from '../api/axios';
import { useToast } from '../context/ToastContext';
import {
  isLegalPromotion,
  extractPromotionPiece,
  usePromotionKeyboard,
} from '../utils/chessPromotion.js';

export default function ChessLessonPlayer({ initialLessonId = null }) {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeLesson, setActiveLesson] = useState(null);
  const activeLessonRef = useRef(null);
  activeLessonRef.current = activeLesson;
  const [expandedModules, setExpandedModules] = useState({});

  // Lesson board state
  const [chess, setChess] = useState(null);
  const [fen, setFen] = useState('');
  const [isCompleted, setIsCompleted] = useState(false);
  const [feedback, setFeedback] = useState(null); // 'correct' | 'incorrect'
  const [selectedSquare, setSelectedSquare] = useState(null);
  const selectedSquareRef = useRef(null);
  selectedSquareRef.current = selectedSquare;
  const [highlightSquares, setHighlightSquares] = useState({});
  const [promotionDialog, setPromotionDialog] = useState(null);
  const pendingPromoRef = useRef(null);

  // Quiz state
  const [selectedQuizIdx, setSelectedQuizIdx] = useState(null);
  const [quizSubmitted, setQuizSubmitted] = useState(false);

  const fetchCurriculum = useCallback(async (preserveLessonId = null) => {
    try {
      const res = await api.get('/chess/lessons');
      const curriculum = res.data.data;
      setData(curriculum);

      // Find lesson to set active
      if (preserveLessonId) {
        for (const mod of curriculum.modules || []) {
          const found = mod.lessons.find((l) => l.id === preserveLessonId);
          if (found) {
            loadLesson(found);
            return;
          }
        }
      }

      if (!activeLessonRef.current && curriculum.modules?.[0]?.lessons?.[0]) {
        loadLesson(curriculum.modules[0].lessons[0]);
      }
    } catch {
      toast.error('Failed to load chess lessons curriculum');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchCurriculum(initialLessonId);
  }, [fetchCurriculum, initialLessonId]);

  const handleCancelPromotion = useCallback(() => {
    pendingPromoRef.current = null;
    selectedSquareRef.current = null;
    setPromotionDialog(null);
    setSelectedSquare(null);
    setHighlightSquares({});
  }, []);

  const loadLesson = (lesson) => {
    if (lesson.isLocked) {
      toast.error('This lesson is locked. Complete preceding exercises to unlock.');
      return;
    }

    handleCancelPromotion();
    setActiveLesson(lesson);
    const instance = new Chess(lesson.fen);
    setChess(instance);
    setFen(instance.fen());
    setIsCompleted(lesson.isCompleted);
    setFeedback(null);
    setSelectedQuizIdx(null);
    setQuizSubmitted(false);

    // Auto-expand active module
    setExpandedModules((prev) => ({ ...prev, [lesson.module]: true }));
  };

  const attemptLessonMove = (from, to, promoChar = 'q') => {
    if (!chess || !activeLesson || isCompleted) return false;

    try {
      const temp = new Chess(chess.fen());
      const move = temp.move({ from, to, promotion: promoChar });
      if (!move) {
        selectedSquareRef.current = null;
        setSelectedSquare(null);
        setHighlightSquares({});
        return false;
      }

      const uciWithPromo = `${from}${to}${move.promotion || promoChar}`.toLowerCase();
      const uciWithoutPromo = `${from}${to}`.toLowerCase();
      const isCorrect = (activeLesson.solutionMoves || []).some(
        (sm) =>
          sm.toLowerCase() === move.san.toLowerCase() ||
          sm.toLowerCase() === uciWithPromo ||
          sm.toLowerCase() === uciWithoutPromo
      );

      if (isCorrect) {
        chess.move({ from, to, promotion: promoChar });
        setFen(chess.fen());
        setIsCompleted(true);
        setFeedback('correct');
        selectedSquareRef.current = null;
        setSelectedSquare(null);
        setHighlightSquares({});
        toast.success('Brilliant move! Interactive position solved.');

        // Persist completion on server
        api.post(`/chess/lessons/${activeLesson.id}/complete`).then(() => {
          fetchCurriculum(activeLesson.id);
        });
        return true;
      } else {
        setFeedback('incorrect');
        selectedSquareRef.current = null;
        setSelectedSquare(null);
        setHighlightSquares({});
        toast.error('Not the best move. Try again!');
        return false;
      }
    } catch {
      return false;
    }
  };

  const handlePromotionCheck = useCallback(
    (sourceSquare, targetSquare) => {
      if (!chess || !activeLesson || isCompleted) return false;
      if (isLegalPromotion(chess, sourceSquare, targetSquare)) {
        pendingPromoRef.current = { from: sourceSquare, to: targetSquare };
        setPromotionDialog({ from: sourceSquare, to: targetSquare });
        return true;
      }
      return false;
    },
    [chess, activeLesson, isCompleted]
  );

  const handlePromotion = useCallback(
    (promotionPiece, promoteFromSquare, promoteToSquare) => {
      if (!promotionPiece) {
        handleCancelPromotion();
        return false;
      }

      const promoChar = extractPromotionPiece(promotionPiece);
      if (!promoChar) {
        handleCancelPromotion();
        return false;
      }

      const from = promoteFromSquare || pendingPromoRef.current?.from;
      const to = promoteToSquare || pendingPromoRef.current?.to;
      if (!from || !to) {
        handleCancelPromotion();
        return false;
      }

      handleCancelPromotion();
      return attemptLessonMove(from, to, promoChar);
    },
    [handleCancelPromotion, chess, activeLesson, isCompleted]
  );

  usePromotionKeyboard({
    isOpen: Boolean(promotionDialog),
    onSelect: (pieceChar) => handlePromotion(pieceChar),
    onCancel: handleCancelPromotion,
  });

  useEffect(() => {
    if (import.meta.env.DEV) {
      window.__lessonTest = {
        getFen: () => (chess ? chess.fen() : ''),
        getActiveLesson: () => activeLesson,
        getIsCompleted: () => isCompleted,
        getPromotionDialog: () => promotionDialog,
        getSelectedSquare: () => selectedSquareRef.current,
        selectSquare: (sq) => onSquareClick(sq),
        clickPiece: (piece, sq) => onSquareClick(sq),
        dropPiece: (src, tgt) => handlePieceDrop(src, tgt),
        loadLesson: (l) => loadLesson(l),
      };
    }
  }, [chess, activeLesson, isCompleted, promotionDialog, loadLesson]);

  const handlePieceDrop = (sourceSquare, targetSquare, piece) => {
    if (!chess || !activeLesson || isCompleted) return false;

    if (isLegalPromotion(chess, sourceSquare, targetSquare)) {
      pendingPromoRef.current = { from: sourceSquare, to: targetSquare };
      setPromotionDialog({ from: sourceSquare, to: targetSquare });
      return false;
    }

    return attemptLessonMove(sourceSquare, targetSquare);
  };

  const onSquareClick = (square) => {
    if (!chess || !activeLesson || isCompleted) return;

    if (promotionDialog) {
      handleCancelPromotion();
      return;
    }

    const turnColor = activeLesson.turn || (chess.turn() === 'w' ? 'white' : 'black');
    const piece = chess.get(square);
    const currentSelected = selectedSquareRef.current;

    if (currentSelected === square) {
      selectedSquareRef.current = null;
      setSelectedSquare(null);
      setHighlightSquares({});
      return;
    }

    if (currentSelected) {
      selectedSquareRef.current = null;
      setSelectedSquare(null);
      if (isLegalPromotion(chess, currentSelected, square)) {
        pendingPromoRef.current = { from: currentSelected, to: square };
        setPromotionDialog({ from: currentSelected, to: square });
        return;
      }
      attemptLessonMove(currentSelected, square);
    } else if (piece && (piece.color === turnColor[0] || piece.color === activeLesson.turn)) {
      selectedSquareRef.current = square;
      setSelectedSquare(square);
      const legalMoves = chess.moves({ square, verbose: true });
      const highlights = {};
      legalMoves.forEach((m) => {
        highlights[m.to] = {
          background: 'radial-gradient(circle, rgba(14, 165, 233, 0.45) 28%, transparent 32%)',
          borderRadius: '50%',
        };
      });
      highlights[square] = { background: 'rgba(14, 165, 233, 0.3)' };
      setHighlightSquares(highlights);
    }
  };

  const handleQuizAnswer = (idx) => {
    if (quizSubmitted) return;
    setSelectedQuizIdx(idx);
    setQuizSubmitted(true);

    if (idx === activeLesson?.quiz?.correctIndex) {
      toast.success('Correct answer! Concept mastered.');
      if (!isCompleted) {
        setIsCompleted(true);
        api.post(`/chess/lessons/${activeLesson.id}/complete`).then(() => {
          fetchCurriculum(activeLesson.id);
        });
      }
    } else {
      toast.error('Not quite right. Review the explanation and takeaways.');
    }
  };

  const handleNextLesson = () => {
    if (!data || !activeLesson) return;
    const allLessons = (data.modules || []).flatMap((m) => m.lessons);
    const currentIndex = allLessons.findIndex((l) => l.id === activeLesson.id);
    if (currentIndex >= 0 && currentIndex + 1 < allLessons.length) {
      const next = allLessons[currentIndex + 1];
      if (!next.isLocked) {
        loadLesson(next);
      } else {
        toast.error('Next lesson is locked.');
      }
    } else {
      toast.success('You have reached the end of the current curriculum!');
    }
  };

  const toggleModule = (modKey) => {
    setExpandedModules((prev) => ({ ...prev, [modKey]: !prev[modKey] }));
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-12 text-slate-400 font-mono text-sm">
        <div className="w-5 h-5 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin mr-3" />
        <span>Loading 42-lesson interactive master curriculum…</span>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start font-mono">
      {/* ── Left Sidebar: Modules & Lessons Tree ── */}
      <div className="lg:col-span-4 space-y-4">
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 shadow-sm space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
            <h3 className="text-xs font-bold uppercase tracking-wider flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-emerald-500" />
              <span>Curriculum Path</span>
            </h3>
            <span className="text-[11px] text-emerald-500 font-bold px-2 py-0.5 rounded-full bg-emerald-500/10">
              {data?.completedLessonsCount || 0} / {data?.totalLessons || 42} Mastered
            </span>
          </div>

          <div className="space-y-2 max-h-[720px] overflow-y-auto pr-1">
            {data?.modules?.map((mod) => {
              const isOpen = expandedModules[mod.key] ?? (activeLesson?.module === mod.key);
              return (
                <div key={mod.key} className="rounded-xl border border-slate-100 dark:border-slate-800/80 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => toggleModule(mod.key)}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-950/60 flex items-center justify-between text-left hover:bg-slate-100 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <div className="flex items-center gap-2">
                      <ChevronDown
                        className={`w-3.5 h-3.5 text-slate-400 transition-transform ${isOpen ? 'rotate-0' : '-rotate-90'}`}
                      />
                      <span className="text-[11px] uppercase tracking-wider font-bold text-slate-700 dark:text-slate-200">
                        {mod.title}
                      </span>
                    </div>
                    <span className="text-[10px] font-bold text-slate-400">
                      {mod.completedCount}/{mod.totalCount} ({mod.progressPct}%)
                    </span>
                  </button>

                  {isOpen && (
                    <div className="p-1.5 space-y-1 bg-white dark:bg-slate-900/40">
                      {mod.lessons.map((les) => {
                        const isCurrent = activeLesson?.id === les.id;
                        return (
                          <button
                            key={les.id}
                            type="button"
                            onClick={() => loadLesson(les)}
                            disabled={les.isLocked}
                            className={`w-full text-left p-2 rounded-lg text-xs flex items-center justify-between transition-all ${
                              isCurrent
                                ? 'border border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold shadow-sm'
                                : les.isLocked
                                ? 'opacity-40 cursor-not-allowed hover:bg-transparent text-slate-400'
                                : 'border border-transparent hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            <div className="flex items-center gap-2 truncate">
                              {les.isCompleted ? (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                              ) : les.isLocked ? (
                                <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              ) : (
                                <div className="w-3.5 h-3.5 rounded-full border border-slate-400 shrink-0" />
                              )}
                              <span className="truncate">{les.title}</span>
                            </div>
                            <ChevronRight className="w-3 h-3 text-slate-400 shrink-0" />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── Right Content: Interactive Lesson Player ── */}
      <div className="lg:col-span-8 space-y-5">
        {activeLesson ? (
          <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 shadow-card space-y-5">
            {/* Header: Module & Lesson Title */}
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-500 font-bold inline-block">
                  {activeLesson.moduleTitle}
                </span>
                <h2 className="text-xl font-black text-slate-900 dark:text-white tracking-tight">
                  {activeLesson.title}
                </h2>
              </div>
              {isCompleted && (
                <div className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-bold">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Mastered</span>
                </div>
              )}
            </div>

            {/* Concept Summary Card */}
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 text-xs font-sans text-slate-700 dark:text-slate-300 leading-relaxed space-y-1.5">
              <div className="text-[10px] font-mono uppercase font-bold text-slate-400 tracking-wider">
                Core Principle & Mechanics
              </div>
              <p>{activeLesson.summary}</p>
            </div>

            {/* Interactive Chessboard & Mission */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
              <div className="md:col-span-7 max-w-[min(390px,calc(100vh-220px))] mx-auto w-full">
                <Chessboard
                  position={fen}
                  boardOrientation={activeLesson.turn === 'w' ? 'white' : 'black'}
                  onPieceDrop={handlePieceDrop}
                  onPieceClick={(piece, square) => onSquareClick(square)}
                  onSquareClick={onSquareClick}
                  customSquareStyles={highlightSquares}
                  promotionDialogVariant="vertical"
                  promotionToSquare={promotionDialog?.to || null}
                  onPromotionCheck={handlePromotionCheck}
                  onPromotionPieceSelect={handlePromotion}
                  showPromotionDialog={Boolean(promotionDialog)}
                  arePiecesDraggable={!isCompleted}
                  customBoardStyle={{
                    borderRadius: '8px',
                    boxShadow: '0 8px 24px rgba(0,0,0,0.12)',
                  }}
                />
                <div className="flex items-center justify-between mt-2 text-[11px] text-slate-400 px-1 font-mono">
                  <span>To move: <strong className="text-slate-700 dark:text-slate-200">{activeLesson.turn === 'w' ? 'White' : 'Black'}</strong></span>
                  <button
                    type="button"
                    onClick={() => loadLesson(activeLesson)}
                    className="flex items-center gap-1 text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    <RotateCcw className="w-3 h-3" /> Reset Board
                  </button>
                </div>
              </div>

              {/* Mission Instruction Column */}
              <div className="md:col-span-5 space-y-3.5">
                <div className="p-4 rounded-xl border border-sky-500/30 bg-sky-500/5 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-sky-500 font-bold text-xs uppercase tracking-wider">
                    <Lightbulb className="w-4 h-4" />
                    <span>Your Mission</span>
                  </div>
                  <p className="text-xs font-sans text-slate-700 dark:text-slate-200 leading-relaxed font-medium">
                    {activeLesson.instruction}
                  </p>
                </div>

                {/* Move Feedback Banner */}
                {feedback === 'correct' && (
                  <div className="p-3.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-xs space-y-1 text-emerald-800 dark:text-emerald-300">
                    <div className="flex items-center gap-1.5 font-bold">
                      <Sparkles className="w-4 h-4 text-emerald-500" />
                      <span>Brilliant Move!</span>
                    </div>
                    <p className="font-sans leading-relaxed text-[11px]">{activeLesson.explanation}</p>
                  </div>
                )}

                {feedback === 'incorrect' && (
                  <div className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between">
                    <span className="text-[11px] font-sans">Not the best move. Try again!</span>
                    <button
                      type="button"
                      onClick={() => loadLesson(activeLesson)}
                      className="px-2 py-1 rounded bg-rose-500 text-white font-bold text-[10px] flex items-center gap-1"
                    >
                      <RotateCcw className="w-3 h-3" /> Retry
                    </button>
                  </div>
                )}

                {/* Key Takeaways */}
                {Array.isArray(activeLesson.takeaways) && activeLesson.takeaways.length > 0 && (
                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 space-y-2">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                      <Award className="w-3.5 h-3.5 text-amber-500" />
                      <span>Key Takeaways</span>
                    </div>
                    <ul className="space-y-1.5 text-[11px] font-sans text-slate-600 dark:text-slate-300">
                      {activeLesson.takeaways.map((point, idx) => (
                        <li key={idx} className="flex items-start gap-1.5 leading-snug">
                          <span className="text-emerald-500 font-bold shrink-0">•</span>
                          <span>{point}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>

            {/* ── Interactive Quiz Section (WP-R4) ── */}
            {activeLesson.quiz && (
              <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 space-y-3.5">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                  <HelpCircle className="w-4 h-4 text-sky-500" />
                  <span>Knowledge Check // Master Quiz</span>
                </div>

                <p className="text-xs font-sans font-bold text-slate-900 dark:text-white leading-relaxed">
                  {activeLesson.quiz.question}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  {activeLesson.quiz.options.map((opt, idx) => {
                    const isSelected = selectedQuizIdx === idx;
                    const isCorrectAnswer = idx === activeLesson.quiz.correctIndex;

                    let btnStyle = 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300';
                    if (quizSubmitted) {
                      if (isCorrectAnswer) {
                        btnStyle = 'border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold';
                      } else if (isSelected && !isCorrectAnswer) {
                        btnStyle = 'border-rose-500 bg-rose-500/10 text-rose-600 dark:text-rose-400 font-bold';
                      } else {
                        btnStyle = 'opacity-50 border-slate-200 dark:border-slate-800 text-slate-400';
                      }
                    }

                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleQuizAnswer(idx)}
                        disabled={quizSubmitted}
                        className={`p-3 rounded-xl border text-xs text-left font-sans transition-all flex items-start gap-2.5 ${btnStyle}`}
                      >
                        <span className="w-5 h-5 rounded-full border border-current flex items-center justify-center font-mono text-[10px] font-bold shrink-0 mt-0.5">
                          {String.fromCharCode(65 + idx)}
                        </span>
                        <span className="leading-snug">{opt}</span>
                      </button>
                    );
                  })}
                </div>

                {quizSubmitted && (
                  <div className={`p-3.5 rounded-xl border text-xs font-sans leading-relaxed ${
                    selectedQuizIdx === activeLesson.quiz.correctIndex
                      ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-700 dark:text-emerald-300'
                      : 'border-rose-500/30 bg-rose-500/5 text-rose-700 dark:text-rose-300'
                  }`}>
                    <strong className="font-mono uppercase text-[10px] block mb-0.5">
                      {selectedQuizIdx === activeLesson.quiz.correctIndex ? '✓ Verified' : '✗ Review Rule'}
                    </strong>
                    {activeLesson.quiz.explanation}
                  </div>
                )}
              </div>
            )}

            {/* Next Lesson Action Bar */}
            <div className="pt-2 flex items-center justify-between border-t border-slate-100 dark:border-slate-800">
              <span className="text-[11px] text-slate-400 font-mono">
                Lesson ID: {activeLesson.id}
              </span>
              <button
                type="button"
                onClick={handleNextLesson}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-200 font-mono text-xs font-bold uppercase tracking-wider flex items-center gap-2 transition-all shadow-sm"
              >
                <span>Next Lesson</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : (
          <div className="p-8 text-center text-slate-400 font-mono text-xs">
            Select a lesson from the curriculum path to begin.
          </div>
        )}
      </div>
    </div>
  );
}
