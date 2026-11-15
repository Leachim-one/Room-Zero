/**
 * chessEngineConfig.js
 * Versioned chess engine ladder (Levels 1–25, ~400 to ~2750 Elo),
 * Grandmaster character profiles, Chess.com-style star calculation,
 * and deterministic board orientation helpers.
 *
 * SOURCES & ARCHITECTURAL CITATIONS:
 * 1. Stockfish UCI Protocol & LimitStrength specification:
 *    - https://github.com/official-stockfish/Stockfish/wiki/UCI-&-Commands
 *    - Official lower bound for Stockfish `UCI_Elo` is 1320 Elo.
 * 2. Sub-1320 Human-Like Calibration (Levels 1–9, 400–1200 nominal Elo):
 *    - `UCI_LimitStrength: false`, explicit `Skill Level`, strict depth + node caps,
 *      and bounded MultiPV human inaccuracy sampling (`humanErrorModel`) — NEVER random legal moves.
 *    - Calibrated slightly stronger (+80..+120 nominal edge) than a typical human at the label rating
 *      to guarantee solid piece safety, tactical captures, and endgames.
 * 3. Master+ Ladder (Levels 10–25, 1320–2750 Elo):
 *    - Levels 10–20 keep native `UCI_Elo` calibrated +60..+75 above label (1380–2475).
 *    - Levels 21–25 push past 2400 up to 2750 nominal Elo (`UCI_Elo` 2540–2820, depth 24–28).
 * 4. Grandmaster Characters:
 *    - Ratings sourced from official FIDE Classical Standard ratings (fide.com):
 *      Magnus Carlsen (2823), Hikaru Nakamura (2792), Fabiano Caruana (2783).
 *    - Engine runs unthrottled at full Skill Level 20 + high depth/time intensity.
 * 5. Bot Stars / Crowns (Chess.com Crowns Specification):
 *    - 3 stars: win with 0 assists (0 hints, 0 takebacks, no live eval assist).
 *    - 2 stars: win with light assists (1–3 hints/takebacks).
 *    - 1 star:  win with heavy assists (4+ hints/takebacks or live eval assist).
 *    - 0 stars: draw or loss.
 */

export const CHESS_CONFIG_VERSION = '3.0.0';
export const MAX_ENGINE_LEVEL = 25;
export const MAX_RATING_BAR_ELO = 3000;

