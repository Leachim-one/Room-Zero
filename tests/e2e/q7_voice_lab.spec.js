import { test, expect } from '@playwright/test';

test.describe('Phase Q7 (R12): Free Human-Sounding Voices, Natural Voice Ranking & Settings Voice Lab E2E', () => {
  test('verifies Voice Lab card on /settings, 4 free engine candidates, 4 coaching personas, Preview Human Voice synthesis, Blind A/B evaluation drawer, and speed sync without Microsoft David lock-in', async ({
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

    await page.setViewportSize({ width: 1440, height: 900 });
    const email = `q7_voicelab_${Date.now()}@roomzero.test`;
    await page.goto('/register');
    await page.getByPlaceholder('Kiyotaka').fill('Q7 Voice Trainee');
    await page.getByPlaceholder('trainee@roomzero.org').fill(email);
    await page.locator('input[type="password"]').fill('TestPass123!');
    await page.getByRole('button', { name: /Begin Training/i }).click();
    await page.waitForURL((u) => !u.pathname.includes('/register'), { timeout: 25000 });
    capturing = true;

    // 1. Navigate to /settings and verify Human Voice Lab card
    await page.goto('/settings');
    const voiceCard = page.getByTestId('voice-lab-card');
    await voiceCard.waitFor({ state: 'visible', timeout: 20000 });
    await expect(voiceCard).toContainText('Human Voice Lab & Neural TTS Engine');
    await expect(page.getByTestId('voice-lab-active-voice-badge')).not.toContainText('Microsoft David');

    // Verify all 4 free voice engines are rendered and selectable
    await expect(page.getByTestId('voice-engine-option-browser_natural')).toBeVisible();
    await expect(page.getByTestId('voice-engine-option-groq_orpheus')).toBeVisible();
    await expect(page.getByTestId('voice-engine-option-kokoro_wasm')).toBeVisible();
    await expect(page.getByTestId('voice-engine-option-piper_wasm')).toBeVisible();

    // Switch persona to Mentor (Troy) and engine to Kokoro Warm Neural Profile
    await page.getByTestId('voice-persona-mentor').click();
    await page.getByTestId('voice-engine-option-kokoro_wasm').click();

    // Preview Human Voice and verify status telemetry
    await page.getByTestId('voice-lab-preview-btn').click();
    const previewStatus = page.getByTestId('voice-lab-preview-status');
    await previewStatus.waitFor({ state: 'visible', timeout: 10000 });
    await expect(previewStatus).toContainText(/Troy|kokoro_wasm|Synthesizing|Played/i);

    // 2. Open Blind A/B comparison drawer and pick Candidate A
    await page.getByTestId('voice-lab-ab-toggle').click();
    const abPanel = page.getByTestId('voice-lab-ab-panel');
    await abPanel.waitFor({ state: 'visible', timeout: 10000 });
    await page.getByTestId('voice-lab-ab-play-a').click();
    await page.getByTestId('voice-lab-ab-pick-a').click();
    await expect(page.getByTestId('voice-lab-ab-winner')).toContainText('Candidate A selected');

    // 3. Click global TTS Voice Speed 1.25x and verify it syncs into bf_guided_settings_v1
    await page.getByTestId('pref-voice-1.25').click();
    const syncedRate = await page.evaluate(() => {
      const raw = localStorage.getItem('bf_guided_settings_v1');
      return raw ? JSON.parse(raw).speechRate : null;
    });
    expect(syncedRate).toBe(1.25);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedApiRequests).toEqual([]);
  });
});
