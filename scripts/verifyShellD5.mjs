import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const BASE_URL = 'http://localhost:5174';
const OUT_DIR = path.resolve('reports/screenshots/d5');
fs.mkdirSync(OUT_DIR, { recursive: true });

const WIDTHS = [320, 360, 390, 430, 768, 1024, 1280, 1440, 1920];
const ROUTES = ['/', '/cs', '/bodyweight', '/languages', '/chess', '/calendar', '/settings'];

async function measurePage(page) {
  return page.evaluate(() => {
    const doc = document.documentElement;
    const innerWidth = window.innerWidth;
    const scrollWidth = doc.scrollWidth;
    const overflowPx = Math.max(0, scrollWidth - innerWidth);

    const header = document.querySelector('[data-testid="app-header"]');
    const navLinks = Array.from(document.querySelectorAll('[data-testid="header-nav"] a'));
    const navRects = navLinks
      .map((el) => el.getBoundingClientRect())
      .filter((r) => r.width > 0 && r.height > 0);
    const navDistinctTops = new Set(navRects.map((r) => Math.round(r.top))).size;
    const navOverflow = navRects.some((r) => r.right > innerWidth + 1);

    const headerControls = Array.from(
      document.querySelectorAll('[data-testid="app-header"] button, [data-testid="app-header"] a')
    );
    const smallHeaderControls = headerControls
      .map((el) => {
        const r = el.getBoundingClientRect();
        return { testId: el.getAttribute('data-testid') || el.getAttribute('aria-label'), w: Math.round(r.width), h: Math.round(r.height) };
      })
      .filter((c) => c.w > 0 && (c.w < 44 || c.h < 44));

    const bottomNav = document.querySelector('[data-testid="mobile-bottom-nav"]');
    const bottomButtons = bottomNav
      ? Array.from(bottomNav.querySelectorAll('a, button')).map((el) => {
          const r = el.getBoundingClientRect();
          return {
            testId: el.getAttribute('data-testid'),
            text: el.innerText.trim(),
            w: Math.round(r.width),
            h: Math.round(r.height),
          };
        })
      : [];
    const smallBottomButtons = bottomButtons.filter((b) => b.w > 0 && (b.w < 44 || b.h < 44));

    return {
      innerWidth,
      scrollWidth,
      overflowPx,
      headerHeight: header ? Math.round(header.getBoundingClientRect().height) : 0,
      navDistinctTops,
      navOverflow,
      smallHeaderControls,
      bottomCount: bottomButtons.length,
      smallBottomButtons,
    };
  });
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const failures = [];
  const report = [];

  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();

    const ts = Date.now();
    await page.goto(`${BASE_URL}/register`, { waitUntil: 'networkidle' });
    await page.getByPlaceholder('Kiyotaka').fill(`D5 Verify ${ts}`);
    await page.getByPlaceholder('trainee@roomzero.org').fill(`d5_verify_${ts}@roomzero.local`);
    await page.locator('input[type="password"]').fill('TestPass123!');
    await page.getByRole('button', { name: /Begin Training/i }).click();
    await page.waitForURL((u) => !u.pathname.includes('/register'), { timeout: 25000 });
    await page.waitForTimeout(500);

    // Capture key D5 shell screenshots at 390x844 Dark
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(OUT_DIR, 'd5-shell-390-dark.png') });

    // Open More overflow sheet & capture
    await page.getByTestId('mobile-nav-more').click();
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(OUT_DIR, 'd5-shell-390-more-sheet.png') });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);

    // CS Strip 390 dark
    await page.goto(`${BASE_URL}/cs`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-testid="cs-today-strip"]', { timeout: 20000 });
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(OUT_DIR, 'd5-cs-strip-390-dark.png') });

    // Body Forge tabs 390 dark + More sheet
    await page.goto(`${BASE_URL}/bodyweight`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(OUT_DIR, 'd5-bodyforge-tabs-390-dark.png') });

    // 320px dark shell check
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(OUT_DIR, 'd5-shell-320-dark.png') });

    // 1280px desktop nav check
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(OUT_DIR, 'd5-shell-1280-dark.png') });

    // 390px Light mode check
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'Toggle theme' }).click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(OUT_DIR, 'd5-shell-390-light.png') });
    await page.getByRole('button', { name: 'Toggle theme' }).click();
    await page.waitForTimeout(200);

    // Matrix sweep: 9 widths x 7 routes (dark)
    for (const w of WIDTHS) {
      await page.setViewportSize({ width: w, height: w >= 768 ? 900 : 844 });
      for (const route of ROUTES) {
        await page.goto(`${BASE_URL}${route}`, { waitUntil: 'domcontentloaded' });
        await page.waitForSelector('[data-testid="app-header"]', { timeout: 15000 });
        await page.waitForTimeout(450);
        const m = await measurePage(page);
        report.push({ width: w, route, ...m });
        if (m.overflowPx > 0) {
          failures.push(`${w}px ${route}: overflowPx=${m.overflowPx}`);
        }
        if (m.smallHeaderControls.length > 0) {
          failures.push(`${w}px ${route}: smallHeaderControls=${JSON.stringify(m.smallHeaderControls)}`);
        }
        if (w < 768 && m.smallBottomButtons.length > 0) {
          failures.push(`${w}px ${route}: smallBottomButtons=${JSON.stringify(m.smallBottomButtons)}`);
        }
        if (w >= 768 && (m.navDistinctTops > 1 || m.navOverflow)) {
          failures.push(`${w}px ${route}: desktop nav wrap/clip tops=${m.navDistinctTops} overflow=${m.navOverflow}`);
        }
      }
    }

    console.log(JSON.stringify({ checked: report.length, failureCount: failures.length, failures }, null, 2));
    if (failures.length > 0) {
      throw new Error(`D5 shell check failed:\n${failures.join('\n')}`);
    }
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
