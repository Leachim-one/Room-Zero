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

const API_PORT = 5055;
const CLIENT_PORT = 5175;
const BASE_URL = `http://127.0.0.1:${CLIENT_PORT}`;
const API_HEALTH_URL = `http://127.0.0.1:${API_PORT}/health`;
const OUT_DIR = path.join(ROOT, 'reports', 'mobile', 'baseline_web');

const PHONE_ROUTES = [
  { name: 'dashboard', url: '/' },
  { name: 'cs_mentor', url: '/cs' },
  { name: 'cs_roadmap', url: '/cs?view=roadmap' },
  { name: 'cs_opportunities', url: '/cs?view=opportunities' },
  { name: 'languages', url: '/languages' },
  { name: 'bodyweight', url: '/bodyweight' },
  { name: 'bodyweight_catalogue', url: '/bodyweight/catalogue' },
  { name: 'bodyweight_cardio', url: '/bodyweight/cardio' },
  { name: 'bodyweight_progress', url: '/bodyweight/progress' },
  { name: 'bodyweight_profile', url: '/bodyweight/profile' },
  { name: 'chess', url: '/chess' },
  { name: 'calendar', url: '/calendar' },
  { name: 'drills', url: '/drills' },
  { name: 'treasury', url: '/treasury' },
  { name: 'ventures', url: '/ventures' },
  { name: 'reading', url: '/reading' },
  { name: 'scent_guide', url: '/scent-guide' },
  { name: 'settings', url: '/settings' },
];

const DESKTOP_1280_ROUTES = [
  { name: 'dashboard', url: '/' },
  { name: 'cs_mentor', url: '/cs' },
  { name: 'languages', url: '/languages' },
  { name: 'bodyweight', url: '/bodyweight' },
  { name: 'chess', url: '/chess' },
  { name: 'calendar', url: '/calendar' },
  { name: 'drills', url: '/drills' },
  { name: 'treasury', url: '/treasury' },
  { name: 'ventures', url: '/ventures' },
  { name: 'reading', url: '/reading' },
  { name: 'scent_guide', url: '/scent-guide' },
  { name: 'settings', url: '/settings' },
];

const DESKTOP_1440_ROUTES = [
  { name: 'dashboard', url: '/' },
  { name: 'bodyweight', url: '/bodyweight' },
  { name: 'chess', url: '/chess' },
  { name: 'calendar', url: '/calendar' },
  { name: 'treasury', url: '/treasury' },
  { name: 'settings', url: '/settings' },
];

async function waitForHttp(url, timeoutMs = 45000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 500));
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

  const testEmail = `r0_baseline_${Date.now()}@roomzero.test`;
  const testPassword = 'BaselinePass!2026';

  let browser;
  try {
    await waitForHttp(API_HEALTH_URL, 45000);
    await waitForHttp(BASE_URL, 45000);

    await Promise.all([
      fs.mkdir(path.join(OUT_DIR, 'phone_390x844'), { recursive: true }),
      fs.mkdir(path.join(OUT_DIR, 'desktop_1280x800'), { recursive: true }),
      fs.mkdir(path.join(OUT_DIR, 'desktop_1440x900'), { recursive: true }),
    ]);

    browser = await chromium.launch();
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      colorScheme: 'dark',
    });
    const page = await context.newPage();

    // Register isolated test user in browser context so cookie persists
    await page.goto(`${BASE_URL}/register`, { waitUntil: 'networkidle' });
    await page.evaluate(() => localStorage.setItem('theme', 'dark'));
    await page.fill('input[type="text"]', 'R0 Baseline');
    await page.fill('input[type="email"]', testEmail);
    await page.fill('input[type="password"]', testPassword);
    await page.click('button[type="submit"]');
    await page.waitForURL(`${BASE_URL}/`, { timeout: 15000 });

    // Enable all expansion modules for complete baseline capture
    await page.evaluate(async () => {
      await fetch('/api/v1/modules/flags', {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          flags: {
            conquest: true,
            library: true,
            scent_lab: true,
            treasury: true,
            igbo_studio: true,
          },
        }),
      });
    });

    const captureSet = async (viewport, folder, routes) => {
      await page.setViewportSize(viewport);
      for (const item of routes) {
        await page.goto(`${BASE_URL}${item.url}`, { waitUntil: 'networkidle', timeout: 25000 }).catch(() => {});
        await page
          .waitForFunction(
            () => document.querySelectorAll('.animate-pulse').length === 0,
            { timeout: 10000 }
          )
          .catch(() => {});
        await page.waitForTimeout(500);
        await page.screenshot({
          path: path.join(OUT_DIR, folder, `${item.name}.png`),
          fullPage: false,
        });
      }
    };

    await captureSet({ width: 390, height: 844 }, 'phone_390x844', PHONE_ROUTES);
    await captureSet({ width: 1280, height: 800 }, 'desktop_1280x800', DESKTOP_1280_ROUTES);
    await captureSet({ width: 1440, height: 900 }, 'desktop_1440x900', DESKTOP_1440_ROUTES);

    console.log(
      `Captured ${PHONE_ROUTES.length} phone_390x844 + ${DESKTOP_1280_ROUTES.length} desktop_1280x800 + ${DESKTOP_1440_ROUTES.length} desktop_1440x900 baseline PNGs.`
    );
  } finally {
    if (browser) await browser.close().catch(() => {});
    killTree(clientProc);
    killTree(serverProc);

    if (process.env.MONGODB_URI) {
      try {
        await mongoose.connect(process.env.MONGODB_URI);
        await mongoose.connection.db.collection('users').deleteOne({ email: testEmail });
      } catch {
        // non-fatal cleanup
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
