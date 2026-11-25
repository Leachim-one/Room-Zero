import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { connectDB } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import app from '../src/app.js';
import { User } from '../src/models/User.js';
import {
  getTtsCatalog,
  synthesizeNeuralSpeech,
  clearTtsCache,
  getTtsCacheStats,
} from '../src/services/tts.service.js';
import {
  scoreVoiceHumanQuality,
  classifyVoiceQualityTier,
  rankVoicesByQuality,
  FREE_VOICE_ENGINES,
  VOICE_PERSONA_PROFILES,
} from '../../client/src/services/voiceAudioService.js';

let server;
let baseUrl;
let testUser;
let authToken;

test.before(async () => {
  await connectDB();

  testUser = await User.create({
    name: 'Q7 Voice Lab Trainee',
    email: `q7-voice-${Date.now()}@roomzero.dev`,
    password: 'HashedPassword123!',
    isVerified: true,
  });

  authToken = jwt.sign({ userId: testUser._id }, env.JWT_SECRET, {
    expiresIn: '1h',
  });

  server = app.listen(0);
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}/api/v1`;
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  if (testUser?._id) {
    await User.deleteOne({ _id: testUser._id });
  }
  if (mongoose.connection.readyState === 1) {
    await mongoose.connection.close();
  }
});

test('1. Human Voice Quality Ranker scores Natural/Neural & Enhanced voices above legacy robotic Microsoft David', () => {
  const sampleWindowsVoices = [
    {
      name: 'Microsoft David - English (United States)',
      voiceURI: 'Microsoft David - English (United States)',
      lang: 'en-US',
      localService: true,
      default: true,
    },
    {
      name: 'Microsoft Zira - English (United States)',
      voiceURI: 'Microsoft Zira - English (United States)',
      lang: 'en-US',
      localService: true,
    },
    {
      name: 'Google US English',
      voiceURI: 'Google US English',
      lang: 'en-US',
      localService: false,
    },
    {
      name: 'Microsoft Aria Online (Natural) - English (United States)',
      voiceURI: 'Microsoft Aria Online (Natural) - English (United States)',
      lang: 'en-US',
      localService: false,
    },
    {
      name: 'Microsoft AndrewMultilingual Online (Natural) - English (United States)',
      voiceURI: 'Microsoft AndrewMultilingual Online (Natural) - English (United States)',
      lang: 'en-US',
      localService: false,
    },
    {
      name: 'Microsoft Denise Online (Natural) - French (France)',
      voiceURI: 'Microsoft Denise Online (Natural) - French (France)',
      lang: 'fr-FR',
      localService: false,
    },
  ];

  const ariaScore = scoreVoiceHumanQuality(sampleWindowsVoices[3], 'en', 'workout_guide');
  const googleScore = scoreVoiceHumanQuality(sampleWindowsVoices[2], 'en', 'workout_guide');
  const davidScore = scoreVoiceHumanQuality(sampleWindowsVoices[0], 'en', 'workout_guide');

  assert.ok(
    ariaScore > googleScore,
    `Expected Aria Natural (${ariaScore}) > Google US (${googleScore})`
  );
  assert.ok(
    googleScore > davidScore,
    `Expected Google US (${googleScore}) > Microsoft David (${davidScore})`
  );

  const davidTier = classifyVoiceQualityTier(sampleWindowsVoices[0], 'en');
  const ariaTier = classifyVoiceQualityTier(sampleWindowsVoices[3], 'en');
  assert.equal(davidTier.tier, 'legacy_robotic');
  assert.equal(davidTier.isLegacyRobotic, true);
  assert.equal(ariaTier.tier, 'neural_natural');
  assert.equal(ariaTier.isLegacyRobotic, false);

  // Ranked English voices must put Natural voices #1 and #2, never Microsoft David
  const rankedEn = rankVoicesByQuality(sampleWindowsVoices, 'en', 'workout_guide');
  assert.match(rankedEn[0].name, /Natural/i);
  assert.match(rankedEn[1].name, /Natural/i);
  assert.doesNotMatch(rankedEn[0].name, /Microsoft David/i);

  // Ranked Mentor persona prefers Andrew Natural over Aria Natural
  const rankedMentor = rankVoicesByQuality(sampleWindowsVoices, 'en', 'mentor');
  assert.match(rankedMentor[0].name, /Andrew/i);

  // Ranked French voices put Denise Online (Natural) #1
  const rankedFr = rankVoicesByQuality(sampleWindowsVoices, 'fr', 'workout_guide');
  assert.match(rankedFr[0].name, /Denise Online \(Natural\)/i);
});

test('2. Client FREE_VOICE_ENGINES and VOICE_PERSONA_PROFILES expose all 4 free engines and 4 personas', () => {
  assert.equal(FREE_VOICE_ENGINES.length, 4);
  const engineIds = FREE_VOICE_ENGINES.map((e) => e.id);
  assert.deepEqual(engineIds, ['browser_natural', 'groq_orpheus', 'kokoro_wasm', 'piper_wasm']);

  const personaIds = Object.keys(VOICE_PERSONA_PROFILES);
  assert.deepEqual(personaIds, ['mentor', 'drill_instructor', 'workout_guide', 'calm_coach']);
});

test('3. Server synthesizeNeuralSpeech caches WAV buffers by SHA-256 and falls back deterministically when offline/rate-limited', async () => {
  clearTtsCache();
  assert.equal(getTtsCacheStats().entries, 0);

  let fetchCallCount = 0;
  const fakeWavBytes = Buffer.alloc(128, 0x52); // 128 bytes > 64 threshold

  const mockFetchOk = async () => {
    fetchCallCount += 1;
    return {
      ok: true,
      headers: { get: () => 'audio/wav' },
      arrayBuffer: async () =>
        fakeWavBytes.buffer.slice(
          fakeWavBytes.byteOffset,
          fakeWavBytes.byteOffset + fakeWavBytes.byteLength
        ),
    };
  };

  // First call hits upstream and populates SHA-256 LRU cache
  const first = await synthesizeNeuralSpeech({
    text: 'First exercise: Diamond Push-Ups. Three sets of twelve reps.',
    persona: 'workout_guide',
    speed: 1.0,
    fetchImpl: mockFetchOk,
    apiKeyOverride: 'gsk_test_fake_key_1234567890',
  });

  assert.equal(first.ok, true);
  assert.equal(first.fallback, false);
  assert.equal(first.cached, false);
  assert.equal(first.provider, 'groq_orpheus');
  assert.equal(first.voice, 'autumn');
  assert.ok(first.audioBase64.length > 50);
  assert.equal(fetchCallCount, 1);
  assert.equal(getTtsCacheStats().entries, 1);

  // Second identical call returns from SHA-256 cache without calling fetchImpl
  const second = await synthesizeNeuralSpeech({
    text: 'First exercise: Diamond Push-Ups. Three sets of twelve reps.',
    persona: 'workout_guide',
    speed: 1.0,
    fetchImpl: mockFetchOk,
    apiKeyOverride: 'gsk_test_fake_key_1234567890',
  });

  assert.equal(second.ok, true);
  assert.equal(second.fallback, false);
  assert.equal(second.cached, true);
  assert.equal(second.audioBase64, first.audioBase64);
  assert.equal(fetchCallCount, 1);

  // Missing key or rate-limited upstream returns graceful browser_natural fallback
  const fallbackRes = await synthesizeNeuralSpeech({
    text: 'Rest sixty seconds.',
    persona: 'mentor',
    apiKeyOverride: '',
  });
  assert.equal(fallbackRes.ok, true);
  assert.equal(fallbackRes.fallback, true);
  assert.equal(fallbackRes.provider, 'browser_natural');
  assert.equal(fallbackRes.voice, 'troy');
});

test('4. HTTP API: GET /api/v1/tts/catalog and POST /api/v1/tts/synthesize return 200 with structured catalog and synthesis payload', async () => {
  const catRes = await fetch(`${baseUrl}/tts/catalog`, {
    headers: { Authorization: `Bearer ${authToken}` },
  });
  assert.equal(catRes.status, 200);
  const catJson = await catRes.json();
  assert.equal(catJson.success, true);
  assert.equal(catJson.data.defaultEngine, 'browser_natural');
  assert.equal(catJson.data.engines.length, 4);
  assert.equal(catJson.data.personas.length, 4);

  // Synthesize our already-cached phrase via HTTP POST
  const synthRes = await fetch(`${baseUrl}/tts/synthesize`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`,
    },
    body: JSON.stringify({
      text: 'First exercise: Diamond Push-Ups. Three sets of twelve reps.',
      persona: 'workout_guide',
      speed: 1.0,
    }),
  });
  assert.equal(synthRes.status, 200);
  const synthJson = await synthRes.json();
  assert.equal(synthJson.success, true);
  assert.equal(synthJson.data.ok, true);
  assert.equal(synthJson.data.cached, true);
  assert.equal(synthJson.data.provider, 'groq_orpheus');
});
