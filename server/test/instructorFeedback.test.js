import { test, describe } from 'node:test';
import assert from 'node:assert';
import { generateFallbackFeedback } from '../src/services/instructorService.js';
import { instructorResponseSchema } from '../src/services/groqService.js';

describe('Instructor Output Schema Validation', () => {
  test('validates correct dual-instructor JSON payload', () => {
    const valid = {
      mentor: 'You calculated accurately under baseline conditions. Focus on maintaining posture as time tightens.',
      drill: 'Good precision, but velocity was slow. Tomorrow we demand identical accuracy in half the time.',
    };
    const parsed = instructorResponseSchema.safeParse(valid);
    assert.strictEqual(parsed.success, true);
  });

  test('rejects payload missing mentor or drill keys', () => {
    const invalid = { mentor: 'Some text' };
    const parsed = instructorResponseSchema.safeParse(invalid);
    assert.strictEqual(parsed.success, false);
  });

  test('rejects empty strings', () => {
    const invalid = { mentor: '', drill: '   ' };
    const parsed = instructorResponseSchema.safeParse(invalid);
    assert.strictEqual(parsed.success, false);
  });
});

describe('Deterministic Instructor Fallbacks (Offline & Resilience)', () => {
  const countSentences = (text) => {
    return text.split(/[.!?]+/).filter((s) => s.trim().length > 0).length;
  };

  test('generates outcome "up" fallback with at most 2 sentences', () => {
    const feedback = generateFallbackFeedback({ outcome: 'up', accuracy: 0.95, track: 'maths' });
    assert.ok(feedback.mentor);
    assert.ok(feedback.drill);
    assert.strictEqual(feedback.isFallback, true);
    assert.ok(countSentences(feedback.mentor) <= 2);
    assert.ok(countSentences(feedback.drill) <= 2);
    assert.match(feedback.mentor, /accuracy/i);
    assert.match(feedback.drill, /threshold/i);
  });

  test('generates outcome "down" fallback with at most 2 sentences', () => {
    const feedback = generateFallbackFeedback({ outcome: 'down', accuracy: 0.4, track: 'maths' });
    assert.ok(countSentences(feedback.mentor) <= 2);
    assert.ok(countSentences(feedback.drill) <= 2);
    assert.match(feedback.mentor, /baseline strain|step/i);
    assert.match(feedback.drill, /precision|sloppy/i);
  });

  test('generates day close fallback when quota is met', () => {
    const feedback = generateFallbackFeedback({ trigger: 'day_close', quotaMet: true });
    assert.ok(countSentences(feedback.mentor) <= 2);
    assert.ok(countSentences(feedback.drill) <= 2);
    assert.match(feedback.mentor, /quota satisfied/i);
    assert.match(feedback.drill, /quota met/i);
  });

  test('generates day close fallback when quota is NOT met', () => {
    const feedback = generateFallbackFeedback({ trigger: 'day_close', quotaMet: false });
    assert.ok(countSentences(feedback.mentor) <= 2);
    assert.ok(countSentences(feedback.drill) <= 2);
    assert.match(feedback.mentor, /fell short/i);
    assert.match(feedback.drill, /incomplete/i);
  });

  test('switches immediately to supportive rest orders when exhaustion is reported', () => {
    const feedback = generateFallbackFeedback({ exhaustionReported: true });
    assert.strictEqual(feedback.model, 'safety-rule-override');
    assert.match(feedback.mentor, /depletion|rest/i);
    assert.match(feedback.drill, /stand down|sleep|recover/i);
  });
});
