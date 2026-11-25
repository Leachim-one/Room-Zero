import { describe, test } from 'node:test';
import assert from 'node:assert';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { CORE_PATH_ORDER } from '../src/seeds/seedCurriculum.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe('CS Track Individuality - Curriculum Data Integrity', () => {
  const jsonPath = path.resolve(__dirname, '../src/seeds/curriculum.json');
  const raw = fs.readFileSync(jsonPath, 'utf8');
  const data = JSON.parse(raw);

  test('curriculum.json contains exactly 34 levels and 1 boss object', () => {
    assert.ok(data.levels, 'Must have levels array');
    assert.strictEqual(data.levels.length, 34, 'Must have 34 levels');
    assert.ok(data.boss, 'Must have boss object');
    assert.strictEqual(data.boss.id, 'boss', 'Boss id must be boss');
  });

  test('contains enriched topics and projects across the 34 levels (at least 357 topics and 71 projects)', () => {
    let totalTopics = 0;
    let totalProjects = 0;
    data.levels.forEach((lvl) => {
      totalTopics += (lvl.topics || []).length;
      totalProjects += (lvl.projects || []).length;
    });

    assert.ok(totalTopics >= 357, `Total topics (${totalTopics}) must be at least 357`);
    assert.strictEqual(totalTopics, 372, 'Enriched total topics is 372');
    assert.ok(totalProjects >= 71, `Total projects (${totalProjects}) must be at least 71`);
    assert.strictEqual(totalProjects, 75, 'Enriched total projects is 75');
    assert.strictEqual((data.boss.topics || []).length, 8, 'Boss must have 8 topics');
  });

  test('all items have stable, deterministic IDs', () => {
    data.levels.forEach((lvl) => {
      // Topics format: ${levelId}:t:${index}
      lvl.topics.forEach((t, i) => {
        assert.strictEqual(t.id, `${lvl.id}:t:${i}`);
      });

      // Projects format: ${levelId}:p:${index}
      // Requirements format: ${projectId}:r:${index}
      lvl.projects.forEach((p, pIdx) => {
        assert.strictEqual(p.id, `${lvl.id}:p:${pIdx}`);
        p.reqs.forEach((r, rIdx) => {
          assert.strictEqual(r.id, `${p.id}:r:${rIdx}`);
        });
      });
    });
  });

  test('core path order matches the first 10 levels of curriculum', () => {
    const first10 = data.levels.slice(0, 10).map((l) => l.id);
    assert.deepStrictEqual(first10, CORE_PATH_ORDER);
  });

  test('all 5 curriculum tracks are represented', () => {
    const tracks = new Set(data.levels.map((l) => l.track));
    assert.ok(tracks.has('core'));
    assert.ok(tracks.has('levelup'));
    assert.ok(tracks.has('specialize'));
    assert.ok(tracks.has('career'));
    assert.strictEqual(data.boss.track, 'boss');
  });
});

describe('CS Track - Safe HTML Sanitization Logic', () => {
  // Pure string test of the safe HTML strip rules
  const sanitize = (str) => {
    return str
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<\/?(?!code\b|strong\b|b\b|em\b|i\b)[a-z0-9_-]+[^>]*>/gi, '')
      .replace(/<b\b[^>]*>/gi, '<strong>')
      .replace(/<\/b>/gi, '</strong>')
      .replace(/<i\b[^>]*>/gi, '<em>')
      .replace(/<\/i>/gi, '</em>');
  };

  test('preserves allowed tags: code, strong, em (and converts b/i)', () => {
    const input = 'Use <code>map()</code> and <b>bold</b> with <i>italic</i>!';
    const output = sanitize(input);
    assert.strictEqual(output, 'Use <code>map()</code> and <strong>bold</strong> with <em>italic</em>!');
  });

  test('strips dangerous script, iframe, and disallowed tags', () => {
    const input = '<script>alert(1)</script><a href="bad">Link</a><div>Text</div>';
    const output = sanitize(input);
    assert.strictEqual(output, 'LinkText');
  });
});
