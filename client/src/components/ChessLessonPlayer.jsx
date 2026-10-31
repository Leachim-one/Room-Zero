import React, { useState, useEffect, useCallback } from 'react';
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
} from 'lucide-react';
import api from '../api/axios';
import { useToast } from '../context/ToastContext';

export default function ChessLessonPlayer() {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeLesson, setActiveLesson] = useState(null);

  // Lesson board state
  const [chess, setChess] = useState(null);
  const [fen, setFen] = useState('');
  const [isCompleted, setIsCompleted] = useState(false);
  const [feedback, setFeedback] = useState(null); // 'correct' | 'incorrect'

  const fetchCurriculum = useCallback(async () => {
    try {
      const res = await api.get('/chess/lessons');
      setData(res.data.data);
      if (!activeLesson && res.data.data.modules?.[0]?.lessons?.[0]) {
        loadLesson(res.data.data.modules[0].lessons[0]);
      }
    } catch {
      toast.error('Failed to load chess lessons curriculum');
    } finally {
      setLoading(false);
    }
  }, [activeLesson, toast]);

  useEffect(() => {
    fetchCurriculum();
  }, [fetchCurriculum]);

  const loadLesson = (lesson) => {
    setActiveLesson(lesson);
    const instance = new Chess(lesson.fen);
    setChess(instance);
    setFen(instance.fen());
    setIsCompleted(lesson.isCompleted);
    setFeedback(null);
  };

  const handlePieceDrop = (sourceSquare, targetSquare) => {
    if (!chess || !activeLesson || isCompleted) return false;

    try {
      const temp = new Chess(chess.fen());
      const move = temp.move({ from: sourceSquare, to: targetSquare, promotion: 'q' });
      if (!move) return false;

      // Check if move matches any solution move (SAN or UCI)
      const uci = `${sourceSquare}${targetSquare}`;
      const isCorrect =
        activeLesson.solutionMoves.includes(move.san) ||
        activeLesson.solutionMoves.includes(uci);

      if (isCorrect) {
        chess.move({ from: sourceSquare, to: targetSquare, promotion: 'q' });
        setFen(chess.fen());
        setIsCompleted(true);
        setFeedback('correct');
        toast.success('Brilliant move! Lesson completed.');

        // Persist completion
        api.post(`/chess/lessons/${activeLesson.id}/complete`).then(() => {
          fetchCurriculum();
        });
        return true;
      } else {
        setFeedback('incorrect');
        toast.error('Not the best move. Try again!');
        return false;
      }
    } catch {
      return false;
    }
  };

  if (loading) return <div className="chess-loading">Loading curriculum lessons…</div>;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start font-mono">
      {/* Sidebar: Modules & Lessons Navigator */}
      <div className="lg:col-span-4 space-y-4">
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-emerald-500" />
              <span>Lesson Path</span>
            </h3>
            <span className="text-[11px] text-emerald-500 font-bold">
              {data?.completedLessonsCount || 0} / {data?.totalLessons || 0} Done
            </span>
          </div>

          <div className="space-y-3 max-h-[500px] overflow-y-auto pr-1">
            {data?.modules?.map((mod) => (
              <div key={mod.key} className="space-y-1">
                <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-slate-400 font-bold px-1">
                  <span>{mod.title}</span>
                  <span>{mod.completedCount}/{mod.totalCount}</span>
                </div>
                <div className="space-y-1">
                  {mod.lessons.map((les) => (
                    <button
                      key={les.id}
                      onClick={() => loadLesson(les)}
                      className={`w-full text-left p-2 rounded-lg text-xs flex items-center justify-between transition-all ${
                        activeLesson?.id === les.id
                          ? 'border border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold'
                          : 'border border-transparent hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-2 truncate">
                        {les.isCompleted ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        ) : (
                          <div className="w-3.5 h-3.5 rounded-full border border-slate-400 shrink-0" />
                        )}
                        <span className="truncate">{les.title}</span>
                      </div>
                      <ChevronRight className="w-3 h-3 text-slate-400 shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Main: Interactive Lesson Player */}
      <div className="lg:col-span-8 space-y-4">
        {activeLesson && (
          <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 shadow-card space-y-4">
            {/* Title & Module badge */}
            <div className="space-y-1">
              <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-500 font-bold">
                {activeLesson.moduleTitle}
              </span>
              <h2 className="text-lg font-black text-slate-900 dark:text-white">
                {activeLesson.title}
              </h2>
            </div>

            {/* Concept Summary */}
            <p className="text-xs font-sans text-slate-600 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-slate-950/60 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800">
              {activeLesson.summary}
            </p>

            {/* Interactive Board & Instruction */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
              <div className="md:col-span-7 max-w-[380px] mx-auto w-full">
                <Chessboard
                  position={fen}
                  boardOrientation={activeLesson.turn === 'w' ? 'white' : 'black'}
                  onPieceDrop={handlePieceDrop}
                  arePiecesDraggable={!isCompleted}
                  customBoardStyle={{
                    borderRadius: '8px',
                    boxShadow: '0 6px 20px rgba(0,0,0,0.15)',
                  }}
                />
              </div>

              {/* Instruction & Status Column */}
              <div className="md:col-span-5 space-y-3">
                <div className="p-3.5 rounded-xl border border-sky-500/30 bg-sky-500/5 space-y-1">
                  <div className="flex items-center gap-1.5 text-sky-500 font-bold text-xs uppercase">
                    <Lightbulb className="w-3.5 h-3.5" />
                    <span>Your Mission</span>
                  </div>
                  <p className="text-xs font-sans text-slate-700 dark:text-slate-200 leading-relaxed">
                    {activeLesson.instruction}
                  </p>
                </div>

                {/* Feedback Banner */}
                {feedback === 'correct' && (
                  <div className="p-3.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-xs space-y-1 text-emerald-800 dark:text-emerald-300">
                    <div className="flex items-center gap-1.5 font-bold">
                      <Sparkles className="w-4 h-4 text-emerald-500" />
                      <span>Mastered!</span>
                    </div>
                    <p className="font-sans leading-relaxed">{activeLesson.explanation}</p>
                  </div>
                )}

                {feedback === 'incorrect' && (
                  <div className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between">
                    <span>Incorrect move.</span>
                    <button
                      onClick={() => loadLesson(activeLesson)}
                      className="px-2 py-1 rounded bg-rose-500 text-white font-bold text-[10px] flex items-center gap-1"
                    >
                      <RotateCcw className="w-3 h-3" /> Reset
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
