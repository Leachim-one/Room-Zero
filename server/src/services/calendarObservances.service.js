const NOVELTY_OBSERVANCE_REGEX =
  /\b(dog|dogs|cat|cats|puppy|kitten|pet|pets|pizza|donut|doughnut|coffee|emoji|star\s*wars|pi|taco|burger|ice\s*cream|chocolate|hug|selfie|pancake|waffle|meme|sleep|nap|talk\s*like\s*a\s*pirate|video\s*game)\s*(day|week)\b/i;

const islamicFormatter = (() => {
  try {
    return new Intl.DateTimeFormat('en-u-ca-islamic-civil', {
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      timeZone: 'UTC',
    });
  } catch {
    return null;
  }
})();

export function isNoveltyObservance(title = '') {
  return NOVELTY_OBSERVANCE_REGEX.test(String(title || '').trim());
}

export function addDaysToDateKey(dateKey, deltaDays) {
  const [y, m, d] = String(dateKey).split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

/**
 * Anonymous Gregorian Computus algorithm computing Western/Catholic Easter Sunday.
 */
export function computeEasterSunday(year) {
  const y = Number(year);
  const a = y % 19;
  const b = Math.floor(y / 100);
  const c = y % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return {
    year: y,
    month,
    day,
    dateKey: `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
  };
}

/**
 * Fallback deterministic Kuwaiti/tabular Hijri calendar conversion from UTC Date.
 */
function gregorianToTabularHijri(utcDate) {
  const day = utcDate.getUTCDate();
  const month = utcDate.getUTCMonth() + 1;
  const year = utcDate.getUTCFullYear();
  const jd =
    Math.floor((1461 * (year + 4800 + Math.floor((month - 14) / 12))) / 4) +
    Math.floor((367 * (month - 2 - 12 * Math.floor((month - 14) / 12))) / 12) -
    Math.floor((3 * Math.floor((year + 4900 + Math.floor((month - 14) / 12)) / 100)) / 4) +
    day -
    32075;
  const l0 = jd - 1948440 + 10632;
  const n = Math.floor((l0 - 1) / 10631);
  let l = l0 - 10631 * n + 354;
  const j =
    Math.floor((10985 - l) / 5316) * Math.floor((50 * l) / 17719) +
    Math.floor(l / 5670) * Math.floor((43 * l) / 15238);
  l =
    l -
    Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) -
    Math.floor(j / 16) * Math.floor((15238 * j) / 43) +
    29;
  const hMonth = Math.floor((24 * l) / 709);
  const hDay = l - Math.floor((709 * hMonth) / 24);
  const hYear = 30 * n + j - 30;
  return { year: hYear, month: hMonth, day: hDay };
}

function getHijriParts(utcDate) {
  if (islamicFormatter) {
    try {
      const parts = islamicFormatter.formatToParts(utcDate);
      const map = {};
      for (const p of parts) {
        if (p.type !== 'literal') map[p.type] = p.value;
      }
      const m = Number(map.month);
      const d = Number(map.day);
      const y = Number(map.year);
      if (m >= 1 && m <= 12 && d >= 1 && d <= 30 && y >= 1300) {
        return { year: y, month: m, day: d };
      }
    } catch {
      // Fallback below
    }
  }
  return gregorianToTabularHijri(utcDate);
}

const OBSERVANCE_CACHE = new Map();

export function getCatholicObservancesForYear(year) {
  const y = Number(year);
  const easter = computeEasterSunday(y);

  const items = [
    // Nigeria CBCN 4 Holy Days of Obligation outside Sundays
    {
      observanceKey: 'cbcn_ascension',
      title: 'Ascension of the Lord (Holy Day of Obligation)',
      date: addDaysToDateKey(easter.dateKey, 39),
      category: 'catholic',
      group: 'cbcn_holy_day',
      isObligation: true,
      note: 'CBCN Holy Day of Obligation in Nigeria.',
    },
    {
      observanceKey: 'cbcn_assumption',
      title: 'Assumption of the Blessed Virgin Mary (Holy Day of Obligation)',
      date: `${y}-08-15`,
      category: 'catholic',
      group: 'cbcn_holy_day',
      isObligation: true,
      note: 'CBCN Holy Day of Obligation in Nigeria.',
    },
    {
      observanceKey: 'cbcn_all_saints',
      title: "All Saints' Day (Holy Day of Obligation)",
      date: `${y}-11-01`,
      category: 'catholic',
      group: 'cbcn_holy_day',
      isObligation: true,
      note: 'CBCN Holy Day of Obligation in Nigeria.',
    },
    {
      observanceKey: 'cbcn_christmas',
      title: 'Christmas Day — Nativity of the Lord (Holy Day of Obligation)',
      date: `${y}-12-25`,
      category: 'catholic',
      group: 'cbcn_holy_day',
      isObligation: true,
      note: 'CBCN Holy Day of Obligation in Nigeria.',
    },

    // Major Catholic Liturgical Feasts
    {
      observanceKey: 'catholic_mary_mother_of_god',
      title: 'Solemnity of Mary, Mother of God',
      date: `${y}-01-01`,
      category: 'catholic',
      group: 'catholic_major',
      isObligation: false,
      note: 'Major Catholic liturgical solemnity.',
    },
    {
      observanceKey: 'catholic_epiphany',
      title: 'Epiphany of the Lord',
      date: `${y}-01-06`,
      category: 'catholic',
      group: 'catholic_major',
      isObligation: false,
      note: 'Traditional Epiphany observance.',
    },
    {
      observanceKey: 'catholic_ash_wednesday',
      title: 'Ash Wednesday (Start of Lent)',
      date: addDaysToDateKey(easter.dateKey, -46),
      category: 'catholic',
      group: 'catholic_major',
      isObligation: false,
      note: 'Day of fasting and abstinence opening Lent.',
    },
    {
      observanceKey: 'catholic_st_joseph',
      title: 'Solemnity of St. Joseph',
      date: `${y}-03-19`,
      category: 'catholic',
      group: 'catholic_major',
      isObligation: false,
      note: 'Patron saint solemnity.',
    },
    {
      observanceKey: 'catholic_palm_sunday',
      title: 'Palm Sunday',
      date: addDaysToDateKey(easter.dateKey, -7),
      category: 'catholic',
      group: 'catholic_major',
      isObligation: false,
      note: 'Opening of Holy Week.',
    },
    {
      observanceKey: 'catholic_holy_thursday',
      title: 'Holy Thursday (Evening Mass of the Lord’s Supper)',
      date: addDaysToDateKey(easter.dateKey, -3),
      category: 'catholic',
      group: 'catholic_major',
      isObligation: false,
      note: 'Easter Triduum begins.',
    },
    {
      observanceKey: 'catholic_good_friday',
      title: 'Good Friday (Passion of the Lord)',
      date: addDaysToDateKey(easter.dateKey, -2),
      category: 'catholic',
      group: 'catholic_major',
      isObligation: false,
      note: 'Day of fasting and abstinence.',
    },
    {
      observanceKey: 'catholic_easter_sunday',
      title: 'Easter Sunday (Resurrection of the Lord)',
      date: easter.dateKey,
      category: 'catholic',
      group: 'catholic_major',
      isObligation: false,
      note: 'Principal solemnity of the Catholic liturgical year.',
    },
    {
      observanceKey: 'catholic_divine_mercy',
      title: 'Divine Mercy Sunday',
      date: addDaysToDateKey(easter.dateKey, 7),
      category: 'catholic',
      group: 'catholic_major',
      isObligation: false,
      note: 'Second Sunday of Easter.',
    },
    {
      observanceKey: 'catholic_pentecost',
      title: 'Pentecost Sunday',
      date: addDaysToDateKey(easter.dateKey, 49),
      category: 'catholic',
      group: 'catholic_major',
      isObligation: false,
      note: 'Descent of the Holy Spirit.',
    },
    {
      observanceKey: 'catholic_trinity',
      title: 'Most Holy Trinity',
      date: addDaysToDateKey(easter.dateKey, 56),
      category: 'catholic',
      group: 'catholic_major',
      isObligation: false,
      note: 'Solemnity of the Most Holy Trinity.',
    },
    {
      observanceKey: 'catholic_corpus_christi',
      title: 'Corpus Christi (Most Holy Body and Blood of Christ)',
      date: addDaysToDateKey(easter.dateKey, 60),
      category: 'catholic',
      group: 'catholic_major',
      isObligation: false,
      note: 'Solemnity of the Eucharist (Thursday date / Sunday transfer locally).',
    },
    {
      observanceKey: 'catholic_peter_paul',
      title: 'Sts. Peter and Paul, Apostles',
      date: `${y}-06-29`,
      category: 'catholic',
      group: 'catholic_major',
      isObligation: false,
      note: 'Solemnity of Sts. Peter and Paul.',
    },
    {
      observanceKey: 'catholic_immaculate_conception',
      title: 'Immaculate Conception of the Blessed Virgin Mary',
      date: `${y}-12-08`,
      category: 'catholic',
      group: 'catholic_major',
      isObligation: false,
      note: 'Major Marian solemnity.',
    },
  ];

  return items.map((item) => ({
    ...item,
    id: `${item.observanceKey}:${item.date}`,
    isObservance: true,
  }));
}

const MUSLIM_FESTIVAL_DEFS = [
  {
    month: 1,
    day: 1,
    observanceKey: 'muslim_new_year',
    title: 'Islamic New Year (1 Muharram)',
  },
  {
    month: 3,
    day: 12,
    observanceKey: 'muslim_mawlid',
    title: 'Mawlid an-Nabi (Prophet Muhammad’s Birthday)',
  },
  {
    month: 9,
    day: 1,
    observanceKey: 'muslim_ramadan_start',
    title: 'First Day of Ramadan',
  },
  {
    month: 10,
    day: 1,
    observanceKey: 'muslim_eid_fitr',
    title: 'Eid al-Fitr (End of Ramadan)',
  },
  {
    month: 12,
    day: 9,
    observanceKey: 'muslim_arafah',
    title: 'Day of Arafah',
  },
  {
    month: 12,
    day: 10,
    observanceKey: 'muslim_eid_adha',
    title: 'Eid al-Adha (Festival of Sacrifice)',
  },
];

export function getMuslimObservancesForYear(year) {
  const y = Number(year);
  const items = [];
  const start = Date.UTC(y, 0, 1, 12, 0, 0);
  const end = Date.UTC(y + 1, 0, 1, 12, 0, 0);

  for (let ms = start; ms < end; ms += 86400000) {
    const dt = new Date(ms);
    const hijri = getHijriParts(dt);
    for (const def of MUSLIM_FESTIVAL_DEFS) {
      if (hijri.month === def.month && hijri.day === def.day) {
        const dateKey = dt.toISOString().slice(0, 10);
        items.push({
          id: `${def.observanceKey}:${dateKey}`,
          observanceKey: def.observanceKey,
          title: def.title,
          date: dateKey,
          category: 'muslim',
          group: 'muslim_festival',
          isObligation: false,
          isObservance: true,
          note: `Hijri ${hijri.year} AH (Astronomical estimate ±1 day by moon sighting) — great day to wish your Muslim friends.`,
        });
      }
    }
  }

  return items;
}

export function getNigerianPublicHolidaysForYear(year) {
  const y = Number(year);
  return [
    {
      observanceKey: 'ng_new_year',
      title: "New Year's Day (Nigeria)",
      date: `${y}-01-01`,
      note: 'Nigerian federal public holiday.',
    },
    {
      observanceKey: 'ng_workers_day',
      title: "Workers' Day (Nigeria)",
      date: `${y}-05-01`,
      note: 'Nigerian federal public holiday.',
    },
    {
      observanceKey: 'ng_democracy_day',
      title: 'Democracy Day (Nigeria)',
      date: `${y}-06-12`,
      note: 'Nigerian federal public holiday.',
    },
    {
      observanceKey: 'ng_independence_day',
      title: 'Independence Day (Nigeria)',
      date: `${y}-10-01`,
      note: 'Nigerian national day.',
    },
    {
      observanceKey: 'ng_boxing_day',
      title: 'Boxing Day (Nigeria)',
      date: `${y}-12-26`,
      note: 'Nigerian public holiday.',
    },
  ].map((item) => ({
    ...item,
    id: `${item.observanceKey}:${item.date}`,
    category: 'custom',
    group: 'nigerian_public',
    isObligation: false,
    isObservance: true,
  }));
}

export function getAllObservancesForYear(year) {
  const y = Number(year);
  if (OBSERVANCE_CACHE.has(y)) return OBSERVANCE_CACHE.get(y);
  const all = [
    ...getCatholicObservancesForYear(y),
    ...getMuslimObservancesForYear(y),
    ...getNigerianPublicHolidaysForYear(y),
  ]
    .filter((item) => !isNoveltyObservance(item.title))
    .sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
  OBSERVANCE_CACHE.set(y, all);
  return all;
}

export function getSubscribedObservancesInRange({
  fromKey,
  toKey,
  subscription = {},
} = {}) {
  const startYear = Number(String(fromKey || '2026-01-01').slice(0, 4));
  const endYear = Number(String(toKey || '2026-12-31').slice(0, 4));
  const muted = new Set(Array.isArray(subscription.mutedObservanceKeys) ? subscription.mutedObservanceKeys : []);

  const includeCbcn = subscription.cbcnHolyDays !== false;
  const includeCatholicMajor = subscription.catholicMajorFeasts !== false;
  const includeMuslim = subscription.muslimFestivals !== false;
  const includeNigerianPublic = Boolean(subscription.nigerianPublicHolidays);

  const out = [];
  for (let y = startYear; y <= endYear; y += 1) {
    const yearItems = getAllObservancesForYear(y);
    for (const item of yearItems) {
      if (item.date < fromKey || item.date > toKey) continue;
      if (isNoveltyObservance(item.title)) continue;
      if (muted.has(item.observanceKey)) continue;
      if (item.group === 'cbcn_holy_day' && !includeCbcn) continue;
      if (item.group === 'catholic_major' && !includeCatholicMajor) continue;
      if (item.group === 'muslim_festival' && !includeMuslim) continue;
      if (item.group === 'nigerian_public' && !includeNigerianPublic) continue;
      out.push(item);
    }
  }
  return out;
}
