import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_BOARD_THEME_ID,
  CHESS_BOARD_THEMES,
  getBoardTheme,
} from '../src/config/chessBoardThemes.js';
import {
  CHESS_CHARACTERS,
  EXTENDED_CHESS_MASTERS,
  ALL_CHESS_MASTERS,
  CHESS_MASTER_CATEGORIES,
  getCharacterById,
  getMasterMeta,
} from '../src/config/chessEngineConfig.js';

describe('Phase Q3 (R9): Board Themes & Expanded Masters Roster', () => {
  test('CHESS_BOARD_THEMES exposes >= 10 themes with slate_blue first as default', () => {
    assert.ok(CHESS_BOARD_THEMES.length >= 10);
    assert.equal(DEFAULT_BOARD_THEME_ID, 'slate_blue');
    assert.equal(CHESS_BOARD_THEMES[0].id, 'slate_blue');
    assert.equal(CHESS_BOARD_THEMES[0].lightSquare, '#cbd5e1');
    assert.equal(CHESS_BOARD_THEMES[0].darkSquare, '#475569');

    const seen = new Set();
    for (const theme of CHESS_BOARD_THEMES) {
      assert.ok(!seen.has(theme.id), `Duplicate theme id ${theme.id}`);
      seen.add(theme.id);
      assert.match(theme.lightSquare, /^#[0-9a-fA-F]{6}$/);
      assert.match(theme.darkSquare, /^#[0-9a-fA-F]{6}$/);
      assert.ok(theme.lastMove && theme.selected && theme.border);
      assert.notEqual(theme.lightSquare, theme.darkSquare);
    }
  });

  test('getBoardTheme safely falls back to slate_blue on missing or unknown theme id', () => {
    assert.equal(getBoardTheme(null).id, 'slate_blue');
    assert.equal(getBoardTheme('').id, 'slate_blue');
    assert.equal(getBoardTheme('nonexistent_theme').id, 'slate_blue');
    assert.equal(getBoardTheme('classic_green').id, 'classic_green');
  });

  test('ALL_CHESS_MASTERS expands to 15 unique Masters across 4 categories while preserving CHESS_CHARACTERS', () => {
    assert.equal(CHESS_CHARACTERS.length, 3);
    assert.equal(EXTENDED_CHESS_MASTERS.length, 12);
    assert.equal(ALL_CHESS_MASTERS.length, 15);

    const allowedCategories = new Set(CHESS_MASTER_CATEGORIES.filter((c) => c !== 'All'));
    const seenIds = new Set();

    for (const gm of ALL_CHESS_MASTERS) {
      assert.ok(!seenIds.has(gm.id), `Duplicate Master id: ${gm.id}`);
      seenIds.add(gm.id);
      const resolved = getCharacterById(gm.id);
      assert.ok(resolved && resolved.id === gm.id);

      const meta = getMasterMeta(gm.id);
      const category = gm.category || meta.category;
      assert.ok(allowedCategories.has(category), `Invalid category ${category} for ${gm.name}`);
      assert.ok(gm.rating >= 2700, `${gm.name} rating ${gm.rating} unexpectedly low`);
      assert.equal(gm.skillLevel, 20);
      assert.equal(gm.blunderRate, 0);
      assert.ok(gm.depthCap >= 24 && gm.depthCap <= 28);
      assert.ok(Array.isArray(gm.strengths) && gm.strengths.length >= 2);
      assert.ok(Array.isArray(gm.preferredOpenings) && gm.preferredOpenings.length >= 2);
      assert.ok(!gm.bio.includes('"'), `${gm.name} bio must not contain double quotes`);
    }

    assert.equal(getCharacterById('carlsen').rating, 2823);
    assert.equal(getCharacterById('nakamura').rating, 2792);
    assert.equal(getCharacterById('caruana').rating, 2783);
    assert.ok(getCharacterById('tal'));
    assert.ok(getCharacterById('praggnanandhaa'));
  });
});
