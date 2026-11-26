import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const BASE_URL = 'http://localhost:5174';
const OUT_DIR = path.resolve('reports/screenshots/d4');
fs.mkdirSync(OUT_DIR, { recursive: true });

async function main() {
  const browser = await chromium.launch({ headless: true });
  const externalFontRequests = [];

  try {
    // 1. Design system tokens & self-hosted font verification on /dev/design-system
    const dsContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const dsPage = await dsContext.newPage();
    dsPage.on('request', (req) => {
      const url = req.url();
      if (url.includes('fonts.googleapis.com') || url.includes('fonts.gstatic.com')) {
        externalFontRequests.push(url);
      }
    });

    await dsPage.goto(`${BASE_URL}/dev/design-system`, { waitUntil: 'networkidle' });
    await dsPage.evaluate(() => document.fonts.ready);

    const darkMetrics = await dsPage.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      fontsCount: document.fonts.size,
    }));
    await dsPage.screenshot({ path: path.join(OUT_DIR, 'd4-tokens-dark.png'), fullPage: false });

    await dsPage.getByRole('button', { name: /Switch to light/i }).click();
    await dsPage.waitForTimeout(200);
    const lightMetrics = await dsPage.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    await dsPage.screenshot({ path: path.join(OUT_DIR, 'd4-tokens-light.png'), fullPage: false });
    await dsContext.close();

    // 2. Live production /drills page (checks upgraded TimePressureChip & global CSS variables)
    const appContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const appPage = await appContext.newPage();
    appPage.on('request', (req) => {
      const url = req.url();
      if (url.includes('fonts.googleapis.com') || url.includes('fonts.gstatic.com')) {
        externalFontRequests.push(url);
      }
    });

    const ts = Date.now();
    await appPage.goto(`${BASE_URL}/register`, { waitUntil: 'networkidle' });
    await appPage.getByPlaceholder('Kiyotaka').fill(`D4 Verify ${ts}`);
    await appPage.getByPlaceholder('trainee@roomzero.org').fill(`d4_verify_${ts}@roomzero.local`);
    await appPage.locator('input[type="password"]').fill('TestPass123!');
    await appPage.getByRole('button', { name: /Begin Training/i }).click();
    await appPage.waitForURL((u) => !u.pathname.includes('/register'), { timeout: 20000 });

    await appPage.goto(`${BASE_URL}/drills`, { waitUntil: 'networkidle' });
    await appPage.waitForSelector('[data-testid="drill-pressure-chip"]', { timeout: 20000 });
    await appPage.evaluate(() => document.fonts.ready);

    const liveMetrics = await appPage.evaluate(() => {
      const meter = document.querySelector('[data-testid="drill-pressure-chip"]');
      const infoBtn = document.querySelector('[data-testid="drill-pressure-chip-info-btn"]');
      const box = infoBtn?.getBoundingClientRect();
      return {
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        htmlHasDark: document.documentElement.classList.contains('dark'),
        bodyBg: getComputedStyle(document.body).backgroundColor,
        meterPresent: Boolean(meter),
        infoBtnW: box ? Math.round(box.width) : 0,
        infoBtnH: box ? Math.round(box.height) : 0,
      };
    });
    await appPage.screenshot({ path: path.join(OUT_DIR, 'd4-pressure-meter-live.png'), fullPage: false });
    await appContext.close();

    console.log(
      JSON.stringify(
        {
          externalFontRequests,
          darkMetrics,
          lightMetrics,
          liveMetrics,
        },
        null,
        2
      )
    );

    if (externalFontRequests.length > 0) {
      throw new Error(`Unexpected external font requests: ${externalFontRequests.join(', ')}`);
    }
    if (darkMetrics.scrollWidth > darkMetrics.innerWidth || lightMetrics.scrollWidth > lightMetrics.innerWidth) {
      throw new Error('Horizontal overflow on /dev/design-system');
    }
    if (liveMetrics.scrollWidth > liveMetrics.innerWidth) {
      throw new Error(`Horizontal overflow on /drills: ${liveMetrics.scrollWidth} > ${liveMetrics.innerWidth}`);
    }
    if (liveMetrics.infoBtnW < 44 || liveMetrics.infoBtnH < 44) {
      throw new Error(`PressureMeter help button too small: ${liveMetrics.infoBtnW}x${liveMetrics.infoBtnH}`);
    }
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
