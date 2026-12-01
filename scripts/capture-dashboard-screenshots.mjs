import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const BASE_URL = process.env.SCREENSHOT_BASE_URL || 'http://localhost:5174';
const PHASE = process.argv[2] === 'after' ? 'after' : 'before';
const OUT_DIR = path.resolve(process.cwd(), 'docs/screenshots', PHASE);

const VIEWPORTS = [
  { name: '360', width: 360, height: 800 },
  { name: '768', width: 768, height: 1024 },
  { name: '1280', width: 1280, height: 800 },
  { name: '1920', width: 1920, height: 1080 },
];

async function ensureAuthCookie(page) {
  const email = process.env.SCREENSHOT_EMAIL || 'screenshot_qa@roomzero.local';
  const password = process.env.SCREENSHOT_PASSWORD || 'ScreenshotQA_123!';

  // Use page.request against Vite's /api/v1 proxy so httpOnly Set-Cookie binds directly to localhost:5174
  let authRes = await page.request.post(`${BASE_URL}/api/v1/auth/login`, {
    data: { email, password },
  });

  if (!authRes.ok()) {
    authRes = await page.request.post(`${BASE_URL}/api/v1/auth/register`, {
      data: {
        name: 'Michael',
        email,
        password,
        timezone: 'Africa/Porto-Novo',
      },
    });
  }

  if (!authRes.ok()) {
    const body = await authRes.text().catch(() => '');
    throw new Error(`Auth failed (${authRes.status()}): ${body}`);
  }

  return authRes.json();
}

async function run() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const metrics = { phase: PHASE, baseUrl: BASE_URL, viewports: {} };

  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    await ensureAuthCookie(page);

    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle', timeout: 30000 });
      await page.waitForSelector('[data-testid="dashboard-page"]', { timeout: 15000 });
      await page.waitForSelector('[data-testid="dashboard-todays-why"]', { timeout: 8000 }).catch(() => null);
      await page.waitForTimeout(500);

      const layoutAudit = await page.evaluate(() => {
        const docEl = document.documentElement;
        const whyCard = document.querySelector('[data-testid="dashboard-todays-why"]');
        const hasLockBadge = Boolean(whyCard && /lock-screen safe/i.test(whyCard.innerText));
        const btnSelectors = [
          '[data-testid="todays-why-motivate-me-btn"]',
          '[data-testid="todays-why-refresh-btn"], [data-testid="todays-why-next-btn"]',
          '[data-testid="todays-why-manage-link"], [data-testid="todays-why-telegram-link"]',
        ];
        const btnBoxes = btnSelectors
          .map((sel) => {
            const el = document.querySelector(sel);
            if (!el) return null;
            const r = el.getBoundingClientRect();
            return { sel, width: Math.round(r.width), height: Math.round(r.height), top: Math.round(r.top) };
          })
          .filter(Boolean);

        return {
          innerWidth: window.innerWidth,
          scrollWidth: docEl.scrollWidth,
          horizontalOverflow: docEl.scrollWidth > window.innerWidth + 1,
          hasLockBadge,
          whyCardTextPreview: whyCard ? whyCard.innerText.slice(0, 220) : null,
          btnBoxes,
        };
      });

      metrics.viewports[vp.name] = layoutAudit;

      await page.screenshot({
        path: path.join(OUT_DIR, `dashboard-${vp.name}.png`),
        fullPage: true,
      });

      const whyEl = await page.$('[data-testid="dashboard-todays-why"]');
      if (whyEl && (vp.name === '360' || vp.name === '1280')) {
        await whyEl.screenshot({
          path: path.join(OUT_DIR, `todays-why-${vp.name}.png`),
        });
      }
    }

    fs.writeFileSync(path.join(OUT_DIR, 'metrics.json'), JSON.stringify(metrics, null, 2));
    console.log(JSON.stringify(metrics, null, 2));
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error('[Screenshot Capture Error]', err);
  process.exit(1);
});
