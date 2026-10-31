/**
 * ChessPage.jsx  –  WP5A + WP5B: Chess Lab (Play, Analysis & Coach)
 *
 * WP5A Features:
 *  - Drag-and-drop board via react-chessboard (v4)
 *  - Legal-move highlighting, last-move highlight, promotion dialog
 *  - Stockfish opponent via Web Worker (strength 0–20)
 *  - Adaptive-opponent mode (tracks player Elo)
 *  - Clock presets: 3+2 | 5+0 | 10+0 | 15+10 | unlimited
 *  - Move list (SAN), captured pieces, flip board
 *  - Resign / offer draw / takeback (configurable)
 *  - Save game to server → Elo update
 *
 * WP5B Features:
 *  - Full post-game Stockfish analysis at depth 14 in Web Worker
 *  - Move classifications (best, excellent, good, inaccuracy, mistake, blunder)
 *  - Accuracy % per side, centipawn loss, win-probability delta
 *  - Interactive review with arrow keys, best-move arrow, and principal variation
 *  - Groq AI plain-language mistake explanations grounded in engine facts
 *  - "Your Leaks" profile: top 3 tactical leaks + actionable recommendations
 *  - Dual Mentor & Drill Instructor game debriefs
 */

import React, { useState, useCallback, useEffect, useRef } from 'react';
import { Chessboard } from 'react-chessboard';
import { Chess } from 'chess.js';
import {
  Crown, RefreshCw, RotateCcw, Flag, Handshake,
  ChevronLeft, BarChart2, Settings2, Volume2, VolumeX,
  Trophy, TrendingUp, Clock, Swords, User,
  Bot, ShieldAlert, Sparkles, AlertTriangle, Lightbulb,
  Target, BookOpen
} from 'lucide-react';
import api from '../api/axios';
import { useStockfish, STRENGTH_MAP, strengthLevelFromElo } from '../hooks/useStockfish.js';
import { useChessClock, formatClock, parseTimeControl } from '../hooks/useChessClock.js';
import { useToast } from '../context/ToastContext';
import { analyzeFullGame } from '../services/chessAnalyzer.js';
import ChessGameReview from '../components/ChessGameReview.jsx';
import ChessLessonPlayer from '../components/ChessLessonPlayer.jsx';
import ChessPuzzleTrainer from '../components/ChessPuzzleTrainer.jsx';

// ─── Piece unicode for captured display ───────────────────────────────────────
const PIECE_SYMBOLS = {
  wP: '♙', wN: '♘', wB: '♗', wR: '♖', wQ: '♕',
  bP: '♟', bN: '♞', bB: '♝', bR: '♜', bQ: '♛',
};

const PIECE_VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

const TIME_CONTROLS = ['3+2', '5+0', '10+0', '15+10', 'unlimited'];

// ─── Helpers ─────────────────────────────────────────────────────────────────
function computeCaptured(history) {
  const captured = { white: [], black: [] };
  for (const move of history) {
    if (move.captured) {
      const sym = move.color === 'w' ? move.captured.toLowerCase() : move.captured.toLowerCase();
      if (move.color === 'w') captured.white.push(sym);
      else captured.black.push(sym);
    }
  }
  return captured;
}

function materialAdvantage(captured) {
  const whiteGain = captured.white.reduce((s, p) => s + (PIECE_VALUES[p] || 0), 0);
  const blackGain = captured.black.reduce((s, p) => s + (PIECE_VALUES[p] || 0), 0);
  return { white: whiteGain - blackGain, black: blackGain - whiteGain };
}

function getHighlightSquares(chess, sq) {
  if (!sq) return {};
  const moves = chess.moves({ square: sq, verbose: true });
  const highlights = {};
  for (const m of moves) {
    highlights[m.to] = {
      background: chess.get(m.to)
        ? 'radial-gradient(circle, rgba(0,0,0,0.2) 85%, transparent 85%)'
        : 'radial-gradient(circle, rgba(0,0,0,0.15) 30%, transparent 30%)',
      borderRadius: '50%',
    };
  }
  highlights[sq] = { background: 'rgba(255, 255, 0, 0.4)' };
  return highlights;
}