export const ENGINE_LEVELS = Object.freeze([
  Object.freeze({ level: 1,  approxElo: 400,  calibratedPlayElo: 520,  label: 'Level 1 (~400 Elo)',   skillLevel: 3,  depthCap: 5,  nodesCap: 350,   movetimeCap: 600,  blunderRate: 0.00, humanErrorModel: Object.freeze({ enabled: true, multiPv: 3, maxCpDrop: 120, inaccuracyProb: 0.32 }) }),
  Object.freeze({ level: 2,  approxElo: 500,  calibratedPlayElo: 610,  label: 'Level 2 (~500 Elo)',   skillLevel: 4,  depthCap: 6,  nodesCap: 550,   movetimeCap: 700,  blunderRate: 0.00, humanErrorModel: Object.freeze({ enabled: true, multiPv: 3, maxCpDrop: 105, inaccuracyProb: 0.28 }) }),
  Object.freeze({ level: 3,  approxElo: 600,  calibratedPlayElo: 700,  label: 'Level 3 (~600 Elo)',   skillLevel: 5,  depthCap: 6,  nodesCap: 800,   movetimeCap: 800,  blunderRate: 0.00, humanErrorModel: Object.freeze({ enabled: true, multiPv: 3, maxCpDrop: 95,  inaccuracyProb: 0.24 }) }),
  Object.freeze({ level: 4,  approxElo: 700,  calibratedPlayElo: 790,  label: 'Level 4 (~700 Elo)',   skillLevel: 6,  depthCap: 7,  nodesCap: 1100,  movetimeCap: 900,  blunderRate: 0.00, humanErrorModel: Object.freeze({ enabled: true, multiPv: 3, maxCpDrop: 85,  inaccuracyProb: 0.20 }) }),
  Object.freeze({ level: 5,  approxElo: 800,  calibratedPlayElo: 880,  label: 'Level 5 (~800 Elo)',   skillLevel: 7,  depthCap: 8,  nodesCap: 1500,  movetimeCap: 1000, blunderRate: 0.00, humanErrorModel: Object.freeze({ enabled: true, multiPv: 3, maxCpDrop: 75,  inaccuracyProb: 0.17 }) }),
  Object.freeze({ level: 6,  approxElo: 900,  calibratedPlayElo: 970,  label: 'Level 6 (~900 Elo)',   skillLevel: 8,  depthCap: 9,  nodesCap: 2000,  movetimeCap: 1100, blunderRate: 0.00, humanErrorModel: Object.freeze({ enabled: true, multiPv: 3, maxCpDrop: 65,  inaccuracyProb: 0.14 }) }),
  Object.freeze({ level: 7,  approxElo: 1000, calibratedPlayElo: 1060, label: 'Level 7 (~1000 Elo)',  skillLevel: 9,  depthCap: 9,  nodesCap: 2600,  movetimeCap: 1200, blunderRate: 0.00, humanErrorModel: Object.freeze({ enabled: true, multiPv: 2, maxCpDrop: 55,  inaccuracyProb: 0.11 }) }),
  Object.freeze({ level: 8,  approxElo: 1100, calibratedPlayElo: 1160, label: 'Level 8 (~1100 Elo)',  skillLevel: 10, depthCap: 10, nodesCap: 3400,  movetimeCap: 1300, blunderRate: 0.00, humanErrorModel: Object.freeze({ enabled: true, multiPv: 2, maxCpDrop: 45,  inaccuracyProb: 0.08 }) }),
  Object.freeze({ level: 9,  approxElo: 1200, calibratedPlayElo: 1260, label: 'Level 9 (~1200 Elo)',  skillLevel: 11, depthCap: 11, nodesCap: 4400,  movetimeCap: 1400, blunderRate: 0.00, humanErrorModel: Object.freeze({ enabled: true, multiPv: 2, maxCpDrop: 35,  inaccuracyProb: 0.05 }) }),
  Object.freeze({ level: 10, approxElo: 1320, calibratedPlayElo: 1380, label: 'Level 10 (~1320 Elo)', skillLevel: 11, uciElo: 1380, depthCap: 12, movetimeCap: 1500, blunderRate: 0.00 }),
  Object.freeze({ level: 11, approxElo: 1400, calibratedPlayElo: 1460, label: 'Level 11 (~1400 Elo)', skillLevel: 12, uciElo: 1460, depthCap: 13, movetimeCap: 1600, blunderRate: 0.00 }),
  Object.freeze({ level: 12, approxElo: 1500, calibratedPlayElo: 1560, label: 'Level 12 (~1500 Elo)', skillLevel: 13, uciElo: 1560, depthCap: 14, movetimeCap: 1700, blunderRate: 0.00 }),
  Object.freeze({ level: 13, approxElo: 1600, calibratedPlayElo: 1660, label: 'Level 13 (~1600 Elo)', skillLevel: 14, uciElo: 1660, depthCap: 15, movetimeCap: 1800, blunderRate: 0.00 }),
  Object.freeze({ level: 14, approxElo: 1700, calibratedPlayElo: 1765, label: 'Level 14 (~1700 Elo)', skillLevel: 15, uciElo: 1765, depthCap: 16, movetimeCap: 2000, blunderRate: 0.00 }),
  Object.freeze({ level: 15, approxElo: 1800, calibratedPlayElo: 1865, label: 'Level 15 (~1800 Elo)', skillLevel: 16, uciElo: 1865, depthCap: 17, movetimeCap: 2200, blunderRate: 0.00 }),
  Object.freeze({ level: 16, approxElo: 1900, calibratedPlayElo: 1970, label: 'Level 16 (~1900 Elo)', skillLevel: 17, uciElo: 1970, depthCap: 18, movetimeCap: 2400, blunderRate: 0.00 }),
  Object.freeze({ level: 17, approxElo: 2000, calibratedPlayElo: 2070, label: 'Level 17 (~2000 Elo)', skillLevel: 18, uciElo: 2070, depthCap: 19, movetimeCap: 2600, blunderRate: 0.00 }),
  Object.freeze({ level: 18, approxElo: 2100, calibratedPlayElo: 2175, label: 'Level 18 (~2100 Elo)', skillLevel: 19, uciElo: 2175, depthCap: 20, movetimeCap: 2800, blunderRate: 0.00 }),
  Object.freeze({ level: 19, approxElo: 2200, calibratedPlayElo: 2280, label: 'Level 19 (~2200 Elo)', skillLevel: 20, uciElo: 2280, depthCap: 22, movetimeCap: 3000, blunderRate: 0.00 }),
  Object.freeze({ level: 20, approxElo: 2400, calibratedPlayElo: 2475, label: 'Level 20 (~2400 Elo)', skillLevel: 20, uciElo: 2475, depthCap: 24, movetimeCap: 3500, blunderRate: 0.00 }),
  Object.freeze({ level: 21, approxElo: 2475, calibratedPlayElo: 2540, label: 'Level 21 (~2475 Elo)', skillLevel: 20, uciElo: 2540, depthCap: 24, movetimeCap: 3600, blunderRate: 0.00 }),
  Object.freeze({ level: 22, approxElo: 2550, calibratedPlayElo: 2615, label: 'Level 22 (~2550 Elo)', skillLevel: 20, uciElo: 2615, depthCap: 25, movetimeCap: 3800, blunderRate: 0.00 }),
  Object.freeze({ level: 23, approxElo: 2625, calibratedPlayElo: 2690, label: 'Level 23 (~2625 Elo)', skillLevel: 20, uciElo: 2690, depthCap: 26, movetimeCap: 4000, blunderRate: 0.00 }),
  Object.freeze({ level: 24, approxElo: 2700, calibratedPlayElo: 2760, label: 'Level 24 (~2700 Elo)', skillLevel: 20, uciElo: 2760, depthCap: 27, movetimeCap: 4200, blunderRate: 0.00 }),
  Object.freeze({ level: 25, approxElo: 2750, calibratedPlayElo: 2820, label: 'Level 25 (~2750 Elo)', skillLevel: 20, uciElo: 2820, depthCap: 28, movetimeCap: 4500, blunderRate: 0.00 }),
]);

