import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeSessionExertionPayload,
  computeDurationWeightedRPE as computeServerDurationWeightedRPE,
  computeFosterTrainingLoad as computeServerFosterLoad,
  migrateLegacyWorkoutSessions,
} from '../src/utils/exertionMigration.js';
import { evaluateWorkoutAdaptation } from '../src/services/bodyweight.service.js';
import {
  WORKOUT_VOICE_CONFIG,
  interpolateVoiceString,
} from '../../client/src/config/workoutVoiceConfig.js';
import {
  computeDurationWeightedRPE,
  computeFosterTrainingLoad,
  deriveLegacyExerciseEffort,
  getEffortAnchorText,
} from '../../client/src/utils/exertion.js';

describe('R1 C4: Two-Tier Exertion Model & Legacy Migration', () => {
  test('computeDurationWeightedRPE weights longer exercises proportionally', () => {
    const weighted = computeDurationWeightedRPE([
      {
        exerciseEffort: 9,
        sets: [
          { targetReps: 15, restSec: 90 },
          { targetReps: 15, restSec: 90 },
          { targetReps: 15, restSec: 90 },
        ],
      },
      {
        exerciseEffort: 6,
        sets: [{ targetReps: 8, restSec: 30 }],
      },
    ]);
    assert.strictEqual(weighted, 9);
    assert.strictEqual(
      computeServerDurationWeightedRPE([
        { exerciseEffort: 8, sets: [{ targetReps: 10, restSec: 60 }] },
        { exerciseEffort: 6, sets: [{ targetReps: 10, restSec: 60 }] },
      ]),
      7
    );
  });

  test('computeFosterTrainingLoad computes session RPE * durationMin', () => {
    assert.strictEqual(computeFosterTrainingLoad(8, 35), 280);
    assert.strictEqual(computeServerFosterLoad(7, 40), 280);
  });

  test('deriveLegacyExerciseEffort falls back from per-set RPE when needed', () => {
    const legacy = {
      sets: [{ rpe: 7 }, { rpe: 9 }],
    };
    assert.strictEqual(deriveLegacyExerciseEffort(legacy), 9);
    assert.strictEqual(getEffortAnchorText(8), '8 — 2 reps in reserve');
  });

  test('normalizeSessionExertionPayload backfills legacy dual-RPE sessions and flags unverified', () => {
    const normalized = normalizeSessionExertionPayload({
      durationMin: 30,
      overallRPE: null,
      rpeMode: 'quick',
      exercises: [
        {
          name: 'Push-Ups',
          sets: [
            { targetReps: 12, actualReps: 12, rpe: 8, restSkipped: true },
            { targetReps: 12, actualReps: 12, rpe: 8 },
          ],
        },
        {
          name: 'Dips',
          verificationStatus: 'unverified_as_prescribed',
          exerciseEffort: 9,
          formBrokeDown: true,
          sets: [{ targetReps: 10, actualReps: 10 }],
        },
      ],
    });

    assert.strictEqual(normalized.shortenedRestSetsCount, 1);
    assert.strictEqual(normalized.formBrokeDownCount, 1);
    assert.strictEqual(normalized.hasUnverifiedAsPrescribed, true);
    assert.strictEqual(normalized.exercises[0].exerciseEffort, 8);
    assert.strictEqual(normalized.exercises[0].sets[0].shortenedRest, true);
    assert.ok(normalized.overallRPE >= 8 && normalized.overallRPE <= 9);
    assert.strictEqual(normalized.sessionLoad, normalized.overallRPE * 30);
  });

  test('migrateLegacyWorkoutSessions idempotently backfills documents without sessionLoad', async () => {
    let saved = 0;
    const legacyDoc = {
      overallRPE: 8,
      durationMin: 25,
      exercises: [
        {
          name: 'Squats',
          sets: [{ targetReps: 15, actualReps: 15, rpe: 8 }],
        },
      ],
      save: async () => {
        saved += 1;
      },
    };
    const fakeModel = {
      find: () => ({
        cursor: () => ({
          async *[Symbol.asyncIterator]() {
            yield legacyDoc;
          },
        }),
      }),
    };

    const result = await migrateLegacyWorkoutSessions(fakeModel);
    assert.strictEqual(result.updated, 1);
    assert.strictEqual(saved, 1);
    assert.strictEqual(legacyDoc.sessionLoad, 200);
    assert.strictEqual(legacyDoc.exercises[0].exerciseEffort, 8);
  });
});

describe('R1 N2: Skip Rest Configuration & Progression Strain Guardrail', () => {
  test('WORKOUT_VOICE_CONFIG defines MIN_REST_FLOOR_SEC = 10 and skip-rest voice cues', () => {
    assert.strictEqual(WORKOUT_VOICE_CONFIG.restLimits.MIN_REST_FLOOR_SEC, 10);
    const line = interpolateVoiceString(WORKOUT_VOICE_CONFIG.voiceScript.skipRest, {
      exercise: 'Diamond Push-Ups',
    });
    assert.match(line, /10 seconds/i);
    assert.match(line, /Diamond Push-Ups/);
  });

  test('evaluateWorkoutAdaptation counts shortenedRest as harder (+0.5 effective RPE), never easier', () => {
    const normal = evaluateWorkoutAdaptation({
      currentLevel: 1,
      currentVolumeScale: 1.0,
      consecutiveHits: 0,
      overallRPE: 8,
      allTargetsHit: true,
      sessionsCompleted: 2,
      shortenedRestCount: 0,
    });
    assert.strictEqual(normal.effectiveRPE, 8);
    assert.ok(normal.newVolumeScale > 1.0, 'Normal RPE 8 progresses volume scale');

    const withSkippedRest = evaluateWorkoutAdaptation({
      currentLevel: 1,
      currentVolumeScale: 1.0,
      consecutiveHits: 0,
      overallRPE: 8,
      allTargetsHit: true,
      sessionsCompleted: 2,
      shortenedRestCount: 2,
    });
    assert.strictEqual(withSkippedRest.effectiveRPE, 8.5);
    assert.strictEqual(withSkippedRest.shortenedRestApplied, true);
    assert.strictEqual(
      withSkippedRest.newVolumeScale,
      1.0,
      'Skipped rest increases effective RPE to 8.5 and holds progression rather than making it easier'
    );
  });

  test('evaluateWorkoutAdaptation blocks progression and eases volume when formBrokeDownCount > 0', () => {
    const brokenForm = evaluateWorkoutAdaptation({
      currentLevel: 1,
      currentVolumeScale: 1.0,
      consecutiveHits: 2,
      overallRPE: 7,
      allTargetsHit: true,
      sessionsCompleted: 2,
      formBrokeDownCount: 1,
    });
    assert.strictEqual(brokenForm.newLevel, 1);
    assert.strictEqual(brokenForm.consecutiveHits, 0);
    assert.strictEqual(brokenForm.newVolumeScale, 0.95);
  });
});
