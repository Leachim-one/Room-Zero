import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Chess } from 'chess.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SERVER_ROOT = path.resolve(__dirname, '../..');
const OUTPUT_PATH = path.join(SERVER_ROOT, 'src', 'seeds', 'data', 'lichessOpeningsCC0.json');

const TSV_SOURCES = [
  'https://raw.githubusercontent.com/lichess-org/chess-openings/master/a.tsv',
  'https://raw.githubusercontent.com/lichess-org/chess-openings/master/b.tsv',
  'https://raw.githubusercontent.com/lichess-org/chess-openings/master/c.tsv',
  'https://raw.githubusercontent.com/lichess-org/chess-openings/master/d.tsv',
  'https://raw.githubusercontent.com/lichess-org/chess-openings/master/e.tsv',
];

const CATEGORY_CAPS = {
  italian: 48,
  ruy_lopez: 52,
  sicilian: 56,
  french: 44,
  queens_gambit: 48,
  caro_kann: 30,
  london: 22,
  golden_rules: 50,
};

function parsePgnMoves(pgnText) {
  return String(pgnText || '')
    .replace(/\{[^}]*\}/g, ' ')
    .replace(/\d+\.(\.\.)?/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((tok) => tok && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(tok));
}

function classifyOpening(eco, name, movesSan) {
  const lowerName = name.toLowerCase();
  const ecoPrefix = eco.slice(0, 1);
  const ecoNum = Number.parseInt(eco.slice(1, 3), 10);

  if (lowerName.includes('italian') || lowerName.includes('giuoco') || lowerName.includes('two knights defense') || lowerName.includes('evans gambit') || (ecoPrefix === 'C' && ecoNum >= 50 && ecoNum <= 59)) {
    return 'italian';
  }
  if (lowerName.includes('ruy lopez') || lowerName.includes('spanish') || (ecoPrefix === 'C' && ecoNum >= 60 && ecoNum <= 99)) {
    return 'ruy_lopez';
  }
  if (lowerName.includes('sicilian') || (ecoPrefix === 'B' && ecoNum >= 20 && ecoNum <= 99)) {
    return 'sicilian';
  }
  if (lowerName.includes('french') || (ecoPrefix === 'C' && ecoNum >= 0 && ecoNum <= 19)) {
    return 'french';
  }
  if (lowerName.includes("queen's gambit") || lowerName.includes('slav defense') || lowerName.includes('semi-slav') || (ecoPrefix === 'D' && ecoNum >= 6 && ecoNum <= 69)) {
    return 'queens_gambit';
  }
  if (lowerName.includes('caro-kann') || (ecoPrefix === 'B' && ecoNum >= 10 && ecoNum <= 19)) {
    return 'caro_kann';
  }
  if (lowerName.includes('london')) {
    return 'london';
  }

  const first = movesSan[0] || '';
  if (
    lowerName.includes("king's pawn") ||
    lowerName.includes("queen's pawn") ||
    lowerName.includes('scotch') ||
    lowerName.includes('petrov') ||
    lowerName.includes('four knights') ||
    lowerName.includes('philidor') ||
    lowerName.includes('vienna') ||
    lowerName.includes("bishop's opening") ||
    lowerName.includes('center game') ||
    ecoPrefix === 'C' ||
    (ecoPrefix === 'D' && ecoNum <= 5) ||
    ((first === 'e4' || first === 'd4') && movesSan.length <= 6 && !lowerName.includes('uncommon') && !lowerName.includes('borg') && !lowerName.includes('crab'))
  ) {
    return 'golden_rules';
  }

  return null;
}

function isCleanCanonicalLine(name, movesSan) {
  if (!movesSan.length || movesSan.length > 10) return false;
  const lower = name.toLowerCase();
  const noisy = ['crab', 'borg', 'grob', 'amar', 'ware', 'sodium', 'clemenz', 'desprez', 'barnes', 'kadas', 'valencia', 'saragossa', 'mises', 'st. george', 'corn stalk', 'stallion', 'halloween', 'bongcloud', 'lemming', 'fried fox', 'monkey'];
  if (noisy.some((n) => lower.includes(n))) return false;
  return true;
}

