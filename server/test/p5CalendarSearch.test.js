import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { connectDB } from '../src/config/db.js';
import { User } from '../src/models/User.js';
import { CalendarEvent } from '../src/models/CalendarEvent.js';
import {
  computeEasterSunday,
  computeMovableFeastsForYear,
  parseDateQuery,
  resolveFeastsAndHolidays,
  searchCalendarUnified,
} from '../src/modules/calendar-search/calendarResolver.js';

let testUser;

before(async () => {
  await connectDB();
  testUser = await User.create({
    name: 'Michael P5',
    email: `p5_cal_${Date.now()}_${Math.floor(Math.random() * 10000)}@roomzero.test`,
    password: 'TestPassword123!',
    timezone: 'Africa/Lagos',
    signupDate: new Date(),
  });
});

after(async () => {
  if (testUser?._id) {
    await Promise.all([
      CalendarEvent.deleteMany({ userId: testUser._id }),
      User.deleteOne({ _id: testUser._id }),
    ]);
  }
  await mongoose.disconnect();
});

describe('P5 Calendar Search: Gregorian Computus, NG/BJ Holidays, Date Queries & 4-Tier Resolver', () => {
  test('Gregorian computus computes Easter & Palm Sunday accurately across 2025-2029', () => {
    assert.equal(computeEasterSunday(2025), '2025-04-20');
    assert.equal(computeEasterSunday(2026), '2026-04-05');
    assert.equal(computeEasterSunday(2027), '2027-03-28');
    assert.equal(computeEasterSunday(2028), '2028-04-16');
    assert.equal(computeEasterSunday(2029), '2029-04-01');

    const feasts2027 = computeMovableFeastsForYear(2027);
    const palm2027 = feasts2027.find((f) => f.key === 'palm_sunday');
    const ash2027 = feasts2027.find((f) => f.key === 'ash_wednesday');
    const gf2027 = feasts2027.find((f) => f.key === 'good_friday');
    const em2027 = feasts2027.find((f) => f.key === 'easter_monday');
    const pent2027 = feasts2027.find((f) => f.key === 'pentecost');

    assert.equal(palm2027.date, '2027-03-21');
    assert.equal(ash2027.date, '2027-02-10');
    assert.equal(gf2027.date, '2027-03-26');
    assert.equal(em2027.date, '2027-03-29');
    assert.equal(pent2027.date, '2027-05-16');
  });

  test('"palm sunday" from 2026-12-01 jumps to 2027-03-21 with previousDate 2026-03-29, plus typo tolerance & NG/BJ holidays', () => {
    const res = resolveFeastsAndHolidays('palm sunday', '2026-12-01');
    assert.equal(res.feasts[0].date, '2027-03-21');
    assert.equal(res.feasts[0].previousDate, '2026-03-29');

    // Fuzzy typo match
    const typo = resolveFeastsAndHolidays('plam sunday', '2026-12-01');
    assert.ok(typo.feasts.some((f) => f.date === '2027-03-21'));

    // Nigeria & Benin holidays
    const ng = resolveFeastsAndHolidays('Democracy Day', '2026-12-01');
    assert.equal(ng.holidays[0].date, '2027-06-12');
    const bj = resolveFeastsAndHolidays('Vodoun', '2026-12-01');
    assert.equal(bj.holidays[0].date, '2027-01-10');

    // Islamic holiday includes moon-sighting caveat
    const eid = resolveFeastsAndHolidays('Eid al-Fitr', '2026-12-01');
    assert.equal(eid.holidays[0].date, '2027-03-09');
    assert.match(eid.holidays[0].note, /moon sighting/i);
  });

  test('Date-aware queries parse ISO, natural month-day, and relative weekdays accurately', () => {
    assert.equal(parseDateQuery('2027-03-21', '2026-12-01').date, '2027-03-21');
    assert.equal(parseDateQuery('15 march', '2026-12-01').date, '2027-03-15');
    assert.equal(parseDateQuery('25 December', '2026-12-01').date, '2026-12-25');
    // 2026-12-01 is Tuesday -> next friday is 2026-12-04
    assert.equal(parseDateQuery('next friday', '2026-12-01').date, '2026-12-04');
  });

  test('4-tier resolver returns internal items first, then feasts/holidays, and falls back to labelled external only when empty', async () => {
    await CalendarEvent.create({
      userId: testUser._id,
      title: 'Passport Renewal Appointment',
      category: 'appointment',
      date: '2027-02-14',
      allDay: true,
    });

    const internalRes = await searchCalendarUnified(testUser._id, 'Passport Renewal', {
      todayKey: '2026-12-01',
    });
    assert.equal(internalRes.groups[0].id, 'internal');
    assert.equal(internalRes.results[0].date, '2027-02-14');

    const extRes = await searchCalendarUnified(testUser._id, 'Equinox_Test_Topic', {
      todayKey: '2026-12-01',
      allowExternal: true,
      fetchImpl: async () => ({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-length': '120' }),
        arrayBuffer: async () =>
          Buffer.from(
            JSON.stringify({
              title: 'March Equinox',
              extract: 'The March equinox typically falls on 20 March each year.',
              content_urls: { desktop: { page: 'https://en.wikipedia.org/wiki/Equinox' } },
            })
          ),
      }),
    });
    assert.equal(extRes.groups[0].id, 'external');
    assert.equal(extRes.results[0].source, 'external');
    assert.equal(extRes.results[0].date, '2027-03-20');
    assert.ok(extRes.results[0].citationUrl.includes('wikipedia.org'));
  });
});
