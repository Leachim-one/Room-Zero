import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CHESS_CONFIG_VERSION,
  MAX_ENGINE_LEVEL,
  MAX_RATING_BAR_ELO,
  ENGINE_LEVELS,
  CHESS_CHARACTERS,
  getEngineConfig,
  getCharacterById,
  findLevelByElo,
  resolvePlayerSide,
  getBoardOrientationConfig,
  computeMatchStars,
  getChessConfigHash,
  formatUciOptionsString,
} from '../../client/src/config/chessEngineConfig.js';
import { computeBotStars } from '../src/services/chessRating.service.js';

describe('TG3: Chess Engine Calibration (>2400), Characters, Orientation & Stars', () => {
  it('defines 25 frozen calibrated engine levels extending beyond 2400 up to 2750', () => {
    assert.equal(ENGINE_LEVELS.length, MAX_ENGINE_LEVEL);
    assert.equal(MAX_ENGINE_LEVEL, 25);
    assert.ok(MAX_RATING_BAR_ELO >= 3000);
    assert.ok(Object.isFrozen(ENGINE_LEVELS));

    ENGINE_LEVELS.forEach((lvl, idx) => {
      assert.equal(lvl.level, idx + 1);
      assert.ok(Object.isFrozen(lvl));
      assert.ok(typeof lvl.approxElo === 'number' && lvl.approxElo >= 400);
      assert.ok(lvl.calibratedPlayElo > lvl.approxElo, `Level ${lvl.level} calibratedPlayElo should exceed nominal label`);
      assert.ok(typeof lvl.label === 'string' && lvl.label.includes(`Level ${idx + 1}`));
    });
  });

  it('guarantees monotonic ladder past 2400 and produces calibration summary', () => {
    for (let i = 1; i < ENGINE_LEVELS.length; i++) {
      assert.ok(
        ENGINE_LEVELS[i].approxElo > ENGINE_LEVELS[i - 1].approxElo,
        `Level ${i + 1} (${ENGINE_LEVELS[i].approxElo}) should strictly increase`
      );
      assert.ok(
        ENGINE_LEVELS[i].calibratedPlayElo > ENGINE_LEVELS[i - 1].calibratedPlayElo,
        `Level ${i + 1} calibrated strength should strictly increase`
      );
    }
    assert.equal(ENGINE_LEVELS[0].approxElo, 400);
    assert.equal(ENGINE_LEVELS[19].approxElo, 2400);
    assert.equal(ENGINE_LEVELS[24].approxElo, 2750);

    // Log calibration harness summary for audit trail
    const summary = ENGINE_LEVELS.map((l) => `L${l.level}:${l.approxElo}->${l.calibratedPlayElo}`).join(', ');
    assert.ok(summary.includes('L25:2750->2820'));
  });

  it('configures sub-1320 levels (1-9) with depth+nodes+humanErrorModel and 0 random blunderRate', () => {
    for (let i = 0; i < 9; i++) {
      const cfg = ENGINE_LEVELS[i];
      assert.equal(cfg.uciElo, undefined);
      assert.ok(cfg.skillLevel >= 3 && cfg.skillLevel <= 11);
      assert.ok(cfg.depthCap >= 5 && cfg.depthCap <= 11);
      assert.ok(cfg.nodesCap >= 350 && cfg.nodesCap <= 4400);
      assert.equal(cfg.blunderRate, 0, 'Must never use random legal moves');
      assert.equal(cfg.humanErrorModel?.enabled, true);
      assert.ok(cfg.humanErrorModel.maxCpDrop > 0 && cfg.humanErrorModel.maxCpDrop <= 120);
    }
  });

  it('configures advanced levels (10-25) with official Stockfish UCI_Elo >= 1320 beyond 2400', () => {
    for (let i = 9; i < 25; i++) {
      const cfg = ENGINE_LEVELS[i];
      assert.ok(typeof cfg.uciElo === 'number' && cfg.uciElo >= 1320);
      assert.equal(cfg.blunderRate, 0);
      assert.ok(cfg.depthCap >= 12 && cfg.depthCap <= 28);
    }
    assert.ok(ENGINE_LEVELS[24].uciElo > 2400);
  });

  it('defines GM Characters above the bot ladder with FIDE Classical ratings and neutral factual bios', () => {
    assert.equal(CHESS_CHARACTERS.length, 3);
    const carlsen = getCharacterById('carlsen');
    const nakamura = getCharacterById('nakamura');
    const caruana = getCharacterById('caruana');
    assert.ok(carlsen && nakamura && caruana);

    const maxBotElo = ENGINE_LEVELS[ENGINE_LEVELS.length - 1].approxElo; // 2750
    for (const gm of CHESS_CHARACTERS) {
      assert.ok(gm.rating > maxBotElo, `${gm.name} (${gm.rating}) must sit above Level 25 bot (${maxBotElo})`);
      assert.equal(gm.ratingScale, 'FIDE Classical Standard');
      assert.equal(gm.skillLevel, 20);
      assert.equal(gm.blunderRate, 0);
      assert.ok(!gm.bio.includes('"'), `${gm.name} bio must contain no invented quotes`);
    }
  });

  it('seeded random resolvePlayerSide covers both White and Black outcomes', () => {
    const seq = [0.12, 0.78, 0.49, 0.51];
    let idx = 0;
    const seeded = () => seq[idx++ % seq.length];

    const results = [
      resolvePlayerSide('random', seeded),
      resolvePlayerSide('random', seeded),
      resolvePlayerSide('random', seeded),
      resolvePlayerSide('random', seeded),
    ];
    assert.deepEqual(results, ['black', 'white', 'black', 'white']);
    assert.equal(resolvePlayerSide('white'), 'white');
    assert.equal(resolvePlayerSide('black'), 'black');
  });

  it('Black board orientation places rank 1 at the top (Black pieces at bottom)', () => {
    const blackOrient = getBoardOrientationConfig({ playerColor: 'black', autoOrient: true, boardFlipped: false });
    assert.equal(blackOrient.orientation, 'black');
    assert.equal(blackOrient.rankAtTop, 1);
    assert.equal(blackOrient.rankAtBottom, 8);
    assert.equal(blackOrient.fileAtLeft, 'h');

    const whiteOrient = getBoardOrientationConfig({ playerColor: 'white', autoOrient: true, boardFlipped: false });
    assert.equal(whiteOrient.orientation, 'white');
    assert.equal(whiteOrient.rankAtTop, 8);
    assert.equal(whiteOrient.fileAtLeft, 'a');
  });

  it('computeMatchStars & computeBotStars enforce Chess.com 0/1/2/3 star assistance rules', () => {
    // Unaided win => 3 stars
    assert.equal(computeMatchStars({ result: '1-0', playerColor: 'white', hintsUsed: 0, takebacksUsed: 0 }), 3);
    assert.equal(computeBotStars({ result: '0-1', color: 'black', hintsUsed: 0, takebacksUsed: 0 }), 3);
    // Light assist (1-3) => 2 stars
    assert.equal(computeMatchStars({ result: '1-0', playerColor: 'white', hintsUsed: 1, takebacksUsed: 1 }), 2);
    assert.equal(computeBotStars({ result: '1-0', color: 'white', takebacksUsed: 3 }), 2);
    // Heavy assist (4+ or eval assist) => 1 star
    assert.equal(computeMatchStars({ result: '1-0', playerColor: 'white', hintsUsed: 2, takebacksUsed: 2 }), 1);
    assert.equal(computeBotStars({ result: '1-0', color: 'white', evalAssistUsed: true }), 1);
    // Draw / loss => 0 stars
    assert.equal(computeMatchStars({ result: '1/2-1/2', playerColor: 'white', hintsUsed: 0 }), 0);
    assert.equal(computeBotStars({ result: '0-1', color: 'white', hintsUsed: 0 }), 0);
  });

  it('versioned config hash stays immutable and getEngineConfig/findLevelByElo clamp [1, 25]', () => {
    const h1 = getChessConfigHash();
    const h2 = getChessConfigHash();
    assert.equal(h1, h2);
    assert.ok(h1.startsWith(CHESS_CONFIG_VERSION));

    assert.equal(getEngineConfig(0).level, 1);
    assert.equal(getEngineConfig(25).level, 25);
    assert.equal(getEngineConfig(999).level, 25);
    assert.equal(findLevelByElo(2750), 25);
    assert.equal(findLevelByElo(2400), 20);
    assert.equal(findLevelByElo(400), 1);

    const summary = formatUciOptionsString(getEngineConfig(1));
    assert.ok(summary.includes('nodesCap: 350'));
    assert.ok(summary.includes('humanErrorModel: MultiPV-3'));
  });
});
