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
  Target, BookOpen, X, Compass, ArrowRight, Star
} from 'lucide-react';
import api from '../api/axios';
import { useStockfish } from '../hooks/useStockfish.js';
import { useFeatureToggles } from '../context/FeatureTogglesContext.jsx';
import {
  ENGINE_LEVELS,
  CHESS_CHARACTERS,
  ALL_CHESS_MASTERS,
  MAX_ENGINE_LEVEL,
  MAX_RATING_BAR_ELO,
  getEngineConfig,
  getCharacterById,
  findLevelByElo,
  resolvePlayerSide,
  getBoardOrientationConfig,
} from '../config/chessEngineConfig.js';
import {
  getBoardTheme,
  loadStoredBoardTheme,
  saveStoredBoardTheme,
  loadApplyThemeToLearn,
  saveApplyThemeToLearn,
} from '../config/chessBoardThemes.js';
import { useChessClock, formatClock, parseTimeControl } from '../hooks/useChessClock.js';
import { useToast } from '../context/ToastContext';
import { analyzeFullGame } from '../services/chessAnalyzer.js';
import ChessGameReview from '../components/ChessGameReview.jsx';
import ChessLessonPlayer from '../components/ChessLessonPlayer.jsx';
import ChessStyleViewer from '../components/ChessStyleViewer.jsx';
import ChessPuzzleTrainer from '../components/ChessPuzzleTrainer.jsx';
import ChessCharactersView from '../components/chess/ChessCharacterModal.jsx';
import BoardThemePicker from '../components/chess/BoardThemePicker.jsx';
import MasterAvatarSvg from '../components/chess/MasterAvatarSvg.jsx';
import {
  isLegalPromotion,
  extractPromotionPiece,
  usePromotionKeyboard,
} from '../utils/chessPromotion.js';

// ─── Dev Tools Detection ───────────────────────────────────────────────────
const isDevTools = typeof window !== 'undefined' && Boolean(
  window.__ROOM_ZERO_DEV_TOOLS__ || (typeof localStorage !== 'undefined' && localStorage.getItem('room_zero_chess_dev_tools') === 'true')
);

export const STARTING_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

// ─── Piece unicode for captured display ───────────────────────────────────────
const PIECE_SYMBOLS = {
  wP: '♙', wN: '♘', wB: '♗', wR: '♖', wQ: '♕',
  bP: '♟', bN: '♞', bB: '♝', bR: '♜', bQ: '♛',
};

const PIECE_VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

const TIME_CONTROLS = ['1+1', '3+2', '5+0', '10+0', '15+10', 'unlimited'];

export function getCategoryFromTc(tc) {
  if (tc === 'unlimited') return 'unrated';
  if (tc === '1+1') return 'bullet';
  if (tc === '3+2' || tc === '5+0') return 'blitz';
  return 'rapid';
}

export function getCategoryRatingInfo(prof, tc) {
  const cat = getCategoryFromTc(tc);
  if (!prof) return { rating: 400, rd: 350, isProvisional: true, category: cat };
  if (cat === 'bullet') {
    const r = prof.bullet?.rating ?? 400;
    const rd = prof.bullet?.rd ?? 350;
    return { rating: r, rd, isProvisional: rd > 110, category: cat };
  }
  if (cat === 'blitz') {
    const r = prof.blitz?.rating ?? 400;
    const rd = prof.blitz?.rd ?? 350;
    return { rating: r, rd, isProvisional: rd > 110, category: cat };
  }
  if (cat === 'rapid') {
    const r = prof.rapid?.rating ?? prof.rating ?? 400;
    const rd = prof.rapid?.rd ?? prof.rd ?? 350;
    return { rating: r, rd, isProvisional: rd > 110, category: cat };
  }
  const r = prof.rating ?? 400;
  const rd = prof.rd ?? 350;
  return { rating: r, rd, isProvisional: rd > 110, category: 'unrated' };
}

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

