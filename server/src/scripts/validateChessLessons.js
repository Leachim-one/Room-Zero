import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { Chess } from 'chess.js';
import { CHESS_LESSONS, CHESS_MODULES } from '../config/chessLessons.js';
import { applyLessonBlueprint } from '../config/chessLessonBlueprints.js';
import { POSITION_GENERATORS, generateEndgameChallenge } from '../services/chessPositionGenerator.service.js';
import { getBookMetadata, lookupOpeningPosition } from '../services/chessOpenings.service.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../../..');
const STOCKFISH_PATH = path.join(REPO_ROOT, 'client', 'public', 'stockfish', 'stockfish.js');

function countWords(str) {
  return String(str || '').trim().split(/\s+/).filter(Boolean).length;
}

function createNodeStockfish() {
  const sfCode = fs.readFileSync(STOCKFISH_PATH, 'utf8');
  let listeners = [];

  const ctx = {
    console,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    TextDecoder,
    TextEncoder,
    performance: globalThis.performance,
    postMessage(msg) {
      const text = typeof msg === 'string' ? msg : String(msg);
      for (const fn of listeners) fn(text);
    },
  };
  ctx.self = ctx;
  ctx.global = ctx;
  ctx.globalThis = ctx;

  vm.createContext(ctx);
  vm.runInContext(sfCode, ctx, { filename: 'stockfish.js' });

  const send = (cmd) => {
    if (typeof ctx.onmessage === 'function') {
      ctx.onmessage({ data: cmd });
    }
  };

  const waitFor = (predicate, timeoutMs = 15000) =>
    new Promise((resolve, reject) => {
      const lines = [];
      let done = false;
      const timer = setTimeout(() => {
        if (!done) {
          done = true;
          listeners = listeners.filter((l) => l !== handler);
          reject(new Error(`Stockfish timeout waiting after ${lines.slice(-5).join(' | ')}`));
        }
      }, timeoutMs);

      const handler = (line) => {
        lines.push(line);
        if (predicate(line, lines)) {
          done = true;
          clearTimeout(timer);
          listeners = listeners.filter((l) => l !== handler);
          resolve(lines);
        }
      };
      listeners.push(handler);
    });

  return {
    async init() {
      const p = waitFor((line) => line === 'uciok');
      send('uci');
      await p;
      const p2 = waitFor((line) => line === 'readyok');
      send('isready');
      await p2;
    },
    async analyze(fen, depth = 7) {
      const turn = fen.split(' ')[1] || 'w';
      const ready = waitFor((line) => line === 'readyok');
      send('stop');
      send('ucinewgame');
      send('isready');
      await ready;

      let scoreCp = 0;
      let mateIn = null;
      let bestMove = null;
      let pv = '';

      const p = waitFor((line) => {
        if (line.startsWith('info ') && line.includes(' score ')) {
          const mCp = line.match(/\bscore cp (-?\d+)/);
          const mMate = line.match(/\bscore mate (-?\d+)/);
          const mPv = line.match(/\bpv (.+)$/);
          if (mCp) {
            const raw = Number.parseInt(mCp[1], 10);
            scoreCp = turn === 'w' ? raw : -raw;
            mateIn = null;
          } else if (mMate) {
            const rawM = Number.parseInt(mMate[1], 10);
            mateIn = turn === 'w' ? rawM : -rawM;
            scoreCp = mateIn > 0 ? 10000 - mateIn * 100 : -10000 - mateIn * 100;
          }
          if (mPv) pv = mPv[1].trim();
        }
        if (line.startsWith('bestmove ')) {
          bestMove = line.split(/\s+/)[1] || null;
          return true;
        }
        return false;
      });

      send(`position fen ${fen}`);
      send(`go depth ${depth}`);
      await p;
      return { scoreCp, mateIn, bestMove, pv };
    },
    terminate() {
      try {
        send('quit');
      } catch {
        // ignore
      }
      listeners = [];
    },
  };
}

