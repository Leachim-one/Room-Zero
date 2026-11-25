import { test, expect } from '@playwright/test';

async function registerAndOpenCardio(page, tag, initGeoFn) {
  if (initGeoFn) {
    await page.addInitScript(initGeoFn);
  }
  const email = `a9_${tag}_${Date.now()}_${Math.floor(Math.random() * 10000)}@roomzero.test`;
  const password = 'Password123!';
  await page.goto('/register');
  await page.getByPlaceholder('Kiyotaka').fill(`A9 ${tag}`);
  await page.getByPlaceholder('trainee@roomzero.org').fill(email);
  await page.locator('input[type="password"]').fill(password);
  await page.getByRole('button', { name: /Begin Training/i }).click();
  await page.waitForURL((u) => !u.pathname.includes('/register'), { timeout: 25000 });
  await page.evaluate(() => {
    localStorage.setItem('cardio_safety_dismissed', 'true');
  });
}

test.describe('Phase A9: Cardio GPS Re-Acquisition, Accuracy Gate & Recalibrate', () => {
  test('recovers from 5km bogus initial jump via Retry location without reload and supports live Recalibrate', async ({
    browser,
  }) => {
    test.setTimeout(90000);
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();

    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await registerAndOpenCardio(page, 'retry_flow', () => {
      window.__geoCalls = { watchCount: 0, requestAttempt: 0 };
      Object.defineProperty(navigator, 'geolocation', {
        configurable: true,
        value: {
          getCurrentPosition: () => {
            // Left passive so watchPosition sequence drives the progressive scenario cleanly
          },
          watchPosition: (ok) => {
            window.__geoCalls.watchCount += 1;
            const callIdx = window.__geoCalls.watchCount;
            setTimeout(() => {
              if (callIdx === 1) {
                // First attempt: ~5.7 km off from last known area + coarse accuracy
                ok({
                  coords: {
                    latitude: 6.685,
                    longitude: 3.3687,
                    accuracy: 180,
                    heading: 0,
                    speed: 0,
                  },
                  timestamp: Date.now(),
                });
              } else {
                // Retry attempt (and live recalibrate watch): accurate 14m fix in real neighborhood
                ok({
                  coords: {
                    latitude: 6.6336,
                    longitude: 3.3688,
                    accuracy: 14,
                    heading: 90,
                    speed: 2.8,
                  },
                  timestamp: Date.now(),
                });
              }
            }, 60);
            return callIdx;
          },
          clearWatch: () => {},
        },
      });
    });

    // Seed last known accurate location from prior session in Omole Phase 1
    await page.evaluate(() => {
      localStorage.setItem('rz_cardio_last_good_coords_v1', JSON.stringify([6.6335, 3.3687]));
    });

    await page.goto('/bodyweight/cardio');
    await page.waitForSelector('[data-testid="cardio-request-location-btn"]', { timeout: 20000 });
    await page.locator('[data-testid="mode-btn-free"]').click();
    await page.locator('[data-testid="cardio-request-location-btn"]').click();

    // Attempt 1 flags the ~5.7km jump + coarse accuracy and blocks Start Run
    await expect(page.locator('[data-testid="cardio-gps-advisory-banner"]')).toContainText(
      'This looks approximate — move outdoors or enable precise location',
      { timeout: 10000 }
    );
    await expect(page.locator('[data-testid="cardio-start-free-run-btn"]')).toBeDisabled();

    // Retry location WITHOUT reloading page -> locks onto 14m fix and unblocks Start Run
    await page.locator('[data-testid="cardio-retry-location-btn"]').click();
    await expect(page.locator('[data-testid="gps-status-label"]')).toContainText('LOCKED', {
      timeout: 10000,
    });
    await expect(page.locator('[data-testid="gps-status-label"]')).toContainText('14m');
    await expect(page.locator('[data-testid="cardio-gps-advisory-banner"]')).toContainText(
      'GPS locked (±14m)'
    );
    await expect(page.locator('[data-testid="cardio-start-free-run-btn"]')).toBeEnabled();

    // Launch Free Run and verify in-run Recalibrate restarts geolocation watch cleanly
    await page.locator('[data-testid="cardio-start-free-run-btn"]').click();
    await page.waitForSelector('[data-testid="cardio-live-screen"]', { timeout: 15000 });
    const watchesBeforeRecal = await page.evaluate(() => window.__geoCalls.watchCount);

    await expect(page.locator('[data-testid="cardio-recalibrate-btn"]')).toBeVisible();
    await page.locator('[data-testid="cardio-recalibrate-btn"]').click();
    await expect(page.locator('[data-testid="cardio-recalibrate-notice"]')).toBeVisible();

    const watchesAfterRecal = await page.evaluate(() => window.__geoCalls.watchCount);
    expect(watchesAfterRecal).toBeGreaterThan(watchesBeforeRecal);
    expect(pageErrors).toEqual([]);

    await context.close();
  });

  test('blocks start on 180m coarse GPS and lets user tap map to pin exact start point', async ({
    browser,
  }) => {
    test.setTimeout(90000);
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();

    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await registerAndOpenCardio(page, 'coarse_pin', () => {
      Object.defineProperty(navigator, 'geolocation', {
        configurable: true,
        value: {
          getCurrentPosition: (ok) => {
            ok({
              coords: { latitude: 6.6335, longitude: 3.3687, accuracy: 180 },
              timestamp: Date.now(),
            });
          },
          watchPosition: () => 1,
          clearWatch: () => {},
        },
      });
    });

    await page.goto('/bodyweight/cardio');
    await page.waitForSelector('[data-testid="cardio-request-location-btn"]', { timeout: 20000 });
    await page.locator('[data-testid="mode-btn-free"]').click();
    await page.locator('[data-testid="cardio-request-location-btn"]').click();

    await expect(page.locator('[data-testid="cardio-gps-advisory-banner"]')).toContainText(
      'Locking GPS, accuracy 180m',
      { timeout: 10000 }
    );
    await expect(page.locator('[data-testid="cardio-gps-advisory-banner"]')).toContainText(
      'This looks approximate — move outdoors or enable precise location'
    );
    await expect(page.locator('[data-testid="cardio-start-free-run-btn"]')).toBeDisabled();

    await expect(page.locator('[data-testid="cardio-set-start-map-btn"]')).toBeVisible();
    await page.locator('[data-testid="cardio-set-start-map-btn"]').click();

    // Tap the map canvas to pin manual start point
    const mapRoot = page.locator('[data-testid="cardio-vector-map-root"]');
    await expect(mapRoot).toBeVisible();
    await page.waitForTimeout(1000);
    const box = await mapRoot.boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.click(box.x + box.width * 0.48, box.y + box.height * 0.45);

    await expect(page.locator('[data-testid="gps-status-label"]')).toContainText('START PINNED ON MAP', {
      timeout: 10000,
    });
    await expect(page.locator('[data-testid="cardio-start-free-run-btn"]')).toBeEnabled();
    expect(pageErrors).toEqual([]);

    await context.close();
  });
});
