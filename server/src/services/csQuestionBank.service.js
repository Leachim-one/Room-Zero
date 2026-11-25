import { isDuplicateQuestion } from './csTestFingerprint.service.js';

const SCENARIOS = [
  { key: 'danfo', noun: 'danfo bus fare', item: 'rideFare', countVar: 'tripsCount', unit: 'NGN', city: 'Yaba', a: 450, b: 3 },
  { key: 'nepa', noun: 'prepaid meter units', item: 'kwhPrice', countVar: 'unitsBought', unit: 'kWh', city: 'Ikeja', a: 68, b: 15 },
  { key: 'suya', noun: 'street grill skewers', item: 'skewerCost', countVar: 'packSize', unit: 'sticks', city: 'Surulere', a: 700, b: 4 },
  { key: 'bakery', noun: 'warm bread loaves', item: 'loafPrice', countVar: 'trayCount', unit: 'loaves', city: 'Gbagada', a: 950, b: 5 },
  { key: 'dispatch', noun: 'bike delivery drop', item: 'kmCharge', countVar: 'stopsTotal', unit: 'km', city: 'Lekki', a: 320, b: 6 },
  { key: 'wallet', noun: 'daily wallet cap', item: 'feeNgn', countVar: 'transferNum', unit: 'NGN', city: 'Abuja', a: 1200, b: 2 },
  { key: 'airtime', noun: 'mobile data bundle', item: 'mbCost', countVar: 'bundleQty', unit: 'GB', city: 'Ibadan', a: 550, b: 4 },
  { key: 'tailor', noun: 'ankara fabric yard', item: 'yardRate', countVar: 'yardsUsed', unit: 'yards', city: 'Enugu', a: 1800, b: 3 },
  { key: 'cinema', noun: 'weekend ticket pass', item: 'seatPrice', countVar: 'guestsNum', unit: 'seats', city: 'Ikoyi', a: 3500, b: 2 },
  { key: 'library', noun: 'study room locker', item: 'depositNgn', countVar: 'daysKept', unit: 'days', city: 'Nsukka', a: 250, b: 7 },
  { key: 'coffee', noun: 'iced coffee cup', item: 'cupRate', countVar: 'ordersDone', unit: 'cups', city: 'Victoria Island', a: 1500, b: 3 },
  { key: 'solar', noun: 'inverter battery bank', item: 'wattLoad', countVar: 'hoursBack', unit: 'hrs', city: 'Benin', a: 400, b: 5 },
  { key: 'market', noun: 'tomato basket crate', item: 'crateCost', countVar: 'stallsCount', unit: 'crates', city: 'Mile 12', a: 2200, b: 4 },
  { key: 'parcel', noun: 'courier box weight', item: 'kgFee', countVar: 'parcelsSent', unit: 'kg', city: 'Kano', a: 800, b: 5 },
  { key: 'gym', noun: 'pushup circuit set', item: 'repTarget', countVar: 'roundsLeft', unit: 'reps', city: 'Ogba', a: 20, b: 4 },
  { key: 'fuel', noun: 'generator petrol can', item: 'literRate', countVar: 'litersAdded', unit: 'L', city: 'Festac', a: 980, b: 6 },
  { key: 'ferry', noun: 'lagoon boat crossing', item: 'passFare', countVar: 'crossings', unit: 'rides', city: 'Falomo', a: 600, b: 5 },
  { key: 'laundry', noun: 'express wash batch', item: 'shirtRate', countVar: 'bagItems', unit: 'items', city: 'Ajah', a: 350, b: 8 },
  { key: 'exam', noun: 'practice drill quiz', item: 'markPerQ', countVar: 'answeredQ', unit: 'pts', city: 'Akoka', a: 10, b: 7 },
  { key: 'invoice', noun: 'client retainer milestone', item: 'hourRate', countVar: 'billHours', unit: 'hrs', city: 'Wuse', a: 4500, b: 3 },
  { key: 'pantry', noun: 'pantry rice bag', item: 'bagWeight', countVar: 'sacksStored', unit: 'kg', city: 'Uyo', a: 50, b: 4 },
  { key: 'rain', noun: 'rainwater drum gauge', item: 'literDrop', countVar: 'drumsFull', unit: 'drums', city: 'Calabar', a: 120, b: 6 },
  { key: 'barber', noun: 'haircut queue ticket', item: 'slotMins', countVar: 'waitingFolks', unit: 'mins', city: 'Owerri', a: 25, b: 4 },
  { key: 'hostel', noun: 'hostel bed bunk tag', item: 'bunkFee', countVar: 'monthsBooked', unit: 'mos', city: 'Zaria', a: 5000, b: 3 },
  { key: 'pharmacy', noun: 'shelf syrup bottle', item: 'boxTotal', countVar: 'packsStocked', unit: 'boxes', city: 'Jos', a: 1100, b: 5 },
  { key: 'fruit', noun: 'pineapple stall bunch', item: 'unitCost', countVar: 'cratesSold', unit: 'fruits', city: 'Ondo', a: 750, b: 4 },
  { key: 'books', noun: 'printed notebook stack', item: 'pageCount', countVar: 'padsBought', unit: 'books', city: 'Warri', a: 160, b: 3 },
  { key: 'savings', noun: 'weekly ajo contribution', item: 'shareAmt', countVar: 'weeksPaid', unit: 'weeks', city: 'Ilorin', a: 2000, b: 5 },
  { key: 'playlist', noun: 'afrobeats track list', item: 'trackSec', countVar: 'songsAdded', unit: 'tracks', city: 'Kaduna', a: 195, b: 4 },
  { key: 'rent', noun: 'shared flat split', item: 'roomPart', countVar: 'flatmates', unit: 'shares', city: 'Gwarinpa', a: 6000, b: 3 },
];

