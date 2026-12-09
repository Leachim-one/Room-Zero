#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = process.cwd();
const requireFromRoot = createRequire(path.join(ROOT, 'package.json'));
const requireFromServer = createRequire(path.join(ROOT, 'server', 'package.json'));
const { chromium } = requireFromRoot('@playwright/test');
const dotenv = requireFromServer('dotenv');
const mongoose = requireFromServer('mongoose');

const API_PORT = 5063;
const CLIENT_PORT = 5183;
const BASE_URL = `http://127.0.0.1:${CLIENT_PORT}`;
const OUT_DIR = path.join(ROOT, 'reports', 'mobile', 'r7_languages');

async function waitForHttp(url, timeoutMs = 45000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function killTree(proc) {
  if (!proc || proc.killed) return;
  try {
    if (process.platform === 'win32') {
      spawn('taskkill', ['/pid', String(proc.pid), '/T', '/F'], { stdio: 'ignore' });
    } else {
      proc.kill('SIGTERM');
    }
  } catch {
    // ignore
  }
}

async function main() {
  dotenv.config({ path: path.join(ROOT, 'server', '.env') });

  const serverProc = spawn(process.execPath, ['src/server.js'], {
    cwd: path.join(ROOT, 'server'),
    env: {
      ...process.env,
      PORT: String(API_PORT),
      NODE_ENV: 'development',
      CLIENT_URL: BASE_URL,
      AUTO_SEED: 'false',
      TELEGRAM_DRY_RUN: 'true',
      TELEGRAM_SCHEDULER_ENABLED: 'false',
      TELEGRAM_MODE: 'off',
      MOTIVATION_SCHEDULE_ENABLED: 'false',
      PUSH_DRY_RUN: 'true',
    },
    stdio: 'pipe',
  });

  const viteCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const clientProc = spawn(viteCmd, ['vite', '--port', String(CLIENT_PORT), '--strictPort'], {
    cwd: path.join(ROOT, 'client'),
    env: {
      ...process.env,
      VITE_API_URL: '/api/v1',
      VITE_API_PROXY_TARGET: `http://127.0.0.1:${API_PORT}`,
    },
    shell: process.platform === 'win32',
    stdio: 'pipe',
  });

  const testEmail = `r7_lang_${Date.now()}@roomzero.test`;
  let browser;
  try {
    await waitForHttp(`http://127.0.0.1:${API_PORT}/health`, 60000);
    await waitForHttp(BASE_URL, 60000);
    await fs.mkdir(OUT_DIR, { recursive: true });

    browser = await chromium.launch();
    const context = await browser.newContext({ viewport: { width: 360, height: 800 } });
    const page = await context.newPage();

    await page.goto(`${BASE_URL}/register`, { waitUntil: 'domcontentloaded' });
    await page.fill('input[type="text"]', 'R7 Lang Test');
    await page.fill('input[type="email"]', testEmail);
    await page.fill('input[type="password"]', 'Languages!2026');
    await page.click('button[type="submit"]');
    await page.waitForURL(`${BASE_URL}/`, { timeout: 15000 });

    // 1. Go to Languages -> Igbo tab check (overflow sheet + Unverified labels)
    await page.goto(`${BASE_URL}/languages`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid="languages-page"]', { timeout: 15000 });
    await page.waitForSelector('[data-testid="ig-tabs-more-btn"]', { timeout: 10000 });
    await page.screenshot({ path: path.join(OUT_DIR, 'r7_lang_igbo_360.png') });

    // 2. Switch to French -> Dictation
    await page.click('[data-testid="lang-tab-fr"]');
    await page.waitForSelector('[data-testid="fr-tabs-more-btn"]', { timeout: 10000 });
    await page.click('[data-testid="fr-mode-dictation"]');
    await page.waitForSelector('[data-testid="fr-dictation-audio-row"]', { timeout: 15000 });

    const frMetrics = await page.evaluate(() => {
      const audioRow = document.querySelector('[data-testid="fr-dictation-audio-row"]');
      const buttons = audioRow ? Array.from(audioRow.querySelectorAll('button')) : [];
      const rects = buttons.map((b) => b.getBoundingClientRect().toJSON());
      const sameRow = rects.length === 3 && Math.abs(rects[0].y - rects[1].y) < 4 && Math.abs(rects[1].y - rects[2].y) < 4;
      const textarea = document.querySelector('[data-testid="fr-dictation-textarea"]');
      return {
        overflow: document.documentElement.scrollWidth > window.innerWidth,
        sameRow,
        btnHeights: rects.map((r) => r.height),
        autoCorrect: textarea?.getAttribute('autocorrect'),
        autoCap: textarea?.getAttribute('autocapitalize'),
        spellcheck: textarea?.getAttribute('spellcheck'),
      };
    });
    if (frMetrics.overflow) throw new Error('Horizontal overflow at 360px on French Dictation');
    if (!frMetrics.sameRow) throw new Error(`Audio buttons stacked vertically on 360px: ${JSON.stringify(frMetrics)}`);
    if (frMetrics.autoCorrect !== 'off' || frMetrics.autoCap !== 'none' || frMetrics.spellcheck !== 'false') {
      throw new Error(`Dictation textarea attributes incorrect: ${JSON.stringify(frMetrics)}`);
    }

    // Focus textarea & tap an accent button to confirm accent inserts cleanly
    await page.click('[data-testid="fr-dictation-textarea"]');
    await page.click('[data-testid="fr-accent-sticky-bar"] button:has-text("é")');
    const valAfterAccent = await page.inputValue('[data-testid="fr-dictation-textarea"]');
    if (!valAfterAccent.includes('é')) throw new Error(`Accent insert failed, value: ${valAfterAccent}`);
    await page.screenshot({ path: path.join(OUT_DIR, 'r7_lang_fr_dictation_360.png') });

    // 3. Desktop 1280x800 check
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(OUT_DIR, 'r7_lang_desktop_1280.png') });

    console.log('Phase R7 Languages verification PASSED.');
  } finally {
    if (browser) await browser.close().catch(() => {});
    killTree(clientProc);
    killTree(serverProc);
    if (process.env.MONGODB_URI) {
      try {
        await mongoose.connect(process.env.MONGODB_URI);
        const u = await mongoose.connection.db.collection('users').findOne({ email: testEmail });
        if (u) {
          await mongoose.connection.db.collection('languageprogresses').deleteMany({ userId: u._id });
          await mongoose.connection.db.collection('progressevents').deleteMany({ userId: u._id });
          await mongoose.connection.db.collection('users').deleteOne({ _id: u._id });
        }
      } catch {
        // non-fatal
      } finally {
        await mongoose.disconnect().catch(() => {});
      }
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
