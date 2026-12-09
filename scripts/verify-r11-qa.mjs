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

const API_PORT = 5066;
const CLIENT_PORT = 5186;
const BASE_URL = `http://127.0.0.1:${CLIENT_PORT}`;
const OUT_DIR = path.join(ROOT, 'reports', 'mobile', 'after');

const ROUTES = [
  { slug: 'dashboard', path: '/' },
  { slug: 'cs', path: '/cs' },
  { slug: 'languages', path: '/languages' },
  { slug: 'bodyweight', path: '/bodyweight' },
  { slug: 'chess', path: '/chess' },
  { slug: 'calendar', path: '/calendar' },
  { slug: 'drills', path: '/drills' },
  { slug: 'treasury', path: '/treasury' },
  { slug: 'ventures', path: '/ventures' },
  { slug: 'reading', path: '/reading' },
  { slug: 'scent', path: '/scent-guide' },
  { slug: 'settings', path: '/settings' },
];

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

async function scanBuiltDistForSecrets() {
  const distDir = path.join(ROOT, 'client', 'dist');
  const rules = [
    { name: 'Groq Key', rx: /\bgsk_[A-Za-z0-9]{20,}\b/g },
    { name: 'Google Key', rx: /\bAIza[0-9A-Za-z\-_]{30,}\b/g },
    { name: 'Telegram Bot Token', rx: /\b\d{8,11}:[A-Za-z0-9_-]{35}\b/g },
    { name: 'Private Key Block', rx: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g },
    {
      name: 'MongoDB SRV URI',
      rx: /mongodb(?:\+srv)?:\/\/[^/\s<]+:[^@\s<]+@[^\s"'`]+/g,
    },
  ];
  const findings = [];
  async function walk(dir) {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    for (const ent of entries) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        await walk(full);
      } else if (/\.(js|mjs|html|css)$/i.test(ent.name)) {
        const text = await fs.readFile(full, 'utf8');
        for (const r of rules) {
          const matches = text.match(r.rx);
          if (matches?.length) {
            findings.push({ file: path.relative(ROOT, full), rule: r.name, count: matches.length });
          }
        }
      }
    }
  }
  await walk(distDir);
  if (findings.length > 0) {
    throw new Error(`Bundle secret scan failed: ${JSON.stringify(findings)}`);
  }
  return { clean: true, checkedDir: 'client/dist' };
}

async function gotoAndWaitForMain(page, url, waitExtraMs = 450) {
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('main', { timeout: 25000 });
  await page.waitForTimeout(waitExtraMs);
}

async function auditCurrentPage(page) {
  return page.evaluate(() => {
    const docEl = document.documentElement;
    const vw = window.innerWidth;
    const overflowPx = Math.max(0, docEl.scrollWidth - vw);

    // Inspect primary interactive buttons & tabs inside <main>
    const buttons = Array.from(document.querySelectorAll('main button, main [role="tab"]')).filter((el) => {
      const st = window.getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return st.display !== 'none' && st.visibility !== 'hidden' && r.width > 0 && r.height > 0;
    });
    const under38Buttons = buttons
      .filter((el) => el.getBoundingClientRect().height < 36)
      .map((el) => ({
        text: (el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 40),
        h: Math.round(el.getBoundingClientRect().height),
      }));

    // Check headings & tab buttons for unwanted ellipsis truncation
    const truncatedHeadings = Array.from(document.querySelectorAll('main h1, main h2, main [role="tab"]'))
      .filter((el) => {
        const st = window.getComputedStyle(el);
        return st.display !== 'none' && st.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 2;
      })
      .map((el) => (el.innerText || '').trim().slice(0, 40));

    return {
      innerWidth: vw,
      scrollWidth: docEl.scrollWidth,
      overflowPx,
      buttonCount: buttons.length,
      under36ButtonCount: under38Buttons.length,
      under36Buttons: under38Buttons.slice(0, 5),
      truncatedHeadingCount: truncatedHeadings.length,
      truncatedHeadings,
    };
  });
}