function getHighlightSquares(chess, sq, theme = null) {
  if (!sq) return {};
  const moves = chess.moves({ square: sq, verbose: true });
  const highlights = {};
  for (const m of moves) {
    highlights[m.to] = {
      background: chess.get(m.to)
        ? 'radial-gradient(circle, rgba(0,0,0,0.22) 85%, transparent 85%)'
        : 'radial-gradient(circle, rgba(0,0,0,0.18) 30%, transparent 30%)',
      borderRadius: '50%',
    };
  }
  highlights[sq] = { background: theme?.selected || 'rgba(255, 255, 0, 0.4)' };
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

  // UI & Rotation state
  const [boardFlipped, setBoardFlipped] = useState(false);
  const [selectedSide, setSelectedSide] = useState(() => {
    return localStorage.getItem('room_zero_chess_selected_side') || 'white';
  });
  const [playerColor, setPlayerColor] = useState('white');
  const playerColorRef = useRef('white');
  playerColorRef.current = playerColor;
  const selectedSideRef = useRef(selectedSide);
  selectedSideRef.current = selectedSide;
  const userInteractedStrengthRef = useRef(false);
  const userInteractedAdaptiveRef = useRef(false);
  const userInteractedBoardThemeRef = useRef(false);
  const userInteractedLearnThemeRef = useRef(false);
  const [boardThemeId, setBoardThemeId] = useState(() => loadStoredBoardTheme());
  const [applyBoardThemeToLearn, setApplyBoardThemeToLearn] = useState(() => loadApplyThemeToLearn());
  const activeBoardTheme = getBoardTheme(boardThemeId);
  const [autoOrient, setAutoOrient] = useState(() => {
    return localStorage.getItem('room_zero_chess_auto_orient') !== 'false';
  });
  const [rotateEveryMove, setRotateEveryMove] = useState(() => {
    return localStorage.getItem('room_zero_chess_rotate_every_move') === 'true';
  });

  // Modal & drawer states
  const [showMovesDrawer, setShowMovesDrawer] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showResignConfirm, setShowResignConfirm] = useState(false);

  // Dynamic layout & board sizing
  const boardContainerRef = useRef(null);
  const [boardSizePx, setBoardSizePx] = useState(280);
  const [setupBoardSize, setSetupBoardSize] = useState(() => {
    if (typeof window === 'undefined') return 520;
    const w = window.innerWidth;
    if (w >= 1280) return 540;
    if (w >= 1024) return 500;
    if (w >= 768) return 460;
    return Math.min(360, Math.max(280, w - 32));
  });
  const [isLandscape, setIsLandscape] = useState(() => {
    return typeof window !== 'undefined'
      ? window.innerWidth > window.innerHeight && window.innerWidth >= 600
      : true;
  });

  const [selectedSquare, setSelectedSquare] = useState(null);
  const selectedSquareRef = useRef(null);
  selectedSquareRef.current = selectedSquare;
  const lastSelectTsRef = useRef(0);
  const [highlightSquares, setHighlightSquares] = useState({});
  const [lastMoveSquares, setLastMoveSquares] = useState({});
  const [promotionDialog, setPromotionDialog] = useState(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [takebackEnabled, setTakebackEnabled] = useState(true);
  const [view, setView] = useState('game'); // game | masters | puzzles | learn | style | history | leaks | profile
  const { isFeatureEnabled } = useFeatureToggles();
  const puzzlesEnabled = isFeatureEnabled('chess.puzzles');
  const learnEnabled = isFeatureEnabled('chess.learn');
  const styleEnabled = isFeatureEnabled('chess.style');

  useEffect(() => {
    if (view === 'puzzles' && !puzzlesEnabled) setView('game');
    else if (view === 'learn' && !learnEnabled) setView('game');
    else if ((view === 'style' || view === 'leaks') && !styleEnabled) setView('game');
  }, [view, puzzlesEnabled, learnEnabled, styleEnabled]);
  const [selectedLessonId, setSelectedLessonId] = useState(null);
  const [selectedCharacterId, setSelectedCharacterId] = useState(() => {
    return localStorage.getItem('room_zero_chess_character_id') || null;
  });
  const [inspectCharacterId, setInspectCharacterId] = useState(null);
  const takebacksUsedRef = useRef(0);

  // Review modal state
  const [reviewingGame, setReviewingGame] = useState(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisProgress, setAnalysisProgress] = useState({ current: 0, total: 0 });

  // Engine settings (persisted across sessions and saves)
  const [timeControl, setTimeControl] = useState('10+0');
  const [engineLevel, setEngineLevel] = useState(() => {
    const saved = localStorage.getItem('room_zero_chess_engine_level');
    return saved !== null ? Math.min(Math.max(1, Number(saved)), MAX_ENGINE_LEVEL) : 1;
  });
  const [adaptiveMode, setAdaptiveMode] = useState(() => {
    return localStorage.getItem('room_zero_chess_adaptive_mode') === 'true';
  });
  const [engineThinking, setEngineThinking] = useState(false);

  // Profile / stats / leaks
  const [profile, setProfile] = useState(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Pending promotion move
  const pendingPromoRef = useRef(null);
  const gameRef = useRef(chess);
  const engineLevelTimeoutRef = useRef(null);

  // Stockfish hook for playing
  const stockfish = useStockfish({
    initialLevel: engineLevel,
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
      .then((r) => {
        const data = r.data.data;
        setProfile(data);
        const preferredLvl = data?.profile?.savedManualStrength || data?.profile?.engineLevel;
        if (!userInteractedStrengthRef.current && preferredLvl) {
          const dbLvl = Math.min(Math.max(1, preferredLvl), MAX_ENGINE_LEVEL);
          setEngineLevel(dbLvl);
          localStorage.setItem('room_zero_chess_engine_level', String(dbLvl));
        }
        if (!userInteractedAdaptiveRef.current && typeof data?.profile?.adaptiveMode === 'boolean') {
          setAdaptiveMode(data.profile.adaptiveMode);
          localStorage.setItem('room_zero_chess_adaptive_mode', String(data.profile.adaptiveMode));
        }
        if (!userInteractedBoardThemeRef.current && data?.profile?.boardTheme) {
          const resolvedTheme = getBoardTheme(data.profile.boardTheme).id;
          setBoardThemeId(resolvedTheme);
          saveStoredBoardTheme(resolvedTheme);
        }
        if (!userInteractedLearnThemeRef.current && typeof data?.profile?.applyBoardThemeToLearn === 'boolean') {
          setApplyBoardThemeToLearn(data.profile.applyBoardThemeToLearn);
          saveApplyThemeToLearn(data.profile.applyBoardThemeToLearn);
        }
      })
      .catch(() => {})
      .finally(() => setProfileLoading(false));
  }, []);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  // Window resize listener to track landscape vs portrait layout and setup board size
  useEffect(() => {
    const handleResize = () => {
      const w = window.innerWidth;
      setIsLandscape(w > window.innerHeight && w >= 600);
      let s;
      if (w >= 1280) s = 540;
      else if (w >= 1024) s = 500;
      else if (w >= 768) s = 460;
      else s = Math.min(360, Math.max(280, w - 32));
      setSetupBoardSize(s);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Compute dynamic board size via ResizeObserver
  useEffect(() => {
    const target = boardContainerRef.current;
    if (!target) return;

    const updateFromRect = (width, height) => {
      if (!width || !height) return;
      const available = Math.min(width, height);
      const rounded = Math.floor(available / 8) * 8;
      // Minimum 280 px
      const nextSize = Math.max(280, rounded);
      setBoardSizePx((prev) => (Math.abs(prev - nextSize) >= 8 ? nextSize : prev));
    };

    if (target.clientWidth && target.clientHeight) {
      updateFromRect(target.clientWidth, target.clientHeight);
    }

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        updateFromRect(width, height);
      }
    });
    observer.observe(target);

    return () => {
      observer.disconnect();
    };
  }, [gameStatus, view, isLandscape]);

  // Effective board orientation (Black places rank 1 at top so player pieces sit at bottom)
  const orientationMeta = getBoardOrientationConfig({
    playerColor,
    autoOrient,
    boardFlipped,
  });
  const effectiveOrientation = orientationMeta.orientation;

  const handleToggleAutoOrient = (checked) => {
    setAutoOrient(checked);
    localStorage.setItem('room_zero_chess_auto_orient', String(checked));
  };

  const handleToggleRotateEveryMove = (checked) => {
    setRotateEveryMove(checked);
    localStorage.setItem('room_zero_chess_rotate_every_move', String(checked));
  };

  const handleEngineLevelChange = (newLevel) => {
    userInteractedStrengthRef.current = true;
    const lvl = Math.min(Math.max(1, Number(newLevel)), MAX_ENGINE_LEVEL);
    setSelectedCharacterId(null);
    localStorage.removeItem('room_zero_chess_character_id');
    setEngineLevel(lvl);
    localStorage.setItem('room_zero_chess_engine_level', String(lvl));
    if (!adaptiveMode) {
      stockfish.setLevel(lvl);
    }
    if (engineLevelTimeoutRef.current) clearTimeout(engineLevelTimeoutRef.current);
    engineLevelTimeoutRef.current = setTimeout(() => {
      api.put('/chess/settings', { engineLevel: lvl }).catch(() => {});
    }, 250);
  };

  const handleSelectCharacter = (charId) => {
    if (!charId) {
      setSelectedCharacterId(null);
      localStorage.removeItem('room_zero_chess_character_id');
      stockfish.setLevel(engineLevel);
      return;
    }
    setSelectedCharacterId(charId);
    localStorage.setItem('room_zero_chess_character_id', charId);
    if (adaptiveMode) {
      setAdaptiveMode(false);
      localStorage.setItem('room_zero_chess_adaptive_mode', 'false');
    }
    stockfish.setCharacter(charId);
  };

  const handleToggleAdaptive = (checked) => {
    userInteractedAdaptiveRef.current = true;
    setAdaptiveMode(checked);
    localStorage.setItem('room_zero_chess_adaptive_mode', String(checked));
    api.put('/chess/settings', { adaptiveMode: checked }).catch(() => {});
    if (checked) {
      const catInfo = getCategoryRatingInfo(profile?.profile, timeControl);
      const adLvl = findLevelByElo(catInfo.rating);
      stockfish.setLevel(adLvl);
    } else {
      stockfish.setLevel(engineLevel);
    }
  };

  const handleSelectBoardTheme = (themeId) => {
    userInteractedBoardThemeRef.current = true;
    const normalized = getBoardTheme(themeId).id;
    setBoardThemeId(normalized);
    saveStoredBoardTheme(normalized);
    api.put('/chess/settings', { boardTheme: normalized }).catch(() => {});
  };

  const handleToggleApplyThemeToLearn = (checked) => {
    userInteractedLearnThemeRef.current = true;
    const flag = Boolean(checked);
    setApplyBoardThemeToLearn(flag);
    saveApplyThemeToLearn(flag);
    api.put('/chess/settings', { applyBoardThemeToLearn: flag }).catch(() => {});
  };

  const handleTimeControlChange = (tc) => {
    setTimeControl(tc);
    if (adaptiveMode && profile?.profile) {
      const catInfo = getCategoryRatingInfo(profile.profile, tc);
      const adLvl = findLevelByElo(catInfo.rating);
      stockfish.setLevel(adLvl);
    }
  };

  // ─── Manual / Character opponent: sync strength ───────────────────────────
  useEffect(() => {
    if (adaptiveMode) return;
    if (selectedCharacterId) {
      stockfish.setCharacter(selectedCharacterId);
    } else {
      stockfish.setLevel(engineLevel);
    }
  }, [adaptiveMode, engineLevel, selectedCharacterId]);

  // ─── Adaptive opponent: sync strength to player Elo ──────────────────────
  useEffect(() => {
    if (!adaptiveMode || selectedCharacterId || !profile?.profile) return;
    const catInfo = getCategoryRatingInfo(profile.profile, timeControl);
    const adLvl = findLevelByElo(catInfo.rating);
    stockfish.setLevel(adLvl);
  }, [adaptiveMode, selectedCharacterId, profile?.profile?.rating, profile?.profile?.bullet?.rating, profile?.profile?.blitz?.rating, profile?.profile?.rapid?.rating, timeControl]);

  // ─── Engine move ─────────────────────────────────────────────────────────
  const makeEngineMove = useCallback(async (currentFen) => {
    setEngineThinking(true);
    const { baseMs } = parseTimeControl(timeControl);
    const movetime = isFinite(baseMs) ? Math.min(3000, baseMs / 20) : 2000;

    try {
      const { bestMove } = await stockfish.getBestMove(currentFen, movetime, gameRef.current);
      if (!bestMove || bestMove === '(none)') {
        setEngineThinking(false);
        return;
      }

      const from = bestMove.slice(0, 2);
      const to = bestMove.slice(2, 4);
      const promotion = bestMove.length === 5 ? bestMove[4] : undefined;

      const move = gameRef.current.move({ from, to, promotion: promotion || 'q' });
      if (!move) { setEngineThinking(false); return; }

      const currentPlayerColor = playerColorRef.current || playerColor;
      const engineColor = currentPlayerColor === 'white' ? 'black' : 'white';
      clock.switchClock(engineColor);

      const newFen = gameRef.current.fen();
      setFen(newFen);
      setHistory([...gameRef.current.history({ verbose: true })]);
      setLastMoveSquares({
        [from]: { background: activeBoardTheme.lastMove },
        [to]: { background: activeBoardTheme.lastMove },
      });
      setSelectedSquare(null);
      setHighlightSquares({});

      playSound(move.captured ? 'capture' : 'move');
      checkGameOver(newFen);
    } catch (err) {
      console.error('[Stockfish error]', err);
    } finally {
      setEngineThinking(false);
    }
  }, [playerColor, stockfish, timeControl, clock, activeBoardTheme.lastMove]);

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

  const handleCancelPromotion = useCallback(() => {
    pendingPromoRef.current = null;
    selectedSquareRef.current = null;
    setPromotionDialog(null);
    setSelectedSquare(null);
    setHighlightSquares({});
  }, []);

  // ─── Handle player move ──────────────────────────────────────────────────
  const onSquareClick = useCallback((square) => {
    if (gameStatus !== 'playing') return;
    const activePlayerChar = (playerColorRef.current || playerColor)[0];
    if (gameRef.current.turn() !== activePlayerChar) return;

    if (promotionDialog) {
      handleCancelPromotion();
      return;
    }

    const currentSelected = selectedSquareRef.current;
    const piece = gameRef.current.get(square);

    if (currentSelected === square) {
      // react-chessboard invokes both onPieceClick and onSquareClick on a single piece click; ignore duplicate event within 80ms
      if (Date.now() - lastSelectTsRef.current < 80) return;
      selectedSquareRef.current = null;
      setSelectedSquare(null);
      setHighlightSquares({});
      return;
    }

    if (currentSelected) {
      selectedSquareRef.current = null;
      setSelectedSquare(null);
      attemptMove(currentSelected, square);
    } else if (piece && piece.color === activePlayerChar) {
      lastSelectTsRef.current = Date.now();
      selectedSquareRef.current = square;
      setSelectedSquare(square);
      setHighlightSquares(getHighlightSquares(gameRef.current, square, activeBoardTheme));
    }
  }, [gameStatus, playerColor, promotionDialog, handleCancelPromotion, activeBoardTheme]);

  const handlePromotionCheck = useCallback((sourceSquare, targetSquare, piece) => {
    if (gameStatus !== 'playing') return false;
    if (gameRef.current.turn() !== playerColor[0]) return false;
    if (isLegalPromotion(gameRef.current, sourceSquare, targetSquare)) {
      pendingPromoRef.current = { from: sourceSquare, to: targetSquare };
      setPromotionDialog({ from: sourceSquare, to: targetSquare });
      return true;
    }
    return false;
  }, [gameStatus, playerColor]);

  const onPieceDrop = useCallback((sourceSquare, targetSquare, piece) => {
    if (gameStatus !== 'playing') return false;
    if (gameRef.current.turn() !== playerColor[0]) return false;

    return attemptMove(sourceSquare, targetSquare, piece);
  }, [gameStatus, playerColor]);

  function attemptMove(from, to, piece) {
    const g = gameRef.current;
    const movingPiece = g.get(from);
    if (!movingPiece) {
      selectedSquareRef.current = null;
      setSelectedSquare(null);
      setHighlightSquares({});
      return false;
    }

    if (isLegalPromotion(g, from, to)) {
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
      selectedSquareRef.current = null;
      setSelectedSquare(null);
      setHighlightSquares({});
      return false;
    }

    const newFen = g.fen();
    setFen(newFen);
    setHistory([...g.history({ verbose: true })]);
    setLastMoveSquares({
      [from]: { background: activeBoardTheme.lastMove },
      [to]: { background: activeBoardTheme.lastMove },
    });
    selectedSquareRef.current = null;
    setSelectedSquare(null);
    setHighlightSquares({});
    setPromotionDialog(null);
    pendingPromoRef.current = null;
    playSound(move.captured ? 'capture' : 'move');

    clock.switchClock(playerColor);

    if (!checkGameOver(newFen)) {
      setTimeout(() => makeEngineMove(newFen), 250);
    }
    return true;
  }

  const handlePromotion = useCallback((promotionPiece, promoteFromSquare, promoteToSquare) => {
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

    return executeMove({ from, to, promotion: promoChar });
  }, [handleCancelPromotion]);

  usePromotionKeyboard({
    isOpen: Boolean(promotionDialog),
    onSelect: (pieceChar) => {
      handlePromotion(pieceChar);
    },
    onCancel: handleCancelPromotion,
  });

  const loadPromotionSandbox = useCallback((color) => {
    const fenToLoad =
      color === 'white'
        ? '8/P6k/8/8/8/8/8/K7 w - - 0 1'
        : 'k7/8/8/8/8/8/p6K/8 b - - 0 1';

    chess.load(fenToLoad);
    gameRef.current = chess;
    setFen(chess.fen());
    playerColorRef.current = color;
    setPlayerColor(color);
    setAutoOrient(true);
    setBoardFlipped(false);
    setGameStatus('playing');
    setResult(null);
    setHistory([]);
    setSelectedSquare(null);
    selectedSquareRef.current = null;
    setHighlightSquares({});
    setLastMoveSquares({});
    setPromotionDialog(null);
    setEngineThinking(false);
    toast.info(`Loaded ${color} promotion sandbox (${color === 'white' ? 'a7→a8' : 'a2→a1'}).`);
  }, [chess, toast]);

  useEffect(() => {
    if (import.meta.env.DEV) {
      window.__chessTest = {
        setFen: (newFen) => {
          chess.load(newFen);
          setFen(chess.fen());
          setHistory([...chess.history({ verbose: true })]);
        },
        getFen: () => chess.fen(),
        getHistory: () => chess.history({ verbose: true }),
        getPromotionDialog: () => promotionDialog,
        selectSquare: (sq) => onSquareClick(sq),
        clickPiece: (piece, sq) => onSquareClick(sq),
        dropPiece: (src, tgt) => onPieceDrop(src, tgt),
        selectPromotionPiece: (pieceChar) => handlePromotion(pieceChar),
        cancelPromotion: () => handleCancelPromotion(),
        loadPromotionSandbox: (color) => loadPromotionSandbox(color),
        loadScholarsMate: () => {
          chess.reset();
          chess.loadPgn('1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6');
          setFen(chess.fen());
          setHistory([...chess.history({ verbose: true })]);
          setSelectedSquare(null);
          setLastMoveSquares({
            g8: { background: 'rgba(255, 215, 0, 0.4)' },
            f6: { background: 'rgba(255, 215, 0, 0.4)' },
          });
        },
        analyzeGame: (targetGame) => handleAnalyzeGame(targetGame),
        setView: (v) => setView(v),
        setGameStatus: (s) => setGameStatus(s),
      };
    }
  });

  // ─── Game controls ───────────────────────────────────────────────────────
  function startGame(overrideCharacterId = undefined) {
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
    setBoardFlipped(false);
    setAutoOrient(true);
    setShowResignConfirm(false);
    setShowMovesDrawer(false);
    takebacksUsedRef.current = 0;

    // Resolve side: if 'random', randomly pick 'white' or 'black'
    const effectiveColor = resolvePlayerSide(selectedSideRef.current);
    playerColorRef.current = effectiveColor;
    setPlayerColor(effectiveColor);
    // Do NOT set boardFlipped = true for Black here: autoOrient already places Black at bottom!
    setBoardFlipped(false);
    setGameStatus('playing');

    const activeCharId =
      typeof overrideCharacterId === 'string' ? overrideCharacterId : selectedCharacterId;
    if (activeCharId) {
      stockfish.setCharacter(activeCharId);
    } else {
      const targetLvl = adaptiveMode
        ? findLevelByElo(getCategoryRatingInfo(profile?.profile, timeControl).rating)
        : engineLevel;
      stockfish.setLevel(targetLvl);
    }

    if (effectiveColor === 'black') {
      setTimeout(() => makeEngineMove(chess.fen()), 350);
    }
  }

  const returnToSetup = useCallback(() => {
    chess.reset();
    setFen(STARTING_FEN);
    setHistory([]);
    setResult(null);
    setLastSavedGame(null);
    setLastMoveSquares({});
    setHighlightSquares({});
    setSelectedSquare(null);
    setPromotionDialog(null);
    setEngineThinking(false);
    clock.stop();
    setBoardFlipped(false);
    setShowResignConfirm(false);
    setShowMovesDrawer(false);
    setGameStatus('idle');
  }, [chess, clock]);

  function handleResign() {
    setShowResignConfirm(false);
    if (gameStatus !== 'playing') return;
    const res = playerColor === 'white' ? '0-1' : '1-0';
    endGame(res, 'resignation', 'You resigned. Better luck next time.');
  }

  function handleTakeback() {
    if (timeControl !== 'unlimited' || !takebackEnabled || history.length < 2 || gameStatus !== 'playing') return;
    chess.undo();
    chess.undo();
    takebacksUsedRef.current += 1;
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
        const moves = history.map((m, i) => {
          let promo = m.promotion;
          if (!promo && m.san && m.san.includes('=')) {
            promo = m.san.split('=')[1]?.[0]?.toLowerCase();
          }
          return {
            moveNumber: Math.floor(i / 2) + 1,
            san: m.san,
            from: m.from,
            to: m.to,
            piece: m.piece,
            captured: m.captured || null,
            promotion: promo || null,
            fen: m.after || chess.fen(),
            timeSpentMs: 0,
            clockRemainingMs: null,
          };
        });

        const catInfo = getCategoryRatingInfo(profile?.profile, timeControl);
        const activeChar = selectedCharacterId ? getCharacterById(selectedCharacterId) : null;
        const activeCfg = adaptiveMode
          ? getEngineConfig(findLevelByElo(catInfo.rating))
          : getEngineConfig(engineLevel);

        const res = await api.post('/chess/game', {
          pgn: chess.pgn(),
          fen: chess.fen(),
          moves,
          color: playerColor,
          opponentElo: activeChar ? activeChar.rating : activeCfg.approxElo,
          timeControl,
          result: result.result,
          outcomeReason: result.reason,
          opponentType: activeChar ? 'character' : adaptiveMode ? 'adaptive_engine' : 'engine',
          engineLevel: !activeChar && !adaptiveMode ? engineLevel : undefined,
          opponentId: activeChar ? activeChar.id : undefined,
          opponentName: activeChar ? activeChar.name : undefined,
          hintsUsed: 0,
          takebacksUsed: takebacksUsedRef.current || 0,
          evalAssistUsed: false,
        });

        const { eloChange, eloBefore, eloAfter, newRating, gameId, category, isProvisional, starsEarned, totalStars } = res.data.data;
        const sign = eloChange >= 0 ? '+' : '';
        const starText = starsEarned > 0 ? ` • ${starsEarned}★` : '';
        const msg = category === 'unrated'
          ? `Game saved! (Unrated match${starText})`
          : `Game saved! ${category.toUpperCase()} Rating: ${newRating}${isProvisional ? '?' : ''} (${sign}${eloChange})${starText}`;
        if (eloChange >= 0) toast.success(msg);
        else toast.error(msg);

        setLastSavedGame({
          _id: gameId,
          moves,
          color: playerColor,
          result: result.result,
          outcomeReason: result.reason,
          timeControl,
          eloChange,
          eloBefore,
          eloAfter,
          newRating,
          category,
          isProvisional,
          starsEarned,
          totalStars,
        });

        fetchProfile();
      } catch (err) {
        toast.error('Failed to save game: ' + (err.message || 'Server error'));
      } finally {
        setSaving(false);
      }
    };

    saveGame();
  }, [gameStatus, result, lastSavedGame, history, saving, playerColor, engineLevel, selectedCharacterId, timeControl, adaptiveMode, fetchProfile, toast, profile]);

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
      toast.info('Running Stockfish analysis at depth 12...');
      const fullAnalysis = await analyzeFullGame({
        gameId: gameToAnalyze._id,
        moves: gameToAnalyze.moves,
        depth: 12,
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

  const activeRatingInfo = getCategoryRatingInfo(profile?.profile, timeControl);
  const activeCharacter = selectedCharacterId ? getCharacterById(selectedCharacterId) : null;
  const activeEngineConfig = adaptiveMode
    ? getEngineConfig(findLevelByElo(activeRatingInfo.rating))
    : getEngineConfig(engineLevel);

  const opponentDisplayName = activeCharacter ? activeCharacter.name : 'Stockfish';
  const opponentSub = activeCharacter
    ? `${activeCharacter.title} • ${activeCharacter.rating} (${activeCharacter.ratingScale})`
    : `${activeEngineConfig.label}${adaptiveMode ? ' (Adaptive)' : ''}`;
  const selectedBotStars = activeCharacter
    ? Number(profile?.profile?.botStars?.[`char_${activeCharacter.id}`] || 0)
    : Number(profile?.profile?.botStars?.[`bot_${activeEngineConfig.level}`] || 0);
  const playerSub = activeRatingInfo.category === 'unrated'
    ? `${activeRatingInfo.rating}${activeRatingInfo.isProvisional ? '?' : ''} Elo • UNRATED`
    : `${activeRatingInfo.rating}${activeRatingInfo.isProvisional ? '?' : ''} Elo • ${activeRatingInfo.category.toUpperCase()}`;

  const isGameActive = view === 'game' && gameStatus === 'playing';

  // Scope locked 100dvh layout ONLY to active running match
  useEffect(() => {
    if (isGameActive) {
      document.body.classList.add('chess-game-active');
      document.documentElement.classList.add('chess-game-active');
    } else {
      document.body.classList.remove('chess-game-active');
      document.documentElement.classList.remove('chess-game-active');
    }
    return () => {
      document.body.classList.remove('chess-game-active');
      document.documentElement.classList.remove('chess-game-active');
    };
  }, [isGameActive]);

  // Reset scroll position to top whenever switching tabs
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    if (document.documentElement) document.documentElement.scrollTop = 0;
    if (document.body) document.body.scrollTop = 0;
  }, [view]);

  // ─── Render ───────────────────────────────────────────────────────────────
  return (
    <div className={`chess-lab ${isGameActive ? 'chess-game-active' : ''}`}>
      {gameStatus === 'playing' ? (
        <div className="flex items-center justify-between px-3 py-1 border-b border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 shrink-0 font-mono text-xs">
          <div className="flex items-center gap-2">
            <Crown size={15} className="text-amber-500" />
            <span className="font-bold tracking-wider uppercase text-slate-800 dark:text-slate-100">Live Match</span>
            <span className="text-slate-400">·</span>
            <span className="text-slate-500">{timeControl}</span>
            <span className="text-slate-400">·</span>
            <span className="text-slate-500">{opponentSub}</span>
          </div>
          <button
            onClick={() => setShowResignConfirm(true)}
            className="px-2 py-0.5 rounded text-[11px] font-bold border border-rose-300 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
          >
            Leave Match
          </button>
        </div>
      ) : (
        <header className={`${view === 'learn' ? '' : 'max-w-6xl mx-auto w-full '}flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pt-1 pb-3 mb-3 shrink-0 font-mono`}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center shrink-0 border border-amber-500/20 shadow-xs">
              <Crown size={22} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  Chess Lab
                </h1>
                <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                  Stockfish Engine
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Tactical Coach & Adaptive Crucible
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-thin">
            <button
              type="button"
              className={`chess-tab-btn ${view === 'game' ? 'active' : ''}`}
              onClick={() => setView('game')}
            >
              <Swords size={15} /> Play
            </button>
            <button
              type="button"
              data-testid="tab-masters"
              className={`chess-tab-btn ${view === 'masters' ? 'active' : ''}`}
              onClick={() => {
                setInspectCharacterId(null);
                setView('masters');
              }}
            >
              <Crown size={15} /> Masters
            </button>
            {puzzlesEnabled && (
              <button
                type="button"
                className={`chess-tab-btn ${view === 'puzzles' ? 'active' : ''}`}
                onClick={() => setView('puzzles')}
              >
                <Target size={15} /> Puzzles
              </button>
            )}
            {learnEnabled && (
              <button
                type="button"
                className={`chess-tab-btn ${view === 'learn' ? 'active' : ''}`}
                onClick={() => setView('learn')}
              >
                <BookOpen size={15} /> Learn
              </button>
            )}
            {styleEnabled && (
              <button
                type="button"
                className={`chess-tab-btn ${view === 'style' ? 'active' : ''}`}
                onClick={() => setView('style')}
              >
                <Compass size={15} /> My Style
              </button>
            )}
            <button
              type="button"
              className={`chess-tab-btn ${view === 'history' ? 'active' : ''}`}
              onClick={() => setView('history')}
            >
              <Clock size={15} /> History
            </button>
            {styleEnabled && (
              <button
                type="button"
                className={`chess-tab-btn ${view === 'leaks' ? 'active' : ''}`}
                onClick={() => setView('leaks')}
              >
                <ShieldAlert size={15} /> Your Leaks
              </button>
            )}
            <button
              type="button"
              className={`chess-tab-btn ${view === 'profile' ? 'active' : ''}`}
              onClick={() => setView('profile')}
            >
              <User size={15} /> Profile
            </button>
          </div>
        </header>
      )}

      {/* Analysis Running Progress Banner */}
      {isAnalyzing && (
        <div className="my-2 mx-3 p-3 rounded-xl border border-sky-500/40 bg-sky-500/10 flex items-center justify-between font-mono text-xs shrink-0">
          <div className="flex items-center gap-3">
            <span className="spinner-dot" />
            <span>
              Analyzing with Stockfish (Depth 12): Move {analysisProgress.current} of {analysisProgress.total}...
            </span>
          </div>
          <span className="font-bold text-sky-500">
            {analysisProgress.total ? Math.round((analysisProgress.current / analysisProgress.total) * 100) : 0}%
          </span>
        </div>
      )}

      {/* Interactive Review Modal */}
      {reviewingGame && (
        <div className="max-w-6xl mx-auto w-full my-4 p-4 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-card flex-1 min-h-0 overflow-y-auto">
          <ChessGameReview
            game={reviewingGame}
            boardTheme={activeBoardTheme}
            onClose={() => setReviewingGame(null)}
          />
        </div>
      )}

      {view === 'game' && !reviewingGame && (
        <>
          {gameStatus === 'playing' || gameStatus === 'ended' ? (
            /* ═══════════════════════════════════════════════════════════════
               FOCUSED GAME LAYOUT (R2: BIG BOARD, ZERO SCROLL, AUTO-ORIENT)
               ═══════════════════════════════════════════════════════════════ */
            <div className="chess-focused-container">
              {isLandscape ? (
                /* Desktop & Landscape layout */
                <div className="chess-focused-landscape">
                  {/* Left: Board column */}
                  <div className="chess-focused-board-col">
                    {/* Opponent Bar */}
                    <PlayerBar
                      isBot={true}
                      name={opponentDisplayName}
                      sub={opponentSub}
                      color={opponentColor}
                      clockMs={opponentColor === 'white' ? clock.whiteMs : clock.blackMs}
                      isActive={gameStatus === 'playing' && clock.activeSide === opponentColor}
                      isThinking={engineThinking}
                      capturedPieces={captured[playerColor === 'white' ? 'black' : 'white']}
                      advantage={advantage[opponentColor]}
                    />

                    {/* Dynamic Square Board Container */}
                    <div ref={boardContainerRef} className="flex-1 w-full min-h-0 min-w-0 flex items-center justify-center p-0.5 overflow-visible">
                      <div
                        className="chess-board-wrap"
                        data-testid="active-board-wrap"
                        data-orientation={effectiveOrientation}
                        data-rank-at-top={orientationMeta.rankAtTop}
                        style={{
                          width: `${boardSizePx}px`,
                          height: `${boardSizePx}px`,
                          touchAction: 'none',
                        }}
                      >
                        <Chessboard
                          id="main-board"
                          boardWidth={boardSizePx}
                          position={fen}
                          onPieceDrop={onPieceDrop}
                          onPieceClick={(piece, square) => onSquareClick(square)}
                          onSquareClick={onSquareClick}
                          boardOrientation={effectiveOrientation}
                          customSquareStyles={{ ...lastMoveSquares, ...highlightSquares }}
                          customDarkSquareStyle={{ backgroundColor: activeBoardTheme.darkSquare }}
                          customLightSquareStyle={{ backgroundColor: activeBoardTheme.lightSquare }}
                          promotionDialogVariant="vertical"
                          promotionToSquare={promotionDialog?.to || null}
                          onPromotionCheck={handlePromotionCheck}
                          onPromotionPieceSelect={handlePromotion}
                          showPromotionDialog={Boolean(promotionDialog)}
                          arePiecesDraggable={isPlayerTurn}
                          customBoardStyle={{
                            borderRadius: '8px',
                            boxShadow: '0 6px 24px rgba(0,0,0,0.2)',
                          }}
                        />
                      </div>
                    </div>

                    {/* Result Banner (when ended) */}
                    {result && (
                      <div className={`chess-result-banner w-full my-1 py-1.5 px-3 ${result.result === '1/2-1/2' ? 'draw' : result.result === (playerColor === 'white' ? '1-0' : '0-1') ? 'win' : 'loss'}`}>
                        <div className="flex flex-col min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <Trophy size={16} className="shrink-0" />
                            <span className="font-bold text-xs truncate">{result.message}</span>
                            {saving && <span className="chess-saving shrink-0 text-[10px]">Saving…</span>}
                          </div>
                          {lastSavedGame && (
                            <div className="text-[11px] font-mono text-slate-600 dark:text-slate-300">
                              {lastSavedGame.category === 'unrated' ? (
                                <span className="text-slate-500 font-semibold">Unrated match • Rating unchanged</span>
                              ) : (
                                <span>
                                  Rating: <span className="font-bold">{lastSavedGame.eloBefore}</span> →{' '}
                                  <span className="font-bold">{lastSavedGame.eloAfter ?? lastSavedGame.newRating}</span>
                                  {lastSavedGame.isProvisional && <span className="text-amber-500 font-bold ml-0.5" title="Provisional">?</span>}{' '}
                                  <span className={`font-bold ${lastSavedGame.eloChange >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                                    ({lastSavedGame.eloChange >= 0 ? `+${lastSavedGame.eloChange}` : lastSavedGame.eloChange})
                                  </span>
                                </span>
                              )}
                              {lastSavedGame.starsEarned > 0 && (
                                <span data-testid="match-stars-earned" className="ml-2 inline-flex items-center gap-0.5 text-amber-500 font-bold">
                                  {'★'.repeat(lastSavedGame.starsEarned)}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            onClick={startGame}
                            className="px-2.5 py-1 rounded bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 text-xs font-mono font-bold flex items-center gap-1 hover:opacity-90"
                          >
                            <RefreshCw size={12} />
                            <span>Play Again</span>
                          </button>
                          <button
                            onClick={returnToSetup}
                            className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 text-xs font-mono hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            Setup
                          </button>
                          {lastSavedGame && (
                            <button
                              onClick={() => handleAnalyzeGame(lastSavedGame)}
                              disabled={isAnalyzing}
                              className="px-2 py-1 rounded border border-sky-400 bg-sky-500/10 text-sky-600 dark:text-sky-400 text-xs font-mono font-bold flex items-center gap-1"
                            >
                              <Bot size={12} />
                              <span>Review</span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Player Bar */}
                    <PlayerBar
                      isBot={false}
                      name="You"
                      sub={playerSub}
                      color={playerColor}
                      clockMs={playerColor === 'white' ? clock.whiteMs : clock.blackMs}
                      isActive={gameStatus === 'playing' && clock.activeSide === playerColor}
                      capturedPieces={captured[playerColor]}
                      advantage={advantage[playerColor]}
                    />
                  </div>

                  {/* Right: Sidebar with Moves & Controls */}
                  <div className="chess-focused-sidebar">
                    {/* Moves Panel with internal scroll */}
                    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                      <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-200 dark:border-slate-800 shrink-0">
                        <span className="text-xs font-mono font-bold uppercase tracking-wider text-slate-500">
                          Moves ({history.length})
                        </span>
                        <span className="text-[11px] font-mono text-slate-400">{timeControl}</span>
                      </div>
                      <div className="flex-1 min-h-0 overflow-y-auto pr-1">
                        <MoveList history={history} />
                      </div>
                    </div>

                    {/* Controls Row */}
                    <div className="pt-2 border-t border-slate-200 dark:border-slate-800 shrink-0">
                      <div className="flex items-center justify-between gap-1">
                        <button
                          onClick={() => setBoardFlipped((f) => !f)}
                          className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition-colors"
                          title="Flip Board"
                        >
                          <RotateCcw size={16} />
                        </button>
                        {timeControl === 'unlimited' && takebackEnabled && (
                          <button
                            onClick={handleTakeback}
                            disabled={history.length < 2 || gameStatus !== 'playing'}
                            className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 disabled:opacity-30 transition-colors"
                            title="Takeback"
                          >
                            <ChevronLeft size={16} />
                          </button>
                        )}
                        <button
                          onClick={handleOfferDraw}
                          disabled={gameStatus !== 'playing'}
                          className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 disabled:opacity-30 transition-colors"
                          title="Offer Draw"
                        >
                          <Handshake size={16} />
                        </button>
                        <button
                          onClick={() => setShowResignConfirm(true)}
                          disabled={gameStatus !== 'playing'}
                          className="p-2 rounded-lg border border-rose-200 dark:border-rose-900/60 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-rose-600 dark:text-rose-400 disabled:opacity-30 transition-colors"
                          title="Resign"
                        >
                          <Flag size={16} />
                        </button>
                        <button
                          onClick={() => setSoundEnabled((s) => !s)}
                          className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition-colors"
                          title={soundEnabled ? 'Mute' : 'Unmute'}
                        >
                          {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
                        </button>
                        <button
                          onClick={() => setShowSettingsModal(true)}
                          className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition-colors"
                          title="Rotation & Game Settings"
                        >
                          <Settings2 size={16} />
                        </button>
                      </div>
                    </div>

                    {/* Dev Promotion Sandbox (gated behind devtools) */}
                    {isDevTools && (
                      <div
                        data-testid="dev-promotion-sandbox"
                        className="mt-3 p-2.5 rounded-lg border border-amber-500/30 bg-amber-500/5 text-xs font-mono"
                      >
                        <div className="font-bold text-amber-500 mb-1 flex items-center justify-between">
                          <span>Promotion Sandbox (DEV)</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400">DEV</span>
                        </div>
                        <div className="text-[10px] text-slate-400 mb-1.5">
                          Load single-pawn promotion positions to verify Queen, Rook, Bishop, Knight.
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            data-testid="sandbox-white-promo"
                            onClick={() => loadPromotionSandbox('white')}
                            className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 hover:bg-amber-500/20 text-slate-800 dark:text-slate-200 text-[11px] font-bold border border-slate-300 dark:border-slate-700 transition-colors text-center"
                          >
                            White (a7→a8)
                          </button>
                          <button
                            type="button"
                            data-testid="sandbox-black-promo"
                            onClick={() => loadPromotionSandbox('black')}
                            className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 hover:bg-amber-500/20 text-slate-800 dark:text-slate-200 text-[11px] font-bold border border-slate-300 dark:border-slate-700 transition-colors text-center"
                          >
                            Black (a2→a1)
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                /* Portrait Mobile layout */
                <div className="chess-focused-portrait">
                  {/* Opponent Bar */}
                  <PlayerBar
                    isBot={true}
                    name={opponentDisplayName}
                    sub={opponentSub}
                    color={opponentColor}
                    clockMs={opponentColor === 'white' ? clock.whiteMs : clock.blackMs}
                    isActive={gameStatus === 'playing' && clock.activeSide === opponentColor}
                    isThinking={engineThinking}
                    capturedPieces={captured[playerColor === 'white' ? 'black' : 'white']}
                    advantage={advantage[opponentColor]}
                  />

                  {/* Board Container */}
                  <div ref={boardContainerRef} className="flex-1 w-full min-h-0 min-w-0 flex items-center justify-center p-0.5 overflow-visible">
                    <div
                      className="chess-board-wrap"
                      data-testid="active-board-wrap"
                      data-orientation={effectiveOrientation}
                      data-rank-at-top={orientationMeta.rankAtTop}
                      style={{
                        width: `${boardSizePx}px`,
                        height: `${boardSizePx}px`,
                        touchAction: 'none',
                      }}
                    >
                      <Chessboard
                        id="main-board"
                        boardWidth={boardSizePx}
                        position={fen}
                        onPieceDrop={onPieceDrop}
                        onPieceClick={(piece, square) => onSquareClick(square)}
                        onSquareClick={onSquareClick}
                        boardOrientation={effectiveOrientation}
                        customSquareStyles={{ ...lastMoveSquares, ...highlightSquares }}
                        customDarkSquareStyle={{ backgroundColor: activeBoardTheme.darkSquare }}
                        customLightSquareStyle={{ backgroundColor: activeBoardTheme.lightSquare }}
                        promotionDialogVariant="vertical"
                        promotionToSquare={promotionDialog?.to || null}
                        onPromotionCheck={handlePromotionCheck}
                        onPromotionPieceSelect={handlePromotion}
                        showPromotionDialog={Boolean(promotionDialog)}
                        arePiecesDraggable={isPlayerTurn}
                        customBoardStyle={{
                          borderRadius: '8px',
                          boxShadow: '0 6px 24px rgba(0,0,0,0.2)',
                        }}
                      />
                    </div>
                  </div>

                  {/* Result Banner (when ended) */}
                  {result && (
                    <div className={`chess-result-banner w-full my-1 py-1.5 px-2.5 text-xs ${result.result === '1/2-1/2' ? 'draw' : result.result === (playerColor === 'white' ? '1-0' : '0-1') ? 'win' : 'loss'}`}>
                      <div className="flex flex-col min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <Trophy size={14} className="shrink-0" />
                          <span className="font-bold truncate">{result.message}</span>
                          {saving && <span className="chess-saving shrink-0 text-[10px]">Saving…</span>}
                        </div>
                        {lastSavedGame && (
                          <div className="text-[10px] font-mono text-slate-600 dark:text-slate-300">
                            {lastSavedGame.category === 'unrated' ? (
                              <span className="text-slate-500 font-semibold">Unrated match • Rating unchanged</span>
                            ) : (
                              <span>
                                Rating: <span className="font-bold">{lastSavedGame.eloBefore}</span> →{' '}
                                <span className="font-bold">{lastSavedGame.eloAfter ?? lastSavedGame.newRating}</span>
                                {lastSavedGame.isProvisional && <span className="text-amber-500 font-bold ml-0.5">?</span>}{' '}
                                <span className={`font-bold ${lastSavedGame.eloChange >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                                  ({lastSavedGame.eloChange >= 0 ? `+${lastSavedGame.eloChange}` : lastSavedGame.eloChange})
                                </span>
                              </span>
                            )}
                            {lastSavedGame.starsEarned > 0 && (
                              <span data-testid="match-stars-earned" className="ml-1.5 inline-flex items-center gap-0.5 text-amber-500 font-bold">
                                {'★'.repeat(lastSavedGame.starsEarned)}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={startGame}
                          className="px-2 py-0.5 rounded bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 text-[11px] font-mono font-bold"
                        >
                          Play Again
                        </button>
                        <button
                          onClick={returnToSetup}
                          className="px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 text-[11px] font-mono"
                        >
                          Setup
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Player Bar */}
                  <PlayerBar
                    isBot={false}
                    name="You"
                    sub={playerSub}
                    color={playerColor}
                    clockMs={playerColor === 'white' ? clock.whiteMs : clock.blackMs}
                    isActive={gameStatus === 'playing' && clock.activeSide === playerColor}
                    capturedPieces={captured[playerColor]}
                    advantage={advantage[playerColor]}
                  />

                  {/* Compact Control Row for Portrait Mobile */}
                  <div className="chess-compact-controls">
                    <button
                      onClick={() => setShowMovesDrawer(true)}
                      className="px-2.5 py-1 rounded text-xs font-mono font-bold border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center gap-1"
                    >
                      <BarChart2 size={13} />
                      <span>Moves ({history.length})</span>
                    </button>
                    <button
                      onClick={() => setBoardFlipped((f) => !f)}
                      className="p-1.5 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                      title="Flip Board"
                    >
                      <RotateCcw size={14} />
                    </button>
                    {timeControl === 'unlimited' && takebackEnabled && (
                      <button
                        onClick={handleTakeback}
                        disabled={history.length < 2 || gameStatus !== 'playing'}
                        className="p-1.5 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-30"
                        title="Takeback"
                      >
                        <ChevronLeft size={14} />
                      </button>
                    )}
                    <button
                      onClick={handleOfferDraw}
                      disabled={gameStatus !== 'playing'}
                      className="p-1.5 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-30"
                      title="Draw"
                    >
                      <Handshake size={14} />
                    </button>
                    <button
                      onClick={() => setShowResignConfirm(true)}
                      disabled={gameStatus !== 'playing'}
                      className="p-1.5 rounded border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400 disabled:opacity-30"
                      title="Resign"
                    >
                      <Flag size={14} />
                    </button>
                    <button
                      onClick={() => setShowSettingsModal(true)}
                      className="p-1.5 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                      title="Settings"
                    >
                      <Settings2 size={14} />
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* ═══════════════════════════════════════════════════════════════
               SETUP SCREEN (gameStatus === 'idle')
               ═══════════════════════════════════════════════════════════════ */
            <div className="chess-layout w-full max-w-6xl mx-auto p-2 sm:p-3">
              {/* Left: Preview Board */}
              <div className="chess-board-col items-center">
                <div
                  className="chess-board-wrap"
                  style={{ width: `${setupBoardSize}px`, height: `${setupBoardSize}px`, touchAction: 'none' }}
                >
                  <Chessboard
                    id="preview-board"
                    boardWidth={setupBoardSize}
                    position={STARTING_FEN}
                    boardOrientation={effectiveOrientation}
                    arePiecesDraggable={false}
                    customDarkSquareStyle={{ backgroundColor: activeBoardTheme.darkSquare }}
                    customLightSquareStyle={{ backgroundColor: activeBoardTheme.lightSquare }}
                    customBoardStyle={{
                      borderRadius: '12px',
                      boxShadow: '0 10px 28px rgba(0,0,0,0.22)',
                    }}
                  />
                </div>

                <div className="w-full mt-4 space-y-2.5" style={{ maxWidth: `${setupBoardSize}px` }}>
                  <button
                    type="button"
                    className="w-full py-3.5 px-5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white dark:bg-sky-500 dark:hover:bg-sky-400 dark:text-slate-950 flex items-center justify-center gap-2 text-sm font-bold uppercase tracking-wider shadow-md transition-all cursor-pointer"
                    onClick={startGame}
                  >
                    <Swords size={18} />
                    <span>Start Crucible Match</span>
                  </button>

                  {/* Dev Promotion Sandbox (gated behind devtools) */}
                  {isDevTools && (
                    <div
                      data-testid="dev-promotion-sandbox-setup"
                      className="p-3 rounded-lg border border-amber-500/30 bg-amber-500/5 text-xs font-mono"
                    >
                      <div className="font-bold text-amber-500 mb-1 flex items-center justify-between">
                        <span>Promotion Sandbox (DEV)</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400">DEV</span>
                      </div>
                      <div className="text-[11px] text-slate-400 mb-2">
                        Load pawn promotion test positions directly:
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          data-testid="sandbox-setup-white-promo"
                          onClick={() => loadPromotionSandbox('white')}
                          className="px-2.5 py-1.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-amber-500/20 text-slate-800 dark:text-slate-200 font-bold border border-slate-300 dark:border-slate-700 text-center transition-colors"
                        >
                          White (a7→a8)
                        </button>
                        <button
                          type="button"
                          data-testid="sandbox-setup-black-promo"
                          onClick={() => loadPromotionSandbox('black')}
                          className="px-2.5 py-1.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-amber-500/20 text-slate-800 dark:text-slate-200 font-bold border border-slate-300 dark:border-slate-700 text-center transition-colors"
                        >
                          Black (a2→a1)
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Right: Setup Panel */}
              <div className="chess-sidebar">
                <div className="chess-setup-panel">
                  <h3 className="chess-panel-title"><Settings2 size={15} /> Match Configuration</h3>

                  {/* Color */}
                  <label className="chess-label">Play as</label>
                  <div className="chess-color-toggle" role="group" aria-label="Select side to play as">
                    <button
                      type="button"
                      data-testid="side-white"
                      className={`chess-color-btn ${selectedSide === 'white' ? 'active' : ''}`}
                      onClick={() => {
                        setSelectedSide('white');
                        setPlayerColor('white');
                        localStorage.setItem('room_zero_chess_selected_side', 'white');
                      }}
                    >
                      ⬜ White
                    </button>
                    <button
                      type="button"
                      data-testid="side-black"
                      className={`chess-color-btn ${selectedSide === 'black' ? 'active' : ''}`}
                      onClick={() => {
                        setSelectedSide('black');
                        setPlayerColor('black');
                        localStorage.setItem('room_zero_chess_selected_side', 'black');
                      }}
                    >
                      ⬛ Black
                    </button>
                    <button
                      type="button"
                      data-testid="side-random"
                      className={`chess-color-btn ${selectedSide === 'random' ? 'active' : ''}`}
                      onClick={() => {
                        setSelectedSide('random');
                        localStorage.setItem('room_zero_chess_selected_side', 'random');
                      }}
                    >
                      🎲 Random
                    </button>
                  </div>

                  {/* Time control */}
                  <label className="chess-label">Time Control</label>
                  <div className="chess-tc-grid">
                    {TIME_CONTROLS.map((tc) => {
                      const cat = getCategoryFromTc(tc);
                      return (
                        <button
                          key={tc}
                          className={`chess-tc-btn ${timeControl === tc ? 'active' : ''}`}
                          onClick={() => handleTimeControlChange(tc)}
                        >
                          <span className="font-bold block">{tc}</span>
                          <span className="text-[9px] uppercase tracking-wider block opacity-75">{cat}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Opponent strength */}
                  <div className="flex items-center justify-between gap-2">
                    <label className="chess-label mb-0">
                      Opponent Strength
                      {adaptiveMode && !selectedCharacterId && <span className="chess-adaptive-badge ml-1.5">Adaptive</span>}
                      {activeCharacter && <span className="chess-adaptive-badge ml-1.5">Grandmaster</span>}
                    </label>
                    <div className="flex items-center gap-2">
                      {selectedBotStars > 0 && (
                        <span data-testid="setup-bot-stars" className="text-xs text-amber-500 font-bold" title="Best stars earned vs this opponent">
                          {'★'.repeat(selectedBotStars)}
                        </span>
                      )}
                      <span data-testid="engine-strength-label" className="text-xs font-mono font-bold text-slate-700 dark:text-slate-300">
                        {activeCharacter
                          ? `${activeCharacter.name} (${activeCharacter.rating} FIDE)`
                          : adaptiveMode
                            ? `Level ${findLevelByElo(activeRatingInfo.rating)} (~${getEngineConfig(findLevelByElo(activeRatingInfo.rating)).approxElo} Elo)`
                            : getEngineConfig(engineLevel).label}
                      </span>
                    </div>
                  </div>
                  <div className="chess-strength-row">
                    <input
                      type="range"
                      min={1}
                      max={MAX_ENGINE_LEVEL}
                      value={adaptiveMode ? findLevelByElo(activeRatingInfo.rating) : engineLevel}
                      onChange={(e) => handleEngineLevelChange(+e.target.value)}
                      className="chess-strength-slider"
                      disabled={adaptiveMode || Boolean(selectedCharacterId)}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                    <span>Level 1 (400)</span>
                    <span>Level 10 (1320)</span>
                    <span>Level 20 (2400)</span>
                    <span>Level 25 (2750)</span>
                  </div>

                  {/* Grandmaster Characters Quick Bar */}
                  <div className="pt-2 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-500">
                        Grandmaster Characters ({ALL_CHESS_MASTERS.length} Masters)
                      </span>
                      <button
                        type="button"
                        data-testid="open-masters-roster"
                        onClick={() => {
                          setInspectCharacterId(null);
                          setView('masters');
                        }}
                        className="text-[11px] font-mono font-bold text-sky-500 hover:underline"
                      >
                        Browse {ALL_CHESS_MASTERS.length} Masters →
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {CHESS_CHARACTERS.map((gm) => {
                        const isSelected = selectedCharacterId === gm.id;
                        const stars = Number(profile?.profile?.botStars?.[`char_${gm.id}`] || 0);
                        return (
                          <button
                            key={gm.id}
                            type="button"
                            data-testid={`setup-char-${gm.id}`}
                            onClick={() => handleSelectCharacter(isSelected ? null : gm.id)}
                            className={`px-2 py-2 rounded-xl border text-left transition-all text-[11px] font-mono flex items-center gap-2 ${
                              isSelected
                                ? 'border-amber-500 bg-amber-500/15 text-amber-600 dark:text-amber-400 font-bold shadow-xs'
                                : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-700 dark:text-slate-300 hover:border-amber-500/40'
                            }`}
                          >
                            <MasterAvatarSvg characterId={gm.id} size={28} className="rounded-lg" />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-1">
                                <span className="truncate font-bold">{gm.shortName}</span>
                              </div>
                              <div className="text-[10px] opacity-75 flex items-center gap-1">
                                <span>{gm.rating}</span>
                                {stars > 0 && <span className="text-amber-500">{'★'.repeat(stars)}</span>}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    {activeCharacter && (
                      <div className="flex items-center justify-between text-[11px] font-mono px-2.5 py-2 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-600 dark:text-amber-300">
                        <span className="flex items-center gap-2 min-w-0">
                          <MasterAvatarSvg characterId={activeCharacter.id} size={22} className="rounded-md" />
                          <span className="truncate">Playing {activeCharacter.title} {activeCharacter.name} ({activeCharacter.rating})</span>
                        </span>
                        <div className="flex items-center gap-2 shrink-0 ml-2">
                          <button
                            type="button"
                            onClick={() => {
                              setInspectCharacterId(activeCharacter.id);
                              setView('masters');
                            }}
                            className="underline font-bold"
                          >
                            Bio
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSelectCharacter(null)}
                            className="underline font-bold"
                          >
                            Use Bot
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Board Theme Picker */}
                  <div className="pt-3 mt-1 border-t border-slate-100 dark:border-slate-800/80">
                    <BoardThemePicker
                      selectedThemeId={boardThemeId}
                      onSelectTheme={handleSelectBoardTheme}
                      applyToLearn={applyBoardThemeToLearn}
                      onToggleApplyToLearn={handleToggleApplyThemeToLearn}
                      compact
                    />
                  </div>

                  {/* Dev Engine Debug Line (gated behind devtools) */}
                  {isDevTools && (
                    <div data-testid="engine-debug-line" className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 font-mono text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      <span className="text-emerald-500 font-bold">Engine:</span> Level {stockfish.debugInfo.level}, about {stockfish.debugInfo.approxElo} Elo, options sent: <span className="text-slate-700 dark:text-slate-200">{stockfish.debugInfo.optionsSent}</span>
                    </div>
                  )}

                  <label className="chess-adaptive-row">
                    <input
                      type="checkbox"
                      checked={adaptiveMode}
                      onChange={(e) => handleToggleAdaptive(e.target.checked)}
                    />
                    <span>Adaptive opponent (adjusts to your {activeRatingInfo.category} rating)</span>
                  </label>

                  {/* Rotation Settings */}
                  <label className="chess-adaptive-row">
                    <input
                      type="checkbox"
                      checked={autoOrient}
                      onChange={(e) => handleToggleAutoOrient(e.target.checked)}
                    />
                    <span>Auto-orient to my colour (Black at bottom when playing Black)</span>
                  </label>

                  <label className={`chess-adaptive-row ${timeControl !== 'unlimited' ? 'opacity-60 cursor-not-allowed' : ''}`}>
                    <input
                      type="checkbox"
                      checked={timeControl === 'unlimited' && takebackEnabled}
                      disabled={timeControl !== 'unlimited'}
                      onChange={(e) => setTakebackEnabled(e.target.checked)}
                    />
                    <span>
                      Allow takebacks{' '}
                      {timeControl !== 'unlimited' ? (
                        <span className="text-[11px] text-slate-400 dark:text-slate-500 font-normal">(Disabled in rated matches)</span>
                      ) : (
                        <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-normal">(Unrated only)</span>
                      )}
                    </span>
                  </label>
                </div>

                {/* Profile Strip */}
                {profile && (
                  <div className="chess-profile-strip flex flex-wrap items-center gap-x-4 gap-y-1">
                    <div className="flex items-center gap-1.5">
                      <TrendingUp size={14} className="text-amber-500" />
                      <span>
                        Bullet:{' '}
                        <strong>
                          {(profile.profile.bullet?.gamesPlayed ?? 0) === 0
                            ? '—'
                            : `${profile.profile.bullet?.rating ?? 400}${(profile.profile.bullet?.rd ?? 350) > 110 ? '?' : ''}`}
                        </strong>
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <TrendingUp size={14} className="text-sky-500" />
                      <span>
                        Blitz:{' '}
                        <strong>
                          {(profile.profile.blitz?.gamesPlayed ?? 0) === 0
                            ? '—'
                            : `${profile.profile.blitz?.rating ?? 400}${(profile.profile.blitz?.rd ?? 350) > 110 ? '?' : ''}`}
                        </strong>
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <TrendingUp size={14} className="text-emerald-500" />
                      <span>
                        Rapid:{' '}
                        <strong>
                          {(profile.profile.rapid?.gamesPlayed ?? 0) === 0
                            ? '—'
                            : `${profile.profile.rapid?.rating ?? 400}${(profile.profile.rapid?.rd ?? 350) > 110 ? '?' : ''}`}
                        </strong>
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Star size={14} className="text-amber-500 fill-amber-400" />
                      <span>
                        Stars: <strong data-testid="setup-total-stars">{profile.profile.totalStars ?? 0}</strong>
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {/* ═══════════════════════════════════════════════════════════════
         MODALS & DRAWERS (Move List Bottom Sheet, Confirm Resign, Settings)
         ═══════════════════════════════════════════════════════════════ */}

      {/* Mobile Move List Drawer */}
      {showMovesDrawer && (
        <div className="chess-drawer-overlay" onClick={() => setShowMovesDrawer(false)}>
          <div className="chess-drawer-content" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-200 dark:border-slate-800">
              <span className="font-mono text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                Move List ({history.length} moves)
              </span>
              <button
                onClick={() => setShowMovesDrawer(false)}
                className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 font-mono text-xs"
              >
                <X size={16} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto max-h-[45vh]">
              <MoveList history={history} />
            </div>
          </div>
        </div>
      )}

      {/* Resign Confirmation Popover Modal */}
      {showResignConfirm && (
        <div className="chess-drawer-overlay flex items-center justify-center p-4" onClick={() => setShowResignConfirm(false)}>
          <div
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 max-w-sm w-full shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 mb-3 text-rose-600 dark:text-rose-400">
              <AlertTriangle size={24} />
              <h3 className="font-mono font-bold text-sm uppercase tracking-wider">Confirm Resignation</h3>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 mb-5 font-mono">
              Are you sure you want to resign this game? The engine will be awarded the victory.
            </p>
            <div className="flex items-center justify-end gap-2 font-mono text-xs">
              <button
                onClick={() => setShowResignConfirm(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                onClick={handleResign}
                className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold"
              >
                Yes, Resign
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rotation & Game Settings Modal */}
      {showSettingsModal && (
        <div className="chess-drawer-overlay flex items-center justify-center p-4" onClick={() => setShowSettingsModal(false)}>
          <div
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 max-w-sm w-full shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Settings2 size={16} />
                <h3 className="font-mono font-bold text-xs uppercase tracking-wider">Board & Rotation Settings</h3>
              </div>
              <button
                onClick={() => setShowSettingsModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 font-mono text-xs"
              >
                <X size={16} />
              </button>
            </div>

            <div className="flex flex-col gap-3 text-xs font-mono">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoOrient}
                  onChange={(e) => handleToggleAutoOrient(e.target.checked)}
                  className="mt-0.5 rounded text-sky-600 focus:ring-sky-500"
                />
                <div>
                  <div className="font-semibold text-slate-800 dark:text-slate-200">Auto-orient to my colour</div>
                  <div className="text-[10px] text-slate-500">Board automatically shows your pieces at the bottom (Default: ON)</div>
                </div>
              </label>

              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rotateEveryMove}
                  onChange={(e) => handleToggleRotateEveryMove(e.target.checked)}
                  className="mt-0.5 rounded text-sky-600 focus:ring-sky-500"
                />
                <div>
                  <div className="font-semibold text-slate-800 dark:text-slate-200">Rotate board every move</div>
                  <div className="text-[10px] text-slate-500">Pass-and-play hotseat mode only (does not rotate in engine matches)</div>
                </div>
              </label>

              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={soundEnabled}
                  onChange={(e) => setSoundEnabled(e.target.checked)}
                  className="mt-0.5 rounded text-sky-600 focus:ring-sky-500"
                />
                <div>
                  <div className="font-semibold text-slate-800 dark:text-slate-200">Sound effects</div>
                  <div className="text-[10px] text-slate-500">Play audio clicks on moves and captures</div>
                </div>
              </label>

              <label className={`flex items-start gap-2.5 ${timeControl !== 'unlimited' ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}>
                <input
                  type="checkbox"
                  checked={timeControl === 'unlimited' && takebackEnabled}
                  disabled={timeControl !== 'unlimited'}
                  onChange={(e) => setTakebackEnabled(e.target.checked)}
                  className="mt-0.5 rounded text-sky-600 focus:ring-sky-500"
                />
                <div>
                  <div className="font-semibold text-slate-800 dark:text-slate-200">
                    Allow takebacks {timeControl !== 'unlimited' && <span className="text-[11px] text-amber-500 font-normal ml-1">(Disabled in rated matches)</span>}
                  </div>
                  <div className="text-[10px] text-slate-500">Enable undoing moves against the engine (unrated / unlimited only)</div>
                </div>
              </label>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
                <BoardThemePicker
                  selectedThemeId={boardThemeId}
                  onSelectTheme={handleSelectBoardTheme}
                  compact
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end">
              <button
                onClick={() => setShowSettingsModal(false)}
                className="px-4 py-1.5 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 text-xs font-mono font-bold"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {view === 'masters' && (
        <ChessCharactersView
          profile={profile}
          selectedCharacterId={selectedCharacterId}
          initialCharacterId={inspectCharacterId}
          onChallengeCharacter={(charId) => {
            handleSelectCharacter(charId);
            setInspectCharacterId(null);
            setView('game');
            setTimeout(() => startGame(charId), 60);
          }}
        />
      )}
      {view === 'puzzles' && puzzlesEnabled && (
        <ChessPuzzleTrainer
          boardTheme={activeBoardTheme}
          onRatingUpdate={() => fetchProfile()}
        />
      )}
      {view === 'learn' && learnEnabled && (
        <ChessLessonPlayer
          initialLessonId={selectedLessonId}
          boardTheme={applyBoardThemeToLearn ? activeBoardTheme : null}
          onProgressUpdate={() => fetchProfile()}
        />
      )}
      {view === 'style' && styleEnabled && (
        <ChessStyleViewer
          onSelectLesson={(lessonId) => {
            if (!learnEnabled) return;
            setSelectedLessonId(lessonId);
            setView('learn');
          }}
        />
      )}
      {view === 'history' && (
        <GameHistory
          profile={profile}
          onReviewGame={(game) => handleAnalyzeGame(game)}
        />
      )}
      {view === 'leaks' && styleEnabled && (
        <LeaksPanel
          onSelectLesson={(lessonId) => {
            if (!learnEnabled) return;
            setSelectedLessonId(lessonId);
            setView('learn');
          }}
        />
      )}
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

  if (loading) return <div className="chess-loading max-w-6xl mx-auto w-full">Loading game history…</div>;
  if (!games.length) return (
    <div className="max-w-6xl mx-auto w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-10 text-center space-y-2 shadow-sm">
      <Clock size={32} className="mx-auto text-slate-400" />
      <p className="text-sm font-mono text-slate-500 dark:text-slate-400">No games yet. Play your first game!</p>
    </div>
  );

  return (
    <div className="chess-history max-w-6xl mx-auto w-full space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="chess-section-title mb-0">Recent Games</h3>
        <span className="text-xs font-mono text-slate-500">{games.length} Recorded</span>
      </div>
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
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
                const oppText = g.opponentName ? `${g.opponentName} (${g.opponentElo})` : `${g.opponentElo}`;
                return (
                  <tr key={g._id} className={`chess-history-row ${cls} hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors`}>
                    <td><span className={`chess-result-badge ${cls}`}>{label}</span></td>
                    <td style={{ textTransform: 'capitalize' }}>{g.color}</td>
                    <td>
                      <span>{oppText}</span>
                      {g.starsEarned > 0 && (
                        <span className="ml-1.5 text-amber-500 font-bold" title={`${g.starsEarned} star(s) earned`}>
                          {'★'.repeat(g.starsEarned)}
                        </span>
                      )}
                    </td>
                    <td>{g.timeControl}</td>
                    <td style={{ textTransform: 'capitalize' }}>{g.outcomeReason?.replace('_', ' ')}</td>
                    <td className={`chess-elo-delta ${g.eloChange >= 0 ? 'positive' : 'negative'}`}>
                      {sign}{g.eloChange}
                    </td>
                    <td>
                      <button
                        type="button"
                        onClick={() => openGameForReview(g._id)}
                        className="px-2.5 py-1 rounded-lg text-xs font-mono font-bold bg-sky-500/10 text-sky-600 dark:text-sky-400 hover:bg-sky-500/20 border border-sky-500/30 transition-colors"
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
      </div>
    </div>
  );
}

// ─── Your Leaks Sub-view (WP5B) ──────────────────────────────────────────────
function LeaksPanel({ onSelectLesson }) {
  const [leaksData, setLeaksData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/chess/leaks')
      .then((r) => setLeaksData(r.data.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="chess-loading max-w-6xl mx-auto w-full">Analyzing recurring tactical leaks…</div>;
  if (!leaksData || leaksData.totalMistakesAnalyzed === 0) {
    return (
      <div className="max-w-6xl mx-auto w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-10 text-center space-y-2 shadow-sm">
        <ShieldAlert size={32} className="mx-auto text-slate-400" />
        <p className="text-sm font-mono text-slate-500 dark:text-slate-400">
          No mistakes detected yet. Play and review games to build your tactical leaks profile.
        </p>
      </div>
    );
  }

  const { top3, rankedLeaks, totalMistakesAnalyzed } = leaksData;

  return (
    <div className="space-y-6 max-w-6xl mx-auto w-full">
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
              className="p-4 rounded-xl border border-rose-500/20 bg-white dark:bg-slate-900/80 space-y-2.5 flex flex-col justify-between"
            >
              <div className="space-y-2">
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

              {leak.recommendedLessonId && (
                <button
                  type="button"
                  data-testid={`leak-study-btn-${leak.key}`}
                  onClick={() => onSelectLesson?.(leak.recommendedLessonId)}
                  className="w-full mt-2 py-2 px-3 rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 dark:text-rose-300 font-mono text-[11px] font-bold flex items-center justify-between transition-colors shadow-sm"
                >
                  <span className="truncate">Study: {leak.recommendedLessonTitle}</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0 ml-1.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Full Leak Distribution Table */}
      <div className="chess-history space-y-3">
        <h3 className="chess-section-title mb-0">All Tracked Tactical Mistake Patterns</h3>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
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
                  <tr key={l.key} className="chess-history-row hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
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
      </div>
    </div>
  );
}

// ─── Profile Panel Sub-view ───────────────────────────────────────────────────
function ProfilePanel({ profile, loading }) {
  if (loading) return <div className="chess-loading max-w-6xl mx-auto w-full">Loading profile…</div>;
  if (!profile) return (
    <div className="max-w-6xl mx-auto w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-10 text-center space-y-2 shadow-sm">
      <User size={32} className="mx-auto text-slate-400" />
      <p className="text-sm font-mono text-slate-500 dark:text-slate-400">No profile yet — play a game first!</p>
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
    masteredLessonsCount,
    totalLessonsCount,
    totalStars,
    bullet,
    blitz,
    rapid,
  } = profile.profile;

  const lessonDenom = totalLessonsCount || 43;

  return (
    <div className="chess-profile-panel max-w-6xl mx-auto w-full space-y-5" data-testid="profile-overview-card">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <h3 className="chess-section-title mb-0"><Trophy size={18} className="text-amber-500" /> Chess Profile</h3>
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-600 dark:text-amber-400 text-xs font-mono font-bold self-start sm:self-auto">
          <Star size={14} className="fill-amber-400 text-amber-400" />
          <span>{totalStars || 0} Bot &amp; GM Stars Earned</span>
        </div>
      </div>

      {/* Category Ratings Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/75 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[10px] uppercase tracking-wider text-slate-400 block">Bullet (1+1)</span>
            <span className="text-xl font-black text-slate-900 dark:text-white">
              {bullet?.rating ?? 400}{(bullet?.rd ?? 350) > 110 ? '?' : ''}
            </span>
          </div>
          <span className="text-[11px] px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-500 font-bold">
            {bullet?.gamesPlayed || 0}G
          </span>
        </div>
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/75 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[10px] uppercase tracking-wider text-slate-400 block">Blitz (3+2 / 5+0)</span>
            <span className="text-xl font-black text-slate-900 dark:text-white">
              {blitz?.rating ?? 400}{(blitz?.rd ?? 350) > 110 ? '?' : ''}
            </span>
          </div>
          <span className="text-[11px] px-2 py-0.5 rounded-md bg-sky-500/10 text-sky-500 font-bold">
            {blitz?.gamesPlayed || 0}G
          </span>
        </div>
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/75 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[10px] uppercase tracking-wider text-slate-400 block">Rapid (10+0 / 15+10)</span>
            <span className="text-xl font-black text-slate-900 dark:text-white">
              {rapid?.rating ?? rating ?? 400}{(rapid?.rd ?? 350) > 110 ? '?' : ''}
            </span>
          </div>
          <span className="text-[11px] px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-500 font-bold">
            {rapid?.gamesPlayed || 0}G
          </span>
        </div>
      </div>

      {/* Balanced 3 x 4 Metrics Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5">
        <div className="chess-stat-card">
          <span className="chess-stat-label">Game Rating</span>
          <span className="chess-stat-value">{rating || 400}</span>
        </div>
        <div className="chess-stat-card">
          <span className="chess-stat-label">Peak Game</span>
          <span className="chess-stat-value">{bestRating || 400}</span>
        </div>
        <div className="chess-stat-card">
          <span className="chess-stat-label">Tactics Rating</span>
          <span className="chess-stat-value text-amber-500">{puzzleRating || 400}</span>
        </div>
        <div className="chess-stat-card">
          <span className="chess-stat-label">Peak Tactics</span>
          <span className="chess-stat-value">{bestPuzzleRating || 400}</span>
        </div>
        <div className="chess-stat-card">
          <span className="chess-stat-label">Puzzles Solved</span>
          <span className="chess-stat-value text-emerald-500">{puzzlesSolved || 0}</span>
        </div>
        <div className="chess-stat-card">
          <span className="chess-stat-label">Lessons Mastered</span>
          <span className="chess-stat-value text-emerald-500" data-testid="profile-lessons-mastered">
            {masteredLessonsCount || 0} / {lessonDenom}
          </span>
        </div>
        <div className="chess-stat-card">
          <span className="chess-stat-label">Games Played</span>
          <span className="chess-stat-value">{gamesPlayed}</span>
        </div>
        <div className="chess-stat-card">
          <span className="chess-stat-label">Win Rate</span>
          <span className="chess-stat-value">{winRate}%</span>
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
          <span className="chess-stat-label">Streak</span>
          <span className="chess-stat-value">{currentStreak} 🔥</span>
        </div>
      </div>

      {/* Rating Ladder Progress Bar (calibrated past 2400 up to 3000) */}
      <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/75 shadow-sm space-y-2.5 font-mono">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-slate-700 dark:text-slate-200">
            Rating Scale Progress (400 – {MAX_RATING_BAR_ELO} Elo)
          </span>
          <span className="font-bold text-sky-500">
            {rating || 400} / {MAX_RATING_BAR_ELO}
          </span>
        </div>
        <div
          className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden"
          role="progressbar"
          aria-valuenow={rating || 400}
          aria-valuemin={400}
          aria-valuemax={MAX_RATING_BAR_ELO}
          data-testid="chess-rating-progressbar"
        >
          <div
            className="h-full bg-gradient-to-r from-sky-500 via-indigo-500 to-amber-500 rounded-full transition-all"
            style={{
              width: `${Math.min(100, Math.max(2, Math.round((((rating || 400) - 400) / (MAX_RATING_BAR_ELO - 400)) * 100)))}%`,
            }}
          />
        </div>
        <div className="flex items-center justify-between text-[10px] text-slate-500">
          <span>400 Beginner</span>
          <span>1320 Engine Floor</span>
          <span>2400 Master</span>
          <span>2750 Lvl 25 Bot</span>
          <span>{MAX_RATING_BAR_ELO} Apex</span>
        </div>
      </div>
    </div>
  );
}

// ─── MoveList Helper ──────────────────────────────────────────────────────────
function MoveList({ history }) {
  if (!history || history.length === 0) {
    return <p className="text-xs font-mono text-slate-400 italic py-2">No moves played yet.</p>;
  }
  const movePairs = [];
  for (let i = 0; i < history.length; i += 2) {
    movePairs.push({
      num: Math.floor(i / 2) + 1,
      white: history[i],
      black: history[i + 1],
    });
  }

  return (
    <div className="flex flex-col gap-0.5 text-xs font-mono">
      {movePairs.map((pair) => (
        <div
          key={pair.num}
          className="grid grid-cols-[2rem_1fr_1fr] gap-1 items-center py-0.5 px-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800/60 transition-colors"
        >
          <span className="text-slate-400 text-[11px]">{pair.num}.</span>
          <span className="font-semibold text-slate-800 dark:text-slate-200">{pair.white?.san}</span>
          <span className="font-semibold text-slate-700 dark:text-slate-300">{pair.black?.san || ''}</span>
        </div>
      ))}
    </div>
  );
}

// ─── PlayerBar Helper ─────────────────────────────────────────────────────────
function PlayerBar({
  isBot,
  name,
  sub,
  color,
  clockMs,
  isActive,
  isThinking,
  capturedPieces = [],
  advantage = 0,
}) {
  return (
    <div className={`chess-player-bar ${isActive ? 'active-turn' : ''}`}>
      <div className="flex items-center gap-2 min-w-0">
        <div className="w-5 h-5 rounded bg-slate-200 dark:bg-slate-800 flex items-center justify-center shrink-0">
          {isBot ? <Bot size={13} className="text-sky-500" /> : <User size={13} className="text-emerald-500" />}
        </div>
        <span className="font-bold truncate text-slate-900 dark:text-slate-100">{name}</span>
        {sub && <span className="text-[10px] text-slate-500 truncate hidden sm:inline">({sub})</span>}
        {/* Captured display */}
        <div className="flex items-center gap-0.5 ml-1">
          {capturedPieces.map((p, i) => (
            <span key={i} className="text-xs leading-none opacity-80">
              {PIECE_SYMBOLS[`${color[0]}${p.toUpperCase()}`] || p}
            </span>
          ))}
          {advantage > 0 && (
            <span className="text-[10px] font-bold text-emerald-500 ml-1 font-mono">+{advantage}</span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {isThinking && (
          <span className="flex items-center gap-1 text-[10px] text-sky-500 font-mono">
            <span className="spinner-dot" />
            <span className="hidden sm:inline">Thinking...</span>
          </span>
        )}
        <div
          className={`px-2 py-0.5 rounded font-mono font-bold text-xs sm:text-sm tracking-wide transition-colors ${
            isActive
              ? isBot
                ? 'bg-slate-900 text-white dark:bg-sky-400 dark:text-slate-950 ring-2 ring-sky-500/30'
                : 'bg-slate-900 text-white dark:bg-emerald-400 dark:text-slate-950 ring-2 ring-emerald-500/30'
              : 'bg-slate-200/80 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300'
          }`}
        >
          {formatClock(clockMs)}
        </div>
      </div>
    </div>
  );
}
