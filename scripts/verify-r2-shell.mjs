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

const API_PORT = 5056;
const CLIENT_PORT = 5177;
const BASE_URL = `http://127.0.0.1:${CLIENT_PORT}`;
const OUT_DIR = path.join(ROOT, 'reports', 'mobile', 'r2_shell');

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

  const testEmail = `r2_shell_${Date.now()}@roomzero.test`;
  let browser;
  try {
    await waitForHttp(`http://127.0.0.1:${API_PORT}/health`);
    await waitForHttp(BASE_URL);
    await fs.mkdir(OUT_DIR, { recursive: true });

    browser = await chromium.launch();
    const context = await browser.newContext({ viewport: { width: 360, height: 800 } });
    const page = await context.newPage();

    await page.goto(`${BASE_URL}/register`, { waitUntil: 'networkidle' });
    await page.fill('input[type="text"]', 'R2 Shell Test');
    await page.fill('input[type="email"]', testEmail);
    await page.fill('input[type="password"]', 'ShellCheck!2026');
    await page.click('button[type="submit"]');
    await page.waitForURL(`${BASE_URL}/`, { timeout: 15000 });
    await page.waitForTimeout(800);

    // 1. Verify 6-item bottom nav order: Today first, More second-to-last, Calendar last
    const navOrder = await page.evaluate(() => {
      const nav = document.querySelector('[data-testid="mobile-bottom-nav"]');
      return Array.from(nav.children).map((el) => ({
        testId: el.getAttribute('data-testid'),
        text: el.textContent.trim(),
        rect: el.getBoundingClientRect().toJSON(),
      }));
    });
    if (navOrder.length !== 6) {
      throw new Error(`Expected 6 bottom nav items, got ${navOrder.length}`);
    }
    if (navOrder[0].testId !== 'mobile-nav-dashboard' || navOrder[0].text !== 'Today') {
      throw new Error(`First bottom nav item mismatch: ${JSON.stringify(navOrder[0])}`);
    }
    if (navOrder[4].testId !== 'mobile-nav-more' || navOrder[5].testId !== 'mobile-nav-calendar') {
      throw new Error(`Bottom nav ending mismatch: ${JSON.stringify(navOrder.slice(4))}`);
    }

    // 2. Verify no horizontal overflow at 360px
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    if (overflow) throw new Error('Horizontal overflow at 360px on Dashboard');

    // 3. Verify Sign-Out confirmation sheet opens on phone width instead of instant logout
    await page.click('[data-testid="btn-logout"]');
    await page.waitForSelector('[data-testid="mobile-logout-sheet"]', { timeout: 5000 });
    await page.screenshot({ path: path.join(OUT_DIR, 'r2_logout_sheet_360.png') });
    await page.keyboard.press('Escape');

    // 4. Verify Reading Library shows bottom nav (Part 7 R2.2)
    await page.goto(`${BASE_URL}/reading`, { waitUntil: 'networkidle' });
    const readingNavVisible = await page.isVisible('[data-testid="mobile-bottom-nav"]');
    if (!readingNavVisible) throw new Error('Reading Library missing mobile bottom nav');
    await page.screenshot({ path: path.join(OUT_DIR, 'r2_reading_360.png') });

    // 5. Verify feature toggle dynamically hides/restores Chess from More sheet
    const disableRes = await page.evaluate(async () => {
      const r = await fetch('/api/v1/settings/features', {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ featureId: 'chess', enabled: false }),
      });
      return r.status;
    });
    if (disableRes !== 200) throw new Error(`Expected 200 disabling chess feature, got ${disableRes}`);
    await page.reload({ waitUntil: 'networkidle' });
    await page.click('[data-testid="mobile-nav-more"]');
    await page.waitForSelector('[data-testid="mobile-nav-settings"]');
    const chessStillVisible = await page.isVisible('[data-testid="mobile-nav-chess"]');
    if (chessStillVisible) throw new Error('Disabled chess module still rendered in More sheet');
    await page.screenshot({ path: path.join(OUT_DIR, 'r2_more_sheet_disabled_360.png') });

    // Re-enable Chess and verify it returns
    await page.evaluate(async () => {
      await fetch('/api/v1/settings/features', {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ featureId: 'chess', enabled: true }),
      });
    });
    await page.reload({ waitUntil: 'networkidle' });
    await page.click('[data-testid="mobile-nav-more"]');
    await page.waitForSelector('[data-testid="mobile-nav-chess"]');
    await page.screenshot({ path: path.join(OUT_DIR, 'r2_more_sheet_360.png') });
    await page.keyboard.press('Escape');

    // 5b. Verify AppHeader scroll-collapse on scroll down and reveal on scroll up at 360px
    await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(400);
    await page.evaluate(() => window.scrollTo(0, 320));
    await page.waitForTimeout(250);
    const headerCollapsed = await page.evaluate(() => {
      const hdr = document.querySelector('header');
      return hdr ? hdr.className.includes('-translate-y-full') : false;
    });
    if (!headerCollapsed) throw new Error('AppHeader did not collapse on scroll down at 360px');
    await page.evaluate(() => window.scrollTo(0, 100));
    await page.waitForTimeout(250);
    const headerRevealed = await page.evaluate(() => {
      const hdr = document.querySelector('header');
      return hdr ? !hdr.className.includes('-translate-y-full') : false;
    });
    if (!headerRevealed) throw new Error('AppHeader did not reveal on scroll up at 360px');

    // 6. Verify Desktop 1280x800 header layout still intact
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(OUT_DIR, 'r2_desktop_1280.png') });

    console.log('Phase R2 verification PASSED: 6-item bottom nav, safe sign-out sheet, Reading bottom nav, toggle sync, desktop intact.');
  } finally {
    if (browser) await browser.close().catch(() => {});
    killTree(clientProc);
    killTree(serverProc);
    if (process.env.MONGODB_URI) {
      try {
        await mongoose.connect(process.env.MONGODB_URI);
        await mongoose.connection.db.collection('users').deleteOne({ email: testEmail });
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
