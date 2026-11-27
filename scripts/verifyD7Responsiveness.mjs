import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const BASE_URL = 'http://localhost:5174';
const OUT_DIR = path.resolve('reports/screenshots/d7');
fs.mkdirSync(OUT_DIR, { recursive: true });

const WIDTHS = [320, 360, 390, 412, 430, 768, 1024, 1280, 1440, 1920];
const PUBLIC_ROUTES = ['/login', '/register'];
const AUTH_ROUTES = [
  '/',
  '/cs',
  '/drills',
  '/languages',
  '/languages?lang=fr&mode=dictation',
  '/bodyweight/weekly',
  '/bodyweight/catalogue',
  '/bodyweight/cardio',
  '/bodyweight/skills',
  '/chess',
  '/calendar',
  '/settings',
];

async function measureViewport(page, checkBottomClearance = false) {
  return page.evaluate((shouldCheckBottom) => {
    const innerWidth = window.innerWidth;
    const innerHeight = window.innerHeight;
    const doc = document.documentElement;
    const scrollWidth = doc.scrollWidth;
    const overflowPx = Math.max(0, scrollWidth - innerWidth);

    // Find top offending horizontal elements if any
    const culprits = [];
    if (overflowPx > 1) {
      for (const el of document.querySelectorAll('main *, header *, nav *')) {
        const st = getComputedStyle(el);
        if (st.display === 'none' || st.visibility === 'hidden') continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        // Skip intentionally scrollable horizontal containers
        let parentScrollable = false;
        let p = el.parentElement;
        while (p) {
          const pst = getComputedStyle(p);
          if (pst.overflowX === 'auto' || pst.overflowX === 'scroll') {
            parentScrollable = true;
            break;
          }
          p = p.parentElement;
        }
        if (!parentScrollable && r.right > innerWidth + 2) {
          culprits.push({
            tag: el.tagName.toLowerCase(),
            testId: el.getAttribute('data-testid') || '',
            cls: String(el.className || '').slice(0, 80),
            right: Math.round(r.right),
            innerWidth,
          });
          if (culprits.length >= 5) break;
        }
      }
    }

    let bottomClearance = null;
    if (shouldCheckBottom && innerWidth < 768) {
      window.scrollTo(0, document.scrollingElement.scrollHeight);
      const nav = document.querySelector('[data-testid="mobile-bottom-nav"]');
      const main = document.querySelector('main');
      if (nav && main) {
        const navRect = nav.getBoundingClientRect();
        const isNavVisible = getComputedStyle(nav).display !== 'none' && navRect.height > 0;
        const padBottom = parseFloat(getComputedStyle(main).paddingBottom || '0');
        // Check last visible leaf block / button inside main
        const candidates = Array.from(main.querySelectorAll('button, a[href], input, select, textarea, h1, h2, h3, p, section, article'))
          .filter((el) => {
            if (el.closest('.sr-only') || el.classList.contains('sr-only')) return false;
            const st = getComputedStyle(el);
            if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) === 0) return false;
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0;
          });
        let maxBottom = 0;
        let lowestSample = '';
        for (const el of candidates) {
          const r = el.getBoundingClientRect();
          if (r.bottom > maxBottom) {
            maxBottom = r.bottom;
            lowestSample = el.getAttribute('data-testid') || el.tagName.toLowerCase();
          }
        }
        const trapped = isNavVisible && maxBottom > navRect.top + 4;
        bottomClearance = {
          navTop: Math.round(navRect.top),
          maxBottom: Math.round(maxBottom),
          padBottom: Math.round(padBottom),
          innerHeight,
          trapped,
          lowestSample,
        };
      }
      window.scrollTo(0, 0);
    }

    return { innerWidth, scrollWidth, overflowPx, culprits, bottomClearance };
  }, checkBottomClearance);
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const failures = [];
  const checked = [];

  try {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      permissions: ['geolocation'],
      geolocation: { latitude: 6.625, longitude: 3.361, accuracy: 18 },
    });
    const page = await context.newPage();

    // Register fresh user
    const ts = Date.now();
    await page.goto(`${BASE_URL}/register`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('input[type="password"]', { timeout: 15000 });
    await page.getByPlaceholder('Kiyotaka').fill(`D7 Verify ${ts}`);
    await page.getByPlaceholder('trainee@roomzero.org').fill(`d7_verify_${ts}@roomzero.test`);
    await page.locator('input[type="password"]').fill('TestPass123!');
    await page.getByRole('button', { name: /Begin Training/i }).click();
    await page.waitForURL((u) => !u.pathname.includes('/register'), { timeout: 25000 });
    await page.waitForSelector('[data-testid="app-header"]', { timeout: 15000 });

    // 1. Public routes across representative widths in isolated unauthenticated context
    const publicCtx = await browser.newContext({ viewport: { width: 320, height: 640 } });
    const pubPage = await publicCtx.newPage();
    for (const route of PUBLIC_ROUTES) {
      for (const w of [320, 360, 390, 430, 768, 1440]) {
        await pubPage.setViewportSize({ width: w, height: w >= 768 ? 900 : 844 });
        await pubPage.goto(`${BASE_URL}${route}`, { waitUntil: 'domcontentloaded' });
        await pubPage.waitForSelector('input[type="password"]', { timeout: 15000 });
        await pubPage.waitForTimeout(250);
        const m = await measureViewport(pubPage, false);
        checked.push({ route, w, ...m });
        if (m.overflowPx > 1) {
          failures.push(`public ${route} @ ${w}px: overflowPx=${m.overflowPx} ${JSON.stringify(m.culprits)}`);
        }
      }
    }
    await publicCtx.close();

    // 2. All authenticated routes (outer) x 10 widths + O10 bottom clearance + landscape + 200% zoom (inner)
    const landscapeRoutes = new Set(['/', '/cs', '/bodyweight/cardio', '/languages?lang=fr&mode=dictation', '/chess']);
    const zoomRoutes = new Set(['/', '/cs', '/languages?lang=fr&mode=dictation', '/bodyweight/catalogue', '/calendar', '/settings']);

    for (const route of AUTH_ROUTES) {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(`${BASE_URL}${route}`, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('[data-testid="app-header"]', { timeout: 15000 });
      if (route === '/') {
        await page.waitForSelector('[data-testid="dashboard-open-mentor-btn"]', { timeout: 15000 }).catch(() => {});
      }
      await page.waitForTimeout(route.includes('cardio') ? 850 : 500);

      for (const w of WIDTHS) {
        const h = w >= 1280 ? 900 : w >= 768 ? 1024 : 844;
        await page.setViewportSize({ width: w, height: h });
        await page.waitForTimeout(120);
        const m = await measureViewport(page, w === 390);
        checked.push({ route, w, ...m });
        if (m.overflowPx > 1) {
          failures.push(`${route} @ ${w}px: overflowPx=${m.overflowPx} ${JSON.stringify(m.culprits)}`);
        }
        if (m.bottomClearance?.trapped) {
          failures.push(`O10 bottom nav overlap on ${route} @ ${w}px: ${JSON.stringify(m.bottomClearance)}`);
        }
        if (w === 320 && ['/', '/cs', '/languages?lang=fr&mode=dictation', '/bodyweight/catalogue', '/chess', '/calendar', '/settings'].includes(route)) {
          const slug = route === '/' ? 'dashboard' : route.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '');
          await page.screenshot({ path: path.join(OUT_DIR, `d7-320-${slug}.png`) });
        }
        if (w === 390 && ['/', '/languages?lang=fr&mode=dictation', '/bodyweight/cardio'].includes(route)) {
          await page.evaluate(() => window.scrollTo(0, document.scrollingElement.scrollHeight));
          await page.waitForTimeout(180);
          const slug = route === '/' ? 'dashboard' : route.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '');
          await page.screenshot({ path: path.join(OUT_DIR, `d7-390-bottom-${slug}.png`) });
          await page.evaluate(() => window.scrollTo(0, 0));
        }
      }

      // 3. Landscape mobile (844x390) across key views
      if (landscapeRoutes.has(route)) {
        await page.setViewportSize({ width: 844, height: 390 });
        await page.waitForTimeout(160);
        const m = await measureViewport(page, false);
        checked.push({ route, w: '844x390', ...m });
        if (m.overflowPx > 1) {
          failures.push(`landscape 844x390 ${route}: overflowPx=${m.overflowPx} ${JSON.stringify(m.culprits)}`);
        }
        if (route === '/chess') {
          await page.screenshot({ path: path.join(OUT_DIR, 'd7-landscape-844x390-chess.png') });
        }
      }

      // 4. 200% root text scaling (32px root font size) at 390x844 and 1440x900
      if (zoomRoutes.has(route)) {
        for (const vp of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
          await page.setViewportSize(vp);
          await page.evaluate(() => {
            document.documentElement.style.fontSize = '32px';
          });
          await page.waitForTimeout(180);
          const m = await measureViewport(page, false);
          checked.push({ route, w: `${vp.width}-200pct`, ...m });
          if (m.overflowPx > 1) {
            failures.push(`200% text scaling ${route} @ ${vp.width}px: overflowPx=${m.overflowPx} ${JSON.stringify(m.culprits)}`);
          }
          if (vp.width === 390 && (route === '/' || route === '/cs')) {
            const slug = route === '/' ? 'dashboard' : 'cs';
            await page.screenshot({ path: path.join(OUT_DIR, `d7-200pct-390-${slug}.png`) });
          }
          await page.evaluate(() => {
            document.documentElement.style.fontSize = '';
          });
        }
      }
    }

    // Chess focused mode in 390x844 portrait
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${BASE_URL}/chess`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('button:has-text("Start Crucible Match")', { timeout: 15000 });
    await page.getByRole('button', { name: /Start Crucible Match/i }).click();
    await page.waitForTimeout(600);
    const chessPortrait = await page.evaluate(() => ({
      w: window.innerWidth,
      h: window.innerHeight,
      sw: document.documentElement.scrollWidth,
      sh: document.documentElement.scrollHeight,
    }));
    if (chessPortrait.sw > chessPortrait.w + 2 || chessPortrait.sh > chessPortrait.h + 2) {
      failures.push(`chess focus portrait 390x844 not fit-to-page: ${JSON.stringify(chessPortrait)}`);
    }
    await page.screenshot({ path: path.join(OUT_DIR, 'd7-chess-focus-390x844.png') });

    // 5. Long unbroken string stress test on CS & Body Forge titles
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto(`${BASE_URL}/cs`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid="cs-today-strip"]', { timeout: 15000 });
    await page.evaluate(() => {
      const target = document.querySelector('[data-testid="cs-strip-next-action"]') || document.querySelector('h1');
      if (target) {
        target.textContent = 'SuperLongUnbrokenIdentifier_ABCDEFGHIJKLMNOPQRSTUVWXYZ_0123456789_TestStringThatMustWrapCleanlyWithoutBlowingViewportWidth';
      }
    });
    await page.waitForTimeout(200);
    const stressM = await measureViewport(page, false);
    if (stressM.overflowPx > 1) {
      failures.push(`Long unbroken string stress test on /cs @ 360px overflowed: overflowPx=${stressM.overflowPx} ${JSON.stringify(stressM.culprits)}`);
    }

    console.log(JSON.stringify({ checkedCount: checked.length, failureCount: failures.length, failures }, null, 2));
    if (failures.length > 0) {
      throw new Error(`D7 responsiveness audit failed:\n${failures.join('\n')}`);
    }
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
