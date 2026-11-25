import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_TIMEZONE,
  createClockStore,
  formatAuthoritativeClock,
  formatLocalDateKey,
  computeLiveStageTiming,
  computeLiveRemainingSec,
} from '../src/utils/liveClock.js';

describe('Phase P1 Live Clock Engine (Fake Timers & Africa/Lagos)', () => {
  test('advances displayed clock text on every second tick without refresh', (t) => {
    const startMs = Date.UTC(2026, 10, 21, 9, 30, 0); // 10:30:00 AM WAT
    t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: startMs });

    const store = createClockStore();
    const renderedTicks = [];

    const formatCurrent = () =>
      formatAuthoritativeClock(store.getSnapshot(1000).epochMs, {
        timezone: DEFAULT_TIMEZONE,
        locale: 'en-US',
        hour12: true,
        includeSeconds: true,
      });

    renderedTicks.push(formatCurrent());
    const unsub = store.subscribe(() => {
      renderedTicks.push(formatCurrent());
    }, 1000);

    t.mock.timers.tick(1000);
    t.mock.timers.tick(1000);
    t.mock.timers.tick(1000);

    unsub();
    store.destroy();

    assert.deepEqual(renderedTicks, [
      '10:30:00 AM',
      '10:30:01 AM',
      '10:30:02 AM',
      '10:30:03 AM',
    ]);
  });

  test('uses one shared ticker across multi-cadence subscribers and cleans up on unmount', (t) => {
    const startMs = Date.UTC(2026, 10, 21, 10, 0, 58); // :58s
    t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: startMs });

    const store = createClockStore();
    let fastCalls = 0;
    let minuteCalls = 0;

    const unsubFast = store.subscribe(() => {
      fastCalls += 1;
    }, 1000);
    const unsubMinute = store.subscribe(() => {
      minuteCalls += 1;
    }, 60000);

    assert.equal(store.getSubscriberCount(), 2);
    assert.equal(store.hasActiveTimer(), true);

    t.mock.timers.tick(1000); // :59s
    assert.equal(fastCalls, 1);
    assert.equal(minuteCalls, 0);

    t.mock.timers.tick(1000); // :00s (minute boundary crossed!)
    assert.equal(fastCalls, 2);
    assert.equal(minuteCalls, 1);

    // Simulate navigating away: all subscribers unmount -> ticker stops cleanly
    unsubFast();
    unsubMinute();
    assert.equal(store.getSubscriberCount(), 0);
    assert.equal(store.hasActiveTimer(), false);

    // Advance clock while unmounted, then navigate back -> clock keeps flowing!
    t.mock.timers.tick(125000); // +2m05s
    const resumed = [];
    const unsubReturn = store.subscribe(() => {
      resumed.push(
        formatAuthoritativeClock(store.getSnapshot(1000).epochMs, {
          timezone: DEFAULT_TIMEZONE,
          locale: 'en-GB',
          hour12: false,
        })
      );
    }, 1000);

    resumed.unshift(
      formatAuthoritativeClock(store.getSnapshot(1000).epochMs, {
        timezone: DEFAULT_TIMEZONE,
        locale: 'en-GB',
        hour12: false,
      })
    );
    t.mock.timers.tick(1000);
    unsubReturn();
    store.destroy();

    assert.deepEqual(resumed, ['11:03:05', '11:03:06']);
  });

  test('corrects skewed device clock via server time and resyncs on wake/visibility', async (t) => {
    const skewedDeviceStart = Date.UTC(2026, 10, 21, 9, 0, 0);
    const realServerStart = Date.UTC(2026, 10, 21, 9, 12, 30); // Device is 12m30s behind
    let serverTime = realServerStart;
    let fetchCount = 0;

    t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: skewedDeviceStart });

    const store = createClockStore({
      fetchServerTime: async () => {
        fetchCount += 1;
        return serverTime;
      },
    });

    await store.resync();
    assert.equal(fetchCount, 1);
    assert.equal(store.isSynced(), true);
    assert.equal(store.getOffsetMs(), 750000); // +12.5 minutes

    assert.equal(
      formatAuthoritativeClock(store.getSnapshot(1000).epochMs, {
        timezone: 'Africa/Lagos',
        locale: 'en-GB',
        hour12: false,
      }),
      '10:12:30'
    );

    // Simulate background pause where real server moved forward another 45s vs device clock
    let woke = false;
    const unsub = store.subscribe(() => {
      woke = true;
    }, 1000);
    serverTime = realServerStart + 45000;
    store.handleWakeOrVisibility();
    await Promise.resolve();

    assert.equal(woke, true);
    assert.equal(fetchCount, 2);
    assert.equal(
      formatAuthoritativeClock(store.getSnapshot(1000).epochMs, {
        timezone: 'Africa/Lagos',
        locale: 'en-GB',
        hour12: false,
      }),
      '10:13:15'
    );

    unsub();
    store.destroy();
  });

  test('formats sample instants accurately in Africa/Lagos across 12h, 24h, and midnight rollover', () => {
    const morningUtc = Date.UTC(2026, 10, 21, 7, 5, 9); // 08:05:09 WAT
    const rolloverBefore = Date.UTC(2026, 10, 21, 22, 59, 59); // 2026-11-21 23:59:59 WAT
    const rolloverAfter = Date.UTC(2026, 10, 21, 23, 0, 5); // 2026-11-22 00:00:05 WAT

    assert.equal(
      formatAuthoritativeClock(morningUtc, { timezone: 'Africa/Lagos', locale: 'en-US', hour12: true }),
      '8:05:09 AM'
    );
    assert.equal(
      formatAuthoritativeClock(morningUtc, { timezone: 'Africa/Lagos', locale: 'en-GB', hour12: false }),
      '08:05:09'
    );
    assert.equal(formatLocalDateKey(rolloverBefore, 'Africa/Lagos'), '2026-11-21');
    assert.equal(
      formatAuthoritativeClock(rolloverBefore, { timezone: 'Africa/Lagos', locale: 'en-GB', hour12: false }),
      '23:59:59'
    );
    assert.equal(formatLocalDateKey(rolloverAfter, 'Africa/Lagos'), '2026-11-22');
    assert.equal(
      formatAuthoritativeClock(rolloverAfter, { timezone: 'Africa/Lagos', locale: 'en-US', hour12: true }),
      '12:00:05 AM'
    );
  });

  test('updates stage day elapsed and timer countdown deterministically', () => {
    const timingDay2 = computeLiveStageTiming(
      { status: 'active', startedLocalDate: '2026-11-20', plannedDays: 2 },
      '2026-11-21'
    );
    assert.deepEqual(timingDay2, {
      daysElapsed: 2,
      plannedDays: 2,
      overdue: false,
      daysOverdue: 0,
    });

    const timingOverdue = computeLiveStageTiming(
      { status: 'active', startedLocalDate: '2026-11-20', plannedDays: 2 },
      '2026-11-23'
    );
    assert.deepEqual(timingOverdue, {
      daysElapsed: 4,
      plannedDays: 2,
      overdue: true,
      daysOverdue: 2,
    });

    const startIso = '2026-11-21T10:00:00.000Z';
    const runningTimer = {
      status: 'running',
      startedAt: startIso,
      pausedAccumMs: 0,
      targetDurationSec: 1500,
    };
    assert.equal(
      computeLiveRemainingSec(runningTimer, Date.parse('2026-11-21T10:00:10.000Z')),
      1490
    );
    assert.equal(
      computeLiveRemainingSec(
        { status: 'paused', remainingSec: 1490, targetDurationSec: 1500 },
        Date.parse('2026-11-21T10:05:00.000Z')
      ),
      1490
    );
  });
});
