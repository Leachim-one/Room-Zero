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

export function computeFirstSundayOfAdvent(year) {
  const y = Number(year);
  // First Sunday of Advent is the Sunday nearest to Nov 30 (always between Nov 27 and Dec 3 inclusive)
  for (let d = 27; d <= 33; d += 1) {
    const dt = new Date(Date.UTC(y, 10, d));
    if (dt.getUTCDay() === 0) {
      return dt.toISOString().slice(0, 10);
    }
  }
  return `${y}-11-29`;
}

export function isLeapYear(year) {
  const y = Number(year);
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

export function doesYearlyDateMatchTarget(eventDateKey, targetDateKey) {
  const evParts = String(eventDateKey || '').split('-');
  const tgtParts = String(targetDateKey || '').split('-');
  if (evParts.length !== 3 || tgtParts.length !== 3) return false;
  const targetYear = Number(tgtParts[0]);
  const evMonthDay = `${evParts[1]}-${evParts[2]}`;
  const tgtMonthDay = `${tgtParts[1]}-${tgtParts[2]}`;
  if (evMonthDay === '02-29' && !isLeapYear(targetYear)) {
    return tgtMonthDay === '02-28';
  }
  return evMonthDay === tgtMonthDay;
}

export function getCatholicObservancesForYear(year) {
  const y = Number(year);
  const easter = computeEasterSunday(y);
  const advent1 = computeFirstSundayOfAdvent(y);
  const christTheKing = addDaysToDateKey(advent1, -7);

  const items = [
    // Holy Days of Obligation (mark "check locally" rather than assuming local diocesan transfer)
    {
      observanceKey: 'cbcn_ascension',
      title: 'Ascension of the Lord (Holy Day of Obligation — check locally)',
      date: addDaysToDateKey(easter.dateKey, 39),
      category: 'catholic',
      group: 'cbcn_holy_day',
      isObligation: true,
      note: 'Solemnity of the Ascension — check locally with your diocese/parish (often Thursday or transferred to Sunday).',
    },
    {
      observanceKey: 'cbcn_assumption',
      title: 'Assumption of the Blessed Virgin Mary (Holy Day of Obligation — check locally)',
      date: `${y}-08-15`,
      category: 'catholic',
      group: 'cbcn_holy_day',
      isObligation: true,
      note: 'Solemnity of the Assumption — check locally with your parish for Mass times & obligation status.',
    },
    {
      observanceKey: 'cbcn_all_saints',
      title: "All Saints' Day (Holy Day of Obligation — check locally)",
      date: `${y}-11-01`,
      category: 'catholic',
      group: 'cbcn_holy_day',
      isObligation: true,
      note: "All Saints' Day — check locally with your parish for obligation & Mass times.",
    },
    {
      observanceKey: 'cbcn_immaculate_conception',
      title: 'Immaculate Conception of the Blessed Virgin Mary (Holy Day of Obligation — check locally)',
      date: `${y}-12-08`,
      category: 'catholic',
      group: 'catholic_major',
      isObligation: true,
      note: 'Patronal Marian solemnity — check locally whether obligation applies in your diocese.',
    },
    {
      observanceKey: 'cbcn_christmas',
      title: 'Christmas Day — Nativity of the Lord (Holy Day of Obligation — check locally)',
      date: `${y}-12-25`,
      category: 'catholic',
      group: 'cbcn_holy_day',
      isObligation: true,
      note: 'Nativity of the Lord — check locally for parish Vigil and Day Mass schedules.',
    },

    // Major Catholic Liturgical Feasts & Seasons
    {
      observanceKey: 'catholic_mary_mother_of_god',
      title: 'Solemnity of Mary, Mother of God (Octave of Christmas)',
      date: `${y}-01-01`,
      category: 'catholic',
      group: 'catholic_major',
      isObligation: true,
      note: 'Solemnity of Mary, Mother of God — check locally for New Year Mass schedule.',
    },
    {
      observanceKey: 'catholic_epiphany',
      title: 'Epiphany of the Lord',
      date: `${y}-01-06`,
      category: 'catholic',
      group: 'catholic_major',
      isObligation: false,
      note: 'Manifestation of Christ to the Magi (check locally if transferred to Sunday).',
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
      note: 'Solemnity of St. Joseph, Spouse of the Blessed Virgin Mary.',
    },
    {
      observanceKey: 'catholic_annunciation',
      title: 'Annunciation of the Lord',
      date: `${y}-03-25`,
      category: 'catholic',
      group: 'catholic_major',
      isObligation: false,
      note: 'Solemnity celebrating the Archangel Gabriel announcing the Incarnation to Mary.',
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
      note: 'Easter Triduum begins with the Evening Mass of the Lord’s Supper.',
    },
    {
      observanceKey: 'catholic_good_friday',
      title: 'Good Friday (Passion of the Lord)',
      date: addDaysToDateKey(easter.dateKey, -2),
      category: 'catholic',
      group: 'catholic_major',
      isObligation: false,
      note: 'Day of fasting and abstinence commemorating the Passion and Crucifixion.',
    },
    {
      observanceKey: 'catholic_easter_sunday',
      title: 'Easter Sunday (Resurrection of the Lord)',
      date: easter.dateKey,
      category: 'catholic',
      group: 'catholic_major',
      isObligation: true,
      note: 'Principal solemnity of the Catholic liturgical year — Resurrection of Jesus Christ.',
    },
    {
      observanceKey: 'catholic_divine_mercy',
      title: 'Divine Mercy Sunday',
      date: addDaysToDateKey(easter.dateKey, 7),
      category: 'catholic',
      group: 'catholic_major',
      isObligation: false,
      note: 'Second Sunday of Easter celebrating Divine Mercy.',
    },
    {
      observanceKey: 'catholic_pentecost',
      title: 'Pentecost Sunday',
      date: addDaysToDateKey(easter.dateKey, 49),
      category: 'catholic',
      group: 'catholic_major',
      isObligation: false,
      note: 'Descent of the Holy Spirit upon the Apostles and Virgin Mary.',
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
      note: 'Solemnity of the Most Holy Body and Blood of Christ (check locally if transferred to Sunday).',
    },
    {
      observanceKey: 'catholic_peter_paul',
      title: 'Sts. Peter and Paul, Apostles',
      date: `${y}-06-29`,
      category: 'catholic',
      group: 'catholic_major',
      isObligation: false,
      note: 'Solemnity honoring Saints Peter and Paul, pillars of the Church.',
    },
    {
      observanceKey: 'catholic_all_souls',
      title: "All Souls' Day (Commemoration of All the Faithful Departed)",
      date: `${y}-11-02`,
      category: 'catholic',
      group: 'catholic_major',
      isObligation: false,
      note: 'Day of prayer and remembrance for all the faithful departed.',
    },
    {
      observanceKey: 'catholic_christ_the_king',
      title: 'Our Lord Jesus Christ, King of the Universe (Christ the King)',
      date: christTheKing,
      category: 'catholic',
      group: 'catholic_major',
      isObligation: false,
      note: 'Final Sunday of Ordinary Time crowning Christ King before Advent begins.',
    },
    {
      observanceKey: 'catholic_advent_1',
      title: 'First Sunday of Advent',
      date: advent1,
      category: 'catholic',
      group: 'catholic_major',
      isObligation: false,
      note: 'Start of the new Catholic liturgical year and season of Advent preparation.',
    },
    {
      observanceKey: 'catholic_advent_2',
      title: 'Second Sunday of Advent',
      date: addDaysToDateKey(advent1, 7),
      category: 'catholic',
      group: 'catholic_major',
      isObligation: false,
      note: 'Second week of Advent waiting in hope.',
    },
    {
      observanceKey: 'catholic_advent_3',
      title: 'Third Sunday of Advent (Gaudete Sunday)',
      date: addDaysToDateKey(advent1, 14),
      category: 'catholic',
      group: 'catholic_major',
      isObligation: false,
      note: 'Gaudete Sunday of Advent — rejoice in the nearness of Christmas.',
    },
    {
      observanceKey: 'catholic_advent_4',
      title: 'Fourth Sunday of Advent',
      date: addDaysToDateKey(advent1, 21),
      category: 'catholic',
      group: 'catholic_major',
      isObligation: false,
      note: 'Final Sunday of Advent directly preparing for the Nativity of the Lord.',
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

/**
 * Resolves tomorrow's birthdays (handling Feb 29 on non-leap Feb 28 & Dec 31 -> Jan 1 rollover),
 * Catholic liturgical observances, custom events, and user Parish events.
 */
export function resolveNoticesForTargetDate({
  targetDateKey,
  calendarEvents = [],
  subscription = { cbcnHolyDays: true, catholicMajorFeasts: true },
  customParishEvents = [],
} = {}) {
  const obsList = getSubscribedObservancesInRange({
    fromKey: targetDateKey,
    toKey: targetDateKey,
    subscription: {
      cbcnHolyDays: subscription?.cbcnHolyDays !== false,
      catholicMajorFeasts: subscription?.catholicMajorFeasts !== false,
      muslimFestivals: false,
      nigerianPublicHolidays: false,
      mutedObservanceKeys: subscription?.mutedObservanceKeys || [],
    },
  });

  const catholicEvents = [...obsList];
  for (const cp of customParishEvents || []) {
    if (!cp?.date) continue;
    const matches =
      cp.date === targetDateKey ||
      (cp.yearly && doesYearlyDateMatchTarget(cp.date, targetDateKey));
    if (matches) {
      catholicEvents.push({
        observanceKey: cp.observanceKey || `parish:${cp.title}`,
        title: cp.title,
        date: targetDateKey,
        category: 'catholic',
        isObligation: Boolean(cp.isObligation),
        note: cp.note || 'Custom parish observance.',
      });
    }
  }

  const birthdays = [];
  const otherEvents = [];

  for (const ev of calendarEvents || []) {
    if (ev?.completed) continue;
    const rec = ev?.recurrence?.freq || 'none';
    const matches =
      ev.date === targetDateKey ||
      (rec === 'yearly' && doesYearlyDateMatchTarget(ev.date, targetDateKey));
    if (!matches) continue;

    if (ev.category === 'birthday') {
      birthdays.push(ev);
    } else if (ev.category === 'catholic') {
      catholicEvents.push(ev);
    } else {
      otherEvents.push(ev);
    }
  }

  return {
    targetDateKey,
    birthdays,
    catholicEvents,
    otherEvents,
  };
}
