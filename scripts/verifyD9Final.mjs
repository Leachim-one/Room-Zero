import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const BASE_URL = 'http://localhost:5174';
const OUT_DIR = path.resolve('reports/screenshots/d9');
fs.mkdirSync(OUT_DIR, { recursive: true });

const VIEWPORTS = [
  { label: '360x740', width: 360, height: 740 },
  { label: '390x844', width: 390, height: 844 },
  { label: '430x932', width: 430, height: 932 },
  { label: '768x1024', width: 768, height: 1024 },
  { label: '1440x900', width: 1440, height: 900 },
];

const PUBLIC_SCREENS = [
  { slug: 'login', route: '/login' },
  { slug: 'register', route: '/register' },
];

const AUTH_SCREENS = [
  { slug: 'dashboard', route: '/', waitSelector: '[data-testid="dashboard-open-mentor-btn"]' },
  { slug: 'cs-mentor', route: '/cs', waitSelector: '[data-testid="cs-today-strip"]' },
  { slug: 'drills', route: '/drills' },
  { slug: 'languages-fr-dictation', route: '/languages?lang=fr&mode=dictation', waitSelector: '[data-testid="lang-tab-fr"]' },
  { slug: 'languages-fr-write', route: '/languages?lang=fr&mode=write', waitSelector: '[data-testid="fr-mode-write"]' },
  { slug: 'bodyforge-weekly', route: '/bodyweight/weekly' },
  { slug: 'bodyforge-catalogue', route: '/bodyweight/catalogue' },
  { slug: 'bodyforge-skills', route: '/bodyweight/skills' },
  { slug: 'bodyforge-cardio', route: '/bodyweight/cardio', waitSelector: '[data-testid="cardio-vector-map-root"]', extraWait: 800 },
  { slug: 'chess-setup', route: '/chess', waitSelector: 'button:has-text("Start Crucible Match")' },
  { slug: 'calendar', route: '/calendar', waitSelector: '[data-testid="calendar-add-event-btn"]' },
  { slug: 'settings', route: '/settings' },
];

async function setTheme(page, theme) {
  await page.evaluate((targetTheme) => {
    const isDark = document.documentElement.classList.contains('dark');
    if (targetTheme === 'light' && isDark) {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('rz_theme', 'light');
    } else if (targetTheme === 'dark' && !isDark) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('rz_theme', 'dark');
    }
  }, theme);
  await page.waitForTimeout(300);
}

