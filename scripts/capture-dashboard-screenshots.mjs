import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const BASE_URL = process.env.SCREENSHOT_BASE_URL || 'http://localhost:5174';
const PHASE = process.argv[2] === 'after' ? 'after' : 'before';
const OUT_DIR = process.env.SCREENSHOT_OUT_DIR
  ? path.resolve(process.cwd(), process.env.SCREENSHOT_OUT_DIR)
  : path.resolve(process.cwd(), 'docs/screenshots', PHASE);

const VIEWPORTS = [
  { name: '360', width: 360, height: 800 },
  { name: '768', width: 768, height: 1024 },
  { name: '1280', width: 1280, height: 800 },
  { name: '1920', width: 1920, height: 1080 },
];

async function ensureAuthCookie(page) {
  const email = process.env.SCREENSHOT_EMAIL || 'screenshot_qa@roomzero.local';
  const password = process.env.SCREENSHOT_PASSWORD || 'ScreenshotQA_123!';

  // Use page.request against Vite's /api/v1 proxy so httpOnly Set-Cookie binds directly to localhost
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
  const metrics = { phase: PHASE, baseUrl: BASE_URL, viewports: {}, afterAssertions: {} };

  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    await ensureAuthCookie(page);

    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle', timeout: 30000 });
      await page.waitForSelector('[data-testid="dashboard-page"]', { timeout: 15000 });
      await page.waitForSelector('[data-testid="dashboard-todays-why"]', { timeout: 8000 }).catch(() => null);
      await page.waitForTimeout(450);

      const layoutAudit = await page.evaluate(() => {
        const docEl = document.documentElement;
        const whyCard = document.querySelector('[data-testid="dashboard-todays-why"]');
        const hasLockBadge = Boolean(whyCard && /lock-screen safe/i.test(whyCard.innerText));
        const hasBellButton = Boolean(document.querySelector('[data-testid="btn-motivation-inbox"]'));
        const btnSelectors = [
          '[data-testid="todays-why-motivate-me-btn"]',
          '[data-testid="todays-why-next-btn"], [data-testid="todays-why-refresh-btn"]',
          '[data-testid="todays-why-telegram-link"], [data-testid="todays-why-manage-link"]',
        ];
        const btnBoxes = btnSelectors
          .map((sel) => {
            const el = document.querySelector(sel);
            if (!el) return null;
            const r = el.getBoundingClientRect();
            return { sel, width: Math.round(r.width), height: Math.round(r.height), top: Math.round(r.top) };
          })
          .filter(Boolean);

        const copyEl = whyCard?.querySelector('.todays-why-copy');
        const copyStyle = copyEl ? window.getComputedStyle(copyEl) : null;

        return {
          innerWidth: window.innerWidth,
          scrollWidth: docEl.scrollWidth,
          horizontalOverflow: docEl.scrollWidth > window.innerWidth + 1,
          hasLockBadge,
          hasBellButton,
          copyTextAlign: copyStyle?.textAlign || null,
          whyCardTextPreview: whyCard ? whyCard.innerText.slice(0, 260) : null,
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

    if (PHASE === 'after') {
      // Assert clean layout & removed elements across all 4 viewports
      for (const [vpName, audit] of Object.entries(metrics.viewports)) {
        if (audit.horizontalOverflow) {
          throw new Error(`Horizontal overflow at viewport ${vpName}: scrollWidth=${audit.scrollWidth} innerWidth=${audit.innerWidth}`);
        }
        if (audit.hasLockBadge) {
          throw new Error(`Lock-screen safe pill still rendered at viewport ${vpName}`);
        }
        if (audit.hasBellButton) {
          throw new Error(`MotivationNotificationBell still rendered at viewport ${vpName}`);
        }
        if (audit.btnBoxes.length !== 3) {
          throw new Error(`Expected 3 Today's Why buttons at viewport ${vpName}, found ${audit.btnBoxes.length}`);
        }
        const heights = audit.btnBoxes.map((b) => b.height);
        const maxDelta = Math.max(...heights) - Math.min(...heights);
        if (maxDelta > 2) {
          throw new Error(`Today's Why button height mismatch at ${vpName}: ${JSON.stringify(audit.btnBoxes)}`);
        }
      }

      // Assert /motivation redirects cleanly to /
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto(`${BASE_URL}/motivation`, { waitUntil: 'networkidle', timeout: 20000 });
      await page.waitForSelector('[data-testid="dashboard-page"]', { timeout: 10000 });
      const redirectedUrl = new URL(page.url()).pathname;
      if (redirectedUrl !== '/') {
        throw new Error(`Expected /motivation to redirect to '/', landed on '${redirectedUrl}'`);
      }
      metrics.afterAssertions.motivationRouteRedirectedTo = redirectedUrl;

      // Assert clicking Motivate me shows confirmation OR clear error, NEVER message body
      const whyBeforeClick = await page.$eval('[data-testid="dashboard-todays-why"]', (el) => el.innerText);
      const sendResPromise = page.waitForResponse(
        (res) => res.url().includes('/api/v1/motivation/send') && res.request().method() === 'POST',
        { timeout: 10000 }
      );
      await page.click('[data-testid="todays-why-motivate-me-btn"]');
      const sendRes = await sendResPromise;
      const sendJson = await sendRes.json().catch(() => ({}));
      await page.waitForTimeout(400);
      const whyAfterClick = await page.$eval('[data-testid="dashboard-todays-why"]', (el) => el.innerText);

      // Verify response payload NEVER includes generated message body
      const forbiddenKeys = ['text', 'body', 'message', 'inAppBody', 'generatedText'];
      for (const key of forbiddenKeys) {
        if (sendJson?.data && Object.prototype.hasOwnProperty.call(sendJson.data, key)) {
          throw new Error(`/motivation/send leaked forbidden field '${key}' to client`);
        }
      }

      metrics.afterAssertions.motivateClickStatus = sendRes.status();
      metrics.afterAssertions.whyTextChangedInApp = whyAfterClick !== whyBeforeClick;
      metrics.afterAssertions.whyCardAfterClickPreview = whyAfterClick.slice(0, 260);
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
