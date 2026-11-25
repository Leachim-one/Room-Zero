import { Chess } from 'chess.js';
import api from '../api/axios';

/**
 * Synchronizes worker by sending 'isready' and awaiting 'readyok'.
 * Drains any pending engine output to guarantee a clean state.
 */
function syncWorker(worker) {
  return new Promise((resolve) => {
    const handler = (e) => {
      const line = typeof e.data === 'string' ? e.data : String(e.data);
      if (line === 'readyok') {
        worker.removeEventListener('message', handler);
        resolve();
      }
    };
    worker.addEventListener('message', handler);
    worker.postMessage('isready');
  });
}

/**
 * Runs Stockfish in a Web Worker over each position of a game at depth 12.
 * Calls onProgress(current, total) to report progress to UI.
 * Submits the evaluations to the server API to compute classifications and AI explanations.
 * 
 * Mathematical integrity rules:
 * 1. Evaluates all N+1 positions (initial P_0 through terminal P_N).
 * 2. Stockfish UCI 'score cp' and 'score mate' are strictly from the perspective of the side to move.
 *    Scores are strictly normalized to White's perspective (+ = White advantage, - = Black advantage).
 * 3. Terminal checkmates and draws are scored definitively (+10000 White wins, -10000 Black wins, 0 draw).
 * 4. Each move i records:
 *    - evalBefore: board evaluation before move i
 *    - evalAfter: board evaluation after move i
 *    - bestMoveSan / bestMoveUci / pv: engine recommendations from position before move i
 */
export async function analyzeFullGame({
  gameId,
  moves, // Array of { moveNumber, san, from, to, fen }
  depth = 12,
  onProgress,
}) {
  if (!moves || moves.length === 0) {
    throw new Error('No moves provided for analysis');
  }

  const worker = new Worker('/stockfish/stockfish.js');
  const totalPositions = moves.length + 1;

  try {
    // Wait for engine ready
    await new Promise((resolve) => {
      const handler = (e) => {
        const line = typeof e.data === 'string' ? e.data : String(e.data);
        if (line === 'uciok') {
          worker.postMessage('isready');
        } else if (line === 'readyok') {
          worker.removeEventListener('message', handler);
          resolve();
        }
      };
      worker.addEventListener('message', handler);
      worker.postMessage('uci');
    });

    // Reconstruct all N+1 board states
    const fens = [];
    const tracker = new Chess();
    fens.push(tracker.fen());

    for (let i = 0; i < moves.length; i++) {
      try {
        tracker.move(moves[i].san);
      } catch {
        try {
          tracker.move({ from: moves[i].from, to: moves[i].to, promotion: moves[i].promotion || 'q' });
        } catch {}
      }
      fens.push(tracker.fen());
    }

    // Evaluate all N+1 positions
    const posEvals = [];

    for (let p = 0; p < fens.length; p++) {
      onProgress?.(p + 1, totalPositions);
      const currentFen = fens[p];
      const testChess = new Chess(currentFen);
      const turn = testChess.turn(); // 'w' or 'b'

      if (testChess.isCheckmate()) {
        // Terminal checkmate: side whose turn it is is checkmated
        const scoreWhite = turn === 'b' ? 10000 : -10000;
        posEvals.push({
          scoreWhite,
          mateIn: 0,
          bestMoveUci: null,
          bestMoveSan: null,
          pv: [],
        });
      } else if (testChess.isDraw()) {
        posEvals.push({
          scoreWhite: 0,
          mateIn: null,
          bestMoveUci: null,
          bestMoveSan: null,
          pv: [],
        });
      } else {
        await syncWorker(worker);
        const evalResult = await evaluatePosition(worker, currentFen, depth);
        await syncWorker(worker);

        // Convert Stockfish side-to-move score to White's perspective
        const scoreWhite = turn === 'w' ? evalResult.score : -evalResult.score;

        let bestMoveSan = evalResult.bestMoveUci;
        try {
          if (evalResult.bestMoveUci && evalResult.bestMoveUci.length >= 4) {
            const from = evalResult.bestMoveUci.slice(0, 2);
            const to = evalResult.bestMoveUci.slice(2, 4);
            const promotion = evalResult.bestMoveUci[4] || 'q';
            const m = testChess.move({ from, to, promotion });
            if (m) bestMoveSan = m.san;
          }
        } catch {}

        posEvals.push({
          scoreWhite,
          mateIn: evalResult.mateIn !== null ? (turn === 'w' ? evalResult.mateIn : -evalResult.mateIn) : null,
          bestMoveUci: evalResult.bestMoveUci,
          bestMoveSan,
          pv: evalResult.pv,
        });
      }
    }

    worker.postMessage('quit');
    worker.terminate();

    // Build per-move evaluations
    const evaluations = [];
    for (let i = 0; i < moves.length; i++) {
      const currentMove = moves[i];
      const moveColor = i % 2 === 0 ? 'w' : 'b';
      const beforeEval = posEvals[i];
      const afterEval = posEvals[i + 1];

      evaluations.push({
        moveIndex: i,
        san: currentMove.san,
        color: moveColor,
        evalBefore: beforeEval.scoreWhite,
        evalAfter: afterEval.scoreWhite,
        eval: afterEval.scoreWhite, // Evaluation of board resulting from move i
        bestMoveUci: beforeEval.bestMoveUci,
        bestMoveSan: beforeEval.bestMoveSan,
        pv: beforeEval.pv || [],
        mateIn: afterEval.mateIn,
      });
    }

    // Send evaluations to server
    const response = await api.post(`/chess/games/${gameId}/analyze`, {
      evaluations,
      depth,
    });

    return response.data.data;
  } catch (error) {
    try {
      worker.terminate();
    } catch {}
    throw error;
  }
}

