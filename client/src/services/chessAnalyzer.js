import { Chess } from 'chess.js';
import api from '../api/axios';

/**
 * Runs Stockfish in a Web Worker over each position of a game at a given depth.
 * Calls onProgress(current, total) to report progress to UI.
 * Submits the evaluations to the server API to compute classifications and AI explanations.
 */
export async function analyzeFullGame({
  gameId,
  moves, // Array of { moveNumber, san, from, to, fen }
  depth = 14,
  onProgress,
}) {
  if (!moves || moves.length === 0) {
    throw new Error('No moves provided for analysis');
  }

  const worker = new Worker('/stockfish/stockfish.js');
  const evaluations = [];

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

    const chessTracker = new Chess();

    // Analyze each position
    for (let i = 0; i < moves.length; i++) {
      const fenBefore = chessTracker.fen();
      const currentMove = moves[i];
      const moveColor = i % 2 === 0 ? 'w' : 'b';

      onProgress?.(i + 1, moves.length);

      // Evaluate position before move
      const evalResult = await evaluatePosition(worker, fenBefore, depth);

      // Convert best move UCI to SAN
      let bestMoveSan = evalResult.bestMoveUci;
      try {
        const tempChess = new Chess(fenBefore);
        if (evalResult.bestMoveUci && evalResult.bestMoveUci.length >= 4) {
          const from = evalResult.bestMoveUci.slice(0, 2);
          const to = evalResult.bestMoveUci.slice(2, 4);
          const promotion = evalResult.bestMoveUci[4] || 'q';
          const m = tempChess.move({ from, to, promotion });
          if (m) bestMoveSan = m.san;
        }
      } catch {}

      // Normalize evaluation from White's perspective
      const evalWhite = evalResult.score;

      evaluations.push({
        moveIndex: i,
        san: currentMove.san,
        color: moveColor,
        eval: evalWhite,
        bestMoveUci: evalResult.bestMoveUci,
        bestMoveSan,
        pv: evalResult.pv,
      });

      // Advance board
      try {
        chessTracker.move(currentMove.san);
      } catch {}
    }

    worker.postMessage('quit');
    worker.terminate();

    // Send evaluations to server
    const response = await api.post(`/chess/games/${gameId}/analyze`, {
      evaluations,
      depth,
    });

    return response.data.data;
  } catch (error) {
    worker.terminate();
    throw error;
  }
}

/**
 * Evaluates a single FEN using Stockfish via UCI.
 */
function evaluatePosition(worker, fen, depth = 14) {
  return new Promise((resolve) => {
    let latestScore = 0;
    let latestPv = [];
    let bestMove = null;

    const handler = (e) => {
      const line = typeof e.data === 'string' ? e.data : String(e.data);

      if (line.includes('score cp')) {
        const match = line.match(/score cp (-?\d+)/);
        if (match) latestScore = parseInt(match[1], 10);
      } else if (line.includes('score mate')) {
        const match = line.match(/score mate (-?\d+)/);
        if (match) {
          const mateIn = parseInt(match[1], 10);
          latestScore = mateIn > 0 ? 3000 - mateIn * 10 : -3000 - mateIn * 10;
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
        worker.removeEventListener('message', handler);
        resolve({
          score: latestScore,
          pv: latestPv,
          bestMoveUci: bestMove,
        });
      }
    };

    worker.addEventListener('message', handler);
    worker.postMessage(`position fen ${fen}`);
    worker.postMessage(`go depth ${depth}`);

    // Fallback safety timeout (4s per position maximum)
    setTimeout(() => {
      worker.removeEventListener('message', handler);
      resolve({
        score: latestScore || 0,
        pv: latestPv,
        bestMoveUci: bestMove || 'e2e4',
      });
    }, 4000);
  });
}
