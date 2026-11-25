import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientSrcDir = path.resolve(__dirname, '../src');

const GUARDED_RELATIVE_PATHS = [
  'pages/CSPage.jsx',
  'pages/WritingPage.jsx',
  'pages/CalendarPage.jsx',
  'components/cs/CsTodayStrip.jsx',
  'components/cs/CsInlineCards.jsx',
  'components/cs/CsMentorChatHome.jsx',
  'components/cs/CsMentorDrawer.jsx',
  'components/cs/CsPreferencesSheet.jsx',
  'components/cs/CsProgressLedgerPanel.jsx',
  'components/cs/CsProfileAndLifePanel.jsx',
  'components/cs/CsRoadmapView.jsx',
  'components/cs/CsWealthLibraryMungerPanel.jsx',
];

describe('Phase P1 Guardrail: No ad-hoc new Date() or Date.now() in guarded clock paths', () => {
  test('forbids zero-arg new Date() and Date.now() in refactored P1 views and CS components', () => {
    const violations = [];

    for (const rel of GUARDED_RELATIVE_PATHS) {
      const fullPath = path.join(clientSrcDir, rel);
      const lines = fs.readFileSync(fullPath, 'utf8').split(/\r?\n/);
      lines.forEach((line, idx) => {
        const stripped = line.replace(/\/\/.*$/, '');
        if (/\bnew Date\s*\(\s*\)/.test(stripped)) {
          violations.push(`${rel}:${idx + 1}: forbidden zero-arg new Date()`);
        }
        if (/\bDate\.now\s*\(\s*\)/.test(stripped)) {
          violations.push(`${rel}:${idx + 1}: forbidden Date.now()`);
        }
      });
    }

    const bwSource = fs.readFileSync(path.join(clientSrcDir, 'pages/BodyweightPage.jsx'), 'utf8');
    if (/isWithinQuietHours\s*\(\s*new Date\s*\(\s*\)/.test(bwSource)) {
      violations.push('pages/BodyweightPage.jsx: quietMode must not call zero-arg new Date()');
    }

    assert.deepEqual(
      violations,
      [],
      `Use useNow() / useNowActions().getNowMs() instead:\n${violations.join('\n')}`
    );
  });
});