const REVISION_CONTENT = {
  js_variables: {
    title: 'Using const vs let Safely Without Accidental Reassignment',
    microLesson:
      'Think of const as a sealed shipping label once stuck on a box, while let is a whiteboard slot you plan to overwrite later. Always reach for const first; JavaScript only needs let when the value itself changes (like a counter or running balance).',
    practicePrompt:
      'Write two variable lines for a prepaid balance: one const pricePerUnit that stays fixed, and one let remainingUnits that updates after a deduction.',
    checkQuestion: {
      prompt: 'Which declaration prevents accidental variable reassignment later in your program?',
      choices: ['var', 'let', 'const', 'mutable'],
      correctIndex: 2,
      explanation: 'const blocks reassignment of the binding itself, catching bugs immediately.',
    },
  },
  js_types: {
    title: 'Recognizing Primitive Types: Numbers, Strings, Booleans & Undefined',
    microLesson:
      'In JavaScript, quotes always create a string even if digits sit inside ("500" is text, 500 is a number). Mixing text and math creates weird bugs unless you check types with typeof or convert intentionally with Number(...).',
    practicePrompt:
      'Take inputText = "250" from a form and turn it into a real number before adding 50 so you get 300 instead of "25050".',
    checkQuestion: {
      prompt: 'What does typeof ("100" + 5) evaluate to in JavaScript?',
      choices: ['number', 'string', 'boolean', 'NaN'],
      correctIndex: 1,
      explanation: 'Adding a string and a number concatenates text, producing "1005" whose typeof is string.',
    },
  },
  js_strings: {
    title: 'Formatting Clean Text With Template Literals',
    microLesson:
      'Backticks (` `) let you drop variables straight inside ${...} without messy + " " + chains. It keeps messages readable and helps you build receipts, labels, and alerts fast.',
    practicePrompt:
      'Format city and fare into a single receipt sentence using backtick ${...} interpolation.',
    checkQuestion: {
      prompt: 'Which character wraps a template literal that supports ${variable} interpolation?',
      choices: ['Single quote (\')', 'Double quote (")', 'Backtick (`)', 'Square bracket ([)'],
      correctIndex: 2,
      explanation: 'Only backticks evaluate ${...} expressions inside strings.',
    },
  },
  js_coercion: {
    title: 'Why Strict Equality (===) Prevents Hidden Coercion Bugs',
    microLesson:
      'Loose equality (==) silently converts types before comparing, so "0" == false turns true in surprising ways. Strict equality (===) checks BOTH value and data type so mismatches never sneak past.',
    practicePrompt:
      'Compare userInput === 5 alongside userInput === "5" in your head and predict which matches a real numeric value.',
    checkQuestion: {
      prompt: 'What does (0 === false) return in JavaScript?',
      choices: ['true', 'false', 'undefined', 'TypeError'],
      correctIndex: 1,
      explanation: '0 is a number and false is a boolean, so strict equality === returns false.',
    },
  },
  js_operators: {
    title: 'Combining Math & Logical Operators (&&, ||, !)',
    microLesson:
      'Arithmetic operators calculate totals and remainders (%), while && demands BOTH rules pass and || only needs ONE true condition.',
    practicePrompt:
      'Check if balance >= fare && hasTicket using strict comparison.',
    checkQuestion: {
      prompt: 'With logical AND (&&), when does (condA && condB) become true?',
      choices: [
        'Whenever condA is true',
        'Only when BOTH condA and condB are true',
        'Whenever either one is true',
        'Only when both are false',
      ],
      correctIndex: 1,
      explanation: 'Logical AND requires every operand to be truthy/true.',
    },
  },
  js_conditionals: {
    title: 'Clean Branching With if / else if / else & switch',
    microLesson:
      'An if / else if chain checks rules from top to bottom and runs the FIRST branch that matches. Always order stricter/higher thresholds first so lower checks do not swallow them.',
    practicePrompt:
      'Write a 3-tier fee checker using if, else if, and else.',
    checkQuestion: {
      prompt: 'What happens inside switch(code) if a matching case omits break?',
      choices: [
        'It exits immediately',
        'Execution falls through into the next case below',
        'JavaScript throws a SyntaxError',
        'It restarts the switch',
      ],
      correctIndex: 1,
      explanation: 'Without break or return, switch keeps executing downward into subsequent cases.',
    },
  },
  js_loops: {
    title: 'Safe Loops Without Off-By-One Mistakes',
    microLesson:
      'A loop repeats work until its stop condition flips false. for...of is safest for arrays because you avoid manual index bounds errors.',
    practicePrompt:
      'Sum an array of three numbers using let total = 0 and a for...of loop.',
    checkQuestion: {
      prompt: 'Which loop statement skips the rest of the current pass and jumps to the next iteration?',
      choices: ['break', 'continue', 'return', 'exit'],
      correctIndex: 1,
      explanation: 'continue advances to the next iteration; break exits the loop completely.',
    },
  },
};

export function getRevisionContentForConcept(conceptId = 'js_variables', stageTitle = 'Current Stage') {
  const known = REVISION_CONTENT[conceptId];
  if (known) {
    return { conceptId, ...known };
  }
  const readableConcept = String(conceptId || 'core_concept')
    .replace(/^js_/, 'JavaScript ')
    .replace(/_/g, ' ');
  return {
    conceptId,
    title: `Strengthen ${readableConcept} (${stageTitle})`,
    microLesson: `Slow down on ${readableConcept}: trace what goes in, how each statement transforms the data step by step, and what comes out before moving forward.`,
    practicePrompt: `Write one tiny 4-line example demonstrating ${readableConcept} cleanly with descriptive variable names.`,
    checkQuestion: {
      prompt: `What is the best habit when debugging a mistake involving ${readableConcept}?`,
      choices: [
        'Copy random snippets until errors vanish',
        'Check inputs, trace intermediate values step by step, and verify expected output',
        'Ignore edge cases and move to the next stage',
        'Use var everywhere to skip errors',
      ],
      correctIndex: 1,
      explanation: 'Inspecting inputs and intermediate values isolates bugs cleanly without guesswork.',
    },
  };
}

function normalizeConceptForStage(conceptId = '', stageId = '') {
  if (conceptId && String(conceptId).trim()) return String(conceptId).trim();
  if (stageId.includes('ops')) return 'js_coercion';
  if (stageId.includes('cond')) return 'js_conditionals';
  if (stageId.includes('loops')) return 'js_loops';
  if (stageId.includes('func')) return 'js_functions';
  if (stageId.includes('data')) return 'js_arrays';
  if (stageId.includes('async')) return 'js_async';
  if (stageId.includes('dom')) return 'js_dom';
  return 'js_variables';
}

