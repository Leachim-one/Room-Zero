import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Chess } from 'chess.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_PATH = path.resolve(__dirname, '../seeds/data/lichessOpeningsCC0.json');

let cachedBook = null;

function normalizeFenKey(fen, includeEp = false) {
  const parts = String(fen || '').trim().split(/\s+/);
  if (parts.length < 3) return '';
  if (includeEp && parts.length >= 4) {
    return `${parts[0]} ${parts[1]} ${parts[2]} ${parts[3]}`;
  }
  return `${parts[0]} ${parts[1]} ${parts[2]}`;
}

function buildMoveExplanation(san, moveObj, openingName) {
  if (!moveObj) return `Book continuation (${openingName || 'Classical theory'}).`;
  if (san === 'O-O' || san === 'O-O-O') {
    return `Castles the King to safety and activates the Rook (${openingName || 'Opening book'}).`;
  }
  const toSq = moveObj.to;
  const piece = moveObj.piece;
  if (piece === 'p' && ['e4', 'd4', 'e5', 'd5'].includes(toSq)) {
    return `Claims central space on ${toSq} and opens diagonals for piece development (${openingName || 'Classical center'}).`;
  }
  if (piece === 'p' && ['c4', 'c5'].includes(toSq)) {
    return `Challenges the enemy center asymmetrically from the c-file (${openingName || 'Classical flank break'}).`;
  }
  if (piece === 'n' && ['f3', 'c3', 'f6', 'c6', 'd2', 'd7'].includes(toSq)) {
    return `Develops a Knight toward central influence (${openingName || 'Development'}).`;
  }
  if (piece === 'b' && toSq === 'c4') {
    return `Places the Bishop on the active a2-g8 diagonal aiming at f7 (${openingName || 'Italian Game'}).`;
  }
  if (piece === 'b' && toSq === 'b5') {
    return `Pressures Black's c6 defender and fights indirectly for e5 (${openingName || 'Ruy Lopez'}).`;
  }
  if (piece === 'b') {
    return `Develops the Bishop to an active diagonal preparing castling (${openingName || 'Classical development'}).`;
  }
  return `Mainstream theory move in ${openingName || 'opening book'}.`;
}

function loadBook() {
  if (cachedBook) return cachedBook;

  const raw = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
  const exactNodes = new Map();
  const baseNodes = new Map();

  const ensureNode = (map, key) => {
    let node = map.get(key);
    if (!node) {
      node = {
        names: new Set(),
        ecos: new Set(),
        categories: new Set(),
        continuations: new Map(),
      };
      map.set(key, node);
    }
    return node;
  };

  for (const variation of raw.variations || []) {
    const chess = new Chess();
    for (let i = 0; i < variation.movesSan.length; i++) {
      const preFen = chess.fen();
      const san = variation.movesSan[i];
      const uci = variation.movesUci[i];
      let moved = null;
      try {
        moved = chess.move(san);
      } catch {
        break;
      }
      if (!moved) break;
      const postFen = chess.fen();

      for (const [map, includeEp] of [
        [exactNodes, true],
        [baseNodes, false],
      ]) {
        const key = normalizeFenKey(preFen, includeEp);
        const node = ensureNode(map, key);
        if (i > 0) {
          node.names.add(variation.name);
          node.ecos.add(variation.eco);
          node.categories.add(variation.category);
        }

        let cont = node.continuations.get(uci);
        if (!cont) {
          cont = {
            san: moved.san,
            uci,
            toFen: postFen,
            weight: 0,
            names: [],
            ecos: [],
            categories: [],
            samplePiece: moved.piece,
            sampleTo: moved.to,
          };
          node.continuations.set(uci, cont);
        }
        cont.weight += 1;
        if (!cont.names.includes(variation.name) && cont.names.length < 4) {
          cont.names.push(variation.name);
        }
        if (!cont.ecos.includes(variation.eco)) cont.ecos.push(variation.eco);
        if (!cont.categories.includes(variation.category)) cont.categories.push(variation.category);
      }

      // Register terminal node too
      if (i === variation.movesSan.length - 1) {
        for (const [map, includeEp] of [
          [exactNodes, true],
          [baseNodes, false],
        ]) {
          const endKey = normalizeFenKey(postFen, includeEp);
          const endNode = ensureNode(map, endKey);
          endNode.names.add(variation.name);
          endNode.ecos.add(variation.eco);
          endNode.categories.add(variation.category);
        }
      }
    }
  }

  cachedBook = {
    source: raw.source,
    license: raw.license,
    totalVariations: raw.totalVariations,
    categoryCounts: raw.categoryCounts,
    exactNodes,
    baseNodes,
  };
  return cachedBook;
}

