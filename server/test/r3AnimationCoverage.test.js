import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { EXERCISE_REGISTRY } from '../../client/src/config/exerciseRegistry.js';
import { MOVEMENT_SPECS_2D, getMovementSpec2D } from '../../client/src/animation2d/specs/index.js';
import { validateMovementSpec } from '../../client/src/animation2d/validators.js';
import { buildPropsList } from '../../client/src/animation2d/props.js';
import { evaluateMovementSpec } from '../../client/src/animation2d/kinematics.js';

const USER_37_FLAGGED_IDS = [
  'doorframe_biceps_curl',        // i
  'seated_towel_hammer_curl',     // ii
  'doorframe_row_curl',           // iii
  'towel_isometric_curl',         // iv
  'backpack_biceps_curl',         // v
  'table_underhand_curl',         // vi
  'slow_eccentric_table_curl',    // vii
  'close_grip_table_row',         // viii
  'towel_door_hammer_row',        // ix
  'mountain_climbers',            // x
  'burpee_no_pushup',             // xi
  'deadbug',                      // xii
  'bench_seated_knee_tuck',       // xiii
  'plank_hold',                   // xiv
  'lying_leg_raise',              // xv
  'frog_pumps',                   // xvi
  'glute_march',                  // xvii
  'glute_bridge',                 // xvii pair confirmation
  'elevated_hip_thrust',          // xviii
  'donkey_kicks',                 // xix
  'fire_hydrants',                // xx
  'skater_jumps',                 // xxi
  'prone_cobra',                  // xxii
  'floor_lat_pulldown',           // xxiii
  'table_inverted_row',           // xxiv
  'towel_door_row',               // xxv
  'wall_pushup',                  // xxvi
  'scapular_pushup',              // xxvii
  'wall_walks',                   // xxviii
  'decline_pike_pushup',          // xxix
  'wall_handstand_hold',          // xxx
  'wall_handstand_pushup',        // xxxi
  'handstand_shoulder_taps',      // xxxii
  'freestanding_handstand_hold',  // xxxiii
  'arm_circles_warmup',           // xxxiv
  'prone_ytw_raises',             // xxxv
  'bulgarian_split_squat',        // xxxvi
  'bodyweight_triceps_extension', // xxxvii
  'supinated_inverted_row_elevated', // extra pull confirmation
];

describe('Phase R3: Full 69-Exercise 2D Coverage, Named Defect Fixes & Prop Clearances', () => {
  test('100% SSOT parity: every exercise in EXERCISE_REGISTRY has a matching MovementSpec (69/69)', () => {
    const registryKeys = Object.keys(EXERCISE_REGISTRY);
    const specKeys = Object.keys(MOVEMENT_SPECS_2D);

    assert.equal(registryKeys.length, 69);
    assert.equal(specKeys.length, 69);

    const missing = registryKeys.filter((k) => !getMovementSpec2D(k));
    const extra = specKeys.filter((k) => !EXERCISE_REGISTRY[k]);
    assert.deepEqual(missing, [], `Missing specs: ${missing.join(', ')}`);
    assert.deepEqual(extra, [], `Extra unmapped specs: ${extra.join(', ')}`);
  });

  test('All 69 exercises pass deterministic biomechanical, collision, contact, foot orientation & loop validators', () => {
    const keys = Object.keys(EXERCISE_REGISTRY);
    const failures = [];
    for (const id of keys) {
      const spec = getMovementSpec2D(id);
      const res = validateMovementSpec(spec, 25);
      if (!res.valid) {
        failures.push(`${id}: ${res.issues.slice(0, 2).join('; ')}`);
      }
    }
    assert.deepEqual(failures, [], `Validator failures:\n${failures.join('\n')}`);
  });

  test('All 37 user-flagged N4 items + confirmations pass individually', () => {
    for (const id of USER_37_FLAGGED_IDS) {
      const spec = getMovementSpec2D(id);
      assert.ok(spec, `Missing N4 flagged spec: ${id}`);
      const res = validateMovementSpec(spec, 25);
      assert.equal(res.valid, true, `N4 item ${id} failed: ${res.issues.join('; ')}`);
    }
  });

  test('Named defect N4(xxvi) wall_pushup: toes point strictly TOWARD right wall and palms press wall face', () => {
    const spec = getMovementSpec2D('wall_pushup');
    const wall = buildPropsList(spec.props).find((p) => p.type === 'wall');
    assert.ok(wall, 'wall prop required on wall_pushup');
    assert.equal(spec.faceDir, 1);

    for (let i = 0; i <= 10; i++) {
      const { pose } = evaluateMovementSpec(spec, i / 10);
      assert.ok(
        pose.nearFoot.toe[0] > pose.nearFoot.heel[0],
        `Near foot must point right toward wall (toe=${pose.nearFoot.toe[0]}, heel=${pose.nearFoot.heel[0]})`
      );
      assert.ok(
        pose.farFoot.toe[0] > pose.farFoot.heel[0],
        `Far foot must point right toward wall`
      );
      assert.ok(pose.nearPalm[0] <= wall.rect.x + 2, 'Palms must press wall face without tunneling through wall');
      assert.ok(Math.abs(wall.rect.x - pose.nearPalm[0]) <= 12, 'Palms must remain near wall contact');
    }
  });

  test('Extended apparatuses (table & doorframe) construct upright non-clipping solids and supports', () => {
    const [table, door] = buildPropsList([
      { type: 'table', x: 60, width: 200, height: 100 },
      { type: 'doorframe', side: 'left', x: 76, width: 16, hasBar: true, barY: 32, barWidth: 120 },
    ]);

    assert.ok(table.tabletop.y < table.legs[0].y, 'Tabletop must sit above legs');
    assert.equal(table.solids.length, 3);
    assert.ok(door.bar.y < door.jamb.y + 30, 'Pull-up bar must sit at top of doorframe');
    assert.ok(door.supports.some((s) => s.label === 'pullup_bar'));
  });
});
