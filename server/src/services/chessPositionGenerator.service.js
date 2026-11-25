import { Chess } from 'chess.js';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

function sq(fileIdx, rankNum) {
  return `${FILES[fileIdx]}${rankNum}`;
}

function chebyshevDist(f1, r1, f2, r2) {
  return Math.max(Math.abs(f1 - f2), Math.abs(r1 - r2));
}

function buildFenFromPieces(pieces, turn = 'w') {
  const board = Array.from({ length: 8 }, () => Array(8).fill(''));
  for (const p of pieces) {
    const rankRow = 8 - p.rank;
    board[rankRow][p.file] = p.code;
  }
  const rows = board.map((row) => {
    let out = '';
    let empty = 0;
    for (const cell of row) {
      if (!cell) {
        empty += 1;
      } else {
        if (empty > 0) {
          out += String(empty);
          empty = 0;
        }
        out += cell;
      }
    }
    if (empty > 0) out += String(empty);
    return out;
  });
  return `${rows.join('/')} ${turn} - - 0 1`;
}

function isValidPlayablePosition(fen) {
  try {
    const c = new Chess(fen);
    if (c.isGameOver() || c.inCheck()) return false;
    // Also ensure opposite side is not somehow in check or stalemated immediately if swapped
    const parts = fen.split(' ');
    parts[1] = parts[1] === 'w' ? 'b' : 'w';
    const opp = new Chess(parts.join(' '));
    if (opp.inCheck() || opp.isStalemate()) return false;
    return c.moves().length > 0;
  } catch {
    return false;
  }
}

export function generateKqMate(seed = 0) {
  const configs = [
    { wk: [5, 5], wq: [3, 4], bk: [7, 7], hint: 'Fence the Black King toward the top-right corner with your Queen a knight-jump away.' },
    { wk: [2, 5], wq: [4, 4], bk: [0, 7], hint: 'Shrink the box around the a8 corner without causing stalemate.' },
    { wk: [4, 3], wq: [2, 4], bk: [7, 2], hint: 'Bring your King closer and shrink the Queen box along the 2nd or 3rd rank.' },
    { wk: [5, 3], wq: [1, 5], bk: [3, 1], hint: 'Restrict Black toward the 1st rank while closing in with your King.' },
    { wk: [3, 6], wq: [5, 5], bk: [1, 8], hint: 'Keep the Black King trapped on the 8th rank and walk your King in for the kill.' },
    { wk: [6, 4], wq: [4, 6], bk: [4, 1], hint: 'Cut off the 2nd rank cleanly with your Queen, then bring your King up.' },
  ];
  const s = Math.abs(Math.floor(Number(seed) || 0));
  for (let i = 0; i < configs.length; i++) {
    const cfg = configs[(s + i) % configs.length];
    const fen = buildFenFromPieces([
      { file: cfg.wk[0], rank: cfg.wk[1], code: 'K' },
      { file: cfg.wq[0], rank: cfg.wq[1], code: 'Q' },
      { file: cfg.bk[0], rank: cfg.bk[1], code: 'k' },
    ]);
    if (chebyshevDist(cfg.wk[0], cfg.wk[1], cfg.bk[0], cfg.bk[1]) >= 2 && isValidPlayablePosition(fen)) {
      return {
        generator: 'kq_mate',
        seed: (s + i) % configs.length,
        fen,
        turn: 'w',
        goal: 'checkmate',
        instruction: `Queen & King vs King #${((s + i) % configs.length) + 1}: Box in the lone King and force checkmate without stalemating.`,
        hint: cfg.hint,
      };
    }
  }
  throw new Error('Failed to generate legal kq_mate position');
}

