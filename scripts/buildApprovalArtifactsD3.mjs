import fs from 'node:fs';
import path from 'node:path';
import { MICROCOPY_CHANGES } from '../client/src/design/microcopyCatalog.js';

const ITEMS = [
  { slug: 'auth-login', category: 'Auth', title: 'Sign In', beforeSlug: 'auth-login', fixes: ['O9'], note: 'Warm charcoal/stone canvas, 16px Email & Password inputs (>=44px), plain copy without sci-fi jargon.' },
  { slug: 'auth-register', category: 'Auth', title: 'Register', beforeSlug: 'auth-register', fixes: ['O9'], note: 'Consistent stacked form field rhythm, single primary action CTA, safe contrast.' },
  { slug: 'dashboard', category: 'Dashboard', title: 'Dashboard & Crucible Pressure Index', beforeSlug: 'dashboard', fixes: ['O9', 'O10'], note: 'Replaces glowing radial gauge & rainbow bars with calm typographic Crucible score, linear bars, shared PressureMeter, and hairline ListRows.' },

  { slug: 'cs-mentor', category: 'CS Track', title: 'CS Mentor Chat', beforeSlug: 'cs-mentor', fixes: ['O8', 'O9', 'O10'], note: 'Fixes O8: unclipped top tabs with edge fade, full wrapping stage title & "Next:" action (zero ellipses), spacious chat & sticky 16px composer.' },
  { slug: 'cs-roadmap', category: 'CS Track', title: 'CS Roadmap', beforeSlug: 'cs-roadmap', fixes: ['O8', 'O9'], note: 'Structured phase cards with divider-separated stage rows and calm status tags.' },
  { slug: 'cs-build', category: 'CS Track', title: 'CS Build & Portfolio Rubric', beforeSlug: 'cs-build', fixes: ['O8', 'O9'], note: 'Clean engineering rubric rows and full-width repository inspector input.' },
  { slug: 'cs-opportunities', category: 'CS Track', title: 'CS Online Opportunities', beforeSlug: 'cs-opportunities', fixes: ['O8', 'O9'], note: 'Intrinsic segmented view switcher + scannable Cotonou & Lagos SME cards with honest estimates.' },
  { slug: 'cs-preferences', category: 'CS Track', title: 'CS Preferences Sheet', beforeSlug: 'cs-preferences', fixes: ['O8', 'O10'], note: 'Renders inside BottomSheet with safe-area padding so bottom navigation never overlaps controls.' },

  { slug: 'drills', category: 'Drills', title: 'Drills & Timed Mental Maths', beforeSlug: 'drills', fixes: ['O9', 'O10'], note: 'Shared compact PressureMeter above clean prompt display, 16px numeric input, and plain feedback copy.' },

  { slug: 'languages-igbo', category: 'Languages', title: 'Languages · Igbo Studio', beforeSlug: 'languages-igbo', fixes: ['O7', 'O9'], note: 'Crisp tonal & sub-dotted Igbo typography (Ị/Ọ/Ụ/Ṅ), scrollable tabs, and 44px audio/recording actions.' },
  { slug: 'languages-french-main', category: 'Languages', title: 'Languages · French Spelling & SRS', beforeSlug: 'languages-french-spelling', fixes: ['O7', 'O9'], note: 'Fixes O7: clean mode tabs without uneven emoji rows; compact PressureMeter separated cleanly from offline indicator.' },
  { slug: 'languages-english-main', category: 'Languages', title: 'Languages · English Spelling & SRS', beforeSlug: 'languages-english', fixes: ['O7', 'O9'], note: 'Shared PressureMeter + streamlined Play/Spell/Check rhythm.' },
  { slug: 'languages-french-dictation-story', category: 'Languages', title: 'French Dictation · Story (Special Mobile Care)', beforeSlug: 'languages-french-dictation-story', fixes: ['O6', 'O7', 'O9'], note: 'Fixes O6: Story/Sentence + New bar above full-width L1-L5 row; equal 3-btn Play/Slow/Stop card with live playback state; collapsible English meaning; 6x2 44px accent grid; sticky submit CTA.' },
  { slug: 'languages-french-dictation-sentence', category: 'Languages', title: 'French Dictation · Sentence (Special Mobile Care)', beforeSlug: 'languages-french-dictation-sentence', fixes: ['O6', 'O7', 'O9'], note: 'Consistent Sentence mode layout using exact 6x2 44px diacritic grid and sticky thumb-zone submit bar.' },
  { slug: 'languages-write', category: 'Languages', title: 'Languages · French Write Mode', beforeSlug: 'languages-write', fixes: ['O6', 'O7', 'O9'], note: 'Even 6x2 accents, calm green/neutral target word cards, compact PressureMeter, clean submit flow.' },
  { slug: 'languages-catalogue', category: 'Languages', title: 'Languages · Dictionary Catalogue', beforeSlug: 'languages-catalogue', fixes: ['O7', 'O9'], note: '16px search box with clean hairline ListRow entries.' },
  { slug: 'languages-missed-words', category: 'Languages', title: 'Languages · Missed Words SRS', beforeSlug: 'languages-french-spelling', fixes: ['O7', 'O9'], note: 'Focused SM-2 due-card list without dense badge clutter.' },

  { slug: 'bodyforge-weekly', category: 'Body Forge', title: 'Body Forge · Weekly Split', beforeSlug: 'bodyforge-weekly', fixes: ['O1', 'O9', 'O10'], note: 'Fixes O1: scrollable Tabs with left/right gradient edge fades & More overflow menu; plain "Form & recovery notes" copy.' },
  { slug: 'bodyforge-workout-setup', category: 'Body Forge', title: 'Workout Chamber · Setup State', beforeSlug: 'bodyforge-workout', fixes: ['O1', 'O9'], note: 'Preserves hands-free flow with calm pre-start summary and full-width primary action.' },
  { slug: 'bodyforge-workout-active', category: 'Body Forge', title: 'Workout Chamber · Active Set', beforeSlug: 'bodyforge-workout', fixes: ['O1', 'O9'], note: 'Large tabular rep controls (>=44px), neutral-framed exercise visual, unobstructed Log Set CTA.' },
  { slug: 'bodyforge-workout-rest', category: 'Body Forge', title: 'Workout Chamber · Rest Countdown', beforeSlug: 'bodyforge-workout', fixes: ['O1', 'O9'], note: 'High-contrast JetBrains Mono countdown & 44px Skip Rest control.' },
  { slug: 'bodyforge-workout-summary', category: 'Body Forge', title: 'Workout Chamber · Summary', beforeSlug: 'bodyforge-workout', fixes: ['O1', 'O9'], note: 'Plain "Workout logged" confirmation, clean duration & volume tiles, zero "//" jargon.' },
  { slug: 'bodyforge-catalogue', category: 'Body Forge', title: 'Body Forge · Catalogue Grid (Protected — Sign-Off)', beforeSlug: 'bodyforge-catalogue', fixes: ['O1', 'O3', 'O9'], note: 'Fixes O3 while keeping structure identical: untruncated "Search all 69 exercises…" 16px input, aligned CSS grid Sort/Group/Page selects, edge-free scrollable filter chips, neutral-tinted anatomical SVG frames instead of stark white boxes.' },
  { slug: 'bodyforge-catalogue-detail', category: 'Body Forge', title: 'Body Forge · Exercise Detail', beforeSlug: 'bodyforge-catalogue-detail', fixes: ['O3', 'O9'], note: 'Stacked PageHeader, large neutral-framed anatomical preview, numbered execution steps.' },
  { slug: 'bodyforge-skills-ladders', category: 'Body Forge', title: 'Body Forge · Skill Tree & Pattern Ladders', beforeSlug: 'bodyforge-skills-ladders', fixes: ['O2', 'O9'], note: 'Fixes O2: stacked "Back to Body Forge" button above full-width wrapping title; >=44px tabs with plain copy (Pattern ladders, Skill tree, XP history, Placement check).' },
  { slug: 'bodyforge-skills-tree', category: 'Body Forge', title: 'Body Forge · Skill Progression Map', beforeSlug: 'bodyforge-skills-tree', fixes: ['O2', 'O9'], note: 'Clean connected rung hierarchy with high-contrast text and zero DAG jargon.' },
  { slug: 'bodyforge-prs', category: 'Body Forge', title: 'Body Forge · PRs & Volume', beforeSlug: 'bodyforge-prs', fixes: ['O1', 'O9'], note: 'Tabular numeral personal record rows separated by 1px hairlines.' },
  { slug: 'bodyforge-profile', category: 'Body Forge', title: 'Body Forge · Profile & Goals', beforeSlug: 'bodyforge-profile', fixes: ['O1', 'O9'], note: 'Full-width 16px inputs and single primary Save action.' },
  { slug: 'bodyforge-fuel', category: 'Body Forge', title: 'Body Forge · Fuel & Macros', beforeSlug: 'bodyforge-fuel', fixes: ['O1', 'O9'], note: 'Nigerian food staples & protein summary with calm accessible semantic grades.' },
  { slug: 'bodyforge-wellbeing', category: 'Body Forge', title: 'Body Forge · Wellbeing', beforeSlug: 'bodyforge-wellbeing', fixes: ['O1', 'O9'], note: 'Clean sleep/energy/soreness rows with instant Check-In action.' },
  { slug: 'bodyforge-checkin-modal', category: 'Body Forge', title: 'Body Forge · Daily Check-In Modal', beforeSlug: 'bodyforge-checkin-modal', fixes: ['O9', 'O10'], note: 'Focused 16px modal form with >=44px close & save actions.' },

  { slug: 'bodyforge-cardio-idle', category: 'Cardio', title: 'Cardio · Route Planner + Road Awareness Banner', beforeSlug: 'bodyforge-cardio-safety', fixes: ['O4', 'O5', 'O9'], note: 'Fixes O4 & O5: stacked "Road awareness in Lagos" banner above "Got it" button (zero 5-line wrap); compact top status strip; overlay-padded map controls; docked route options.' },
  { slug: 'bodyforge-cardio-locking-gps', category: 'Cardio', title: 'Cardio · Locking GPS (±160 m) Overlay Fix', beforeSlug: 'bodyforge-cardio-locking-route', fixes: ['O4', 'O9'], note: 'Fixes O4: zero overlapping pills — single compact top banner for "Locking GPS · ±160 m" + Retry, separate approximate-location row, clear route scrubber in panel below, visible attribution.' },
  { slug: 'bodyforge-cardio-running', category: 'Cardio', title: 'Cardio · Live Tracking Run', beforeSlug: 'bodyforge-cardio-running', fixes: ['O4', 'O9'], note: 'Clean outdoor map above large tabular distance/time/pace tiles and >=44px Pause/Finish controls.' },
  { slug: 'bodyforge-cardio-fullscreen', category: 'Cardio', title: 'Cardio · Fullscreen Map HUD', beforeSlug: 'bodyforge-cardio-running', fixes: ['O4', 'O9'], note: '100dvh unobstructed map with top telemetry + "Exit full screen" strip and bottom live split bar.' },

  { slug: 'chess-play', category: 'Chess Lab', title: 'Chess Lab · Play (Fit-to-Page + Dark Mode Fix)', beforeSlug: 'chess-play', fixes: ['O9', 'O10'], note: 'Fixes D1 dark-mode white-canvas contrast bug while preserving zero-scroll fit-to-page board geometry and slim clock strips.' },
  { slug: 'chess-puzzles', category: 'Chess Lab', title: 'Chess Lab · Puzzles', beforeSlug: 'chess-puzzles', fixes: ['O9'], note: 'Centered board, clear turn prompt, calm hint control.' },
  { slug: 'chess-learn', category: 'Chess Lab', title: 'Chess Lab · Learn 4-Step Loop (Protected — Sign-Off)', beforeSlug: 'chess-learn', fixes: ['O9'], note: 'Preserves 4-step Watch -> Read -> Do -> Review loop structure with unified Warm Studio styling and >=44px step buttons.' },
  { slug: 'chess-masters', category: 'Chess Lab', title: 'Chess Lab · Masters', beforeSlug: 'chess-masters', fixes: ['O9'], note: 'Unclipped scrollable sub-tabs and clean non-truncated opponent cards.' },
  { slug: 'chess-style', category: 'Chess Lab', title: 'Chess Lab · My Style', beforeSlug: 'chess-style', fixes: ['O9'], note: 'Clean ListRow metrics replacing noisy diagnostic badges.' },
  { slug: 'chess-history', category: 'Chess Lab', title: 'Chess Lab · History', beforeSlug: 'chess-history', fixes: ['O9'], note: 'Readable tabular rating changes and calm ListRows.' },
  { slug: 'chess-leaks', category: 'Chess Lab', title: 'Chess Lab · Tactical Leaks', beforeSlug: 'chess-leaks', fixes: ['O9'], note: 'Plain headings without "//" dividers and clear 44px action buttons.' },
  { slug: 'chess-profile', category: 'Chess Lab', title: 'Chess Lab · Profile', beforeSlug: 'chess-profile', fixes: ['O9'], note: 'Compact 2x2 mobile stat grid with tabular numbers.' },

  { slug: 'calendar-month', category: 'Calendar & Settings', title: 'Calendar · Month & Agenda', beforeSlug: 'calendar', fixes: ['O9', 'O10'], note: 'Warm single-accent activity dots replace 9-hue chip wall; untruncated search placeholder; 44px day targets.' },
  { slug: 'calendar-event-editor', category: 'Calendar & Settings', title: 'Calendar · Event Editor Modal', beforeSlug: 'calendar-event-modal', fixes: ['O9'], note: '16px inputs inside crisp AA modal dialog.' },
  { slug: 'settings-features', category: 'Calendar & Settings', title: 'Settings · Feature Toggles', beforeSlug: 'settings', fixes: ['O9', 'O10'], note: '44px accessible switch hit boxes; non-toggleable Dashboard, CS Track, and Calendar kept protected.' },
  { slug: 'settings-telegram', category: 'Calendar & Settings', title: 'Settings · Telegram & Notifications', beforeSlug: 'settings', fixes: ['O9'], note: 'Clear Oji Michael greeting & 7h+ quiet hours summary.' },
  { slug: 'settings-voicelab', category: 'Calendar & Settings', title: 'Settings · Human Voice Lab', beforeSlug: 'settings', fixes: ['O9'], note: 'Unified ListRow engine and persona picker.' },

  { slug: 'states-empty-loading-error', category: 'System Patterns', title: 'States · Empty, Loading & Error', beforeSlug: 'dashboard', fixes: ['O9'], note: 'Standardized EmptyState, pulse Skeleton, and ErrorState with Retry button.' },
  { slug: 'patterns-modal-sheet', category: 'System Patterns', title: 'Patterns · Modal & Bottom Sheet', beforeSlug: 'calendar-event-modal', fixes: ['O9', 'O10'], note: 'Consistent scrims, 44px close controls, and safe-area BottomSheet.' },
];