async function main() {
  dotenv.config({ path: path.join(ROOT, 'server', '.env') });

  const bundleCheck = await scanBuiltDistForSecrets();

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

  const testEmail = `r11_qa_${Date.now()}@roomzero.test`;
  let browser;
  try {
    await waitForHttp(`http://127.0.0.1:${API_PORT}/health`, 60000);
    await waitForHttp(BASE_URL, 60000);
    await fs.mkdir(OUT_DIR, { recursive: true });

    browser = await chromium.launch();
    const context = await browser.newContext({ viewport: { width: 360, height: 800 } });
    const page = await context.newPage();

    await page.goto(`${BASE_URL}/register`, { waitUntil: 'domcontentloaded' });
    await page.fill('input[type="text"]', 'R11 QA Agent');
    await page.fill('input[type="email"]', testEmail);
    await page.fill('input[type="password"]', 'QaAudit!2026');
    await page.click('button[type="submit"]');
    await page.waitForURL(`${BASE_URL}/`, { waitUntil: 'domcontentloaded', timeout: 30000 });

    await page.evaluate(async () => {
      for (const flagKey of ['module.treasury', 'module.conquest', 'module.scent_lab', 'module.library']) {
        await fetch('/api/v1/modules/flags', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ flagKey, enabled: true }),
        });
      }
    });
    await page.reload({ waitUntil: 'domcontentloaded' });

    const routeReports = [];
    for (const r of ROUTES) {
      await gotoAndWaitForMain(page, `${BASE_URL}${r.path}`, 550);
      const metrics = await auditCurrentPage(page);
      if (metrics.overflowPx > 2) {
        throw new Error(`Horizontal overflow on ${r.path} at 360x800: ${JSON.stringify(metrics)}`);
      }
      if (metrics.truncatedHeadingCount > 0) {
        throw new Error(`Truncated heading/tab on ${r.path} at 360x800: ${JSON.stringify(metrics)}`);
      }
      await page.screenshot({ path: path.join(OUT_DIR, `phone360_${r.slug}.png`), fullPage: false });
      routeReports.push({ route: r.path, viewport: '360x800', ...metrics });
    }

    // 320x640 compact width check
    await page.setViewportSize({ width: 320, height: 640 });
    for (const r of [ROUTES[0], ROUTES[3], ROUTES[5]]) {
      await gotoAndWaitForMain(page, `${BASE_URL}${r.path}`, 450);
      const m = await auditCurrentPage(page);
      if (m.overflowPx > 2) {
        throw new Error(`Overflow at 320x640 on ${r.path}: ${JSON.stringify(m)}`);
      }
      await page.screenshot({ path: path.join(OUT_DIR, `phone320_${r.slug}.png`), fullPage: false });
      routeReports.push({ route: r.path, viewport: '320x640', ...m });
    }

    // 390x844 Light Mode check
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => {
      localStorage.setItem('theme', 'light');
      document.documentElement.classList.remove('dark');
    });
    for (const r of [ROUTES[0], ROUTES[3], ROUTES[4]]) {
      await gotoAndWaitForMain(page, `${BASE_URL}${r.path}`, 450);
      const m = await auditCurrentPage(page);
      await page.screenshot({ path: path.join(OUT_DIR, `phone390_light_${r.slug}.png`), fullPage: false });
      routeReports.push({ route: r.path, viewport: '390x844-light', ...m });
    }

    // 412x915 Dark Mode + 130% Font Scale stress check
    await page.setViewportSize({ width: 412, height: 915 });
    await page.evaluate(() => {
      localStorage.setItem('theme', 'dark');
      document.documentElement.classList.add('dark');
      document.documentElement.style.fontSize = '20.8px';
    });
    await gotoAndWaitForMain(page, `${BASE_URL}/`, 450);
    const fontScaleMetrics = await auditCurrentPage(page);
    if (fontScaleMetrics.overflowPx > 2) {
      throw new Error(`Overflow at 130% font scale (412x915): ${JSON.stringify(fontScaleMetrics)}`);
    }
    await page.screenshot({ path: path.join(OUT_DIR, 'phone412_font130_dashboard.png'), fullPage: false });
    routeReports.push({ route: '/', viewport: '412x915-font130', ...fontScaleMetrics });
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '';
    });

    // Desktop regression checks at 1280x800 and 1440x900
    await page.setViewportSize({ width: 1280, height: 800 });
    for (const r of [ROUTES[0], ROUTES[3], ROUTES[4], ROUTES[11]]) {
      await gotoAndWaitForMain(page, `${BASE_URL}${r.path}`, 450);
      const m = await auditCurrentPage(page);
      const navCheck = await page.evaluate(() => {
        const mob = document.querySelector('[data-testid="mobile-bottom-nav"]');
        return { mobileNavHidden: !mob || window.getComputedStyle(mob).display === 'none' };
      });
      if (!navCheck.mobileNavHidden || m.overflowPx > 2) {
        throw new Error(`Desktop 1280x800 issue on ${r.path}: ${JSON.stringify({ ...m, ...navCheck })}`);
      }
      await page.screenshot({ path: path.join(OUT_DIR, `desktop1280_${r.slug}.png`), fullPage: false });
      routeReports.push({ route: r.path, viewport: '1280x800', ...m });
    }

    await page.setViewportSize({ width: 1440, height: 900 });
    await gotoAndWaitForMain(page, `${BASE_URL}/calendar`, 450);
    const cal1440 = await auditCurrentPage(page);
    await page.screenshot({ path: path.join(OUT_DIR, 'desktop1440_calendar.png'), fullPage: false });
    routeReports.push({ route: '/calendar', viewport: '1440x900', ...cal1440 });

    const summary = {
      generatedAt: new Date().toISOString(),
      bundleSecretCheck: bundleCheck,
      totalAuditedChecks: routeReports.length,
      maxOverflowPx: Math.max(...routeReports.map((x) => x.overflowPx)),
      totalTruncatedHeadings: routeReports.reduce((a, x) => a + x.truncatedHeadingCount, 0),
      routeReports,
    };
    await fs.writeFile(
      path.join(ROOT, 'reports', 'mobile', 'r11_qa_summary.json'),
      JSON.stringify(summary, null, 2),
      'utf8'
    );
    console.log('Phase R11 QA audit PASSED:', JSON.stringify({
      totalAuditedChecks: summary.totalAuditedChecks,
      maxOverflowPx: summary.maxOverflowPx,
      totalTruncatedHeadings: summary.totalTruncatedHeadings,
      bundleClean: summary.bundleSecretCheck.clean,
    }));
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
