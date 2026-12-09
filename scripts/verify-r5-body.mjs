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

const API_PORT = 5059;
const CLIENT_PORT = 5180;
const BASE_URL = `http://127.0.0.1:${CLIENT_PORT}`;
const OUT_DIR = path.join(ROOT, 'reports', 'mobile', 'r5_body');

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

  const testEmail = `r5_body_${Date.now()}@roomzero.test`;
  let browser;
  try {
    await waitForHttp(`http://127.0.0.1:${API_PORT}/health`);
    await waitForHttp(BASE_URL);
    await fs.mkdir(OUT_DIR, { recursive: true });

    browser = await chromium.launch();
    const context = await browser.newContext({ viewport: { width: 360, height: 800 } });
    const page = await context.newPage();

    await page.goto(`${BASE_URL}/register`, { waitUntil: 'networkidle' });
    await page.fill('input[type="text"]', 'R5 Body Test');
    await page.fill('input[type="email"]', testEmail);
    await page.fill('input[type="password"]', 'BodyForge!2026');
    await page.click('button[type="submit"]');
    await page.waitForURL(`${BASE_URL}/`, { timeout: 15000 });

    // 1. Body Forge PRs & Volume (also shows 7-ladder bar non-compact)
    await page.goto(`${BASE_URL}/bodyweight/progress`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-testid="bodyforge-level-bar"]', { timeout: 15000 });
    await page.waitForSelector('[data-testid="strength-progression-trajectory-panel"]', { timeout: 10000 });
    const statsMetrics = await page.evaluate(() => {
      const bar = document.querySelector('[data-testid="bodyforge-level-bar"]');
      const spans = bar ? Array.from(bar.querySelectorAll('span')) : [];
      const ellipsized = spans.filter((s) => getComputedStyle(s).textOverflow === 'ellipsis').map((s) => s.textContent);
      return {
        overflow: document.documentElement.scrollWidth > window.innerWidth,
        ellipsized,
      };
    });
    if (statsMetrics.overflow) throw new Error('Horizontal overflow on Body Forge PRs & Volume at 360px');
    if (statsMetrics.ellipsized.length > 0) {
      throw new Error(`Ellipsized ladder/exercise text in BodyForgeLevelBar: ${JSON.stringify(statsMetrics.ellipsized)}`);
    }
    await page.screenshot({ path: path.join(OUT_DIR, 'r5_body_stats_360.png') });

    // 2. Body Forge Workout Chamber (Hands-Free + Manual InSessionLayout + 56px stepper)
    await page.goto(`${BASE_URL}/bodyweight/workout`, { waitUntil: 'networkidle' });
    await page.waitForSelector('button:has-text("Start Today\'s Session")', { timeout: 10000 });
    await page.click('button:has-text("Start Today\'s Session")');
    await page.waitForSelector('button:has-text("Switch to Manual Mode")', { timeout: 15000 });
    const handsFreeMetrics = await page.evaluate(() => {
      const bottomNav = document.querySelector('[data-testid="mobile-bottom-nav"]');
      return {
        inSessionClass: document.body.classList.contains('rz-in-session'),
        bottomNavDisplay: bottomNav ? getComputedStyle(bottomNav).display : 'none',
      };
    });
    if (!handsFreeMetrics.inSessionClass || handsFreeMetrics.bottomNavDisplay !== 'none') {
      throw new Error(`InSessionLayout did not hide bottom nav during Hands-Free mode: ${JSON.stringify(handsFreeMetrics)}`);
    }
    await page.screenshot({ path: path.join(OUT_DIR, 'r5_body_handsfree_360.png') });

    await page.click('button:has-text("Switch to Manual Mode")');
    await page.waitForSelector('[data-testid="chamber-reps-plus-btn"]', { timeout: 10000 });
    const chamberMetrics = await page.evaluate(() => {
      const plusBtn = document.querySelector('[data-testid="chamber-reps-plus-btn"]');
      const bottomNav = document.querySelector('[data-testid="mobile-bottom-nav"]');
      return {
        plusHeight: plusBtn ? plusBtn.getBoundingClientRect().height : 0,
        inSessionClass: document.body.classList.contains('rz-in-session'),
        bottomNavDisplay: bottomNav ? getComputedStyle(bottomNav).display : 'none',
      };
    });
    if (chamberMetrics.plusHeight < 56) throw new Error(`Reps +1 button < 56px: ${chamberMetrics.plusHeight}`);
    if (!chamberMetrics.inSessionClass || chamberMetrics.bottomNavDisplay !== 'none') {
      throw new Error(`InSessionLayout did not hide bottom nav during workout: ${JSON.stringify(chamberMetrics)}`);
    }
    await page.screenshot({ path: path.join(OUT_DIR, 'r5_body_chamber_insession_360.png') });

    // 3. Body Forge Cardio tab
    await page.goto(`${BASE_URL}/bodyweight/cardio`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid="cardio-shell-container"]', { timeout: 15000 });
    await page.waitForTimeout(1000);
    const cardioMetrics = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth > window.innerWidth,
      inSessionClass: document.body.classList.contains('rz-in-session'),
      hasSafetyCard: Boolean(document.querySelector('[data-testid="cardio-safety-card"]')),
    }));
    if (cardioMetrics.overflow) throw new Error('Horizontal overflow on Cardio at 360px');
    if (cardioMetrics.inSessionClass) throw new Error('rz-in-session leaked after leaving Workout Chamber');
    if (!cardioMetrics.hasSafetyCard) throw new Error('Road awareness safety card missing');
    await page.screenshot({ path: path.join(OUT_DIR, 'r5_body_cardio_360.png') });

    // 4. Desktop 1280x800 check
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`${BASE_URL}/bodyweight`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[aria-label="Body Forge Left Navigation Rail"]', { timeout: 10000 });
    await page.screenshot({ path: path.join(OUT_DIR, 'r5_body_desktop_1280.png') });

    console.log('Phase R5 Body Forge & Cardio verification PASSED.');
  } finally {
    if (browser) await browser.close().catch(() => {});
    killTree(clientProc);
    killTree(serverProc);
    if (process.env.MONGODB_URI) {
      try {
        await mongoose.connect(process.env.MONGODB_URI);
        const u = await mongoose.connection.db.collection('users').findOne({ email: testEmail });
        if (u) {
          await mongoose.connection.db.collection('bodyweightprofiles').deleteMany({ userId: u._id });
          await mongoose.connection.db.collection('bodyweightsessions').deleteMany({ userId: u._id });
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
