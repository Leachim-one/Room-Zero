const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  const timestamp = Date.now();
  await page.goto('http://localhost:5174/register');
  await page.fill('input[type="text"]', 'VP Test ' + timestamp);
  await page.fill('input[type="email"]', 'vp_' + timestamp + '@example.com');
  await page.fill('input[type="password"]', 'Password123!');
  await page.click('button[type="submit"]');
  await page.waitForURL('http://localhost:5174/', { timeout: 30000 });

  await page.goto('http://localhost:5174/bodyweight');
  await page.waitForLoadState('networkidle');

  const viewports = [
    { name: 'Desktop 1080p', width: 1920, height: 1080 },
    { name: 'Laptop HD', width: 1536, height: 730 },
    { name: 'Laptop Typical', width: 1366, height: 657 },
    { name: 'Small Laptop', width: 1280, height: 720 },
    { name: 'Tablet Landscape', width: 1024, height: 768 },
    { name: 'Tablet Portrait', width: 768, height: 1024 },
    { name: 'Mobile Phone', width: 390, height: 844 },
    { name: 'Narrow Mobile', width: 360, height: 640 },
  ];

  console.log('--- VIEWPORT OVERFLOW CHECK ---');
  let anyOverflow = false;

  for (const vp of viewports) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.waitForTimeout(400);

    const metrics = await page.evaluate(() => {
      const clientWidth = document.documentElement.clientWidth;
      const scrollWidth = document.documentElement.scrollWidth;
      const isOverflowing = scrollWidth > clientWidth;
      return { clientWidth, scrollWidth, isOverflowing };
    });

    console.log(
      `${vp.name.padEnd(18)} (${vp.width}x${vp.height}): clientWidth=${metrics.clientWidth}, scrollWidth=${metrics.scrollWidth}, overflow=${metrics.isOverflowing ? 'FAIL' : 'PASS'}`
    );

    if (metrics.isOverflowing) anyOverflow = true;
  }

  console.log('\n--- DEEP LINKS & BACK/FORWARD TEST ---');
  const deepLinks = [
    { url: '/bodyweight/fuel', expectedTab: 'Fuel & Macros' },
    { url: '/bodyweight/wellbeing', expectedTab: 'Wellbeing' },
    { url: '/bodyweight/workout', expectedTab: 'Workout Chamber' },
    { url: '/bodyweight/catalogue', expectedTab: 'Catalogue' },
    { url: '/bodyweight/progress', expectedTab: 'PRs & Volume' },
    { url: '/bodyweight/profile', expectedTab: 'Profile & Goals' },
    { url: '/bodyweight/weekly', expectedTab: 'Weekly Split' },
    { url: '/bodyweight', expectedTab: 'Weekly Split' },
  ];

  for (const dl of deepLinks) {
    await page.goto('http://localhost:5174' + dl.url);
    await page.waitForLoadState('networkidle');
    const titleOrCard = await page.evaluate(() => {
      const bodyText = document.body.innerText;
      const isWeekly = bodyText.includes('Internship Schedule Matrix') || !!document.querySelector('[data-testid="launch-voice-player-btn"]');
      const isWorkout = bodyText.includes('Workout Chamber Ready') || bodyText.includes('Workout Logged');
      const isFuel = bodyText.includes('Nutrition & Fuel Intelligence') || bodyText.includes('Macronutrient Protocol');
      const isWellbeing = !!document.querySelector('[data-testid="wellbeing-tab-container"]') || bodyText.includes('Wellbeing & Biomechanical Telemetry');
      const isCatalogue = bodyText.includes('Exercise Catalogue') || bodyText.includes('Progression Registry');
      const isStats = bodyText.includes('PRs & Calisthenic Volume') || bodyText.includes('Personal Records');
      const isProfile = bodyText.includes('Athlete Profile') || bodyText.includes('Trainee Biometrics');
      return { isWeekly, isWorkout, isFuel, isWellbeing, isCatalogue, isStats, isProfile, url: window.location.pathname };
    });
    console.log(`Deep Link ${dl.url.padEnd(24)} -> Current Path: ${titleOrCard.url}`);
  }

  // Back / Forward test
  console.log('\n--- BROWSER BACK / FORWARD NAVIGATION ---');
  await page.goto('http://localhost:5174/bodyweight/weekly');
  await page.waitForLoadState('networkidle');
  await page.click('button:has-text("Fuel & Macros")');
  await page.waitForURL('**/bodyweight/fuel');
  console.log('Clicked Fuel & Macros ->', page.url());

  await page.goBack();
  await page.waitForURL('**/bodyweight/weekly');
  console.log('Navigated Back ->', page.url());

  await page.goForward();
  await page.waitForURL('**/bodyweight/fuel');
  console.log('Navigated Forward ->', page.url());

  await browser.close();

  if (anyOverflow) {
    console.error('FAILED: One or more viewports overflowed!');
    process.exit(1);
  } else {
    console.log('\nSUCCESS: All viewports pass zero horizontal scroll!');
  }
})();
