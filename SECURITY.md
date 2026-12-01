# Room Zero Growth Suite — Security Architecture & Threat Model (`SECURITY.md`)

**Date**: 2026-12-01  
**Branch**: `auto/growth-suite`  
**Baseline**: OWASP ASVS L1/L2 aligned controls across MERN stack

## 1. STRIDE Threat Model (Growth Suite Surfaces)

| Surface | Threat (STRIDE) | Implemented Control |
|---|---|---|
| **Treasury (`/api/v1/treasury`) & Telegram `/finance`** | Information Disclosure, Tampering, Elevation of Privilege | AES-256-GCM authenticated encryption at rest (`fieldCrypto.js` with integer minor units), `Cache-Control: no-store`, per-user `userId` scoping on every query (IDOR tested), write rate limiter, optional `TELEGRAM_ALLOWED_USER_IDS` allowlist, masked Telegram mode, zero finance amounts in logs. |
| **Motivation Reasons Vault (`/api/v1/motivation/vault`)** | Information Disclosure (private family hardship notes on lock screen) | AES-256-GCM at rest (`fieldCrypto.js`), `family_hardship` excluded from push/Telegram notifications by default (`allowInPush: false`), lock-screen-safe mode ON by default, `Cache-Control: no-store`. |
| **Reading (`/api/v1/reading`)** | Malicious File Upload, IDOR, Prompt Injection, Privacy Leak | Magic-byte + MIME + extension + 25MB cap via `uploadValidator.js` (blocks MZ/ELF executables and spoofed PDFs/EPUBs), stored in private per-user directory `server/private_storage/books/<userId>/` (never public `/uploads`), strict `userId` ownership check on `/file`, opt-in `allowAiReadBookText` privacy toggle (default `false`), `<UNTRUSTED_DATA>` prompt-injection wrapper (`promptGuard.js`). |
| **Igbo Studio (`/api/v1/igbo-studio`)** | SSRF via Gemini Speech, Malicious Audio Upload | All outbound Gemini calls routed through `safeFetch.js` (`allowHosts: ['generativelanguage.googleapis.com']`, private IPv4/IPv6 + DNS rebinding block, redirect block, 4MB cap); native audio uploads validated via `uploadValidator.js` (`audio` profile) and saved in `private_storage/igbo_audio/`. |
| **Calendar Search & Cardio Live Reroute** | SSRF on Wikipedia / OSRM external lookups | `safeFetch.js` enforces strict domain allow-lists (`en.wikipedia.org`, `router.project-osrm.org`), blocks RFC1918/loopback/link-local/IPv6 ULA targets, disables redirects, caps response bytes and timeout. |
| **Client Browser / PWA (`client/`)** | XSS, Clickjacking, Secret Leakage, Sensitive SW Caching | Hardened Helmet CSP (`default-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, HSTS in production, automated secret-leak scan on `client/dist`, Service Worker v4 strictly excludes `/api/*`, `/uploads/*`, `/auth`, `/treasury`, `/motivation/vault`, and `/reading/books`. |

## 2. Encryption & Key Rotation Plan
- **Algorithm**: AES-256-GCM with random 12-byte IV + 16-byte authentication tag, versioned envelope (`v1:<keyVersion>:<iv>:<tag>:<ciphertext>`).
- **Key Management**: Set `TREASURY_ENCRYPTION_KEY` (32-byte base64 or hex) in `server/.env` (never committed). Optional `TREASURY_ENCRYPTION_PREVIOUS_KEYS` supports zero-downtime key rotation:
  1. Generate a new 32-byte key: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`.
  2. Move the old key into `TREASURY_ENCRYPTION_PREVIOUS_KEYS` and place the new key in `TREASURY_ENCRYPTION_KEY`.
  3. Re-save existing records (or run a re-encryption script) so ciphertext upgrades cleanly to the new key version, then retire the old key.
- **Dev Fallback**: If `TREASURY_ENCRYPTION_KEY` is unset in local development, `fieldCrypto.js` derives an ephemeral/dev key from `JWT_SECRET` and logs a warning so the app still boots cleanly. **Set a dedicated `TREASURY_ENCRYPTION_KEY` before production use.**

## 3. Backup & Restore Instructions
- Every migration (`node server/src/modules/migrations/runner.js up` or `down`) automatically exports target collections as timestamped JSON under `server/backups/pre-migration-<timestamp>/` (git-ignored).
- To rollback the most recent migration: `node server/src/modules/migrations/runner.js down`.
- To restore user data from a backup JSON file: import via `mongoimport` or a short Mongoose script targeting the specific collection.

## 4. Dependency Audit Summary (`npm audit --omit=dev`, 2026-12-01)
- **Server (`1` high)**: `zod <4.6.6` (GHSA-mrhx-c7xc-m3w5, memory exhaustion on oversized constrained collections; fix is major v4 upgrade). **Mitigation**: Express enforces `express.json({ limit: '1mb' })` across all routes and rate-limits `/api`.
- **Client (`3` moderate, `1` high)**:
  - `epubjs@0.3.x` transitive `@xmldom/xmldom` (high, fix is breaking `epubjs@0.4.x`). **Mitigation**: Runs strictly client-side in browser on the user's own privately uploaded EPUB; server-side extraction uses `cheerio` + Node `zlib` instead of `xmldom`.
  - `react-router-dom@6.x` (moderate, pre-existing; fix is major v7 migration). **Mitigation**: SPA uses client-side routing only (no SSR hydration); all internal `<Link>` targets are static routes.

## 5. Automated Security Verification (`server/test/p10SecurityIdor.test.js`)
- Hardened headers (`CSP`, `X-Content-Type-Options`, `Referrer-Policy`, `Cache-Control: no-store`) verified via live HTTP assertions.
- Cross-user IDOR tests prove User B receives `404` / zero leakage on User A's Treasury transactions, Reading books/files, and Motivation Vault.
- Built `client/dist/assets/*.js` scanned automatically to confirm zero server secrets leaked.

## 6. Known Residual Risks
- `TREASURY_ENCRYPTION_KEY`, `TELEGRAM_WEBHOOK_SECRET`, and `TELEGRAM_ALLOWED_USER_IDS` are currently unset in local `server/.env` (optional for local boot; configure in production).
- Web browser localStorage/IndexedDB used by the offline write queue can be read by physical device access; never store raw auth tokens there (auth remains `httpOnly` cookie).
