import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const BASE_URL = 'http://localhost:5174';
const SHOT_DIR =
  'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/cs_mentor_human_naira';

const RICH_MARKDOWN_FIXTURE = `Today I'd skip building any more tutorials and ship one tiny custom API for a Lagos SME. Based on roughly ₦280,000 in early client fixes at current FX, focusing beats chasing hype.

You can check [Paystack API docs](https://paystack.com/docs) for exact settlement rules. Let's look at your numbers and plan cleanly.

1. Keep core backend routes small:
   - \`POST /api/invoices\` with strict input checks
   - \`POST /api/webhooks/paystack\` verifying HMAC signatures
2. Ship a live demo URL before looking for another stack:
   - Deploy API on Render or a small VPS
   - Write a crisp two-paragraph README

> Focus on solving one concrete business bottleneck rather than cloning a generic dashboard.

\`\`\`js
const payoutNgn = Math.round(usdAmount * rateUsed);
\`\`\`

| Option | Naira Target Range | FX Exposure | Settlement Rail | Learning Curve | Verdict | Notes Across Markets |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Nigerian SME Paystack Automation | ₦150,000–₦450,000 | Low (NGN local) | Paystack / NIBSS | Low–Medium | Strong starter wedge | Fast local trust & WhatsApp referrals |
| US / Canada Remote Backend Retainer | ₦1,200,000–₦3,000,000 | High FX upside | Grey / Geegpay / Payoneer | High proof needed | Best Horizon 1 earner | Requires 2+ live deployed repos & tests |

\`\`\`stats
[{"label":"Net This Month","value":"₦250,000","hint":"Received minus Naira costs"},{"label":"Menace Score","value":"185","hint":"Relentless Apprentice"},{"label":"USD/NGN Ref","value":"₦1,400","hint":"Manual override rate"}]
\`\`\`

\`\`\`progress
{"title":"Progress Snapshot","items":[{"label":"Wealth Ladder","current":1,"target":10,"unit":"rung","caption":"Moved past Rung 0"},{"label":"Monthly Target","current":250000,"target":600000,"unit":"₦","caption":"Toward comfortable Naira baseline"}]}
\`\`\`

\`\`\`steps
{"title":"Today's Two-Hour Sprint","items":[{"label":"Initialize repo & validation route","detail":"Run npm init -y && npm i express zod","done":false},{"label":"Test Paystack webhook handler locally","detail":"Verify signature check rejects tampered payloads","done":false}]}
\`\`\`

\`\`\`timeline
{"title":"Three Horizons Roadmap","items":[{"when":"Months 0-6","title":"Horizon 1: Earn in Naira & FX","detail":"Ship client MVPs & reach ₦600k/mo","status":"current"},{"when":"Years 1-3","title":"Horizon 2: Owned SaaS Equity","detail":"Convert retainers into recurring B2B subscriptions","status":"upcoming"}]}
\`\`\`

\`\`\`chart
{"type":"bar","title":"Estimated Monthly Cashflow Trajectory","unit":"₦","data":[{"label":"M1","value":75000},{"label":"M2","value":180000},{"label":"M3","value":250000}]}
\`\`\`

\`\`\`callout
{"kind":"next-step","title":"Single Next Action","body":"Open your terminal, start a two-hour build timer, and get your first POST route passing before tonight."}
\`\`\`

\`\`\`stats
{ malformed_json_without_quotes: oops [
\`\`\`
`;

