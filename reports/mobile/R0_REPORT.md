# Phase R0 Report: Deep Audit, Data Parity Root Causes & Baselines

Date: 2026-12-09  
Branch: `feat/mobile-parity`  
Status: **COMPLETE (Zero feature source edits to `client/src/` or `server/src/`)**

---

## 1. Summary of Findings

- **Architecture Verification (`R0_MOBILE_INVENTORY.md`, `DECISIONS.md`):**
  - `mobile/` is a standalone Expo React Native rewrite (`com.roomzero.app`), **not** a Capacitor wrapper around `client/`.
  - `client/` is the single source of truth. Plan moves forward with **Capacitor Android inside `client/`**, freezing `mobile/` behind `LEGACY_MOBILE_UI=false` until Phase R12 when `PARITY_MATRIX.md` hits 100%.
- **One Database Confirmation & Derived-Data Root Causes (`reports/mobile/R0_DATA_PARITY.md`):**
  - Confirmed both web (`client/vercel.json`) and old mobile (`mobile/.env`, `mobile/eas.json`) connect to the **same Render Node API & MongoDB Atlas database**.
  - All 6 reported value divergences (`Chess 143 Elo vs 400/800`, `Body Forge 4w/444r/185XP/922/L1/36 vs 0/0/Foundation`, `Dashboard Day 25 / 45/100 +11 vs Day 1 / 25/100 +0`, `Dashboard Treasury ₦0`, `Drills 97.7% vs 101%`, and `Africa/Lagos vs Africa/Porto-Novo`) were traced to exact files, line numbers, nested field mismatches, silent `{}` cold-start fallbacks, and un-inverted Crucible scale formulas.
- **Playwright Baselines Captured (`scripts/capture-mobile-baselines.mjs`):**
  - **18** `390x844` dark phone baselines in `reports/mobile/baseline_web/phone_390x844/`
  - **12** `1280x800` dark desktop baselines in `reports/mobile/baseline_web/desktop_1280x800/`
  - **6** `1440x900` dark desktop baselines in `reports/mobile/baseline_web/desktop_1440x900/`
- **Backend Production & Local SDK Readiness (`HUMAN_STEPS.md`):**
  - Render API live over HTTPS (`/health` & `/api/v1/health`), Atlas connected, Migration 012 applied. Recommended Render Starter + webhook mode + `FIREBASE_SERVICE_ACCOUNT_JSON` documented. Local `java`/Android SDK not installed on this workstation (GitHub Actions CI build planned in R12).

---

## 2. Artifacts Produced in Phase R0

- [`reports/mobile/R0_WEB_INVENTORY.md`](R0_WEB_INVENTORY.md)
- [`reports/mobile/R0_MOBILE_INVENTORY.md`](R0_MOBILE_INVENTORY.md)
- [`reports/mobile/R0_DATA_PARITY.md`](R0_DATA_PARITY.md)
- [`PARITY_MATRIX.md`](../../PARITY_MATRIX.md)
- [`DECISIONS.md`](../../DECISIONS.md)
- [`OPEN_QUESTIONS.md`](../../OPEN_QUESTIONS.md)
- [`PROGRESS.md`](../../PROGRESS.md)
- [`HUMAN_STEPS.md`](../../HUMAN_STEPS.md)
- [`scripts/capture-mobile-baselines.mjs`](../../scripts/capture-mobile-baselines.mjs)
- `reports/mobile/baseline_web/{phone_390x844,desktop_1280x800,desktop_1440x900}/*.png` (36 PNGs)