export function getBookMetadata() {
  const book = loadBook();
  return {
    source: book.source,
    license: book.license,
    totalVariations: book.totalVariations,
    categoryCounts: book.categoryCounts,
  };
}

export function lookupOpeningPosition({ fen, category = null } = {}) {
  const book = loadBook();
  const targetFen = fen || new Chess().fen();
  const exactKey = normalizeFenKey(targetFen, true);
  const baseKey = normalizeFenKey(targetFen, false);
  const node = book.exactNodes.get(exactKey) || book.baseNodes.get(baseKey);

  if (!node) {
    return {
      inBook: false,
      positionName: null,
      ecos: [],
      categories: [],
      continuations: [],
    };
  }

  const list = Array.from(node.continuations.values()).map((c) => {
    const matchesCategory = !category || c.categories.includes(category);
    return {
      san: c.san,
      uci: c.uci,
      toFen: c.toFen,
      weight: c.weight,
      matchesCategory,
      openingName: c.names[0] || null,
      names: c.names,
      ecos: c.ecos,
      categories: c.categories,
      rationale: buildMoveExplanation(
        c.san,
        { piece: c.samplePiece, to: c.sampleTo },
        c.names[0]
      ),
    };
  });

  list.sort((a, b) => {
    if (a.matchesCategory !== b.matchesCategory) return a.matchesCategory ? -1 : 1;
    return b.weight - a.weight;
  });

  return {
    inBook: list.length > 0,
    positionName: Array.from(node.names)[0] || null,
    ecos: Array.from(node.ecos).slice(0, 5),
    categories: Array.from(node.categories),
    continuations: list,
  };
}

function analyzeDeviation(beforeChess, moveObj) {
  const toSq = moveObj.to;
  const piece = moveObj.piece;
  const ply = beforeChess.moveNumber();

  if (piece === 'q' && ply <= 4) {
    return `Deviates from opening theory with an early Queen move (${moveObj.san}); your opponent can develop minor pieces with tempo attacking the Queen. Continue against the engine to see how Black exploits it.`;
  }
  if (piece === 'p' && ['a', 'h'].includes(toSq[0]) && ply <= 5) {
    return `Sideline rook-pawn push (${moveObj.san}) leaves the center uncontested. Play continues dynamically against the engine from here.`;
  }
  if (piece === 'p' && toSq === 'f3' && moveObj.color === 'w' && ply <= 4) {
    return `${moveObj.san} weakens the e1-h4 diagonal and takes the natural f3 square from your Knight. Let the engine test your setup.`;
  }
  if (piece === 'n' && ['a', 'h'].includes(toSq[0])) {
    return `"A Knight on the rim is dim" (${moveObj.san}) controls fewer central squares than Nf3/Nc3. Continuing vs Stockfish.`;
  }
  if (['e4', 'd4', 'e5', 'd5', 'c4', 'c5'].includes(toSq) || piece === 'n' || piece === 'b') {
    return `${moveObj.san} steps out of the specific target repertoire line, though it remains playable under development/center principles. Continuing against Stockfish defense.`;
  }
  return `${moveObj.san} leaves main opening book theory; Stockfish will now respond dynamically from this position.`;
}

