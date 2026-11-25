const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const EVIDENCE_DIR = 'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/fixC';

(async () => {
  fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  const timestamp = Date.now();
  await page.goto('http://localhost:5174/register');
  await page.fill('input[type="text"]', 'FixC Repro ' + timestamp);
  await page.fill('input[type="email"]', 'fixc_repro_' + timestamp + '@example.com');
  await page.fill('input[type="password"]', 'Password123!');
  await page.click('button[type="submit"]');
  await page.waitForURL('http://localhost:5174/', { timeout: 30000 });

  const testCases = [
    { name: '1920x1080_100', width: 1920, height: 1080, dsf: 1 },
    { name: '1366x657_100', width: 1366, height: 657, dsf: 1 },
    { name: '1280x720_125', width: Math.round(1280 / 1.25), height: Math.round(720 / 1.25), dsf: 1.25 },
    { name: '1280x720_150', width: Math.round(1280 / 1.5), height: Math.round(720 / 1.5), dsf: 1.5 },
    { name: '1024x768_100', width: 1024, height: 768, dsf: 1 },
    { name: '390x844_mobile_portrait', width: 390, height: 844, dsf: 1 },
    { name: '844x390_mobile_landscape', width: 844, height: 390, dsf: 1 },
  ];

  console.log('--- REPRODUCING FIX-C MODAL CLIPPING ---');

  for (const tc of testCases) {
    const subContext = await browser.newContext({
      viewport: { width: tc.width, height: tc.height },
      deviceScaleFactor: tc.dsf,
    });
    // share cookies
    await subContext.addCookies(await context.cookies());
    const subPage = await subContext.newPage();

    await subPage.goto('http://localhost:5174/bodyweight');
    await subPage.waitForLoadState('networkidle');

    // Open Daily Check-In Modal
    await subPage.click('button[data-testid="daily-checkin-btn"]');
    await subPage.waitForTimeout(500);

    const measurements = await subPage.evaluate((vpHeight) => {
      const modal = document.querySelector('form') || document.querySelector('.max-w-xl');
      const header = Array.from(document.querySelectorAll('h3')).find(h => h.textContent.includes('Daily Biometric')) || (modal ? modal.querySelector('div') : null);
      const submitBtn = document.querySelector('button[data-testid="submit-checkin-btn"]');

      const modalRect = modal ? modal.getBoundingClientRect() : null;
      const headerRect = header ? header.getBoundingClientRect() : null;
      const submitRect = submitBtn ? submitBtn.getBoundingClientRect() : null;

      const bodyOverflow = window.getComputedStyle(document.body).overflow;

      return {
        viewportHeight: vpHeight,
        modalHeight: modalRect ? modalRect.height : 0,
        modalTop: modalRect ? modalRect.top : 0,
        modalBottom: modalRect ? modalRect.bottom : 0,
        headerTop: headerRect ? headerRect.top : 0,
        submitBottom: submitRect ? submitRect.bottom : 0,
        isHeaderClipped: headerRect ? headerRect.top < 0 : false,
        isSubmitClipped: submitRect ? submitRect.bottom > vpHeight : false,
        bodyOverflow,
      };
    }, tc.height);

    console.log(`[${tc.name}]: Viewport H=${tc.height}px | Modal H=${measurements.modalHeight}px | HeaderTop=${measurements.headerTop}px (clipped: ${measurements.isHeaderClipped}) | SubmitBottom=${measurements.submitBottom}px (clipped: ${measurements.isSubmitClipped}) | BodyOverflow=${measurements.bodyOverflow}`);

    await subPage.screenshot({ path: path.join(EVIDENCE_DIR, `repro_${tc.name}.png`) });
    await subContext.close();
  }

  await browser.close();
})();