function buildMcqCandidate({ stageId, conceptId, sc, variantIdx, seedOffset }) {
  const concept = normalizeConceptForStage(conceptId, stageId);
  const v = (variantIdx + seedOffset) % 8;
  const price = sc.a + (variantIdx % 7) * 15;
  const qty = sc.b + (variantIdx % 5);

  const templates = {
    js_variables: [
      () => ({
        prompt: `Tracking ${sc.city} ${sc.noun}: you store a fixed base rate ${price} in \`${sc.item}\` that never changes all day. Which JS declaration protects it from reassignment?`,
        choices: ['var', 'const', 'let', 'define'],
        correctIndex: 1,
        explanation: 'const blocks reassignment so your fixed base rate cannot be overwritten by accident.',
      }),
      () => ({
        prompt: `For an active ${sc.city} ${sc.noun} counter starting at ${qty} in \`${sc.countVar}\` that increments on each sale, which keyword is appropriate?`,
        choices: ['const', 'let', 'static', 'fixed'],
        correctIndex: 1,
        explanation: 'Use let when a variable binding genuinely needs reassignment later.',
      }),
      () => ({
        prompt: `During a ${sc.noun} checkout script in ${sc.city}, writing \`const rate = ${price}; rate = ${price + 50};\` produces which runtime result?`,
        choices: [
          `Updates rate to ${price + 50}`,
          'Throws a TypeError on reassignment',
          'Silently ignores the second line',
          'Resets rate to undefined',
        ],
        correctIndex: 1,
        explanation: 'Reassigning a const binding always throws TypeError.',
      }),
      () => ({
        prompt: `When building a clean ${sc.city} ledger for ${sc.noun}, why avoid \`var ${sc.countVar} = ${qty}\` inside nested blocks?`,
        choices: [
          'var only stores strings',
          'var leaks out of if/for blocks because it is function-scoped',
          'var cannot hold numbers above 100',
          'var deletes adjacent constants',
        ],
        correctIndex: 1,
        explanation: 'var ignores block scope { }, causing confusing leaks that const and let avoid.',
      }),
      () => ({
        prompt: `A ${sc.city} ${sc.noun} script sets \`let total_${sc.key} = ${price}; total_${sc.key} += ${qty};\`. What makes \`let\` succeed where \`const\` fails?`,
        choices: [
          'let allows binding reassignment across statements',
          'let disables arithmetic errors',
          'let locks scope globally',
          'let converts numbers into strings',
        ],
        correctIndex: 0,
        explanation: '+= reassigns the variable value, which requires let rather than const.',
      }),
      () => ({
        prompt: `Look at \`let label;\` initialized before a ${sc.city} ${sc.noun} batch of ${qty} runs. Before any assignment happens, what value sits inside \`label\`?`,
        choices: ['null', '0', 'undefined', 'false'],
        correctIndex: 2,
        explanation: 'A declared but unassigned let variable defaults to undefined.',
      }),
      () => ({
        prompt: `Managing ${sc.noun} records in ${sc.city}: if \`const fee = ${price}\` holds an unchangeable rate, what makes const safer than let as your default pick?`,
        choices: [
          'Faster arithmetic execution only',
          'Readers and JavaScript know the binding will not change mid-function',
          'const skips browser memory checks',
          'const works outside JavaScript engines',
        ],
        correctIndex: 1,
        explanation: 'Defaulting to const makes code intentions clear and prevents accidental overwrites.',
      }),
      () => ({
        prompt: `Before shipping a ${sc.city} ${sc.noun} helper with \`${sc.countVar} = ${qty}\`, which rule governs valid identifier names?`,
        choices: [
          'Must start with a number',
          'Can contain letters, digits, _ or $ without starting with a digit',
          'Requires spaces between words',
          'Must match a reserved keyword like const',
        ],
        correctIndex: 1,
        explanation: 'Valid JS variable names cannot begin with a digit or use spaces.',
      }),
    ],
    js_types: [
      () => ({
        prompt: `A ${sc.city} ${sc.noun} form reads \`const raw = "${price}"\`. Which operator inspects whether \`raw\` is text instead of a number?`,
        choices: ['instance', 'typeof', 'kindof', 'datatype'],
        correctIndex: 1,
        explanation: 'typeof returns the primitive type string such as "string" or "number".',
      }),
      () => ({
        prompt: `When pricing ${sc.noun} (${qty} ${sc.unit} in ${sc.city}), why does \`Number("${price}") + ${qty}\` give ${price + qty} while \`"${price}" + ${qty}\` does not?`,
        choices: [
          'Plus with any string performs concatenation instead of numeric addition',
          'Quotes make numbers larger',
          'Number() rounds down automatically',
          'JavaScript rejects adding odd numbers',
        ],
        correctIndex: 0,
        explanation: '+ joins text when either side is a string; Number() converts first so addition works.',
      }),
      () => ({
        prompt: `Checking whether ${sc.city} ${sc.noun} payment cleared uses \`const paid = true\`. What does \`typeof paid\` evaluate to?`,
        choices: ['"true"', '"boolean"', '"bit"', '"number"'],
        correctIndex: 1,
        explanation: 'true and false belong to the "boolean" primitive type.',
      }),
      () => ({
        prompt: `In a ${sc.city} tracker for ${sc.noun}, someone writes \`const empty = null\`. What intentional signal does \`null\` represent compared to \`undefined\`?`,
        choices: [
          'An intentionally cleared or empty value',
          'A syntax failure on line 1',
          'Zero formatted as text',
          'An infinite decimal',
        ],
        correctIndex: 0,
        explanation: 'null marks an explicit empty state chosen by the developer.',
      }),
      () => ({
        prompt: `Converting messy ${sc.noun} input "abc" via \`Number("abc")\` yields \`NaN\`. Which check safely detects invalid math results?`,
        choices: [
          'value === NaN',
          'Number.isNaN(value)',
          'typeof value === "NaN"',
          'value == null',
        ],
        correctIndex: 1,
        explanation: 'NaN is never equal to itself via ===, so Number.isNaN() is the safe check.',
      }),
      () => ({
        prompt: `You log \`Boolean("")\` and \`Boolean("${sc.city}")\` for ${sc.noun} validation. Which boolean pair results?`,
        choices: [
          'true and false',
          'false and true',
          'true and true',
          'false and false',
        ],
        correctIndex: 1,
        explanation: 'Empty string "" is falsy (false), while any non-empty string is truthy (true).',
      }),
      () => ({
        prompt: `Storing ${qty} ${sc.unit} of ${sc.noun} uses \`const count = ${qty}\` vs \`const label = "${qty}"\`. How do their types differ?`,
        choices: [
          'Both have type string',
          'count is "number" while label is "string"',
          'count is "integer" while label is "char"',
          'Both behave identically under *',
        ],
        correctIndex: 1,
        explanation: 'JavaScript distinguishes numeric "number" values from quoted "string" text.',
      }),
      () => ({
        prompt: `An optional note on a ${sc.city} ${sc.noun} order is left unset (\`let note;\`). Comparing \`Boolean(note)\` yields:`,
        choices: ['true', 'false', '"undefined"', '0'],
        correctIndex: 1,
        explanation: 'undefined is one of JavaScript’s falsy values, so Boolean(undefined) is false.',
      }),
    ],
    js_strings: [
      () => ({
        prompt: `Building a ${sc.city} alert for ${qty} ${sc.unit} of ${sc.noun}: which syntax embeds \`qty\` and \`city\` cleanly in one template literal?`,
        choices: [
          '`${city}: ${qty}`',
          '"${city}: ${qty}"',
          "'${city}: ${qty}'",
          '(city + qty).template()',
        ],
        correctIndex: 0,
        explanation: 'Template literals require backticks (`) to interpolate ${...} values.',
      }),
      () => ({
        prompt: `A user types \`"  ${sc.city}  "\` for ${sc.noun} delivery. Which string method removes accidental spaces on both ends?`,
        choices: ['.cut()', '.trim()', '.stripEnds()', '.clean()'],
        correctIndex: 1,
        explanation: '.trim() removes leading and trailing whitespace cleanly.',
      }),
      () => ({
        prompt: `If \`const tag = "${sc.key}"\`, what property returns how many characters sit inside \`tag\` for ${sc.noun} validation?`,
        choices: ['tag.size()', 'tag.length', 'tag.count()', 'tag.chars'],
        correctIndex: 1,
        explanation: '.length is a string property (not a function call) holding character count.',
      }),
      () => ({
        prompt: `Matching "${sc.city.toLowerCase()}" regardless of how a customer capitalized ${sc.noun} input is safest after calling:`,
        choices: ['.toLowerCase()', '.normalizeCase()', '.lower()', '.down()'],
        correctIndex: 0,
        explanation: 'Normalizing case with .toLowerCase() makes text matching predictable.',
      }),
      () => ({
        prompt: `Checking whether a ${sc.city} ${sc.noun} note mentions "${sc.unit}" uses which built-in readable string method?`,
        choices: ['.has()', `.includes("${sc.unit}")`, `.findText("${sc.unit}")`, `.contains("${sc.unit}")`],
        correctIndex: 1,
        explanation: 'String.prototype.includes() returns true/false cleanly.',
      }),
      () => ({
        prompt: `Inside \`const line = \`${sc.city} #${qty}\`;\`, does calling \`line.toUpperCase()\` mutate the original \`line\` variable?`,
        choices: [
          'Yes, strings change in place',
          'No, JavaScript strings are immutable and a new uppercase string is returned',
          'Yes, unless declared with const',
          'Only if the string holds numbers',
        ],
        correctIndex: 1,
        explanation: 'Strings are immutable primitives; methods return new strings instead of changing old ones.',
      }),
      () => ({
        prompt: `Formatting two lines inside one message for ${sc.city} ${sc.noun} receipts works directly inside backticks by:`,
        choices: [
          'Adding a literal newline or \\n inside backticks',
          'Only using <br> tags',
          'Repeating console.log twice inside a string',
          'Backticks forbid multi-line text',
        ],
        correctIndex: 0,
        explanation: 'Template literals preserve line breaks natively inside backticks.',
      }),
      () => ({
        prompt: `Slicing the first 3 characters of code "${sc.key.toUpperCase()}${qty}" for ${sc.noun} uses which call?`,
        choices: ['.slice(0, 3)', '.cut(1, 3)', '.take(3)', '.left(3)'],
        correctIndex: 0,
        explanation: '.slice(0, 3) returns characters at indexes 0, 1, and 2.',
      }),
    ],
  };

  const bank = templates[concept] || [
    () => ({
      prompt: `Evaluating ${concept.replace(/^js_/, '').replace(/_/g, ' ')} on ${sc.city} ${sc.noun} (${qty} ${sc.unit} at ${price}): which JavaScript choice avoids silent coercion bugs?`,
      choices: [
        'Use strict comparison (===), explicit Number/String conversion, and clear const bindings',
        'Rely on == and implicit string math everywhere',
        'Store unrelated types inside one global var',
        'Skip input validation completely',
      ],
      correctIndex: 0,
      explanation: 'Strict equality, explicit types, and clean scope prevent subtle bugs.',
    }),
  ];

  const chosen = bank[v % bank.length]();
  return { ...chosen, conceptId: concept };
}

