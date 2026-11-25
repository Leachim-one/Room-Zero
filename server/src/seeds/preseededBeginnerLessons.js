/**
 * Pre-authored, plain-language beginner lessons for Stages 1-5 (`l0:t:0`..`l0:t:7`).
 * Zero runtime Groq tokens needed for early stages; all code examples produce exact verified output.
 */

const SIMPLER_BASE_CLOSER =
  'Take five calm minutes right now to type the small code box line by line. Do not rush to memorize long definitions. Notice how each line runs from top to bottom cleanly. Make one tiny change to a value or label, predict the new screen line in your head, and run it in the sandbox to see if you guessed right. Seeing small code actually work builds real skill faster than reading ten pages quickly. Whenever a word sounds confusing, scroll down to the quick word list at the bottom. Every expert developer started with small building blocks just like this one. Finish one small drill, check your understanding in the three short recap questions below, and mark this topic complete when things feel clear. You only need to master today’s tiny piece before tackling the next step tomorrow. Keep your practice focused, honest, and easy to repeat.';

function expandGlossaryCommon(topicGlossary = []) {
  const shared = [
    { term: 'Runtime', plainMeaning: 'The moment when your code actually runs step by step on a phone or computer.' },
    { term: 'Console', plainMeaning: 'A simple text screen where developers print values to check what their code is doing.' },
    { term: 'Bug', plainMeaning: 'A small mistake in your instructions that makes a program print wrong values or stop.' },
  ];
  const existingTerms = new Set(topicGlossary.map((g) => g.term.toLowerCase()));
  return [...topicGlossary, ...shared.filter((g) => !existingTerms.has(g.term.toLowerCase()))];
}

function buildLessonEntry({
  topicKey,
  stageId,
  title,
  whatItIs,
  whyItMatters,
  analogy,
  walkthroughSteps,
  codeExamples,
  commonMistakes,
  exercises,
  recapQuiz,
  glossary,
  simplerSummary,
  deeperNote,
}) {
  return {
    topicKey,
    stageId,
    title,
    standard: {
      sections: {
        whatItIs,
        whyItMatters,
        analogy,
        walkthroughSteps,
        commonMistakes,
        exercises,
        recapQuiz,
        glossary: expandGlossaryCommon(glossary),
      },
      codeExamples,
    },
    simpler: {
      sections: {
        whatItIs: simplerSummary.whatItIs,
        whyItMatters: simplerSummary.whyItMatters,
        analogy,
        walkthroughSteps: walkthroughSteps.slice(0, 3),
        commonMistakes: commonMistakes.slice(0, 2),
        exercises: exercises.slice(0, 2),
        recapQuiz,
        glossary: expandGlossaryCommon(glossary).slice(0, 4),
      },
      codeExamples: codeExamples.slice(0, 1),
    },
    deeper: {
      sections: {
        whatItIs: `${whatItIs} ${deeperNote}`,
        whyItMatters,
        analogy,
        walkthroughSteps: [
          ...walkthroughSteps,
          {
            stepNumber: walkthroughSteps.length + 1,
            heading: 'How real production teams apply this daily',
            explanation: deeperNote,
          },
        ],
        commonMistakes,
        exercises,
        recapQuiz,
        glossary: expandGlossaryCommon(glossary),
      },
      codeExamples,
    },
  };
}

