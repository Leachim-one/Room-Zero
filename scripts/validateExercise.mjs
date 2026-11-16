#!/usr/bin/env node
/**
 * scripts/validateExercise.mjs
 * CLI validator for Body Forge anatomical animations:
 * Usage:
 *   npm run validate:exercise -- bodyweight_squat
 *   npm run validate:exercise -- --all
 */

import { getMovementSpec2D, MOVEMENT_SPECS_2D } from '../client/src/animation2d/specs/index.js';
import { validateExerciseStrict } from '../client/src/animation2d/validators.js';

const args = process.argv.slice(2).filter((a) => a !== '--');
const targetArg = args.find((a) => !a.startsWith('-'));
const checkAll = args.includes('--all');

if (!targetArg && !checkAll) {
  console.error('Usage: npm run validate:exercise -- <exercise_id> [--all]');
  process.exit(1);
}

const ids = checkAll ? Object.keys(MOVEMENT_SPECS_2D) : [targetArg];
let failed = 0;

for (const id of ids) {
  const spec = getMovementSpec2D(id);
  if (!spec) {
    console.error(`[FAIL] Exercise "${id}" not found in MOVEMENT_SPECS_2D.`);
    failed += 1;
    continue;
  }

  const res = validateExerciseStrict(spec, 61);
  if (res.valid) {
    const s = res.summary;
    console.log(
      `[PASS] ${id} | frames=${s.sampleCount} | boneDrift=${s.maxBonePctDrift}% | solidPen=${s.maxSolidPenetration}px | groundSlide=${s.maxGroundSlide}px | loopErr=${s.loopError}px | muscles=[${s.renderedMuscles.primary.join(',')}]`
    );
  } else {
    failed += 1;
    console.error(`[FAIL] ${id} (${res.issues.length} issue(s)):`);
    for (const issue of res.issues.slice(0, 12)) {
      console.error(`  - ${issue}`);
    }
  }
}

process.exit(failed > 0 ? 1 : 0);
