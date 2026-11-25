# Chess Lab Comprehensive Audit & Architecture Redesign (CH-0)
**System**: Room Zero (MERN, MVC, Groq Llama-3.3-70b / GPT-OSS-120b, Stockfish 16 Web Worker)  
**Role**: Principal Engineer & Chess Software Architect  
**Status**: CH-0 Audit Complete — Awaiting Approval Before CH-1 Implementation  
**Audit Date**: November 9, 2026  
**Primary Databases & Services Verified**: MongoDB Atlas (`roomzero`), Express API (Port 5000), Vite React Client (Port 5174), Stockfish Web Worker (`/stockfish/stockfish.js`)

---

## 1. Executive Summary & Audit Scope

This document represents the full architectural audit of the Room Zero **Chess Lab** (`/chess`). The audit evaluated the codebase against primary sources:
1. **FIDE Handbook & Chess.com Rating System**: Glicko-1 implementation with initial rating deviations, provisional volatility, and elimination of artificial rating clamping.
2. **Official Stockfish UCI Protocol & Calibration**: UCI parameters (`Skill Level`, `UCI_LimitStrength`, `UCI_Elo`), search depth bounds, error injection rates, and node ceilings calibrated against Elo standards.
3. **Chess.com CAPS2 & Lichess Move Classification Standards**: Win-percentage transformation curves $W = \frac{1}{1 + 10^{-cp / 400}}$, strict mutual exclusivity between "Best" (engine choice) and non-best moves, and avoidance of zero-drop accuracy artifacts.
4. **Room Zero Architectural Invariants**: MVC separation, single source of truth, zero hardcoded demo data, deterministic engines deciding facts (Groq only explaining verified facts via zod-validated JSON), engines running exclusively in Web Workers, and unified design token integration.

All 16 reported defects (D1–D16) along with multiple newly discovered architectural flaws were reproduced, traced to their exact file and line numbers, and analyzed to design a unified, consistent target system.

---

## 2. Complete Inventory of Chess Assets

### 2.1 Backend (Server)

| Component / File | Role / Responsibility | Key Functions & Schema Objects |
| :--- | :--- | :--- |
| [`server/src/models/ChessProfile.js`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/models/ChessProfile.js) | Mongoose Model for Trainee Chess Profile | Schemas: `categoryRatingSchema` (bullet, blitz, rapid), `puzzleRating`, `bestPuzzleRating`, `puzzlesSolved`, `leaks`, `completedLessons`, `engineLevel`, `savedManualStrength`, `adaptiveMode`. **Defect**: hardcoded `min: 400`. |
| [`server/src/models/ChessGame.js`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/models/ChessGame.js) | Mongoose Model for Saved Match Records | Records: PGN, FEN, moves (SAN, coordinates, clocks), result, outcomeReason, opponentElo, category, eloBefore, eloAfter, eloChange, analysis object (accuracies, move classifications, leaks). |
| [`server/src/models/ChessPuzzle.js`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/models/ChessPuzzle.js) | Mongoose Model for Tactics Seed Bank | Fields: `puzzleId`, `fen`, `solutionMoves` (UCI), `rating`, `themes` (fork, pin, mate, hangingPiece, etc.), `ratingDeviation`. |
| [`server/src/models/ChessPuzzleAttempt.js`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/models/ChessPuzzleAttempt.js) | Mongoose Model for Spaced Repetition Attempts | Tracks: `userId`, `puzzleId`, `solved`, `timeSpentMs`, `hintsUsed`, `userRatingBefore`, `userRatingAfter`, `interval`, `repetition`, `efactor`. |
| [`server/src/services/chess.service.js`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/services/chess.service.js) | Game & Rating Engine Service | `computeGlicko()`, `recordGame()`, `getOrCreateProfile()`, `getChessStats()`, `categorizeTimeControl()`. **Defects**: `min: 400` clamp in `computeGlicko` and `getOrCreateProfile`; `getChessStats` omits `puzzleRating`, `bestPuzzleRating`, and `puzzlesSolved`. |
| [`server/src/services/chessAnalysis.service.js`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/services/chessAnalysis.service.js) | Post-Match Analysis & Move Classification | `analyzeGame()`, `classifyMove()`, `computeAccuracy()`, `detectLeakTag()`, `explainMistakeWithAI()`. **Defects**: `classifyMove` returns `'best'` for non-engine moves if `cpl <= 15`; `detectLeakTag` false-positives any piece move losing 120cp as a fork/pin. |
| [`server/src/services/chessLearn.service.js`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/services/chessLearn.service.js) | Curriculum & Puzzle Trainer Service | `getCurriculumLessons()`, `recordLessonCompletion()`, `getNextAdaptivePuzzle()`, `submitPuzzleAttempt()`, `calculatePuzzleEloChange()`. **Defect**: 400 clamp in puzzle elo calculation. |
| [`server/src/services/chessStyle.service.js`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/services/chessStyle.service.js) | Tactical Style, Archetypes & Coaching | `getTraineeChessStyle()`, `generateDeterministicCommentary()`. **Defects**: Combines White and Black captures to compute trade score; counts short blunder losses as high aggression; hardcoded insults and unrealistic promises. |
| [`server/src/controllers/chess.controller.js`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/controllers/chess.controller.js) | HTTP API Request Handlers | `getProfile`, `recordGame`, `getGame`, `getGames`, `analyzeGame`, `getLessons`, `completeLesson`, `getNextPuzzle`, `submitPuzzleAttempt`, `getStyle`, `getLeaks`. |
| [`server/src/routes/chess.routes.js`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/routes/chess.routes.js) | Express Router Definition | Mounts `/api/v1/chess/*` with `requireAuth` middleware. |
| [`server/src/config/chessLessons.js`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/config/chessLessons.js) | Static Curriculum Definitions | 42 structured lessons divided into 7 modules with interactive FENs, target moves, and knowledge quizzes. |
| [`server/src/seeds/seedPuzzles.js`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/seeds/seedPuzzles.js) | Tactics Puzzle Seed Bank | High-quality curated Lichess puzzles with ratings from 400 to 2200 covering all standard tactical motifs. |

### 2.2 Frontend (Client)

