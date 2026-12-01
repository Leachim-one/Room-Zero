# Room Zero (White Room Self-Training System)

> *"Freedom without discipline is merely chaos. Mastery demands pressure, feedback, and adaptation."*

Room Zero is a rigorous, self-training operating system inspired by the *White Room* from *Classroom of the Elite*. It is built to adaptively test cognitive and technical limits:
- When you adapt (higher accuracy, faster recall), difficulty and time pressure rise.
- When you struggle, difficulty eases one step to prevent burnout while maintaining momentum.
- Every rule lives in a single central config file (`server/src/config/engine.config.js`).
- Governed by two AI personas:
  - **The Mentor**: Supportive, Socratic, analytical.
  - **The Drill Instructor**: Demanding, blunt, zero-flattery, strictly focused on work and choices.

---

## Tech Stack

### Server
- **Runtime**: Node.js (ES Modules)
- **Framework**: Express
- **Database**: MongoDB with Mongoose
- **Auth**: JWT stored in `httpOnly` secure cookies, bcrypt password hashing
- **Validation**: Zod schema validation (startup env validation + request payloads)
- **Security & Utilities**: Helmet, CORS (origin bound to `CLIENT_URL`), express-rate-limit, cookie-parser, morgan
- **AI Integration**: Official `groq-sdk` with JSON schema enforcement, multi-persona instructions, and resilient rule-based fallbacks

### Client
- **Tooling**: Vite + React
- **Styling**: Tailwind CSS (with full Light/Dark mode support)
- **Routing**: React Router v6+
- **HTTP Client**: Axios (configured with `withCredentials: true` for secure cookies)
- **Audio & Accessibility**: SpeechSynthesis API for authentic French phonetic pronunciation (`fr-FR`) and French accent input toolbars

---

## Monorepo Architecture

```text
.
├── client/                 # React + Vite + Tailwind client
│   ├── src/
│   │   ├── api/            # Axios instance and endpoints
│   │   ├── components/     # UI components and Route guards
│   │   ├── context/        # AuthContext and state providers
│   │   ├── hooks/          # Custom hooks (e.g. useAuth)
│   │   ├── layouts/        # Application layouts (RootLayout)
│   │   └── pages/          # Pages (Login, Register, Dashboard, CS, Drill, Writing)
│   └── package.json
├── server/                 # Express + Mongoose MVC backend
│   ├── src/
│   │   ├── config/         # env.js, db.js, engine.config.js
│   │   ├── controllers/    # Thin HTTP controllers
│   │   ├── middleware/     # Auth, validation, error handler, rate limit, requireUnlocked
│   │   ├── models/         # Mongoose schemas (User, CurriculumLevel, Progress, TrackState, Attempt, Word, WritingPrompt, InstructorMessage, DayLog)
│   │   ├── prompts/        # System prompts (mentor.js, drillInstructor.js, writingGrader.js)
│   │   ├── routes/         # Express routers mounted at /api/v1
│   │   ├── seeds/          # seedCurriculum.js, seedWords.js, seedPrompts.js
│   │   ├── services/       # Core business logic (adaptiveEngine, drill, instructor, groq, grading)
│   │   ├── utils/          # ApiError, asyncHandler, dates
│   │   ├── app.js          # Express app configuration
│   │   └── server.js       # Server bootstrapper & DB connection
│   ├── test/               # Node native test runner test suites
│   └── package.json
└── README.md
```

---

## Getting Started

### 1. Prerequisites
- Node.js >= 18 (Node 24 recommended)
- MongoDB instance (local `mongodb://127.0.0.1:27017` or MongoDB Atlas URI)

### 2. Environment Configuration

#### Server
Copy `server/.env.example` to `server/.env` and update the values:
```bash
cp server/.env.example server/.env
```
Key variables:
- `PORT=5000`
- `NODE_ENV=development`
- `MONGODB_URI=mongodb://127.0.0.1:27017/room_zero`
- `JWT_SECRET=your_super_secret_jwt_key_at_least_32_characters_long`
- `CLIENT_URL=http://localhost:5173`
- `GROQ_API_KEY=your_groq_api_key_here`
- `GROQ_MODEL=llama-3.3-70b-versatile`
- `DEFAULT_TZ=Africa/Lagos`

