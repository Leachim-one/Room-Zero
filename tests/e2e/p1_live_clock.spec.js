import { test, expect } from '@playwright/test';

function parseClockToSeconds(label) {
  const m12 = String(label || '').match(/(\d{1,2}):(\d{2}):(\d{2})\s*(AM|PM)?/i);
  if (!m12) return null;
  let hh = Number(m12[1]);
  const mm = Number(m12[2]);
  const ss = Number(m12[3]);
  const ampm = m12[4]?.toUpperCase();
  if (ampm === 'PM' && hh < 12) hh += 12;
  if (ampm === 'AM' && hh === 12) hh = 0;
  return hh * 3600 + mm * 60 + ss;
}

function parseElapsedSeconds(text) {
  const m = String(text || '').match(/(\d{1,3}):(\d{2})/);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

function getLagosNowSeconds() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Lagos',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(new Date());
  const byType = Object.fromEntries(parts.map((p) => [p.type, Number(p.value)]));
  return byType.hour * 3600 + byType.minute * 60 + byType.second;
}

test.describe('Phase P1 Live Clock Everywhere E2E', () => {
  test('CS Track clock ticks continuously without refresh, survives navigation, and Writing Elapsed flows', async ({
    page,
  }) => {
    test.setTimeout(90000);

    const consoleErrors = [];
    const pageErrors = [];
    const failedApiRequests = [];
    let capturing = false;

    page.on('console', (msg) => {
      if (capturing && msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => {
      if (capturing) pageErrors.push(err.message);
    });
    page.on('response', (resp) => {
      if (capturing && resp.url().includes('localhost:5000') && resp.status() >= 400) {
        failedApiRequests.push(`${resp.status()} ${resp.url()}`);
      }
    });

    const uniqueEmail = `p1_live_e2e_${Date.now()}@roomzero.test`;
    await page.setViewportSize({ width: 1280, height: 860 });

    const timeResponsePromise = page.waitForResponse(
      (resp) => resp.url().includes('/api/v1/time') && resp.status() === 200,
      { timeout: 20000 }
    );

    await page.goto('/register');
    await timeResponsePromise;

    await page.getByPlaceholder('Kiyotaka').fill('P1 Clock User');
    await page.getByPlaceholder('trainee@roomzero.org').fill(uniqueEmail);
    await page.locator('input[type="password"]').fill('TestPass123!');
    await page.getByRole('button', { name: /Begin Training/i }).click();
    await page.waitForURL((u) => !u.pathname.includes('/register'), { timeout: 20000 });

    // Start strict error capture across all authenticated pages touched in P1
    capturing = true;

    // 1. Open CS Track and observe clock advance with ZERO interaction
    await page.goto('/cs');
    const clockLoc = page.getByTestId('cs-authoritative-clock');
    await expect(clockLoc).toBeVisible({ timeout: 20000 });

    const clockTextT0 = (await clockLoc.innerText()).trim();
    const secT0 = parseClockToSeconds(clockTextT0);
    expect(secT0, `Expected HH:MM:SS clock in "${clockTextT0}"`).not.toBeNull();

    // Compare against current Africa/Lagos wall time within +-120s (wrapping midnight safely)
    const lagosNow = getLagosNowSeconds();
    const diffMod = Math.min(
      Math.abs(secT0 - lagosNow),
      86400 - Math.abs(secT0 - lagosNow)
    );
    expect(diffMod).toBeLessThan(120);

    await page.waitForTimeout(2500);
    const clockTextT1 = (await clockLoc.innerText()).trim();
    expect(clockTextT1).not.toBe(clockTextT0);

    // 2. Navigate away to Calendar and back to CS -> clock keeps flowing cleanly
    await page.getByTestId('nav-calendar').click();
    await expect(page).toHaveURL(/\/calendar/);
    await expect(page.locator('h1')).toBeVisible({ timeout: 15000 });
    await page.waitForTimeout(1500);

    await page.getByTestId('nav-cs').click();
    await expect(clockLoc).toBeVisible({ timeout: 15000 });
    const clockTextNavReturn0 = (await clockLoc.innerText()).trim();
    await page.waitForTimeout(2300);
    const clockTextNavReturn1 = (await clockLoc.innerText()).trim();
    expect(clockTextNavReturn1).not.toBe(clockTextNavReturn0);

    // 3. Navigate via /writing redirect to Languages -> Write & verify Elapsed counter flows without interaction
    await page.goto('/writing');
    await expect(page).toHaveURL(/\/languages\?lang=fr&mode=write/);
    const elapsedBadge = page.getByTestId('writing-elapsed-pill');
    await expect(elapsedBadge).toBeVisible({ timeout: 20000 });

    const elapsed0 = parseElapsedSeconds(await elapsedBadge.innerText());
    await page.waitForTimeout(2300);
    const elapsed1 = parseElapsedSeconds(await elapsedBadge.innerText());
    expect(elapsed0).not.toBeNull();
    expect(elapsed1).toBeGreaterThan(elapsed0);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedApiRequests).toEqual([]);
  });
});