export function generateKrMate(seed = 0) {
  const configs = [
    { wk: [4, 4], wr: [0, 5], bk: [4, 6] },
    { wk: [3, 4], wr: [7, 5], bk: [2, 6] },
    { wk: [5, 5], wr: [1, 6], bk: [5, 7] },
    { wk: [2, 4], wr: [6, 5], bk: [3, 6] },
    { wk: [4, 3], wr: [7, 2], bk: [2, 1] },
    { wk: [5, 3], wr: [0, 2], bk: [6, 1] },
  ];
  const s = Math.abs(Math.floor(Number(seed) || 0));
  for (let i = 0; i < configs.length; i++) {
    const cfg = configs[(s + i) % configs.length];
    const fen = buildFenFromPieces([
      { file: cfg.wk[0], rank: cfg.wk[1], code: 'K' },
      { file: cfg.wr[0], rank: cfg.wr[1], code: 'R' },
      { file: cfg.bk[0], rank: cfg.bk[1], code: 'k' },
    ]);
    if (chebyshevDist(cfg.wk[0], cfg.wk[1], cfg.bk[0], cfg.bk[1]) >= 2 && isValidPlayablePosition(fen)) {
      return {
        generator: 'kr_mate',
        seed: (s + i) % configs.length,
        fen,
        turn: 'w',
        goal: 'checkmate',
        instruction: `Rook & King Mate #${((s + i) % configs.length) + 1}: Cut off the enemy King, seize opposition with your King, and deliver checkmate.`,
        hint: 'Avoid aimless checks. Cut off ranks/files with your Rook and walk your King opposite theirs.',
      };
    }
  }
  throw new Error('Failed to generate legal kr_mate position');
}

export function generateTwoRooksMate(seed = 0) {
  const configs = [
    { wk: [4, 1], r1: [0, 3], r2: [1, 4], bk: [3, 5] },
    { wk: [6, 1], r1: [0, 2], r2: [1, 3], bk: [4, 5] },
    { wk: [1, 1], r1: [6, 4], r2: [7, 3], bk: [3, 6] },
    { wk: [7, 8], r1: [0, 6], r2: [1, 5], bk: [3, 3] },
    { wk: [2, 2], r1: [7, 4], r2: [6, 5], bk: [3, 7] },
  ];
  const s = Math.abs(Math.floor(Number(seed) || 0));
  for (let i = 0; i < configs.length; i++) {
    const cfg = configs[(s + i) % configs.length];
    const fen = buildFenFromPieces([
      { file: cfg.wk[0], rank: cfg.wk[1], code: 'K' },
      { file: cfg.r1[0], rank: cfg.r1[1], code: 'R' },
      { file: cfg.r2[0], rank: cfg.r2[1], code: 'R' },
      { file: cfg.bk[0], rank: cfg.bk[1], code: 'k' },
    ]);
    if (isValidPlayablePosition(fen)) {
      return {
        generator: 'two_rooks_mate',
        seed: (s + i) % configs.length,
        fen,
        turn: 'w',
        goal: 'checkmate',
        instruction: `Two-Rook Ladder #${((s + i) % configs.length) + 1}: Walk your Rooks in alternating rank/file steps to mate the King on the edge.`,
        hint: 'Push the Black King toward the edge one rank at a time; swing a Rook to the opposite side if the King attacks it.',
      };
    }
  }
  throw new Error('Failed to generate legal two_rooks_mate position');
}

