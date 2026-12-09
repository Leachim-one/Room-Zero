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

const API_PORT = 5058;
const CLIENT_PORT = 5179;
const BASE_URL = `http://127.0.0.1:${CLIENT_PORT}`;
const OUT_DIR = path.join(ROOT, 'reports', 'mobile', 'r4_cs');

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

  const testEmail = `r4_cs_${Date.now()}@roomzero.test`;
  let browser;
  try {
    await waitForHttp(`http://127.0.0.1:${API_PORT}/health`);
    await waitForHttp(BASE_URL);
    await fs.mkdir(OUT_DIR, { recursive: true });

    browser = await chromium.launch();
    const context = await browser.newContext({ viewport: { width: 360, height: 800 } });
    const page = await context.newPage();

    await page.goto(`${BASE_URL}/register`, { waitUntil: 'networkidle' });
    await page.fill('input[type="text"]', 'R4 CS Test');
    await page.fill('input[type="email"]', testEmail);
    await page.fill('input[type="password"]', 'CsTrack!2026');
    await page.click('button[type="submit"]');
    await page.waitForURL(`${BASE_URL}/`, { timeout: 15000 });

    // 1. Go to /cs Mentor view on 360px
    await page.goto(`${BASE_URL}/cs`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-testid="cs-chat-composer"]', { timeout: 15000 });
    await page.waitForSelector('[data-testid="cs-tabs-overflow-btn"]', { timeout: 10000 });

    const mentorMetrics = await page.evaluate(() => {
      const sendBtn = document.querySelector('[data-testid="cs-chat-send"]');
      return {
        overflow: document.documentElement.scrollWidth > window.innerWidth,
        sendHeight: sendBtn ? sendBtn.getBoundingClientRect().height : 0,
      };
    });
    if (mentorMetrics.overflow) throw new Error('Horizontal overflow at 360px on CS Mentor');
    if (mentorMetrics.sendHeight < 48) throw new Error(`Send button height < 48px: ${mentorMetrics.sendHeight}`);
    await page.screenshot({ path: path.join(OUT_DIR, 'r4_cs_mentor_360.png') });

    // 2. Start 25m timer & verify global cross-route timer bar on Dashboard
    await page.click('[data-testid="cs-strip-start-timer"]');
    await page.waitForSelector('[data-testid="cs-strip-active-timer"]', { timeout: 10000 });
    await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-testid="global-cs-timer-bar"]', { timeout: 10000 });
    await page.screenshot({ path: path.join(OUT_DIR, 'r4_global_timer_bar_360.png') });

    await page.click('[data-testid="global-cs-timer-bar"] button');
    await page.waitForURL(`${BASE_URL}/cs`, { timeout: 10000 });
    await page.waitForSelector('[data-testid="cs-strip-active-timer"]', { timeout: 10000 });
    await page.click('[aria-label="Stop timer"]');
    await page.waitForSelector('[data-testid="cs-strip-start-timer"]', { timeout: 10000 });

    // 3. Roadmap view check
    await page.click('[data-testid="cs-nav-roadmap"]');
    await page.waitForSelector('[data-testid="cs-roadmap-view"]', { timeout: 10000 });
    const explainBtn = page.locator('[data-testid^="roadmap-explain-"]').first();
    await explainBtn.waitFor({ timeout: 10000 });
    const explainRect = await explainBtn.boundingBox();
    if (!explainRect || explainRect.height < 48 || explainRect.width < 200) {
      throw new Error(`Explain Simply button not full-width 48px on 360px: ${JSON.stringify(explainRect)}`);
    }
    await page.screenshot({ path: path.join(OUT_DIR, 'r4_cs_roadmap_360.png') });

    // 4. Opportunities view check
    await page.click('[data-testid="cs-nav-opportunities"]');
    await page.waitForSelector('[data-testid="opps-verify-url"]', { timeout: 10000 });
    const tabOverflow = await page.evaluate(() => {
      const btn = document.querySelector('[data-testid="cs-nav-opportunities"]');
      const nav = btn?.closest('nav');
      if (!btn || !nav) return true;
      const br = btn.getBoundingClientRect();
      const nr = nav.getBoundingClientRect();
      return br.right > nr.right + 1 || br.left < nr.left - 1;
    });
    if (tabOverflow) throw new Error('Active Opportunities tab clipped horizontally inside 360px tab strip');
    const oppsMetrics = await page.evaluate(() => {
      const urlInput = document.querySelector('[data-testid="opps-verify-url"]');
      const verifyBtn = document.querySelector('[data-testid="opps-verify-submit-btn"]');
      const cityLabel = document.querySelector('label[for="opps-city-select"]');
      const bodyText = document.body.innerText;
      return {
        overflow: document.documentElement.scrollWidth > window.innerWidth,
        inputMode: urlInput?.getAttribute('inputmode'),
        autoCap: urlInput?.getAttribute('autocapitalize'),
        verifyBtnRect: verifyBtn ? verifyBtn.getBoundingClientRect().toJSON() : null,
        hasCityLabel: Boolean(cityLabel),
        hasHeuristicCopy: bodyText.includes('Heuristic, Not Proof'),
      };
    });
    if (oppsMetrics.overflow) throw new Error('Horizontal overflow at 360px on CS Opportunities');
    if (oppsMetrics.inputMode !== 'url' || oppsMetrics.autoCap !== 'none') {
      throw new Error(`Unexpected URL input attributes: ${JSON.stringify(oppsMetrics)}`);
    }
    if (!oppsMetrics.hasCityLabel || !oppsMetrics.hasHeuristicCopy) {
      throw new Error(`Missing persistent label or Heuristic, Not Proof wording: ${JSON.stringify(oppsMetrics)}`);
    }
    if (!oppsMetrics.verifyBtnRect || oppsMetrics.verifyBtnRect.height < 48 || oppsMetrics.verifyBtnRect.width < 250) {
      throw new Error(`Verify button not full-width 48px on phone: ${JSON.stringify(oppsMetrics.verifyBtnRect)}`);
    }
    await page.screenshot({ path: path.join(OUT_DIR, 'r4_cs_opps_360.png') });

    // 5. Desktop 1280x800 check
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`${BASE_URL}/cs`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(600);
    const overflowHiddenOnDesktop = await page.isHidden('[data-testid="cs-tabs-overflow-btn"]');
    if (!overflowHiddenOnDesktop) throw new Error('Tab overflow button visible on desktop');
    await page.screenshot({ path: path.join(OUT_DIR, 'r4_cs_desktop_1280.png') });

    console.log('Phase R4 CS Track verification PASSED.');
  } finally {
    if (browser) await browser.close().catch(() => {});
    killTree(clientProc);
    killTree(serverProc);
    if (process.env.MONGODB_URI) {
      try {
        await mongoose.connect(process.env.MONGODB_URI);
        const u = await mongoose.connection.db.collection('users').findOne({ email: testEmail });
        if (u) {
          await mongoose.connection.db.collection('csmentorstates').deleteMany({ userId: u._id });
          await mongoose.connection.db.collection('csmentorthreads').deleteMany({ userId: u._id });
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
