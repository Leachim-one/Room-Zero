import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const BASE_URL = process.env.SCREENSHOT_BASE_URL || 'http://localhost:5176';
const PHASE = process.argv[2] === 'after' ? 'after' : 'before';
const OUT_DIR = process.env.SCREENSHOT_OUT_DIR
  ? path.resolve(process.cwd(), process.env.SCREENSHOT_OUT_DIR)
  : path.resolve(process.cwd(), 'docs/screenshots/treasury', PHASE);

const VIEWPORTS = [
  { name: '360', width: 360, height: 800 },
  { name: '768', width: 768, height: 1024 },
  { name: '1280', width: 1280, height: 800 },
  { name: '1920', width: 1920, height: 1080 },
];

const TREASURY_TAB_LABELS = [
  { key: 'ledger', match: /Ledger\s*&\s*Capture/i },
  { key: 'budgets', match: /Budgets\s*&\s*Family\s*Goals/i },
  { key: 'advice', match: /Insight\s*&\s*Investments/i },
  { key: 'telegram', match: /Telegram\s*\/finance/i },
];

async function ensureAuthAndTreasuryEnabled(page) {
  const email = process.env.SCREENSHOT_EMAIL || 'screenshot_qa@roomzero.local';
  const password = process.env.SCREENSHOT_PASSWORD || 'ScreenshotQA_123!';

  let authRes = await page.request.post(`${BASE_URL}/api/v1/auth/login`, {
    data: { email, password },
  });
  if (!authRes.ok()) {
    authRes = await page.request.post(`${BASE_URL}/api/v1/auth/register`, {
      data: { name: 'Michael', email, password, timezone: 'Africa/Porto-Novo' },
    });
  }
  if (!authRes.ok()) {
    throw new Error(`Auth failed (${authRes.status()}): ${await authRes.text().catch(() => '')}`);
  }

  // Ensure treasury module toggle is ON for this QA account
  await page.request
    .put(`${BASE_URL}/api/v1/modules/flags`, {
      data: { flagKey: 'module.treasury', enabled: true },
    })
    .catch(() => {});

  // Seed a couple sample transactions if empty so screenshots show realistic UI
  const ovRes = await page.request.get(`${BASE_URL}/api/v1/treasury/overview?period=month`);
  const ovJson = await ovRes.json().catch(() => null);
  const existingCount = ovJson?.data?.transactions?.length || 0;
  if (existingCount === 0) {
    const samples = [
      { amount: 150000, direction: 'income', kind: 'income', category: 'Income', note: 'Meta Ads client retainer' },
      { amount: 2500, direction: 'expense', kind: 'expense', category: 'Food and transport', note: 'Lunch rice and stew' },
      { amount: 1000, direction: 'expense', kind: 'expense', category: 'Data and airtime', note: 'MTN airtime top-up' },
      { amount: 20000, direction: 'expense', kind: 'savings', category: 'Savings', note: 'Monthly emergency vault deposit' },
    ];
    for (const s of samples) {
      await page.request.post(`${BASE_URL}/api/v1/treasury/transactions`, { data: s }).catch(() => {});
    }
  }
}

async function auditLayout(page) {
  return page.evaluate(() => {
    const docEl = document.documentElement;
    const interactive = Array.from(document.querySelectorAll('button, a, input, select'));
    const tinyTargets = interactive
      .filter((el) => el.offsetParent !== null)
      .map((el) => {
        const r = el.getBoundingClientRect();
        return { tag: el.tagName, text: (el.innerText || el.getAttribute('aria-label') || '').slice(0, 32), height: Math.round(r.height), width: Math.round(r.width) };
      })
      .filter((t) => t.height > 0 && t.height < 40);

    return {
      innerWidth: window.innerWidth,
      scrollWidth: docEl.scrollWidth,
      horizontalOverflow: docEl.scrollWidth > window.innerWidth + 1,
      sub40HeightTargets: tinyTargets.slice(0, 8),
    };
  });
}

async function run() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const metrics = { phase: PHASE, baseUrl: BASE_URL, viewports: {} };

  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    await ensureAuthAndTreasuryEnabled(page);

    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      metrics.viewports[vp.name] = {};

      // 1. Dashboard Quick Log tile
      await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle', timeout: 30000 });
      await page.waitForSelector('[data-testid="dashboard-page"]', { timeout: 15000 });
      await page.waitForSelector('[data-testid="dashboard-treasury-quick-add"]', { timeout: 10000 });
      await page.waitForTimeout(350);
      metrics.viewports[vp.name].dashboard = await auditLayout(page);
      const quickTile = await page.$('[data-testid="dashboard-treasury-quick-add"]');
      if (quickTile) {
        await quickTile.screenshot({ path: path.join(OUT_DIR, `dashboard-quicklog-${vp.name}.png`) });
      }

      // 2. Treasury 4 tabs
      await page.goto(`${BASE_URL}/treasury`, { waitUntil: 'networkidle', timeout: 30000 });
      await page.waitForSelector('[data-testid="treasury-page"]', { timeout: 15000 });
      await page.waitForTimeout(350);

      for (const tab of TREASURY_TAB_LABELS) {
        const clicked = await page.evaluate((rxStr) => {
          const rx = new RegExp(rxStr, 'i');
          const btns = Array.from(document.querySelectorAll('button'));
          const target = btns.find((b) => rx.test(b.innerText || ''));
          if (target) {
            target.click();
            return true;
          }
          return false;
        }, tab.match.source);
        if (!clicked) {
          throw new Error(`Could not find Treasury tab matching ${tab.match}`);
        }
        await page.waitForTimeout(300);
        metrics.viewports[vp.name][tab.key] = await auditLayout(page);
        await page.screenshot({
          path: path.join(OUT_DIR, `treasury-${tab.key}-${vp.name}.png`),
          fullPage: true,
        });
      }
    }

    if (PHASE === 'after') {
      for (const [vpName, areas] of Object.entries(metrics.viewports)) {
        for (const [areaName, audit] of Object.entries(areas)) {
          if (audit.horizontalOverflow) {
            throw new Error(`Horizontal overflow in ${areaName} at ${vpName}px: scrollWidth=${audit.scrollWidth} > innerWidth=${audit.innerWidth}`);
          }
        }
      }
    }

    fs.writeFileSync(path.join(OUT_DIR, 'metrics.json'), JSON.stringify(metrics, null, 2));
    console.log(JSON.stringify(metrics, null, 2));
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error('[Treasury Screenshot Capture Error]', err);
  process.exit(1);
});