function buildPredictOutputCandidate({ stageId, conceptId, sc, variantIdx, seedOffset }) {
  const concept = normalizeConceptForStage(conceptId, stageId);
  const v = (variantIdx + seedOffset) % 8;
  const n1 = (sc.a % 90) + 12 + (variantIdx % 11);
  const n2 = sc.b + 2 + (variantIdx % 4);
  const cityTag = `${sc.city}${variantIdx % 9}`;

  const generators = [
    () => {
      const bonus = (variantIdx % 5) + 3;
      const codeSnippet = `let ${sc.countVar} = ${n2};\n${sc.countVar} = ${sc.countVar} + ${bonus};\nconsole.log(${sc.countVar});`;
      return {
        prompt: `Trace the ${sc.city} ${sc.noun} tracker below and type what console.log prints.`,
        codeSnippet,
        expectedOutput: String(n2 + bonus),
        explanation: `${sc.countVar} starts at ${n2}, then increments by ${bonus} to ${n2 + bonus}.`,
      };
    },
    () => {
      const codeSnippet = `const ${sc.item} = ${n1};\nconst doubleVal = ${sc.item} * 2;\nconsole.log(doubleVal);`;
      return {
        prompt: `What exact output appears in the terminal for this ${sc.city} ${sc.noun} calculation?`,
        codeSnippet,
        expectedOutput: String(n1 * 2),
        explanation: `${n1} * 2 equals ${n1 * 2}.`,
      };
    },
    () => {
      const codeSnippet = `const hub = "${cityTag}";\nconst qty = ${n2};\nconsole.log(\`\${hub}-\${qty}\`);`;
      return {
        prompt: `Read the template string below used for ${sc.noun} tags. Enter the exact printed string.`,
        codeSnippet,
        expectedOutput: `${cityTag}-${n2}`,
        explanation: `Template literals substitute ${cityTag} and ${n2} into "${cityTag}-${n2}".`,
      };
    },
    () => {
      const codeSnippet = `const rawText = "${n1}";\nconsole.log(typeof rawText);`;
      return {
        prompt: `Before processing ${sc.noun} input in ${sc.city}, what does typeof print below?`,
        codeSnippet,
        expectedOutput: 'string',
        explanation: `Quoted digits "${n1}" create a "string", not a "number".`,
      };
    },
    () => {
      const codeSnippet = `const exactCheck = ("${n2}" === ${n2});\nconsole.log(exactCheck);`;
      return {
        prompt: `Check the strict comparison below for ${sc.city} ${sc.noun} records. What boolean is logged?`,
        codeSnippet,
        expectedOutput: 'false',
        explanation: `Strict equality === compares type too: string "${n2}" !== number ${n2}, so false.`,
      };
    },
    () => {
      const codeSnippet = `const a = "${n1}";\nconst b = ${n2};\nconsole.log(a + b);`;
      return {
        prompt: `Watch out for type coercion while summing ${sc.noun}. What exact output gets logged?`,
        codeSnippet,
        expectedOutput: `${n1}${n2}`,
        explanation: `Because a is a string, + performs string concatenation -> "${n1}${n2}".`,
      };
    },
    () => {
      const codeSnippet = `const converted = Number("${n1}") + ${n2};\nconsole.log(converted);`;
      return {
        prompt: `A ${sc.city} form input for ${sc.noun} gets converted explicitly. What value logs?`,
        codeSnippet,
        expectedOutput: String(n1 + n2),
        explanation: `Number("${n1}") converts text to ${n1}, and adding ${n2} yields ${n1 + n2}.`,
      };
    },
    () => {
      const codeSnippet = `let tag = "${sc.key}";\nconsole.log(tag.length + ${n2});`;
      return {
        prompt: `Compute the combined character metric used for ${sc.city} ${sc.noun} labels:`,
        codeSnippet,
        expectedOutput: String(sc.key.length + n2),
        explanation: `"${sc.key}".length is ${sc.key.length}, plus ${n2} equals ${sc.key.length + n2}.`,
      };
    },
  ];

  const chosen = generators[v]();
  return { ...chosen, conceptId: concept };
}

