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
