import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { connectDB } from '../src/config/db.js';
import { User } from '../src/models/User.js';
import { CURATED_IGBO_VOCAB, IGBO_PACKS } from '../src/modules/igbo-studio/igboSeedBank.data.js';
import {
  ensureSeededIgboBank,
  getIgboStudioOverview,
  generateShadowBatch,
  getNextShadowSentence,
  recordShadowAttempt,
  reportIgboMistake,
  computeIgboFingerprint,
  jaccardSimilarity,
  tokenizeIgbo,
} from '../src/modules/igbo-studio/igboStudio.service.js';
import {
  resolveIgboVoice,
  evaluateIgboPronunciation,
} from '../src/modules/igbo-studio/igboVoiceProvider.service.js';
import { shutdownIgboSpeechWorker } from '../src/modules/igbo-speech/igboSpeech.service.js';
import { IgboShadowSentence } from '../src/modules/igbo-studio/IgboShadowSentence.model.js';
import { IgboShadowHistory } from '../src/modules/igbo-studio/IgboShadowHistory.model.js';

describe('P7 Igbo Studio: 330+ Tone-Marked Bank, Deduplicated Shadowing, Mistake Propagation & VoiceProvider', () => {
  let testUser;

  before(async () => {
    await connectDB();
    await ensureSeededIgboBank();
    testUser = await User.create({
      name: `P7 Igbo User ${Date.now()}`,
      email: `p7_igbo_${Date.now()}@example.com`,
      password: 'Password123!',
      signupDate: new Date(),
    });
  });

  after(async () => {
    await shutdownIgboSpeechWorker();
    if (testUser?._id) {
      await IgboShadowHistory.deleteMany({ userId: testUser._id });
      await IgboShadowSentence.deleteMany({ userId: testUser._id });
      await User.deleteOne({ _id: testUser._id });
    }
    await mongoose.disconnect();
  });

  it('provides 300+ tone-marked Igbo vocabulary items across all 11 packs', async () => {
    assert.ok(CURATED_IGBO_VOCAB.length >= 300, `Expected >= 300 vocab items, got ${CURATED_IGBO_VOCAB.length}`);
    assert.equal(IGBO_PACKS.length, 11);

    // Verify diacritics/tone marks are present across the curated bank
    const withToneOrSubdot = CURATED_IGBO_VOCAB.filter((v) => /[ịọụṅáàéèíìóòúù]/i.test(v.igbo));
    assert.ok(withToneOrSubdot.length >= 280, `Expected tone marks/subdots across bank, got ${withToneOrSubdot.length}`);

    const overview = await getIgboStudioOverview(testUser._id);
    assert.ok(overview.totalVocab >= 300);
    assert.equal(overview.packs.length, 11);
    for (const p of overview.packs) {
      assert.ok(p.count >= 25, `Pack ${p.id} should have >=25 items, got ${p.count}`);
    }
  });

  it('generates shadowing batches tagged needs_native_review and strictly deduplicates exact + near-duplicates', async () => {
    const batch1 = await generateShadowBatch(testUser._id, { pack: 'food', level: 3, count: 15 });
    assert.ok(batch1.createdCount >= 10, `Expected >=10 unique sentences, got ${batch1.createdCount}`);
    assert.equal(batch1.reviewStatus, 'needs_native_review');
    for (const item of batch1.items) {
      assert.equal(item.reviewStatus, 'needs_native_review');
    }

    // Verify fingerprint + Jaccard near-duplicate math
    assert.equal(
      computeIgboFingerprint('Á nà m̀ àgá ọ́rụ́.'),
      computeIgboFingerprint('á nà m̀ àgá ọ́rụ́!')
    );
    const sim = jaccardSimilarity(
      tokenizeIgbo('Á nà m̀ àmụ́ ásụ́sụ́ Ị̀gbò tàá'),
      tokenizeIgbo('Á nà m̀ àmụ́ ásụ́sụ́ Ị̀gbò')
    );
    assert.ok(sim >= 0.8, `Expected high Jaccard similarity, got ${sim}`);
  });

  it('never repeats a practiced shadowing sentence and propagates reported mistakes', async () => {
    const first = await getNextShadowSentence(testUser._id, { pack: 'greetings', level: 1 });
    assert.ok(first.sentence, 'Should return an unseen sentence');
    await recordShadowAttempt(testUser._id, {
      sentenceId: first.sentence._id,
      selfRating: 4,
      playbackSpeed: 0.75,
    });

    const second = await getNextShadowSentence(testUser._id, { pack: 'greetings', level: 1 });
    assert.ok(second.sentence, 'Should return a second unseen sentence');
    assert.notEqual(String(second.sentence._id), String(first.sentence._id));

    // Create a user-scoped sentence and verify mistake propagation
    const custom = await IgboShadowSentence.create({
      userId: testUser._id,
      igbo: 'Kedu aha gi',
      english: 'What is your name',
      pack: 'greetings',
      level: 1,
      fingerprint: computeIgboFingerprint('Kedu aha gi'),
      tokens: tokenizeIgbo('Kedu aha gi'),
      reviewStatus: 'needs_native_review',
      source: 'ai_batch',
    });

    const fixed = await reportIgboMistake(testUser._id, {
      itemType: 'shadow',
      itemId: custom._id,
      note: 'Added missing Igbo subdots and tones',
      fixedIgbo: 'Kèdụ́ áhà gị́?',
      fixedEnglish: 'What is your name?',
    });
    assert.equal(fixed.propagated, true);
    assert.equal(fixed.updated.igbo, 'Kèdụ́ áhà gị́?');
    assert.equal(fixed.updated.reviewStatus, 'verified');
  });

  it('handles VoiceProvider fallback honestly when GEMINI_API_KEY is unset and caches Gemini audio when mocked', async () => {
    const origKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;

    const fallback = await resolveIgboVoice({
      text: 'Ńdééwó',
      fingerprint: computeIgboFingerprint(`fallback_test_${Date.now()}`),
      speed: 0.75,
    });
    assert.ok(['ready', 'fallback'].includes(fallback.status), `Unexpected status: ${fallback.status}`);
    if (fallback.status === 'ready') {
      assert.match(fallback.audioUrl || '', /^\/api\/v1\/languages\/igbo\/audio\//);
    } else {
      assert.equal(fallback.provider, 'client_fallback');
    }

    const pronFallback = await evaluateIgboPronunciation({
      targetIgbo: 'Ńdééwó',
      targetEnglish: 'Hello',
    });
    assert.equal(pronFallback.mode, 'self_compare_pitch');
    assert.match(pronFallback.disclaimer, /approximate/i);

    // Mock Gemini Speech returning PCM -> verify caching on second call!
    process.env.GEMINI_API_KEY = 'AIzaSyMockKeyForUnitTest123456';
    let calls = 0;
    const mockFetch = async () => {
      calls += 1;
      const fakePcm = Buffer.alloc(64, 0).toString('base64');
      return {
        body: Buffer.from(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [{ inlineData: { mimeType: 'audio/L16;rate=24000', data: fakePcm } }],
                },
              },
            ],
          })
        ),
      };
    };

    const fp = computeIgboFingerprint(`cache_test_${Date.now()}`);
    const res1 = await resolveIgboVoice({ text: 'Ńdééwó', fingerprint: fp, speed: 1.0, fetchImpl: mockFetch });
    assert.equal(res1.status, 'ready');
    assert.equal(res1.provider, 'gemini_speech');
    assert.equal(calls, 1);

    const res2 = await resolveIgboVoice({ text: 'Ńdééwó', fingerprint: fp, speed: 1.0, fetchImpl: mockFetch });
    assert.equal(res2.status, 'ready');
    assert.equal(res2.provider, 'gemini_speech_cache');
    assert.equal(res2.cached, true);
    assert.equal(calls, 1, 'Second call must hit disk cache without hitting Gemini again');

    if (origKey) process.env.GEMINI_API_KEY = origKey;
    else delete process.env.GEMINI_API_KEY;
  });
});