function buildFixBugCandidate({ stageId, conceptId, sc, variantIdx, seedOffset }) {
  const concept = normalizeConceptForStage(conceptId, stageId);
  const v = (variantIdx + seedOffset) % 6;
  const suffix = `V${variantIdx + 1}`;
  const cleanKey = sc.key.charAt(0).toUpperCase() + sc.key.slice(1);
  const baseAdd = (variantIdx % 7) + 10;

  if (v === 0) {
    const fn = `update${cleanKey}Stock${suffix}`;
    return {
      conceptId: 'js_variables',
      functionName: fn,
      prompt: `Fix the reassignment bug in \`${fn}(startCount, extra)\` for ${sc.city} ${sc.noun} tracking so it adds \`extra\` and returns the new total.`,
      starterCode: `function ${fn}(startCount, extra) {\n  const current = startCount;\n  current = current + extra;\n  return current;\n}`,
      publicTestCases: [
        { label: 'adds positive delta', inputArgs: [10, 4], expected: 14 },
        { label: 'adds zero', inputArgs: [8, 0], expected: 8 },
      ],
      hiddenTestCases: [
        { label: 'larger batch', inputArgs: [100, baseAdd], expected: 100 + baseAdd },
        { label: 'small delta', inputArgs: [1, 2], expected: 3 },
      ],
      explanation: 'Changing const current to let current allows reassignment cleanly.',
    };
  }

  if (v === 1) {
    const fn = `parse${cleanKey}Total${suffix}`;
    return {
      conceptId: 'js_types',
      functionName: fn,
      prompt: `Users enter ${sc.noun} amounts as text (e.g. "250"). Fix \`${fn}(textCost, tax)\` so it performs numeric addition instead of string concatenation.`,
      starterCode: `function ${fn}(textCost, tax) {\n  return textCost + tax;\n}`,
      publicTestCases: [
        { label: 'numeric string + number', inputArgs: ['200', 50], expected: 250 },
        { label: 'both strings converted cleanly', inputArgs: ['15', '5'], expected: 20 },
      ],
      hiddenTestCases: [
        { label: 'scenario amount', inputArgs: [String(sc.a), baseAdd], expected: sc.a + baseAdd },
        { label: 'zero string', inputArgs: ['0', 12], expected: 12 },
      ],
      explanation: 'Convert both values with Number(textCost) + Number(tax) before adding.',
    };
  }

  if (v === 2) {
    const fn = `format${cleanKey}Tag${suffix}`;
    return {
      conceptId: 'js_strings',
      functionName: fn,
      prompt: `Fix \`${fn}(hub, amount)\` for ${sc.city} ${sc.noun} receipts — someone used double quotes instead of backticks so \`\${hub}\` never interpolated! Return \`<hub>: <amount>\`.`,
      starterCode: `function ${fn}(hub, amount) {\n  return "\${hub}: \${amount}";\n}`,
      publicTestCases: [
        { label: 'formats city and amount', inputArgs: [sc.city, 300], expected: `${sc.city}: 300` },
        { label: 'formats small count', inputArgs: ['Yaba', 12], expected: 'Yaba: 12' },
      ],
      hiddenTestCases: [
        { label: 'zero value', inputArgs: ['Lekki', 0], expected: 'Lekki: 0' },
        { label: 'custom amount', inputArgs: ['Ikeja', baseAdd], expected: `Ikeja: ${baseAdd}` },
      ],
      explanation: 'Switch outer quotes to backticks (`) so template literal ${...} interpolation evaluates.',
    };
  }

  if (v === 3) {
    const fn = `matchesExact${cleanKey}${suffix}`;
    return {
      conceptId: concept.includes('coercion') ? 'js_coercion' : 'js_types',
      functionName: fn,
      prompt: `Fix \`${fn}(inputVal, target)\` for ${sc.city} ${sc.noun} checks so it returns true ONLY when value AND type match exactly (rejecting "5" vs 5).`,
      starterCode: `function ${fn}(inputVal, target) {\n  return inputVal == target;\n}`,
      publicTestCases: [
        { label: 'same type and value', inputArgs: [5, 5], expected: true },
        { label: 'string vs number must be false', inputArgs: ['5', 5], expected: false },
      ],
      hiddenTestCases: [
        { label: 'false vs 0 must be false', inputArgs: [0, false], expected: false },
        { label: 'same text matches', inputArgs: [sc.city, sc.city], expected: true },
      ],
      explanation: 'Replace loose == with strict === so mismatched types fail cleanly.',
    };
  }

  if (v === 4) {
    const fn = `sum${cleanKey}Pair${suffix}`;
    return {
      conceptId: 'js_variables',
      functionName: fn,
      prompt: `Fix \`${fn}(first, second)\` which computes \`total\` for ${sc.noun} in ${sc.city} but forgot the \`return\` statement (yielding undefined).`,
      starterCode: `function ${fn}(first, second) {\n  const total = Number(first) + Number(second);\n  total;\n}`,
      publicTestCases: [
        { label: 'adds two numbers', inputArgs: [15, 25], expected: 40 },
        { label: 'handles string numbers', inputArgs: ['30', 10], expected: 40 },
      ],
      hiddenTestCases: [
        { label: 'negative + positive', inputArgs: [50, -baseAdd], expected: 50 - baseAdd },
        { label: 'zeros', inputArgs: [0, 0], expected: 0 },
      ],
      explanation: 'Add return total; so the function outputs the calculated sum.',
    };
  }

  const fn = `clean${cleanKey}Label${suffix}`;
  return {
    conceptId: 'js_strings',
    functionName: fn,
    prompt: `Fix \`${fn}(rawName)\` for ${sc.city} ${sc.noun} logs: it called \`.trim()\` without storing or returning the result, leaving messy spaces intact.`,
    starterCode: `function ${fn}(rawName) {\n  const text = String(rawName);\n  text.trim();\n  return text;\n}`,
    publicTestCases: [
      { label: 'strips surrounding whitespace', inputArgs: [`  ${sc.city}  `], expected: sc.city },
      { label: 'keeps clean text intact', inputArgs: ['Lagos'], expected: 'Lagos' },
    ],
    hiddenTestCases: [
      { label: 'tabs and spaces', inputArgs: ['  Hub  '], expected: 'Hub' },
      { label: 'blank becomes empty string', inputArgs: ['   '], expected: '' },
    ],
    explanation: 'Strings are immutable: return text.trim() instead of ignoring .trim() output.',
  };
}