| Component / File | Role / Responsibility | Key State & Interactions |
| :--- | :--- | :--- |
| [`client/src/pages/ChessPage.jsx`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/pages/ChessPage.jsx) | Master Chess Lab Container Page | Manages active view (`game`, `puzzles`, `learn`, `style`, `history`, `leaks`, `profile`), live game loop against Stockfish, clock timers, pre-game preview board, game settings modal. **Defects**: Stale pre-game board FEN, uncalibrated engine slider, exposed debug strings, dev promotion sandbox in production, `adaptiveMode` default true. |
| [`client/src/hooks/useStockfish.js`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/hooks/useStockfish.js) | React Hook encapsulating Web Worker | Instantiates Web Worker `/stockfish/stockfish.js`, manages UCI commands (`uci`, `isready`, `ucinewgame`, `position`, `go`), emits bestmove and evaluation telemetry. |
| [`client/src/config/chessEngineConfig.js`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/config/chessEngineConfig.js) | Stockfish UCI Option Mapping (Levels 1–20) | Maps levels 1–20 to Skill Level, depth caps, move-time limits, and blunder probabilities. **Defect**: Uncalibrated Elo approximations (Level 1 tagged 400 without empirical calibration). |
| [`client/src/components/ChessGameReview.jsx`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/components/ChessGameReview.jsx) | Interactive Post-Game Review Board & Coach | Interactive move list with evaluation bar, accuracy summary cards, best move suggestions, Groq coach debrief. **Defect**: Renders "BEST c3" simultaneously with "Engine Best: a3". |
| [`client/src/components/ChessPuzzleTrainer.jsx`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/components/ChessPuzzleTrainer.jsx) | Tactics Practice Interface | Interactive board playing puzzle lines with immediate move validation. **Defects**: Labels puzzle difficulty as "Puzzle Elo: 550" (confusing user rating); lacks Hint, Skip, Solution, Streak, and User Rating change controls on primary viewport. |
| [`client/src/components/ChessLessonPlayer.jsx`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/components/ChessLessonPlayer.jsx) | Interactive Curriculum Lesson Player | Module sidebar, lesson theory card, interactive practice board, master quiz. **Defect**: Lacks integration with user's detected game leaks and puzzle motifs. |
| [`client/src/components/ChessStyleViewer.jsx`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/components/ChessStyleViewer.jsx) | Style & Tactical Diagnostics Viewer | Radar/tendency bars, opening repertoire win-rates, top leaks, Mentor and Drill Instructor commentary. **Defect**: Displays conflicting style classifications and uncalibrated aggression scores. |
| [`client/src/services/chessAnalyzer.js`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/services/chessAnalyzer.js) | Client-Side Engine Analysis Engine | Spawns background worker to evaluate every position of a completed match at depth 14 and sends payload to `/analyze`. **Defects**: Evaluates `fenBefore` instead of `fenAfter`; assumes UCI score is always White's perspective without flipping when Black to move; misses terminal checkmate evaluation. |

### 2.3 Cross-Module Integrations

| File | Cross-Module Integration Contract | Observed Defect / Discrepancy |
| :--- | :--- | :--- |
| [`server/src/services/stats.service.js`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/services/stats.service.js) | Aggregates all Room Zero metrics for `/stats` | Constructs `safeChessAnalytics` from `ChessProfile` and `ChessGame`. Maps `profile.bestRating` to Stats Peak. |
| [`client/src/pages/StatsPage.jsx`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/pages/StatsPage.jsx) | Displays Chess Lab card on Global Stats page | Displays Current Elo (`rating`), Peak Elo (`bestRating`), Games Played, Win Rate, and Habit Discipline. |
| [`client/src/pages/DashboardPage.jsx`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/pages/DashboardPage.jsx) | Daily Mission checklist | Displays "Chess Lab (Tactics / Chess)" habit card. Links to `/chess`. Auto-completes when `checklist.chess === true`. |
| [`server/src/config/modules.js`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/config/modules.js) | Module & Reset Registry | Registers `chess` module: models (`ChessGame`, `ChessProfile`, `ChessPuzzleAttempt`), reset action clearing all collections and resetting `checklist.chess`. |

---

## 3. End-to-End Data Flow Diagrams

### 3.1 Live Game Lifecycle & Rating Updates
```mermaid
sequenceDiagram
    autonumber
    actor Player as Trainee (Client)
    participant CP as ChessPage.jsx
    participant SF as Stockfish Worker
    participant API as /api/v1/chess/game
    participant DB as MongoDB (ChessProfile & ChessGame)
    participant Day as DayLog (Habits)

    Player->>CP: Select Time Control (e.g. 10+0 Rapid) & Engine Level (Fixed)
    Player->>CP: Click "Start Crucible Match"
    CP->>SF: position startpos / go (if Player is Black)
    loop Move Exchange
        Player->>CP: Make move on board
        CP->>CP: Validate move via chess.js
        CP->>SF: position fen <fen> / go depth & movetime
        SF-->>CP: bestmove <uci>
        CP->>CP: Apply engine move to board
    end
    Player->>CP: Resign, Checkmate, or Draw
    CP->>API: POST /api/v1/chess/game { pgn, fen, moves, result, timeControl, opponentElo }
    API->>DB: Fetch ChessProfile
    API->>API: computeGlicko(userRating, userRd, opponentElo, score)
    Note over API: Glicko updates category (bullet/blitz/rapid)<br/>NO artificial 400 floor clamping!
    API->>DB: Save ChessGame record
    API->>DB: Update ChessProfile (rating, rd, categoryData, bestRating, wins/losses)
    API->>Day: Set checklist.chess = true (DayLog for Africa/Lagos)
    API-->>CP: Return { gameId, eloChange, eloBefore, eloAfter, newRating, category }
    CP->>CP: Toast rating change, update lastSavedGame, re-fetch profile
```