export function generateOppositionKp(seed = 0) {
  // Strictly central/non-rook pawns (files c-f) with winning King-ahead / outflanking geometry
  const configs = [
    { wk: [4, 5], wp: [4, 4], bk: [4, 8], desc: 'White King on e5 ahead of e4 vs Ke8 — step onto a 6th-rank key square to promote.' },
    { wk: [3, 5], wp: [3, 4], bk: [4, 7], desc: 'White King on d5 ahead of d4 vs Ke7 — outflank to c6 and escort the pawn home.' },
    { wk: [4, 4], wp: [4, 3], bk: [4, 7], desc: 'White King on e4 ahead of e3 vs Ke7 — advance to seize key squares and promote.' },
    { wk: [2, 5], wp: [2, 4], bk: [2, 8], desc: 'White King on c5 ahead of c4 vs Kc8 — invade the 6th rank cleanly.' },
    { wk: [5, 5], wp: [5, 4], bk: [5, 8], desc: 'White King on f5 ahead of f4 vs Kf8 — occupy e6 or g6 to win by force.' },
    { wk: [3, 4], wp: [3, 3], bk: [3, 7], desc: 'White King on d4 ahead of d3 vs Kd7 — drive your King onto the 5th and 6th ranks.' },
  ];
  const s = Math.abs(Math.floor(Number(seed) || 0));
  for (let i = 0; i < configs.length; i++) {
    const cfg = configs[(s + i) % configs.length];
    const fen = buildFenFromPieces([
      { file: cfg.wk[0], rank: cfg.wk[1], code: 'K' },
      { file: cfg.wp[0], rank: cfg.wp[1], code: 'P' },
      { file: cfg.bk[0], rank: cfg.bk[1], code: 'k' },
    ]);
    if (isValidPlayablePosition(fen)) {
      return {
        generator: 'opposition_kp',
        seed: (s + i) % configs.length,
        fen,
        turn: 'w',
        goal: 'promote',
        instruction: `King & Pawn Conversion #${((s + i) % configs.length) + 1}: Outflank the defending King and promote your ${sq(cfg.wp[0], cfg.wp[1])} pawn to a Queen.`,
        hint: 'Keep your King ahead of your pawn and use opposition to shoulder the defender aside.',
        note: cfg.desc,
      };
    }
  }
  throw new Error('Failed to generate legal opposition_kp position');
}

export function generateRuleOfSquare(seed = 0) {
  // Pawn on rank 4/5 where Black King is strictly outside the pawn's square, so sprinting immediately wins!
  const configs = [
    { wk: [0, 2], wp: [3, 5], bk: [6, 1] }, // d5 pawn (3 steps to d8) vs Kg1 (6 steps away)
    { wk: [7, 2], wp: [2, 5], bk: [6, 2] }, // c5 pawn (3 steps to c8) vs Kg2 (6 steps)
    { wk: [1, 2], wp: [4, 5], bk: [7, 1] }, // e5 pawn vs Kh1 (King outside square)
    { wk: [0, 3], wp: [5, 5], bk: [1, 1] }, // f5 pawn vs Kb1 (King outside square)
    { wk: [6, 2], wp: [3, 6], bk: [0, 3] }, // d6 pawn (2 steps to d8) vs Ka3 (5 steps)
    { wk: [2, 1], wp: [4, 6], bk: [0, 2] }, // e6 pawn (2 steps to e8) vs Ka2
  ];
  const s = Math.abs(Math.floor(Number(seed) || 0));
  for (let i = 0; i < configs.length; i++) {
    const cfg = configs[(s + i) % configs.length];
    const fen = buildFenFromPieces([
      { file: cfg.wk[0], rank: cfg.wk[1], code: 'K' },
      { file: cfg.wp[0], rank: cfg.wp[1], code: 'P' },
      { file: cfg.bk[0], rank: cfg.bk[1], code: 'k' },
    ]);
    const promoFile = cfg.wp[0];
    const distPawnToPromo = 8 - cfg.wp[1];
    const distBlackKingToPromo = chebyshevDist(cfg.bk[0], cfg.bk[1], promoFile, 8);
    if (distBlackKingToPromo > distPawnToPromo && isValidPlayablePosition(fen)) {
      return {
        generator: 'rule_of_square',
        seed: (s + i) % configs.length,
        fen,
        turn: 'w',
        goal: 'promote',
        instruction: `Rule of the Square #${((s + i) % configs.length) + 1}: Check the square of the ${sq(cfg.wp[0], cfg.wp[1])} pawn and sprint it to promotion before Black can catch up.`,
        hint: 'Do not waste moves with your King if the defender is outside the square — push the pawn every move!',
      };
    }
  }
  throw new Error('Failed to generate legal rule_of_square position');
}

export const POSITION_GENERATORS = {
  kq_mate: generateKqMate,
  kr_mate: generateKrMate,
  two_rooks_mate: generateTwoRooksMate,
  opposition_kp: generateOppositionKp,
  rule_of_square: generateRuleOfSquare,
};

export function generateEndgameChallenge(generatorType, seed = 0) {
  const fn = POSITION_GENERATORS[generatorType];
  if (!fn) {
    throw new Error(`Unknown chess position generator "${generatorType}"`);
  }
  return fn(seed);
}