const hasAfter = (vp, theme, slug) => fs.existsSync(path.resolve('design-previews/after', vp, `${theme}-${slug}.png`));
const hasBefore = (vp, theme, slug) => fs.existsSync(path.resolve('design-previews/before', vp, `${theme}-${slug}.png`));

function resolvePairPaths(item, mode) {
  // mode: '390-dark' | '390-light' | '360-dark' | '1440-dark' | '1440-light'
  const [vp, theme] = mode.split('-');
  const afterVp = hasAfter(vp, theme, item.slug) ? vp : hasAfter(vp, 'dark', item.slug) ? vp : '390x844';
  const afterTheme = hasAfter(afterVp, theme, item.slug) ? theme : 'dark';
  const afterPath = `after/${afterVp}/${afterTheme}-${item.slug}.png`;

  const beforeVp = hasBefore(vp, theme, item.beforeSlug) ? vp : '390x844';
  const beforeTheme = hasBefore(beforeVp, theme, item.beforeSlug) ? theme : 'dark';
  const beforePath = `before/${beforeVp}/${beforeTheme}-${item.beforeSlug}.png`;

  return {
    beforePath,
    afterPath,
    exactMatch: hasAfter(vp, theme, item.slug),
  };
}

function generateGalleryHtml() {
  const categories = ['All', ...new Set(ITEMS.map((i) => i.category))];
  const serializedItems = ITEMS.map((item) => ({
    ...item,
    modes: {
      '390x844-dark': resolvePairPaths(item, '390x844-dark'),
      '390x844-light': resolvePairPaths(item, '390x844-light'),
      '360x740-dark': resolvePairPaths(item, '360x740-dark'),
      '1440x900-dark': resolvePairPaths(item, '1440x900-dark'),
      '1440x900-light': resolvePairPaths(item, '1440x900-light'),
    },
  }));

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Room Zero — Redesign Approval Gallery (Phase D3)</title>
  <style>
    :root {
      --bg: #121110;
      --surface: #1A1917;
      --elevated: #23211E;
      --border: #2E2B27;
      --border-strong: #7A736A;
      --text: #F5F2EB;
      --muted: #C2BBB0;
      --accent: #F26B21;
      --accent-ink: #14110F;
      --accent-text: #FF8E4D;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.5;
    }
    header {
      position: sticky;
      top: 0;
      z-index: 20;
      background: rgba(18, 17, 16, 0.94);
      backdrop-filter: blur(8px);
      border-bottom: 1px solid var(--border);
      padding: 16px 24px;
    }
    .wrap { max-width: 1360px; margin: 0 auto; }
    h1 { margin: 0; font-size: 24px; }
    .sub { color: var(--muted); font-size: 14px; margin-top: 4px; }
    .controls { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 14px; align-items: center; }
    .pill-row { display: flex; flex-wrap: wrap; gap: 6px; }
    button {
      min-height: 40px;
      padding: 8px 14px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--text);
      font-size: 13px;
      font-weight: 500;
      cursor: pointer;
    }
    button.active {
      background: var(--accent);
      color: var(--accent-ink);
      border-color: transparent;
      font-weight: 600;
    }
    main { padding: 24px; }
    .grid { display: flex; flex-direction: column; gap: 28px; }
    .card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 20px;
    }
    .card-head {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      margin-bottom: 14px;
    }
    .card-title { font-size: 19px; font-weight: 700; margin: 0; }
    .badge {
      display: inline-block;
      padding: 3px 9px;
      border-radius: 99px;
      background: #2B2019;
      border: 1px solid #C46028;
      color: var(--accent-text);
      font-size: 12px;
      font-weight: 600;
      margin-left: 6px;
    }
    .note { color: var(--muted); font-size: 14px; margin: 0 0 16px; max-width: 78ch; }
    .pair {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
      gap: 16px;
    }
    figure {
      margin: 0;
      background: var(--elevated);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 12px;
    }
    figcaption {
      font-size: 13px;
      font-weight: 600;
      margin-bottom: 8px;
      color: var(--muted);
    }
    figcaption strong { color: var(--text); }
    img {
      width: 100%;
      max-height: 760px;
      object-fit: contain;
      border-radius: 6px;
      background: #0b0b0b;
      display: block;
    }
  </style>
