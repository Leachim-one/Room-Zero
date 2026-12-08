import fs from 'node:fs';
import path from 'node:path';
import { findForbiddenDashes, LIGHT_THEME, DARK_THEME, MIN_TOUCH_TARGET } from '@room-zero/shared';

function walkFiles(dir: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, out);
    } else if (/\.(ts|tsx)$/.test(entry.name) && !full.includes(`${path.sep}tests${path.sep}`)) {
      out.push(full);
    }
  }
  return out;
}

describe('Mobile theme parity & copy dash guardrail', () => {
  test('exposes matching web Warm Stone / Warm Graphite colors and 44dp touch minimum', () => {
    expect(LIGHT_THEME.bgCanvas).toBe('#F7F5F0');
    expect(LIGHT_THEME.accent).toBe('#C2410C');
    expect(DARK_THEME.bgCanvas).toBe('#121110');
    expect(DARK_THEME.accent).toBe('#F26B21');
    expect(MIN_TOUCH_TARGET).toBe(44);
  });

  test('contains zero em dashes, en dashes, or spaced hyphens across mobile/src and mobile/app', () => {
    const mobileRoot = path.resolve(__dirname, '..');
    const files = [
      ...walkFiles(path.join(mobileRoot, 'src')),
      ...walkFiles(path.join(mobileRoot, 'app')),
    ];

    const violations: string[] = [];
    for (const file of files) {
      const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
      lines.forEach((line: string, idx: number) => {
        const trimmed = line.trim();
        if (trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*')) return;
        const literals = line.match(/(['"`])(?:\\.|(?!\1).)*\1/g) || [];
        for (const lit of literals) {
          const hits = findForbiddenDashes(lit);
          if (hits.length > 0) {
            violations.push(`${path.relative(mobileRoot, file)}:${idx + 1} -> ${hits.join(',')}`);
          }
        }
      });
    }

    expect(violations).toEqual([]);
  });
});
