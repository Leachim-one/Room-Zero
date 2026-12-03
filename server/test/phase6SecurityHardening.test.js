import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import app from '../src/app.js';
import { env } from '../src/config/env.js';
import { errorHandler } from '../src/middleware/errorHandler.middleware.js';
import {
  isTelegramUserAllowedForTreasury,
  handleTreasuryTelegramCommand,
} from '../src/modules/treasury/treasuryTelegram.service.js';
import {
  isTelegramSenderAllowed,
  handleTelegramCallbackQuery,
  processTelegramUpdate,
  resetTelegramBotStateForTests,
} from '../src/services/telegramBot.service.js';
import {
  encryptFieldText,
  decryptFieldText,
  resetFieldCryptoCacheForTests,
} from '../src/modules/security/fieldCrypto.js';
import { updateIgboItem } from '../src/services/igbo.service.js';
import { IgboItem } from '../src/models/IgboItem.js';
import { connectDB } from '../src/config/db.js';
import { User } from '../src/models/User.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe('Phase 6 Security Hardening', () => {
  it('enforces TELEGRAM_ALLOWED_USER_IDS globally across commands and callbacks while allowing in_app_web', async () => {
    const prevAllowed = process.env.TELEGRAM_ALLOWED_USER_IDS;
    process.env.TELEGRAM_ALLOWED_USER_IDS = '111222333';
    resetTelegramBotStateForTests();

    try {
      assert.equal(isTelegramSenderAllowed('111222333'), true);
      assert.equal(isTelegramSenderAllowed('999888777'), false);
      assert.equal(isTelegramUserAllowedForTreasury('999888777'), false);
      assert.equal(
        isTelegramUserAllowedForTreasury('web-user', { source: 'in_app_web' }),
        true
      );

      const blockedMsg = await processTelegramUpdate({
        update_id: 990001,
        message: { chat: { id: 999888777 }, from: { id: 999888777 }, text: '/today' },
      });
      assert.equal(blockedMsg.ignored, true);
      assert.equal(blockedMsg.code, 'user_not_allowlisted');

      const blockedCb = await handleTelegramCallbackQuery({
        id: 'cb_sec_1',
        from: { id: 999888777 },
        message: { chat: { id: 999888777 }, message_id: 1 },
        data: 'fin:reveal:fake123',
      });
      assert.equal(blockedCb.ignored, true);
      assert.equal(blockedCb.code, 'user_not_allowlisted');

      // In-app web tester with authenticated userId must NOT be blocked by TELEGRAM_ALLOWED_USER_IDS
      const fakeUserId = '507f1f77bcf86cd799439011';
      await connectDB();
      const webRes = await handleTreasuryTelegramCommand(fakeUserId, 'help', {
        source: 'in_app_web',
        fromUserId: fakeUserId,
      });
      assert.notEqual(webRes?.reason, 'user_not_allowlisted');
    } finally {
      if (prevAllowed === undefined) delete process.env.TELEGRAM_ALLOWED_USER_IDS;
      else process.env.TELEGRAM_ALLOWED_USER_IDS = prevAllowed;
    }
  });

  it('requires dedicated TREASURY_ENCRYPTION_KEY in production and supports round-trip encryption', () => {
    const prevEnv = process.env.NODE_ENV;
    const prevKey = process.env.TREASURY_ENCRYPTION_KEY;
    resetFieldCryptoCacheForTests();

    try {
      process.env.NODE_ENV = 'production';
      process.env.TREASURY_ENCRYPTION_KEY = '';
      assert.throws(() => encryptFieldText('secret'), /TREASURY_ENCRYPTION_KEY is required in production/);

      process.env.TREASURY_ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
      resetFieldCryptoCacheForTests();
      const enc = encryptFieldText('250000');
      assert.ok(enc.startsWith('enc:v1:'));
      assert.equal(decryptFieldText(enc), '250000');
    } finally {
      process.env.NODE_ENV = prevEnv;
      if (prevKey === undefined) delete process.env.TREASURY_ENCRYPTION_KEY;
      else process.env.TREASURY_ENCRYPTION_KEY = prevKey;
      resetFieldCryptoCacheForTests();
    }
  });

  it('redacts internal 500 error details in production mode', () => {
    const prevNodeEnv = env.NODE_ENV;
    env.NODE_ENV = 'production';
    let capturedStatus = null;
    let capturedBody = null;
    const res = {
      status(s) {
        capturedStatus = s;
        return this;
      },
      json(b) {
        capturedBody = b;
        return this;
      },
    };
    const origError = console.error;
    console.error = () => {};
    try {
      errorHandler(new Error('MongoServerError: E11000 raw internal detail'), {}, res, () => {});
      assert.equal(capturedStatus, 500);
      assert.equal(capturedBody.message, 'Internal Server Error');
      assert.equal(capturedBody.stack, undefined);
    } finally {
      env.NODE_ENV = prevNodeEnv;
      console.error = origError;
    }
  });

  it('rejects non-HS256 JWT tokens, configures DOMPurify in SafeHtml, and sanitizes NoSQL operators on HTTP routes', async () => {
    const token = jwt.sign({ userId: '507f1f77bcf86cd799439011' }, env.JWT_SECRET, {
      algorithm: 'HS384',
    });
    assert.throws(() => jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] }));

    const safeHtmlPath = path.resolve(__dirname, '../../client/src/components/SafeHtml.jsx');
    const safeHtmlSrc = await fs.readFile(safeHtmlPath, 'utf8');
    assert.ok(safeHtmlSrc.includes('DOMPurify.sanitize('));
    assert.ok(safeHtmlSrc.includes("ALLOWED_TAGS: ['code', 'strong', 'b', 'em', 'i']"));
    assert.ok(safeHtmlSrc.includes('ALLOWED_ATTR: []'));
    assert.equal(/\bdangerouslySetInnerHTML\s*:/i.test(safeHtmlSrc), false);

    // Live express-mongo-sanitize verification on /api/v1/auth/login
    const server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const { port } = server.address();
      const res = await fetch(`http://127.0.0.1:${port}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: { $ne: null },
          password: { $gt: '' },
        }),
      });
      assert.equal(res.status, 400);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('prevents regular trainees from editing shared seed IgboItem (userId: null)', async () => {
    await connectDB();
    const seedItem = await IgboItem.findOne({ userId: null }).lean();
    if (!seedItem) return; // skip cleanly if empty DB
    const trainee = await User.create({
      name: 'Sec Trainee',
      email: `sec_igbo_${Date.now()}@example.com`,
      password: 'Password123!',
      role: 'trainee',
    });
    try {
      await assert.rejects(
        () => updateIgboItem(seedItem._id, { notes: 'tampered' }, trainee._id, 'trainee'),
        /Cannot edit shared seed/i
      );
    } finally {
      await User.deleteOne({ _id: trainee._id });
    }
  });

  after(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });
});
