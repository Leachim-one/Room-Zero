import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  PROP_DIMENSION_SPECS_CM,
  PROP_REFERENCE_SOURCES,
  buildPropGeometry,
  CANONICAL_PROP_SHOWCASE_LIST,
} from '../../client/src/animation2d/props.js';
import { solveTowelGeometry } from '../../client/src/animation2d/towelPhysics.js';
import { STAGE_VIEWBOX } from '../../client/src/animation2d/proportions.js';

function pointInSolid(pt, solid) {
  return (
    pt[0] >= solid.x &&
    pt[0] <= solid.x + solid.w &&
    pt[1] >= solid.y &&
    pt[1] <= solid.y + solid.h
  );
}

describe('TG2: Prop Library Dimensions, Sources, Physics & Collision Geometry', () => {
  test('Every prop defines real-world cm dimensions and >=2 reputable reference sources', () => {
    const expectedProps = [
      'floor',
      'floor_mat',
      'wall',
      'chair',
      'bench',
      'step',
      'table',
      'doorframe',
      'door_pullup_bar',
      'towel',
      'dumbbell',
      'backpack',
    ];

    for (const p of expectedProps) {
      const dims = PROP_DIMENSION_SPECS_CM[p];
      assert.ok(dims && typeof dims === 'object', `Missing dimensions for ${p}`);
      assert.ok(Object.values(dims).every((v) => typeof v === 'number' && v > 0), `Invalid numeric dims for ${p}`);

      const srcs = PROP_REFERENCE_SOURCES[p];
      assert.ok(Array.isArray(srcs) && srcs.length >= 2, `Need >=2 sources for ${p}`);
      for (const s of srcs) {
        assert.ok(s.label && s.label.length > 5, `Source label too short for ${p}`);
        assert.ok(/^https:\/\//.test(s.url), `Source URL must be https for ${p}: ${s.url}`);
      }
    }
  });

  test('Canonical prop collision solids and upright support surfaces prevent sinking/inversion', () => {
    const floorY = STAGE_VIEWBOX.floorY;

    const bench = buildPropGeometry({ type: 'bench', x: 100, width: 70, height: 50 });
    assert.equal(bench.pad.y, floorY - 50);
    assert.ok(bench.supports.some((s) => s.label === 'bench_top' && s.y === floorY - 50 && s.normal[1] === -1));
    assert.equal(pointInSolid([130, floorY - 50], bench.solids[0]), false, 'Top surface contact does not penetrate bench solid');
    assert.equal(pointInSolid([130, floorY - 25], bench.solids[0]), true, 'Interior point detects bench collision');

    const step = buildPropGeometry({ type: 'step', x: 195, width: 62, height: 32 });
    assert.equal(step.deck.y, floorY - 32);
    assert.ok(step.supports.some((s) => s.label === 'step_top' && s.y === floorY - 32));
    assert.equal(pointInSolid([220, floorY - 32], step.solids[0]), false);
    assert.equal(pointInSolid([220, floorY - 15], step.solids[0]), true);

    const chair = buildPropGeometry({ type: 'chair', x: 80, width: 50, height: 48, backrestSide: 'left' });
    assert.equal(chair.seat.y, floorY - 48);
    assert.ok(chair.backrest.y < chair.seat.y, 'Chair backrest must rise upright above seat');
    assert.equal(chair.solids.length, 2);

    const table = buildPropGeometry({ type: 'table', x: 60, width: 120, height: 100 });
    assert.equal(table.tabletop.y, floorY - 100);
    assert.ok(table.supports.some((s) => s.label === 'table_underside' && s.normal[1] === 1));

    const wall = buildPropGeometry({ type: 'wall', side: 'right', x: 268, width: 68 });
    assert.equal(wall.supports[0].x1, 268);
    assert.deepEqual(wall.supports[0].normal, [-1, 0]);
    assert.equal(pointInSolid([268, 120], wall.solids[0]), false, 'Flush hand at x=268 does not clip wall solid');
    assert.equal(pointInSolid([285, 120], wall.solids[0]), true, 'Deep penetration inside wall solid detected');

    const doorBar = buildPropGeometry({ type: 'door_pullup_bar', side: 'left', x: 76, width: 14 });
    assert.equal(doorBar.hasBar, true);
    assert.equal(doorBar.doorLeaf.swingAngleDeg, 32);
    assert.ok(doorBar.supports.some((s) => s.label === 'pullup_bar'));

    const db = buildPropGeometry({ type: 'dumbbell', x: 220, y: 217 });
    assert.ok(db.solids.length === 1 && db.supports[0].label === 'dumbbell_grip');

    const pack = buildPropGeometry({ type: 'backpack', x: 220, y: 184 });
    assert.ok(pack.solids[0].h > 35 && pack.supports[0].label === 'backpack_loop');
  });

  test('Towel physics catenary solver reduces sag cleanly as tension increases', () => {
    const slack = solveTowelGeometry([90, 128], [134, 128], { width: 5.8, restLength: 56, tension: 0.35 });
    const taut = solveTowelGeometry([90, 128], [134, 128], { width: 5.8, restLength: 56, tension: 0.98 });

    assert.ok(slack.sagPx > taut.sagPx, `Expected slack sag (${slack.sagPx}) > taut sag (${taut.sagPx})`);
    assert.equal(taut.foldLines.length, 2);
    assert.ok(taut.bodyRibbonPath.startsWith('M '));
    assert.ok(taut.hangingTailPath.startsWith('M '));
    assert.ok(taut.anchorKnot.r > 0 && taut.gripWrap.r > 0);
  });

  test('Showcase list covers all 11 visual props beside 175 cm character', () => {
    assert.equal(CANONICAL_PROP_SHOWCASE_LIST.length, 11);
    for (const item of CANONICAL_PROP_SHOWCASE_LIST) {
      const built = buildPropGeometry(item.propDesc);
      assert.ok(built, `Failed to build showcase prop ${item.id}`);
      assert.ok(built.sources.length >= 2);
    }
  });
});
