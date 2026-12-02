/**
 * Graded 5-Level Standard Igbo Curriculum Ladder (5.5):
 * Level 1: Core Words (1-word foundations, tones & sub-dots)
 * Level 2: Short Phrases (2-3 word everyday expressions)
 * Level 3: Everyday Sentences (complete conversational & tonal-contrast sentences)
 * Level 4: Short Dialogues (realistic multi-turn 2-speaker Igbo exchanges)
 * Level 5: Graded Igbo Stories (short tonal stories with audio + comprehension quizzes)
 */

export const IGBO_LADDER_META = Object.freeze([
  {
    level: 1,
    title: 'Core Words',
    shortLabel: 'L1 · Words',
    subtitle: 'Single high-frequency words with sub-dots (ị, ọ, ụ, ṅ) and tones',
    unlockRuleText: 'Open from day one',
    requiredCount: 0,
  },
  {
    level: 2,
    title: 'Short Phrases',
    shortLabel: 'L2 · Phrases',
    subtitle: '2–3 word greetings, polite requests, and daily building blocks',
    unlockRuleText: 'Pass 5+ Level 1 word exercises (Listen, Drills, or Shadowing)',
    requiredCount: 5,
  },
  {
    level: 3,
    title: 'Everyday Sentences',
    shortLabel: 'L3 · Sentences',
    subtitle: 'Full sentences, questions, and minimal-pair tone contrasts in context',
    unlockRuleText: 'Pass 5+ Level 2 phrase exercises',
    requiredCount: 5,
  },
  {
    level: 4,
    title: 'Short Dialogues',
    shortLabel: 'L4 · Dialogues',
    subtitle: 'Back-and-forth natural exchanges (greetings, market, home, food)',
    unlockRuleText: 'Pass 5+ Level 3 sentence exercises',
    requiredCount: 5,
  },
  {
    level: 5,
    title: 'Graded Stories',
    shortLabel: 'L5 · Stories',
    subtitle: 'Short Igbo reading & listening stories with comprehension questions',
    unlockRuleText: 'Complete 3+ Level 4 dialogues',
    requiredCount: 3,
  },
]);

export const IGBO_CONVERSATION_SCENARIOS = Object.freeze([
  { id: 'greetings', label: 'Greetings & Courtesy', starterIgbo: 'Ndēwō! Kèdụ̀ kà ị́ mèrè tàá?', starterEnglish: 'Hello! How are you doing today?' },
  { id: 'market', label: 'Market & Bargaining', starterIgbo: 'Nnọ́ọ̀ n’àhị́á! Gịnị́ kà ị́ chọ̀rọ̀ ị́zụ́ tàá?', starterEnglish: 'Welcome to the market! What do you want to buy today?' },
  { id: 'family', label: 'Family & Home', starterIgbo: 'Ńdị́ ụ́lọ̀ gị́ kèdụ̀ kà há dị̀?', starterEnglish: 'How is your family doing?' },
  { id: 'food', label: 'Food & Kitchen', starterIgbo: 'Ágụ́ụ́ ọ́ nà-àgụ́ gị́? Kèdụ̀ nrí ị́ chọ̀rọ̀?', starterEnglish: 'Are you hungry? Which food would you like?' },
  { id: 'travel', label: 'Directions & Daily Routine', starterIgbo: 'Kèdụ̀ ébé ị́ nà-àgá n’ụ̀tụ̀tụ̀ à?', starterEnglish: 'Where are you heading this morning?' },
]);

