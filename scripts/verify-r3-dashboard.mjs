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

const API_PORT = 5057;
const CLIENT_PORT = 5178;
const BASE_URL = `http://127.0.0.1:${CLIENT_PORT}`;
const OUT_DIR = path.join(ROOT, 'reports', 'mobile', 'r3_dashboard');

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

  const testEmail = `r3_dash_${Date.now()}@roomzero.test`;
  let browser;
  try {
    await waitForHttp(`http://127.0.0.1:${API_PORT}/health`);
    await waitForHttp(BASE_URL);
    await fs.mkdir(OUT_DIR, { recursive: true });

    browser = await chromium.launch();
    const context = await browser.newContext({ viewport: { width: 360, height: 800 } });
    const page = await context.newPage();

    await page.goto(`${BASE_URL}/register`, { waitUntil: 'networkidle' });
    await page.fill('input[type="text"]', 'R3 Dash Test');
    await page.fill('input[type="email"]', testEmail);
    await page.fill('input[type="password"]', 'DashCheck!2026');
    await page.click('button[type="submit"]');
    await page.waitForURL(`${BASE_URL}/`, { timeout: 15000 });
    await page.waitForSelector('[data-testid="dashboard-page"]', { timeout: 15000 });

    // Seed an upcoming event within 72h with a long title to verify non-truncating wrap
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const seedStatus = await page.evaluate(async (date) => {
      const r = await fetch('/api/v1/calendar/events', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'Mommy JAMES (Aunty Esther) Celebration Reminder',
          date,
          time: '14:00',
          category: 'birthday',
        }),
      });
      return r.status;
    }, tomorrow);
    if (seedStatus !== 201 && seedStatus !== 200) {
      throw new Error(`Expected 201/200 seeding calendar event, got ${seedStatus}`);
    }

    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('[data-testid="crucible-breakdown-toggle"]', { timeout: 10000 });
    await page.waitForSelector('[data-testid="dashboard-upcoming-event"]', { timeout: 10000 });

    // 1. Sticky bar visible on phone, zero horizontal overflow, hero buttons >= 48px
    const phoneMetrics = await page.evaluate(() => {
      const sticky = document.querySelector('[data-testid="dashboard-sticky-bar"]');
      const mentorBtn = document.querySelector('[data-testid="dashboard-open-mentor-btn"]');
      const bars = document.querySelector('[data-testid="crucible-module-bars"]');
      const eventSpan = document.querySelector('[data-testid="dashboard-upcoming-event"] span');
      return {
        stickyVisible: sticky ? getComputedStyle(sticky).display !== 'none' : false,
        overflow: document.documentElement.scrollWidth > window.innerWidth,
        mentorHeight: mentorBtn ? mentorBtn.getBoundingClientRect().height : 0,
        barsDisplayInitially: bars ? getComputedStyle(bars).display : null,
        eventOverflow: eventSpan ? getComputedStyle(eventSpan).textOverflow : null,
        eventText: eventSpan ? eventSpan.textContent : '',
      };
    });
    if (!phoneMetrics.stickyVisible) throw new Error('Phone sticky status bar not visible at 360px');
    if (phoneMetrics.overflow) throw new Error('Horizontal overflow at 360px on Dashboard');
    if (phoneMetrics.mentorHeight < 48) throw new Error(`Hero button height < 48px: ${phoneMetrics.mentorHeight}`);
    if (phoneMetrics.barsDisplayInitially !== 'none') throw new Error(`Breakdown should start collapsed on phone, got ${phoneMetrics.barsDisplayInitially}`);
    if (!phoneMetrics.eventText.includes('Mommy JAMES')) throw new Error('Seeded upcoming event not rendered');
    if (phoneMetrics.eventOverflow === 'ellipsis') throw new Error('Upcoming event title must wrap, not ellipsis-truncate');

    await page.screenshot({ path: path.join(OUT_DIR, 'r3_dash_360_collapsed.png') });

    // 2. Toggle Breakdown open and verify persistence across reload
    await page.click('[data-testid="crucible-breakdown-toggle"]');
    await page.waitForTimeout(200);
    const expandedAfterClick = await page.evaluate(() => {
      const bars = document.querySelector('[data-testid="crucible-module-bars"]');
      return bars ? getComputedStyle(bars).display : null;
    });
    if (expandedAfterClick === 'none') throw new Error('Breakdown did not expand on click');
    await page.screenshot({ path: path.join(OUT_DIR, 'r3_dash_360_expanded.png') });

    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('[data-testid="crucible-module-bars"]');
    const persisted = await page.evaluate(() => getComputedStyle(document.querySelector('[data-testid="crucible-module-bars"]')).display);
    if (persisted === 'none') throw new Error('Breakdown expanded state did not persist in localStorage');

    // 3. Phone 390x844 check
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(OUT_DIR, 'r3_dash_390.png') });

    // 4. Desktop 1280x800 regression check: sticky bar hidden, module bars visible
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.evaluate(() => localStorage.removeItem('rz_crucible_breakdown_open'));
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('[data-testid="crucible-module-bars"]');
    const desktopMetrics = await page.evaluate(() => {
      const sticky = document.querySelector('[data-testid="dashboard-sticky-bar"]');
      const bars = document.querySelector('[data-testid="crucible-module-bars"]');
      const toggle = document.querySelector('[data-testid="crucible-breakdown-toggle"]');
      return {
        stickyDisplay: sticky ? getComputedStyle(sticky).display : null,
        barsDisplay: bars ? getComputedStyle(bars).display : null,
        toggleDisplay: toggle ? getComputedStyle(toggle).display : null,
      };
    });
    if (desktopMetrics.stickyDisplay !== 'none') throw new Error(`Phone sticky bar visible on desktop: ${desktopMetrics.stickyDisplay}`);
    if (desktopMetrics.barsDisplay === 'none') throw new Error('Crucible module bars collapsed on desktop');
    await page.screenshot({ path: path.join(OUT_DIR, 'r3_dash_desktop_1280.png') });

    console.log('Phase R3 Dashboard verification PASSED.');
  } finally {
    if (browser) await browser.close().catch(() => {});
    killTree(clientProc);
    killTree(serverProc);
    if (process.env.MONGODB_URI) {
      try {
        await mongoose.connect(process.env.MONGODB_URI);
        const u = await mongoose.connection.db.collection('users').findOne({ email: testEmail });
        if (u) {
          await mongoose.connection.db.collection('calendarevents').deleteMany({ userId: u._id });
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
