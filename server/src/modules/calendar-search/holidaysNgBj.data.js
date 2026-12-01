/**
 * Editable public holidays & lunar observances dataset for Nigeria (NG) and Benin (BJ).
 * Movable Christian feasts (Easter, Good Friday, Easter Monday, Ascension, Pentecost)
 * are computed dynamically for any year by calendarResolver.js.
 */

export const FIXED_PUBLIC_HOLIDAYS = Object.freeze([
  {
    key: 'new_year',
    title: "New Year's Day",
    month: 1,
    day: 1,
    countries: ['NG', 'BJ'],
    aliases: ['new year', 'jan 1', 'new years'],
  },
  {
    key: 'bj_vodoun',
    title: 'National Vodoun Day (Benin)',
    month: 1,
    day: 10,
    countries: ['BJ'],
    aliases: ['vodoun', 'vodun', 'fete du vodoun', 'benin vodoun'],
  },
  {
    key: 'workers_day',
    title: "Workers' Day (Labour Day)",
    month: 5,
    day: 1,
    countries: ['NG', 'BJ'],
    aliases: ['labour day', 'may day', 'workers day'],
  },
  {
    key: 'ng_childrens_day',
    title: "Children's Day (Nigeria)",
    month: 5,
    day: 27,
    countries: ['NG'],
    aliases: ['childrens day', 'children day'],
  },
  {
    key: 'ng_democracy_day',
    title: 'Democracy Day (Nigeria)',
    month: 6,
    day: 12,
    countries: ['NG'],
    aliases: ['democracy day', 'june 12'],
  },
  {
    key: 'bj_independence',
    title: 'Independence Day (Benin)',
    month: 8,
    day: 1,
    countries: ['BJ'],
    aliases: ['benin independence', 'fete nationale benin', '1 aout'],
  },
  {
    key: 'assumption',
    title: 'Assumption of Mary (Benin Public Holiday)',
    month: 8,
    day: 15,
    countries: ['BJ'],
    aliases: ['assumption', 'assomption'],
  },
  {
    key: 'ng_independence',
    title: 'Independence Day (Nigeria)',
    month: 10,
    day: 1,
    countries: ['NG'],
    aliases: ['nigeria independence', 'october 1', 'oct 1'],
  },
  {
    key: 'all_saints',
    title: "All Saints' Day (Benin Public Holiday)",
    month: 11,
    day: 1,
    countries: ['BJ'],
    aliases: ['all saints', 'toussaint'],
  },
  {
    key: 'christmas',
    title: 'Christmas Day',
    month: 12,
    day: 25,
    countries: ['NG', 'BJ'],
    aliases: ['christmas', 'xmas', 'noel'],
  },
  {
    key: 'boxing_day',
    title: 'Boxing Day (Nigeria)',
    month: 12,
    day: 26,
    countries: ['NG'],
    aliases: ['boxing day'],
  },
]);

// Expected Hijri/lunar observances (Nigeria & Benin). Always labelled as moon-sighting dependent.
export const LUNAR_ISLAMIC_OBSERVANCES = Object.freeze([
  { key: 'eid_fitr', title: 'Eid al-Fitr', aliases: ['eid fitr', 'ramadan end', 'sallah', 'korite'], dates: { 2025: '2025-03-31', 2026: '2026-03-20', 2027: '2027-03-09', 2028: '2028-02-26', 2029: '2029-02-14', 2030: '2030-02-04' } },
  { key: 'eid_adha', title: 'Eid al-Adha', aliases: ['eid adha', 'tabaski', 'big sallah', 'eid kabir'], dates: { 2025: '2025-06-06', 2026: '2026-05-27', 2027: '2027-05-16', 2028: '2028-05-05', 2029: '2029-04-24', 2030: '2030-04-13' } },
  { key: 'mawlid', title: 'Mawlid al-Nabi (Id el Maulud)', aliases: ['mawlid', 'maulud', 'prophet birthday'], dates: { 2025: '2025-09-04', 2026: '2026-08-25', 2027: '2027-08-14', 2028: '2028-08-03', 2029: '2029-07-23', 2030: '2030-07-12' } },
  { key: 'islamic_new_year', title: 'Islamic New Year (1 Muharram)', aliases: ['muharram', 'hijri new year'], dates: { 2025: '2025-06-26', 2026: '2026-06-16', 2027: '2027-06-06', 2028: '2028-05-25', 2029: '2029-05-14', 2030: '2030-05-03' } },
]);

export const MOON_SIGHTING_CAVEAT = 'Expected — may shift by a day depending on moon sighting.';
