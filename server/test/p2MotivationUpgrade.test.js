import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { connectDB } from '../src/config/db.js';
import { User } from '../src/models/User.js';
import { WellbeingLog } from '../src/models/WellbeingLog.js';
import { CsNotificationSetting } from '../src/models/CsNotificationSetting.js';
import { MotivationVault } from '../src/modules/motivation/MotivationVault.model.js';
import { MotivationWisdom } from '../src/modules/motivation/MotivationWisdom.model.js';
import { MotivationSetting } from '../src/modules/motivation/MotivationSetting.model.js';
import { MotivationDelivery } from '../src/modules/motivation/MotivationDelivery.model.js';
import { WhyAnchor } from '../src/modules/motivation/WhyAnchor.model.js';
import { MotivationMessage } from '../src/modules/motivation/MotivationMessage.model.js';
import { isEncryptedValue } from '../src/modules/security/fieldCrypto.js';
import {
  validateMotivationTone,
  evaluateExhaustionGuard,
  buildDeterministicComposedMessage,
  ensureMotivationVaultAndWisdomSeeded,
  decryptVaultDoc,
  composeMotivationMessage,
  DETERMINISTIC_SUPPORTIVE_MESSAGE,
} from '../src/modules/motivation/motivationComposer.service.js';
import { processTelegramUpdate, resetTelegramBotStateForTests } from '../src/services/telegramBot.service.js';

let testUser;

before(async () => {
  await connectDB();
  testUser = await User.create({
    name: 'Michael P2',
    email: `p2_mot_${Date.now()}_${Math.floor(Math.random() * 10000)}@roomzero.test`,
    password: 'TestPassword123!',
    timezone: 'Africa/Lagos',
    signupDate: new Date(),
  });
});

after(async () => {
  if (testUser?._id) {
    await Promise.all([
      MotivationVault.deleteMany({ userId: testUser._id }),
      MotivationWisdom.deleteMany({ userId: testUser._id }),
      MotivationSetting.deleteMany({ userId: testUser._id }),
      MotivationDelivery.deleteMany({ userId: testUser._id }),
      WhyAnchor.deleteMany({ userId: testUser._id }),
      MotivationMessage.deleteMany({ userId: testUser._id }),
      WellbeingLog.deleteMany({ userId: testUser._id }),
      CsNotificationSetting.deleteMany({ userId: testUser._id }),
      User.deleteOne({ _id: testUser._id }),
    ]);
  }
  await mongoose.disconnect();
});