/**
 * Evaluates a single FEN using Stockfish via UCI.
 * Resolves with raw score (from perspective of side to move) and mate indication.
 */
function evaluatePosition(worker, fen, depth = 12) {
  return new Promise((resolve) => {
    let latestScore = 0;
    let mateIn = null;
    let latestPv = [];
    let bestMove = null;
    let isDone = false;

    let timer = null;
    let hardTimeout = null;

    const cleanup = () => {
      worker.removeEventListener('message', handler);
      if (timer) clearTimeout(timer);
      if (hardTimeout) clearTimeout(hardTimeout);
    };

    const finish = () => {
      if (isDone) return;
      isDone = true;
      cleanup();
      resolve({
        score: latestScore,
        mateIn,
        pv: latestPv,
        bestMoveUci: bestMove,
      });
    };

    const handler = (e) => {
      const line = typeof e.data === 'string' ? e.data : String(e.data);

      if (line.includes('score cp')) {
        const match = line.match(/score cp (-?\d+)/);
        if (match) {
          latestScore = parseInt(match[1], 10);
          mateIn = null;
        }
      } else if (line.includes('score mate')) {
        const match = line.match(/score mate (-?\d+)/);
        if (match) {
          const mateInMoves = parseInt(match[1], 10);
          mateIn = mateInMoves;
          latestScore = mateInMoves > 0 ? (10000 - mateInMoves * 10) : (-10000 - mateInMoves * 10);
        }
      }

      if (line.includes(' pv ')) {
        const parts = line.split(' pv ');
        if (parts[1]) {
          latestPv = parts[1].trim().split(/\s+/).slice(0, 5);
        }
      }

      if (line.startsWith('bestmove')) {
        const parts = line.split(' ');
        bestMove = parts[1];
        finish();
      }
    };

    // If search takes longer than 5000ms, send 'stop'.
    // Stockfish will immediately stop searching and output 'bestmove', which triggers finish().
    timer = setTimeout(() => {
      try {
        worker.postMessage('stop');
      } catch {}
    }, 5000);

    // Hard fallback only if engine worker completely hangs (12 seconds)
    hardTimeout = setTimeout(() => {
      if (!isDone) {
        finish();
      }
    }, 12000);

    worker.addEventListener('message', handler);
    worker.postMessage(`position fen ${fen}`);
    worker.postMessage(`go depth ${depth}`);
  });
}