export const GRADED_IGBO_L4_DIALOGUES = [
  {
    igbo: 'Ìkè nà Àdá — Ụ̀tụ̀tụ̀ Ọ́mā (Morning Greeting)',
    english: 'Ike and Ada — Morning Greeting',
    level: 4,
    type: 'dialogue',
    partOfSpeech: 'dialogue',
    pack: 'greetings',
    notes: 'Dialogue 1: Formal morning greeting and asking about family.',
    verified: true,
    source: 'seed',
    dialogueTurns: [
      { speaker: 'Ìkè', igbo: 'Ụ̀tụ̀tụ̀ ọ́mā, Àdá. Ị́ bòòlà chī?', english: 'Good morning, Ada. Did you wake up well?' },
      { speaker: 'Àdá', igbo: 'Éé, á bòòlà m̀ chī. Ndēwō, Ìkè. Ńdị́ ụ́lọ̀ gị́ kèdụ̀?', english: 'Yes, I woke up well. Hello, Ike. How is your family?' },
      { speaker: 'Ìkè', igbo: 'Há dị̀ mmā níílé, í mèèlà. À nà m̀ àgá ọ́rụ́ úgbú à.', english: 'They are all well, thank you. I am going to work now.' },
      { speaker: 'Àdá', igbo: 'Ọ́ dị̀ mmá. Jèé ǹkè ọ́má, kà èmésị́á!', english: 'Alright. Go well, see you later!' },
    ],
    comprehensionQuestions: [
      {
        id: 'd1_q1',
        question: 'Where is Ike going?',
        options: ['To work (ọ́rụ́)', 'To the market (àhị́á)', 'To sleep (ụ́rá)', 'To school (ụ́lọ̀ ákwụ́kwọ́)'],
        correctIndex: 0,
        explanation: 'Ike says: "À nà m̀ àgá ọ́rụ́ úgbú à" — I am going to work now.',
      },
      {
        id: 'd1_q2',
        question: 'How does Ada wish Ike goodbye?',
        options: ['Kà chí fōo (Good night)', 'Jèé ǹkè ọ́má, kà èmésị́á (Go well, see you later)', 'Bíkó nyé m̀ mmírī', 'Á dị̀ghị̀ m̀ mmá'],
        correctIndex: 1,
        explanation: 'Ada says "Jèé ǹkè ọ́má, kà èmésị́á!"',
      },
    ],
  },
  {
    igbo: 'N’Àhị́á Ọ́nị̀chà (Bargaining at Onitsha Market)',
    english: 'At Onitsha Market — Buying Food',
    level: 4,
    type: 'dialogue',
    partOfSpeech: 'dialogue',
    pack: 'numbers',
    notes: 'Dialogue 2: Asking prices politely and bargaining in Igbo.',
    verified: true,
    source: 'seed',
    dialogueTurns: [
      { speaker: 'Onye Àhị́á (Seller)', igbo: 'Nnọ́ọ̀! Bị́á zụ̀rụ́ jí ọ́hụ́rụ́ nà òsè.', english: 'Welcome! Come buy fresh yam and pepper.' },
      { speaker: 'Ngozi', igbo: 'Dāalụ́. Bíkó, égō òlé kà jí à bụ̀?', english: 'Thank you. Please, how much is this yam?' },
      { speaker: 'Onye Àhị́á', igbo: 'Ọ́ bụ̀ púkù náị́rà àbụ́ọ́, mà màkà gị́, nyé m̀ ótù púkù nà náị́rà ìsé.', english: 'It is two thousand naira, but for you, give me one thousand five hundred naira.' },
      { speaker: 'Ngozi', igbo: 'Í mèèlà! Wèrè égō gị́, kà chí dùú gị́.', english: 'Thank you! Take your money, may God guide you.' },
    ],
    comprehensionQuestions: [
      {
        id: 'd2_q1',
        question: 'What was the initial price of the yam?',
        options: ['₦1,000', '₦2,000 (púkù náị́rà àbụ́ọ́)', '₦5,000', '₦500'],
        correctIndex: 1,
        explanation: 'The seller initially quotes "púkù náị́rà àbụ́ọ́" (two thousand naira).',
      },
      {
        id: 'd2_q2',
        question: 'What did Ngozi ask with "Égō òlé kà jí à bụ̀?"',
        options: ['Where is the farm?', 'How much is this yam?', 'Are you hungry?', 'Give me water please.'],
        correctIndex: 1,
        explanation: '"Égō òlé..." means "How much money...".',
      },
    ],
  },
  {
    igbo: 'N’Úsèkwú Ńnē (In Mother’s Kitchen)',
    english: 'In Mother’s Kitchen — Hospitality',
    level: 4,
    type: 'dialogue',
    partOfSpeech: 'dialogue',
    pack: 'food',
    notes: 'Dialogue 3: Washing hands, water, and eating together.',
    verified: true,
    source: 'seed',
    dialogueTurns: [
      { speaker: 'Ńnē', igbo: 'Ńwá m̀, bíkó wètárá m̀ íkó mmírī óyí.', english: 'My child, please bring me a cup of cool water.' },
      { speaker: 'Chidi', igbo: 'Ńgwa ńnē, mmírī dị̀ n’élú tébùlù. Gịnị́ kà ányị́ nà-èrí?', english: 'Right away mother, the water is on the table. What are we eating?' },
      { speaker: 'Ńnē', igbo: 'Ányị́ nà-èrí òfè ègúsì nà jí. Kwọ́ọ́ áká gị́ n’ńchà túppú í ríé.', english: 'We are eating egusi soup and yam. Wash your hands with soap before you eat.' },
      { speaker: 'Chidi', igbo: 'Á kwọ́ọ́là m̀ áká. Nrí à tọ̀rọ̀ ụtọ́ ǹkè úkwú!', english: 'I have washed my hands. This food is very delicious!' },
    ],
    comprehensionQuestions: [
      {
        id: 'd3_q1',
        question: 'What does Mother tell Chidi to do before eating?',
        options: ['Go outside', 'Wash hands with soap (Kwọ́ọ́ áká gị́ n’ńchà)', 'Buy bread', 'Close the door'],
        correctIndex: 1,
        explanation: '"Kwọ́ọ́ áká gị́ n’ńchà túppú í ríé" — Wash your hands with soap before eating.',
      },
    ],
  },
  {
    igbo: 'Ị́jụ́ Ụ́zọ̀ (Asking for Directions)',
    english: 'Asking for Directions in Town',
    level: 4,
    type: 'dialogue',
    partOfSpeech: 'dialogue',
    pack: 'places',
    notes: 'Dialogue 4: Turning right and heading straight ahead.',
    verified: true,
    source: 'seed',
    dialogueTurns: [
      { speaker: 'Onye Ìjè', igbo: 'Ńdọ́ọ́, òlèé úzọ̀ ụ́lọ̀ ọ́gwụ̀?', english: 'Excuse me, which way is the hospital?' },
      { speaker: 'Éméká', igbo: 'Gáá n’íhú, tụ̀ghárị́á n’àkà ǹrí n’ámá úkwú.', english: 'Go straight ahead, turn right at the main junction.' },
      { speaker: 'Onye Ìjè', igbo: 'Ọ́ dị̀ ányá sí ébé à?', english: 'Is it far from here?' },
      { speaker: 'Éméká', igbo: 'M̀bá, ọ́ dị̀ ǹsọ́. Í mèèlà, jèé ǹkè ọ́má.', english: 'No, it is close. Thank you, go well.' },
    ],
    comprehensionQuestions: [
      {
        id: 'd4_q1',
        question: 'Is the hospital far away?',
        options: ['Yes, very far', 'No, it is close (M̀bá, ọ́ dị̀ ǹsọ́)', 'It is closed', 'He does not know'],
        correctIndex: 1,
        explanation: 'Emeka replies "M̀bá, ọ́ dị̀ ǹsọ́" (No, it is close).',
      },
    ],
  },
];

