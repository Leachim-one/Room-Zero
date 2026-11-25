import { test, describe, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';

import app from '../src/app.js';
import {
  setClockOverride,
  resetClockOverride,
} from '../src/services/csClock.service.js';

let server;
let baseUrl;

before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
});

afterEach(() => {
  resetClockOverride();
});

describe('GET /api/v1/time authoritative clock endpoint', () => {
  test('returns 200 with no-store headers and valid Africa/Lagos payload by default', async () => {
    const resp = await fetch(`${baseUrl}/api/v1/time`);
    assert.equal(resp.status, 200);
    const cacheControl = resp.headers.get('cache-control') || '';
    assert.match(cacheControl, /no-store/i);

    const json = await resp.json();
    assert.equal(json.success, true);
    assert.equal(json.data.timezone, 'Africa/Lagos');
    assert.equal(typeof json.data.epochMs, 'number');
    assert.match(json.data.localDate, /^\d{4}-\d{2}-\d{2}$/);
    assert.match(json.data.localTimeHHMM, /^\d{2}:\d{2}$/);
    assert.ok(json.data.localTime12h.length > 0);
  });

  test('accurately maps UTC instants across Africa/Lagos midnight rollover (WAT = UTC+1)', async () => {
    setClockOverride('2026-11-21T22:59:59.000Z');
    const beforeMidnight = await (await fetch(`${baseUrl}/api/v1/time`)).json();
    assert.equal(beforeMidnight.data.localDate, '2026-11-21');
    assert.equal(beforeMidnight.data.localTimeHHMM, '23:59');

    setClockOverride('2026-11-21T23:00:05.000Z');
    const afterMidnight = await (await fetch(`${baseUrl}/api/v1/time`)).json();
    assert.equal(afterMidnight.data.localDate, '2026-11-22');
    assert.equal(afterMidnight.data.localTimeHHMM, '00:00');
  });

  test('supports explicit valid ?tz and falls back safely on invalid ?tz', async () => {
    setClockOverride('2026-11-21T22:59:59.000Z');

    const utcRes = await (await fetch(`${baseUrl}/api/v1/time?tz=UTC`)).json();
    assert.equal(utcRes.data.timezone, 'UTC');
    assert.equal(utcRes.data.localDate, '2026-11-21');
    assert.equal(utcRes.data.localTimeHHMM, '22:59');

    const invalidRes = await (await fetch(`${baseUrl}/api/v1/time?tz=Mars/Invalid_Zone`)).json();
    assert.equal(invalidRes.data.timezone, 'Africa/Lagos');
    assert.equal(invalidRes.data.localTimeHHMM, '23:59');
  });
});