async function fetchAllTsvRows() {
  const rows = [];
  for (const url of TSV_SOURCES) {
    const resp = await fetch(url);
    if (!resp.ok) {
      throw new Error(`Failed to fetch ${url}: ${resp.status} ${resp.statusText}`);
    }
    const text = await resp.text();
    const lines = text.split(/\r?\n/);
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      const parts = line.split('\t');
      if (parts.length < 3) continue;
      const [eco, name, pgn] = parts;
      rows.push({ eco: eco.trim(), name: name.trim(), pgn: pgn.trim() });
    }
  }
  return rows;
}

function validateAndBuildEntry(row, category) {
  const tokens = parsePgnMoves(row.pgn);
  if (!isCleanCanonicalLine(row.name, tokens)) return null;

  const chess = new Chess();
  const movesSan = [];
  const movesUci = [];
  for (const tok of tokens) {
    try {
      const moveObj = chess.move(tok);
      if (!moveObj) return null;
      movesSan.push(moveObj.san);
      movesUci.push(`${moveObj.from}${moveObj.to}${moveObj.promotion || ''}`);
    } catch {
      return null;
    }
  }

  return {
    eco: row.eco,
    name: row.name,
    category,
    pgn: row.pgn,
    plyCount: movesSan.length,
    movesSan,
    movesUci,
    fenAfter: chess.fen(),
  };
}

async function main() {
  console.log('Fetching CC0-1.0 openings from lichess-org/chess-openings...');
  const rawRows = await fetchAllTsvRows();
  console.log(`Fetched ${rawRows.length} total TSV entries.`);

  // Sort shorter/trunk variations first so foundational lines and immediate replies are always preserved
  const candidatesByCategory = new Map(Object.keys(CATEGORY_CAPS).map((k) => [k, []]));

  for (const row of rawRows) {
    const tokens = parsePgnMoves(row.pgn);
    const category = classifyOpening(row.eco, row.name, tokens);
    if (!category || !candidatesByCategory.has(category)) continue;
    const entry = validateAndBuildEntry(row, category);
    if (entry) {
      candidatesByCategory.get(category).push(entry);
    }
  }

  const selected = [];
  const seenPgns = new Set();

  for (const [category, cap] of Object.entries(CATEGORY_CAPS)) {
    const list = candidatesByCategory.get(category) || [];
    // Prioritize mainline multi-move continuations (4-8 plies) alongside immediate 1-3 ply stems
    list.sort((a, b) => {
      const aMain = a.plyCount >= 4 && a.plyCount <= 8 ? 0 : 1;
      const bMain = b.plyCount >= 4 && b.plyCount <= 8 ? 0 : 1;
      if (a.plyCount <= 3 || b.plyCount <= 3) {
        if (a.plyCount <= 3 !== b.plyCount <= 3) {
          // Keep 1-3 ply roots first, then 4-8 ply mainlines, then longer lines
          return a.plyCount - b.plyCount;
        }
      }
      if (aMain !== bMain) return aMain - bMain;
      const aColons = (a.name.match(/:/g) || []).length;
      const bColons = (b.name.match(/:/g) || []).length;
      if (aColons !== bColons) return aColons - bColons;
      if (a.plyCount !== b.plyCount) return a.plyCount - b.plyCount;
      return a.eco.localeCompare(b.eco);
    });

    let count = 0;
    for (const item of list) {
      if (count >= cap) break;
      const key = item.movesUci.join(' ');
      if (seenPgns.has(key)) continue;
      seenPgns.add(key);
      selected.push(item);
      count += 1;
    }
  }

  if (selected.length < 150) {
    throw new Error(`Expected >= 150 verified openings, only collected ${selected.length}`);
  }

  const byCategory = {};
  for (const entry of selected) {
    byCategory[entry.category] = (byCategory[entry.category] || 0) + 1;
  }

  const payload = {
    source: 'https://github.com/lichess-org/chess-openings',
    license: 'CC0-1.0',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    generatedAt: new Date().toISOString(),
    totalVariations: selected.length,
    categoryCounts: byCategory,
    variations: selected,
  };

  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
  fs.writeFileSync(OUTPUT_PATH, JSON.stringify(payload, null, 2));

  console.log(`Saved ${selected.length} verified CC0 opening variations -> ${OUTPUT_PATH}`);
  console.log('Category counts:', JSON.stringify(byCategory));
}

main().catch((err) => {
  console.error('syncLichessOpenings failed:', err);
  process.exit(1);
});