test.describe('CS Mentor Human Style, Rich UI Blocks & Naira First (2C) Verification', () => {
  test('Full UI & E2E verification across desktop, phone width, light/dark themes, rich blocks, streaming, and Naira ledger', async ({
    page,
  }) => {
    fs.mkdirSync(SHOT_DIR, { recursive: true });
    test.setTimeout(150000);

    const ts = Date.now();
    const email = `tg16_hngn_${ts}@roomzero.io`;

    // 1. Register cleanly
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto(`${BASE_URL}/register`, { waitUntil: 'domcontentloaded' });
    await page.getByPlaceholder('Kiyotaka').fill('Kiyotaka 2C');
    await page.getByPlaceholder('trainee@roomzero.org').fill(email);
    await page.locator('input[type="password"]').fill('StrongPass123!');
    await page.getByRole('button', { name: /Begin Training/i }).click();
    await page.waitForURL(`${BASE_URL}/`, { timeout: 25000 });

    const consoleErrors = [];
    const pageErrors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    // 2. Onboarding Naira baselines (Section 2C.C)
    await page.goto(`${BASE_URL}/cs`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('button', { name: 'Profile & Life' })).toBeVisible({ timeout: 15000 });
    await page.getByRole('button', { name: 'Profile & Life' }).click();
    await page.getByTestId('onboarding-living-cost-ngn').fill('180000');
    await page.getByTestId('onboarding-comfortable-income-ngn').fill('600000');
    await page.getByTestId('onboarding-annual-target-ngn').fill('7200000');
    await page.getByTestId('save-onboarding-btn').click();
    await expect(page.getByText('Completed')).toBeVisible({ timeout: 10000 });

    // 3. Ladder & Money Log (2C.A, 2C.B, 2C.C, 2C.D)
    await page.getByRole('button', { name: 'Ladder, Books & Models' }).click();
    await expect(page.getByTestId('wealth-ladder-summary')).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId('cs-wealth-library-panel')).toContainText('₦100,000');

    // Verify confirmation guard blocks celebration when unchecked
    await page.getByTestId('confirm-actually-received-checkbox').uncheck();
    await page.getByTestId('celebrate-proof-input').fill('Promised invoice only');
    await page.getByTestId('celebrate-rung-btn').click();
    await expect(page.getByTestId('rung-celebration-entry')).toHaveCount(0);

    // Check confirmation & celebrate cleanly
    await page.getByTestId('confirm-actually-received-checkbox').check();
    await page.getByTestId('celebrate-proof-input').fill('Cleared Naira payout for SME webhook fix');
    await page.getByTestId('celebrate-rung-btn').click();
    await expect(page.getByTestId('rung-celebration-entry').first()).toBeVisible({ timeout: 25000 });

    // Switch to Money Log (₦) tab
    await page.getByTestId('wlm-subtab-money').click();
    await expect(page.getByTestId('money-log-panel')).toBeVisible();

    // Log $200 USD received income with manual override ₦1,400 -> ₦280,000
    await page.getByTestId('money-currency-select').selectOption('USD');
    await page.getByTestId('money-amount-input').fill('200');
    await page.getByTestId('money-override-rate-input').fill('1400');
    await page.getByTestId('money-source-input').fill('US API Integration');
    await page.getByTestId('save-money-entry-btn').click();
    await expect(page.getByTestId('money-log-entry-row').first()).toContainText('₦280,000 ($200 at ₦1,400)', { timeout: 20000 });

    // Log ₦30,000 Power/Generator cost -> Net becomes ₦250,000
    await page.getByTestId('money-type-select').selectOption('cost');
    await page.getByTestId('money-currency-select').selectOption('NGN');
    await page.getByTestId('money-amount-input').fill('30000');
    await page.getByTestId('money-source-input').fill('Generator Fuel & Data');
    await page.getByTestId('save-money-entry-btn').click();
    await expect(page.getByTestId('money-monthly-net')).toContainText('₦250,000');
    await expect(page.getByTestId('cs-command-dashboard')).toContainText('₦250,000', { timeout: 15000 });
    await page.screenshot({ path: path.join(SHOT_DIR, 'hngn_money_ladder_light.png') });

    // 4. Gatekeeper converts USD input cleanly to Naira
    await page.getByRole('button', { name: 'Gatekeeper' }).click();
    await page.getByTestId('gatekeeper-title-input').fill('Custom Paystack B2B Webhook SaaS');
    await page.getByTestId('gatekeeper-income-input').fill('₦300,000/mo');
    await page.getByTestId('gatekeeper-desc-input').fill('Automated B2B settlement reconciliation for SMEs');
    await page.getByTestId('evaluate-opportunity-btn').click();
    await expect(page.getByTestId('latest-opportunity-verdict')).toBeVisible({ timeout: 25000 });
    await expect(page.getByTestId('latest-opportunity-verdict')).toContainText('₦300,000');

    // 5. Open AI Mentor Drawer & test real chunked streaming partial block + all 6 rich UI blocks + wide table + malformed block
    await page.route('**/api/v1/cs-mentor/threads/mock_thread_1/messages', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            thread: { _id: 'mock_thread_1', title: 'Human Style & Rich Blocks Test', messageCount: 2 },
            messages: [
              { _id: 'u_msg_1', role: 'user', content: 'What should I build next and compare payment options?' },
              {
                _id: 'a_msg_1',
                role: 'assistant',
                content: RICH_MARKDOWN_FIXTURE,
                sources: [{ title: 'Paystack Docs', url: 'https://paystack.com/docs' }],
              },
            ],
          },
        }),
      });
    });

    await page.evaluate((fixtureText) => {
      const origFetch = window.fetch.bind(window);
      window.fetch = async (url, init) => {
        if (typeof url === 'string' && url.includes('/cs-mentor/threads/mock_thread_1/messages')) {
          return new Response(
            JSON.stringify({
              success: true,
              data: {
                thread: { _id: 'mock_thread_1', title: 'Human Style & Rich Blocks Test', messageCount: 2 },
                messages: [
                  { _id: 'u_msg_1', role: 'user', content: 'What should I build next and compare payment options?' },
                  {
                    _id: 'a_msg_1',
                    role: 'assistant',
                    content: fixtureText,
                    sources: [{ title: 'Paystack Docs', url: 'https://paystack.com/docs' }],
                  },
                ],
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        if (typeof url === 'string' && url.includes('/cs-mentor/') && url.includes('/stream')) {
          const encoder = new TextEncoder();
          const stream = new ReadableStream({
            start(controller) {
              const evThread = `event: thread\ndata: ${JSON.stringify({
                thread: { _id: 'mock_thread_1', title: 'Human Style & Rich Blocks Test', messageCount: 2 },
                userMessage: { _id: 'u_msg_1', role: 'user', content: 'Test rich rendering' },
              })}\n\n`;
              const partialChunk = `Sure, let me look at that.\n\n\`\`\`callout\n{"kind":"tip","title":"Holding`;
              const evChunk1 = `event: delta\ndata: ${JSON.stringify({ delta: partialChunk })}\n\n`;
              controller.enqueue(encoder.encode(evThread + evChunk1));

              setTimeout(() => {
                // Reset delta stream by emitting done with full cleaned fixture after verifying streaming placeholder
                const evChunk2 = `event: delta\ndata: ${JSON.stringify({ delta: '..."}\n```' })}\n\n`;
                const evDone = `event: done\ndata: ${JSON.stringify({
                  assistantMessage: {
                    _id: 'a_msg_1',
                    role: 'assistant',
                    content: fixtureText,
                    sources: [{ title: 'Paystack Docs', url: 'https://paystack.com/docs' }],
                  },
                })}\n\n`;
                controller.enqueue(encoder.encode(evChunk2 + evDone));
                controller.close();
              }, 750);
            },
          });
          return new Response(stream, {
            status: 200,
            headers: { 'Content-Type': 'text/event-stream; charset=utf-8' },
          });
        }
        return origFetch(url, init);
      };
    }, RICH_MARKDOWN_FIXTURE);

    await page.getByTestId('open-cs-mentor-btn').click();
    await expect(page.getByTestId('cs-mentor-drawer')).toBeVisible();
    await page.getByTestId('mentor-chat-input').fill('What should I build next and compare payment options?');
    await page.getByTestId('mentor-send-btn').click();

    // Verify smooth unclosed-fence streaming placeholder BEFORE stream finishes
    await expect(page.getByTestId('rich-streaming-callout')).toBeVisible({ timeout: 5000 });
    await expect(page.getByTestId('mentor-streaming-bubble')).not.toContainText('{"kind":"tip"');

    // Verify all 6 rich blocks + fallback rendered cleanly without raw fences
    const msgContainer = page.getByTestId('cs-mentor-rich-message').first();
    await expect(msgContainer).toBeVisible({ timeout: 10000 });
    await expect(page.getByTestId('rich-block-stats')).toBeVisible();
    await expect(page.getByTestId('rich-block-progress')).toBeVisible();
    await expect(page.getByTestId('rich-block-steps')).toBeVisible();
    await expect(page.getByTestId('rich-block-timeline')).toBeVisible();
    await expect(page.getByTestId('rich-block-chart')).toBeVisible();
    await expect(page.getByTestId('rich-block-callout')).toBeVisible();
    await expect(page.getByTestId('rich-fallback-stats')).toBeVisible();

    // Verify interactive step checkbox toggles cleanly
    await page.getByTestId('rich-step-item-0').click();
    await expect(page.getByTestId('rich-step-item-0')).toHaveClass(/line-through/);

    // Verify markdown table & safe external link
    await expect(msgContainer.locator('table')).toBeVisible();
    const docLink = msgContainer.locator('a', { hasText: 'Paystack API docs' });
    await expect(docLink).toHaveAttribute('target', '_blank');
    await expect(docLink).toHaveAttribute('rel', 'noopener noreferrer');

    // Confirm no raw markdown/fence markers visible
    const visibleText = await msgContainer.innerText();
    expect(visibleText).not.toContain('```callout');
    expect(visibleText).not.toContain('| --- |');

    // Light Desktop Screenshot
    await page.screenshot({ path: path.join(SHOT_DIR, 'hngn_mentor_rich_light_desktop.png') });

    // 6. Test Dark Theme (close right-hand drawer briefly so navbar theme toggle is uncovered, then reopen saved message!)
    await page.getByTestId('close-mentor-drawer-btn').click();
    await page.getByRole('button', { name: 'Toggle theme' }).click();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await page.getByTestId('open-cs-mentor-btn').click();
    await expect(page.getByTestId('cs-mentor-drawer')).toBeVisible();
    await page.screenshot({ path: path.join(SHOT_DIR, 'hngn_mentor_rich_dark_desktop.png') });

    // 7. Test Phone Width (375x812) - ensure no drawer horizontal breakage & wide table scrolls cleanly
    await page.setViewportSize({ width: 375, height: 812 });
    const drawerOverflow = await page.evaluate(() => {
      const drawer = document.querySelector('[data-testid="cs-mentor-drawer"]');
      return drawer ? drawer.scrollWidth > drawer.clientWidth + 4 : false;
    });
    expect(drawerOverflow).toBe(false);
    await page.screenshot({ path: path.join(SHOT_DIR, 'hngn_mentor_rich_dark_phone.png') });

    await page.getByTestId('close-mentor-drawer-btn').click();
    await page.setViewportSize({ width: 1280, height: 860 });

    // Verify unrelated Calendar route still renders cleanly
    await page.goto(`${BASE_URL}/calendar`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('calendar-page')).toBeVisible({ timeout: 15000 });

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
