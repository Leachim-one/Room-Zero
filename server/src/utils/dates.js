import { env } from '../config/env.js';

/**
 * Returns the current date in YYYY-MM-DD format based on the specified timezone.
 * Uses native Intl.DateTimeFormat so no external timezone libraries are required.
 */
export const getTodayDateString = (timeZone = env.DEFAULT_TZ) => {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(new Date());
};

/**
 * Computes the trainee day number (1-indexed) based on user's registration date
 * and current date in their specific timezone.
 */
export const calculateTraineeDay = (signupDate, timeZone = env.DEFAULT_TZ) => {
  try {
    let tz = timeZone || env.DEFAULT_TZ || 'Africa/Lagos';
    try {
      new Intl.DateTimeFormat('en-CA', { timeZone: tz });
    } catch {
      tz = 'UTC';
    }

    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });

    const parsedDate = signupDate ? new Date(signupDate) : new Date();
    const validDate = isNaN(parsedDate.getTime()) ? new Date() : parsedDate;

    const signupStr = formatter.format(validDate);
    const todayStr = formatter.format(new Date());

    const [sYear, sMonth, sDay] = signupStr.split('-').map(Number);
    const [tYear, tMonth, tDay] = todayStr.split('-').map(Number);

    const startUtc = Date.UTC(sYear, sMonth - 1, sDay);
    const currentUtc = Date.UTC(tYear, tMonth - 1, tDay);

    const diffDays = Math.floor((currentUtc - startUtc) / (1000 * 60 * 60 * 24));
    return Math.max(1, diffDays + 1);
  } catch (err) {
    console.warn('calculateTraineeDay failed, defaulting to Day 1:', err.message);
    return 1;
  }
};
