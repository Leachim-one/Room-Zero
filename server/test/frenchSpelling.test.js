import { test, describe } from 'node:test';
import assert from 'node:assert';
import {
  normalizeSpelling,
  countFrenchLetters,
  calculateSpellingTimeLimit,
} from '../src/services/frenchSpellingGenerator.js';
import {
  getRequiredUnlockDay,
  requireUnlocked,
} from '../src/middleware/requireUnlocked.middleware.js';
import { ApiError } from '../src/utils/ApiError.js';

describe('French Spelling Normalization & Accents', () => {
  test('normalizes curly apostrophes to straight apostrophe', () => {
    assert.strictEqual(normalizeSpelling("aujourd’hui"), "aujourd'hui");
    assert.strictEqual(normalizeSpelling("d‘accord"), "d'accord");
    assert.strictEqual(normalizeSpelling("l`enfant"), "l'enfant");
  });

  test('preserves accents strictly (accent-sensitive comparison)', () => {
    const original = 'développement';
    const normalized = normalizeSpelling('développement');
    assert.strictEqual(original, normalized);

    // Assert that missing an accent is NOT equal
    assert.notStrictEqual(normalizeSpelling('developpement'), normalizeSpelling('développement'));
    assert.notStrictEqual(normalizeSpelling('francais'), normalizeSpelling('français'));
    assert.notStrictEqual(normalizeSpelling('evenement'), normalizeSpelling('événement'));
  });

  test('normalizes spaces and trims correctly', () => {
    assert.strictEqual(normalizeSpelling('   bonjour    monde   '), 'bonjour monde');
  });

  test('counts French letters including accents while ignoring punctuation', () => {
    // "aujourd'hui": 10 letters (a, u, j, o, u, r, d, h, u, i) excluding apostrophe
    assert.strictEqual(countFrenchLetters("aujourd'hui"), 10);
    // "français": 8 letters including ç
    assert.strictEqual(countFrenchLetters('français'), 8);
    // "événement": 9 letters including é
    assert.strictEqual(countFrenchLetters('événement'), 9);
  });

  test('computes dynamic spelling time limit: (12 + 1.2 * letters) * ts', () => {
    // Word with 10 letters at ts = 1.0: 12 + 1.2 * 10 = 24.0s
    assert.strictEqual(calculateSpellingTimeLimit("aujourd'hui", 1.0), 24.0);

    // Word with 10 letters at ts = 0.8: 24.0 * 0.8 = 19.2s
    assert.strictEqual(calculateSpellingTimeLimit("aujourd'hui", 0.8), 19.2);

    // Word with 5 letters at ts = 1.0: 12 + 1.2 * 5 = 18.0s
    assert.strictEqual(calculateSpellingTimeLimit('temps', 1.0), 18.0);
  });
});

describe('Unlock Schedule & requireUnlocked Middleware', () => {
  test('resolves correct unlock days across tracks', () => {
    assert.strictEqual(getRequiredUnlockDay('cs'), 1);
    assert.strictEqual(getRequiredUnlockDay('maths'), 1);
    assert.strictEqual(getRequiredUnlockDay('bodyweight'), 1);
    assert.strictEqual(getRequiredUnlockDay('french_spelling'), 4);
    assert.strictEqual(getRequiredUnlockDay('chess'), 8);
    assert.strictEqual(getRequiredUnlockDay('french_writing'), 11);
    assert.strictEqual(getRequiredUnlockDay('biology'), 15);
  });

  test('rejects access with HTTP 403 when user is below required day', () => {
    const middleware = requireUnlocked('french_spelling');
    const req = {
      user: {
        signupDate: new Date(), // Day 1
        timezone: 'Africa/Lagos',
        role: 'trainee',
      },
    };
    const res = {};
    let caughtError = null;

    middleware(req, res, (err) => {
      caughtError = err;
    });

    assert.ok(caughtError instanceof ApiError);
    assert.strictEqual(caughtError.statusCode, 403);
    assert.match(caughtError.message, /Track 'french_spelling' is locked/);
  });

  test('permits access when user meets or exceeds required day', () => {
    const middleware = requireUnlocked('french_spelling');
    const pastSignup = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000); // 5 days ago -> Day 6
    const req = {
      user: {
        signupDate: pastSignup,
        timezone: 'Africa/Lagos',
        role: 'trainee',
      },
    };
    const res = {};
    let passed = false;

    middleware(req, res, (err) => {
      if (!err) passed = true;
    });

    assert.strictEqual(passed, true);
  });

  test('permits admin role to bypass unlock restrictions', () => {
    const middleware = requireUnlocked('biology'); // Day 15 track
    const req = {
      user: {
        signupDate: new Date(), // Day 1
        timezone: 'Africa/Lagos',
        role: 'admin',
      },
    };
    const res = {};
    let passed = false;

    middleware(req, res, (err) => {
      if (!err) passed = true;
    });

    assert.strictEqual(passed, true);
  });
});
