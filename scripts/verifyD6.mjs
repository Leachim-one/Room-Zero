import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const BASE_URL = 'http://localhost:5174';
const OUT_DIR = path.resolve('reports/screenshots/d6');
fs.mkdirSync(OUT_DIR, { recursive: true });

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
  await page.waitForTimeout(200);
}

async function measureOverflow(page) {
  return page.evaluate(() => {
    const innerWidth = window.innerWidth;
    const scrollWidth = document.documentElement.scrollWidth;
    return {
      innerWidth,
      scrollWidth,
      overflowPx: Math.max(0, scrollWidth - innerWidth),
    };
  });
}

async function snap(page, name, theme, viewport, failures, results, opts = {}) {
  await page.setViewportSize(viewport);
  await setTheme(page, theme);
  await page.waitForTimeout(opts.waitMs ?? 450);
  const metrics = await measureOverflow(page);
  const fileName = `${name}-${viewport.width}-${theme}.png`;
  await page.screenshot({
    path: path.join(OUT_DIR, fileName),
    fullPage: Boolean(opts.fullPage),
  });
  results.push({ view: name, width: viewport.width, theme, ...metrics, fileName });
  if (metrics.overflowPx > 1) {
    failures.push(`${fileName}: overflowPx=${metrics.overflowPx} (scrollWidth=${metrics.scrollWidth}, innerWidth=${metrics.innerWidth})`);
  }
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const failures = [];
  const results = [];

  try {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      permissions: ['geolocation'],
      geolocation: { latitude: 6.625, longitude: 3.361, accuracy: 18 },
    });
    const page = await context.newPage();

    // 1. Public Auth screens (Login + Register)
    await page.goto(`${BASE_URL}/login`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('input[type="password"]', { timeout: 15000 });
    await snap(page, 'login', 'dark', { width: 390, height: 844 }, failures, results);
    await snap(page, 'login', 'light', { width: 390, height: 844 }, failures, results);
    await snap(page, 'login', 'dark', { width: 1440, height: 900 }, failures, results);

    await page.goto(`${BASE_URL}/register`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('input[type="password"]', { timeout: 15000 });
    await snap(page, 'register', 'dark', { width: 390, height: 844 }, failures, results);

    // Register ephemeral test account (never touches real user data)
    const ts = Date.now();
    await page.getByPlaceholder('Kiyotaka').fill(`D6 Verify ${ts}`);
    await page.getByPlaceholder('trainee@roomzero.org').fill(`d6_verify_${ts}@roomzero.test`);
    await page.locator('input[type="password"]').fill('TestPass123!');
    await page.getByRole('button', { name: /Begin Training/i }).click();
    await page.waitForURL((u) => !u.pathname.includes('/register'), { timeout: 25000 });
    await page.waitForSelector('[data-testid="app-header"]', { timeout: 15000 });
    await page.waitForTimeout(700);

    // 2. Dashboard (390 dark/light, 1440 dark/light)
    await snap(page, 'dashboard', 'dark', { width: 390, height: 844 }, failures, results);
    await snap(page, 'dashboard', 'light', { width: 390, height: 844 }, failures, results);
    await snap(page, 'dashboard', 'dark', { width: 1440, height: 900 }, failures, results);
    await snap(page, 'dashboard', 'light', { width: 1440, height: 900 }, failures, results);

    // 3. CS Track (O8 + tabs)
    await page.goto(`${BASE_URL}/cs`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid="cs-today-strip"]', { timeout: 15000 });
    await snap(page, 'cs-mentor', 'dark', { width: 390, height: 844 }, failures, results);
    await snap(page, 'cs-mentor', 'light', { width: 390, height: 844 }, failures, results);
    await snap(page, 'cs-mentor', 'dark', { width: 1440, height: 900 }, failures, results);

    // 4. Drills
    await page.goto(`${BASE_URL}/drills`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid="app-header"]', { timeout: 15000 });
    await snap(page, 'drills', 'dark', { width: 390, height: 844 }, failures, results);
    await snap(page, 'drills', 'light', { width: 390, height: 844 }, failures, results);
    await snap(page, 'drills', 'dark', { width: 1440, height: 900 }, failures, results);

    // 5. Languages — French Dictation (O6 + O7)
    await page.goto(`${BASE_URL}/languages?lang=fr&mode=dictation`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid="lang-tab-fr"]', { timeout: 15000 });
    await page.waitForTimeout(500);
    await snap(page, 'languages-fr-dictation', 'dark', { width: 390, height: 844 }, failures, results, { fullPage: true });
    await snap(page, 'languages-fr-dictation', 'light', { width: 390, height: 844 }, failures, results, { fullPage: true });
    await snap(page, 'languages-fr-dictation', 'dark', { width: 1440, height: 900 }, failures, results);

    // Languages — French Write & Igbo
    await page.goto(`${BASE_URL}/languages?lang=fr&mode=write`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid="fr-mode-write"]', { timeout: 15000 });
    await snap(page, 'languages-fr-write', 'dark', { width: 390, height: 844 }, failures, results);

    await page.goto(`${BASE_URL}/languages?lang=ig`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid="lang-tab-ig"]', { timeout: 15000 });
    await snap(page, 'languages-igbo', 'dark', { width: 390, height: 844 }, failures, results);

    // 6. Body Forge — Weekly Split (O1), Catalogue (O3), Skill Tree (O2), Cardio (O4/O5), Fuel, Profile, Wellbeing
    await page.goto(`${BASE_URL}/bodyweight/weekly`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid="app-header"]', { timeout: 15000 });
    await page.waitForTimeout(600);
    await snap(page, 'bodyforge-weekly', 'dark', { width: 390, height: 844 }, failures, results);
    await snap(page, 'bodyforge-weekly', 'light', { width: 390, height: 844 }, failures, results);
    await snap(page, 'bodyforge-weekly', 'dark', { width: 1440, height: 900 }, failures, results);

    await page.goto(`${BASE_URL}/bodyweight/catalogue`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(700);
    await snap(page, 'bodyforge-catalogue', 'dark', { width: 390, height: 844 }, failures, results);
    await snap(page, 'bodyforge-catalogue', 'light', { width: 390, height: 844 }, failures, results);
    await snap(page, 'bodyforge-catalogue', 'dark', { width: 1440, height: 900 }, failures, results);

    await page.goto(`${BASE_URL}/bodyweight/skills`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(700);
    await snap(page, 'bodyforge-skills', 'dark', { width: 390, height: 844 }, failures, results);
    await snap(page, 'bodyforge-skills', 'dark', { width: 1440, height: 900 }, failures, results);

    await page.goto(`${BASE_URL}/bodyweight/cardio`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1000);
    await snap(page, 'bodyforge-cardio', 'dark', { width: 390, height: 844 }, failures, results, { fullPage: true });
    await snap(page, 'bodyforge-cardio', 'light', { width: 390, height: 844 }, failures, results, { fullPage: true });
    await snap(page, 'bodyforge-cardio', 'dark', { width: 1440, height: 900 }, failures, results);

    await page.goto(`${BASE_URL}/bodyweight/fuel`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(600);
    await snap(page, 'bodyforge-fuel', 'dark', { width: 390, height: 844 }, failures, results);

    await page.goto(`${BASE_URL}/bodyweight/profile`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(600);
    await snap(page, 'bodyforge-profile', 'dark', { width: 390, height: 844 }, failures, results);

    await page.goto(`${BASE_URL}/bodyweight/wellbeing`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(600);
    await snap(page, 'bodyforge-wellbeing', 'dark', { width: 390, height: 844 }, failures, results);

    // 7. Chess Lab — Setup, Focus Match, Learn, Puzzles
    await page.goto(`${BASE_URL}/chess`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('button:has-text("Start Crucible Match")', { timeout: 15000 });
    await snap(page, 'chess-setup', 'dark', { width: 390, height: 844 }, failures, results);
    await snap(page, 'chess-setup', 'light', { width: 390, height: 844 }, failures, results);
    await snap(page, 'chess-setup', 'dark', { width: 1440, height: 900 }, failures, results);
    await snap(page, 'chess-setup', 'light', { width: 1440, height: 900 }, failures, results);

    await page.locator('button.chess-tab-btn', { hasText: 'Learn' }).click();
    await page.waitForTimeout(500);
    await snap(page, 'chess-learn', 'dark', { width: 390, height: 844 }, failures, results);
    await snap(page, 'chess-learn', 'dark', { width: 1440, height: 900 }, failures, results);

    await page.locator('button.chess-tab-btn', { hasText: 'Play' }).click();
    await page.waitForTimeout(300);
    await page.getByRole('button', { name: /Start Crucible Match/i }).click();
    await page.waitForTimeout(700);
    await snap(page, 'chess-focus', 'dark', { width: 390, height: 844 }, failures, results);
    await snap(page, 'chess-focus', 'dark', { width: 1440, height: 900 }, failures, results);

    // 8. Calendar
    await page.goto(`${BASE_URL}/calendar`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid="calendar-add-event-btn"]', { timeout: 15000 });
    await snap(page, 'calendar', 'dark', { width: 390, height: 844 }, failures, results);
    await snap(page, 'calendar', 'light', { width: 390, height: 844 }, failures, results);
    await snap(page, 'calendar', 'dark', { width: 1440, height: 900 }, failures, results);

    // 9. Settings
    await page.goto(`${BASE_URL}/settings`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid="app-header"]', { timeout: 15000 });
    await page.waitForTimeout(500);
    await snap(page, 'settings', 'dark', { width: 390, height: 844 }, failures, results);
    await snap(page, 'settings', 'light', { width: 390, height: 844 }, failures, results);
    await snap(page, 'settings', 'dark', { width: 1440, height: 900 }, failures, results);

    console.log(JSON.stringify({ captured: results.length, failureCount: failures.length, failures }, null, 2));
    if (failures.length > 0) {
      throw new Error(`D6 verification detected horizontal overflow:\n${failures.join('\n')}`);
    }
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
