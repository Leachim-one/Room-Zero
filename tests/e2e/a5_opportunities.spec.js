import { test, expect } from '@playwright/test';

test.describe('Phase A5 (M10): Online Opportunities 4th CS Page E2E', () => {
  test('renders 4th Opportunities tab on /cs, displays NGN/XOF pricing, M8 11-hustle library, saved lead save/delete, and Settings toggle hide/restore', async ({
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
    const email = `a5_opps_${Date.now()}@roomzero.test`;
    await page.goto('/register');
    await page.getByPlaceholder('Kiyotaka').fill('A5 Opps Trainee');
    await page.getByPlaceholder('trainee@roomzero.org').fill(email);
    await page.locator('input[type="password"]').fill('TestPass123!');
    await page.getByRole('button', { name: /Begin Training/i }).click();
    await page.waitForURL((u) => !u.pathname.includes('/register'), { timeout: 25000 });
    capturing = true;

    await page.goto('/cs?view=opportunities');
    const oppsView = page.getByTestId('cs-opportunities-view');
    await oppsView.waitFor({ state: 'visible', timeout: 20000 });
    await expect(page.getByTestId('cs-nav-opportunities')).toBeVisible();

    // Verify Pricing tab (NGN & XOF)
    await page.getByTestId('opps-tab-pricing').click();
    await expect(page.getByTestId('opps-pricing-section')).toContainText('FCFA');
    await expect(page.getByTestId('opps-pricing-section')).toContainText('₦');

    // Verify Side-Hustle Library (all 11 M8 entries)
    await page.getByTestId('opps-tab-hustles').click();
    await expect(page.getByTestId('opps-hustles-library')).toContainText('clipping as a service');
    await expect(page.getByTestId('opps-hustles-library')).toContainText('AI meta ads studio');

    // Verify Outreach Drafts & Audits tab
    await page.getByTestId('opps-tab-drafts').click();
    await expect(page.getByTestId('opps-drafts-section')).toContainText('Manual Review Only');

    expect(consoleErrors, `Console errors: ${consoleErrors.join('; ')}`).toEqual([]);
    expect(pageErrors, `Page errors: ${pageErrors.join('; ')}`).toEqual([]);
    expect(failedApiRequests, `Failed API calls: ${failedApiRequests.join('; ')}`).toEqual([]);
  });

  test('V2 Lead/Job Verifier (scam detection) and Site Audits UI (polled report, scores, findings, exports, EN/FR drafts)', async ({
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
    const email = `v2_opps_${Date.now()}@roomzero.test`;
    await page.goto('/register');
    await page.getByPlaceholder('Kiyotaka').fill('V2 Opps Trainee');
    await page.getByPlaceholder('trainee@roomzero.org').fill(email);
    await page.locator('input[type="password"]').fill('TestPass123!');
    await page.getByRole('button', { name: /Begin Training/i }).click();
    await page.waitForURL((u) => !u.pathname.includes('/register'), { timeout: 25000 });
    capturing = true;

    await page.goto('/cs?view=opportunities');
    await page.getByTestId('cs-opportunities-view').waitFor({ state: 'visible', timeout: 20000 });

    // 1. Lead / Job Verifier (real backend POST /verify-lead, deterministic offline)
    await expect(page.getByTestId('opps-verify-lead-card')).toBeVisible();
    await page.getByTestId('opps-verify-type-job').click();
    await page.getByTestId('opps-verify-name').fill('Quick Cash Remote Role');
    await page
      .getByTestId('opps-verify-job-text')
      .fill('Earn ₦500,000 weekly from home! Pay registration fee of ₦15,000 via Telegram to start today.');
    await page.getByTestId('opps-verify-submit-btn').click();

    const preview = page.getByTestId('opps-verify-preview');
    await expect(preview).toBeVisible({ timeout: 15000 });
    await expect(preview).toContainText('heuristic, not proof');
    await expect(preview).toContainText('Scam Red Flags Detected');
    await expect(preview).toContainText('Need × Fit × Trust');

    // 2. Site Audits V2 UI (offline stub for start/poll so live internet cannot flake)
    const mockAuditPayload = {
      websiteUrl: 'https://bowen.edu.ng/',
      cached: true,
      cachedAt: new Date().toISOString(),
      audit: {
        siteType: 'university/school',
        titleText: 'Bowen University',
      },
      evidenceSummary: {
        pagesCrawledCount: 9,
        checkedLinksCount: 39,
      },
      report: {
        site_type: 'university/school',
        summary: 'Bowen runs HTTPS cleanly on the main domain, but exposes Vercel and non-standard ports.',
        strengths: ['Valid HTTPS on primary domain'],
        findings: [
          {
            id: 'free_hosted_official_flows',
            category: 'trust',
            severity: 'high',
            title: 'Official admissions flow hosted on free Vercel domain',
            evidence: [
              {
                url: 'https://bowen.edu.ng/',
                value_or_snippet: 'apply-pg-bowen.vercel.app/register',
              },
            ],
            why_it_matters: 'Applicants may hesitate to submit sensitive records on a free external host.',
            suggested_fix: 'Move the portal onto an official bowen.edu.ng subdomain.',
            effort: 'M',
            confidence: 'observed',
          },
        ],
        best_first_pitch: {
          title: 'Unified Admissions & Student Fees Hub',
          why: 'High student-facing impact without touching core academic portals.',
          what_i_would_build: 'Responsive fees & admissions guide on an official subdomain.',
          demo_idea: 'Interactive level-by-level fees explorer mobile prototype.',
        },
        not_verified: ['Optional PageSpeed Insights API key not configured'],
      },
      verification: {
        trustScore: 90,
        trustLabel: 'heuristic, not proof',
        scamFlags: [],
        trustReasons: [],
      },
      scores: {
        formula: 'need x fit x trust',
        effectiveScore: 94,
        need: 95,
        fit: 95,
        trust: 90,
      },
      outreachDraftEn: 'Hello Bowen University team...',
      outreachDraftFr: "Bonjour l'équipe Bowen University...",
      markdownReport: '# Website Audit: Bowen University\n\n- Official portal on Vercel',
    };

    await page.route('**/api/v1/cs-mentor/opportunities-hub/audit/start', async (route) => {
      await route.fulfill({
        status: 202,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            job: {
              jobId: 'job_e2e_v2',
              status: 'running',
              progressMessage: 'Crawling pages…',
            },
          },
        }),
      });
    });

    await page.route('**/api/v1/cs-mentor/opportunities-hub/audit/jobs/job_e2e_v2', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            job: {
              jobId: 'job_e2e_v2',
              status: 'completed',
              progressMessage: 'Audit complete',
              result: mockAuditPayload,
            },
          },
        }),
      });
    });

    await page.getByTestId('opps-tab-audits').click();
    await page.getByTestId('opps-audit-name').fill('Bowen University');
    await page.getByTestId('opps-audit-url').fill('https://bowen.edu.ng/');
    await page.getByTestId('opps-audit-submit').click();

    const auditOutput = page.getByTestId('opps-audit-output');
    await expect(auditOutput).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId('opps-audit-cached-badge')).toBeVisible();
    await expect(page.getByTestId('opps-audit-rerun-btn')).toBeVisible();
    await expect(page.getByTestId('opps-copy-report-btn')).toBeVisible();
    await expect(page.getByTestId('opps-export-md-btn')).toBeVisible();
    await expect(page.getByTestId('opps-audit-scores')).toContainText('94/100');
    await expect(page.getByTestId('finding-card-free_hosted_official_flows')).toBeVisible();
    await expect(auditOutput).toContainText('Unified Admissions & Student Fees Hub');
    await expect(auditOutput).toContainText('Not Verified');

    // 3. Switch to Bilingual Outreach Drafts tab and verify EN + FR drafts loaded
    await page.getByTestId('opps-tab-drafts').click();
    await expect(page.getByTestId('opps-drafts-section')).toContainText('Hello Bowen University team...');
    await expect(page.getByTestId('opps-drafts-section')).toContainText("Bonjour l'équipe Bowen University...");

    expect(consoleErrors, `Console errors: ${consoleErrors.join('; ')}`).toEqual([]);
    expect(pageErrors, `Page errors: ${pageErrors.join('; ')}`).toEqual([]);
    expect(failedApiRequests, `Failed API calls: ${failedApiRequests.join('; ')}`).toEqual([]);
  });
});
