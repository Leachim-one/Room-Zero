/**
 * useStockfish.js
 * React hook that manages a persistent Stockfish Web Worker for move generation.
 *
 * Calibrated Engine Features (TG3):
 * - Worker instantiated ONCE on mount and kept alive across strength & character changes.
 * - Levels 1–25 cover ~400 to ~2750 approximate Elo.
 * - Sub-1320 levels combine Skill Level, depth + node limits, and MultiPV bounded human
 *   inaccuracy sampling (`humanErrorModel`) — ZERO random legal moves.
 * - GM Character profiles run unthrottled at Skill Level 20 + high depth/time intensity.
 */

import { useEffect, useRef, useState, useCallback } from 'react';
import {
  ENGINE_LEVELS,
  getEngineConfig,
  getCharacterById,
  findLevelByElo,
  formatUciOptionsString,
} from '../config/chessEngineConfig.js';

// Re-export for any legacy callers
export const STRENGTH_MAP = ENGINE_LEVELS.map((lvl) => ({
  label: lvl.label,
  skillLevel: lvl.skillLevel,
  uciElo: lvl.uciElo || lvl.approxElo,
}));

export function strengthLevelFromElo(elo) {
  return findLevelByElo(elo) - 1;
}

function parseMultiPvInfo(line) {
  if (!line.startsWith('info ') || !line.includes(' pv ')) return null;
  const multipvMatch = line.match(/\bmultipv\s+(\d+)/);
  const cpMatch = line.match(/\bscore\s+cp\s+(-?\d+)/);
  const mateMatch = line.match(/\bscore\s+mate\s+(-?\d+)/);
  const pvMatch = line.match(/\bpv\s+([a-h][1-8][a-h][1-8][qrbn]?)/);
  if (!pvMatch) return null;

  return {
    pvIndex: multipvMatch ? Number(multipvMatch[1]) : 1,
    cp: cpMatch ? Number(cpMatch[1]) : null,
    isMate: Boolean(mateMatch),
    move: pvMatch[1],
  };
}

function chooseCalibratedMove(bestMove, candidatesMap, cfg) {
  const model = cfg?.humanErrorModel;
  if (!model?.enabled || !bestMove || bestMove === '(none)') return bestMove;

  const pv1 = candidatesMap[1];
  if (!pv1 || pv1.isMate || pv1.cp === null) return bestMove;

  if (Math.random() >= (model.inaccuracyProb || 0)) {
    return bestMove;
  }

  // Pick a plausible human alternative within maxCpDrop centipawns of PV1
  const alternatives = Object.values(candidatesMap)
    .filter((c) => c.pvIndex > 1 && !c.isMate && c.cp !== null)
    .filter((c) => {
      const loss = pv1.cp - c.cp;
      return loss >= 0 && loss <= model.maxCpDrop;
    })
    .sort((a, b) => a.pvIndex - b.pvIndex);

  if (alternatives.length === 0) return bestMove;
  const pickIndex = alternatives.length > 1 && Math.random() < 0.35 ? 1 : 0;
  return alternatives[pickIndex].move || bestMove;
}

