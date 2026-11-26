/**
 * Realistic Room Zero Mock Data for Phase D3 Previews (zero lorem ipsum).
 * Derived directly from EXERCISE_REGISTRY, MOVEMENT_LADDERS, Languages, CS Stage 1,
 * Lagos Lekki Phase 1 Cardio routes, Chess positions, and November 2026 Calendar events.
 */

export const MOCK_USER = {
  name: 'Oji Michael',
  timezone: 'Africa/Lagos',
  streakDays: 9,
  dayNumber: 14,
};

export const MOCK_DASHBOARD = {
  pressureScore: 62,
  pressureBandLabel: 'Balanced',
  pressureDelta7d: 4,
  pressureSummary: 'Steady workload across CS foundations, French dictation, and upper-body strength.',
  timePressurePct: 112,
  modules: [
    { key: 'cs', label: 'CS Track', weightPct: 28, score: 74, detail: 'Stage 2 · 45m studied · 1 revision due' },
    { key: 'drills', label: 'Drills', weightPct: 16, score: 58, detail: 'Pressure 112% · 3 sessions this week' },
    { key: 'languages', label: 'Languages', weightPct: 16, score: 66, detail: 'French story + Igbo tone shadowing' },
    { key: 'bodyweight', label: 'Body Forge', weightPct: 16, score: 60, detail: 'Upper Push/Pull logged · 3.0 km planned' },
    { key: 'chess', label: 'Chess Lab', weightPct: 12, score: 52, detail: '642 Rapid · Boden’s Mate lesson open' },
    { key: 'calendar', label: 'Calendar', weightPct: 12, score: 50, detail: '2 blocks scheduled in next 72 hours' },
  ],
  checklist: [
    { id: 'cs', module: 'CS Track', title: 'CS study block', meta: 'Arrays & loops timed check · 45 min', done: true },
    { id: 'lang', module: 'Languages', title: 'French story dictation', meta: 'Le nouveau voisin (Level 2)', done: false },
    { id: 'body', module: 'Body Forge', title: 'Upper body split & core', meta: '6 exercises · 30 min', done: true },
    { id: 'chess', module: 'Chess Lab', title: '1 tactical lesson or rapid game', meta: 'Module 3 · Boden’s Mate', done: false },
  ],
};

export const MOCK_CS = {
  stage: {
    order: 2,
    title: 'Operators, Expressions & Control Flow in JavaScript',
    daysElapsed: 3,
    plannedDays: 4,
    overdue: false,
    status: 'active',
    nextAction: 'Write 3 small loops converting Naira prices into discounted totals without helper libraries.',
  },
  clockText: '22:45:12',
  unreadCount: 2,
  messages: [
    {
      role: 'user',
      time: '21:58',
      text: 'I understand strict equality (===) now, should I move straight to loops or practice conditionals first?',
    },
    {
      role: 'mentor',
      time: '21:59',
      text: 'Spend 15 minutes drilling edge cases with `NaN`, empty strings, and nested `if / else if` branches first. Once you can trace five inputs cleanly on paper without running Node, open the loop exercises.',
    },
    {
      role: 'user',
      time: '22:14',
      text: 'Got it — finished the 5 hand-traced examples. Can you start a 25m focus timer for the loop block?',
    },
    {
      role: 'mentor',
      time: '22:14',
      text: 'Focus timer started for 25:00. Keep DevTools closed until you write your first pass by hand.',
    },
  ],
  roadmapGroups: [
    {
      id: 'beginner',
      title: 'Beginner JavaScript Foundations (Stages 1–8)',
      stages: [
        { order: 1, title: 'Variables, Types & Strings', days: '3/3 days', status: 'completed' },
        { order: 2, title: 'Operators, Expressions & Control Flow', days: 'Day 3 of 4', status: 'active' },
        { order: 3, title: 'Decisions in Code: Conditionals & Switch', days: '4 planned days', status: 'locked' },
        { order: 4, title: 'Loops & Iteration Patterns', days: '5 planned days', status: 'locked' },
      ],
    },
    {
      id: 'core',
      title: 'Core Full-Stack Track (Stages 9–18)',
      stages: [
        { order: 9, title: 'Git Workflow & Modular Node.js', days: '6 planned days', status: 'locked' },
        { order: 12, title: 'Express REST APIs & MongoDB Modeling', days: '8 planned days', status: 'locked' },
      ],
    },
  ],
  buildRubric: [
    { criterion: 'README & local setup steps', score: 18, max: 20, status: 'pass' },
    { criterion: 'Automated unit/integration tests', score: 14, max: 20, status: 'warn' },
    { criterion: 'Git hygiene & secret safety (.env ignored)', score: 15, max: 15, status: 'pass' },
    { criterion: 'Live deployment & WCAG AA accessibility', score: 9, max: 15, status: 'warn' },
  ],
  opportunities: [
    {
      name: 'Clinique Saint-Jean Akpakpa',
      city: 'Cotonou, BJ',
      category: 'Healthcare SME',
      websiteStatus: 'HTTP timeout / outdated mobile menu',
      verdict: 'Learn & pitch',
      quoteNgn: '₦180,000 – ₦280,000 / 75k–115k FCFA (est.)',
    },
    {
      name: 'Boulangerie L’Épi d’Or',
      city: 'Cotonou, BJ',
      category: 'Local Retail',
      websiteStatus: 'No mobile ordering menu',
      verdict: 'Warm outreach',
      quoteNgn: '₦120,000 – ₦190,000 / 50k–80k FCFA (est.)',
    },
    {
      name: 'Lekki Physiotherapy Hub',
      city: 'Lagos, NG',
      category: 'Clinic Booking',
      websiteStatus: 'Broken viewport on 390px phone',
      verdict: 'Audit ready',
      quoteNgn: '₦220,000 – ₦350,000 (est.)',
    },
  ],
};

