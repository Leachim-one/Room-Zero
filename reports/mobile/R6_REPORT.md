# Phase R6 Report: Chess Lab

**Date:** 2026-12-09  
**Branch:** `feat/mobile-parity`  
**Status:** Complete & Verified  

## Summary of Changes

1. **Active Match Board, Stockfish Worker & Mobile History (`client/src/pages/ChessPage.jsx`):**
   - Wired `keepAwake.acquire()` / `keepAwake.release()` around active matches (`isGameActive`) alongside `haptics.impact()` on legal moves (medium on check, light otherwise) and `haptics.notification('error')` on illegal drops.
   - Verified `/stockfish/stockfish.js` single-threaded Web Worker runs directly inside Chromium without requiring `SharedArrayBuffer` / `crossOriginIsolated` headers, and explicitly terminates on unmount (`useStockfish.js`, `useLessonStockfish.js`).
   - Added stacked mobile cards (`data-testid="chess-history-mobile-cards"`, `md:hidden`) for Recent Games with result badge, color, opponent Elo, stars, time control, non-truncating outcome reason, and `48px` Review/Analyze button, keeping the desktop table untouched (`hidden md:block`).

2. **Non-Shifting Puzzle Feedback (`client/src/components/ChessPuzzleTrainer.jsx`):**
   - Repositioned `puzzle-feedback-banner` below the chessboard container with `role="status"` and `touchAction: 'none'` on the board wrapper so `"Illegal move: ..."` feedback never shifts the board's vertical position while tapping or dragging.
   - Added light/error haptic feedback for moves.

3. **Masters Roster Cards (`client/src/components/chess/ChessCharacterModal.jsx`):**
   - Replaced truncated bios (`line-clamp-2`) with `ExpandableText` (`"Read more"` / `"Show less"`), removed `truncate` on Grandmaster names and style taglines, confirmed star accessible labels (`"N of 3 stars"`), and bumped `View Profile` and `Play` actions to `min-h-[48px]`.

4. **Learn 43 Lessons Selector & Stepper (`client/src/components/ChessLessonPlayer.jsx`):**
   - Converted the mobile curriculum list into our shared `BottomSheet` (`open={showSidebarMobile}`) listing all 43 lessons grouped by module, removed `truncate` on lesson titles, added explicit unlock hint on the Review tab, and bumped step tabs and Watch controls (`Play`, `Back`, `Step`, `Restart`) to `min-h-[48px]`.

5. **My Style Fingerprints & Confirmation Sheet (`client/src/components/ChessStyleViewer.jsx`):**
   - Removed `truncate` on archetype, trading tendency, and time-use descriptions so descriptors wrap completely.
   - Routed `"Recalibrate"` through a confirmation `BottomSheet` explaining that chess and puzzle ratings never change.

## Verification Evidence

- **`npm run build:client`**: Passed (`2307` modules).
- **`node scripts/verify-r6-chess.mjs`**: Passed:
  - Played `e2 -> e4` in live match at `360x800` and verified Stockfish WASM responded (`e7 -> e6`, `Moves (2)`), `touch-action: none` on board wrapper (`328x328`), zero horizontal overflow (`reports/mobile/r6_chess/r6_chess_play_360.png`, `r6_chess_match_360.png`).
  - Verified Masters cards render `48px` Play button and `ExpandableText` `"Read more"` (`r6_chess_masters_360.png`).
  - Verified Puzzles board Y-coordinate stays fixed during move feedback (`r6_chess_puzzles_360.png`).
  - Verified Learn curriculum opens as a `BottomSheet` containing all 43 lessons (`r6_chess_learn_sheet_360.png`).
  - Verified My Style `"Recalibrate"` confirmation `BottomSheet` and Desktop `1280x800` layout intact (`r6_chess_desktop_1280.png`).
- **`npm run security:scan`**: Clean (`1328` tracked files checked, `0` secrets found).

## Files Modified / Created
- `client/src/pages/ChessPage.jsx`
- `client/src/components/ChessPuzzleTrainer.jsx`
- `client/src/components/chess/ChessCharacterModal.jsx`
- `client/src/components/ChessLessonPlayer.jsx`
- `client/src/components/ChessStyleViewer.jsx`
- `client/src/components/cs/CsTodayStrip.jsx` (unified `BottomSheet` `open` prop fix)
- `scripts/verify-r6-chess.mjs`
- `reports/mobile/R6_REPORT.md`
- `reports/mobile/r6_chess/*.png`