function buildShortExplanationCandidate({ stageId, conceptId, sc, variantIdx, seedOffset }) {
  const concept = normalizeConceptForStage(conceptId, stageId);
  const v = (variantIdx + seedOffset) % 6;

  const prompts = [
    () => ({
      prompt: `A junior teammate handling ${sc.city} ${sc.noun} asks why \`const\` is preferred over \`let\` unless a counter changes. Explain in 2–3 clear beginner sentences with a tiny example.`,
      rubricCriteria: [
        {
          id: 'const_no_reassign',
          description: 'States that const prevents accidental reassignment after initialization',
          keywords: ['const', 'reassign', 'change', 'fixed', 'overwrite', 'prevent'],
          weight: 10,
        },
        {
          id: 'let_mutable',
          description: 'Explains let is used only when a variable value needs to update',
          keywords: ['let', 'update', 'counter', 'change', 'mutable', 'vary'],
          weight: 10,
        },
      ],
      explanation: 'Strong answers highlight const by default to block accidental overwrites, saving let for values that truly change.',
    }),
    () => ({
      prompt: `While checking ${sc.noun} totals in ${sc.city}, \`"50" + 5\` gave \`"505"\` instead of \`55\`. Explain in plain words why JavaScript did that and how to fix it.`,
      rubricCriteria: [
        {
          id: 'type_concat',
          description: 'Explains string + number triggers text concatenation instead of math',
          keywords: ['string', 'text', 'concat', 'join', 'quote'],
          weight: 10,
        },
        {
          id: 'explicit_convert',
          description: 'Shows Number(...) conversion or passing actual numeric values fixes addition',
          keywords: ['number', 'convert', 'parse', 'typeof', 'int'],
          weight: 10,
        },
      ],
      explanation: 'Strings turn + into text concatenation; converting via Number(...) restores numeric math.',
    }),
    () => ({
      prompt: `For ${sc.city} ${sc.noun} validation, explain why \`===\` is much safer than \`==\` when checking user form inputs.`,
      rubricCriteria: [
        {
          id: 'strict_type',
          description: 'Notes === checks both value and data type without coercion',
          keywords: ['===', 'type', 'value', 'strict', 'both'],
          weight: 10,
        },
        {
          id: 'loose_bug',
          description: 'Notes == silently converts types ("5" == 5), causing surprise bugs',
          keywords: ['==', 'convert', 'coercion', 'silent', 'bug', 'loose'],
          weight: 10,
        },
      ],
      explanation: 'Strict === compares value and type without silent conversion.',
    }),
    () => ({
      prompt: `In a ${sc.city} ${sc.noun} receipt formatter, why are backtick template literals better than chaining \`+\` with lots of quotes and spaces?`,
      rubricCriteria: [
        {
          id: 'backtick_interp',
          description: 'Mentions backticks allow ${expression} interpolation cleanly',
          keywords: ['backtick', '${', 'interpolat', 'embed', 'variable'],
          weight: 10,
        },
        {
          id: 'readability',
          description: 'Explains better readability / multi-line formatting without quote errors',
          keywords: ['readab', 'clean', 'space', 'line', 'easier'],
          weight: 10,
        },
      ],
      explanation: 'Backticks make dynamic strings readable with ${...} and eliminate spacing typos.',
    }),
    () => ({
      prompt: `Compare \`undefined\` and \`null\` when tracking an optional discount on a ${sc.city} ${sc.noun} receipt. When does each appear?`,
      rubricCriteria: [
        {
          id: 'undefined_meaning',
          description: 'Explains undefined means declared/missing with no value assigned yet',
          keywords: ['undefined', 'unassigned', 'missing', 'not set', 'default'],
          weight: 10,
        },
        {
          id: 'null_meaning',
          description: 'Explains null is explicitly set by code to mean empty/none on purpose',
          keywords: ['null', 'intentional', 'explicit', 'empty', 'clear'],
          weight: 10,
        },
      ],
      explanation: 'undefined = unassigned; null = intentionally cleared/empty.',
    }),
    () => ({
      prompt: `Before skipping straight to a full app, explain why checking types with \`typeof\` prevents hard-to-spot math errors in ${sc.city} ${sc.noun} scripts.`,
      rubricCriteria: [
        {
          id: 'typeof_check',
          description: 'States typeof reveals actual runtime type (e.g. "string" vs "number")',
          keywords: ['typeof', 'string', 'number', 'type', 'inspect'],
          weight: 10,
        },
        {
          id: 'bug_prevention',
          description: 'Explains catching type mismatches early avoids NaN or wrong totals',
          keywords: ['bug', 'nan', 'math', 'wrong', 'prevent', 'error'],
          weight: 10,
        },
      ],
      explanation: 'Inspecting runtime types catches quoted strings before arithmetic runs on them.',
    }),
  ];

  const chosen = prompts[v]();
  return { ...chosen, conceptId: concept };
}

