export const ROSARY_MYSTERY_SETS = Object.freeze({
  Joyful: Object.freeze([
    '1. The Annunciation',
    '2. The Visitation',
    '3. The Nativity (Birth of Jesus)',
    '4. The Presentation in the Temple',
    '5. The Finding of Jesus in the Temple',
  ]),
  Luminous: Object.freeze([
    '1. The Baptism of Jesus in the Jordan',
    '2. The Wedding at Cana',
    '3. The Proclamation of the Kingdom of God',
    '4. The Transfiguration',
    '5. The Institution of the Eucharist',
  ]),
  Sorrowful: Object.freeze([
    '1. The Agony in the Garden',
    '2. The Scourging at the Pillar',
    '3. The Crowning with Thorns',
    '4. The Carrying of the Cross',
    '5. The Crucifixion and Death of Jesus',
  ]),
  Glorious: Object.freeze([
    '1. The Resurrection',
    '2. The Ascension',
    '3. The Descent of the Holy Spirit',
    '4. The Assumption of Mary',
    '5. The Coronation of Mary as Queen of Heaven and Earth',
  ]),
});

// 0=Sun -> Glorious, 1=Mon -> Joyful, 2=Tue -> Sorrowful, 3=Wed -> Glorious,
// 4=Thu -> Luminous, 5=Fri -> Sorrowful, 6=Sat -> Joyful
const WEEKDAY_ROSARY_MAP = Object.freeze({
  0: 'Glorious',
  1: 'Joyful',
  2: 'Sorrowful',
  3: 'Glorious',
  4: 'Luminous',
  5: 'Sorrowful',
  6: 'Joyful',
});

export function getRosaryForDate(localDate = '') {
  const dt = new Date(`${localDate}T12:00:00Z`);
  const dayIndex = Number.isNaN(dt.getUTCDay()) ? 0 : dt.getUTCDay();
  const setName = WEEKDAY_ROSARY_MAP[dayIndex] || 'Glorious';
  return {
    dayIndex,
    setName,
    mysteries: ROSARY_MYSTERY_SETS[setName] || ROSARY_MYSTERY_SETS.Glorious,
  };
}