export function evaluateOpeningMove({
  fen,
  move,
  expectedCategory = null,
  expectedMoves = [],
  replySeed = 0,
} = {}) {
  const chess = new Chess(fen);
  let moveObj = null;
  try {
    if (typeof move === 'string') {
      const clean = move.trim();
      if (/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(clean)) {
        moveObj = chess.move({
          from: clean.slice(0, 2),
          to: clean.slice(2, 4),
          promotion: clean[4] || undefined,
        });
      } else {
        moveObj = chess.move(clean);
      }
    } else if (move && move.from && move.to) {
      moveObj = chess.move({
        from: move.from,
        to: move.to,
        promotion: move.promotion || undefined,
      });
    }
  } catch {
    moveObj = null;
  }

  if (!moveObj) {
    return {
      legal: false,
      inBook: false,
      status: 'illegal',
      reason: 'That move is not legal in this position.',
    };
  }

  const playedUci = `${moveObj.from}${moveObj.to}${moveObj.promotion || ''}`;
  const playedSan = moveObj.san;
  const fenAfter = chess.fen();

  const lookupBefore = lookupOpeningPosition({ fen, category: expectedCategory });
  const matchedBookMove = lookupBefore.continuations.find((c) => c.uci === playedUci || c.san === playedSan);

  const expectedMatches = Array.isArray(expectedMoves) && expectedMoves.length > 0
    ? expectedMoves.some((m) => {
        const clean = String(m).replace(/[+#?!]/g, '');
        return clean === playedSan.replace(/[+#]/g, '') || clean === playedUci;
      })
    : true;

  const isTargetBookMove =
    Boolean(matchedBookMove && matchedBookMove.matchesCategory) ||
    (expectedMatches && lookupBefore.continuations.some((c) => c.uci === playedUci));

  // If strictly requiring lesson target and player played another opening entirely or left book
  if (!isTargetBookMove) {
    const beforeChess = new Chess(fen);
    const deviationReason = matchedBookMove
      ? `You played ${playedSan} (${matchedBookMove.openingName || 'another opening book line'}), departing from this lesson's target system. You can either follow the recommended line or play on against Stockfish.`
      : analyzeDeviation(beforeChess, moveObj);

    return {
      legal: true,
      inBook: Boolean(matchedBookMove),
      matchedTargetOpening: false,
      status: matchedBookMove ? 'other_opening' : 'out_of_book',
      played: { san: playedSan, uci: playedUci },
      fenAfter,
      openingName: matchedBookMove?.openingName || null,
      explanation: deviationReason,
      suggestedMoves: lookupBefore.continuations
        .filter((c) => c.matchesCategory)
        .slice(0, 3)
        .map((c) => ({ san: c.san, uci: c.uci, openingName: c.openingName })),
      opponentReply: null,
      handoffToEngine: true,
    };
  }

  // Pick a book reply for the opponent from fenAfter
  const lookupAfter = lookupOpeningPosition({ fen: fenAfter, category: expectedCategory });
  const categoryReplies = lookupAfter.continuations.filter((c) => c.matchesCategory);
  const candidateReplies = categoryReplies.length > 0 ? categoryReplies : lookupAfter.continuations;

  let opponentReply = null;
  if (candidateReplies.length > 0 && !chess.isGameOver()) {
    // Deterministically vary across top replies using replySeed, preferring high-frequency theoretical moves
    const pool = candidateReplies.slice(0, Math.min(3, candidateReplies.length));
    const chosen = pool[Math.abs(Number(replySeed) || 0) % pool.length];
    opponentReply = {
      san: chosen.san,
      uci: chosen.uci,
      fenAfter: chosen.toFen,
      openingName: chosen.openingName,
      ecos: chosen.ecos,
      rationale: chosen.rationale,
    };
  }

  return {
    legal: true,
    inBook: true,
    matchedTargetOpening: true,
    status: opponentReply ? 'book_continue' : 'book_complete',
    played: { san: playedSan, uci: playedUci },
    fenAfter,
    openingName: matchedBookMove?.openingName || opponentReply?.openingName || lookupBefore.positionName,
    ecos: matchedBookMove?.ecos || [],
    explanation:
      matchedBookMove?.rationale ||
      buildMoveExplanation(playedSan, moveObj, lookupBefore.positionName),
    opponentReply,
    handoffToEngine: !opponentReply,
  };
}