function buildCodingCandidate({ stageId, conceptId, sc, variantIdx, seedOffset }) {
  const concept = normalizeConceptForStage(conceptId, stageId);
  const v = (variantIdx + seedOffset) % 6;
  const suffix = `C${variantIdx + 1}`;
  const cleanKey = sc.key.charAt(0).toUpperCase() + sc.key.slice(1);
  const stepN = (variantIdx % 7) + 2;

  if (v === 0) {
    const fn = `calc${cleanKey}Bill${suffix}`;
    return {
      conceptId: 'js_variables',
      functionName: fn,
      prompt: `Build a small helper \`${fn}(unitRate, qty)\` for ${sc.city} ${sc.noun}: multiply \`Number(unitRate)\` by \`Number(qty)\` using \`const\`/\`let\` and return the numeric total.`,
      starterCode: `function ${fn}(unitRate, qty) {\n  // Convert inputs cleanly and return the product\n  \n}`,
      publicTestCases: [
        { label: 'multiplies numbers', inputArgs: [sc.a, sc.b], expected: sc.a * sc.b },
        { label: 'handles string input', inputArgs: ['250', 4], expected: 1000 },
      ],
      hiddenTestCases: [
        { label: 'zero quantity', inputArgs: [500, 0], expected: 0 },
        { label: 'custom factor', inputArgs: [120, stepN], expected: 120 * stepN },
      ],
      explanation: 'Multiply Number(unitRate) * Number(qty) and return it.',
    };
  }

  if (v === 1) {
    const fn = `build${cleanKey}Receipt${suffix}`;
    return {
      conceptId: 'js_strings',
      functionName: fn,
      prompt: `Write \`${fn}(hub, count)\` for ${sc.city} ${sc.noun} logs returning a clean template string shaped strictly as \`"<hub> -> <count> ${sc.unit}"\`.`,
      starterCode: `function ${fn}(hub, count) {\n  // Return a template literal formatted as: Hub -> count ${sc.unit}\n  \n}`,
      publicTestCases: [
        { label: 'formats city and count', inputArgs: [sc.city, sc.b], expected: `${sc.city} -> ${sc.b} ${sc.unit}` },
        { label: 'formats another hub', inputArgs: ['Yaba', 9], expected: `Yaba -> 9 ${sc.unit}` },
      ],
      hiddenTestCases: [
        { label: 'zero items', inputArgs: ['Ikoyi', 0], expected: `Ikoyi -> 0 ${sc.unit}` },
        { label: 'step count', inputArgs: ['Lekki', stepN], expected: `Lekki -> ${stepN} ${sc.unit}` },
      ],
      explanation: `Use backticks: return \`\${hub} -> \${count} ${sc.unit}\`;`,
    };
  }

  if (v === 2) {
    const fn = `inspect${cleanKey}Type${suffix}`;
    return {
      conceptId: 'js_types',
      functionName: fn,
      prompt: `Implement \`${fn}(val)\` for ${sc.city} ${sc.noun} diagnostics: return the lowercase \`typeof val\` string (for example \`"number"\` or \`"string"\`).`,
      starterCode: `function ${fn}(val) {\n  // Return the JavaScript typeof result for val\n  \n}`,
      publicTestCases: [
        { label: 'detects number', inputArgs: [sc.a], expected: 'number' },
        { label: 'detects string', inputArgs: [sc.city], expected: 'string' },
      ],
      hiddenTestCases: [
        { label: 'detects boolean', inputArgs: [true], expected: 'boolean' },
        { label: 'detects zero number', inputArgs: [0], expected: 'number' },
      ],
      explanation: 'Return typeof val directly.',
    };
  }

  if (v === 3) {
    const fn = `addFee${cleanKey}${suffix}`;
    return {
      conceptId: 'js_variables',
      functionName: fn,
      prompt: `Write \`${fn}(baseAmount, extraFee)\` for ${sc.city} ${sc.noun}: start \`let total = Number(baseAmount)\`, add \`Number(extraFee)\`, and return \`total\`.`,
      starterCode: `function ${fn}(baseAmount, extraFee) {\n  // Track total with let and return baseAmount + extraFee\n  \n}`,
      publicTestCases: [
        { label: 'sums base and fee', inputArgs: [sc.a, 100], expected: sc.a + 100 },
        { label: 'adds string fee', inputArgs: [400, '75'], expected: 475 },
      ],
      hiddenTestCases: [
        { label: 'both strings', inputArgs: ['150', '50'], expected: 200 },
        { label: 'dynamic extra', inputArgs: [200, stepN * 10], expected: 200 + stepN * 10 },
      ],
      explanation: 'Initialize let total = Number(baseAmount); total += Number(extraFee); return total;',
    };
  }

  if (v === 4) {
    const fn = `isSame${cleanKey}Match${suffix}`;
    return {
      conceptId: concept.includes('coercion') ? 'js_coercion' : 'js_types',
      functionName: fn,
      prompt: `Write \`${fn}(a, b)\` for ${sc.city} ${sc.noun} reconciliation returning \`true\` only when \`a\` and \`b\` share BOTH value and type.`,
      starterCode: `function ${fn}(a, b) {\n  // Return strict equality boolean\n  \n}`,
      publicTestCases: [
        { label: 'strict number match', inputArgs: [stepN, stepN], expected: true },
        { label: 'rejects number vs string', inputArgs: [stepN, String(stepN)], expected: false },
      ],
      hiddenTestCases: [
        { label: 'rejects false vs 0', inputArgs: [false, 0], expected: false },
        { label: 'same string passes', inputArgs: [sc.city, sc.city], expected: true },
      ],
      explanation: 'Use strict equality: return a === b;',
    };
  }

  const fn = `cleanNote${cleanKey}${suffix}`;
  return {
    conceptId: 'js_strings',
    functionName: fn,
    prompt: `Write \`${fn}(rawNote)\` for ${sc.city} ${sc.noun} notes: trim outer spaces and convert the text to lowercase.`,
    starterCode: `function ${fn}(rawNote) {\n  // Trim spaces and return lowercase string\n  \n}`,
    publicTestCases: [
      { label: 'trims and lowercases', inputArgs: [`  ${sc.city.toUpperCase()}  `], expected: sc.city.toLowerCase() },
      { label: 'already clean lowercase', inputArgs: ['paid'], expected: 'paid' },
    ],
    hiddenTestCases: [
      { label: 'mixed case padded', inputArgs: ['  ReCeIpT  '], expected: 'receipt' },
      { label: 'numeric string', inputArgs: [` ${stepN} `], expected: String(stepN) },
    ],
    explanation: 'Chain String(rawNote).trim().toLowerCase() and return it.',
  };
}

/**
 * Generates a unique, stage-appropriate question verified against all prior fingerprints
 * for exact SHA-256 uniqueness AND token-3-gram Jaccard < 0.65.
 */