export const FRENCH_ACCENTS = ['é', 'è', 'ê', 'à', 'â', 'ç', 'ô', 'û', 'ù', 'î', 'ï', 'œ'];

export const MOCK_LANGUAGES = {
  igboPhrases: [
    { igbo: 'Ụtụtụ ọma, kedu ka ị mere?', english: 'Good morning, how are you?', level: 'Level 1 · Greetings', note: 'Sub-dotted ụ and ị indicate open vowel harmony.' },
    { igbo: 'A na m amụ asụsụ Igbo kwa ụbọchị.', english: 'I learn Igbo every day.', level: 'Level 2 · Routine', note: 'Keep steady mid-low tone across "a na m".' },
    { igbo: 'Biko gwa m mgbe i rutere.', english: 'Please tell me when you arrive.', level: 'Level 3 · Conversation', note: 'Polite request opener.' },
  ],
  frenchStory: {
    title: 'Le nouveau voisin',
    level: 2,
    english:
      'Yesterday, Julie heard strange noises coming from her neighbour’s basement. Curious, she walked down the stairs and discovered a small grey cat hiding behind an old cardboard box.',
    frenchTarget: 'Hier, Julie a entendu des bruits étranges venant du sous-sol de son voisin.',
    typedDraft: 'Hier, Julie a entendu des bruits etranges',
  },
  frenchSentence: {
    level: 2,
    english: 'Every evening after training, I review twenty French words carefully before sleep.',
    frenchTarget: 'Chaque soir après l’entraînement, je révise vingt mots français avant de dormir.',
    typedDraft: 'Chaque soir après l’entraînement,',
  },
  writePrompt: {
    title: 'Raconte ta journée',
    level: 2,
    tense: 'Passé composé + Présent',
    minWords: 50,
    targetWords: [
      { word: 'matin', meaning: 'morning', detected: true },
      { word: 'courage', meaning: 'courage / steadiness', detected: true },
      { word: 'réussir', meaning: 'to succeed (verb, conjugated forms accepted)', detected: false },
    ],
    draft:
      "Aujourd'hui je me suis levé tôt le matin pour travailler mes boucles JavaScript. Même quand un exercice était difficile, j'ai gardé mon calme et continué avec courage.",
  },
  missedWords: [
    { word: 'l’entraînement', pos: 'noun (m.)', meaning: 'training / workout', due: 'Due now', ease: '2.4' },
    { word: 'étrange', pos: 'adjective', meaning: 'strange / unusual', due: 'In 4 hours', ease: '2.5' },
    { word: 'réussir', pos: 'verb', meaning: 'to succeed', due: 'Tomorrow', ease: '2.6' },
  ],
  dictionaryWords: [
    { word: 'apprentissage', pos: 'noun', level: 'L2', meaning: 'learning / apprenticeship', example: 'L’apprentissage demande de la régularité.' },
    { word: 'régularité', pos: 'noun', level: 'L2', meaning: 'consistency / regularity', example: 'Un petit progrès chaque jour construit la maîtrise.' },
    { word: 'calmement', pos: 'adverb', level: 'L1', meaning: 'calmly', example: 'Il répond calmement aux questions difficiles.' },
  ],
};

