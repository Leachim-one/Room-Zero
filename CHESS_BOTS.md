# Adaptive Crucible Chess Bots Calibration (`CHESS_BOTS.md`)

**Engine Runtime:** Stockfish Web Worker (`client/public/stockfishWorker.js` + `client/public/stockfish/stockfish.js`)  
**Configuration SSoT:** [chessEngineConfig.js](file:///C:/Users/ojiom/Desktop/White%20Room/client/src/config/chessEngineConfig.js)  
**Driver Hook:** [useStockfish.js](file:///C:/Users/ojiom/Desktop/White%20Room/client/src/hooks/useStockfish.js)

---

## 1. Root Cause of Prior Weakness & Upgrade (`N6`)

Prior calibration configured Level 1 (~400 Elo) with `depthCap: 1`, `Skill Level: 0`, `movetimeCap: 200ms`, and `blunderRate: 0.35`. Under that setup, 35% of moves bypassed Stockfish entirely and selected a uniformly random legal move from `chess.js`—causing immediate queen drops and mate-in-1 oversights far weaker than Chess.com's 400 Elo bots.

### Calibration Upgrade Applied
1. **Zero Random Suicide Blunders:** `blunderRate` is set to `0.00` across all 20 levels. Every move originates from Stockfish UCI evaluation.
2. **Deeper Search Windows:**
   - **Beginner & Intermediate (Levels 1–9, 400–1200 Elo):** Depth caps raised from `1–5` to **`3–11` plies** with movetime caps **`500–1300 ms`** and `Skill Level` scaling linearly `1–9` (`UCI_LimitStrength: false`). At Level 1 (3-ply search), the bot develops pieces logically, captures hanging material, and avoids immediate one-move blunders.
   - **Advanced & Master (Levels 10–20, 1320–2400 Elo):** Engages native `UCI_LimitStrength: true` with `UCI_Elo` continuously mapped from `1320` to `2400`, depth caps **`12–24` plies**, and movetime caps **`1500–3500 ms`** for genuine master/grandmaster tactical pressure ("crack my brain").

---

## 2. Complete 20-Level Calibration Table

| Level | Label | Approx Elo | `Skill Level` | `UCI_LimitStrength` | `UCI_Elo` | `depthCap` (Plies) | `movetimeCap` | `blunderRate` |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **1** | Level 1 (~400 Elo) | 400 | 1 | `false` | — | 3 | 500 ms | 0.00 |
| **2** | Level 2 (~500 Elo) | 500 | 2 | `false` | — | 4 | 600 ms | 0.00 |
| **3** | Level 3 (~600 Elo) | 600 | 3 | `false` | — | 5 | 700 ms | 0.00 |
| **4** | Level 4 (~700 Elo) | 700 | 4 | `false` | — | 6 | 800 ms | 0.00 |
| **5** | Level 5 (~800 Elo) | 800 | 5 | `false` | — | 7 | 900 ms | 0.00 |
| **6** | Level 6 (~900 Elo) | 900 | 6 | `false` | — | 8 | 1000 ms | 0.00 |
| **7** | Level 7 (~1000 Elo) | 1000 | 7 | `false` | — | 9 | 1100 ms | 0.00 |
| **8** | Level 8 (~1100 Elo) | 1100 | 8 | `false` | — | 10 | 1200 ms | 0.00 |
| **9** | Level 9 (~1200 Elo) | 1200 | 9 | `false` | — | 11 | 1300 ms | 0.00 |
| **10** | Level 10 (~1320 Elo) | 1320 | 10 | `true` | 1320 | 12 | 1500 ms | 0.00 |
| **11** | Level 11 (~1400 Elo) | 1400 | 11 | `true` | 1400 | 13 | 1600 ms | 0.00 |
| **12** | Level 12 (~1500 Elo) | 1500 | 12 | `true` | 1500 | 14 | 1700 ms | 0.00 |
| **13** | Level 13 (~1600 Elo) | 1600 | 13 | `true` | 1600 | 15 | 1800 ms | 0.00 |
| **14** | Level 14 (~1700 Elo) | 1700 | 14 | `true` | 1700 | 16 | 2000 ms | 0.00 |
| **15** | Level 15 (~1800 Elo) | 1800 | 15 | `true` | 1800 | 17 | 2200 ms | 0.00 |
| **16** | Level 16 (~1900 Elo) | 1900 | 16 | `true` | 1900 | 18 | 2400 ms | 0.00 |
| **17** | Level 17 (~2000 Elo) | 2000 | 17 | `true` | 2000 | 19 | 2600 ms | 0.00 |
| **18** | Level 18 (~2100 Elo) | 2100 | 18 | `true` | 2100 | 20 | 2800 ms | 0.00 |
| **19** | Level 19 (~2200 Elo) | 2200 | 19 | `true` | 2200 | 22 | 3000 ms | 0.00 |
| **20** | Level 20 (~2400 Elo) | 2400 | 20 | `true` | 2400 | 24 | 3500 ms | 0.00 |

---

## 3. Side Selection & Match Control (`N5`)

- **Setup Options:** `⬜ White` (`side-white`), `⬛ Black` (`side-black`), `🎲 Random` (`side-random`).
- **Resolution Flow:** When `Random` is active and `Start Crucible Match` is triggered:
  1. `effectiveColor` is randomly drawn (`Math.random() < 0.5 ? 'white' : 'black'`).
  2. `playerColorRef.current` and `playerColor` are synchronously updated before the first move is scheduled.
  3. Board perspective automatically sets `setBoardFlipped(effectiveColor === 'black')`.
  4. If Black is assigned, `makeEngineMove(chess.fen())` fires automatically for White after 500ms.
- **Steady vs Adaptive Toggle:** Defaults to fixed steady strength matching the slider. Enabling `Adaptive opponent` locks the slider to the user's current category rating (`findLevelByElo`); unchecking cleanly restores the user's manual level without race-condition clobbering (`userInteractedStrengthRef`).

---

## 4. Verification References

- **Unit Contract:** [engineCalibration.test.js](file:///C:/Users/ojiom/Desktop/White%20Room/server/test/engineCalibration.test.js) (7/7 passing)
- **E2E Suite:**
  - [r5_chess_engine_and_random_side.spec.js](file:///C:/Users/ojiom/Desktop/White%20Room/tests/e2e/r5_chess_engine_and_random_side.spec.js) (passing)
  - [ch2_engine_calibration.spec.js](file:///C:/Users/ojiom/Desktop/White%20Room/tests/e2e/ch2_engine_calibration.spec.js) (passing)
  - [r7_system_verification.spec.js](file:///C:/Users/ojiom/Desktop/White%20Room/tests/e2e/r7_system_verification.spec.js) (passing)