function tryChessMove(chess, moveToken) {
  const clean = String(moveToken || '').replace(/[+#?!]+$/g, '').trim();
  try {
    if (/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(clean)) {
      return chess.move({
        from: clean.slice(0, 2),
        to: clean.slice(2, 4),
        promotion: clean[4] || undefined,
      });
    }
    return chess.move(moveToken);
  } catch {
    return null;
  }
}

async function main() {
  const errors = [];
  const warnings = [];

  if (CHESS_LESSONS.length !== 43) {
    errors.push(`Expected 43 lessons, found ${CHESS_LESSONS.length}`);
  }
  const seenIds = new Set();
  for (const raw of CHESS_LESSONS) {
    if (seenIds.has(raw.id)) errors.push(`Duplicate lesson id: ${raw.id}`);
    seenIds.add(raw.id);
  }
  if (!seenIds.has('mate_bodens_mate')) {
    errors.push('Missing 43rd lesson: mate_bodens_mate');
  }
  for (const mod of CHESS_MODULES) {
    const modKey = mod.key || mod.id;
    if (!CHESS_LESSONS.some((l) => l.module === modKey)) {
      errors.push(`Module has no lessons: ${modKey}`);
    }
  }

  const bookMeta = getBookMetadata();
  if (!bookMeta || bookMeta.license !== 'CC0-1.0' || bookMeta.totalVariations < 150) {
    errors.push(`Invalid CC0 openings book: ${JSON.stringify(bookMeta)}`);
  }

  const sf = createNodeStockfish();
  await sf.init();

  try {
    for (const rawLesson of CHESS_LESSONS) {
      const lesson = applyLessonBlueprint(rawLesson);

      // 1. Validate legacy fen + solutionMoves[0]
      try {
        const cLegacy = new Chess(lesson.fen);
        const allowBareKingsLegacy = lesson.id === 'endgame_direct_opposition';
        if (cLegacy.isGameOver() && !allowBareKingsLegacy) {
          errors.push(`[${lesson.id}] legacy fen is already game over`);
        } else if (Array.isArray(lesson.solutionMoves) && lesson.solutionMoves.length > 0 && !cLegacy.isGameOver()) {
          const m = tryChessMove(new Chess(lesson.fen), lesson.solutionMoves[0]);
          if (!m) errors.push(`[${lesson.id}] illegal legacy solutionMoves[0]: ${lesson.solutionMoves[0]}`);
        }
      } catch (e) {
        errors.push(`[${lesson.id}] invalid legacy fen: ${e.message}`);
      }

      // 2. Validate Read summary <= 120 words
      const wc = countWords(lesson.text?.summary);
      if (wc === 0 || wc > 120) {
        errors.push(`[${lesson.id}] text.summary word count ${wc} violates 1..120 rule`);
      }
      if (!lesson.text?.keyIdea) errors.push(`[${lesson.id}] missing text.keyIdea`);
      if (!Array.isArray(lesson.text?.commonMistakes) || lesson.text.commonMistakes.length < 2) {
        errors.push(`[${lesson.id}] requires >= 2 commonMistakes`);
      }

      // 3. Validate Watch demo moves + captions
      if (!lesson.demo?.startFen || !Array.isArray(lesson.demo?.moves) || lesson.demo.moves.length === 0) {
        errors.push(`[${lesson.id}] demo requires startFen and >= 1 move`);
      } else {
        if ((lesson.demo.captions || []).length !== lesson.demo.moves.length) {
          errors.push(`[${lesson.id}] demo.captions length mismatch (${lesson.demo.captions?.length} vs ${lesson.demo.moves.length})`);
        }
        try {
          const cDemo = new Chess(lesson.demo.startFen);
          for (const mv of lesson.demo.moves) {
            const res = tryChessMove(cDemo, mv);
            if (!res) {
              errors.push(`[${lesson.id}] illegal demo move "${mv}" on fen "${cDemo.fen()}"`);
              break;
            }
          }
        } catch (e) {
          errors.push(`[${lesson.id}] invalid demo.startFen: ${e.message}`);
        }
      }

      // 4. Validate Do challenge
      const ch = lesson.challenge;
      if (!ch || !ch.goal || !ch.startFen) {
        errors.push(`[${lesson.id}] invalid challenge metadata`);
        continue;
      }
      if (!Array.isArray(ch.hints) || ch.hints.length < 3) {
        errors.push(`[${lesson.id}] challenge requires 3-tier hints`);
      }

      try {
        const cCh = new Chess(ch.startFen);
        if (cCh.isGameOver()) errors.push(`[${lesson.id}] challenge.startFen is already game over`);
      } catch (e) {
        errors.push(`[${lesson.id}] invalid challenge.startFen: ${e.message}`);
      }

      if (ch.goal === 'coordinate_task') {
        const checkTasks = (tasks, label) => {
          if (!Array.isArray(tasks) || tasks.length < 2) {
            errors.push(`[${lesson.id}] ${label} needs >= 2 tasks`);
            return;
          }
          for (const t of tasks) {
            if (!/^[a-h][1-8]$/.test(t.targetSquare || '')) {
              errors.push(`[${lesson.id}] ${label} invalid targetSquare "${t.targetSquare}"`);
            }
          }
        };
        checkTasks(ch.tasks, 'challenge.tasks');
        for (let i = 0; i < (ch.variants || []).length; i++) {
          checkTasks(ch.variants[i].tasks, `variant[${i}].tasks`);
        }
      } else if (ch.goal === 'opening_line') {
        const catCount = bookMeta.categoryCounts?.[ch.openingCategory] || 0;
        if (catCount < 5) {
          errors.push(`[${lesson.id}] openingCategory "${ch.openingCategory}" has too few variations (${catCount})`);
        }
        const lookup = lookupOpeningPosition({ fen: ch.startFen, category: ch.openingCategory });
        if (!lookup.inBook) {
          errors.push(`[${lesson.id}] opening challenge startFen not found in CC0 book for "${ch.openingCategory}"`);
        }
        for (let i = 0; i < (ch.variants || []).length; i++) {
          const vLookup = lookupOpeningPosition({ fen: ch.variants[i].fen, category: ch.openingCategory });
          if (!vLookup.inBook) {
            errors.push(`[${lesson.id}] opening variant[${i}] not in CC0 book for "${ch.openingCategory}"`);
          }
        }
      } else {
        // Validate variants with chess.js + Stockfish
        const boardsToCheck = [{ fen: ch.startFen, label: 'startFen' }];
        (ch.variants || []).forEach((v, idx) => boardsToCheck.push({ fen: v.fen, label: `variant[${idx}]` }));

        if (ch.generator) {
          for (let seed = 0; seed < 3; seed++) {
            const g = generateEndgameChallenge(ch.generator, seed);
            boardsToCheck.push({ fen: g.fen, label: `generator(${ch.generator},${seed})` });
          }
        } else if ((ch.variants || []).length < 2) {
          errors.push(`[${lesson.id}] static challenge should have >= 2 variants`);
        }

        for (const b of boardsToCheck) {
          try {
            const c = new Chess(b.fen);
            if (c.isGameOver()) {
              errors.push(`[${lesson.id}] ${b.label} is already game over`);
              continue;
            }
          } catch (e) {
            errors.push(`[${lesson.id}] ${b.label} invalid FEN: ${e.message}`);
            continue;
          }

          const pieceCount = (b.fen.split(' ')[0] || '').replace(/[^prnbqkPRNBQK]/g, '').length;
          const checkDepth =
            ch.goal === 'promote' && pieceCount <= 3
              ? 10
              : ch.goal === 'promote' && pieceCount <= 6
                ? 8
                : ch.goal === 'checkmate'
                  ? 6
                  : 5;
          const evalRes = await sf.analyze(b.fen, checkDepth);
          const turn = b.fen.split(' ')[1] || 'w';
          const sideEval = turn === 'w' ? evalRes.scoreCp : -evalRes.scoreCp;

          if (ch.goal === 'checkmate') {
            const hasMate = evalRes.mateIn !== null && (turn === 'w' ? evalRes.mateIn > 0 : evalRes.mateIn < 0);
            if (!hasMate && sideEval < 700) {
              errors.push(`[${lesson.id}] ${b.label} expected forced mate or crushing edge, got eval=${sideEval}cp mateIn=${evalRes.mateIn}`);
            }
          } else if (ch.goal === 'promote') {
            if (sideEval < 350 && evalRes.mateIn === null) {
              errors.push(`[${lesson.id}] ${b.label} expected winning promote advantage >= 350cp, got ${sideEval}cp`);
            }
          } else if (ch.goal === 'win_material') {
            const minReq = Math.max(40, (ch.evalTargetCp || 150) - 80);
            if (sideEval < minReq) {
              errors.push(`[${lesson.id}] ${b.label} expected >= ${minReq}cp for win_material, got ${sideEval}cp (best=${evalRes.bestMove})`);
            }
          } else if (ch.goal === 'survive_draw') {
            const minDraw = ch.evalTargetCp ?? -80;
            if (sideEval < minDraw) {
              errors.push(`[${lesson.id}] ${b.label} expected drawable eval >= ${minDraw}cp, got ${sideEval}cp (best=${evalRes.bestMove})`);
            }
          } else if (ch.goal === 'strategic_hold') {
            if (sideEval < -70) {
              warnings.push(`[${lesson.id}] ${b.label} eval slightly negative (${sideEval}cp)`);
            }
          }
        }
      }
    }

    // Double-check generator variety directly across all 5 generators x 5 seeds
    for (const [genName] of Object.entries(POSITION_GENERATORS)) {
      const fens = new Set();
      for (let s = 0; s < 5; s++) {
        const g = generateEndgameChallenge(genName, s);
        fens.add(g.fen);
      }
      if (fens.size < 3) {
        errors.push(`Generator ${genName} only produced ${fens.size} distinct FENs across 5 seeds`);
      }
    }
  } finally {
    sf.terminate();
  }

  console.log(`Validated ${CHESS_LESSONS.length} lessons (CC0 book: ${bookMeta.totalVariations} lines).`);
  if (warnings.length > 0) {
    console.log(`Warnings (${warnings.length}):`);
    for (const w of warnings) console.log('  WARN:', w);
  }
  if (errors.length > 0) {
    console.error(`Validation FAILED (${errors.length} errors):`);
    for (const err of errors) console.error('  ERR:', err);
    process.exit(1);
  }
  console.log('ALL 43 LESSONS PASSED CHESS.JS + STOCKFISH VALIDATION (0 errors).');
}

main().catch((err) => {
  console.error('validateChessLessons crashed:', err);
  process.exit(1);
});