export const GRADED_IGBO_L5_STORIES = [
  {
    igbo: 'Ụ́bọ̀chị̀ Àhị́á Ńnékà (Nneka’s Market Day)',
    english: 'Nneka’s Market Day',
    level: 5,
    type: 'story',
    partOfSpeech: 'story',
    pack: 'numbers',
    exampleIgbo:
      'N’ụ̀tụ̀tụ̀ Ékè, Ńnékà tètàrà n’élékéré ìsíì. Ó wèrè àkpà yá, gáá àhị́á úkwú. N’àhị́á, ọ́ zụ̀rụ̀ jí, àkwá, nà m̀kpụ́rụ́ ósísí ọ́hụ́rụ́. Ọ́ kwụ̀rụ̀ égō n’ùdò, lọ̀tá ụ́lọ̀ tàá nrí ụtọ́ nà ézínáụ̀lọ̀ yá.',
    exampleEnglish:
      'On Eke morning, Nneka woke up at six o’clock. She took her bag and went to the main market. At the market, she bought yam, eggs, and fresh fruit. She paid calmly and returned home to eat delicious food with her family.',
    notes: 'Level 5 Story 1 — Focus on time, market nouns, and past tense -rV suffixes (tètàrà, wèrè, zụ̀rụ̀, kwụ̀rụ̀).',
    verified: true,
    source: 'seed',
    dialogueTurns: [
      { speaker: 'Ahịrị 1', igbo: 'N’ụ̀tụ̀tụ̀ Ékè, Ńnékà tètàrà n’élékéré ìsíì.', english: 'On Eke morning, Nneka woke up at six o’clock.' },
      { speaker: 'Ahịrị 2', igbo: 'Ó wèrè àkpà yá, gáá àhị́á úkwú.', english: 'She took her bag and went to the main market.' },
      { speaker: 'Ahịrị 3', igbo: 'N’àhị́á, ọ́ zụ̀rụ̀ jí, àkwá, nà m̀kpụ́rụ́ ósísí ọ́hụ́rụ́.', english: 'At the market, she bought yam, eggs, and fresh fruit.' },
      { speaker: 'Ahịrị 4', igbo: 'Ọ́ kwụ̀rụ̀ égō n’ùdò, lọ̀tá ụ́lọ̀ tàá nrí ụtọ́ nà ézínáụ̀lọ̀ yá.', english: 'She paid calmly and returned home to eat delicious food with her family.' },
    ],
    comprehensionQuestions: [
      {
        id: 's1_q1',
        question: 'On which Igbo market day did Nneka go shopping?',
        options: ['Órìè', 'Ékè', 'Àfọ̀', 'Ńkwọ́'],
        correctIndex: 1,
        explanation: 'The first sentence states: "N’ụ̀tụ̀tụ̀ Ékè..." (On Eke morning).',
      },
      {
        id: 's1_q2',
        question: 'What three items did Nneka buy at the market?',
        options: [
          'Clothes, shoes, and a clock',
          'Yam (jí), eggs (àkwá), and fresh fruit (m̀kpụ́rụ́ ósísí)',
          'Books, pens, and chairs',
          'Soap, brooms, and pots',
        ],
        correctIndex: 1,
        explanation: '"ọ́ zụ̀rụ̀ jí, àkwá, nà m̀kpụ́rụ́ ósísí ọ́hụ́rụ́."',
      },
      {
        id: 's1_q3',
        question: 'At what time did Nneka wake up?',
        options: ['Six o’clock (élékéré ìsíì)', 'Eight o’clock (élékéré àsátọ́)', 'Two o’clock', 'Noon'],
        correctIndex: 0,
        explanation: '"tètàrà n’élékéré ìsíì" = woke up at 6 o’clock.',
      },
    ],
  },
  {
    igbo: 'Ùchú Nà Ǹdị̀dì (Diligence and Patience)',
    english: 'Diligence and Patience — Learning Every Day',
    level: 5,
    type: 'story',
    partOfSpeech: 'story',
    pack: 'common_verbs',
    exampleIgbo:
      'Òbí nà-àmụ́ ásụ́sụ́ Ị̀gbò kwà ụ́bọ̀chị̀. N’ụ̀tụ̀tụ̀, ọ́ nà-ègé ńtị̀ n’ókwú írí, dèé há n’ákwụ́kwọ́ yá. M̀gbè ọ́ dàrà ǹjọ́, ó bèghị́ ákwá — ọ́ nà-ànwà ọ́zọ́. Ọ́ mààrà nà òtù ǹzọ́ụ́kwụ́ n’ótù ógè gà-èwétá m̀mérí.',
    exampleEnglish:
      'Obi learns Igbo every day. In the morning, he listens to ten words and writes them in his notebook. When he makes a mistake, he does not cry — he tries again. He knows that one step at a time will bring victory.',
    notes: 'Level 5 Story 2 — Focus on progressive tense (nà-àmụ́, nà-ègé) and proverbs.',
    verified: true,
    source: 'seed',
    dialogueTurns: [
      { speaker: 'Ahịrị 1', igbo: 'Òbí nà-àmụ́ ásụ́sụ́ Ị̀gbò kwà ụ́bọ̀chị̀.', english: 'Obi learns the Igbo language every day.' },
      { speaker: 'Ahịrị 2', igbo: 'N’ụ̀tụ̀tụ̀, ọ́ nà-ègé ńtị̀ n’ókwú írí, dèé há n’ákwụ́kwọ́ yá.', english: 'In the morning, he listens to ten words and writes them in his book.' },
      { speaker: 'Ahịrị 3', igbo: 'M̀gbè ọ́ dàrà ǹjọ́, ó bèghị́ ákwá — ọ́ nà-ànwà ọ́zọ́.', english: 'When he misses an item, he does not cry — he tries again.' },
      { speaker: 'Ahịrị 4', igbo: 'Ọ́ mààrà nà ótù ǹzọ́ụ́kwụ́ n’ótù ógè gà-èwétá m̀mérí.', english: 'He knows that one step at a time will bring victory.' },
    ],
    comprehensionQuestions: [
      {
        id: 's2_q1',
        question: 'How many words does Obi listen to each morning?',
        options: ['Five (ìsé)', 'Ten (írí)', 'Twenty (írí àbụ́ọ́)', 'Three (àtọ́)'],
        correctIndex: 1,
        explanation: '"ọ́ nà-ègé ńtị̀ n’ókwú írí" — he listens to ten words.',
      },
      {
        id: 's2_q2',
        question: 'What does Obi do when he makes a mistake?',
        options: ['He quits immediately', 'He cries loudly', 'He tries again (ọ́ nà-ànwà ọ́zọ́)', 'He closes his book forever'],
        correctIndex: 2,
        explanation: '"ó bèghị́ ákwá — ọ́ nà-ànwà ọ́zọ́."',
      },
    ],
  },
  {
    igbo: 'Ùtụ̀tụ̀ Mmírī Òzùzó (A Rainy Morning)',
    english: 'A Rainy Morning at Home',
    level: 5,
    type: 'story',
    partOfSpeech: 'story',
    pack: 'nature',
    exampleIgbo:
      'Mmírī zòrò ǹkè íké n’ụ̀tụ̀tụ̀ à. Íkùkù dị̀ óyí, yá mèrè ńnà m̀ jìrì yìrí ùwé ọ́kụ́. Ányị́ nọ̀dụ̀rụ̀ n’ụ́lọ̀, ṅụ́ọ́ mmírī ọ́kụ́, kwúó ókwú n’ùdò. M̀gbè ánwụ́ pụ̀tàrà, ụ́zọ̀ níílé dị̀ ọ́chá.',
    exampleEnglish:
      'It rained heavily this morning. The air was cool, so my father wore a warm shirt. We sat at home, drank warm tea/water, and talked peacefully. When the sun came out, all the paths were clean.',
    notes: 'Level 5 Story 3 — Weather vocabulary + consecutive clauses.',
    verified: true,
    source: 'seed',
    dialogueTurns: [
      { speaker: 'Ahịrị 1', igbo: 'Mmírī zòrò ǹkè íké n’ụ̀tụ̀tụ̀ à.', english: 'It rained heavily this morning.' },
      { speaker: 'Ahịrị 2', igbo: 'Íkùkù dị̀ óyí, yá mèrè ńnà m̀ jìrì yìrí ùwé ọ́kụ́.', english: 'The breeze was cool, which is why my father wore warm clothes.' },
      { speaker: 'Ahịrị 3', igbo: 'Ányị́ nọ̀dụ̀rụ̀ n’ụ́lọ̀, ṅụ́ọ́ mmírī ọ́kụ́, kwúó ókwú n’ùdò.', english: 'We sat inside the house, drank warm water, and conversed in peace.' },
      { speaker: 'Ahịrị 4', igbo: 'M̀gbè ánwụ́ pụ̀tàrà, ụ́zọ̀ níílé dị̀ ọ́chá.', english: 'When the sun came out, every path looked clean.' },
    ],
    comprehensionQuestions: [
      {
        id: 's3_q1',
        question: 'Why did the father wear warm clothes?',
        options: ['Because the breeze was cool (Íkùkù dị̀ óyí)', 'Because he was running', 'Because it was nighttime', 'Because he was going to swim'],
        correctIndex: 0,
        explanation: '"Íkùkù dị̀ óyí, yá mèrè ńnà m̀ jìrì yìrí ùwé ọ́kụ́."',
      },
      {
        id: 's3_q2',
        question: 'What happened after the sun (ánwụ́) came out?',
        options: ['It started snowing', 'All the paths were clean (ụ́zọ̀ níílé dị̀ ọ́chá)', 'Everyone fell asleep', 'They left the house without shoes'],
        correctIndex: 1,
        explanation: '"M̀gbè ánwụ́ pụ̀tàrà, ụ́zọ̀ níílé dị̀ ọ́chá."',
      },
    ],
  },
];

/**
 * Computes graded 5-level mapping for legacy L1..L7 items cleanly so L1=Words, L2=Short Phrases, L3=Sentences.
 */
export function computeGradedLevelForItem({ level, type, igbo }) {
  if (type === 'dialogue') return 4;
  if (type === 'story') return 5;
  const tokens = String(igbo || '').trim().split(/\s+/).filter(Boolean);
  if (type === 'word' || (tokens.length === 1 && !/[?!]$/.test(igbo || ''))) {
    return 1;
  }
  if (tokens.length <= 3 && type !== 'sentence') {
    return 2;
  }
  return 3;
}
