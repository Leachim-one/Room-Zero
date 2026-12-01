# Room Zero Growth Suite — Performance Report (`PERFORMANCE.md`)

**Date**: 2026-12-01  
**Branch**: `auto/growth-suite`

## 1. Initial Client JS Bundle Optimization (Code-Splitting)
Converted all heavy domain pages (`CSPage`, `DrillPage`, `LanguagesPage`, `BodyweightPage`, `ChessPage`, `CalendarPage`, `SettingsPage`, `PoseEditorPage`, `AnimationQAPage`) plus all new Growth Suite pages (`ConquestPage`, `TreasuryPage`, `LibraryPage`, `ScentLabPage`, `MotivationAdminPage`, `LiveRouteModePanel`, `IgboStudioPanel`) and heavy third-party libraries (`epubjs`, `pdfjs-dist`, `CardioVectorMap`) to lazy-loaded dynamic chunks.

### Measured Vite Production Build (`npm run build:client`)
| Metric | Before P10 | After P10 | Delta |
|---|---|---|---|
| **Initial Entry JS (`index-*.js`) — Raw** | `2,693.33 kB` | `416.89 kB` | **-84.5%** |
| **Initial Entry JS (`index-*.js`) — Gzipped** | **`636.19 kB`** | **`122.11 kB`** | **-80.8% (Target: ≤ 170 kB ✅)** |
| **Entry CSS (`index-*.css`) — Gzipped** | `23.25 kB` | `23.25 kB` | Unchanged |

### Lazy Route Chunks (Loaded On Demand Only)
| Module / Page | Gzipped Size |
|---|---|
| `ScentLabPage` (`/scent-guide`) | `4.74 kB` |
| `MotivationAdminPage` (`/motivation`) | `5.24 kB` |
| `IgboStudioPanel` (inside `/languages`) | `6.26 kB` |
| `TreasuryPage` (`/treasury`) | `6.64 kB` |
| `LibraryPage` (`/reading`) | `7.55 kB` |
| `CalendarPage` (`/calendar`) | `15.27 kB` |
| `ConquestPage` (`/ventures`) | `16.26 kB` |
| `SettingsPage` (`/settings`) | `18.74 kB` |
| `LanguagesPage` (`/languages`) | `33.31 kB` |
| `LiveRouteModePanel` (opt-in Cardio) | `48.97 kB` |
| `ChessPage` (`/chess`) | `93.32 kB` |
| `epubjs` (only when opening an `.epub`) | `107.35 kB` |
| `CSPage` (`/cs`) | `125.49 kB` |
| `BodyweightPage` (`/bodyweight`) | `136.24 kB` |
| `pdfjs-dist` (only when opening a `.pdf`) | `150.11 kB` |
| `CardioVectorMap` (only in Cardio planner) | `312.43 kB` |

## 2. Backend & Network Optimizations
- **HTTP Compression**: Enabled `compression()` middleware in `server/src/app.js` for all JSON API payloads and static assets.
- **Caching Strategy**:
  - Service Worker `white-room-shell-v4` (`client/public/sw.js`): precaches app shell + icons and uses **stale-while-revalidate** for hashed `/assets/*` bundles for near-instant repeat loads.
  - Sensitive routes (`/api/v1/auth`, `/api/v1/treasury`, `/api/v1/motivation/vault`, `/api/v1/reading`) explicitly set `Cache-Control: no-store, no-cache, must-revalidate, private` and are hard-excluded from the Service Worker cache.
- **Route Prefetching**: Added `client/src/modules/offline/routePrefetch.js` to warm lazy route chunks on hover/focus.
- **Offline Write Queue**: Added `client/src/modules/offline/offlineQueue.js` (IndexedDB with memory fallback, idempotency key header `X-Offline-Idempotency-Key`, automatic `online` flush, and deterministic last-write-wins timestamp conflict resolution).
- **Database Indexes**: Every new Growth Suite collection (`001`–`008`) has targeted compound indexes matching its query patterns (`userId + dateKey`, `userId + fingerprint`, `userId + status`, `tier + family`).

## 3. Observed Local API Latency Notes
- Local Express + MongoDB Atlas remote cluster (Nigeria → Atlas cloud RTT ~200–350ms per DB roundtrip):
  - Single-query endpoints (`/health`, `/time`): `< 5 ms` local.
  - Authenticated single-collection lookups (`/reading/books/:id`, `/treasury/transactions/:id`): ~640–780 ms over remote Atlas TLS (dominated by remote Atlas network RTT, not CPU).
  - Multi-collection aggregations (`/treasury/overview`): ~1.1–1.7 s over remote Atlas (parallelized via `Promise.all`).
  - Hosting the Express server in the same cloud region as MongoDB Atlas reduces DB RTT from ~250ms to `< 5ms`, bringing p95 well under `100ms`.
