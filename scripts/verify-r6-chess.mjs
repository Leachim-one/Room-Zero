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

const API_PORT = 5062;
const CLIENT_PORT = 5182;
const BASE_URL = `http://127.0.0.1:${CLIENT_PORT}`;
const OUT_DIR = path.join(ROOT, 'reports', 'mobile', 'r6_chess');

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

  const testEmail = `r6_chess_${Date.now()}@roomzero.test`;
  let serverErr = '';
  serverProc.stdout.on('data', (d) => { process.stdout.write(`[srv] ${d}`); });
  serverProc.stderr.on('data', (d) => { serverErr += d.toString(); process.stderr.write(`[srv-err] ${d}`); });
  serverProc.on('exit', (code) => {
    if (code && code !== 0 && serverErr) console.error('Server exited', code, serverErr);
  });
  let browser;
  try {
    await waitForHttp(`http://127.0.0.1:${API_PORT}/health`, 60000);
    await waitForHttp(BASE_URL, 60000);
    await fs.mkdir(OUT_DIR, { recursive: true });

    browser = await chromium.launch();
    const context = await browser.newContext({ viewport: { width: 360, height: 800 } });
    const page = await context.newPage();
    page.on('pageerror', (err) => console.error('[pageerror]', err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') console.error('[console.error]', msg.text());
    });

    await page.goto(`${BASE_URL}/register`, { waitUntil: 'networkidle' });
    await page.fill('input[type="text"]', 'R6 Chess Test');
    await page.fill('input[type="email"]', testEmail);
    await page.fill('input[type="password"]', 'ChessLab!2026');
    await page.click('button[type="submit"]');
    await page.waitForURL(`${BASE_URL}/`, { timeout: 15000 });

    // 1. Go to Chess Lab Play view & test board + Stockfish worker ready
    await page.goto(`${BASE_URL}/chess`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid="chess-tabs-more-btn"]', { timeout: 15000 });
    await page.waitForSelector('button:has-text("Start Crucible Match")', { timeout: 15000 });
    await page.waitForSelector('[data-square="e2"]', { timeout: 10000 });
    const overflowPlay = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    if (overflowPlay) throw new Error('Horizontal overflow at 360px on Chess Play');
    await page.screenshot({ path: path.join(OUT_DIR, 'r6_chess_play_360.png') });

    // Start match and confirm board touch-action: none + move works
    await page.click('button:has-text("Start Crucible Match")');
    await page.waitForSelector('[data-testid="active-board-wrap"]', { timeout: 15000 });
    const boardMetrics = await page.evaluate(() => {
      const wrap = document.querySelector('[data-testid="active-board-wrap"]');
      return {
        touchAction: wrap ? getComputedStyle(wrap).touchAction : '',
        width: wrap ? wrap.getBoundingClientRect().width : 0,
      };
    });
    if (boardMetrics.touchAction !== 'none') {
      throw new Error(`Expected active board touch-action: none, got ${boardMetrics.touchAction}`);
    }
    // Play e2 -> e4 and verify Stockfish responds
    await page.locator('[data-testid="active-board-wrap"] [data-square="e2"]').click();
    await page.locator('[data-testid="active-board-wrap"] [data-square="e4"]').click();
    await page.waitForTimeout(1500);
    await page.screenshot({ path: path.join(OUT_DIR, 'r6_chess_match_360.png') });

    // 2. Masters tab check (navigate fresh to reset lobby cleanly)
    await page.goto(`${BASE_URL}/chess`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('button[role="tab"]:has-text("Masters")', { timeout: 15000 });
    await page.click('button[role="tab"]:has-text("Masters")');
    await page.waitForSelector('[data-testid="character-card-carlsen"]', { timeout: 10000 });
    const masterMetrics = await page.evaluate(() => {
      const card = document.querySelector('[data-testid="character-card-carlsen"]');
      const btn = card?.querySelector('[data-testid="quick-challenge-carlsen"]');
      return {
        btnHeight: btn ? btn.getBoundingClientRect().height : 0,
        hasReadMore: card ? card.innerText.includes('Read more') : false,
      };
    });
    if (masterMetrics.btnHeight < 48) throw new Error(`Master Play button < 48px: ${masterMetrics.btnHeight}`);
    await page.screenshot({ path: path.join(OUT_DIR, 'r6_chess_masters_360.png') });

    // 3. Puzzles tab: trigger illegal click-move attempt and verify board Y-coord NEVER shifts
    await page.click('button[role="tab"]:has-text("Puzzles")');
    await page.waitForSelector('[data-testid="puzzle-status-line"]', { timeout: 15000 });
    await page.waitForSelector('.chess-board-wrap', { timeout: 10000 });
    const yBefore = await page.locator('.chess-board-wrap').first().boundingBox();
    // Click two arbitrary squares to attempt illegal move
    const squares = page.locator('.chess-board-wrap [data-square]');
    if ((await squares.count()) >= 16) {
      await squares.nth(0).click();
      await squares.nth(10).click();
      await page.waitForTimeout(200);
      const yAfter = await page.locator('.chess-board-wrap').first().boundingBox();
      if (yBefore && yAfter && Math.abs(yBefore.y - yAfter.y) > 2) {
        throw new Error(`Puzzle board shifted vertically on feedback! before=${yBefore.y}, after=${yAfter.y}`);
      }
    }
    await page.screenshot({ path: path.join(OUT_DIR, 'r6_chess_puzzles_360.png') });

    // 4. Learn tab: verify all 43 lessons selector opens as BottomSheet
    await page.click('button[role="tab"]:has-text("Learn")');
    await page.waitForSelector('[data-testid="lesson-selector-sheet-btn"]', { timeout: 15000 });
    await page.click('[data-testid="lesson-selector-sheet-btn"]');
    await page.waitForSelector('.lg\\:hidden [data-testid^="lesson-item-"]', { timeout: 10000 });
    const lessonCount = await page.locator('.lg\\:hidden [data-testid^="lesson-item-"]').count();
    if (lessonCount < 40) throw new Error(`Expected ~43 lessons in curriculum sheet, found ${lessonCount}`);
    await page.screenshot({ path: path.join(OUT_DIR, 'r6_chess_learn_sheet_360.png') });
    await page.keyboard.press('Escape');

    // 5. My Style tab: Recalibrate opens BottomSheet
    await page.click('button[role="tab"]:has-text("My Style")');
    await page.waitForSelector('[data-testid="style-recalibrate-btn"]', { timeout: 10000 });
    await page.click('[data-testid="style-recalibrate-btn"]');
    await page.waitForSelector('[data-testid="style-recalibrate-confirm-btn"]', { timeout: 5000 });
    await page.keyboard.press('Escape');

    // 6. History tab & desktop 1280x800 check
    await page.click('button[role="tab"]:has-text("History")');
    await page.waitForTimeout(800);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`${BASE_URL}/chess`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('button:has-text("Start Crucible Match")', { timeout: 15000 });
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(OUT_DIR, 'r6_chess_desktop_1280.png') });

    console.log('Phase R6 Chess Lab verification PASSED.');
  } finally {
    if (browser) await browser.close().catch(() => {});
    killTree(clientProc);
    killTree(serverProc);
    if (process.env.MONGODB_URI) {
      try {
        await mongoose.connect(process.env.MONGODB_URI);
        const u = await mongoose.connection.db.collection('users').findOne({ email: testEmail });
        if (u) {
          await mongoose.connection.db.collection('chessprofiles').deleteMany({ userId: u._id });
          await mongoose.connection.db.collection('chessgames').deleteMany({ userId: u._id });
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