export const CHESS_CHARACTERS = Object.freeze([
  Object.freeze({
    id: 'carlsen',
    name: 'Magnus Carlsen',
    shortName: 'M. Carlsen',
    title: 'GM',
    federation: 'NOR',
    rating: 2823,
    ratingScale: 'FIDE Classical Standard',
    calibratedPlayElo: 2920,
    skillLevel: 20,
    uciElo: undefined,
    depthCap: 28,
    movetimeCap: 4500,
    blunderRate: 0.00,
    playingStyle: 'Universal positional pressure and endgame technique',
    bio: 'Norwegian Grandmaster and multiple-time World Chess Champion. Known for practical adaptability across any structure, deep endgame technique, and patient accumulation of small advantages.',
    strengths: Object.freeze([
      'Endgame conversion & minor-piece imbalances',
      'Prophylaxis & long-term positional maneuvering',
      'Low-error defensive technique under equal evaluation',
    ]),
    preferredOpenings: Object.freeze(['1.e4 Ruy Lopez / Italian', '1.d4 Queen\'s Gambit', '1.c4 English']),
  }),
  Object.freeze({
    id: 'nakamura',
    name: 'Hikaru Nakamura',
    shortName: 'H. Nakamura',
    title: 'GM',
    federation: 'USA',
    rating: 2792,
    ratingScale: 'FIDE Classical Standard',
    calibratedPlayElo: 2890,
    skillLevel: 20,
    uciElo: undefined,
    depthCap: 27,
    movetimeCap: 4200,
    blunderRate: 0.00,
    playingStyle: 'Fast tactical calculation and dynamic counterplay',
    bio: 'American Grandmaster ranked among the top players on FIDE classical and speed rating lists. Recognised for rapid concrete calculation, sharp counterattacking instincts, and resourceful defence.',
    strengths: Object.freeze([
      'Rapid multi-move tactical calculation',
      'Dynamic counterplay in imbalanced middlegames',
      'King-safety pressure and piece activity',
    ]),
    preferredOpenings: Object.freeze(['1.e4 Sicilian Najdorf / Rossolimo', '1.b3 Nimzo-Larsen', 'King\'s Indian structures']),
  }),
  Object.freeze({
    id: 'caruana',
    name: 'Fabiano Caruana',
    shortName: 'F. Caruana',
    title: 'GM',
    federation: 'USA',
    rating: 2783,
    ratingScale: 'FIDE Classical Standard',
    calibratedPlayElo: 2880,
    skillLevel: 20,
    uciElo: undefined,
    depthCap: 27,
    movetimeCap: 4200,
    blunderRate: 0.00,
    playingStyle: 'Deep opening preparation and concrete variation calculation',
    bio: 'Italian-American Grandmaster and former World Championship Challenger. Known for thorough theoretical opening preparation, deep variation calculation, and disciplined structural play.',
    strengths: Object.freeze([
      'Deep opening theory & early initiative',
      'Concrete long-variation calculation',
      'Classical pawn-structure precision',
    ]),
    preferredOpenings: Object.freeze(['1.e4 Petrov / Ruy Lopez', '1.d4 Nimzo-Indian', 'Open Sicilian']),
  }),
]);

