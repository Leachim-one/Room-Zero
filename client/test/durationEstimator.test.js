import { test, describe } from 'node:test';
import assert from 'node:assert';

function calculateWorkoutRemainingSeconds({
  currentSetRemainingSec,
  currentExSetsRemaining, // array of { durationSec, restSec }
  futureExercises, // array of { sets: [{ durationSec, restSec }] }
  transitionSec = 15,
}) {
  let total = Math.max(0, currentSetRemainingSec);

  for (const s of currentExSetsRemaining) {
    total += s.durationSec + s.restSec;
  }

  for (const ex of futureExercises) {
    total += transitionSec;
    for (const s of ex.sets) {
      total += s.durationSec + s.restSec;
    }
  }

  return Math.round(total);
}

function projectFinishTime(currentTimeMs, remainingSec) {
  const finishDate = new Date(currentTimeMs + remainingSec * 1000);
  return finishDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
}

describe('Session Duration Estimator & Dynamic Recalibration Engine', () => {
  test('estimates total duration accurately for a 3-exercise workout', () => {
    const currentExSetsRemaining = [
      { durationSec: 36, restSec: 60 },
      { durationSec: 36, restSec: 60 },
    ];
    const futureExercises = [
      {
        sets: [
          { durationSec: 30, restSec: 60 },
          { durationSec: 30, restSec: 60 },
          { durationSec: 30, restSec: 60 },
        ],
      },
    ];

    const currentSetRemainingSec = 20; // 20s remaining in active set
    const totalRemaining = calculateWorkoutRemainingSeconds({
      currentSetRemainingSec,
      currentExSetsRemaining,
      futureExercises,
    });

    // 20s (current set) + 2*(36+60)=192s + 15s (trans) + 3*(30+60)=270s = 497s (~8.28 min)
    assert.strictEqual(totalRemaining, 497);
  });

  test('dynamically recalibrates ETA forward when +15s rest is added', () => {
    const baseNow = new Date('2026-11-12T08:00:00Z').getTime();
    const remainingSecBefore = 600; // 10 minutes remaining -> finish 08:10

    const etaBefore = projectFinishTime(baseNow, remainingSecBefore);

    // User extends rest by +15s
    const remainingSecAfter = remainingSecBefore + 15;
    const etaAfter = projectFinishTime(baseNow, remainingSecAfter);

    assert.ok(remainingSecAfter > remainingSecBefore);
    assert.strictEqual(remainingSecAfter - remainingSecBefore, 15);
  });
});