### 3.2 Game Analysis & Accuracy Evaluation Pipeline
```mermaid
sequenceDiagram
    autonumber
    actor Player as Trainee
    participant CR as ChessGameReview.jsx
    participant CA as chessAnalyzer.js (Client Worker)
    participant API as /api/v1/chess/games/:id/analyze
    participant Groq as Groq AI Service (Llama-3.3-70b)
    participant DB as MongoDB (ChessGame)

    Player->>CR: Click "Review Match"
    CR->>CA: analyzeFullGame({ gameId, moves, depth: 14 })
    loop Every Half-Move (0 to N)
        CA->>CA: Get FEN after move (fenAfter)
        CA->>CA: Evaluate with Stockfish Worker
        CA->>CA: Normalize score to White perspective (-score if Black to move)
        CA->>CA: Record { san, evalWhite, bestMoveSan, pv }
    end
    CA->>API: POST /chess/games/:id/analyze { evaluations, depth }
    API->>API: Compute win probabilities W = 1 / (1 + 10^(-cp/400))
    API->>API: Classify moves (Best ONLY if engine move; else Excellent/Good/Inacc/Mistake/Blunder)
    API->>API: Calculate CAPS2 accuracy per side
    API->>API: Detect tactical leak tags (using board geometry, not just piece type)
    opt Blunders & Critical Mistakes (Max 3)
        API->>Groq: Request JSON explanation with validated legal moves
        Groq-->>API: Return structured debrief { explanation, idea, mentor, drill }
    end
    API->>DB: Update ChessGame with analysis, accuracies, classifications
    API-->>CR: Return complete analyzed game
    CR->>Player: Render accuracy cards, move badges, eval bar, and coach insights
```

### 3.3 Tactics Puzzle Trainer & Spaced Repetition Flow
```mermaid
sequenceDiagram
    autonumber
    actor Player as Trainee
    participant PT as ChessPuzzleTrainer.jsx
    participant API as /api/v1/chess/puzzles
    participant DB as MongoDB (ChessPuzzle & Attempt)

    Player->>PT: Open Puzzles Tab
    PT->>API: GET /chess/puzzles/next?exclude=<recentIds>
    API->>DB: Find puzzle near user's puzzleRating ($gte / $lte)
    API-->>PT: Return { puzzleId, fen, rating, themes, userPuzzleRating, currentStreak }
    PT->>PT: Display board, user's puzzle rating, streak, Hint button, Skip button
    Player->>PT: Drag piece to make tactical move
    alt Move is Solution Move
        PT->>PT: Animate opponent response if multi-step line
        PT->>API: POST /chess/puzzles/attempt { puzzleId, solved: true, timeSpentMs, hintsUsed }
        API->>DB: Compute Elo update & SM-2 interval
        API-->>PT: Return { newPuzzleRating, ratingChange, streak }
        PT->>Player: Show solve celebration with user rating change
    else Move is Incorrect
        PT->>PT: Mark state as failed
        PT->>API: POST /chess/puzzles/attempt { puzzleId, solved: false, timeSpentMs }
        API->>DB: Compute negative Elo delta & reset SM-2 interval
        API-->>PT: Return { newPuzzleRating, ratingChange }
        PT->>Player: Enable Retry and Reveal Solution buttons
    end
```

---

## 4. Comprehensive Consistency Matrix

This matrix documents the single source of truth for every metric across the system, contrasting current state bugs with target invariant rules.

| Metric | MongoDB Field / Source of Truth | Current API Endpoint | Client Chess Tabs Display | Dashboard (`/`) Display | Stats Page (`/stats`) Display | Observed Inconsistency / Bug | Target Invariant Rule |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Rapid Rating** | `ChessProfile.rapid.rating` | `/chess/profile` (`rapid.rating`) | Play: `400?`<br/>Profile: `400` | N/A | Stats: `400` | Ratings clamped to 400 after 11 losses; `?` shown when RD > 110. | True Glicko-1 calculation; no artificial floor (ratings can drop to 100). |
| **Blitz Rating** | `ChessProfile.blitz.rating` | `/chess/profile` (`blitz.rating`) | Play: `400?`<br/>Profile: `400` | N/A | N/A | Separate category exists but unplayed games stay default. | Display only when established; clear category indicator. |
| **Bullet Rating** | `ChessProfile.bullet.rating` | `/chess/profile` (`bullet.rating`) | Play: `400?`<br/>Profile: `400` | N/A | N/A | Identical default values. | Separate category, provisional indicator until 10 games. |
| **Peak Game Elo** | `ChessProfile.bestRating` | `/chess/profile` (`bestRating`) | Profile: `Peak game 1200` | N/A | Stats: `Peak: 1200` | Old 1200 seed remained in `bestRating` while rating was clamped to 400. | Calculated dynamically from highest `rating` achieved in game history; never exceeds max recorded elo. |
| **Tactics Rating** | `ChessProfile.puzzleRating` | `/chess/profile` (Omitted!) | Puzzles: `Puzzle Elo: 550`<br/>Profile: `Tactics rating 400` | N/A | N/A | Puzzles tab displays puzzle's difficulty; Profile displays default 400 because API omits field. | Both screens display `ChessProfile.puzzleRating`. Puzzles tab labels puzzle difficulty as "Difficulty: X". |
| **Peak Tactics** | `ChessProfile.bestPuzzleRating`| `/chess/profile` (Omitted!) | Profile: `Peak tactics 400` | N/A | N/A | Omitted in `getChessStats` API response; defaults to 400 on client. | API returns `bestPuzzleRating`; synced across all views. |
| **Puzzles Solved** | `ChessProfile.puzzlesSolved` | `/chess/profile` (Omitted!) | Profile: `Puzzles solved 0` | N/A | N/A | DB has 7 solved puzzles, but API omits field, so client renders 0. | Single counter on `ChessProfile.puzzlesSolved`, returned in all profile responses. |
| **Games Played** | `ChessProfile.gamesPlayed` | `/chess/profile` (`gamesPlayed`) | Profile: `14`<br/>History: 14 rows | N/A | Stats: `14` | Matches, but unrated games were counted in rating calculation. | Distinguish rated vs unrated games clearly. |
| **Wins / Losses / Draws** | `ChessProfile.wins/losses/draws`| `/chess/profile` | Profile: `W:1 L:11 D:2` | N/A | Stats: `W:1 L:11 D:2` | Stats match DB, but rating change was clamped to 0 on losses. | Elo drops according to Glicko formula on every loss. |
| **Win Rate %** | Derived: `wins / gamesPlayed * 100` | `/chess/profile` (`winRate`) | Profile: `7%` | N/A | Stats: `7%` | Consistent, but derived from clamped games. | Standard calculation; rounded integer. |
| **Win Streak** | `ChessProfile.currentStreak` | `/chess/profile` (`currentStreak`)| Profile: `0` | N/A | Stats: `Streak: 0 Wins` | Puzzles tab does not show puzzle streak; profile only tracks game streak. | Show game streak in game profile; show puzzle streak in tactics trainer. |
| **Lessons Mastered**| `ChessProfile.completedLessons` | `/chess/lessons` | Learn: `0 / 42 Mastered` | N/A | N/A | Completion does not require interactive quiz pass; disconnected from leaks. | Mastery requires completing move challenges + passing quiz without hints. |
| **Tactical Leaks** | `ChessProfile.leaks` | `/chess/leaks` | Your Leaks: `9 Missed Forks` | N/A | N/A | Egregious false positives: any piece move losing 120cp tagged as fork/pin. | Leak detector uses actual board ray-tracing and geometric alignment checks. |
| **Habit Discipline**| `DayLog.checklist.chess` | `/dashboard/today` | N/A | Dashboard: Checked | Stats: `100%` | Auto-completes on game finish or lesson finish. | Maintained; robust date-boundary handling in `Africa/Lagos`. |