describe('P2 Motivation Engine Upgrade', () => {
  test('Tone & exclusion filter rejects shame, family leverage, catastrophising, belittling, and false guarantees across all intensities', () => {
    const bannedSamples = [
      'Stop being such a pathetic loser and work.',
      'Your dad will die waiting if you do not finish today.',
      'You will ruin your life if you miss one session.',
      'Crush those losers and step on others.',
      'Follow this plan and you are 100% guaranteed to make millions.',
      'As your doctor, I diagnose you with burnout.',
    ];
    for (const sample of bannedSamples) {
      const check = validateMotivationTone(sample);
      assert.equal(check.ok, false, `Expected violation for: ${sample}`);
      assert.ok(check.violations.length > 0);
    }

    // Family hardship excluded from external push by default
    const pushCheck = validateMotivationTone('Remember the rusty fridge and cracked plates.', {
      excludedThemes: ['family_hardship'],
    });
    assert.equal(pushCheck.ok, false);

    // Every intensity of our deterministic composer MUST pass tone validation
    for (const intensity of ['gentle', 'steady', 'fire']) {
      const msg = buildDeterministicComposedMessage({
        userName: 'Michael',
        trigger: 'morning',
        intensity,
        realStats: { csStreak: 12, doneToday: 2, nextAction: 'finish variables test' },
        reasonText: 'I want to provide for my father with a comfortable home, a reliable car, and rest.',
      });
      const check = validateMotivationTone(msg.text, { excludedThemes: ['family_hardship'] });
      assert.equal(check.ok, true, `Intensity ${intensity} failed tone check: ${check.violations}`);
    }
  });

  test('Encrypted Reasons Vault stores AES-256-GCM ciphertext at rest and seeds Wisdom Library', async () => {
    await ensureMotivationVaultAndWisdomSeeded(testUser._id);
    const rawVault = await MotivationVault.findOne({ userId: testUser._id }).lean();
    assert.ok(rawVault.entries.length >= 6);
    for (const entry of rawVault.entries) {
      assert.ok(isEncryptedValue(entry.textEnc), 'Vault entry MUST be encrypted at rest');
      assert.ok(!entry.textEnc.includes('father'), 'Ciphertext must never leak plaintext');
    }

    const decrypted = decryptVaultDoc(rawVault);
    assert.ok(decrypted.entries.some((e) => e.text.includes('Michael the Great')));
    assert.ok(decrypted.excludedThemes.includes('family_hardship'));

    const wisdom = await MotivationWisdom.find({ userId: testUser._id }).lean();
    assert.ok(wisdom.some((w) => w.source === 'public_domain'));
    assert.ok(wisdom.some((w) => w.source === 'athlete_paraphrase'));
    assert.ok(wisdom.some((w) => w.source === 'chess_metaphor'));
  });

  test('Exhaustion guard shifts to tactical retreat & persistent distress returns deterministic supportive message with zero LLM', async () => {
    const exh = evaluateExhaustionGuard({
      wellbeingLogs: [{ date: '2026-12-01', sleepHours: 4.5, energy: 2, mood: 3 }],
    });
    assert.equal(exh.exhausted, true);
    assert.equal(exh.distressDetected, false);
    assert.equal(exh.minimumViableDay.length, 3);

    const retreat = buildDeterministicComposedMessage({ exhaustion: exh, chessStyle: true });
    assert.equal(retreat.mode, 'tactical_retreat');
    assert.match(retreat.text, /tactical retreat/i);
    assert.match(retreat.text, /7\+ hours of sleep/i);

    // Persistent low mood / hopelessness -> deterministic supportive message + pauses intense mode
    const composedDistress = await composeMotivationMessage(testUser._id, {
      trigger: 'evening',
      intensity: 'fire',
      userText: 'I feel hopeless today',
      useAi: false,
    });
    assert.equal(composedDistress.mode, 'deterministic_support');
    assert.equal(composedDistress.usedAi, false);
    assert.equal(composedDistress.text, DETERMINISTIC_SUPPORTIVE_MESSAGE);

    const vaultAfter = await MotivationVault.findOne({ userId: testUser._id }).lean();
    assert.ok(vaultAfter.intensePausedUntil && new Date(vaultAfter.intensePausedUntil) > new Date());
  });

  test('Telegram /motivate command sends mocked [Motivation] reply without hitting live Telegram', async () => {
    resetTelegramBotStateForTests();
    const chatId = `998877${Math.floor(Math.random() * 1000)}`;
    await CsNotificationSetting.findOneAndUpdate(
      { userId: testUser._id },
      {
        $set: {
          'channels.telegram.enabled': true,
          'channels.telegram.chatId': chatId,
          timezone: 'Africa/Lagos',
        },
      },
      { upsert: true }
    );

    const sentPayloads = [];
    const mockFetch = async (_url, init) => {
      sentPayloads.push(JSON.parse(init.body));
      return {
        ok: true,
        status: 200,
        json: async () => ({ ok: true, result: { message_id: 42 } }),
      };
    };

    const prevDry = process.env.TELEGRAM_DRY_RUN;
    process.env.TELEGRAM_DRY_RUN = 'false';
    try {
      const outcome = await processTelegramUpdate(
        {
          update_id: Date.now(),
          message: { chat: { id: chatId }, text: '/motivate steady' },
        },
        { fetchImpl: mockFetch, skipRatePace: true, tokenOverride: '123456:TEST_TOKEN' }
      );

      assert.equal(outcome.handled, true);
      assert.equal(outcome.command, '/motivate');
      assert.equal(outcome.result?.sentViaMotivationEngine, true);
      assert.equal(sentPayloads.length, 1);
      assert.match(sentPayloads[0].text, /Room Zero Motivation/);
      assert.equal(sentPayloads[0].text.includes('\u2014'), false);
    } finally {
      process.env.TELEGRAM_DRY_RUN = prevDry;
    }
  });
});