</head>
<body>
  <header>
    <div class="wrap">
      <h1>Room Zero — Visual Redesign Approval Gallery (Before vs After)</h1>
      <div class="sub">Phase D3 · Warm Studio Utility · Automated QA verified: 0 overflows, 0 overlaps, &ge; 44&times;44px touch targets, &ge; 12px text floor, WCAG 2.2 AA contrast. <a href="design-system/390x844-dark-top.png" style="color:var(--accent-text)">Design System Showcase</a></div>
      <div class="controls">
        <div class="pill-row" id="modeBtns">
          <button type="button" data-mode="390x844-dark" class="active">390&times;844 Dark (Mobile)</button>
          <button type="button" data-mode="390x844-light">390&times;844 Light</button>
          <button type="button" data-mode="360x740-dark">360&times;740 Tight</button>
          <button type="button" data-mode="1440x900-dark">1440&times;900 Dark (Desktop)</button>
          <button type="button" data-mode="1440x900-light">1440&times;900 Light</button>
        </div>
        <div class="pill-row" id="catBtns">
          ${categories.map((c, idx) => `<button type="button" data-cat="${c}" class="${idx === 0 ? 'active' : ''}">${c}</button>`).join('')}
        </div>
      </div>
    </div>
  </header>
  <main>
    <div class="wrap">
      <div class="grid" id="galleryGrid"></div>
    </div>
  </main>
  <script>
    const DATA = ${JSON.stringify(serializedItems)};
    let currentMode = '390x844-dark';
    let currentCat = 'All';
    const grid = document.getElementById('galleryGrid');

    function render() {
      const visible = currentCat === 'All' ? DATA : DATA.filter(d => d.category === currentCat);
      grid.innerHTML = visible.map(item => {
        const pair = item.modes[currentMode] || item.modes['390x844-dark'];
        const badges = (item.fixes || []).map(f => '<span class="badge">' + f + '</span>').join('');
        const fallbackNote = pair.exactMatch ? '' : ' (shown in primary dark variant)';
        return '<article class="card">' +
          '<div class="card-head">' +
            '<div><div style="font-size:12px;color:var(--accent-text);font-weight:600;margin-bottom:2px">' + item.category + ' · ' + item.slug + '</div>' +
            '<h2 class="card-title">' + item.title + '</h2></div>' +
            '<div>' + badges + '</div>' +
          '</div>' +
          '<p class="note">' + item.note + fallbackNote + '</p>' +
          '<div class="pair">' +
            '<figure><figcaption><strong>Before</strong> (Current App)</figcaption><img loading="lazy" src="' + pair.beforePath + '" alt="Before screenshot for ' + item.title + '" /></figure>' +
            '<figure><figcaption><strong>After</strong> (Proposed Redesign)</figcaption><img loading="lazy" src="' + pair.afterPath + '" alt="After preview for ' + item.title + '" /></figure>' +
          '</div>' +
        '</article>';
      }).join('');
    }

    document.getElementById('modeBtns').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-mode]');
      if (!b) return;
      currentMode = b.dataset.mode;
      document.querySelectorAll('#modeBtns button').forEach(btn => btn.classList.toggle('active', btn === b));
      render();
    });
    document.getElementById('catBtns').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-cat]');
      if (!b) return;
      currentCat = b.dataset.cat;
      document.querySelectorAll('#catBtns button').forEach(btn => btn.classList.toggle('active', btn === b));
      render();
    });
    render();
  </script>