*(Check Groq's official documentation for currently supported model names).*

#### Client
Copy `client/.env.example` to `client/.env`:
```bash
cp client/.env.example client/.env
```
Key variables:
- `VITE_API_URL=http://localhost:5000/api/v1`

### 3. Installation & Running

Install dependencies:
```bash
# In /server
cd server
npm install

# In /client
cd ../client
npm install
```

Run in development mode:
```bash
# Terminal 1: Server
cd server
npm run dev

# Terminal 2: Client
cd client
npm run dev
```

### 4. Database Seeding
To populate the database with curriculum, French spelling word bank, and French writing prompts:
```bash
cd server
npm run seed:curriculum
npm run seed:words
npm run seed:prompts
```

---

## Roadmap (Sprints)
- [x] **Sprint 1**: Monorepo skeleton, env validation, Mongo connection, health route, auth in MVC, client shell with AuthContext and light/dark theme.
- [x] **Sprint 2**: Curriculum models, seed script, CS endpoints and page, daily quota and day close.
- [x] **Sprint 3**: Adaptive engine (with unit tests) and mental maths drills end to end.
- [x] **Sprint 4**: French spelling track and unlock schedule middleware.
- [x] **Sprint 5**: GroqService and the two instructors (Mentor & Drill Instructor) with resilient fallbacks.
- [x] **Sprint 6**: French writing with deterministic validation + Groq grading.
- [x] **Sprint 7**: Stats, checklist tracks (bodyweight, chess, biology), polish, deployment notes.

For complete production architecture, MongoDB Atlas configuration, and hosting walkthroughs, see [DEPLOYMENT.md](DEPLOYMENT.md).

---

## Telegram Notification & Coaching Engine (v2)

Room Zero includes a dedicated personal Telegram coaching engine (`@Onwubiko_bot`) synchronized with **Body Forge**, **CS Track**, **Languages**, **Chess Lab**, **Calendar** (birthdays + Catholic liturgical observances), and your evening **Bedtime & Rosary** routine in `Africa/Porto-Novo` (`UTC+1`, no DST).

### Environment Variables (`server/.env`)
- `TELEGRAM_BOT_TOKEN`: BotFather HTTP API token (never commit `server/.env`).
- `TELEGRAM_CHAT_ID`: Your authorized Telegram numeric Chat ID (also captured automatically on `/start`).
- `DEFAULT_TZ=Africa/Porto-Novo`: Explicit IANA timezone used across all schedules and day rollovers.
- `USER_NAME=Oji Michael`: Full name used in personalized coaching greetings and sign-offs.
- `TELEGRAM_MODE=polling`: Set `polling` (or `webhook` with `TELEGRAM_WEBHOOK_SECRET` when hosted on HTTPS).
- `TELEGRAM_SCHEDULER_ENABLED=true`: Master switch (`false` during dry-runs / Phase 4 testing, `true` in live production).
- `TELEGRAM_DRY_RUN=false`: Set `true` in test suites; dry-runs never write sent rows to `TelegramDelivery`.

### Starting, Stopping & Crash/Reboot Persistence (PM2)
Use `ecosystem.config.cjs` at the repository root (single instance so polling never conflicts):
```bash
# Start & persist across restarts
npx pm2 start ecosystem.config.cjs
npx pm2 save

# Control commands
npx pm2 status
npx pm2 logs room-zero-server
npx pm2 restart room-zero-server
npx pm2 stop room-zero-server
```
On Windows, register PM2 startup (via `pm2-windows-startup` or Windows Task Scheduler running `npx pm2 resurrect` at logon/boot) so the server and Telegram scheduler survive reboots and crashes automatically. Running `TELEGRAM_SCHEDULER_ENABLED=true` without `TELEGRAM_BOT_TOKEN` or `DEFAULT_TZ` fails loudly at boot.

### Bot Commands & Inline Buttons
- `/start` — Links your Chat ID, initializes your habit warm-up anchor, and shows the command guide.
- `/today` — Live cross-app briefing (Body Forge exercises at your level, CS Track, Languages, Chess 7-day rolling window, Evening Rosary mystery, today's events).
- `/status` — Shows scheduler health (`LIVE` vs `OFF`), `lastTickAt`, Chess rolling window, `NORTH_STAR` PBs, budget (`sent/20`), and next 5 scheduled messages.
- `/done workout|cs|lang|chess` — Marks today's habit done and cancels remaining nudges for that habit today.
- `/chess [today|yesterday|YYYY-MM-DD|status]` — Logs an active Chess day (supports up to 48h backfill) or prints the 7-day board strip.
- `/pb pushups <reps> [sec] [rounds] [restSec]` — Logs a `NORTH_STAR` push-up benchmark/set and detects `PACE` and `ENDURANCE` milestones.
- `/birthday add <Name> <MM-DD>` — Saves a recurring yearly birthday alert (`19:00` day before + `06:35` morning-of; handles `02-29` on `02-28` in non-leap years).
- `/pause [hours]` / `/resume` — Temporarily pauses workout & push-up challenges during illness/recovery without suppressing Prayer, Calendar, CS, or Languages.
- `/test <TYPE>` — Renders any template type immediately using your real DB state.
- Inline buttons on alerts: `✅ Done`, `⏰ Snooze 1h`, `⏭️ Skip`, benchmark `✅ Ready` / `⏸️ Not today`.

### Configuration Rules (`server/src/config/telegramCoaching.config.js`)
- **Daily Schedule & Safeguards:** `QUIET_HOURS` `23:00–06:00`, `DAILY_BUDGET` `20` scheduled messages/day, `GRACE_WINDOW_MINUTES` `180` (3h catch-up tagged `(late)`), `VARIANT_NO_REPEAT_DAYS` `14`, and single-instance atomic MongoDB lock (`TelegramBotState`).
- **`NORTH_STAR` Standard:** `10` rounds × `100` full-ROM push-ups completed within `60s` per round, with `60s ± 15s` rest between rounds (`1,000` reps in ~19 minutes). `PACE (X/100 in ≤60s)` and `ENDURANCE (X/10 rounds)` are tracked separately; Endurance stays locked until `PACE = 100/100`.
- **Rolling 7-Day Chess Rule:** Evaluates distinct active local calendar dates in `[today - 6 .. today]` (`>= 5` distinct days = `COMPLIANT`, silent). Multiple games in one day count once; no Monday reset; Day 1 warm-up credits days prior to `coaching.enabledAt`.

### Adding Message Variants & Running Diagnostics
- Add new variant functions (recommended ≥ 8 per key) inside `MESSAGE_VARIANT_BANK` in `server/src/services/telegramCoachingCatalogue.service.js`.
- Run automated tests safely (no Telegram messages sent):
  ```powershell
  $env:TELEGRAM_DRY_RUN='true'; node --test server/test/telegramCoachingEngine.test.js
  ```
- Inspect your next 7 days locally without sending:
  ```bash
  npm --prefix server run telegram:dry-run
  ```
- Inspect 48-hour delivery, latency (`sentAt - scheduledFor`), and duplicate (`0`) soak telemetry:
  ```bash
  npm --prefix server run telegram:soak
  ```

### Troubleshooting
- **`401 Unauthorized`:** Check `TELEGRAM_BOT_TOKEN` in `server/.env`.
- **`400 chat not found` / `403 bot blocked`:** Open Telegram, search `@Onwubiko_bot`, press **Start** (unblock if paused), and send `/start`.
- **`409 Conflict` on `getUpdates`:** Ensure only **one** server process is running `polling` at a time (`instances: 1` in `ecosystem.config.cjs`).
- **Missing scheduled alerts:** Run `/status` to check `pausedUntil`, `mutedUntil`, `quietHours` (`23:00–06:00`), or whether the habit is already marked done for today.

---

## Telegram Finance Privacy (Treasury)

Treasury includes **Mask Mode** (`TELEGRAM_MASK_DEFAULT=true`) so financial figures stay hidden when messages sit in Telegram notifications or cloud history.

### What Mask Mode Hides vs. Shows
- **Hides:** Every Naira/XOF figure is replaced with a fixed-width `••••` placeholder (same width regardless of digit count).
- **Still shows:** Category names, entry counts, dates, and whether a line is Expense, Income, Investment, or Savings.

### Commands & Controls
- `/finance`: Shows today and this month's summary (`••••` when Mask Mode is ON) with a **Reveal** inline button.
- **Reveal button** / `/finance show`: Edits the message in place to show exact numbers with a **Hide now** button, then automatically re-masks back to `••••` after `REVEAL_SECONDS` (default `60` seconds). Active reveals are stored in MongoDB and swept on server startup so a restart never leaves numbers exposed.
- `/finance hide`: Immediately re-masks every active revealed Treasury message.
- `/mask on` | `/mask off` | `/mask status`: Turns Mask Mode ON or OFF permanently until changed, or checks the current setting. (`/finance mask on|off|status` also works.)
- **Logging via Telegram:** `/finance bought data 2000`, `/finance freelance 150k`, or `/finance tbill 50000` uses the exact same smart parser as Room Zero Quick Log. Ambiguous entries present top 3 buttons and remember your choice for next time.

### Important Security Note
- **Standard Telegram bot chats are cloud chats, not end-to-end encrypted.** Never treat Telegram itself as a private vault.
- **Phone lock screen tips:** Turn off lock-screen notification previews for Telegram (`Settings -> Notifications -> Lock Screen -> Show Previews: When Unlocked or Never`) and inside Telegram (`Settings -> Notifications and Sounds -> Message Preview OFF`) so strangers cannot read unmasked figures or revealed flashes.