export const PRESEEDED_BEGINNER_LESSONS = [
  buildLessonEntry({
    topicKey: 'l0:t:0',
    stageId: 's1_js_vars',
    title: 'var vs let vs const — and why const is the default',
    whatItIs:
      'A variable is simply a named box in computer memory that holds a piece of information for your app. Instead of typing a number or name over and over again, you give that value a clear label once and use the label wherever you need it. In JavaScript, there are three keywords that create these named boxes: const, let, and the older keyword var. Today, almost every clean JavaScript file starts with const by default. You use const when a label should stay pointed at one fixed value and never get swapped later. You switch that line to let only when you truly expect the value to change as your program runs, such as a score counter or remaining wallet balance. You will almost never write var in new apps, because var has leaky scope rules that cause hard-to-find bugs inside blocks and loops. Knowing all three helps you write safe code while still reading older tutorials without getting confused.',
    whyItMatters:
      'Every real app stores dozens of small facts at once, like a user name, item cost, delivery fee, and timer count. If any line in your code can quietly overwrite an important fee or tax rate by mistake, your checkout screen breaks silently. Using const as your first habit protects your values immediately. Whenever another line tries to change a const variable later, JavaScript stops right away and warns you before the mistake reaches your users. At the same time, reading var cleanly helps you maintain older codebases or interview questions where legacy snippets show up. Mastering const versus let on Day 1 stops messy side effects before your apps even reach thirty lines long.',
    analogy:
      'Think of const like writing "Bus Fare: 500" with a permanent marker on a sealed envelope. You always know what that label stands for, and nobody can erase the card on a whim. Think of let like a small whiteboard on a shop counter showing how many bread loaves are still left. Each time someone buys a loaf, the shopkeeper wipes the old number and writes a new lower number in that same slot. Meanwhile, var is like shouting a number across a crowded market hall where anyone nearby might accidentally overwrite it when they use the same word.',
    walkthroughSteps: [
      {
        stepNumber: 1,
        heading: 'Start every new variable line with const',
        explanation:
          'When you first store a name, price, city, or fixed rule, write const followed by your variable name and an equals sign. JavaScript creates that box right away and locks the name to its starting value. Even if your file grows to hundreds of lines later, nobody can reassign that label accidentally without JavaScript throwing a helpful error.',
      },
      {
        stepNumber: 2,
        heading: 'Reach for let only when a value truly updates',
        explanation:
          'Before typing let, ask yourself one quick question: does this number or message have to change later in the flow? For example, a bus passenger count starts at 0 and rises as riders board. A wallet balance drops after every transfer. In those updating cases, use let so you and every reader know right away that this box is meant to change.',
      },
      {
        stepNumber: 3,
        heading: 'Notice block scope boundaries inside curly braces',
        explanation:
          'Both const and let stay neatly trapped inside the nearest pair of curly braces where you wrote them. That wall is called block scope. If you create a helper variable inside a small block, it does not spill out and clash with other variables outside. Older var ignores regular block braces and leaks across an entire function, which surprised generations of beginners.',
      },
      {
        stepNumber: 4,
        heading: 'Keep names short, lowercase first, and crystal clear',
        explanation:
          'Good variable names save hours of confusion tomorrow. Write busFareNgn or tripsLeft instead of vague single letters like x or d. Never start a name with a digit, and avoid spaces by writing the second word with a capital letter. Clean names turn your code into plain English that reads smoothly.',
      },
    ],
    codeExamples: [
      {
        id: 'ex_vars_1',
        title: 'Fixed rate (const) + changing counter (let)',
        code: 'const farePerRide = 500;\nlet tripsLeft = 3;\ntripsLeft = tripsLeft - 1;\nconsole.log("Fare:", farePerRide, "Left:", tripsLeft);',
        expectedOutput: 'Fare: 500 Left: 2',
        lineByLine: [
          'const farePerRide = 500 creates a locked number that stays 500.',
          'let tripsLeft = 3 creates a flexible counter starting at 3.',
          'tripsLeft = tripsLeft - 1 lowers the saved count from 3 to 2.',
          'console.log prints both values cleanly in one readable line.',
        ],
        verified: true,
      },
      {
        id: 'ex_vars_2',
        title: 'Block scope safety with let',
        code: 'const city = "Lagos";\n{\n  const city = "Ibadan";\n  console.log("Inside:", city);\n}\nconsole.log("Outside:", city);',
        expectedOutput: 'Inside: Ibadan\nOutside: Lagos',
        lineByLine: [
          'The outer city box stores "Lagos".',
          'Inside curly braces, a separate inner const city stores "Ibadan".',
          'Inside prints "Ibadan" without overwriting the outer variable.',
          'Outside still holds "Lagos" safely because block scope isolated the inner box.',
        ],
        verified: true,
      },
    ],
    commonMistakes: [
      {
        mistake: 'Trying to overwrite a const variable on a later line',
        whyItHappens: 'New learners sometimes start with const tax = 50 and later write tax = 75 without changing the keyword.',
        fix: 'Whenever a value genuinely changes over time, declare it once with let instead of const.',
      },
      {
        mistake: 'Writing let for every single variable out of habit',
        whyItHappens: 'Older tutorials use var or let everywhere even for fixed URLs and rates.',
        fix: 'Write const first by default so readers immediately see which boxes stay steady.',
      },
      {
        mistake: 'Reading a variable before the line that creates it',
        whyItHappens: 'Printing console.log(score) above let score = 10 causes an immediate ReferenceError.',
        fix: 'Always declare and give variables their starting value above the lines that read them.',
      },
    ],
    exercises: [
      {
        difficulty: 'easy',
        title: 'Prepaid Balance Setup',
        prompt: 'Create a fixed unit price of 70 Naira and an initial balance of 350, subtract one unit, and print the remaining total.',
        hint: 'Use const for the unit rate and let for remainingBalance.',
        starterCode: 'const unitCost = 70;\nlet remainingBalance = 350;\n',
        expectedIdea: 'Subtract unitCost from remainingBalance cleanly and print 280.',
      },
      {
        difficulty: 'medium',
        title: 'Two-Stop Fare Tracker',
        prompt: 'Store a constant base ticket of 300 and a let stopCount starting at 1, add 2 more stops, and print final cost = base * stopCount.',
        hint: 'First update stopCount = stopCount + 2, then calculate const total = base * stopCount.',
        starterCode: 'const baseFare = 300;\nlet stopCount = 1;\n',
        expectedIdea: 'stopCount becomes 3 and total prints 900.',
      },
      {
        difficulty: 'stretch',
        title: 'Spot the Reassignment Error',
        prompt: 'Copy a buggy snippet that declares const step = 1 and tries step = 2. Fix it so it prints 1 first and 2 second.',
        hint: 'Only one keyword needs to switch from const to let.',
        starterCode: 'const step = 1;\nconsole.log(step);\nstep = 2;\nconsole.log(step);',
        expectedIdea: 'Switching const step to let step prints 1 then 2 cleanly.',
      },
    ],
    recapQuiz: [
      {
        qId: 'rq_v1',
        prompt: 'Which keyword should be your default choice for variables in modern JavaScript?',
        choices: ['var', 'let', 'const', 'fixed'],
        correctIndex: 2,
        explanation: 'const prevents accidental reassignment and makes code safer to read.',
      },
      {
        qId: 'rq_v2',
        prompt: 'When should you switch a variable declaration from const to let?',
        choices: [
          'Only when the value must change later',
          'Whenever storing text instead of numbers',
          'At the top of every file automatically',
          'Whenever printing to console.log',
        ],
        correctIndex: 0,
        explanation: 'Use let strictly for bindings whose value updates over time.',
      },
      {
        qId: 'rq_v3',
        prompt: 'Why do developers avoid var inside new JavaScript code?',
        choices: [
          'var cannot store decimals',
          'var ignores normal block braces and leaks across the whole function',
          'var is twice as slow at math',
          'var deletes adjacent const bindings',
        ],
        correctIndex: 1,
        explanation: 'Function-scoped var leaks outside if/for blocks, creating subtle bugs.',
      },
    ],
    glossary: [
      { term: 'Variable', plainMeaning: 'A named container in memory that stores a piece of data for your program.' },
      { term: 'Reassign', plainMeaning: 'Pointing an existing variable name to a brand new value using equals.' },
      { term: 'Block scope', plainMeaning: 'Curly brace boundaries that keep const and let variables safely contained inside.' },
    ],
    simplerSummary: {
      whatItIs: `Variables are labeled boxes that hold names or numbers in your code. Write const for boxes that never swap values, like a bus fare price. Write let only when a number counts up or down, like points left in a game. Skip the old var keyword completely because it leaks outside walls. ${SIMPLER_BASE_CLOSER}`,
      whyItMatters: 'Picking const by default stops you from erasing important rates by mistake while you learn.',
    },
    deeperNote:
      'Under the hood, JavaScript allocates bindings into lexical environments before execution enters a block (leaving let/const uninitialized inside the Temporal Dead Zone until their line runs), and note that const locks the binding reference itself rather than deeply freezing properties inside an object or array.',
  }),

  buildLessonEntry({
    topicKey: 'l0:t:1',
    stageId: 's1_js_vars',
    title: 'Primitive vs reference types (string, number, boolean, null, undefined, symbol, object)',
    whatItIs:
      'Every value inside JavaScript belongs to a clear data type so the computer knows what it can do with it. Primitive types are the simple single pieces of data: text wrapped in quotes (called a string), numbers for math (called a number), true-or-false switches (called a boolean), an unset box (undefined), an intentionally cleared box (null), and rare unique keys (symbol or huge bigint). By contrast, an object (including lists called arrays) is a reference type because it groups multiple named fields or items together in one shared place in memory. When you copy a primitive number into another variable, each box gets its own separate copy. When you copy an object variable, both labels point to that exact same shared folder unless you make a fresh copy. Understanding data types early prevents surprise bugs where text joins instead of adding mathematically.',
    whyItMatters:
      'Almost half of early beginner bugs come from mixing up text strings and real numbers. When an HTML input box sends your script the text "500" instead of the number 500, adding 100 produces "500100" instead of 600! Knowing primitive types and checking them quickly with typeof saves hours of confusion. Likewise, knowing the difference between undefined (never filled yet) and null (cleared on purpose) helps you handle empty user forms cleanly without crashing your app.',
    analogy:
      'Think of primitive values like handwritten notes on sticky pads. If you hand your friend a copy showing "500", they have their own separate 500 slip; crossing out theirs never changes yours. Think of an object (reference type) like a shared Google Doc link. If you send your friend the link and they delete row two, you also see row two gone when you open that link, because both labels point to one shared folder.',
    walkthroughSteps: [
      {
        stepNumber: 1,
        heading: 'Wrap plain words in quotes to create a string',
        explanation:
          'Any characters inside single quotes, double quotes, or backticks become a string. Even digits inside quotes like "250" count as text rather than math numbers. You cannot multiply words meaningfully, so keep real quotes only for messages, names, cities, and labels.',
      },
      {
        stepNumber: 2,
        heading: 'Write bare digits without quotes for real numbers',
        explanation:
          'Numbers in JavaScript cover both whole counts like 5 and decimal totals like 45.75 without special keywords. Never add commas inside numbers (write 5000, not 5,000). Use Number("250") whenever user text must turn back into a math value.',
      },
      {
        stepNumber: 3,
        heading: 'Use booleans, null, and undefined cleanly',
        explanation:
          'A boolean holds only true or false, like a clean light switch for isPaid or isOnline. If you write let discount without an equals value, JavaScript puts undefined inside to signal nothing arrived yet. Setting let discount = null says clearly that there is intentionally zero discount right now.',
      },
      {
        stepNumber: 4,
        heading: 'Inspect mystery values anytime using typeof',
        explanation:
          'If a calculation ever behaves strangely, print typeof myValue to the console. It replies immediately with "string", "number", "boolean", "undefined", or "object". Checking the actual runtime type takes five seconds and exposes hidden string numbers fast.',
      },
    ],
    codeExamples: [
      {
        id: 'ex_types_1',
        title: 'Inspecting core types with typeof',
        code: 'const rider = "Tolu";\nconst fare = 600;\nconst paid = true;\nconsole.log(typeof rider, typeof fare, typeof paid);',
        expectedOutput: 'string number boolean',
        lineByLine: [
          '"Tolu" sits inside quotes, so typeof returns "string".',
          '600 has no quotes, so typeof returns "number".',
          'true is a switch value, so typeof returns "boolean".',
        ],
        verified: true,
      },
      {
        id: 'ex_types_2',
        title: 'Why Number() fixes text-plus-number joins',
        code: 'const rawInput = "200";\nconsole.log(rawInput + 50, Number(rawInput) + 50);',
        expectedOutput: '20050 250',
        lineByLine: [
          'rawInput is a text string "200".',
          '"200" + 50 glues text together into "20050".',
          'Number("200") converts it to 200 first, so + adds cleanly to 250.',
        ],
        verified: true,
      },
    ],
    commonMistakes: [
      {
        mistake: 'Adding quoted user input directly with + without Number()',
        whyItHappens: 'Form inputs always arrive as strings even when a user types digits.',
        fix: 'Convert numeric strings explicitly using Number(input) before doing math.',
      },
      {
        mistake: 'Writing "true" inside quotes instead of true',
        whyItHappens: 'Putting quotes around true turns a boolean switch into plain text, and any non-empty string acts truthy.',
        fix: 'Write true or false completely bare without quotes.',
      },
      {
        mistake: 'Confusing null and undefined in empty states',
        whyItHappens: 'Both mean empty, so beginners use them interchangeably without clarity.',
        fix: 'Let JavaScript supply undefined for missing items, and use null only when your code explicitly clears a value.',
      },
    ],
    exercises: [
      {
        difficulty: 'easy',
        title: 'Check Four Value Types',
        prompt: 'Declare one string, one number, one boolean, and one unassigned variable, then log typeof for each one.',
        hint: 'Remember unassigned let value; produces undefined.',
        starterCode: 'const appName = "NaijaGo";\nconst rides = 4;\nconst active = false;\nlet note;\n',
        expectedIdea: 'Logs string, number, boolean, and undefined cleanly.',
      },
      {
        difficulty: 'medium',
        title: 'Clean String Receipt Conversion',
        prompt: 'Given itemCost = "1200" and shipping = "300", convert both to numbers and log the real sum 1500.',
        hint: 'Wrap both strings with Number(...) before adding.',
        starterCode: 'const itemCost = "1200";\nconst shipping = "300";\n',
        expectedIdea: 'Number(itemCost) + Number(shipping) prints 1500 instead of "1200300".',
      },
      {
        difficulty: 'stretch',
        title: 'Independent Primitive Copy Check',
        prompt: 'Set let first = 10, let second = first, add 5 to second, and log both to prove primitives copy independently.',
        hint: 'Primitives store separate copies, so changing second keeps first at 10.',
        starterCode: 'let first = 10;\nlet second = first;\n',
        expectedIdea: 'first prints 10 and second prints 15.',
      },
    ],
    recapQuiz: [
      {
        qId: 'rq_t1',
        prompt: 'What does ("300" + 50) evaluate to in JavaScript?',
        choices: ['350', '"30050"', 'NaN', 'Error'],
        correctIndex: 1,
        explanation: 'Adding a string and a number joins text together into "30050".',
      },
      {
        qId: 'rq_t2',
        prompt: 'Which value means a variable was declared without ever receiving a value yet?',
        choices: ['null', 'false', 'undefined', '0'],
        correctIndex: 2,
        explanation: 'Unassigned JavaScript variables start out holding undefined.',
      },
      {
        qId: 'rq_t3',
        prompt: 'What does typeof false return?',
        choices: ['"string"', '"false"', '"boolean"', '"object"'],
        correctIndex: 2,
        explanation: 'true and false both have the primitive type "boolean".',
      },
    ],
    glossary: [
      { term: 'String', plainMeaning: 'Any piece of text wrapped inside quotes or backticks.' },
      { term: 'Boolean', plainMeaning: 'A simple true or false switch value used to make yes-or-no decisions.' },
      { term: 'typeof', plainMeaning: 'An operator that tells you the data type of any value as a plain word.' },
      { term: 'Reference type', plainMeaning: 'Objects and arrays where variables point to one shared collection in memory.' },
    ],
    simplerSummary: {
      whatItIs: `JavaScript groups data into clear shapes called types. Words in quotes are strings. Bare numbers are math numbers. Switches are true or false booleans. Empty slots are null or undefined, while grouped lists and records are objects. ${SIMPLER_BASE_CLOSER}`,
      whyItMatters: 'Checking whether input is text or a number prevents silly math mistakes like "50" + 5 becoming "505".',
    },
    deeperNote:
      'Primitives live on fast value slots by copy, whereas Objects, Arrays, and Functions allocate heap references; note the historic JS quirk that typeof null returns "object", so always check val === null explicitly.',
  }),

  buildLessonEntry({
    topicKey: 'l0:t:4',
    stageId: 's1_js_vars',
    title: 'Template literals and string methods',
    whatItIs:
      'Applications constantly build readable messages out of stored variables, such as welcome lines, receipts, prices, and clean search text. Older JavaScript glued text together with lots of plus signs and extra space quotes like name + " owes " + amount + " Naira", which looked messy and caused spacing mistakes. Template literals solve this cleanly by wrapping text inside backticks (` `) instead of regular quotes. Inside backticks, you can drop any variable or expression right inside dollar-curly markers (${...}) and even span multiple lines naturally. Alongside template literals, JavaScript gives every string helpful built-in string methods such as .trim() to clean accidental outer spaces, .toLowerCase() for case-free matching, .includes() to check if a word exists inside, and .length to count characters. Note that strings never change inside their original box; string methods always return a brand new cleaned string.',
    whyItMatters:
      'Think about almost any user form, WhatsApp bot alert, invoice generator, or dashboard card: everything a user sees on screen is formatted text! When a user types "  Lagos  " with extra spaces or capital letters, checking raw input fails unless you call .trim().toLowerCase(). Similarly, clean template literals turn clumsy multi-part text construction into simple, bug-free sentences that read just like normal writing.',
    analogy:
      'Think of regular quote-plus concatenation like cutting single paper words with scissors and taping spaces between every two words. One missed tape gap makes two words crash together. Think of a template literal like a printed receipt form with neat blank boxes already built into the sentence. You simply drop city or total straight into the matching slot, and the whole sentence reads smoothly in one shot.',
    walkthroughSteps: [
      {
        stepNumber: 1,
        heading: 'Use backticks instead of normal quotes for dynamic text',
        explanation:
          'Find the backtick key near the top-left corner of your keyboard right below Escape. Wrap your entire message in backticks, and whenever you want a variable inserted, write ${variableName}. Regular single or double quotes will print the dollar sign literally instead of swapping in your value.',
      },
      {
        stepNumber: 2,
        heading: 'Clean messy user spacing using .trim()',
        explanation:
          'Mobile keyboards often leave a stray space right after autocorrecting a name or city. Calling userCity.trim() strips off spaces at the start and end cleanly while keeping spaces between real middle words intact.',
      },
      {
        stepNumber: 3,
        heading: 'Compare text reliably with .toLowerCase() and .includes()',
        explanation:
          'Users might type "Ikeja", "ikeja", or "IKEJA". Converting input to lowercase first guarantees your search works fairly every time. Calling .includes("ikeja") gives a quick true or false answer showing whether that word sits inside the longer text.',
      },
      {
        stepNumber: 4,
        heading: 'Remember strings are immutable and save method results',
        explanation:
          'Writing just rawName.trim() alone on a line throws away the cleaned copy unless you store it in a new variable or return it immediately. Always capture cleaned results like const clean = rawName.trim().',
      },
    ],
    codeExamples: [
      {
        id: 'ex_str_1',
        title: 'Template literal receipt + text cleaning',
        code: 'const rawHub = "  Yaba  ";\nconst fee = 450;\nconst hub = rawHub.trim();\nconsole.log(`${hub} route costs ${fee} NGN`);',
        expectedOutput: 'Yaba route costs 450 NGN',
        lineByLine: [
          'rawHub starts with extra spaces around "Yaba".',
          'rawHub.trim() creates the clean text "Yaba" and saves it in hub.',
          'Backticks evaluate ${hub} and ${fee} directly inside the message.',
        ],
        verified: true,
      },
      {
        id: 'ex_str_2',
        title: 'Checking text length and keyword search',
        code: 'const note = "Paid via Transfer";\nconsole.log(note.length, note.toLowerCase().includes("transfer"));',
        expectedOutput: '17 true',
        lineByLine: [
          'note.length counts all 17 characters including spaces.',
          'toLowerCase() turns "Transfer" into "transfer".',
          '.includes("transfer") returns true because the word matches.',
        ],
        verified: true,
      },
    ],
    commonMistakes: [
      {
        mistake: 'Using double quotes around ${variable} instead of backticks',
        whyItHappens: 'Regular quotes look similar at a glance, so beginners accidentally type "${city}".',
        fix: 'Check carefully that the outer wrap uses backticks (` `) whenever ${...} sits inside.',
      },
      {
        mistake: 'Calling text.trim() without storing its return value',
        whyItHappens: 'Beginners assume .trim() alters the original text box in place.',
        fix: 'Strings never mutate in place; save const clean = text.trim() or log it directly.',
      },
      {
        mistake: 'Adding parentheses to string.length()',
        whyItHappens: 'Since .trim() and .toLowerCase() take (), learners add () to .length too.',
        fix: 'Write .length cleanly with no parentheses because length is a stored number property.',
      },
    ],
    exercises: [
      {
        difficulty: 'easy',
        title: 'Clean Suya Order Label',
        prompt: 'Take name = "  ada  " and qty = 3, trim name, uppercase it, and print a backtick receipt line.',
        hint: 'Chain .trim().toUpperCase() before building your template string.',
        starterCode: 'const rawName = "  ada  ";\nconst qty = 3;\n',
        expectedIdea: 'Prints "ADA ordered 3 skewers" cleanly.',
      },
      {
        difficulty: 'medium',
        title: 'Safe Tag Search',
        prompt: 'Check if note = "NEPA Units Ready" includes "units" regardless of letter case.',
        hint: 'Convert note to lowercase before calling .includes("units").',
        starterCode: 'const note = "NEPA Units Ready";\n',
        expectedIdea: 'Prints true without missing uppercase letters.',
      },
      {
        difficulty: 'stretch',
        title: 'Slice Prefix Tag',
        prompt: 'Extract the first 4 letters of code = "LAG-2026" using .slice(0, 4) and print it.',
        hint: '.slice(0, 4) reads index 0 through 3.',
        starterCode: 'const code = "LAG-2026";\n',
        expectedIdea: 'Prints "LAG-".',
      },
    ],
    recapQuiz: [
      {
        qId: 'rq_s1',
        prompt: 'Which character MUST wrap a string so ${name} gets replaced with the variable value?',
        choices: ['Single quotes', 'Double quotes', 'Backticks (`)', 'Angle brackets'],
        correctIndex: 2,
        explanation: 'Only backtick template literals evaluate ${...} expressions.',
      },
      {
        qId: 'rq_s2',
        prompt: 'What does "  Lagos  ".trim() return?',
        choices: ['"Lagos  "', '"  Lagos"', '"Lagos"', '""'],
        correctIndex: 2,
        explanation: '.trim() removes spaces from both the beginning and end of text.',
      },
      {
        qId: 'rq_s3',
        prompt: 'If text = "Hello", what does calling text.toUpperCase() do to text itself?',
        choices: [
          'Changes text in place to "HELLO"',
          'Leaves text as "Hello" and returns a new string "HELLO"',
          'Deletes the last character',
          'Throws an error if text uses const',
        ],
        correctIndex: 1,
        explanation: 'JavaScript strings are immutable and return brand new values from methods.',
      },
    ],
    glossary: [
      { term: 'Template literal', plainMeaning: 'A backtick-wrapped string that supports easy ${...} variable slots and multi-line text.' },
      { term: 'Immutable', plainMeaning: 'Cannot be altered inside its original box; changes always return a fresh new value.' },
      { term: 'Whitespace', plainMeaning: 'Spaces, tabs, or blank line breaks sitting inside text.' },
    ],
    simplerSummary: {
      whatItIs: `Backticks let you drop variables straight into text without clumsy plus signs. Put \${name} inside backticks and JavaScript fills it in cleanly. Use .trim() to erase extra spaces, .toLowerCase() to unify letter size, and .length to count letters. ${SIMPLER_BASE_CLOSER}`,
      whyItMatters: 'Every website and mobile app displays receipts, profiles, and search boxes built out of clean text.',
    },
    deeperNote:
      'Template literals also power tagged template functions used in CSS-in-JS and safe SQL parameterization, and remember UTF-16 string indexing means complex emojis can report .length >= 2.',
  }),

  buildLessonEntry({
    topicKey: 'l0:t:2',
    stageId: 's2_js_ops',
    title: 'Type coercion, and why === beats == (strict vs loose equality)',
    whatItIs:
      'Type coercion means JavaScript quietly switches one data type into another behind your back to run a line of code. Sometimes that looks fast, yet loose equality (==) pushes automatic switching too far and creates sneaky bugs. Under ==, JavaScript treats text "5" as equal to number 5, treats false as equal to 0, and treats an empty string "" as equal to 0 too. Strict equality (===) refuses to play guessing games. It checks two questions side by side: do both sides share the same data type, AND do they hold the exact same value? If the types fail to match, === says false right away without converting anything. Use === and !== on every check and avoid == completely. Explicit type helpers like Number(text) let you see every change clearly right in the code.',
    whyItMatters:
      'Hidden coercion bugs can break logins, access checks, and payment balances silently. Imagine checking if a discount tier equals 0 and matching an empty form box "" by mistake because "" == 0 turns true. Real app bugs happen this way when users skip fields or type spaces. Clean engineering teams ban == across their apps because === makes every rule easy to read at first glance without guessing hidden conversions. Once you build the habit of typing three equals signs everywhere, whole classes of confusing type bugs vanish before you even run your code. You will save hours of frustrating bug hunts later on.',
    analogy:
      'Think of loose equality (==) like a sloppy guard who sees the word "FIVE" written on cardboard and waves it through the same gate meant for a 5 Naira coin. Think of strict equality (===) like a smart bank scanner checking both the coin material and the printed value. A paper note saying "500" does not pass as a numeric integer without being converted explicitly first.',
    walkthroughSteps: [
      {
        stepNumber: 1,
        heading: 'Always compare values using three equals signs (===)',
        explanation:
          'Whenever checking if a password code, status label, or count matches a target, reach straight for === and !==. That extra third equals sign tells JavaScript to match both type and value honestly.',
      },
      {
        stepNumber: 2,
        heading: 'Spot when form inputs arrive as strings instead of numbers',
        explanation:
          'When user text "5" meets strict check === 5, it returns false because string !== number. Instead of downgrading to ==, convert user text cleanly with Number("5") === 5 so your code documents its intent transparently.',
      },
      {
        stepNumber: 3,
        heading: 'Watch out for + vs * coercion quirks',
        explanation:
          'Remember how "5" + 2 becomes "52" while "5" * 2 silently coerces "5" to 5 and gives 10! Rather than memorizing dozens of tricky rules, convert strings explicitly first with Number(...) or String(...) before running mixed operations.',
      },
      {
        stepNumber: 4,
        heading: 'Use explicit null/undefined checks cleanly',
        explanation:
          'When verifying whether a variable holds nothing, check val === null || val === undefined so real zero values (0) and false flags are never swallowed by loose falsy bugs.',
      },
    ],
    codeExamples: [
      {
        id: 'ex_coerce_1',
        title: 'Comparing loose == vs strict === side by side',
        code: 'console.log("5" == 5, "5" === 5);\nconsole.log(0 == false, 0 === false);',
        expectedOutput: 'true false\ntrue false',
        lineByLine: [
          '"5" == 5 converts text "5" into 5 silently, returning true.',
          '"5" === 5 sees string vs number and honestly returns false.',
          '0 == false coerces false into 0 and says true; === catches number vs boolean (false).',
        ],
        verified: true,
      },
      {
        id: 'ex_coerce_2',
        title: 'Safe conversion before strict comparison',
        code: 'const formAge = "21";\nconsole.log(Number(formAge) === 21);',
        expectedOutput: 'true',
        lineByLine: [
          'formAge arrives as string "21".',
          'Number(formAge) explicitly becomes numeric 21.',
          '21 === 21 returns true reliably.',
        ],
        verified: true,
      },
    ],
    commonMistakes: [
      {
        mistake: 'Using == out of laziness because typing two characters feels shorter',
        whyItHappens: 'It works on matching pairs until an unexpected 0, "", or false triggers true silently.',
        fix: 'Train muscle memory to type === and !== every single time.',
      },
      {
        mistake: 'Writing value === NaN expecting true on broken math',
        whyItHappens: 'By math standard rules, NaN never equals anything including itself.',
        fix: 'Use Number.isNaN(value) whenever checking for invalid numeric results.',
      },
      {
        mistake: 'Using single = inside an if check instead of ===',
        whyItHappens: 'Single = assigns a variable instead of comparing two values.',
        fix: 'One equals assigns; three equals checks equality.',
      },
    ],
    exercises: [
      {
        difficulty: 'easy',
        title: 'Strict Guard Prediction',
        prompt: 'Check ("100" === 100) and (Number("100") === 100) in console.log and confirm you get false then true.',
        hint: 'Notice how explicit Number() fixes the mismatch.',
        starterCode: 'const scoreText = "100";\n',
        expectedIdea: 'Prints false then true cleanly.',
      },
      {
        difficulty: 'medium',
        title: 'Catch Empty String vs Zero Trap',
        prompt: 'Test "" == 0 vs "" === 0 cleanly to observe how strict equality protects empty form inputs.',
        hint: 'Run both comparisons inside one console.log.',
        starterCode: 'const blankInput = "";\n',
        expectedIdea: 'Prints true for == and false for ===.',
      },
      {
        difficulty: 'stretch',
        title: 'Strict Status Validator',
        prompt: 'Compare status = "paid" against "PAID".trim().toLowerCase() using === so casing matches cleanly.',
        hint: 'Normalize both text strings first, then compare with ===.',
        starterCode: 'const actual = "paid";\nconst input = "  PAID ";\n',
        expectedIdea: 'actual === input.trim().toLowerCase() prints true.',
      },
    ],
    recapQuiz: [
      {
        qId: 'rq_c1',
        prompt: 'Why is === preferred over == across modern JavaScript apps?',
        choices: [
          '=== checks both data type and value without silent conversion',
          '== cannot compare numbers above 10',
          '=== runs without variables',
          '== always throws SyntaxError',
        ],
        correctIndex: 0,
        explanation: 'Strict === blocks surprise coercion such as "" == 0 or "5" == 5.',
      },
      {
        qId: 'rq_c2',
        prompt: 'What does (false === 0) evaluate to?',
        choices: ['true', 'false', 'undefined', 'NaN'],
        correctIndex: 1,
        explanation: 'boolean !== number, so strict equality returns false.',
      },
      {
        qId: 'rq_c3',
        prompt: 'If a form returns "40" as a string, what is the cleanest way to check strictly if it equals 40?',
        choices: ['raw == 40', 'Number(raw) === 40', 'raw = 40', 'typeof raw == 40'],
        correctIndex: 1,
        explanation: 'Explicitly convert text with Number(...) and compare strictly with ===.',
      },
    ],
    glossary: [
      { term: 'Type coercion', plainMeaning: 'Automatic behind-the-scenes conversion from one data type to another by JavaScript.' },
      { term: 'Strict equality (===)', plainMeaning: 'A check requiring BOTH exact value AND matching data type to be true.' },
      { term: 'Truthy / Falsy', plainMeaning: 'Values like "", 0, null, undefined, and NaN act like false inside conditions.' },
    ],
    simplerSummary: {
      whatItIs: `Strict equality uses three equals signs (===) and compares both what a value is AND its type. Loose equality (==) guesses and treats "5" as equal to 5, which hides bugs. Always use === and convert text numbers intentionally with Number(). ${SIMPLER_BASE_CLOSER}`,
      whyItMatters: 'One silent "0" == false mistake can break checkout or login checks.',
    },
    deeperNote:
      'ECMA-262 defines Abstract Equality (==) via multi-step ToNumber coercion whereas IsStrictlyEqual (===) returns false immediately on mismatched Type tags; only Object.is differs further on NaN and -0.',
  }),

  buildLessonEntry({
    topicKey: 'l0:t:3',
    stageId: 's2_js_ops',
    title: 'Arithmetic, comparison, logical, and ternary operators',
    whatItIs:
      'Operators are the small action symbols in JavaScript that combine values, compute new numbers, compare scores, and join rules together. Math operators handle daily totals: plus (+), minus (-), multiply (*), divide (/), and remainder (%) which shows what stays left over after division. Remainder helps a lot when you want to spot even numbers, odd numbers, or wrap a clock cleanly. Comparison symbols (> , < , >= , <= , === , !==) always give back a clean true or false value. Logical checks combine those yes-or-no rules: AND (&&) demands BOTH sides pass, OR (||) needs just ONE side to pass, and NOT (!) flips true into false. Finally, a short ternary line (rule ? yesPick : noPick) picks neatly between two values on one clean line.',
    whyItMatters:
      'Every real app feature mixes basic math with clear checks. Can this rider board with enough wallet funds AND an active pass? Is a quiz score at least 75%? Should an odd batch trigger an extra fee? Without comfort joining comparison checks and logical checks cleanly, even tiny fare tools or tip splitters pick wrong paths. Getting smooth with these symbols right now prepares you for real branching programs in Stage 3. Take two minutes to trace each rule by hand with real test numbers before coding. Small drills today turn big conditional logic bugs into easy five-second fixes later on.',
    analogy:
      'Think of AND (&&) like a locked office needing BOTH your staff card AND your PIN code; missing either keeps the door shut. Think of OR (||) like paying at a shop accepting EITHER bank transfer OR cash; having either one succeeds. Think of NOT (!) like pressing an elevator toggle that turns ON to OFF. And think of remainder (%) like sharing 10 meat pies evenly among 3 friends: each gets 3 whole pies, and % tells you 1 single pie stays left on the plate.',
    walkthroughSteps: [
      {
        stepNumber: 1,
        heading: 'Use arithmetic and remainder (%) cleanly',
        explanation:
          'Multiplication and division run ahead of addition and subtraction just like primary school math, so use parentheses around any grouped addition like (price + fee) * count. Check odd vs even numbers anytime with n % 2 === 0.',
      },
      {
        stepNumber: 2,
        heading: 'Evaluate comparison checks carefully (>= vs >)',
        explanation:
          'When a pass mark says "at least 75", write score >= 75 rather than score > 75 so an exact 75 still passes! Always double check edge values like 0 or exact threshold scores when testing comparisons.',
      },
      {
        stepNumber: 3,
        heading: 'Combine rules using &&, ||, and !',
        explanation:
          'Write ruleA && ruleB when both conditions must hold true together. Write ruleA || ruleB when either single option unlocks the step. Prefix !ruleA to reverse a boolean flag cleanly without writing === false.',
      },
      {
        stepNumber: 4,
        heading: 'Keep ternary expressions short for simple two-way labels',
        explanation:
          'Writing const badge = score >= 75 ? "Pass" : "Revise" reads wonderfully in UI code. Never nest one ternary inside another ternary, because nested colons get hard to follow fast; use normal if/else for deeper logic.',
      },
    ],
    codeExamples: [
      {
        id: 'ex_ops_1',
        title: 'Grouped math, remainder % and ternary label',
        code: 'const slices = 10;\nconst leftover = slices % 3;\nconst status = leftover > 0 ? "Share leftover" : "Even split";\nconsole.log(leftover, status);',
        expectedOutput: '1 Share leftover',
        lineByLine: [
          '10 divided by 3 equals 3 with remainder 1, so slices % 3 is 1.',
          'leftover > 0 is true, so ternary chooses "Share leftover".',
          'console.log prints 1 Share leftover.',
        ],
        verified: true,
      },
      {
        id: 'ex_ops_2',
        title: 'Logical AND (&&) + OR (||) gate check',
        code: 'const hasTicket = true;\nconst paidCash = false;\nconst hasTransfer = true;\nconsole.log(hasTicket && (paidCash || hasTransfer));',
        expectedOutput: 'true',
        lineByLine: [
          'paidCash || hasTransfer checks if either payment method worked -> true.',
          'hasTicket && true checks that BOTH ticket and payment exist -> true.',
        ],
        verified: true,
      },
    ],
    commonMistakes: [
      {
        mistake: 'Writing 10 < x < 20 mathematically in JavaScript',
        whyItHappens: 'JavaScript runs left-to-right: (10 < x) turns into true/false, then compares boolean < 20!',
        fix: 'Write two full checks joined with &&: x > 10 && x < 20.',
      },
      {
        mistake: 'Forgetting parentheses around grouped addition before multiplying',
        whyItHappens: 'In cost + fee * 2, JavaScript multiplies fee * 2 before adding cost.',
        fix: 'Wrap the grouped sum clearly: (cost + fee) * 2.',
      },
      {
        mistake: 'Nesting multiple ternary ? : lines together',
        whyItHappens: 'Chaining colons looks clever when writing, then reads like a puzzle a week later.',
        fix: 'Save ternary strictly for one clear either/or choice.',
      },
    ],
    exercises: [
      {
        difficulty: 'easy',
        title: 'Even Number Check With %',
        prompt: 'Store num = 14 and check with % if num divides cleanly by 2, printing true or false.',
        hint: 'Write num % 2 === 0 inside console.log.',
        starterCode: 'const num = 14;\n',
        expectedIdea: 'Prints true cleanly.',
      },
      {
        difficulty: 'medium',
        title: 'Access Rule With && and >=',
        prompt: 'Require age >= 18 AND hasId === true using age = 20 and hasId = true, logging the boolean result.',
        hint: 'Combine both strict checks with &&.',
        starterCode: 'const age = 20;\nconst hasId = true;\n',
        expectedIdea: 'Prints true when both checks hold.',
      },
      {
        difficulty: 'stretch',
        title: 'Delivery Fee Ternary Pick',
        prompt: 'If cartTotal >= 5000, shipping is 0; otherwise 800. Log total + shipping for cartTotal = 4200.',
        hint: 'const shipping = cartTotal >= 5000 ? 0 : 800;',
        starterCode: 'const cartTotal = 4200;\n',
        expectedIdea: 'Shipping is 800 and final bill prints 5000.',
      },
    ],
    recapQuiz: [
      {
        qId: 'rq_o1',
        prompt: 'What does (17 % 5) calculate in JavaScript?',
        choices: ['3.4', '2', '5', '12'],
        correctIndex: 1,
        explanation: '5 fits into 17 three times (15), leaving a remainder of 2.',
      },
      {
        qId: 'rq_o2',
        prompt: 'Which expression correctly checks whether score is strictly between 50 and 100?',
        choices: ['50 < score < 100', 'score > 50 && score < 100', 'score > 50 || score < 100', 'score !== 50'],
        correctIndex: 1,
        explanation: 'Join each comparison explicitly with && so both sides evaluate accurately.',
      },
      {
        qId: 'rq_o3',
        prompt: 'When does (true || false) evaluate to true?',
        choices: [
          'Only if both sides are true',
          'Never',
          'Whenever at least one side is true',
          'Only when wrapped in backticks',
        ],
        correctIndex: 2,
        explanation: 'Logical OR (||) succeeds if either operand is truthy/true.',
      },
    ],
    glossary: [
      { term: 'Remainder (%)', plainMeaning: 'Gives the leftover amount after dividing one whole number cleanly by another.' },
      { term: 'Logical operator', plainMeaning: 'Combines or flips boolean rules using && (AND), || (OR), and ! (NOT).' },
      { term: 'Ternary operator', plainMeaning: 'A compact one-line condition shaped like rule ? valueIfTrue : valueIfFalse.' },
    ],
    simplerSummary: {
      whatItIs: `Operators do math (+, -, *, /, %), compare numbers (===, >, >=), and join yes-or-no checks (&& means both must pass; || means either passes; ! flips true/false). Ternary lets you choose quickly between two labels in one line. ${SIMPLER_BASE_CLOSER}`,
      whyItMatters: 'Every app decides prices, pass marks, and permissions using these exact symbols.',
    },
    deeperNote:
      'Both && and || short-circuit (stopping evaluation as soon as the left side decides the outcome) and return the actual deciding operand value, whereas ?? (nullish coalescing) falls back strictly on null or undefined while keeping 0 and "".',
  }),

  buildLessonEntry({
    topicKey: 'l0:t:5',
    stageId: 's3_js_cond',
    title: 'if/else vs switch — when each reads cleaner',
    whatItIs:
      'Conditionals let your code stop running every single line blindly and start picking different paths based on live values. An if / else if / else chain checks true-or-false rules from top to bottom and enters ONLY the first branch whose check passes. If none pass, the final else catches every remaining case safely without crashing. Switch sits beside if/else and works best when matching ONE exact value against several fixed options such as day names, user roles, or short command words. When each case ends cleanly with break or return, switch reads like a clear desk directory.',
    whyItMatters:
      'This stage unlocks your first interactive mini-projects such as fare estimators and tip calculators. Ordering if/else checks badly is one common trap new coders hit. Putting score >= 50 above score >= 90 steals high scores before JavaScript even reaches the 90 line! Learning when to pick if/else ranges versus exact switch menus keeps every branch clean, readable, and easy to test. Always test the top, middle, and edge cases cleanly so zero inputs fall through unexpected gaps.',
    analogy:
      'Think of if / else if like a road toll gate checking vehicle weight in descending order: first check if weight >= 5000 kg (heavy truck), else if weight >= 1500 kg (van), else normal car. Putting normal car weight first would mischarge trucks! Think of switch like pressing button 1, 2, or 3 on a customer support menu: you already have one specific choice number and jump cleanly to that exact desk.',
    walkthroughSteps: [
      {
        stepNumber: 1,
        heading: 'Use if/else for range checks, math comparisons, and multi-field rules',
        explanation:
          'Whenever checking thresholds like age >= 18, balance < cost, or A && B together, write a clear if / else if / else chain. Switch cannot evaluate greater-than or two-variable AND rules cleanly, whereas if/else shines there.',
      },
      {
        stepNumber: 2,
        heading: 'Order threshold checks from highest/strictest down to lowest',
        explanation:
          'JavaScript exits the entire if/else chain immediately after hitting its first matching branch. Always place the strictest check (e.g. score >= 90 for Grade A) at the top, followed by >= 75, then >= 60, and finally else.',
      },
      {
        stepNumber: 3,
        heading: 'Pick switch when matching one expression against 3+ exact labels',
        explanation:
          'When checking role against "admin", "editor", and "viewer", a switch(role) block removes repetitive role === boilerplate cleanly. Include a default: branch at the bottom so unknown values are always handled safely.',
      },
      {
        stepNumber: 4,
        heading: 'Remember break or return at the end of every switch case',
        explanation:
          'Inside switch, forgetting break lets JavaScript fall right through into the next case below even if that case label did not match! Adding break (or returning straight out of a function) keeps each case isolated.',
      },
    ],
    codeExamples: [
      {
        id: 'ex_cond_1',
        title: 'Highest-first grade check with if/else',
        code: 'const score = 82;\nlet grade = "F";\nif (score >= 90) {\n  grade = "A";\n} else if (score >= 75) {\n  grade = "B";\n} else {\n  grade = "C";\n}\nconsole.log(grade);',
        expectedOutput: 'B',
        lineByLine: [
          'First check score >= 90 is false for 82.',
          'Second check score >= 75 is true, setting grade = "B" and skipping else.',
          'console.log prints B cleanly.',
        ],
        verified: true,
      },
      {
        id: 'ex_cond_2',
        title: 'Clean exact command routing with switch',
        code: 'const mode = "express";\nlet fee = 0;\nswitch (mode) {\n  case "express":\n    fee = 1200;\n    break;\n  case "standard":\n    fee = 600;\n    break;\n  default:\n    fee = 500;\n}\nconsole.log(fee);',
        expectedOutput: '1200',
        lineByLine: [
          'switch checks mode against exact string matches using strict ===.',
          'case "express" matches, sets fee = 1200, and break stops fall-through.',
        ],
        verified: true,
      },
    ],
    commonMistakes: [
      {
        mistake: 'Checking lowest numeric boundary above highest boundary',
        whyItHappens: 'Putting if (score >= 50) before else if (score >= 90) catches 95 on line one.',
        fix: 'Put highest numeric tiers at the top so each tier catches only its true slice.',
      },
      {
        mistake: 'Omitting break inside switch cases',
        whyItHappens: 'Beginners expect switch blocks to end automatically at the next case line.',
        fix: 'End every non-empty switch case with break or return.',
      },
      {
        mistake: 'Writing if (a = 5) with one equals sign instead of ===',
        whyItHappens: 'Single = overwrites a to 5 silently and evaluates as truthy forever!',
        fix: 'Always inspect conditions for triple equals ===.',
      },
    ],
    exercises: [
      {
        difficulty: 'easy',
        title: 'Ticket Age Pricing',
        prompt: 'Write an if/else if/else check where age < 12 pays 300, age < 60 pays 700, else pays 400. Test with age = 25.',
        hint: 'Check youngest bracket first (< 12), then (< 60), then else.',
        starterCode: 'const age = 25;\nlet fare = 0;\n',
        expectedIdea: 'Prints fare 700 cleanly.',
      },
      {
        difficulty: 'medium',
        title: 'Operator Command Switch',
        prompt: 'Use switch(op) supporting "+", "-", and default "Unknown" with a = 8, b = 3, op = "-".',
        hint: 'Add break after each case!',
        starterCode: 'const a = 8, b = 3, op = "-";\nlet result = 0;\n',
        expectedIdea: 'Prints 5 cleanly.',
      },
      {
        difficulty: 'stretch',
        title: 'Guard Edge Input Safely',
        prompt: 'Reject negative score (< 0) or score > 100 before running grade tiers so invalid numbers print "Invalid score".',
        hint: 'Put if (score < 0 || score > 100) right at the very top of your chain.',
        starterCode: 'const score = 115;\n',
        expectedIdea: 'Prints "Invalid score" cleanly without assigning Grade A.',
      },
    ],
    recapQuiz: [
      {
        qId: 'rq_co1',
        prompt: 'Why should highest tiers (>= 90) appear before lower tiers (>= 70) in an if/else if chain?',
        choices: [
          'JavaScript ignores else if unless sorted descending',
          'Execution stops at the very first matching condition from the top',
          'Numbers below 70 throw TypeError first',
          'else runs twice otherwise',
        ],
        correctIndex: 1,
        explanation: 'As soon as one branch passes, JavaScript skips all remaining branches.',
      },
      {
        qId: 'rq_co2',
        prompt: 'When does switch usually read cleaner than if/else?',
        choices: [
          'When comparing score ranges like > 75',
          'When combining two unrelated variables with &&',
          'When matching ONE single value against multiple exact labels',
          'When running loops repeatedly',
        ],
        correctIndex: 2,
        explanation: 'switch is designed for matching one variable against exact discrete choices.',
      },
      {
        qId: 'rq_co3',
        prompt: 'What bug happens if you forget break at the end of a switch case?',
        choices: [
          'Syntax error immediately',
          'Execution falls through into the next case below',
          'It restarts from the top of the file',
          'Variables turn back to undefined',
        ],
        correctIndex: 1,
        explanation: 'Without break or return, control continues straight down into subsequent cases.',
      },
    ],
    glossary: [
      { term: 'Branch', plainMeaning: 'One chosen path inside your code that only runs when its rule evaluates true.' },
      { term: 'Fall-through', plainMeaning: 'When execution inside a switch keeps running into the next case due to a missing break.' },
      { term: 'Default clause', plainMeaning: 'The catch-all safety fallback inside switch when no specific case matches.' },
    ],
    simplerSummary: {
      whatItIs: `if/else lets your code pick between paths by asking true-or-false questions from top to bottom. Put stricter checks first. Switch helps when matching one exact word or option against several fixed menus—remember to end each case with break. ${SIMPLER_BASE_CLOSER}`,
      whyItMatters: 'Conditionals let you build real calculators, ticket systems, and form checks safely.',
    },
    deeperNote:
      'Switch uses strict === comparison per case and can also be replaced cleanly in large dispatch tables by plain object/Map lookups (O(1) key access without repeated branching).',
  }),

  buildLessonEntry({
    topicKey: 'l0:t:6',
    stageId: 's4_js_loops',
    title: 'for vs while vs do...while vs for...of vs for...in — picking the right loop',
    whatItIs:
      'Loops let your computer repeat steps ten, fifty, or a thousand times without forcing you to copy and paste lines. JavaScript gives five loop forms, and picking the right form makes code much cleaner to read. Classic for (let i = 0; i < count; i++) works best when you know exact step counts ahead of time or need index numbers. for...of walks straight through every item inside a list cleanly without off-by-one index math. while repeats as long as a rule stays true, helping when you wait until a balance drops or a target is reached. do...while always runs once first before checking its stop rule. Finally, for...in reads key names on an object and should not be used on plain arrays.',
    whyItMatters:
      'Typing the same line by hand over 20 receipts or checking 50 orders one by one breaks down fast as real apps grow. Picking for...of over noisy index numbers removes common bugs like reading past the end of an array. Checking your loop stop rule ahead of time prevents infinite loops that lock up your phone or browser tab. Keep loops short and focused on one task.',
    analogy:
      'Think of classic for as doing exactly 10 pushups while counting 1, 2, 3 up to 10. Think of for...of as unpacking every snack directly out of a grocery bag one by one without numbering the wrappers first. Think of while as pouring water into a bucket "while bucket is not full yet". And think of do...while as tasting one spoonful of soup before checking "while still not salty enough".',
    walkthroughSteps: [
      {
        stepNumber: 1,
        heading: 'Reach for for...of when reading items from an array list',
        explanation:
          'When you already hold a list like const costs = [400, 600, 300], writing for (const cost of costs) hands you every value directly. It avoids index off-by-one bugs completely.',
      },
      {
        stepNumber: 2,
        heading: 'Use classic for when you only need a fixed repeat count',
        explanation:
          'Writing for (let i = 1; i <= 5; i++) clearly shows start (1), stop rule (i <= 5), and step (+1). Never declare the counter with const i, because i++ reassigns i on every pass.',
      },
      {
        stepNumber: 3,
        heading: 'Guarantee every while loop moves closer to stopping',
        explanation:
          'Inside while (balance >= fare), make sure a line inside updates balance down toward zero! Forgetting to update the condition causes an infinite loop.',
      },
      {
        stepNumber: 4,
        heading: 'Use break to exit early and continue to skip one item',
        explanation:
          'Writing continue skips just the current loop pass and jumps straight to the next item. Writing break exits the entire loop immediately once you found what you came for.',
      },
    ],
    codeExamples: [
      {
        id: 'ex_loop_1',
        title: 'Summing expenses safely with for...of',
        code: 'const fares = [400, 500, 300];\nlet total = 0;\nfor (const fare of fares) {\n  total += fare;\n}\nconsole.log("Total:", total);',
        expectedOutput: 'Total: 1200',
        lineByLine: [
          'total starts at 0 using let because it increases on every item.',
          'for...of pulls 400, then 500, then 300 in order.',
          'Each value adds into total, printing Total: 1200.',
        ],
        verified: true,
      },
      {
        id: 'ex_loop_2',
        title: 'Classic counting + continue skip',
        code: 'let sumOdd = 0;\nfor (let i = 1; i <= 5; i++) {\n  if (i % 2 === 0) continue;\n  sumOdd += i;\n}\nconsole.log(sumOdd);',
        expectedOutput: '9',
        lineByLine: [
          'i steps cleanly across 1, 2, 3, 4, 5.',
          'Even counts (2 and 4) hit continue and skip addition.',
          'Odd values 1 + 3 + 5 add to 9.',
        ],
        verified: true,
      },
    ],
    commonMistakes: [
      {
        mistake: 'Creating an infinite while loop by forgetting to change the counter',
        whyItHappens: 'If condition remains true forever, the browser tab hangs until terminated.',
        fix: 'Verify the exact line inside every while block that brings the rule toward false.',
      },
      {
        mistake: 'Writing <= arr.length in classic array loops',
        whyItHappens: 'Arrays index from 0 to arr.length - 1, so index arr.length reads undefined.',
        fix: 'Use strict < arr.length, or simply use for...of instead.',
      },
      {
        mistake: 'Writing for (const i = 0; ...)',
        whyItHappens: 'Muscle memory writes const, which throws a TypeError at the first i++ step.',
        fix: 'Always write let i = 0 in classic for loops; note for (const x of list) IS valid because each pass gets a fresh binding.',
      },
    ],
    exercises: [
      {
        difficulty: 'easy',
        title: 'Sum Three Suya Prices',
        prompt: 'Use for...of over [700, 1400, 700] to compute and print the total.',
        hint: 'Initialize let sum = 0 before the loop.',
        starterCode: 'const orders = [700, 1400, 700];\n',
        expectedIdea: 'Prints 2800 cleanly.',
      },
      {
        difficulty: 'medium',
        title: 'Countdown With while',
        prompt: 'Start let rides = 3 and count down inside while (rides > 0), logging each ride then decreasing rides by 1.',
        hint: 'Write rides -= 1 inside the loop.',
        starterCode: 'let rides = 3;\n',
        expectedIdea: 'Logs 3, 2, 1 then stops cleanly.',
      },
      {
        difficulty: 'stretch',
        title: 'Stop Early on High Value',
        prompt: 'Loop through [200, 450, 900, 300] and break immediately once any amount is >= 800, printing the matched amount.',
        hint: 'Combine if (amt >= 800) with break.',
        starterCode: 'const items = [200, 450, 900, 300];\n',
        expectedIdea: 'Stops at 900 without checking 300.',
      },
    ],
    recapQuiz: [
      {
        qId: 'rq_l1',
        prompt: 'Which loop reads items out of an array cleanly without worrying about index bounds?',
        choices: ['for...in', 'for...of', 'do...while', 'switch'],
        correctIndex: 1,
        explanation: 'for...of iterates array values directly in order.',
      },
      {
        qId: 'rq_l2',
        prompt: 'What is guaranteed about a do...while loop compared to a regular while loop?',
        choices: [
          'It always executes twice',
          'Its body runs at least once before testing the stop condition',
          'It cannot run infinitely',
          'It requires an array',
        ],
        correctIndex: 1,
        explanation: 'do...while executes its block first, then tests while(...) afterward.',
      },
      {
        qId: 'rq_l3',
        prompt: 'Which keyword skips the rest of just the current pass and moves straight to the next iteration?',
        choices: ['stop', 'break', 'continue', 'return'],
        correctIndex: 2,
        explanation: 'continue skips to the next iteration; break leaves the whole loop.',
      },
    ],
    glossary: [
      { term: 'Iteration', plainMeaning: 'One single pass through the repeated lines inside a loop.' },
      { term: 'Infinite loop', plainMeaning: 'A loop whose exit rule never turns false, running endlessly until stopped.' },
      { term: 'for...of', plainMeaning: 'A clean loop syntax for walking value-by-value through arrays and strings.' },
    ],
    simplerSummary: {
      whatItIs: `Loops repeat code automatically so you do not rewrite work. Use for...of to walk through a list item by item cleanly, classic for when counting exact steps, and while when repeating until a goal is hit. Always make sure your loop has a working stop rule. ${SIMPLER_BASE_CLOSER}`,
      whyItMatters: 'Adding totals, scanning lists, and counting tasks all rely on clean loops.',
    },
    deeperNote:
      'for...of works via the iterable protocol ([Symbol.iterator]) cleanly on Arrays, Strings, Maps, and Sets, whereas for...in enumerates enumerable string keys up the prototype chain—making for...in risky for arrays.',
  }),

  buildLessonEntry({
    topicKey: 'l0:t:7',
    stageId: 's5_js_funcs',
    title: 'Function declarations vs expressions vs arrow functions',
    whatItIs:
      'A function is a small named task you write once and reuse everywhere instead of copy-pasting the same steps. Each function has three clean parts. First, input slots inside parentheses accept values sent in by the caller. Second, the curly brace block runs small steps in order. Third, the return word hands a finished result back out to the line that called it. JavaScript offers three ways to write functions. A classic function block uses function calcTotal(a, b) and works well for top-level named steps. Storing a function inside a const variable like const calcTotal = (a, b) => a + b builds an arrow function. Arrow functions stay short and clean inside arrays and modern React apps. Writing clear helper functions keeps every file small, neat, and easy to test.',
    whyItMatters:
      'Without helper functions, even a short app repeats the exact same math rule across five places. When a bus fee or tax rule changes, fixing all five copies leads to missed spots and bugs. Putting that rule inside one small named function fixes all screens from a single source. Clean inputs and return outputs also make Stage Tests quick and stress-free. Small clear functions make teamwork easy too.',
    analogy:
      'Think of a function like a kitchen blender recipe called makeSmoothie(fruit, ice). You do not build a new blender each time a friend drops by. You put fresh fruit into the top slots, run the steps inside, and pour the drink out with return. If you skip return, the blender spins fine yet hands back an empty cup.',
    walkthroughSteps: [
      {
        stepNumber: 1,
        heading: 'Name functions with plain action verbs',
        explanation:
          'Start names with verbs that tell you what the code does, such as getBusFare or checkScore. Take inputs through the slots in brackets instead of changing outer variables directly. Clean inputs keep bugs away.',
      },
      {
        stepNumber: 2,
        heading: 'Send answers back with return, not only console.log',
        explanation:
          'console.log shows words to a human on screen. Return sends the true result back into your code so other lines can store or add it. As soon as return runs, the function stops right there.',
      },
      {
        stepNumber: 3,
        heading: 'Keep classic hoisted blocks vs const arrow order clear',
        explanation:
          'A function greet() block lifts up cleanly so lines above it can call it. Arrow helpers saved into const wait until their line runs first. Writing helpers above where you use them keeps all files clean.',
      },
      {
        stepNumber: 4,
        heading: 'Use short arrow returns only for one-line math',
        explanation:
          'Writing const double = (n) => n * 2 omits braces and sends back n * 2 cleanly. When a task takes two or more steps, use normal curly braces and write an explicit return line.',
      },
    ],
    codeExamples: [
      {
        id: 'ex_fn_1',
        title: 'Classic function declaration vs arrow function',
        code: 'function calcTrip(fare, trips) {\n  return fare * trips;\n}\nconst addFee = (subTotal, fee) => subTotal + fee;\nconsole.log(addFee(calcTrip(400, 3), 100));',
        expectedOutput: '1300',
        lineByLine: [
          'calcTrip receives (400, 3) and returns 1200.',
          'Arrow helper addFee receives (1200, 100) and implicitly returns 1300.',
          'console.log prints 1300 cleanly.',
        ],
        verified: true,
      },
      {
        id: 'ex_fn_2',
        title: 'Why return matters instead of logging only',
        code: 'function safeDivide(total, count) {\n  if (count === 0) return 0;\n  return total / count;\n}\nconsole.log(safeDivide(1000, 4), safeDivide(1000, 0));',
        expectedOutput: '250 0',
        lineByLine: [
          'When count === 0, early return 0 protects against messy division results.',
          'Normal inputs return 1000 / 4 = 250 back cleanly.',
        ],
        verified: true,
      },
    ],
    commonMistakes: [
      {
        mistake: 'Forgetting return inside curly-brace arrow functions',
        whyItHappens: 'Learners convert (a, b) => a + b into (a, b) => { a + b; } without adding return.',
        fix: 'Once curly braces { } appear in an arrow function, JavaScript requires the explicit return keyword.',
      },
      {
        mistake: 'Calling console.log(myResult) inside a helper instead of returning',
        whyItHappens: 'Printing looks right on line 1, then breaks downstream when outer code sees undefined.',
        fix: 'Return values out of helpers and let caller lines decide whether to print or save them.',
      },
      {
        mistake: 'Passing too few arguments so missing parameters become undefined',
        whyItHappens: 'Calling greet() on greet(name) sets name = undefined unless given a default value.',
        fix: 'Pass required arguments cleanly or provide defaults like name = "Friend".',
      },
    ],
    exercises: [
      {
        difficulty: 'easy',
        title: 'Arrow Discount Calculator',
        prompt: 'Write an arrow function applyDiscount = (price, off) => price - off and test it with (2000, 300).',
        hint: 'Single-line arrow functions return automatically.',
        starterCode: 'const applyDiscount = (price, off) => price - off;\n',
        expectedIdea: 'Prints 1700 cleanly.',
      },
      {
        difficulty: 'medium',
        title: 'Early Return Fee Guard',
        prompt: 'Write function netPay(amount, tax) that returns 0 if amount <= 0, otherwise returns amount - tax.',
        hint: 'Add an early if (amount <= 0) return 0; guard at top.',
        starterCode: 'function netPay(amount, tax) {\n  \n}\n',
        expectedIdea: 'netPay(0, 100) returns 0 and netPay(1000, 150) returns 850.',
      },
      {
        difficulty: 'stretch',
        title: 'Compose Two Tiny Helpers',
        prompt: 'Write toNaira(kobo) returning kobo / 100 and formatNgn(ngn) returning `${ngn} NGN`, then compose them for 25000 kobo.',
        hint: 'Call formatNgn(toNaira(25000)).',
        starterCode: 'const toNaira = (kobo) => kobo / 100;\n',
        expectedIdea: 'Prints "250 NGN" cleanly.',
      },
    ],
    recapQuiz: [
      {
        qId: 'rq_f1',
        prompt: 'What value does a function hand back to callers if you forget the return statement inside {}?',
        choices: ['0', 'null', 'undefined', 'false'],
        correctIndex: 2,
        explanation: 'Functions without an explicit return implicitly evaluate to undefined.',
      },
      {
        qId: 'rq_f2',
        prompt: 'Look at const add = (a, b) => { a + b; }. Why does add(2, 3) return undefined?',
        choices: [
          'Arrow functions cannot accept two inputs',
          'Because curly braces were added without an explicit return keyword',
          'a + b needs quotes',
          'const blocks addition',
        ],
        correctIndex: 1,
        explanation: 'Block bodies { ... } inside arrow functions need explicit return.',
      },
      {
        qId: 'rq_f3',
        prompt: 'Which difference distinguishes classic function declarations from const arrow expressions?',
        choices: [
          'Classic declarations hoist and can be called earlier in their scope; const functions cannot',
          'Arrow functions cannot return strings',
          'Classic declarations ignore return statements',
          'Only arrow functions accept numbers',
        ],
        correctIndex: 0,
        explanation: 'Function declarations hoist their body, whereas const arrows enter the Temporal Dead Zone until declared.',
      },
    ],
    glossary: [
      { term: 'Input slot', plainMeaning: 'A named bracket slot that catches a value sent into a function.' },
      { term: 'Return value', plainMeaning: 'The output sent back by a function using the return word.' },
      { term: 'Arrow function', plainMeaning: 'A short function style using => that reads clean in modern code.' },
    ],
    simplerSummary: {
      whatItIs: `A function is a named mini-task you write once and reuse anytime. Pass values inside round brackets. Do small work inside curly braces. Hand the answer back out with the return word. ${SIMPLER_BASE_CLOSER}`,
      whyItMatters: 'Small helper tasks stop copy-pasting and keep your code easy to test and fix.',
    },
    deeperNote:
      'Arrow functions do not bind their own `this` or `arguments` object—they inherit lexical `this` cleanly from surrounding scope, preventing lost-context bugs inside callbacks and React event handlers.',
  }),
];

export const PRESEEDED_LESSONS_BY_KEY = new Map(
  PRESEEDED_BEGINNER_LESSONS.map((entry) => [entry.topicKey, entry])
);

export function getPreseededLessonVariant(topicKey = '', depthLevel = 'standard') {
  const entry = PRESEEDED_LESSONS_BY_KEY.get(String(topicKey || '').trim());
  if (!entry) return null;
  const variant = entry[depthLevel] || entry.standard;
  return {
    topicKey: entry.topicKey,
    stageId: entry.stageId,
    curriculumTopicId: entry.topicKey,
    title: entry.title,
    depthLevel,
    sections: variant.sections,
    codeExamples: variant.codeExamples,
    generatedBy: 'pre_seeded',
  };
}