export function generateUniqueQuestion({
  stageId = 's1_js_vars',
  stageTitle = 'JavaScript Basics I',
  conceptId = '',
  questionType = 'mcq',
  existingFingerprints = [],
  seedOffset = 0,
}) {
  const maxAttempts = SCENARIOS.length * 10;

  for (let i = 0; i < maxAttempts; i += 1) {
    const idx = i + seedOffset;
    const sc = SCENARIOS[idx % SCENARIOS.length];
    const variantIdx = Math.floor(idx / SCENARIOS.length);

    let built;
    if (questionType === 'mcq') {
      built = buildMcqCandidate({ stageId, conceptId, sc, variantIdx, seedOffset });
    } else if (questionType === 'predict_output') {
      built = buildPredictOutputCandidate({ stageId, conceptId, sc, variantIdx, seedOffset });
    } else if (questionType === 'fix_bug') {
      built = buildFixBugCandidate({ stageId, conceptId, sc, variantIdx, seedOffset });
    } else if (questionType === 'short_explanation') {
      built = buildShortExplanationCandidate({ stageId, conceptId, sc, variantIdx, seedOffset });
    } else {
      built = buildCodingCandidate({ stageId, conceptId, sc, variantIdx, seedOffset });
    }

    // Add distinct contextual opener on later wrap-around passes so even >30 questions of 1 type stay distinct
    const passBand = Math.floor(i / (SCENARIOS.length * 8));
    let finalPrompt = built.prompt;
    if (passBand > 0) {
      const openers = [
        `Drill #${idx + 1} (${stageTitle}): `,
        `Checkpoint round ${idx + 1} — `,
        `Practice scenario ${idx + 1} [${sc.unit}]: `,
        `Skill verification item ${idx + 1}: `,
      ];
      finalPrompt = `${openers[passBand % openers.length]}${built.prompt}`;
    }

    const dup = isDuplicateQuestion(finalPrompt, existingFingerprints, 0.65);
    if (!dup.duplicate) {
      return {
        qId: `q_${questionType}_${Date.now().toString(36)}_${i}_${Math.random().toString(36).slice(2, 6)}`,
        type: questionType,
        conceptId: built.conceptId || normalizeConceptForStage(conceptId, stageId),
        prompt: finalPrompt,
        codeSnippet: built.codeSnippet || '',
        starterCode: built.starterCode || '',
        functionName: built.functionName || '',
        choices: built.choices || [],
        correctIndex: built.correctIndex ?? null,
        expectedOutput: built.expectedOutput ?? null,
        publicTestCases: built.publicTestCases || [],
        hiddenTestCases: built.hiddenTestCases || [],
        rubricCriteria: built.rubricCriteria || [],
        explanation: built.explanation || '',
        maxPoints: 20,
        fingerprintHash: dup.normalizedHash,
        normalizedPrompt: dup.normalizedPrompt,
        tokenTrigrams: dup.tokenTrigrams,
      };
    }
  }

  // Last-resort guaranteed-unique fallback with rich salted framing
  const fallbackSalt = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const sc = SCENARIOS[(seedOffset + 7) % SCENARIOS.length];
  const prompt = `Scenario log ${fallbackSalt} in ${sc.city} (${sc.noun}): why does strict JavaScript typing plus const-by-default protect ${sc.unit} calculations from silent mistakes?`;
  const dup = isDuplicateQuestion(prompt, existingFingerprints, 0.65);
  return {
    qId: `q_${questionType}_${fallbackSalt}`,
    type: questionType === 'short_explanation' ? 'short_explanation' : 'mcq',
    conceptId: normalizeConceptForStage(conceptId, stageId),
    prompt,
    codeSnippet: '',
    starterCode: '',
    functionName: '',
    choices:
      questionType === 'short_explanation'
        ? []
        : [
            'It prevents accidental reassignment and catches string-vs-number coercion early',
            'It automatically executes CSS inside Node.js',
            'It disables function return values',
            'It clears MongoDB indexes',
          ],
    correctIndex: questionType === 'short_explanation' ? null : 0,
    expectedOutput: null,
    publicTestCases: [],
    hiddenTestCases: [],
    rubricCriteria:
      questionType === 'short_explanation'
        ? [
            { id: 'strict_typing', description: 'Explains strict equality / explicit types', keywords: ['strict', 'type', 'const', 'number', 'string'], weight: 10 },
            { id: 'bug_prevention', description: 'Explains how accidental bugs or coercion are prevented', keywords: ['bug', 'reassign', 'coercion', 'prevent', 'error'], weight: 10 },
          ]
        : [],
    explanation: 'const-by-default and explicit type checks prevent silent reassignment and coercion bugs.',
    maxPoints: 20,
    fingerprintHash: dup.normalizedHash,
    normalizedPrompt: dup.normalizedPrompt,
    tokenTrigrams: dup.tokenTrigrams,
  };
}

/**
 * Deterministic rubric grader used both offline and as fallback when LLM grading is unavailable.
 */
export function gradeShortExplanationDeterministic(responseText = '', rubricCriteria = []) {
  const clean = String(responseText || '').trim();
  if (clean.length < 10 || !/[a-zA-Z]{3,}/.test(clean)) {
    return {
      earnedPoints: 0,
      rubricScores: (rubricCriteria || []).map((c) => ({
        criterionId: c.id,
        met: false,
        reason: 'Answer is too short or unclear to address this criterion.',
      })),
      graderReason: 'Answer is too short or unclear to evaluate against the rubric.',
    };
  }

  const lower = clean.toLowerCase();
  const scores = [];
  let earnedPoints = 0;

  for (const crit of rubricCriteria || []) {
    const kws = Array.isArray(crit.keywords) ? crit.keywords : [];
    const matched = kws.filter((kw) => lower.includes(String(kw).toLowerCase()));
    const met = matched.length >= 1;
    const weight = Number(crit.weight || 10);
    if (met) earnedPoints += weight;
    scores.push({
      criterionId: crit.id,
      met,
      reason: met
        ? `Covered "${crit.description}" (matched: ${matched.slice(0, 2).join(', ')}).`
        : `Missing explanation for: ${crit.description}.`,
    });
  }

  const metCount = scores.filter((s) => s.met).length;
  return {
    earnedPoints: Math.min(20, earnedPoints),
    rubricScores: scores,
    graderReason:
      metCount === scores.length
        ? 'Clear plain-language answer meeting all rubric criteria.'
        : `Met ${metCount} of ${scores.length} rubric criteria cleanly.`,
  };
}
