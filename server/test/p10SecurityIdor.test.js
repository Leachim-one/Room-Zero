import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { connectDB } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import app from '../src/app.js';
import { User } from '../src/models/User.js';
import { updateUserModuleFlag } from '../src/modules/navigation/moduleFlags.service.js';
import { createTreasuryTransaction } from '../src/modules/treasury/treasury.service.js';
import { TreasuryTransaction } from '../src/modules/treasury/TreasuryTransaction.model.js';
import { TreasuryAccount } from '../src/modules/treasury/TreasuryAccount.model.js';
import { TreasuryCategory } from '../src/modules/treasury/TreasuryCategory.model.js';
import { ReadingBook } from '../src/modules/reading/ReadingBook.model.js';
import { MotivationVault } from '../src/modules/motivation/MotivationVault.model.js';
import { resolveLastWriteWins } from '../../client/src/modules/offline/offlineQueue.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe('P10 Security & Performance: IDOR Isolation, Hardened Headers, Secret Leak Scan & Offline Queue', () => {
  let server;
  let baseUrl;
  let userA;
  let userB;
  let tokenA;
  let tokenB;
  let txA;
  let bookA;
  let vaultA;

  before(async () => {
    await connectDB();
    const ts = Date.now();
    userA = await User.create({
      name: `P10 Sec A ${ts}`,
      email: `p10_a_${ts}@example.com`,
      password: 'Password123!',
      signupDate: new Date(),
    });
    userB = await User.create({
      name: `P10 Sec B ${ts}`,
      email: `p10_b_${ts}@example.com`,
      password: 'Password123!',
      signupDate: new Date(),
    });

    for (const u of [userA, userB]) {
      await updateUserModuleFlag(u._id, { flagKey: 'module.treasury', enabled: true });
      await updateUserModuleFlag(u._id, { flagKey: 'module.library', enabled: true });
      await updateUserModuleFlag(u._id, { flagKey: 'module.scent_lab', enabled: true });
    }

    tokenA = jwt.sign({ userId: String(userA._id) }, env.JWT_SECRET, { expiresIn: '1h' });
    tokenB = jwt.sign({ userId: String(userB._id) }, env.JWT_SECRET, { expiresIn: '1h' });

    txA = await createTreasuryTransaction(userA._id, {
      amount: 12500,
      currency: 'NGN',
      direction: 'expense',
      categoryName: 'Food',
      recipient: 'me',
      reasonTag: 'planned',
      note: 'User A private lunch',
      source: 'manual',
    });

    bookA = await ReadingBook.create({
      userId: userA._id,
      title: 'User A Secret Strategy',
      author: 'Private',
      format: 'txt',
      originalFilename: 'secret.txt',
      storageKey: 'nonexistent_test.txt',
      sizeBytes: 100,
    });

    vaultA = await MotivationVault.create({
      userId: userA._id,
      category: 'family_hardship',
      encryptedText: 'v1:encrypted:placeholder',
      allowInPush: false,
    });

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    for (const u of [userA, userB]) {
      if (!u?._id) continue;
      await TreasuryTransaction.deleteMany({ userId: u._id });
      await TreasuryAccount.deleteMany({ userId: u._id });
      await TreasuryCategory.deleteMany({ userId: u._id });
      await ReadingBook.deleteMany({ userId: u._id });
      await MotivationVault.deleteMany({ userId: u._id });
      await User.deleteOne({ _id: u._id });
    }
    await mongoose.disconnect();
  });

  it('enforces hardened security headers (CSP, nosniff, Referrer-Policy) and no-store on sensitive endpoints', async () => {
    const res = await fetch(`${baseUrl}/api/v1/treasury/overview`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(res.status, 200);
    assert.ok(res.headers.get('content-security-policy'), 'CSP header must be present');
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
    assert.match(res.headers.get('cache-control') || '', /no-store/i);
  });

  it('prevents IDOR across Treasury, Reading, and Motivation Vault (User B cannot access/mutate User A resources)', async () => {
    // 1. User B cannot delete User A's Treasury transaction
    const delTx = await fetch(`${baseUrl}/api/v1/treasury/transactions/${txA.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.equal(delTx.status, 404, `Expected 404 for cross-user Treasury delete, got ${delTx.status}`);

    // 2. User B cannot read User A's private Reading book or download its file
    const getBook = await fetch(`${baseUrl}/api/v1/reading/books/${bookA._id}`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.equal(getBook.status, 404, `Expected 404 for cross-user Reading book, got ${getBook.status}`);

    const getFile = await fetch(`${baseUrl}/api/v1/reading/books/${bookA._id}/file`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.equal(getFile.status, 404, `Expected 404 for cross-user Reading file, got ${getFile.status}`);

    // 3. Removed Motivation Vault route returns 404 & User B /why never leaks User A entries
    const getVault = await fetch(`${baseUrl}/api/v1/motivation/vault`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.equal(getVault.status, 404);

    const getWhy = await fetch(`${baseUrl}/api/v1/motivation/why`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.equal(getWhy.status, 200);
    const whyJson = await getWhy.json();
    assert.equal(
      JSON.stringify(whyJson).includes(String(vaultA._id)),
      false,
      'User B must never see User A motivation entries'
    );
  });

  it('verifies zero server secrets leaked into built client/dist assets', async () => {
    const assetsDir = path.resolve(__dirname, '../../client/dist/assets');
    const files = await fs.readdir(assetsDir).catch(() => []);
    const jsFiles = files.filter((f) => f.endsWith('.js'));
    assert.ok(jsFiles.length > 0, 'Expected built client JS assets');

    const forbiddenSnippets = [
      process.env.GROQ_API_KEY,
      process.env.JWT_SECRET,
      process.env.TELEGRAM_BOT_TOKEN,
      process.env.MONGO_URI,
      'TREASURY_ENCRYPTION_KEY',
      'GEMINI_API_KEY',
    ].filter((s) => s && s.length >= 8);

    for (const f of jsFiles) {
      const content = await fs.readFile(path.join(assetsDir, f), 'utf8');
      for (const secret of forbiddenSnippets) {
        assert.equal(
          content.includes(secret),
          false,
          `Forbidden secret/env token detected in client bundle ${f}`
        );
      }
    }
  });

  it('resolves offline write queue conflicts deterministically via last-write-wins timestamp', () => {
    const older = { id: 'tx1', body: { amount: 1000 }, clientUpdatedAt: 1000 };
    const newer = { id: 'tx1', body: { amount: 2500 }, clientUpdatedAt: 2000 };
    assert.equal(resolveLastWriteWins(older, newer).body.amount, 2500);
    assert.equal(resolveLastWriteWins(newer, older).body.amount, 2500);
  });
});