export const MOCK_EXERCISES = [
  {
    key: 'wall_pushup',
    name: 'Wall Push-Up',
    muscle: 'Chest',
    tier: 'Beginner · Rung 1/8',
    tempo: '1.5-0.3-1.2-0',
    reps: '3 × 12 reps',
    pose: 'wall_pushup',
    summary: 'Vertical pushing progression building pectoral activation and wrist comfort.',
    steps: [
      'Stand an arm’s length from the wall with palms shoulder-width apart.',
      'Lower chest slowly toward the wall keeping elbows at 45°.',
      'Pause briefly, then press back smoothly to full extension.',
    ],
  },
  {
    key: 'incline_pushup',
    name: 'Incline Push-Up (Bench)',
    muscle: 'Chest',
    tier: 'Beginner · Rung 2/8',
    tempo: '2-1-2-0',
    reps: '3 × 10 reps',
    pose: 'incline_pushup',
    summary: 'Angle-reduced push-up emphasizing lower pectorals and scapular stability.',
    steps: [
      'Hands planted firmly on a sturdy counter or bench edge.',
      'Lower chest between hands under a two-second count.',
      'Press away without letting the lower back sag.',
    ],
  },
  {
    key: 'table_inverted_row',
    name: 'Table Inverted Row',
    muscle: 'Back',
    tier: 'Intermediate · Rung 3/4',
    tempo: '2-1-1-1',
    reps: '3 × 8 reps',
    pose: 'row',
    summary: 'Horizontal pulling mechanic strengthening mid-back, rear delts, and grip.',
    steps: [
      'Grip sturdy table edge shoulder-width with straight plank body.',
      'Pull chest cleanly to the table edge squeezing shoulder blades.',
      'Control the descent over two full seconds.',
    ],
  },
  {
    key: 'bulgarian_split_squat',
    name: 'Bulgarian Split Squat',
    muscle: 'Legs',
    tier: 'Intermediate · Rung 3/5',
    tempo: '2-1-1-0',
    reps: '3 × 8 / side',
    pose: 'squat',
    summary: 'Unilateral lower-body strength developer balancing knee tracking and glute drive.',
    steps: [
      'Rest rear instep comfortably on a low bench.',
      'Drop hips vertically until the front thigh reaches parallel.',
      'Drive through the mid-foot back to upright stance.',
    ],
  },
  {
    key: 'pike_pushup',
    name: 'Floor Pike Push-Up',
    muscle: 'Shoulders',
    tier: 'Beginner · Rung 1/5',
    tempo: '2-0-1-0',
    reps: '3 × 6 reps',
    pose: 'pike',
    summary: 'Overhead pressing foundation targeting anterior deltoids and serratus.',
    steps: [
      'Form an inverted-V hinge with hips lifted high.',
      'Shift crown of the head slightly forward of hands on descent.',
      'Press smoothly back into full overhead lock.',
    ],
  },
  {
    key: 'hollow_body_hold',
    name: 'Hollow Body Hold',
    muscle: 'Abs & Core',
    tier: 'Beginner · Rung 2/7',
    tempo: 'Isometric hold',
    reps: '3 × 25 sec',
    pose: 'plank',
    summary: 'Anti-extension core bracing pattern anchoring all straight-arm calisthenics.',
    steps: [
      'Press lower lumbar flat into the floor before lifting ribs.',
      'Extend legs until lower back wants to arch, then raise slightly higher.',
      'Breathe steadily through pursed lips throughout the hold.',
    ],
  },
];

export const MOCK_CARDIO = {
  locationLabel: 'Lekki Phase 1 · Admiralty Way, Lagos',
  coordsText: '6.4474° N, 3.4723° E',
  routeName: 'Admiralty Way Loop',
  distanceKm: '3.02 km',
  estMinutes: 20,
  elapsedText: '11:42',
  coveredKm: '1.84',
  paceText: '05:24 /km',
  gpsAccuracyLocked: '12 m',
  gpsAccuracyLocking: '±160 m',
  savedRoutes: [
    { name: 'Admiralty Way Loop', distance: '3.02 km', mode: 'Loop circuit', lastRun: '4 days ago' },
    { name: 'Omole Phase 1 Estate', distance: '5.00 km', mode: 'Out & back', lastRun: 'Last week' },
  ],
  history: [
    { date: 'Nov 23', route: 'Admiralty Way Loop', dist: '3.05 km', time: '16:28', pace: '5:24 /km' },
    { date: 'Nov 19', route: 'Morning Free Run', dist: '4.12 km', time: '22:45', pace: '5:31 /km' },
    { date: 'Nov 14', route: 'Lekki Link Out & Back', dist: '5.00 km', time: '27:10', pace: '5:26 /km' },
  ],
};

export const MOCK_CALENDAR = {
  monthLabel: 'November 2026',
  streak: 9,
  bestStreak: 14,
  activeDays: 19,
  totalEvents: 24,
  selectedDayLabel: 'Thu, Nov 26',
  events: [
    { id: 1, title: 'CS Stage 2 Timed Loops', time: '09:30', duration: '45 min', module: 'CS Track' },
    { id: 2, title: 'Upper Body Push & Pull', time: '17:30', duration: '35 min', module: 'Body Forge' },
    { id: 3, title: 'French Story Dictation', time: '20:15', duration: '20 min', module: 'Languages' },
  ],
};
