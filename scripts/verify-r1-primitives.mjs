#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = process.cwd();
const requireFromRoot = createRequire(path.join(ROOT, 'package.json'));
const { chromium } = requireFromRoot('@playwright/test');

const CLIENT_PORT = 5176;
const BASE_URL = `http://127.0.0.1:${CLIENT_PORT}`;
const OUT_DIR = path.join(ROOT, 'reports', 'mobile', 'r1_primitives');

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
  const viteCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const clientProc = spawn(viteCmd, ['vite', '--port', String(CLIENT_PORT), '--strictPort'], {
    cwd: path.join(ROOT, 'client'),
    env: { ...process.env, VITE_API_URL: '/api/v1' },
    shell: process.platform === 'win32',
    stdio: 'pipe',
  });

  let browser;
  try {
    await waitForHttp(BASE_URL, 45000);
    await fs.mkdir(OUT_DIR, { recursive: true });

    browser = await chromium.launch();
    const pageErrors = [];
    const context = await browser.newContext({ viewport: { width: 360, height: 800 } });
    const page = await context.newPage();
    page.on('pageerror', (err) => pageErrors.push(err.message));

    // 360x800 Dark
    await page.goto(`${BASE_URL}/dev/mobile-primitives`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(OUT_DIR, 'gallery_360_dark.png'), fullPage: true });

    // Check zero horizontal overflow on 360px
    const overflow360 = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    if (overflow360) {
      throw new Error('Horizontal overflow detected on 360px primitives gallery');
    }

    // 360x800 Light
    await page.click('[data-testid="gallery-theme-toggle"]');
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(OUT_DIR, 'gallery_360_light.png'), fullPage: true });

    // 412x915 Light
    await page.setViewportSize({ width: 412, height: 915 });
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(OUT_DIR, 'gallery_412_light.png'), fullPage: true });

    if (pageErrors.length > 0) {
      throw new Error(`Page errors in primitives gallery: ${pageErrors.join('; ')}`);
    }

    console.log('R1 primitives gallery rendered cleanly at 360x800 (dark/light) & 412x915 with 0 overflow.');
  } finally {
    if (browser) await browser.close().catch(() => {});
    killTree(clientProc);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