export function useStockfish({ initialLevel = 1 } = {}) {
  const workerRef = useRef(null);
  const resolverRef = useRef(null);
  const readyRef = useRef(false);
  const pvCandidatesRef = useRef({});
  const currentConfigRef = useRef(getEngineConfig(initialLevel));
  const [debugInfo, setDebugInfo] = useState(() => {
    const cfg = getEngineConfig(initialLevel);
    return {
      level: cfg.level || null,
      characterId: cfg.id || null,
      approxElo: cfg.approxElo || cfg.rating,
      optionsSent: formatUciOptionsString(cfg),
      isReady: false,
    };
  });

  const sendUciOptions = useCallback((cfg) => {
    const worker = workerRef.current;
    currentConfigRef.current = cfg;
    const summary = formatUciOptionsString(cfg);

    setDebugInfo({
      level: cfg.level || null,
      characterId: cfg.id || null,
      approxElo: cfg.approxElo || cfg.rating,
      optionsSent: summary,
      isReady: readyRef.current,
    });

    if (!worker) return;

    worker.postMessage(`setoption name Skill Level value ${cfg.skillLevel}`);

    if (cfg.uciElo) {
      worker.postMessage('setoption name UCI_LimitStrength value true');
      worker.postMessage(`setoption name UCI_Elo value ${cfg.uciElo}`);
    } else {
      worker.postMessage('setoption name UCI_LimitStrength value false');
    }

    const multiPv = cfg.humanErrorModel?.enabled ? cfg.humanErrorModel.multiPv || 3 : 1;
    worker.postMessage(`setoption name MultiPV value ${multiPv}`);
    worker.postMessage('isready');
  }, []);

  useEffect(() => {
    let active = true;
    const worker = new Worker('/stockfish/stockfish.js');
    workerRef.current = worker;
    readyRef.current = false;

    worker.onmessage = (e) => {
      if (!active) return;
      const line = typeof e.data === 'string' ? e.data : String(e.data);

      if (line === 'uciok') {
        sendUciOptions(currentConfigRef.current);
      }

      if (line === 'readyok') {
        readyRef.current = true;
        setDebugInfo((prev) => ({ ...prev, isReady: true }));
      }

      const info = parseMultiPvInfo(line);
      if (info && resolverRef.current) {
        pvCandidatesRef.current[info.pvIndex] = info;
      }

      if (line.startsWith('bestmove') && resolverRef.current) {
        const parts = line.split(' ');
        const rawBestMove = parts[1];
        const ponder = parts[3] || null;
        const selectedMove = chooseCalibratedMove(
          rawBestMove,
          pvCandidatesRef.current,
          currentConfigRef.current
        );
        const resolver = resolverRef.current;
        resolverRef.current = null;
        pvCandidatesRef.current = {};
        resolver({ bestMove: selectedMove, rawBestMove, ponder, line });
      }
    };

    worker.onerror = (err) => {
      console.error('[Stockfish Worker Error]', err);
    };

    worker.postMessage('uci');

    return () => {
      active = false;
      try {
        worker.postMessage('quit');
        worker.terminate();
      } catch (_) {}
      workerRef.current = null;
    };
  }, [sendUciOptions]);

  /**
   * Set engine strength by 1-based level (1 to 25).
   */
  const setLevel = useCallback(
    (level) => {
      const cfg = getEngineConfig(level);
      if (!currentConfigRef.current.id && currentConfigRef.current.level === cfg.level && readyRef.current) {
        return;
      }
      sendUciOptions(cfg);
    },
    [sendUciOptions]
  );

  /**
   * Set Grandmaster character strength profile ('carlsen' | 'nakamura' | 'caruana').
   */
  const setCharacter = useCallback(
    (characterId) => {
      const charCfg = getCharacterById(characterId);
      if (!charCfg) {
        sendUciOptions(getEngineConfig(25));
        return;
      }
      if (currentConfigRef.current.id === charCfg.id && readyRef.current) return;
      sendUciOptions(charCfg);
    },
    [sendUciOptions]
  );

  /**
   * Legacy bridge: updateStrength(skillLevel, uciElo)
   */
  const updateStrength = useCallback((skillLevel, uciElo) => {
    const worker = workerRef.current;
    if (!worker) return;
    worker.postMessage(`setoption name Skill Level value ${skillLevel}`);
    if (uciElo) {
      worker.postMessage('setoption name UCI_LimitStrength value true');
      worker.postMessage(`setoption name UCI_Elo value ${uciElo}`);
    } else {
      worker.postMessage('setoption name UCI_LimitStrength value false');
    }
    worker.postMessage('isready');
  }, []);

  /**
   * Request calibrated engine move respecting depth, node, movetime, and MultiPV settings.
   */
  const getBestMove = useCallback((fen, requestedMovetime = 1000) => {
    return new Promise((resolve, reject) => {
      if (!workerRef.current) return reject(new Error('Worker not initialized'));

      const cfg = currentConfigRef.current;
      const movetime = Math.min(requestedMovetime, cfg.movetimeCap || 3500);
      const depth = cfg.depthCap || 12;

      pvCandidatesRef.current = {};

      const timeout = setTimeout(() => {
        if (resolverRef.current) {
          resolverRef.current = null;
          pvCandidatesRef.current = {};
          reject(new Error('Stockfish timed out'));
        }
      }, Math.max(movetime * 2, 15000));

      resolverRef.current = (result) => {
        clearTimeout(timeout);
        resolve(result);
      };

      workerRef.current.postMessage(`position fen ${fen}`);
      if (cfg.nodesCap) {
        workerRef.current.postMessage(`go nodes ${cfg.nodesCap} depth ${depth}`);
      } else if (depth <= 4) {
        workerRef.current.postMessage(`go depth ${depth}`);
      } else {
        workerRef.current.postMessage(`go movetime ${movetime} depth ${depth}`);
      }
    });
  }, []);

  const terminate = useCallback(() => {
    if (workerRef.current) {
      try {
        workerRef.current.postMessage('quit');
        workerRef.current.terminate();
      } catch (_) {}
      workerRef.current = null;
    }
  }, []);

  return {
    getBestMove,
    setLevel,
    setCharacter,
    updateStrength,
    terminate,
    debugInfo,
    isReady: readyRef,
  };
}