---

## 5. Defect Register: Deep Root Cause Analysis for D1–D16 + New Discoveries

### Defect D1: Profile displays "Puzzles solved 0" and "Peak game 1200" despite solving puzzles and having a 1-11-2 record
- **Symptoms**: Profile tab shows "Puzzles solved: 0" and "Peak game: 1200". User solved 7 puzzles and has a 1-11-2 game record starting at 400.
- **Root Cause**:
  1. *Puzzles solved*: In [`server/src/services/chess.service.js:377-396`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/services/chess.service.js#L377-L396), `getChessStats()` constructs the response object explicitly and completely omits `puzzleRating`, `bestPuzzleRating`, and `puzzlesSolved`. The client [`client/src/pages/ChessPage.jsx:1893`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/pages/ChessPage.jsx#L1893) reads `profile?.profile?.puzzlesSolved` which is `undefined`, triggering the fallback `{puzzlesSolved || 0}`.
  2. *Peak game 1200*: In earlier iterations of the system, initial Elo was set to 1200. In [`server/src/scripts/check_chess_db.js`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/scripts/check_chess_db.js), inspect showed that user `ojio.michael0304@gmail.com` had 9 older games from when starting rating was 1200, storing `bestRating: 1200`. When WP-R3 introduced the 400 floor, it clamped `rating` to 400 without reconciling legacy `bestRating`.
- **Source Files & Lines**:
  - [`server/src/services/chess.service.js:377-396`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/services/chess.service.js#L377-L396) (omits puzzle fields in profile payload)
  - [`server/src/models/ChessProfile.js:67`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/models/ChessProfile.js#L67) (`bestRating` uncalibrated default / migration leak)
- **Architectural Fix**: Include `puzzleRating`, `bestPuzzleRating`, and `puzzlesSolved` in `getChessStats`. Calculate `bestRating` dynamically from the maximum `userEloAfter` across the player's saved rated games in `ChessGame`, or clamp `bestRating = Math.max(...ratedGameRatings, currentRating)`.

---

### Defect D2: Puzzles tab shows "Puzzle Elo: 1500" while Profile shows "Tactics rating 400"
- **Symptoms**: Two completely contradictory puzzle ratings on the same app.
- **Root Cause**:
  1. In [`client/src/components/ChessPuzzleTrainer.jsx:831`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/components/ChessPuzzleTrainer.jsx#L831), the header card renders:
     `<span className="text-amber-500 font-bold">Puzzle Elo: {puzzle.rating}</span>`.
     `puzzle.rating` is the DIFFICULTY of the selected puzzle from Lichess (e.g. 1500), but the UI labels it "Puzzle Elo", misleading the player into thinking it is their personal puzzle rating!
  2. The player's personal tactical rating (`userPuzzleRating`) is never displayed in the tactics trainer header.
  3. The Profile tab fell back to 400 because `puzzleRating` was omitted from `getChessStats()`.
- **Source Files & Lines**:
  - [`client/src/components/ChessPuzzleTrainer.jsx:830-833`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/components/ChessPuzzleTrainer.jsx#L830-L833)
  - [`server/src/services/chess.service.js:377`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/services/chess.service.js#L377)
- **Architectural Fix**: In `ChessPuzzleTrainer.jsx`, show two distinct badges:
  - Trainee Tactics Rating: `Your Rating: {profile.puzzleRating} ({streak}🔥)`
  - Puzzle Difficulty: `Puzzle Level: {puzzle.rating}`

---

### Defect D3: Rating clamped at artificial 400 floor after 1 win and 11 losses
- **Symptoms**: After 14 games (1 win, 11 losses, 2 draws), rating sits at exactly 400. The Drill Instructor warns about being "pinned to the 400 floor".
- **Root Cause**:
  1. In [`server/src/services/chess.service.js:35`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/services/chess.service.js#L35):
     `newRating = Math.max(400, Math.min(3200, newRating));`
  2. In [`server/src/services/chess.service.js:118-121`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/services/chess.service.js#L118-L121):
     `if (profile.rating < 400) { profile.rating = 400; modified = true; }`
  3. In [`server/src/models/ChessProfile.js:5, 42`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/models/ChessProfile.js#L5):
     `rating: { type: Number, default: 400, min: 400, max: 3200 }`
  4. In [`server/src/services/chessLearn.service.js:96`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/services/chessLearn.service.js#L96):
     `return Math.max(400, userRating + change);`
  Every single loss that would push the rating below 400 is hard-clamped to 400, yielding `eloChange: 0` and trapping the player at 400 regardless of performance. Chess.com ratings have a minimum floor of 100, allowing beginner progression and honest differentiation.
- **Source Files & Lines**:
  - [`server/src/services/chess.service.js:35, 118`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/services/chess.service.js#L35)
  - [`server/src/models/ChessProfile.js:5, 42`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/models/ChessProfile.js#L5)
  - [`server/src/services/chessLearn.service.js:96`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/services/chessLearn.service.js#L96)
- **Architectural Fix**: Lower the mathematical and schema floor from 400 to 100 (Chess.com standard). Allow honest Glicko-1 delta computation below 400.

---

### Defect D4: Engine mode "ADAPTIVE" and checkbox ticked by default
- **Symptoms**: Play tab loads with "Adaptive mode" enabled, overriding the steady engine strength requirement.
- **Root Cause**:
  In [`client/src/pages/ChessPage.jsx:188-191`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/pages/ChessPage.jsx#L188-L191):
  ```javascript
  const [adaptiveMode, setAdaptiveMode] = useState(() => {
    const saved = localStorage.getItem('room_zero_chess_adaptive_mode');
    return saved !== null ? saved === 'true' : true;
  });
  ```
  When `localStorage` is empty (new session or default state), `saved === null`, which evaluates to `true`!
- **Source Files & Lines**:
  - [`client/src/pages/ChessPage.jsx:188-191`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/pages/ChessPage.jsx#L188-L191)
- **Architectural Fix**: Default `adaptiveMode` strictly to `false`:
  `return saved !== null ? saved === 'true' : false;`. Fixed strength is always the default.

---

### Defect D5: Uncalibrated bot strengths & exposed debug line
- **Symptoms**: Settings panel exposes internal engine debug string (`"Skill Level: 0, UCI_LimitStrength: false, depthCap: 1, blunderRate: 35%"`). Nothing proves Level 1 is ~400 Elo.
- **Root Cause**:
  1. In [`client/src/pages/ChessPage.jsx:1472-1474`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/pages/ChessPage.jsx#L1472-L1474), the engine debug line is rendered directly in the production match configuration panel.
  2. In [`client/src/config/chessEngineConfig.js:12-32`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/config/chessEngineConfig.js#L12-L32), levels 1–20 use arbitrary synthetic combinations of `Skill Level`, `depthCap`, and random blunders without empirical validation or calibration against standard benchmark bot curves.
- **Source Files & Lines**:
  - [`client/src/pages/ChessPage.jsx:1472-1474`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/pages/ChessPage.jsx#L1472-L1474)
  - [`client/src/config/chessEngineConfig.js:12-32`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/config/chessEngineConfig.js#L12-L32)
- **Architectural Fix**:
  1. Remove the debug box from normal production view.
  2. Calibrate levels 1–20 using official Stockfish UCI parameters:
     - For levels where `UCI_LimitStrength` is supported by Stockfish: enable `UCI_LimitStrength = true` and `UCI_Elo = targetElo`.
     - For lower sub-1350 ratings where Stockfish's built-in UCI_Elo bottoms out (1320 Elo): use calibrated `Skill Level` (0 to 6), bounded depth (1 to 5), and search node limits.

---

### Defect D6: "Rotate board every move (pass-and-play)" ticked during engine play; Takebacks enabled in rated games
- **Symptoms**: The board flips after every move when playing Stockfish; Takebacks can be used during rated games to manipulate rating.
- **Root Cause**:
  1. In [`client/src/pages/ChessPage.jsx:285-288, 1495-1502`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/pages/ChessPage.jsx#L285), `rotateEveryMove` is enabled globally and offered in single-player engine matches.
  2. In [`client/src/pages/ChessPage.jsx:172, 1504-1511`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/pages/ChessPage.jsx#L172), `takebackEnabled` defaults to `true` and has no condition on whether the match is rated (`timeControl !== 'unlimited'`). In rated games, takebacks violate rating integrity.
- **Source Files & Lines**:
  - [`client/src/pages/ChessPage.jsx:172, 285, 1495-1511`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/pages/ChessPage.jsx#L172)
- **Architectural Fix**:
  - Hide "Rotate board every move" when playing against the engine; restrict it to local two-player / hotseat mode.
  - Automatically disable and lock "Allow takebacks" to `false` whenever a match is rated. Allow takebacks only in unrated / practice games.

---

### Defect D7: "Promotion Sandbox (DEV)" panel visible in normal UI
- **Symptoms**: A yellow bordered "Promotion Sandbox (DEV)" box is displayed prominently on the pre-game setup screen and during active play.
- **Root Cause**:
  In [`client/src/pages/ChessPage.jsx:1153, 1375`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/pages/ChessPage.jsx#L1153):
  `{import.meta.env.DEV && (...)}`
  In Vite development mode, `import.meta.env.DEV` is unconditionally `true`, displaying internal test buttons directly to users.
- **Source Files & Lines**:
  - [`client/src/pages/ChessPage.jsx:1153, 1375`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/pages/ChessPage.jsx#L1153)
- **Architectural Fix**: Remove the sandbox from the UI, or gate behind an explicit dev debug toggle in settings (`localStorage.getItem('room_zero_dev_sandbox') === 'true'`).

---

### Defect D8: Pre-game board preview shows mid-game position instead of starting position
- **Symptoms**: After navigating back to setup from an abandoned or finished game, the preview board shows a mid-game position (e.g. white pawn on e4, black pawn on d6).
- **Root Cause**:
  In [`client/src/pages/ChessPage.jsx:1052, 1270, 1359`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/pages/ChessPage.jsx#L1052):
  ```jsx
  <button onClick={() => setGameStatus('idle')}>Setup</button>
  ...
  <Chessboard id="preview-board" position={fen} ... />
  ```
  Clicking "Setup" updates `gameStatus` to `'idle'`, but DOES NOT reset `chess.reset()` or `setFen(chess.fen())`. The component's `fen` state retains the last board position from the completed game!
- **Source Files & Lines**:
  - [`client/src/pages/ChessPage.jsx:1052, 1270, 1359`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/pages/ChessPage.jsx#L1052)
- **Architectural Fix**: Introduce a dedicated `resetToSetup()` function that resets the chess instance, clears moves/highlights, and sets `fen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'`. Preview board should always display standard initial position unless inspecting an active game.

---

### Defect D9: Rating strip shows "Bullet: 400? Blitz: 400? Rapid: 400?" with identical values
- **Symptoms**: Rating strip displays identical 400? values across all three time classes after 14 games.
- **Root Cause**:
  1. The question mark `?` indicates a provisional rating (`rd > 110`).
  2. All games played by the user were Rapid (10+0), so Bullet and Blitz were never touched and remained at default `400 / 350 RD`.
  3. Rapid rating remained 400 because all 11 losses were clamped by the 400 floor bug (Defect D3).
- **Source Files & Lines**:
  - [`client/src/pages/ChessPage.jsx:1516-1529`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/pages/ChessPage.jsx#L1516-L1529)
  - [`server/src/services/chess.service.js:35`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/services/chess.service.js#L35)
- **Architectural Fix**: Fixing the rating clamp (D3) ensures Rapid rating updates dynamically. For unplayed time classes, display an unrated or dashes indicator (`—`) rather than displaying a misleading `400?`.

---

### Defect D10: Game analysis move card shows "BEST c3" and right under it "Engine Best: a3"
- **Symptoms**: Contradictory classification where a card is marked "BEST" while engine recommendation says another move was best.
- **Root Cause**:
  In [`server/src/services/chessAnalysis.service.js:68`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/services/chessAnalysis.service.js#L68):
  ```javascript
  export function classifyMove(cpl, winProbDelta = 0, isEngineBest = false) {
    if (isEngineBest || cpl <= CLASSIFICATION_THRESHOLDS.BEST_CPL) {
      return 'best';
    }
  ```
  `CLASSIFICATION_THRESHOLDS.BEST_CPL` is 15. If the engine's best move was `a3` (0 cpl loss) and the player played `c3` with 10 cpl loss:
  `cpl <= 15` evaluates to `true`, so `classifyMove` returns `'best'`.
  Then in [`client/src/components/ChessGameReview.jsx:274-279`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/components/ChessGameReview.jsx#L274-L279):
  Because `bestMoveSan !== san`, it renders the recommendation box: "Engine Best: a3"!
- **Source Files & Lines**:
  - [`server/src/services/chessAnalysis.service.js:68`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/services/chessAnalysis.service.js#L68)
  - [`client/src/components/ChessGameReview.jsx:274`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/components/ChessGameReview.jsx#L274)
- **Architectural Fix**: Follow Chess.com and Lichess strict definitions:
  - **Best**: ONLY when `isEngineBest === true` (or tied with top engine evaluation).
  - **Excellent**: When not the engine's best move, but `cpl <= 20`.
  - **Good**: `20 < cpl <= 50`.
  - **Inaccuracy**: `50 < cpl <= 150`.
  - **Mistake**: `150 < cpl <= 300`.
  - **Blunder**: `cpl > 300` or win-probability loss $\ge 20\%$.

---

### Defect D11: 98% accuracy for mated engine side & eval 0.0
- **Symptoms**: In a game won by checkmate, analysis shows "Your accuracy (White) 98%" and "Engine accuracy (Black) 98%" with "Current eval 0.0".
- **Root Cause**:
  1. In [`client/src/services/chessAnalyzer.js:41-49`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/services/chessAnalyzer.js#L41-L49), the analyzer iterates over moves and evaluates `fenBefore`, NOT `fenAfter`. The final board position after checkmate is never evaluated!
  2. Stockfish outputs UCI scores from the perspective of the side to move. `chessAnalyzer.js:65` sets `evalWhite = evalResult.score` without checking `turn === 'b'`. When Black is losing, Stockfish outputs negative scores for Black, but treating it as White perspective makes it seem White is losing!
  3. In [`server/src/services/chessAnalysis.service.js:97`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/services/chessAnalysis.service.js#L97):
     `moveAcc = Math.max(0, 100 * Math.exp(-0.035 * Math.max(0, winDrop)))`.
     When evaluations fail, time out, or produce 0 centipawns, `winDrop = 0`, producing $100 \times e^0 = 100\%$ accuracy for every move!
- **Source Files & Lines**:
  - [`client/src/services/chessAnalyzer.js:41-75`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/services/chessAnalyzer.js#L41-L75)
  - [`server/src/services/chessAnalysis.service.js:89-102, 319-325`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/services/chessAnalysis.service.js#L89)
- **Architectural Fix**:
  - Evaluate both `fenBefore` and `fenAfter` (or evaluate positions after every half-move including the terminal game state).
  - Correctly invert UCI scores when Black is to move: `evalWhite = (turn === 'w' ? 1 : -1) * uciScore`.
  - Convert mate scores into large numeric bounds ($\pm 10000 - \text{mateStep}$).
  - Implement CAPS2 accuracy formula with baseline penalization for un-evaluated or blundered positions.

---

### Defect D12: Contradictory Style labels ("Tactical Attacker" + "Serial Simplifier" + "Paced & Disciplined")
- **Symptoms**: A 400-rated player with 1 win in 14 games is labeled "Tactical Attacker", "Aggression 85%", "Serial Simplifier (high trade frequency)", and "Paced & Disciplined".
- **Root Cause**:
  In [`server/src/services/chessStyle.service.js:82-143`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/services/chessStyle.service.js#L82-L143):
  1. `totalCaptures` counts BOTH White and Black moves in the game. `avgCapturesPerGame * 7` inevitably exceeds 65 in any normal game, branding every player a "Serial Simplifier".
  2. `quickDecisionsCount` checks if a game had $\le 30$ moves total. A beginner who gets checkmated quickly in 15 moves triggers this condition, inflating their `aggressionScore` to 85% and branding them a "Tactical Attacker"!
  3. `timeUseRating` checks `timeoutLosses >= 2`. Since the beginner resigned or was checkmated, they had 0 timeouts, automatically earning "Paced & Disciplined".
- **Source Files & Lines**:
  - [`server/src/services/chessStyle.service.js:82-143`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/services/chessStyle.service.js#L82-L143)
- **Architectural Fix**:
  - Analyze ONLY the player's own half-moves (filter by `move.color === playerColor`).
  - Calculate piece trades by checking whether the player initiated the exchange vs suffered a capture.
  - Require a minimum sample size ($\ge 5$ completed matches) before publishing stylistic archetypes; show "Calibrating Repertoire" when sample size is low.
  - Base time discipline on actual move clock times (`timeSpentMs` standard deviation), not just timeout counts.

---

### Defect D13: Unrealistic instructor promises & 9 false positive "Missed Forks & Pins"
- **Symptoms**: Instructors promise "climb toward class-A strength" and say player will "stay pinned to 400 floor forever". "9 mistakes under Missed Forks & Pins" detected on standard moves.
- **Root Cause**:
  1. In [`server/src/services/chessStyle.service.js:318-320`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/services/chessStyle.service.js#L318-L320), the deterministic fallback commentary contains literal hardcoded strings:
     `"climb steadily toward class-A strength"` and `"stay pinned to the 400 floor forever"`.
  2. In [`server/src/services/chessAnalysis.service.js:141-143`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/services/chessAnalysis.service.js#L141-L143):
     `if (cpl >= 120 && bestMoveSan && ['N', 'B', 'R', 'Q'].some((p) => bestMoveSan.startsWith(p))) return 'missed_fork_or_pin';`
     Any non-pawn move losing 1.2 pawns was classified as a missed fork or pin, even if no geometric alignment existed on the board!
- **Source Files & Lines**:
  - [`server/src/services/chessStyle.service.js:318-320`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/services/chessStyle.service.js#L318-L320)
  - [`server/src/services/chessAnalysis.service.js:141-143`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/services/chessAnalysis.service.js#L141-L143)
- **Architectural Fix**:
  - Rewrite coaching commentary to adhere to Room Zero principles: cite exact stored numbers, game dates, and specific positions; forbid promises and absolutes.
  - Implement true geometric leak detection: verify whether the best move simultaneously attacked 2 or more higher-value pieces (fork), pinned a piece to King/Queen, or aligned on a skewer.

---

### Defect D14: Learn tab shows 42 lessons and 0 mastered, disconnected from game leaks
- **Symptoms**: 0 / 42 Mastered with no clear criteria for mastery, and no connection between detected game leaks and curriculum recommendations.
- **Root Cause**:
  In [`server/src/services/chessLearn.service.js:62-85`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/services/chessLearn.service.js#L62-L85), completion is just a flat ID array in `ChessProfile.completedLessons`. There is no mastery score, no quiz validation gate, and no link to the player's specific leak tags.
- **Source Files & Lines**:
  - [`server/src/services/chessLearn.service.js:62-85`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/services/chessLearn.service.js#L62-L85)
  - [`client/src/components/ChessLessonPlayer.jsx:335`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/components/ChessLessonPlayer.jsx#L335)
- **Architectural Fix**:
  - Define mastery criteria: user must execute practice move correctly on first attempt and score 100% on the lesson's knowledge check.
  - Dynamically promote lessons that address the player's #1 and #2 detected leaks (e.g. if Hanging Pieces is top leak, promote "Defending Under-Protected Pieces").

---

### Defect D15: Small preview board (~420px) & excessive top whitespace
- **Symptoms**: Preview board is constrained to ~420px with excessive whitespace around it. No true fullscreen focus mode during play.
- **Root Cause**:
  In [`client/src/pages/ChessPage.jsx:1354, 1358`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/pages/ChessPage.jsx#L1354):
  `width: `${Math.min(480, boardSizePx || 440)}px``
  The pre-game board width is hard-capped to 480px, while top headers consume 180px of vertical space.
- **Source Files & Lines**:
  - [`client/src/pages/ChessPage.jsx:1354-1358`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/pages/ChessPage.jsx#L1354)
- **Architectural Fix**: Use viewport-aware CSS clamp and flex layout: expand board size dynamically to occupy up to 600px on desktop while maintaining 1:1 aspect ratio without vertical scrolling.

---

### Defect D16: Puzzles first viewport missing Hint, Skip, Solution, Streak, and Rating change controls
- **Symptoms**: While attempting a puzzle, there is no way to request a hint, skip the puzzle, view current solving streak, or reveal the solution.
- **Root Cause**:
  In [`client/src/components/ChessPuzzleTrainer.jsx:820-944`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/components/ChessPuzzleTrainer.jsx#L820-L944):
  - Hint button: Does not exist anywhere in the code.
  - Skip button: Does not exist; user must either play a move or reload.
  - Solution button: Only appears in the failure card after making an incorrect move.
  - Streak: Not rendered.
- **Source Files & Lines**:
  - [`client/src/components/ChessPuzzleTrainer.jsx:820-944`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/components/ChessPuzzleTrainer.jsx#L820-L944)
- **Architectural Fix**: Implement complete tactics toolbar:
  - **Hint**: Highlights origin piece on first click; highlights destination square on second click (-50% rating gain).
  - **Skip**: Fetches next puzzle without rating penalty.
  - **Solution**: Allows immediate surrender to reveal key line.
  - **Streak**: Live counter `🔥 {streak}` with streak milestone toasts.

---

## 6. Chess.com & Lichess Parity Checklist

| Capability | Room Zero Current State | Chess.com / Lichess Standard | Target Implementation Standard |
| :--- | :--- | :--- | :--- |
| **Rating System** | Clamped Glicko-1 with artificial 400 floor | Glicko-1 with 100 floor (Chess.com) / Glicko-2 (Lichess) | Pure Glicko-1, 100 floor, separate Bullet, Blitz, Rapid ratings. |
| **Engine Calibration** | Arbitrary Skill Level 0 + depthCap 1 + 35% random blunders | Calibrated bot tiers with measured Elo and consistent play | Stockfish `UCI_LimitStrength` + `UCI_Elo` for 1350–2000; calibrated Skill/depth for 400–1300. |
| **Move Classification** | Inconsistent: "Best" assigned when cpl $\le 15$ | Strict taxonomy: Best, Excellent, Good, Inaccuracy, Mistake, Blunder, Missed Win | Best strictly reserved for top engine move; Excellent for cpl $\le 20$; CAPS2 win probability. |
| **Game Accuracy** | Exp curve yielding 98% artifact on un-evaluated positions | CAPS2 (Computer Aggregated Precision Score) weighted curve | Full-game CAPS2 formula with terminal state evaluation and accurate Black perspective. |
| **Tactics Trainer** | Puzzle difficulty shown as user Elo; no hints or skips | Adaptive queue matched to user puzzle rating; Hint, Skip, Streak | Clear user rating vs puzzle difficulty; Hint system, Skip button, live streak. |
| **Curriculum & Mastery**| Static 42 lessons; completion = visit; disconnected | Interactive challenge validation + quiz gate; linked to leaks | 100% quiz score required for mastery; dynamic leak-to-lesson recommendations. |
| **Style & Leaks** | Misattributed trades and aggression; 9 false forks/pins | Pure player move analysis; ray-traced geometric fork/pin detection | Player-only SAN filtering, true tactical geometry verification, factual coaching debrief. |
| **Board Viewport** | 420px preview board; debug panels in view | Focus mode: board is largest square fitting viewport | Zero-scroll layout; responsive board auto-sizing; clean production UI. |

---

## 7. Target Architecture & Clean Contracts

```
[ Frontend: React / Vite ]
  │
  ├── ChessPage.jsx (Container, Tabs, Layout)
  │     ├── Match Setup & Focus Mode Board (zero scroll, calibrated levels 1-20)
  │     ├── ChessPuzzleTrainer.jsx (Hint, Skip, Solution, Streak, User Rating)
  │     ├── ChessLessonPlayer.jsx (Mastery Quiz Gate, Leak Recommendations)
  │     ├── ChessGameReview.jsx (CAPS2 Accuracy, Mutually Exclusive Best vs Excellent)
  │     └── ChessStyleViewer.jsx (Player-only metrics, Geometric Leaks)
  │
  ├── Web Worker: Stockfish (/stockfish/stockfish.js)
  │     └── Steady calibrated engine play & client-side post-game analysis
  │
  └── API Client (Axios)
        │
        ▼
[ Backend: Node.js / Express / MongoDB ]
  │
  ├── Routes: /api/v1/chess/*
  ├── Controllers: chess.controller.js
  │
  ├── Deterministic Services (Sole Authority for Math & Rules):
  │     ├── chess.service.js (Glicko-1, no 400 floor, multi-category)
  │     ├── chessAnalysis.service.js (CAPS2, strict classifications, geometric leaks)
  │     ├── chessLearn.service.js (Adaptive puzzle selection, lesson mastery)
  │     └── chessStyle.service.js (Player-only moves, honest facts)
  │
  └── AI Explanation Service (Groq Llama-3.3-70b):
        └── groqService.js (Receives verified facts as JSON; returns validated explanations; rule-based fallback)
```

---

## 8. Phased Implementation Roadmap (CH-1 through CH-8)

Following approval of CH-0, each phase will be executed independently, verified with automated tests and browser automation, reported, and approved before moving to the next.

```mermaid
flowchart TD
    CH0[CH-0: Audit & Target Design] -->|Approved| CH1[CH-1: Rating Integrity & Math Consistency]
    CH1 --> CH2[CH-2: Engine Calibration & Steady Strength]
    CH2 --> CH3[CH-3: Focus Mode & Board Layout Optimization]
    CH3 --> CH4[CH-4: Move Classification & Accuracy Pipeline]
    CH4 --> CH5[CH-5: Tactical Diagnostics & Geometric Leaks]
    CH5 --> CH6[CH-6: Interactive Puzzle Trainer & Spaced Repetition]
    CH6 --> CH7[CH-7: Lesson Mastery & Leak Integration]
    CH7 --> CH8[CH-8: Global Integration, Stats, Dashboard & Final E2E]
```

### Detailed Phase Specifications

#### **CH-1: Rating Integrity & Math Consistency (Fixes D1, D2, D3, D9)**
- **Scope**:
  - Remove artificial 400 floor across `ChessProfile` schema, `computeGlicko()`, `calculatePuzzleEloChange()`, and profile queries. Set minimum floor to 100.
  - Update `getChessStats()` to include `puzzleRating`, `bestPuzzleRating`, and `puzzlesSolved`.
  - Recalculate legacy `bestRating` from actual historical games so 1200 does not appear for 400-rated accounts.
  - Ensure Bullet, Blitz, and Rapid ratings update independently with proper provisional indicators.
- **Verification**: Unit tests for Glicko-1 edge cases (100 floor, 1 win / 11 losses scenario); API contract tests for `/chess/profile`.

#### **CH-2: Engine Calibration & Steady Strength (Fixes D4, D5, D6, D7)**
- **Scope**:
  - Set `adaptiveMode` default strictly to `false`.
  - Implement calibrated levels 1–20 using official Stockfish UCI parameters (`UCI_LimitStrength`, `UCI_Elo` for $\ge 1350$, calibrated `Skill Level` and node limits for $< 1350$).
  - Remove debug telemetry strings from production UI.
  - Remove "Promotion Sandbox (DEV)" from normal game view.
  - Restrict "Rotate board every move" to hotseat mode; disable takebacks in rated games.
- **Verification**: Bot strength simulation tests; UI screenshot verification of clean match configuration panel.

#### **CH-3: Focus Mode & Board Layout Optimization (Fixes D8, D15)**
- **Scope**:
  - Implement dedicated `resetToSetup()` function ensuring the preview board always loads starting position FEN.
  - Redesign board container using viewport-aware aspect-ratio scaling: board occupies maximum available square without vertical scrolling.
  - Compact header whitespace on desktop and tablet.
- **Verification**: Multi-viewport Playwright screenshots (Desktop 1920x1080, Laptop 1366x768, Mobile 390x844).

#### **CH-4: Move Classification & CAPS2 Accuracy Pipeline (Fixes D10, D11)**
- **Scope**:
  - Fix client-side `chessAnalyzer.js` to evaluate `fenAfter` and correct side-to-move UCI perspective.
  - Enforce strict mutual exclusivity in `classifyMove`: "Best" ONLY when `isEngineBest === true`. If $cpl \le 20$, classify as "Excellent".
  - Implement CAPS2 accuracy formula and evaluate terminal checkmate states.
- **Verification**: Automated analysis test of a known checkmated game asserting mated side does not score 98% and no contradictory "Best" cards appear.

#### **CH-5: Tactical Diagnostics & Geometric Leaks (Fixes D12, D13)**
- **Scope**:
  - Refactor `chessStyle.service.js` to analyze only player-executed half-moves.
  - Replace naive $cpl \ge 120$ piece check with true geometric ray-casting for forks, pins, and skewers.
  - Rewrite coaching commentary fallbacks to cite exact stored data without insulting language or unrealistic promises.
- **Verification**: Unit tests on classic tactical positions ensuring genuine forks/pins are tagged and quiet moves are not falsely flagged.

#### **CH-6: Interactive Puzzle Trainer & Spaced Repetition (Fixes D2, D16)**
- **Scope**:
  - Clarify badges in `ChessPuzzleTrainer.jsx`: display user's current tactical rating alongside puzzle difficulty.
  - Add Hint button, Skip button, Solution button, and live Streak counter.
  - Connect SM-2 repetition scheduling to user puzzle history.
- **Verification**: Playwright test exercising Hint, Skip, correct solve, and incorrect retry flows.

#### **CH-7: Lesson Mastery & Curriculum Integration (Fixes D14)**
- **Scope**:
  - Add knowledge quiz verification and first-try challenge gates to mark lessons "Mastered".
  - Integrate detected game leaks directly into recommended study paths (e.g. #1 leak links to relevant lesson).
- **Verification**: E2E test verifying lesson mastery state progression and dynamic recommendation cards.

#### **CH-8: Global Integration, Cross-Module Stats & Final E2E**
- **Scope**:
  - Verify Dashboard habit auto-complete (`checklist.chess`) and Stats page chess card aggregation.
  - Full regression test run across all 8 phases.
- **Verification**: Full test suite pass across all viewports with zero regressions.

---

> [!IMPORTANT]
> **Audit Conclusion**: CH-0 is complete. Every defect has been traced to its source with visual and programmatic proof. Antigravity will now STOP and wait for user approval before beginning CH-1.