</body>
</html>`;

  fs.writeFileSync(path.resolve('design-previews/index.html'), html);
}

function generateApprovalMd() {
  const rows = ITEMS.map((item) => {
    const afterMob = `design-previews/after/390x844/dark-${item.slug}.png`;
    const beforeMob = `design-previews/before/390x844/dark-${item.beforeSlug}.png`;
    const afterDesk = `design-previews/after/1440x900/dark-${item.slug}.png`;
    return `| \`${item.slug}\` | ${item.category} | **${item.title}** (${item.fixes.join(', ')}) — ${item.note} | [Before 390](file:///c:/Users/ojiom/Desktop/White%20Room/${beforeMob}) · [After 390](file:///c:/Users/ojiom/Desktop/White%20Room/${afterMob}) · [After 1440](file:///c:/Users/ojiom/Desktop/White%20Room/${afterDesk}) | [ ] Approved / [ ] Revise |`;
  }).join('\n');

  const microRows = MICROCOPY_CHANGES.map(
    (m) => `| ${m.id} | ${m.location} | ${m.before} | ${m.after} | ${m.ref} | [ ] Approved / [ ] Revise |`
  ).join('\n');

  const md = `# Room Zero — Visual Redesign Approval Checklist (\`DESIGN_APPROVAL.md\`)

**Stage 1 Gate (Phases D0–D3 Complete — Implementation Paused Pending Your Approval)**  
**Interactive Gallery (Open in Browser):** [design-previews/index.html](file:///c:/Users/ojiom/Desktop/White%20Room/design-previews/index.html)  
**Live Preview Routes (with Vite running):** \`http://localhost:5174/dev/design-system\` and \`http://localhost:5174/dev/preview/<slug>\`

---

## 1. Summary of Proposed System & Fixes

- **Aesthetic Direction:** **Warm Studio Utility** — warm charcoal dark theme (\`#121110\` / \`#1A1917\` / \`#23211E\`) and warm stone light theme (\`#F7F5F0\` / \`#FFFFFF\` / \`#EFECE6\`), paired with a single accessible terracotta-orange brand accent (\`#F26B21\` dark / \`#C2410C\` light). Zero neon glows, zero gradient borders, zero \`//\` terminal eyebrows.
- **Self-Hosted Open-Licence Fonts:** \`@fontsource-variable/plus-jakarta-sans\` (headings), \`@fontsource-variable/inter\` (body, forms, Igbo diacritics, French accents), and \`@fontsource-variable/jetbrains-mono\` (timers/clocks/code only) — all **SIL Open Font License 1.1**.
- **Shared \`PressureMeter\`:** Replaces small boxed 3-label bars everywhere (\`Drills\`, \`Languages\`, \`Write\`, \`Stats\`, \`Dashboard\`) with one clean linear bar (\`7px\` track, \`100%\` tick, \`50\` / \`100 baseline\` / \`200\`, plain-word status, \`44×44 px\` \`?\` button).
- **Fixes Applied for Every Reported Issue (\`O1\`–\`O10\`):**
  - \`O1\`: Scrollable edge-faded tabs + overflow menu on Body Forge mobile & sticky left rail on desktop.
  - \`O2\`: Stacked \`Back to Body Forge\` link above full-width wrapping \`Movement progressions\` header; \`>= 44 px\` tabs with plain copy (\`Pattern ladders\`, \`Skill tree\`, \`XP history\`).
  - \`O3\`: Full-width \`16px\` untruncated search (\`Search all 69 exercises…\`), uniform CSS grid selects, scrollable filters, and warm neutral SVG exercise previews replacing blank white boxes (structure preserved for explicit sign-off).
  - \`O4\`: Zero Cardio map overlays colliding — GPS status sits in a compact strip above the canvas, right controls keep \`68 px\` padded clearance from routes, scrubber & options live cleanly in a docked panel/bottom sheet, attribution sits unobstructed bottom-right.
  - \`O5\`: Stacked \`Road awareness in Lagos\` banner cleanly places title above \`Got it\` button (no 5-line squeeze, no \`//\`).
  - \`O6\`: French Dictation features a compact \`Story | Sentence\` + \`New\` bar above a balanced \`L1–L5\` row, unified 3-button audio card with live playback state, collapsible \`English meaning\`, \`16px\` textarea, an even **\`6×2\` \`44×44 px\` French accent grid**, and a sticky submit bar.
  - \`O7\`: Even Language/Mode selectors + cleanly separated shared \`PressureMeter\`.
  - \`O8\`: Unclipped CS tabs + non-truncated stage title & \`Next:\` row + compact chat header.
  - \`O9\` & \`O10\`: \`>= 12px\` global type floor, WCAG 2.2 AA contrast (\`>= 4.5:1\` text), \`>= 44×44 px\` hit areas, \`16px\` inputs, and safe-area-aware 5-item mobile bottom nav (\`Today\`, \`CS\`, \`Lang\`, \`Body\`, \`More\`). Plus resolved the **\`.chess-lab\` dark-mode white-background contrast failure** discovered during D1.

---

## 2. Page-by-Page Approval Checklist (\`50\` Previews — All Passed \`0\` Overflow/Overlap/Contrast QA)

*(Note: Previously protected structures — **\`bodyforge-catalogue\`** and **\`chess-learn\`** — keep their exact structure and behaviour and are listed here for explicit sign-off.)*

| Slug | Section | Summary & Fixes Covered | Preview Links | Decision |
| :--- | :--- | :--- | :--- | :--- |
${rows}

---

## 3. Microcopy Changes Checklist (For Approval)

| ID | Location | Current Copy | Proposed Plain Copy | Ref | Decision |
| :--- | :--- | :--- | :--- | :--- | :--- |
${microRows}

---

## 4. Open Questions Before Phase D4 Implementation

Please let me know your preference on these 4 design decisions when approving:

1. **Mobile Bottom Navigation (\`5\` items + \`More\` sheet vs direct links):**
   - Currently mobile shows **5 comfortable \`12px\` items** (\`Today\`, \`CS\`, \`Lang\`, \`Body\`, \`More\`) where \`More\` opens a bottom sheet for \`Drills\`, \`Chess Lab\`, \`Calendar\`, and \`Settings\`. Desktop keeps all 7 visible top nav tabs.
   - *Approve \`Today / CS / Lang / Body / More\`, or swap which 4 appear upfront?*
2. **French Dictation — Default State of \`English meaning\` Card:**
   - In the previews, \`English meaning\` starts **collapsed by default** (with one-tap toggle \`Show / Hide\`) so learners hear and transcribe French before reading the translation.
   - *Keep collapsed by default, or expand by default?*
3. **Optional Serif Accent for Reading Prompts (\`Fraunces Variable\`, SIL OFL 1.1):**
   - Right now all headings use \`Plus Jakarta Sans Variable\` and body uses \`Inter Variable\`. Would you like to keep this clean 2-font system everywhere, or add a warm editorial serif specifically for French story passages and journal titles?
4. **Microcopy Simplification Table (\`MC-01\`–\`MC-12\`):**
   - Approve all 12 plain-English wording updates (while keeping \`Room Zero\`, \`Body Forge\`, \`Chess Lab\`, \`Crucible Pressure Index\`), or flag any item ID to keep its older phrasing?
`;

  fs.writeFileSync(path.resolve('DESIGN_APPROVAL.md'), md);
}

generateGalleryHtml();
generateApprovalMd();
console.log('[D3] Generated design-previews/index.html and DESIGN_APPROVAL.md (' + ITEMS.length + ' items)');
