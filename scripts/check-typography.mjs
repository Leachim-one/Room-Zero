import fs from 'node:fs';
import path from 'node:path';
import { findForbiddenDashes } from '../server/src/modules/motivation/typographySanitizer.js';

const FILES_TO_SCAN = [
  'server/src/modules/motivation/motivationSeed.data.js',
  'server/src/modules/motivation/motivationComposer.service.js',
  'server/src/modules/motivation/telegramMotivationGenerator.service.js',
  'server/src/services/telegramCoachingCatalogue.service.js',
  'client/src/modules/motivation/TodaysWhyWidget.jsx',
  'server/src/modules/treasury/treasurySeed.data.js',
  'server/src/modules/treasury/treasuryAdvice.service.js',
  'server/src/modules/treasury/treasuryTelegram.service.js',
  'server/src/modules/treasury/treasuryScheduler.service.js',
  'client/src/modules/treasury/treasuryUi.js',
  'client/src/modules/treasury/SmartQuickLog.jsx',
  'client/src/modules/treasury/TreasuryQuickAddCard.jsx',
  'client/src/modules/treasury/LedgerCaptureTab.jsx',
  'client/src/modules/treasury/BudgetsGoalsTab.jsx',
  'client/src/modules/treasury/InsightsInvestmentsTab.jsx',
  'client/src/modules/treasury/TelegramPrivacyTab.jsx',
  'client/src/modules/treasury/TreasuryPage.jsx',
];

let failed = false;

for (const relPath of FILES_TO_SCAN) {
  const absPath = path.resolve(process.cwd(), relPath);
  if (!fs.existsSync(absPath)) continue;
  const lines = fs.readFileSync(absPath, 'utf8').split(/\r?\n/);

  lines.forEach((line, idx) => {
    const trimmed = line.trim();
    if (
      trimmed.startsWith('//') ||
      trimmed.startsWith('/*') ||
      trimmed.startsWith('*') ||
      /Regex|REGEX|RegExp|sanitizeMotivationTypography|findForbiddenDashes/.test(line)
    ) {
      return;
    }

    // Extract string/template literals and ignore CSS custom properties (e.g. var(--accent), bg-[var(--bg-inset)])
    const stringMatches = line.match(/(['"`])(?:\\.|(?!\1).)*\1/g) || [];
    for (const rawLit of stringMatches) {
      const strippedCss = rawLit.replace(/var\(--[a-zA-Z0-9-]+\)/g, '').replace(/--[a-zA-Z0-9-]+/g, '');
      const hits = findForbiddenDashes(strippedCss);
      if (hits.length > 0) {
        console.error(
          `[Typography Lint FAIL] ${relPath}:${idx + 1} -> ${JSON.stringify(hits)} in: ${trimmed.slice(0, 140)}`
        );
        failed = true;
      }
    }
  });
}

if (failed) {
  console.error('\nForbidden em/en/spaced/double dashes detected in message banks.');
  process.exit(1);
}

console.log('✓ Typography lint passed: zero forbidden dashes in all scanned motivation/coaching banks.');
