/**
 * useStockfish.js
 * React hook that manages a Stockfish Web Worker for move generation.
 *
 * The stockfish.js file (loaded via /stockfish/stockfish.js) is designed to
 * run as a Web Worker itself — it overrides self.onmessage internally.
 * We therefore load it directly as the worker script via URL, which is the
 * pattern recommended by stockfish.js's own README.
 *
 * Usage:
 *   const sf = useStockfish({ skillLevel: 10, uciElo: 1500 });
 *   sf.getBestMove(fen, movetime).then(move => ...)
 *   sf.terminate();
 */

import { useEffect, useRef, useCallback } from 'react';

// Map our 1-20 strength levels to UCI_Elo and Skill Level
export const STRENGTH_MAP = [
  { label: 'Beginner (800)',     skillLevel: 0,  uciElo: 800  },
  { label: 'Novice (900)',       skillLevel: 1,  uciElo: 900  },
  { label: 'Amateur (1000)',     skillLevel: 2,  uciElo: 1000 },
  { label: 'Club (1100)',        skillLevel: 3,  uciElo: 1100 },
  { label: 'Club (1200)',        skillLevel: 4,  uciElo: 1200 },
  { label: 'Intermediate (1300)',skillLevel: 5,  uciElo: 1300 },
  { label: 'Intermediate (1400)',skillLevel: 6,  uciElo: 1400 },
  { label: 'Solid (1500)',       skillLevel: 7,  uciElo: 1500 },
  { label: 'Solid (1600)',       skillLevel: 8,  uciElo: 1600 },
  { label: 'Advanced (1700)',    skillLevel: 9,  uciElo: 1700 },
  { label: 'Advanced (1800)',    skillLevel: 10, uciElo: 1800 },
  { label: 'Strong (1900)',      skillLevel: 11, uciElo: 1900 },
  { label: 'Strong (2000)',      skillLevel: 12, uciElo: 2000 },
  { label: 'Expert (2100)',      skillLevel: 13, uciElo: 2100 },
  { label: 'Expert (2200)',      skillLevel: 14, uciElo: 2200 },
  { label: 'Master (2300)',      skillLevel: 15, uciElo: 2300 },
  { label: 'Master (2400)',      skillLevel: 16, uciElo: 2400 },
  { label: 'IM (2500)',          skillLevel: 17, uciElo: 2500 },
  { label: 'GM (2700)',          skillLevel: 18, uciElo: 2700 },
  { label: 'Max (2900)',         skillLevel: 19, uciElo: 2900 },
  { label: 'Super-GM (3200)',    skillLevel: 20, uciElo: 3200 },
];

export function strengthLevelFromElo(elo) {
  // Find closest STRENGTH_MAP entry by uciElo
  let best = 0;
  let bestDiff = Infinity;
  for (let i = 0; i < STRENGTH_MAP.length; i++) {
    const diff = Math.abs(STRENGTH_MAP[i].uciElo - elo);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = i;
    }
  }
  return best;
}

export function useStockfish({ skillLevel = 10, uciElo = 1800 } = {}) {
  const workerRef = useRef(null);
  const resolverRef = useRef(null);
  const readyRef = useRef(false);
  const bufferRef = useRef([]);

  const send = useCallback((cmd) => {
    if (workerRef.current) {
      workerRef.current.postMessage(cmd);
    }
  }, []);

  useEffect(() => {
    // Load stockfish.js directly as the worker — it handles its own UCI I/O
    const worker = new Worker('/stockfish/stockfish.js');
    workerRef.current = worker;
    readyRef.current = false;

    worker.onmessage = (e) => {
      const line = typeof e.data === 'string' ? e.data : String(e.data);

      // Buffer all lines
      bufferRef.current.push(line);

      if (line === 'uciok') {
        // Configure engine
        worker.postMessage(`setoption name Skill Level value ${skillLevel}`);
        worker.postMessage(`setoption name UCI_LimitStrength value true`);
        worker.postMessage(`setoption name UCI_Elo value ${uciElo}`);
        worker.postMessage('isready');
      }

      if (line === 'readyok') {
        readyRef.current = true;
      }

      // Best move response
      if (line.startsWith('bestmove') && resolverRef.current) {
        const parts = line.split(' ');
        const bestMove = parts[1]; // e.g. "e2e4"
        const ponder = parts[3] || null; // e.g. "e7e5"
        const resolver = resolverRef.current;
        resolverRef.current = null;
        resolver({ bestMove, ponder, line });
      }
    };

    worker.onerror = (err) => {
      console.error('[Stockfish Worker Error]', err);
    };

    worker.postMessage('uci');

    return () => {
      worker.postMessage('quit');
      worker.terminate();
    };
  }, [skillLevel, uciElo]);

  /**
   * Ask engine for best move.
   * @param {string} fen - Position FEN
   * @param {number} movetime - Ms to think (0 = use depth instead)
   * @param {number} depth - Search depth (used when movetime === 0)
   * @returns {Promise<{bestMove: string, ponder: string|null}>}
   */
  const getBestMove = useCallback(
    (fen, movetime = 1000, depth = 0) => {
      return new Promise((resolve, reject) => {
        if (!workerRef.current) return reject(new Error('Worker not initialized'));

        resolverRef.current = resolve;
        workerRef.current.postMessage(`position fen ${fen}`);

        if (movetime > 0) {
          workerRef.current.postMessage(`go movetime ${movetime}`);
        } else {
          workerRef.current.postMessage(`go depth ${depth || 12}`);
        }

        // Safety timeout: 2× movetime or 30s
        const timeout = setTimeout(() => {
          if (resolverRef.current) {
            resolverRef.current = null;
            reject(new Error('Stockfish timed out'));
          }
        }, Math.max(movetime * 2, 30000));

        // Clear timeout on resolution
        const originalResolve = resolve;
        resolverRef.current = (result) => {
          clearTimeout(timeout);
          originalResolve(result);
        };
      });
    },
    []
  );

  const updateStrength = useCallback((newSkillLevel, newUciElo) => {
    send(`setoption name Skill Level value ${newSkillLevel}`);
    send(`setoption name UCI_LimitStrength value true`);
    send(`setoption name UCI_Elo value ${newUciElo}`);
    send('isready');
  }, [send]);

  const terminate = useCallback(() => {
    if (workerRef.current) {
      workerRef.current.postMessage('quit');
      workerRef.current.terminate();
      workerRef.current = null;
    }
  }, []);

  return { getBestMove, updateStrength, terminate, isReady: readyRef };
}
