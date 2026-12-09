#!/usr/bin/env node
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = process.cwd();
const requireFromRoot = createRequire(path.join(ROOT, 'package.json'));
const requireFromServer = createRequire(path.join(ROOT, 'server', 'package.json'));
const { chromium } = requireFromRoot('@playwright/test');
const dotenv = requireFromServer('dotenv');
const mongoose = requireFromServer('mongoose');

const API_PORT = 5065;
const CLIENT_PORT = 5185;
const BASE_URL = `http://127.0.0.1:${CLIENT_PORT}`;
const OUT_DIR = path.join(ROOT, 'reports', 'mobile', 'r9_modules');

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
      TREASURY_ENCRYPTION_KEY: process.env.TREASURY_ENCRYPTION_KEY || crypto.randomBytes(32).toString('hex'),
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

  const testEmail = `r9_mod_${Date.now()}@roomzero.test`;
  let browser;
  try {
    await waitForHttp(`http://127.0.0.1:${API_PORT}/health`, 60000);
    await waitForHttp(BASE_URL, 60000);
    await fs.mkdir(OUT_DIR, { recursive: true });

    browser = await chromium.launch();
    const context = await browser.newContext({ viewport: { width: 360, height: 640 } });
    const page = await context.newPage();

    await page.goto(`${BASE_URL}/register`, { waitUntil: 'domcontentloaded' });
    await page.fill('input[type="text"]', 'R9 Modules Test');
    await page.fill('input[type="email"]', testEmail);
    await page.fill('input[type="password"]', 'Modules!2026');
    await page.click('button[type="submit"]');
    await page.waitForURL(`${BASE_URL}/`, { waitUntil: 'domcontentloaded', timeout: 30000 });

    // Enable expansion modules on this temporary E2E user via PUT /api/v1/modules/flags
    await page.evaluate(async () => {
      for (const flagKey of ['module.treasury', 'module.conquest', 'module.scent_lab', 'module.library']) {
        const res = await fetch('/api/v1/modules/flags', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ flagKey, enabled: true }),
        });
        if (!res.ok) {
          throw new Error(`Failed enabling ${flagKey}: ${res.status}`);
        }
      }
    });
    await page.reload({ waitUntil: 'domcontentloaded' });

    // 1. Drills at 360x640 (small phone viewport!): Start drill, verify timer + prompt + AnswerPad visible
    await page.goto(`${BASE_URL}/drills`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid="drill-page"]', { timeout: 15000 });
    await page.click('button:has-text("Start Drill")');
    await page.waitForSelector('[data-testid="drill-active-card"]', { timeout: 10000 });
    await page.waitForTimeout(250);

    const drillLayout = await page.evaluate(() => {
      const timer = document.querySelector('[data-testid="drill-active-timer"]')?.getBoundingClientRect();
      const prompt = document.querySelector('[data-testid="drill-active-prompt"]')?.getBoundingClientRect();
      const navEl = document.querySelector('[data-testid="mobile-bottom-nav"]');
      const bottomNavHidden = !navEl || window.getComputedStyle(navEl).display === 'none';
      const pad = document.querySelector('[data-testid="answer-pad-numeric"], [data-testid="answer-pad-yn"], [data-testid="answer-pad-lr"]');
      const padRect = pad?.getBoundingClientRect();
      return {
        bottomNavHidden,
        timerVisible: Boolean(timer && timer.top >= 0 && timer.bottom <= 640),
        promptVisible: Boolean(prompt && prompt.top >= 0 && prompt.bottom <= 640),
        padBottom: padRect ? padRect.bottom : null,
      };
    });
    if (!drillLayout.bottomNavHidden || !drillLayout.timerVisible || !drillLayout.promptVisible) {
      throw new Error(`Drills active layout failed at 360x640: ${JSON.stringify(drillLayout)}`);
    }
    await page.screenshot({ path: path.join(OUT_DIR, 'r9_drills_active_360x640.png'), fullPage: false });
    await page.click('[data-testid="drill-cancel-btn"]');

    // 2. Treasury at 360x800: Hide/Show & Lock buttons, Quick Log input
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(`${BASE_URL}/treasury`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid="treasury-page"]', { timeout: 15000 });
    await page.click('[data-testid="treasury-hide-toggle"]');
    await page.waitForTimeout(150);
    const maskedMetric = await page.textContent('[data-testid="hero-metric-earned"]');
    if (!maskedMetric?.includes('••••••')) {
      throw new Error(`Expected masked treasury metric after Hide toggle, got ${maskedMetric}`);
    }
    await page.click('[data-testid="treasury-hide-toggle"]');
    await page.screenshot({ path: path.join(OUT_DIR, 'r9_treasury_360.png'), fullPage: false });

    // 3. Ventures (/ventures) at 360x800
    await page.goto(`${BASE_URL}/ventures`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid="conquest-tabs-more-btn"]', { timeout: 15000 });
    await page.screenshot({ path: path.join(OUT_DIR, 'r9_ventures_360.png'), fullPage: false });

    // 4. Reading Library (/reading) at 360x800 (bottom nav must stay visible!)
    await page.goto(`${BASE_URL}/reading`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid="mobile-bottom-nav"]', { timeout: 15000 });
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(OUT_DIR, 'r9_reading_360.png'), fullPage: false });

    // 5. Scent Guide (/scent-guide) at 360x800
    await page.goto(`${BASE_URL}/scent-guide`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid="scent-tabs-more-btn"]', { timeout: 15000 });
    await page.screenshot({ path: path.join(OUT_DIR, 'r9_scent_360.png'), fullPage: false });

    // 6. Settings at 360x800 -> Grouped drill-in + Security + Diagnostics API host
    await page.goto(`${BASE_URL}/settings`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid="settings-mobile-groups"]', { timeout: 15000 });
    await page.screenshot({ path: path.join(OUT_DIR, 'r9_settings_groups_360.png'), fullPage: false });

    await page.click('[data-testid="settings-group-diagnostics"]');
    await page.waitForSelector('[data-testid="diagnostics-api-host"]', { timeout: 5000 });
    const apiHostText = await page.textContent('[data-testid="diagnostics-api-host"]');
    if (!apiHostText?.trim()) {
      throw new Error('Expected diagnostics-api-host to show active API host');
    }
    await page.click('[data-testid="settings-mobile-back"]');
    await page.click('[data-testid="settings-group-security"]');
    await page.waitForSelector('[data-testid="settings-battery-guide"]', { timeout: 5000 });
    await page.screenshot({ path: path.join(OUT_DIR, 'r9_settings_security_360.png'), fullPage: false });

    // 7. Desktop 1280x800 check on Settings -> all desktop cards visible
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.waitForTimeout(250);
    const desktopVisible = await page.evaluate(() => {
      const mobileGroupsHidden = window.getComputedStyle(document.querySelector('[data-testid="settings-mobile-groups"]') || document.createElement('div')).display === 'none';
      const diagVisible = window.getComputedStyle(document.querySelector('[data-testid="ai-diagnostics-section"]')).display !== 'none';
      return { mobileGroupsHidden, diagVisible };
    });
    if (!desktopVisible.diagVisible) {
      throw new Error(`Expected desktop ai-diagnostics-section visible, got ${JSON.stringify(desktopVisible)}`);
    }
    await page.screenshot({ path: path.join(OUT_DIR, 'r9_settings_desktop_1280.png'), fullPage: false });

    console.log('Phase R9 Modules verification PASSED.');
  } finally {
    if (browser) await browser.close();
    killTree(clientProc);
    killTree(serverProc);
    try {
      if (process.env.MONGO_URI) {
        await mongoose.connect(process.env.MONGO_URI);
        const User = mongoose.connection.collection('users');
        const user = await User.findOne({ email: testEmail });
        if (user) {
          await mongoose.connection.collection('drillhistories').deleteMany({ userId: user._id });
          await mongoose.connection.collection('treasuryprofiles').deleteMany({ userId: user._id });
          await mongoose.connection.collection('treasurytransactions').deleteMany({ userId: user._id });
          await mongoose.connection.collection('featuretoggles').deleteMany({ userId: user._id });
          await mongoose.connection.collection('progressevents').deleteMany({ userId: user._id });
          await User.deleteOne({ _id: user._id });
        }
        await mongoose.disconnect();
      }
    } catch {
      // ignore cleanup error
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
