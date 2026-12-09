# Phase R7 Report: Languages (`feat/mobile-parity`)

## Scope Implemented
- **`client/src/pages/LanguagesPage.jsx`**:
  - Replaced both the French secondary pill bar (`spelling`, `dictation`, `write`, `catalogue`) and the Igbo Studio secondary pill bar (`shadowing`, `vocab`, `tones`, `listening`, `stories`, `chat`, `srs`) with the shared `<Tabs>` component (`48px` minimum height, active tab scrolled into view, and `...` overflow `BottomSheet` via `fr-tabs-more-btn` and `ig-tabs-more-btn`).
  - Compacted `fr-dictation-audio-row` on phone viewports into a single-row 3-column bar (`Play`, `Slow`, `Stop` at `min-h-[48px]`) while preserving desktop button sizing and spacing.
  - Added `data-testid="fr-dictation-textarea"` with `autoCorrect="off"`, `autoCapitalize="none"`, and `spellCheck={false}` to prevent mobile keyboard autocorrect interference during French dictation.
  - Wrapped the accent insertion strip (`Tap to insert accent`) and `Verify dictation` action in `<KeyboardAvoidingContainer>` (`fr-accent-sticky-bar`) with horizontal accent scrolling on narrow phones (`>= 48px` touch targets) so accents remain reachable above the soft keyboard.
  - Enhanced `fr-no-voice-hint` with plain-language Android Text-to-Speech installation instructions (`Android Settings > Accessibility > Text-to-speech output`) when a `fr-FR` speech voice is unavailable in the WebView.
  - Preserved all deterministic SRS scheduling, dictation grading diffs, and explicit `Unverified` labeling on AI-generated Igbo content.
- **`client/src/components/FrenchWritingStudio.jsx`**:
  - Disabled `autoCorrect`, `autoCapitalize`, and `spellCheck` on `writing-textarea` for native mobile writing practice.

## Verification Evidence
1. **Production Build (`npm run build:client`)**: Passed (`2307` modules transformed, zero errors).
2. **Playwright E2E (`node scripts/verify-r7-languages.mjs`, API `:5063`, Vite `:5183`)**:
   - `Phase R7 Languages verification PASSED.`
   - Verified Igbo `ig-tabs-more-btn` opens the full `BottomSheet` tab list at `360x800`.
   - Switched to French Dictation (`lang-tab-fr` -> `fr-mode-dictation`) and verified the 3 audio controls sit cleanly on one row (`sameRow === true`).
   - Verified `fr-dictation-textarea` attributes (`autocorrect="off"`, `autocapitalize="none"`, `spellcheck="false"`).
   - Clicked accent button `é` and verified character insertion into the dictation textarea.
   - Visually inspected captures: `reports/mobile/r7_languages/r7_lang_igbo_360.png`, `reports/mobile/r7_languages/r7_lang_fr_dictation_360.png`, and `reports/mobile/r7_languages/r7_lang_desktop_1280.png`.
   - Cleaned up temporary E2E user and Atlas records on exit.
3. **Security Scan (`npm run security:scan`)**: Passed (`1330 tracked files checked, 0 secrets found`).

## WebView Device Caveats (`NOT VERIFIED ON DEVICE`)
- Physical Android WebView `speechSynthesis` voice availability for `fr-FR` and Igbo Web Audio fallback playback on hardware remain tagged `NOT VERIFIED ON DEVICE` until tested on a physical phone in R10/R12.