async function detectOverflowAndOverlaps(page) {
  return page.evaluate(() => {
    const innerWidth = window.innerWidth;
    const scrollWidth = document.documentElement.scrollWidth;
    const overflowPx = Math.max(0, scrollWidth - innerWidth);

    function box(el) {
      if (!el) return null;
      const st = getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) < 0.05) return null;
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return null;
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, w: r.width, h: r.height };
    }

    function intersectArea(a, b) {
      if (!a || !b) return 0;
      const ix = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
      const iy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
      return Math.round(ix * iy);
    }

    const overlaps = [];

    // Check Header vs Mobile Bottom Nav
    const headerBox = box(document.querySelector('[data-testid="app-header"]'));
    const bottomNavBox = box(document.querySelector('[data-testid="mobile-bottom-nav"]'));
    if (headerBox && bottomNavBox) {
      const area = intersectArea(headerBox, bottomNavBox);
      if (area > 4) overlaps.push({ pair: 'app-header x mobile-bottom-nav', area });
    }

    // Check Cardio overlays (O4 detector)
    const cardioSelectors = [
      ['gps-pill', '[data-testid="gps-status-pill"]'],
      ['coarse-advisory', '[data-testid="cardio-coarse-gps-advisory"]'],
      ['scrub-bar', '[data-testid="cardio-route-scrub-bar"]'],
      ['attrib', '.maplibregl-ctrl-attrib'],
    ];
    const cardioBoxes = cardioSelectors
      .map(([name, sel]) => ({ name, b: box(document.querySelector(sel)) }))
      .filter((x) => x.b !== null);

    for (let i = 0; i < cardioBoxes.length; i++) {
      for (let j = i + 1; j < cardioBoxes.length; j++) {
        const area = intersectArea(cardioBoxes[i].b, cardioBoxes[j].b);
        if (area > 4) {
          overlaps.push({ pair: `${cardioBoxes[i].name} x ${cardioBoxes[j].name}`, area });
        }
      }
    }

    return { innerWidth, scrollWidth, overflowPx, overlaps };
  });
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const failures = [];
  const results = [];

  try {
    // 1. Public Auth Screens (outer route loop -> 5 viewports x 2 themes = 20 captures)
    const pubCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const pubPage = await pubCtx.newPage();
    for (const screen of PUBLIC_SCREENS) {
      await pubPage.goto(`${BASE_URL}${screen.route}`, { waitUntil: 'domcontentloaded' });
      await pubPage.waitForSelector('input[type="password"]', { timeout: 15000 });
      await pubPage.waitForTimeout(300);
      for (const vp of VIEWPORTS) {
        await pubPage.setViewportSize({ width: vp.width, height: vp.height });
        for (const theme of ['dark', 'light']) {
          await setTheme(pubPage, theme);
          const m = await detectOverflowAndOverlaps(pubPage);
          const dir = path.join(OUT_DIR, vp.label, theme);
          fs.mkdirSync(dir, { recursive: true });
          await pubPage.screenshot({ path: path.join(dir, `${screen.slug}.png`) });
          results.push({ screen: screen.slug, vp: vp.label, theme, ...m });
          if (m.overflowPx > 1 || m.overlaps.length > 0) {
            failures.push(`${screen.slug} [${vp.label} ${theme}]: ${JSON.stringify(m)}`);
          }
        }
      }
    }
    await pubCtx.close();

    // 2. Authenticated Screens (outer route loop -> 5 viewports x 2 themes = 120 captures)
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      permissions: ['geolocation'],
      geolocation: { latitude: 6.625, longitude: 3.361, accuracy: 18 },
    });
    const page = await context.newPage();

    const ts = Date.now();
    await page.goto(`${BASE_URL}/register`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('input[type="password"]', { timeout: 15000 });
    await page.getByPlaceholder('Kiyotaka').fill(`D9 Final ${ts}`);
    await page.getByPlaceholder('trainee@roomzero.org').fill(`d9_final_${ts}@roomzero.test`);
    await page.locator('input[type="password"]').fill('TestPass123!');
    await page.getByRole('button', { name: /Begin Training/i }).click();
    await page.waitForURL((u) => !u.pathname.includes('/register'), { timeout: 25000 });
    await page.waitForSelector('[data-testid="app-header"]', { timeout: 15000 });

    for (const screen of AUTH_SCREENS) {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(`${BASE_URL}${screen.route}`, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('[data-testid="app-header"]', { timeout: 15000 });
      if (screen.waitSelector) {
        await page.waitForSelector(screen.waitSelector, { timeout: 15000 }).catch(() => {});
      }
      await page.waitForTimeout(screen.extraWait ?? 500);

      for (const vp of VIEWPORTS) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.waitForTimeout(140);
        for (const theme of ['dark', 'light']) {
          await setTheme(page, theme);
          const m = await detectOverflowAndOverlaps(page);
          const dir = path.join(OUT_DIR, vp.label, theme);
          fs.mkdirSync(dir, { recursive: true });
          await page.screenshot({ path: path.join(dir, `${screen.slug}.png`) });
          results.push({ screen: screen.slug, vp: vp.label, theme, ...m });
          if (m.overflowPx > 1 || m.overlaps.length > 0) {
            failures.push(`${screen.slug} [${vp.label} ${theme}]: ${JSON.stringify(m)}`);
          }
        }
      }
    }

    // 3. Chess Focus Mode Live Capture (390x844 & 1440x900 dark + light)
    await page.goto(`${BASE_URL}/chess`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('button:has-text("Start Crucible Match")', { timeout: 15000 });
    await page.getByRole('button', { name: /Start Crucible Match/i }).click();
    await page.waitForTimeout(600);
    for (const vp of [{ label: '390x844', width: 390, height: 844 }, { label: '1440x900', width: 1440, height: 900 }]) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(150);
      for (const theme of ['dark', 'light']) {
        await setTheme(page, theme);
        const m = await detectOverflowAndOverlaps(page);
        const fitCheck = await page.evaluate(() => ({
          scrollHeight: document.documentElement.scrollHeight,
          clientHeight: document.documentElement.clientHeight,
        }));
        const dir = path.join(OUT_DIR, vp.label, theme);
        fs.mkdirSync(dir, { recursive: true });
        await page.screenshot({ path: path.join(dir, 'chess-focus.png') });
        results.push({ screen: 'chess-focus', vp: vp.label, theme, ...m, ...fitCheck });
        if (m.overflowPx > 1 || m.overlaps.length > 0 || fitCheck.scrollHeight > fitCheck.clientHeight + 2) {
          failures.push(`chess-focus [${vp.label} ${theme}]: ${JSON.stringify({ ...m, ...fitCheck })}`);
        }
      }
    }

    console.log(JSON.stringify({
      totalCaptures: results.length,
      failureCount: failures.length,
      failures,
    }, null, 2));
    if (failures.length > 0) {
      throw new Error(`D9 final audit detected failures:\n${failures.join('\n')}`);
    }
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