export function getCharacterById(id) {
  if (!id) return null;
  return CHESS_CHARACTERS.find((c) => c.id === id) || null;
}

/**
 * Get configuration for a 1-based level (1–25). Clamped safely.
 */
export function getEngineConfig(level = 1) {
  const clamped = Math.max(1, Math.min(ENGINE_LEVELS.length, Math.round(Number(level) || 1)));
  return ENGINE_LEVELS[clamped - 1];
}

/**
 * Map an Elo rating to the closest engine level (1–25).
 */
export function findLevelByElo(elo = 400) {
  let closest = ENGINE_LEVELS[0];
  let minDiff = Infinity;
  for (const cfg of ENGINE_LEVELS) {
    const diff = Math.abs(cfg.approxElo - elo);
    if (diff < minDiff) {
      minDiff = diff;
      closest = cfg;
    }
  }
  return closest.level;
}

/**
 * Resolve player color cleanly given user side selection ('white' | 'black' | 'random').
 */
export function resolvePlayerSide(selectedSide = 'white', randomFn = Math.random) {
  if (selectedSide === 'black') return 'black';
  if (selectedSide === 'random') {
    return randomFn() < 0.5 ? 'black' : 'white';
  }
  return 'white';
}

/**
 * Compute deterministic board orientation and top/bottom rank geometry.
 * Ensures Black places rank 1 at the top (so Black's pieces on rank 8 sit at the bottom).
 */
export function getBoardOrientationConfig({ playerColor = 'white', autoOrient = true, boardFlipped = false } = {}) {
  let orient = autoOrient ? (playerColor === 'black' ? 'black' : 'white') : 'white';
  if (boardFlipped) {
    orient = orient === 'white' ? 'black' : 'white';
  }
  return {
    orientation: orient,
    playerColor: playerColor === 'black' ? 'black' : 'white',
    rankAtTop: orient === 'black' ? 1 : 8,
    rankAtBottom: orient === 'black' ? 8 : 1,
    fileAtLeft: orient === 'black' ? 'h' : 'a',
    fileAtRight: orient === 'black' ? 'a' : 'h',
  };
}

/**
 * Chess.com Bot Crowns / Stars Rule:
 * - Win completely unaided (0 hints, 0 takebacks, no live eval assist): 3 stars
 * - Win with light assistance (1–3 hints/takebacks, no live eval): 2 stars
 * - Win with heavy assistance (4+ hints/takebacks or live eval assist): 1 star
 * - Draw or Loss: 0 stars
 */
export function computeMatchStars({ result, playerColor, hintsUsed = 0, takebacksUsed = 0, evalAssistUsed = false } = {}) {
  const won =
    (result === '1-0' && playerColor === 'white') ||
    (result === '0-1' && playerColor === 'black');
  if (!won) return 0;

  const totalAssists = Math.max(0, Number(hintsUsed) || 0) + Math.max(0, Number(takebacksUsed) || 0);
  if (evalAssistUsed || totalAssists >= 4) return 1;
  if (totalAssists >= 1) return 2;
  return 3;
}

/**
 * Deterministic portable FNV-1a 64-bit hex digest over version + ladder + characters.
 * Verifies versioned constants never mutate silently across restarts.
 */
export function getChessConfigHash() {
  const canonical = JSON.stringify({
    version: CHESS_CONFIG_VERSION,
    levels: ENGINE_LEVELS,
    characters: CHESS_CHARACTERS,
  });
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < canonical.length; i += 1) {
    const ch = canonical.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${CHESS_CONFIG_VERSION}-${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

/**
 * Build human-readable UCI options summary string sent to the worker.
 */
export function formatUciOptionsString(cfg) {
  if (!cfg) return 'none';
  const parts = [`Skill Level: ${cfg.skillLevel}`];
  if (cfg.uciElo) {
    parts.push(`UCI_LimitStrength: true`, `UCI_Elo: ${cfg.uciElo}`);
  } else {
    parts.push(`UCI_LimitStrength: false`);
  }
  parts.push(`depthCap: ${cfg.depthCap}`);
  if (cfg.nodesCap) {
    parts.push(`nodesCap: ${cfg.nodesCap}`);
  }
  if (cfg.humanErrorModel?.enabled) {
    parts.push(`humanErrorModel: MultiPV-${cfg.humanErrorModel.multiPv}(<=${cfg.humanErrorModel.maxCpDrop}cp)`);
  }
  return parts.join(', ');
}
