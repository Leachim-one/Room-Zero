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

const API_PORT = 5064;
const CLIENT_PORT = 5184;
const BASE_URL = `http://127.0.0.1:${CLIENT_PORT}`;
const OUT_DIR = path.join(ROOT, 'reports', 'mobile', 'r8_calendar');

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

  const testEmail = `r8_cal_${Date.now()}@roomzero.test`;
  let browser;
  try {
    await waitForHttp(`http://127.0.0.1:${API_PORT}/health`, 60000);
    await waitForHttp(BASE_URL, 60000);
    await fs.mkdir(OUT_DIR, { recursive: true });

    browser = await chromium.launch();
    const context = await browser.newContext({ viewport: { width: 360, height: 800 } });
    const page = await context.newPage();

    await page.goto(`${BASE_URL}/register`, { waitUntil: 'domcontentloaded' });
    await page.fill('input[type="text"]', 'R8 Calendar Test');
    await page.fill('input[type="email"]', testEmail);
    await page.fill('input[type="password"]', 'Calendar!2026');
    await page.click('button[type="submit"]');
    await page.waitForURL(`${BASE_URL}/`, { timeout: 15000 });

    await page.goto(`${BASE_URL}/calendar`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid="calendar-page"]', { timeout: 15000 });
    await page.waitForSelector('[data-testid="calendar-filter-strip"]', { timeout: 10000 });
    await page.waitForSelector('[data-testid^="calendar-day-20"]', { timeout: 15000 });

    // 1. Verify filter strip is horizontally scrollable (single nowrap row on 360px phone)
    const stripInfo = await page.evaluate(() => {
      const el = document.querySelector('[data-testid="calendar-filter-strip"]');
      const style = window.getComputedStyle(el);
      return {
        flexWrap: style.flexWrap,
        overflowX: style.overflowX,
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
        desktopDrawerVisible: window.getComputedStyle(document.querySelector('[data-testid="calendar-day-drawer"]')).display !== 'none',
      };
    });
    if (stripInfo.flexWrap !== 'nowrap') {
      throw new Error(`Expected filter strip flexWrap nowrap on 360px, got ${stripInfo.flexWrap}`);
    }
    if (stripInfo.desktopDrawerVisible) {
      throw new Error('Expected desktop calendar-day-drawer to be hidden on 360px phone');
    }

    // 2. Verify month day cell touch height >= 44px
    const cellRect = await page.evaluate(() => {
      const btn = document.querySelector('[data-testid^="calendar-day-20"]');
      if (!btn) return null;
      const r = btn.getBoundingClientRect();
      return { height: r.height, width: r.width };
    });
    if (!cellRect || cellRect.height < 44) {
      throw new Error(`Expected calendar day cell height >= 44px, got ${JSON.stringify(cellRect)}`);
    }

    await page.screenshot({ path: path.join(OUT_DIR, 'r8_calendar_month_360.png'), fullPage: false });

    // 3. Tap a day cell -> verifies mobile BottomSheet Day Detail opens
    await page.click('[data-testid^="calendar-day-20"]');
    await page.waitForSelector('[data-testid="calendar-day-sheet"]', { timeout: 5000 });
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(OUT_DIR, 'r8_calendar_day_sheet_360.png'), fullPage: false });

    // Close day sheet via close button
    await page.click('[data-testid="calendar-day-sheet"] button[aria-label="Close sheet"]');
    await page.waitForTimeout(200);

    // 4. Open Add Event modal -> verify BottomSheet presentation, create event, then test Delete confirmation sheet
    await page.click('[data-testid="calendar-add-event-btn"]');
    await page.waitForSelector('[data-testid="calendar-event-modal"]', { timeout: 5000 });
    const titleInput = page.locator('[data-testid="calendar-event-modal"] input[type="text"]').first();
    await titleInput.fill('R8 Verification Deadline');
    await page.click('[data-testid="calendar-event-modal"] button[type="submit"]');
    await page.waitForSelector('[data-testid="calendar-event-modal"]', { state: 'detached', timeout: 10000 });

    // Locate newly created event Delete button and trigger confirmation sheet
    const delBtn = page.locator('[data-testid^="calendar-event-item-"] button[aria-label="Delete event"]').first();
    await delBtn.scrollIntoViewIfNeeded();
    await delBtn.click();
    await page.waitForSelector('[data-testid="calendar-delete-confirm-sheet"]', { timeout: 5000 });
    await page.click('[data-testid="calendar-delete-confirm-btn"]');
    await page.waitForSelector('[data-testid="calendar-delete-confirm-sheet"]', { state: 'detached', timeout: 10000 });

    // 5. Open Observances modal briefly
    await page.click('[data-testid="calendar-observances-btn"]');
    await page.waitForSelector('[data-testid="calendar-observances-modal"]', { timeout: 5000 });
    await page.click('[data-testid="calendar-observances-modal"] button[aria-label="Close observances modal"]');

    // 6. Switch to Week and Year views
    await page.click('[data-testid="calendar-view-week"]');
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(OUT_DIR, 'r8_calendar_week_360.png'), fullPage: false });

    await page.click('[data-testid="calendar-view-year"]');
    await page.waitForSelector('[data-testid="calendar-year-heatmap"]', { timeout: 5000 });
    await page.screenshot({ path: path.join(OUT_DIR, 'r8_calendar_year_360.png'), fullPage: false });

    // 7. Desktop 1280x800 check
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.click('[data-testid="calendar-view-month"]');
    await page.waitForTimeout(300);
    const desktopCheck = await page.evaluate(() => {
      const strip = document.querySelector('[data-testid="calendar-filter-strip"]');
      const drawer = document.querySelector('[data-testid="calendar-day-drawer"]');
      return {
        flexWrap: window.getComputedStyle(strip).flexWrap,
        drawerVisible: window.getComputedStyle(drawer).display !== 'none',
      };
    });
    if (desktopCheck.flexWrap !== 'wrap' || !desktopCheck.drawerVisible) {
      throw new Error(`Desktop calendar layout drifted: ${JSON.stringify(desktopCheck)}`);
    }
    await page.screenshot({ path: path.join(OUT_DIR, 'r8_calendar_desktop_1280.png'), fullPage: false });

    console.log('Phase R8 Calendar verification PASSED.');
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
          await mongoose.connection.collection('scheduledevents').deleteMany({ userId: user._id });
          await mongoose.connection.collection('calendarsubscriptions').deleteMany({ userId: user._id });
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