// ─── Component ───────────────────────────────────────────────────────────────
export default function ChessPage() {
  const toast = useToast();

  // Game state
  const [chess] = useState(() => new Chess());
  const [fen, setFen] = useState(chess.fen());
  const [history, setHistory] = useState([]); // verbose move list
  const [gameStatus, setGameStatus] = useState('idle'); // idle | playing | ended
  const [result, setResult] = useState(null); // { result, reason, message }
  const [lastSavedGame, setLastSavedGame] = useState(null);

  // UI state
  const [boardFlipped, setBoardFlipped] = useState(false);
  const [playerColor, setPlayerColor] = useState('white');
  const [selectedSquare, setSelectedSquare] = useState(null);
  const [highlightSquares, setHighlightSquares] = useState({});
  const [lastMoveSquares, setLastMoveSquares] = useState({});
  const [promotionDialog, setPromotionDialog] = useState(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [takebackEnabled, setTakebackEnabled] = useState(true);
  const [view, setView] = useState('game'); // game | history | leaks | profile

  // Review modal state
  const [reviewingGame, setReviewingGame] = useState(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisProgress, setAnalysisProgress] = useState({ current: 0, total: 0 });

  // Engine settings
  const [timeControl, setTimeControl] = useState('10+0');
  const [strengthIndex, setStrengthIndex] = useState(7); // Solid 1500
  const [adaptiveMode, setAdaptiveMode] = useState(false);
  const [engineThinking, setEngineThinking] = useState(false);

  // Profile / stats / leaks
  const [profile, setProfile] = useState(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Pending promotion move
  const pendingPromoRef = useRef(null);
  const gameRef = useRef(chess);

  // Stockfish hook for playing
  const stockfish = useStockfish({
    skillLevel: STRENGTH_MAP[strengthIndex].skillLevel,
    uciElo: STRENGTH_MAP[strengthIndex].uciElo,
  });

  // Clock
  const clock = useChessClock({
    timeControl,
    onTimeout: useCallback((loserSide) => {
      const r = loserSide === playerColor ? '0-1' : '1-0';
      endGame(r, 'timeout', `${loserSide === 'white' ? 'White' : 'Black'} ran out of time`);
    }, [playerColor]),
  });

  // ─── Load profile ────────────────────────────────────────────────────────
  const fetchProfile = useCallback(() => {
    setProfileLoading(true);
    api.get('/chess/profile')
      .then((r) => setProfile(r.data.data))
      .catch(() => {})
      .finally(() => setProfileLoading(false));
  }, []);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  // ─── Adaptive opponent: sync strength to player Elo ──────────────────────
  useEffect(() => {
    if (!adaptiveMode || !profile) return;
    const idx = strengthLevelFromElo(profile.profile.rating);
    setStrengthIndex(idx);
    stockfish.updateStrength(STRENGTH_MAP[idx].skillLevel, STRENGTH_MAP[idx].uciElo);
  }, [adaptiveMode, profile]);

  // ─── Engine move ─────────────────────────────────────────────────────────
  const makeEngineMove = useCallback(async (currentFen) => {
    setEngineThinking(true);
    const { baseMs } = parseTimeControl(timeControl);
    const movetime = isFinite(baseMs) ? Math.min(3000, baseMs / 20) : 2000;

    try {
      const { bestMove } = await stockfish.getBestMove(currentFen, movetime);
      if (!bestMove || bestMove === '(none)') {
        setEngineThinking(false);
        return;
      }

      const from = bestMove.slice(0, 2);
      const to = bestMove.slice(2, 4);
      const promotion = bestMove.length === 5 ? bestMove[4] : undefined;

      const move = gameRef.current.move({ from, to, promotion: promotion || 'q' });
      if (!move) { setEngineThinking(false); return; }

      const engineColor = playerColor === 'white' ? 'black' : 'white';
      clock.switchClock(engineColor);

      const newFen = gameRef.current.fen();
      setFen(newFen);
      setHistory([...gameRef.current.history({ verbose: true })]);
      setLastMoveSquares({ [from]: { background: 'rgba(255,215,0,0.45)' }, [to]: { background: 'rgba(255,215,0,0.45)' } });
      setSelectedSquare(null);
      setHighlightSquares({});

      playSound(move.captured ? 'capture' : 'move');
      checkGameOver(newFen);
    } catch (err) {
      console.error('[Stockfish error]', err);
    } finally {
      setEngineThinking(false);
    }
  }, [playerColor, stockfish, timeControl, clock]);

  // ─── Game over check ─────────────────────────────────────────────────────
  const checkGameOver = useCallback((currentFen) => {
    const g = gameRef.current;
    if (!g.isGameOver()) return false;

    let r, reason, msg;
    if (g.isCheckmate()) {
      r = g.turn() === 'w' ? '0-1' : '1-0';
      reason = 'checkmate';
      msg = `Checkmate! ${g.turn() === 'b' ? 'White' : 'Black'} wins.`;
    } else if (g.isStalemate()) {
      r = '1/2-1/2'; reason = 'stalemate'; msg = 'Stalemate — draw!';
    } else if (g.isInsufficientMaterial()) {
      r = '1/2-1/2'; reason = 'insufficient_material'; msg = 'Draw by insufficient material.';
    } else if (g.isThreefoldRepetition()) {
      r = '1/2-1/2'; reason = 'threefold_repetition'; msg = 'Draw by threefold repetition.';
    } else if (g.isDraw()) {
      r = '1/2-1/2'; reason = 'fifty_move_rule'; msg = 'Draw by 50-move rule.';
    } else {
      r = '1/2-1/2'; reason = 'draw_agreed'; msg = 'Draw.';
    }

    endGame(r, reason, msg);
    return true;
  }, []);

  const endGame = useCallback((res, reason, message) => {
    clock.stop();
    setGameStatus('ended');
    setResult({ result: res, reason, message });
  }, [clock]);

  // ─── Handle player move ──────────────────────────────────────────────────
  const onSquareClick = useCallback((square) => {
    if (gameStatus !== 'playing') return;
    if (gameRef.current.turn() !== playerColor[0]) return;

    const piece = gameRef.current.get(square);
    if (selectedSquare === square) {
      setSelectedSquare(null);
      setHighlightSquares({});
      return;
    }

    if (selectedSquare) {
      attemptMove(selectedSquare, square);
    } else if (piece && piece.color === playerColor[0]) {
      setSelectedSquare(square);
      setHighlightSquares(getHighlightSquares(gameRef.current, square));
    }
  }, [gameStatus, playerColor, selectedSquare]);

  const onPieceDrop = useCallback((sourceSquare, targetSquare, piece) => {
    if (gameStatus !== 'playing') return false;
    if (gameRef.current.turn() !== playerColor[0]) return false;
    return attemptMove(sourceSquare, targetSquare, piece);
  }, [gameStatus, playerColor]);

  function attemptMove(from, to, piece) {
    const g = gameRef.current;
    const movingPiece = g.get(from);
    if (!movingPiece) { setSelectedSquare(null); setHighlightSquares({}); return false; }

    const isPawnPromotion =
      movingPiece.type === 'p' &&
      ((movingPiece.color === 'w' && to[1] === '8') ||
        (movingPiece.color === 'b' && to[1] === '1'));

    if (isPawnPromotion) {
      pendingPromoRef.current = { from, to };
      setPromotionDialog({ from, to });
      return false;
    }

    return executeMove({ from, to });
  }

  function executeMove({ from, to, promotion = 'q' }) {
    const g = gameRef.current;
    const move = g.move({ from, to, promotion });
    if (!move) {
      setSelectedSquare(null);
      setHighlightSquares({});
      return false;
    }

    const newFen = g.fen();
    setFen(newFen);
    setHistory([...g.history({ verbose: true })]);
    setLastMoveSquares({ [from]: { background: 'rgba(255,215,0,0.45)' }, [to]: { background: 'rgba(255,215,0,0.45)' } });
    setSelectedSquare(null);
    setHighlightSquares({});
    setPromotionDialog(null);
    playSound(move.captured ? 'capture' : 'move');

    clock.switchClock(playerColor);

    if (!checkGameOver(newFen)) {
      setTimeout(() => makeEngineMove(newFen), 250);
    }
    return true;
  }

  function handlePromotion(promotionPiece) {
    const pending = pendingPromoRef.current;
    if (!pending) return;
    const pieceChar = promotionPiece[1].toLowerCase();
    pendingPromoRef.current = null;
    executeMove({ ...pending, promotion: pieceChar });
  }

  // ─── Game controls ───────────────────────────────────────────────────────
  function startGame() {
    chess.reset();
    setFen(chess.fen());
    setHistory([]);
    setResult(null);
    setLastSavedGame(null);
    setLastMoveSquares({});
    setHighlightSquares({});
    setSelectedSquare(null);
    setEngineThinking(false);
    clock.reset();
    setGameStatus('playing');

    if (playerColor === 'black') {
      setTimeout(() => makeEngineMove(chess.fen()), 500);
    }
  }

  function handleResign() {
    if (gameStatus !== 'playing') return;
    const res = playerColor === 'white' ? '0-1' : '1-0';
    endGame(res, 'resignation', 'You resigned. Better luck next time.');
  }

  function handleTakeback() {
    if (!takebackEnabled || history.length < 2 || gameStatus !== 'playing') return;
    chess.undo();
    chess.undo();
    const newFen = chess.fen();
    setFen(newFen);
    setHistory([...chess.history({ verbose: true })]);
    setLastMoveSquares({});
    setSelectedSquare(null);
    setHighlightSquares({});
  }

  function handleOfferDraw() {
    if (history.length < 30) {
      toast.info('The engine declines the draw offer.');
      return;
    }
    endGame('1/2-1/2', 'draw_agreed', 'Draw agreed.');
  }

  // ─── Save game ────────────────────────────────────────────────────────────
  useEffect(() => {
    if (gameStatus !== 'ended' || !result || saving || lastSavedGame) return;
    if (history.length === 0) return;

    const saveGame = async () => {
      setSaving(true);
      try {
        const moves = history.map((m, i) => ({
          moveNumber: Math.floor(i / 2) + 1,
          san: m.san,
          from: m.from,
          to: m.to,
          piece: m.piece,
          captured: m.captured || null,
          fen: m.after || chess.fen(),
          timeSpentMs: 0,
          clockRemainingMs: null,
        }));

        const opponentElo = STRENGTH_MAP[strengthIndex].uciElo;
        const res = await api.post('/chess/game', {
          pgn: chess.pgn(),
          fen: chess.fen(),
          moves,
          color: playerColor,
          opponentElo,
          timeControl,
          result: result.result,
          outcomeReason: result.reason,
          opponentType: adaptiveMode ? 'adaptive_engine' : 'engine',
        });

        const { eloChange, newRating, gameId } = res.data.data;
        const sign = eloChange >= 0 ? '+' : '';
        const msg = `Game saved! Rating: ${newRating} (${sign}${eloChange})`;
        if (eloChange >= 0) toast.success(msg);
        else toast.error(msg);

        setLastSavedGame({
          _id: gameId,
          moves,
          color: playerColor,
          result: result.result,
          outcomeReason: result.reason,
          timeControl,
        });

        fetchProfile();
      } catch (err) {
        toast.error('Failed to save game: ' + (err.message || 'Server error'));
      } finally {
        setSaving(false);
      }
    };

    saveGame();
  }, [gameStatus, result, lastSavedGame, history, saving, playerColor, strengthIndex, timeControl, adaptiveMode, fetchProfile, toast]);

  // ─── Trigger Game Analysis (WP5B) ─────────────────────────────────────────
  const handleAnalyzeGame = async (targetGame) => {
    const gameToAnalyze = targetGame || lastSavedGame;
    if (!gameToAnalyze) return;

    // If game already has analysis, open review immediately
    if (gameToAnalyze.analysis && gameToAnalyze.analysis.moves?.length > 0) {
      setReviewingGame(gameToAnalyze);
      return;
    }

    setIsAnalyzing(true);
    setAnalysisProgress({ current: 0, total: gameToAnalyze.moves?.length || 0 });

    try {
      toast.info('Running Stockfish analysis at depth 14...');
      const fullAnalysis = await analyzeFullGame({
        gameId: gameToAnalyze._id,
        moves: gameToAnalyze.moves,
        depth: 14,
        onProgress: (current, total) => {
          setAnalysisProgress({ current, total });
        },
      });

      toast.success('Game analysis complete! Coach debrief ready.');
      setReviewingGame({
        ...gameToAnalyze,
        analysis: fullAnalysis,
      });
      fetchProfile();
    } catch (err) {
      toast.error('Analysis failed: ' + (err.message || 'Error running Stockfish'));
    } finally {
      setIsAnalyzing(false);
    }
  };

  // ─── Sound ───────────────────────────────────────────────────────────────
  function playSound(type) {
    if (!soundEnabled) return;
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.value = type === 'capture' ? 220 : 440;
      gain.gain.setValueAtTime(0.1, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.1);
      osc.start();
      osc.stop(ctx.currentTime + 0.1);
    } catch {}
  }

  // ─── Derived values ───────────────────────────────────────────────────────
  const captured = computeCaptured(history);
  const advantage = materialAdvantage(captured);
  const isPlayerTurn = gameStatus === 'playing' && gameRef.current.turn() === playerColor[0];
  const opponentColor = playerColor === 'white' ? 'black' : 'white';

  // ─── Render ───────────────────────────────────────────────────────────────
  return (
    <div className="chess-lab">
      <header className="module-header">
        <div className="module-header-title">
          <Crown size={22} />
          <span>Chess Lab</span>
          <span className="module-header-sub">Stockfish Engine & Tactical Coach</span>
        </div>
        <div className="chess-header-actions">
          <button
            className={`chess-tab-btn ${view === 'game' ? 'active' : ''}`}
            onClick={() => setView('game')}
          >
            <Swords size={15} /> Play
          </button>
          <button
            className={`chess-tab-btn ${view === 'puzzles' ? 'active' : ''}`}
            onClick={() => setView('puzzles')}
          >
            <Target size={15} /> Puzzles
          </button>
          <button
            className={`chess-tab-btn ${view === 'learn' ? 'active' : ''}`}
            onClick={() => setView('learn')}
          >
            <BookOpen size={15} /> Learn
          </button>
          <button
            className={`chess-tab-btn ${view === 'history' ? 'active' : ''}`}
            onClick={() => setView('history')}
          >
            <Clock size={15} /> History
          </button>
          <button
            className={`chess-tab-btn ${view === 'leaks' ? 'active' : ''}`}
            onClick={() => setView('leaks')}
          >
            <ShieldAlert size={15} /> Your Leaks
          </button>
          <button
            className={`chess-tab-btn ${view === 'profile' ? 'active' : ''}`}
            onClick={() => setView('profile')}
          >
            <User size={15} /> Profile
          </button>
        </div>
      </header>

      {/* Analysis Running Progress Banner */}
      {isAnalyzing && (
        <div className="my-4 p-4 rounded-xl border border-sky-500/40 bg-sky-500/10 flex items-center justify-between font-mono text-xs">
          <div className="flex items-center gap-3">
            <span className="spinner-dot" />
            <span>
              Analyzing with Stockfish (Depth 14): Move {analysisProgress.current} of {analysisProgress.total}...
            </span>
          </div>
          <span className="font-bold text-sky-500">
            {analysisProgress.total ? Math.round((analysisProgress.current / analysisProgress.total) * 100) : 0}%
          </span>
        </div>
      )}

      {/* Interactive Review Modal */}
      {reviewingGame && (
        <div className="my-6 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-card">
          <ChessGameReview
            game={reviewingGame}
            onClose={() => setReviewingGame(null)}
          />
        </div>
      )}

      {view === 'game' && !reviewingGame && (
        <div className="chess-layout">
          {/* ── Left: board + clocks + captured ── */}
          <div className="chess-board-col">
            {/* Opponent clock */}
            <div className={`chess-clock ${clock.activeSide === opponentColor ? 'chess-clock--active' : ''}`}>
              <span className="chess-clock-side">{opponentColor === 'white' ? '⬜' : '⬛'} Engine</span>
              <span className="chess-clock-time">
                {formatClock(opponentColor === 'white' ? clock.whiteMs : clock.blackMs)}
              </span>
            </div>

            {/* Captured pieces */}
            <div className="chess-captured">
              {captured[playerColor === 'white' ? 'black' : 'white'].map((p, i) => (
                <span key={i} className="chess-piece-symbol">{PIECE_SYMBOLS[`${opponentColor[0]}${p.toUpperCase()}`] || p}</span>
              ))}
              {advantage[opponentColor] > 0 && (
                <span className="chess-material-adv">+{advantage[opponentColor]}</span>
              )}
            </div>

            {/* Board */}
            <div className="chess-board-wrap">
              {engineThinking && (
                <div className="chess-engine-thinking">
                  <span className="spinner-dot" />
                  Engine thinking…
                </div>
              )}
              <Chessboard
                id="main-board"
                position={fen}
                onPieceDrop={onPieceDrop}
                onSquareClick={onSquareClick}
                boardOrientation={boardFlipped ? 'black' : 'white'}
                customSquareStyles={{ ...lastMoveSquares, ...highlightSquares }}
                promotionDialogVariant="vertical"
                onPromotionPieceSelect={handlePromotion}
                showPromotionDialog={!!promotionDialog}
                arePiecesDraggable={isPlayerTurn}
                customBoardStyle={{
                  borderRadius: '6px',
                  boxShadow: '0 4px 24px rgba(0,0,0,0.18)',
                }}
              />
            </div>

            {/* Player's captured */}
            <div className="chess-captured">
              {captured[playerColor].map((p, i) => (
                <span key={i} className="chess-piece-symbol">{PIECE_SYMBOLS[`${playerColor[0]}${p.toUpperCase()}`] || p}</span>
              ))}
              {advantage[playerColor] > 0 && (
                <span className="chess-material-adv">+{advantage[playerColor]}</span>
              )}
            </div>

            {/* Player clock */}
            <div className={`chess-clock ${clock.activeSide === playerColor ? 'chess-clock--active' : ''}`}>
              <span className="chess-clock-side">{playerColor === 'white' ? '⬜' : '⬛'} You</span>
              <span className="chess-clock-time">
                {formatClock(playerColor === 'white' ? clock.whiteMs : clock.blackMs)}
              </span>
            </div>

            {/* Controls */}
            <div className="chess-controls">
              {gameStatus === 'idle' || gameStatus === 'ended' ? (
                <div className="flex flex-col sm:flex-row gap-2 w-full">
                  <button className="btn btn-primary flex-1 flex items-center justify-center gap-2" onClick={startGame}>
                    {gameStatus === 'ended' ? <RefreshCw size={16} /> : <Swords size={16} />}
                    {gameStatus === 'ended' ? 'Play Again' : 'Start Game'}
                  </button>
                  {lastSavedGame && (
                    <button
                      className="btn btn-outline flex-1 flex items-center justify-center gap-2 font-mono text-xs"
                      onClick={() => handleAnalyzeGame(lastSavedGame)}
                      disabled={isAnalyzing}
                    >
                      <Bot size={16} className="text-sky-500" />
                      <span>Review Game (Coach)</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="chess-ingame-controls">
                  <button className="btn btn-ghost chess-ctrl-btn" title="Flip board" onClick={() => setBoardFlipped((f) => !f)}>
                    <RotateCcw size={16} />
                  </button>
                  {takebackEnabled && (
                    <button
                      className="btn btn-ghost chess-ctrl-btn"
                      title="Takeback"
                      onClick={handleTakeback}
                      disabled={history.length < 2}
                    >
                      <ChevronLeft size={16} />
                    </button>
                  )}
                  <button className="btn btn-ghost chess-ctrl-btn" title="Offer draw" onClick={handleOfferDraw}>
                    <Handshake size={16} />
                  </button>
                  <button className="btn btn-danger chess-ctrl-btn" title="Resign" onClick={handleResign}>
                    <Flag size={16} />
                  </button>
                  <button
                    className="btn btn-ghost chess-ctrl-btn"
                    title={soundEnabled ? 'Mute' : 'Unmute'}
                    onClick={() => setSoundEnabled((s) => !s)}
                  >
                    {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
                  </button>
                </div>
              )}
            </div>

            {/* Game result banner */}
            {result && (
              <div className={`chess-result-banner ${result.result === '1/2-1/2' ? 'draw' : result.result === (playerColor === 'white' ? '1-0' : '0-1') ? 'win' : 'loss'}`}>
                <Trophy size={18} />
                <span>{result.message}</span>
                {saving && <span className="chess-saving">Saving…</span>}
              </div>
            )}
          </div>

          {/* ── Right: setup + move list ── */}
          <div className="chess-sidebar">
            {/* Setup panel */}
            {(gameStatus === 'idle' || gameStatus === 'ended') && (
              <div className="chess-setup-panel">
                <h3 className="chess-panel-title"><Settings2 size={15} /> Setup</h3>

                {/* Color */}
                <label className="chess-label">Play as</label>
                <div className="chess-color-toggle">
                  {['white', 'black'].map((c) => (
                    <button
                      key={c}
                      className={`chess-color-btn ${playerColor === c ? 'active' : ''}`}
                      onClick={() => setPlayerColor(c)}
                    >
                      {c === 'white' ? '⬜ White' : '⬛ Black'}
                    </button>
                  ))}
                </div>

                {/* Time control */}
                <label className="chess-label">Time control</label>
                <div className="chess-tc-grid">
                  {TIME_CONTROLS.map((tc) => (
                    <button
                      key={tc}
                      className={`chess-tc-btn ${timeControl === tc ? 'active' : ''}`}
                      onClick={() => setTimeControl(tc)}
                    >
                      {tc}
                    </button>
                  ))}
                </div>

                {/* Opponent strength */}
                <label className="chess-label">
                  Engine strength
                  {adaptiveMode && <span className="chess-adaptive-badge">adaptive</span>}
                </label>
                <div className="chess-strength-row">
                  <input
                    type="range"
                    min={0}
                    max={STRENGTH_MAP.length - 1}
                    value={strengthIndex}
                    onChange={(e) => {
                      setAdaptiveMode(false);
                      setStrengthIndex(+e.target.value);
                    }}
                    className="chess-strength-slider"
                    disabled={adaptiveMode}
                  />
                  <span className="chess-strength-label">{STRENGTH_MAP[strengthIndex].label}</span>
                </div>
                <label className="chess-adaptive-row">
                  <input
                    type="checkbox"
                    checked={adaptiveMode}
                    onChange={(e) => setAdaptiveMode(e.target.checked)}
                  />
                  Adaptive mode (matches my rating)
                </label>

                {/* Options */}
                <label className="chess-adaptive-row">
                  <input
                    type="checkbox"
                    checked={takebackEnabled}
                    onChange={(e) => setTakebackEnabled(e.target.checked)}
                  />
                  Allow takebacks
                </label>
              </div>
            )}

            {/* Move list */}
            <div className="chess-movelist-panel">
              <h3 className="chess-panel-title"><BarChart2 size={15} /> Moves</h3>
              {history.length === 0 ? (
                <p className="chess-movelist-empty">No moves yet.</p>
              ) : (
                <div className="chess-movelist">
                  {Array.from({ length: Math.ceil(history.length / 2) }, (_, i) => {
                    const white = history[i * 2];
                    const black = history[i * 2 + 1];
                    return (
                      <div key={i} className="chess-movelist-row">
                        <span className="chess-move-num">{i + 1}.</span>
                        <span className="chess-move-san">{white?.san}</span>
                        <span className="chess-move-san">{black?.san || ''}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Quick profile strip */}
            {profile && (
              <div className="chess-profile-strip">
                <TrendingUp size={14} />
                <span>Rating: <strong>{profile.profile.rating}</strong></span>
                <span>W{profile.profile.wins} / L{profile.profile.losses} / D{profile.profile.draws}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {view === 'puzzles' && (
        <ChessPuzzleTrainer onRatingUpdate={() => fetchProfile()} />
      )}
      {view === 'learn' && <ChessLessonPlayer />}
      {view === 'history' && (
        <GameHistory
          profile={profile}
          onReviewGame={(game) => handleAnalyzeGame(game)}
        />
      )}
      {view === 'leaks' && <LeaksPanel />}
      {view === 'profile' && <ProfilePanel profile={profile} loading={profileLoading} />}
    </div>
  );
}

// ─── Game History Sub-view ────────────────────────────────────────────────────
function GameHistory({ profile, onReviewGame }) {
  const [games, setGames] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/chess/games?limit=20')
      .then((r) => setGames(r.data.data.games || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const openGameForReview = async (gameId) => {
    try {
      const res = await api.get(`/chess/games/${gameId}`);
      onReviewGame(res.data.data);
    } catch {}
  };

  if (loading) return <div className="chess-loading">Loading game history…</div>;
  if (!games.length) return (
    <div className="chess-empty-state">
      <Clock size={32} />
      <p>No games yet. Play your first game!</p>
    </div>
  );

  return (
    <div className="chess-history">
      <h3 className="chess-section-title">Recent Games</h3>
      <table className="chess-history-table">
        <thead>
          <tr>
            <th>Result</th>
            <th>Color</th>
            <th>Opponent Elo</th>
            <th>Time</th>
            <th>Reason</th>
            <th>Elo Δ</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          {games.map((g) => {
            const won = (g.result === '1-0' && g.color === 'white') || (g.result === '0-1' && g.color === 'black');
            const draw = g.result === '1/2-1/2';
            const cls = won ? 'win' : draw ? 'draw' : 'loss';
            const label = won ? 'Win' : draw ? 'Draw' : 'Loss';
            const sign = g.eloChange >= 0 ? '+' : '';
            const hasAnalysis = Boolean(g.analysis?.completedAt);
            return (
              <tr key={g._id} className={`chess-history-row ${cls}`}>
                <td><span className={`chess-result-badge ${cls}`}>{label}</span></td>
                <td style={{ textTransform: 'capitalize' }}>{g.color}</td>
                <td>{g.opponentElo}</td>
                <td>{g.timeControl}</td>
                <td style={{ textTransform: 'capitalize' }}>{g.outcomeReason?.replace('_', ' ')}</td>
                <td className={`chess-elo-delta ${g.eloChange >= 0 ? 'positive' : 'negative'}`}>
                  {sign}{g.eloChange}
                </td>
                <td>
                  <button
                    onClick={() => openGameForReview(g._id)}
                    className="px-2 py-1 rounded text-xs font-mono font-bold bg-sky-500/10 text-sky-500 hover:bg-sky-500/20 border border-sky-500/30"
                  >
                    {hasAnalysis ? 'Review' : 'Analyze'}
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// ─── Your Leaks Sub-view (WP5B) ──────────────────────────────────────────────
function LeaksPanel() {
  const [leaksData, setLeaksData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/chess/leaks')
      .then((r) => setLeaksData(r.data.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="chess-loading">Analyzing recurring tactical leaks…</div>;
  if (!leaksData || leaksData.totalMistakesAnalyzed === 0) {
    return (
      <div className="chess-empty-state">
        <ShieldAlert size={32} />
        <p>No mistakes detected yet. Play and review games to build your tactical leaks profile.</p>
      </div>
    );
  }

  const { top3, rankedLeaks, totalMistakesAnalyzed } = leaksData;

  return (
    <div className="space-y-6">
      {/* Top 3 Leaks Banner */}
      <div className="p-6 rounded-2xl border border-rose-500/30 bg-rose-500/5 shadow-sm space-y-4 font-mono">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-rose-500" />
            <h3 className="text-base font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
              Primary Tactical Leaks // Top 3
            </h3>
          </div>
          <span className="text-xs text-rose-500 font-bold">
            {totalMistakesAnalyzed} Mistakes Analyzed
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {top3.map((leak, idx) => (
            <div
              key={leak.key}
              className="p-4 rounded-xl border border-rose-500/20 bg-white dark:bg-slate-900/80 space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase text-slate-800 dark:text-slate-100">
                  #{idx + 1} {leak.label}
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] bg-rose-500/20 text-rose-500 font-bold">
                  {leak.count}x
                </span>
              </div>
              <p className="text-xs font-sans text-slate-600 dark:text-slate-400 leading-relaxed">
                {leak.tip}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Full Leak Distribution Table */}
      <div className="chess-history">
        <h3 className="chess-section-title">All Tracked Tactical Mistake Patterns</h3>
        <table className="chess-history-table">
          <thead>
            <tr>
              <th>Pattern Category</th>
              <th>Frequency</th>
              <th>Actionable Prescription</th>
            </tr>
          </thead>
          <tbody>
            {rankedLeaks.map((l) => (
              <tr key={l.key} className="chess-history-row">
                <td className="font-bold text-slate-800 dark:text-slate-200">{l.label}</td>
                <td>
                  <span className="font-bold text-rose-500">{l.count} occurrences</span>
                </td>
                <td className="text-xs font-sans text-slate-600 dark:text-slate-400">{l.tip}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ─── Profile Panel Sub-view ───────────────────────────────────────────────────
function ProfilePanel({ profile, loading }) {
  if (loading) return <div className="chess-loading">Loading profile…</div>;
  if (!profile) return (
    <div className="chess-empty-state">
      <User size={32} />
      <p>No profile yet — play a game first!</p>
    </div>
  );

  const {
    rating,
    bestRating,
    gamesPlayed,
    wins,
    losses,
    draws,
    winRate,
    currentStreak,
    puzzleRating,
    bestPuzzleRating,
    puzzlesSolved,
  } = profile.profile;

  return (
    <div className="chess-profile-panel">
      <h3 className="chess-section-title"><Trophy size={18} /> Chess Profile</h3>
      <div className="chess-profile-grid">
        <div className="chess-stat-card">
          <span className="chess-stat-label">Game Rating</span>
          <span className="chess-stat-value">{rating}</span>
        </div>
        <div className="chess-stat-card">
          <span className="chess-stat-label">Peak Game</span>
          <span className="chess-stat-value">{bestRating}</span>
        </div>
        <div className="chess-stat-card">
          <span className="chess-stat-label">Tactics Rating</span>
          <span className="chess-stat-value text-amber-500">{puzzleRating || 1200}</span>
        </div>
        <div className="chess-stat-card">
          <span className="chess-stat-label">Peak Tactics</span>
          <span className="chess-stat-value">{bestPuzzleRating || 1200}</span>
        </div>
        <div className="chess-stat-card">
          <span className="chess-stat-label">Puzzles Solved</span>
          <span className="chess-stat-value text-emerald-500">{puzzlesSolved || 0}</span>
        </div>
        <div className="chess-stat-card">
          <span className="chess-stat-label">Games Played</span>
          <span className="chess-stat-value">{gamesPlayed}</span>
        </div>
        <div className="chess-stat-card win">
          <span className="chess-stat-label">Wins</span>
          <span className="chess-stat-value">{wins}</span>
        </div>
        <div className="chess-stat-card loss">
          <span className="chess-stat-label">Losses</span>
          <span className="chess-stat-value">{losses}</span>
        </div>
        <div className="chess-stat-card draw">
          <span className="chess-stat-label">Draws</span>
          <span className="chess-stat-value">{draws}</span>
        </div>
        <div className="chess-stat-card">
          <span className="chess-stat-label">Win Rate</span>
          <span className="chess-stat-value">{winRate}%</span>
        </div>
        <div className="chess-stat-card">
          <span className="chess-stat-label">Streak</span>
          <span className="chess-stat-value">{currentStreak} 🔥</span>
        </div>
      </div>
    </div>
  );
}
