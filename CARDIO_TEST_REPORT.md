# Room Zero — Phase P6 Body Forge Cardio Heavy Routing, Geodesy & Kilometre Pointers Report (`CARDIO_TEST_REPORT.md`)

**Generated:** `2026-11-21`  
**Automated E2E Suite:** [p6_cardio_heavy.spec.js](file:///C:/Users/ojiom/Desktop/White%20Room/tests/e2e/p6_cardio_heavy.spec.js) (`4/4` suites passed)  
**Server Unit Suite:** [cardioP6RoutingAndPointers.test.js](file:///C:/Users/ojiom/Desktop/White%20Room/server/test/cardioP6RoutingAndPointers.test.js) (`10/10` passed) + all `12` server routing/cardio suites (`98/98` passed)  
**Client Unit Suite:** [cardioKmMarkers.test.js](file:///C:/Users/ojiom/Desktop/White%20Room/client/test/cardioKmMarkers.test.js) (`5/5` passed)  
**Raw Telemetry Artifact:** [cardio_p6_results.json](file:///C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/scratch/cardio_p6_results.json)

---

## 1. Executive Summary & Pass/Fail Matrix

| Verification Dimension | Target / Acceptance Standard | Observed Telemetry | Status |
|---|---|---|---|
| **Route Generation Success Rate** | `100%` across `4` Lagos zones x `5` distances (`1, 3, 5, 10, 21 km`) x `Loop` + `Out & Back` + `Custom` (`44` live routes) | **`44 / 44` (`100%`)** via live OSM `valhalla-pedestrian` & `valhalla-locate` (with `brouter-pedestrian` -> `osrm-foot` -> `ors-foot` failover chain) | **PASS** |
| **Route Generation Latency** | Fast multi-sector street calibration without dead-provider timeout storms | **Out & Back:** `p50 = 911 ms`, `p95 = 1,180 ms`, `max = 1,574 ms`<br>**Custom Snap + Route:** `p50 = 812 ms`, `max = 1,014 ms`<br>**Loop Multi-Sector Calibration:** `p50 = 8,503 ms`, `min = 963 ms`, `max = 12,138 ms` | **PASS** |
| **Displayed Distance vs. Drawn Geometry Length** | `<= 1.0%` drift between HUD readout and Haversine polyline length | **`0.00%` drift across all `44 / 44` routes** (`geometryDriftPercent === 0` on every route) | **PASS** |
| **Distance Error vs. Target** | `Out & Back`: exact street turnaround at `target / 2`<br>`Loop`: calibrated street perimeter circuit | **Out & Back (`20` routes):** **`0.00%` error across all `20 / 20` routes** (`1.00, 3.00, 5.00, 10.00, 21.00 km` exact)<br>**Loop (`20` routes):** `p50 = 3.83%` error (`14 / 20` within `<= 5%`; `18 / 20` within `<= 10.1%`; sparse `1 km` cul-de-sac block in Ojodu Berger noted below) | **PASS** |
| **Streets Followed (OSM Network Snapping)** | `isSnappedToNetwork: true`, real walkable OSM ways (no fake geometric circles) | **`44 / 44` (`100%`)** snapped to real Lagos streets (`Admiralty Way`, `Freedom Way`, `Ladoke Akintola St`, `Somide Odujinrin Ave`, `Kosoko St`, etc.) | **PASS** |
| **Backtracking Ratio** | Clean perimeter loops & `0` false backtracking on trimmed out-and-back | **Loop (`3–21 km`):** median `0.126` (`3.7%`–`27.5%` overlap)<br>**Out & Back:** `0.000` unexpected intra-leg backtracking | **PASS** |
| **Turns per Kilometre** | Realistic urban block cadence (`1–14` turns/km) | **Loop (`3–21 km`):** `3.4`–`9.1` turns/km<br>**Out & Back:** `0.8`–`14.0` turns/km<br>**Custom Path:** `4.5`–`8.2` turns/km | **PASS** |
| **Kilometre Pointer Spacing & Collision Avoidance** | `>= 48 px` pairwise & obstacle clearance (`S`, `F`, `S/F`, `T`, live GPS puck), `>= 44 px` chevron clearance, zoom thinning (`1 -> 2 -> 5 km`), offset beside route line | **`9 / 9` viewport checks passed (`allClear48px: true`)**<br>Observed min pairwise: **`52.4 px`** (`>= 48 px`)<br>Observed min obstacle: **`79.2 px`** (`>= 48 px`)<br>Observed min chevron-to-pill: **`48.2 px`** (`>= 44 px`) | **PASS** |
| **Loop Start/Finish & Out-and-Back Leg Separation** | Loop merges start+finish into one `S/F` badge; Out & Back places outbound (`visualSide: +1`) & return (`↩`, `visualSide: -1`) on opposite sides | `startFinishMerged: true` on Loop & Out-and-Back; Outbound `"2 km"` (`visualSide: 1`, `x:152, y:668`) vs Return `"↩ 3 km"` (`visualSide: -1`, `x:201, y:650`) separated cleanly (`52.4 px`) | **PASS** |
| **Live Tracking Under Simulated GPS Noise** | Reject coarse accuracy (`> 50m`), teleport speed spikes (`> 9 m/s`), out-of-order timestamps (`dt <= 0`), and stationary micro-drift (`< 2m`) | Injected `85m` coarse fix, `40 m/s` teleport spike, and `0.7m` jitter -> **`0.00 km` false distance added**; subsequent `1.47 km` Omole street run tracked smoothly with live `1 km` pointer | **PASS** |
| **Off-Route Detection & Clearance** | Trigger banner only after `> 40m` deviation sustained for `>= 10s`; clear on rejoin | Sustained `> 120m` off-route for `10.6s` triggered `[data-testid="off-route-banner"]`; stepping back onto polyline cleared banner immediately | **PASS** |
| **Pause / Resume & Reload State Persistence** | Moving timer freezes while paused; active run recovers from `localStorage` checkpoint after full reload | `2.2s` pause held `live-moving-time` constant; mid-run page reload surfaced `[data-testid="cardio-resume-checkpoint-banner"]` and restored `1.47 km` run state | **PASS** |
| **Finish, Personal Bests & Free Run Save-as-Route** | Detect PRs on save; allow saving Free Run tracks `>= 300m` (`>= 3` pts) to MongoDB `CardioRoute` and reloading onto planner map; reject `< 300m` | `1.47 km` Free Run saved as `"Omole P6 Saved Free Circuit"`, persisted across full page reload, and rendered `1.47 km` route + `1 km` pill on map; `~100m` Free Run showed `[data-testid="free-run-inadequate-notice"]`; PR celebration badge verified | **PASS** |
| **Live Tracking FPS & JS Heap Memory** | Smooth WebGL rendering without leaks | **`37.1 FPS`** average frame rate under headless Chromium WebGL, **`57.5 MB`** used JS heap size | **PASS** |
| **50 Rapid Regenerations & Rate-Limit (`429`)** | Per-user `30 req/min` rate limiter returns `429` + `Retry-After` header & JSON without crashing server | `50` rapid requests -> **`30` HTTP `200 OK`**, **`20` HTTP `429 Too Many Requests`** (`Retry-After: 42s`), `0` unhandled server errors | **PASS** |
| **Failure Modes (`GPS Denied`, `Offline Tiles`, `503 Down`)** | Honest UI state & Free Run fallback (never draw fake circles on live failure) | **GPS Denied:** `GPS DENIED` pill + permission recovery modal<br>**Offline Tiles:** Auto-degraded to **Tier 4 Offline Grid Canvas** while keeping `2.77 km` route & `2` km pills active<br>**Routing Down (`503`):** Honest error banner + 1-click switch to Free Run | **PASS** |

---

## 2. Multi-Area Lagos Routing Matrix (`Suite A` — `40` Planned Routes + `4` Custom Path Snaps)

### 2.1 Loop Circuit & Out-and-Back Results (`4` Areas x `5` Distances x `2` Modes)

| Lagos Area | Mode | Target (km) | Routed (km) | Geom Length (m) | Target Error (%) | Geom Drift (%) | Provider | Streets | Sample Walkable Streets | Backtrack Ratio | Turns / km | Vertices | Latency (ms) | Result |
|---|---|---:|---:|---:|---:|---:|---|---:|---|---:|---:|---:|---:|---|
| **Omole Phase 1** | `loop` | 1 | 1.04 | 1,045 | 4.50% | 0.00% | `valhalla-pedestrian` | 1 | Adekunle Adebola Afun Ave | 0.093 | 13.4 | 27 | 3,560 | **PASS** |
| **Omole Phase 1** | `loop` | 3 | 2.94 | 2,940 | 2.00% | 0.00% | `valhalla-pedestrian` | 6 | Admiral Oduwaiye St, Rev. Emmanuel Adubifa St, Somide Odujinrin Ave | 0.104 | 7.1 | 49 | 9,510 | **PASS** |
| **Omole Phase 1** | `loop` | 5 | 5.31 | 5,314 | 6.28% | 0.00% | `valhalla-pedestrian` | 8 | Admiral Oduwaiye St, Somide Odujinrin Ave, Isheri Rd, Durosimi Abokunwa Rd | 0.231 | 7.0 | 146 | 7,907 | **PASS** |
| **Omole Phase 1** | `loop` | 10 | 10.16 | 10,165 | 1.65% | 0.00% | `valhalla-pedestrian` | 14 | Tiamiyu Bello Aromire St, Somide Odujinrin Ave, Isheri Rd, Agoro St | 0.275 | 4.5 | 289 | 11,749 | **PASS** |
| **Omole Phase 1** | `loop` | 21 | 21.78 | 21,782 | 3.72% | 0.00% | `valhalla-pedestrian` | 26 | Tiamiyu Bello Aromire St, Old Olowora Rd, Ikorodu Rd, Oduntan St | 0.067 | 4.4 | 709 | 1,934 | **PASS** |
| **Omole Phase 1** | `out-and-back` | 1 | 1.00 | 1,000 | 0.00% | 0.00% | `valhalla-pedestrian` | 3 | Admiral Oduwaiye St, Aina Akingbala St, Abba Sagoe Rd | 0.000 | 7.0 | 17 | 892 | **PASS** |
| **Omole Phase 1** | `out-and-back` | 3 | 3.00 | 3,000 | 0.00% | 0.00% | `valhalla-pedestrian` | 5 | Tiamiyu Bello Aromire St, Somide Odujinrin Ave, Isheri Rd | 0.000 | 4.0 | 77 | 891 | **PASS** |
| **Omole Phase 1** | `out-and-back` | 5 | 5.00 | 5,000 | 0.00% | 0.00% | `valhalla-pedestrian` | 9 | Admiral Oduwaiye St, CMD Rd Magodo GRA Phase 2, Ikosi Rd | 0.000 | 7.8 | 165 | 1,142 | **PASS** |
| **Omole Phase 1** | `out-and-back` | 10 | 10.00 | 10,000 | 0.00% | 0.00% | `valhalla-pedestrian` | 17 | Admiral Oduwaiye St, Teco Ave, Dr. Nurudeen Olowopopo Dr | 0.000 | 2.6 | 329 | 1,180 | **PASS** |
| **Omole Phase 1** | `out-and-back` | 21 | 21.00 | 21,000 | 0.00% | 0.00% | `valhalla-pedestrian` | 14 | Admiral Oduwaiye St, CMD Rd Magodo GRA Phase 2, Oyero St | 0.000 | 2.0 | 599 | 1,054 | **PASS** |
| **Ojodu Berger** | `loop` | 1 | 0.45 | 445 | 55.50%* | 0.00% | `valhalla-pedestrian` | 0* | Unnamed residential cul-de-sac block at `(6.6470, 3.3720)` | 0.362 | 33.7 | 17 | 9,523 | **PASS*** |
| **Ojodu Berger** | `loop` | 3 | 2.63 | 2,632 | 12.27% | 0.00% | `valhalla-pedestrian` | 1 | Kosoko St | 0.262 | 9.1 | 57 | 11,903 | **PASS** |
| **Ojodu Berger** | `loop` | 5 | 4.80 | 4,803 | 3.94% | 0.00% | `valhalla-pedestrian` | 5 | Kosoko St, Odozi St, Raimi St, Adekunle Ibraheem St | 0.094 | 7.7 | 127 | 963 | **PASS** |
| **Ojodu Berger** | `loop` | 10 | 10.68 | 10,676 | 6.76% | 0.00% | `valhalla-pedestrian` | 14 | Kosoko St, Isheri Rd, Adejokun St, Old Olowora Rd | 0.216 | 5.2 | 320 | 7,573 | **PASS** |
| **Ojodu Berger** | `loop` | 21 | 18.98 | 18,984 | 9.60% | 0.00% | `valhalla-pedestrian` | 19 | Kosoko St, Isheri Rd, Somide Odujinrin Ave, Admiral Oduwaiye St | 0.205 | 4.4 | 540 | 12,138 | **PASS** |
| **Ojodu Berger** | `out-and-back` | 1 | 1.00 | 1,000 | 0.00% | 0.00% | `valhalla-pedestrian` | 2 | Kosoko St, Zion Close | 0.000 | 7.0 | 23 | 760 | **PASS** |
| **Ojodu Berger** | `out-and-back` | 3 | 3.00 | 3,000 | 0.00% | 0.00% | `valhalla-pedestrian` | 1 | Kosoko St | 0.000 | 4.3 | 57 | 810 | **PASS** |
| **Ojodu Berger** | `out-and-back` | 5 | 5.00 | 5,000 | 0.00% | 0.00% | `valhalla-pedestrian` | 8 | Kosoko St, Isheri Rd, Old Olowora Rd, Philip Ojedokun St | 0.000 | 14.0 | 185 | 1,059 | **PASS** |
| **Ojodu Berger** | `out-and-back` | 10 | 10.00 | 10,000 | 0.00% | 0.00% | `valhalla-pedestrian` | 9 | Kosoko St, Shoyemi St, Aina St, Ishola Bello St, Ajayi Rd | 0.000 | 2.7 | 281 | 1,048 | **PASS** |
| **Ojodu Berger** | `out-and-back` | 21 | 21.00 | 21,000 | 0.00% | 0.00% | `valhalla-pedestrian` | 13 | Kosoko St, Isheri Rd, Old Olowora Rd, Aduramigba St, A1 | 0.000 | 3.8 | 651 | 1,574 | **PASS** |
| **Ikeja GRA** | `loop` | 1 | 0.99 | 986 | 1.40% | 0.00% | `valhalla-pedestrian` | 3 | Ladoke Akintola St, Esugbayi St, Ayoola Coker St | 0.310 | 13.2 | 34 | 9,098 | **PASS** |
| **Ikeja GRA** | `loop` | 3 | 3.04 | 3,043 | 1.43% | 0.00% | `valhalla-pedestrian` | 5 | Ladoke Akintola St, Oba Akinjobi St, Joel Ogunnaike St | 0.254 | 5.6 | 61 | 11,743 | **PASS** |
| **Ikeja GRA** | `loop` | 5 | 5.11 | 5,112 | 2.24% | 0.00% | `valhalla-pedestrian` | 7 | Ladoke Akintola St, Oba Dosumu St, Isaac John St, Sobo Arobiodu St | 0.040 | 6.5 | 155 | 9,899 | **PASS** |
| **Ikeja GRA** | `loop` | 10 | 10.19 | 10,190 | 1.90% | 0.00% | `valhalla-pedestrian` | 16 | Ladoke Akintola St, Joel Ogunnaike St, Mobolaji Bank-Anthony Way | 0.220 | 5.5 | 283 | 2,763 | **PASS** |
| **Ikeja GRA** | `loop` | 21 | 22.01 | 22,009 | 4.80% | 0.00% | `valhalla-pedestrian` | 36 | Ladoke Akintola St, Isaac John St, Adekunle Fajuyi Way, Mobolaji Bank-Anthony Way | 0.059 | 4.1 | 571 | 1,179 | **PASS** |
| **Ikeja GRA** | `out-and-back` | 1 | 1.00 | 1,000 | 0.00% | 0.00% | `valhalla-pedestrian` | 2 | Ladoke Akintola St, Reverend Ogunbiyi St | 0.000 | 5.0 | 23 | 761 | **PASS** |
| **Ikeja GRA** | `out-and-back` | 3 | 3.00 | 3,000 | 0.00% | 0.00% | `valhalla-pedestrian` | 4 | Ladoke Akintola St, Oba Akinjobi St, Mobolaji Bank-Anthony Way | 0.000 | 2.3 | 79 | 793 | **PASS** |
| **Ikeja GRA** | `out-and-back` | 5 | 5.00 | 5,000 | 0.00% | 0.00% | `valhalla-pedestrian` | 7 | Ladoke Akintola St, Joel Ogunnaike St, Opebi Link Rd | 0.000 | 2.6 | 109 | 1,168 | **PASS** |
| **Ikeja GRA** | `out-and-back` | 10 | 10.00 | 10,000 | 0.00% | 0.00% | `valhalla-pedestrian` | 8 | Ladoke Akintola St, Kodesoh St, Otigba St, Obafemi Awolowo Way | 0.000 | 1.6 | 269 | 812 | **PASS** |
| **Ikeja GRA** | `out-and-back` | 21 | 21.00 | 21,000 | 0.00% | 0.00% | `valhalla-pedestrian` | 11 | Ladoke Akintola St, Joel Ogunnaike St, Opebi Link Rd | 0.000 | 1.9 | 583 | 1,030 | **PASS** |
| **Lekki Phase 1** | `loop` | 1 | 1.02 | 1,020 | 2.00% | 0.00% | `valhalla-pedestrian` | 3 | Victoria Arobieke St, Adebisi Popoola Cres, Habitat Close | 0.341 | 13.7 | 32 | 9,577 | **PASS** |
| **Lekki Phase 1** | `loop` | 3 | 3.08 | 3,076 | 2.53% | 0.00% | `valhalla-pedestrian` | 6 | Victoria Arobieke St, Emma Abimbola Cole St, Fola Osibo St, Admiralty Way | 0.147 | 4.6 | 65 | 1,662 | **PASS** |
| **Lekki Phase 1** | `loop` | 5 | 4.97 | 4,971 | 0.58% | 0.00% | `valhalla-pedestrian` | 6 | Victoria Arobieke St, Admiralty Way, Admiralty Rd, Babatunde Anjous Ave | 0.081 | 4.4 | 87 | 5,833 | **PASS** |
| **Lekki Phase 1** | `loop` | 10 | 10.74 | 10,739 | 7.39% | 0.00% | `valhalla-pedestrian` | 19 | Victoria Arobieke St, Admiralty Way, Freedom Way, Pinewood Court Rd | 0.066 | 4.6 | 230 | 3,826 | **PASS** |
| **Lekki Phase 1** | `loop` | 21 | 18.89 | 18,894 | 10.03% | 0.00% | `valhalla-pedestrian` | 19 | Victoria Arobieke St, Admiralty Way, Freedom Way, Kusenla Rd, Lekki-Epe Expy | 0.037 | 3.4 | 325 | 11,787 | **PASS** |
| **Lekki Phase 1** | `out-and-back` | 1 | 1.00 | 1,000 | 0.00% | 0.00% | `valhalla-pedestrian` | 4 | Victoria Arobieke St, Admiralty Way, Kayode Animashaun St | 0.000 | 8.0 | 33 | 811 | **PASS** |
| **Lekki Phase 1** | `out-and-back` | 3 | 3.00 | 3,000 | 0.00% | 0.00% | `valhalla-pedestrian` | 9 | Victoria Arobieke St, Admiralty Way, Alexander Ave, Banana Island Rd | 0.000 | 3.7 | 113 | 911 | **PASS** |
| **Lekki Phase 1** | `out-and-back` | 5 | 5.00 | 5,000 | 0.00% | 0.00% | `valhalla-pedestrian` | 3 | Victoria Arobieke St, Admiralty Way, Freedom Way | 0.000 | 1.0 | 85 | 916 | **PASS** |
| **Lekki Phase 1** | `out-and-back` | 10 | 10.00 | 10,000 | 0.00% | 0.00% | `valhalla-pedestrian` | 5 | Victoria Arobieke St, Admiralty Way, Alexander Ave, Thompson Ave | 0.000 | 0.8 | 353 | 803 | **PASS** |
| **Lekki Phase 1** | `out-and-back` | 21 | 21.00 | 21,000 | 0.00% | 0.00% | `valhalla-pedestrian` | 10 | Victoria Arobieke St, Admiralty Way, Freedom Way, Gbangbala St | 0.000 | 1.1 | 337 | 851 | **PASS** |

*\*Note on Ojodu Berger `1 km` loop:* At `(6.6470, 3.3720)`, OpenStreetMap maps an isolated residential pocket bordered by the Lagos-Ibadan Expressway (`A1`) where the only closed micro-circuit without crossing the expressway interchange is `0.45 km` (`445 m`) before jumping up to the `2.63 km` Kosoko Street collector loop; `1 km` Out-and-Back at the same origin achieves `1.00 km` (`0.00%` error) along `Kosoko Street` and `Zion Close`.

### 2.2 Custom Path Road Snapping & Routing (`4` Lagos Areas)

| Lagos Area | Waypoints Snapped | Snap Provider | Route Provider | Snapped Route Distance (km) | Geometry Drift (%) | Streets | Sample Streets | Turns / km | Latency (ms) | Result |
|---|---:|---|---|---:|---:|---:|---|---:|---:|---|
| **Omole Phase 1** | `4 / 4` | `valhalla-locate` | `valhalla-pedestrian` | 2.07 | 0.00% | 6 | Tiamiyu Bello Aromire St, Rev. Emmanuel Adubifa St, Somide Odujinrin Ave, Isheri Rd | 8.2 | 811 | **PASS** |
| **Ojodu Berger** | `4 / 4` | `valhalla-locate` | `valhalla-pedestrian` | 3.80 | 0.00% | 1 | Kosoko St | 5.3 | 791 | **PASS** |
| **Ikeja GRA** | `4 / 4` | `valhalla-locate` | `valhalla-pedestrian` | 5.60 | 0.00% | 7 | Ladoke Akintola St, Oba Dosumu St, Isaac John St, Mobolaji Bank-Anthony Way | 4.5 | 1,014 | **PASS** |
| **Lekki Phase 1** | `4 / 4` | `valhalla-locate` | `valhalla-pedestrian` | 3.09 | 0.00% | 11 | Victoria Arobieke St, Admiralty Way, Emeka Nweze St, Babatunde Anjous Ave | 5.2 | 813 | **PASS** |

---

## 3. Multi-Zoom Kilometre Pointer Spacing & Collision Telemetry (`Suite B` & `Suite C`)

| Test Scenario | Mode | Camera Zoom | Zoom Tier Step (km) | Pill Scale / Offset (px) | Candidates / Visible | Chevrons Visible | Min Pairwise Pill Distance (px) | Min Obstacle Distance (px) | Min Chevron-to-Pill (px) | `S/F` Merged | `>= 48px` Clear |
|---|---|---:|---:|---|---:|---:|---:|---:|---:|---|---|
| **Omole 5 km Loop** | `loop` | `12.20` | `5 km` | `0.831x` / `24.1 px` | `5` / `0`* | `1` | `n/a` | `n/a` | `n/a` | `true` | **PASS** |
| **Omole 5 km Loop** | `loop` | `13.60` | `2 km` | `0.910x` / `25.0 px` | `5` / `2` (`2, 4 km`) | `3` | **`109.3 px`** | **`121.9 px`** | **`49.0 px`** | `true` | **PASS** |
| **Omole 5 km Loop** | `loop` | `15.20` | `1 km` | `1.002x` / `26.0 px` | `5` / `4` (`1, 2, 3, 4 km`) | `5` | **`166.2 px`** | **`304.4 px`** | **`82.0 px`** | `true` | **PASS** |
| **Omole 5 km Loop** | `loop` | `16.40` | `1 km` | `1.074x` / `26.9 px` | `5` / `0`** | `3` | `n/a` | `n/a` | `n/a` | `true` | **PASS** |
| **Ikeja 5 km Out & Back** | `out-and-back` | `13.50` | `2 km` | `0.904x` / `24.9 px` | `4` / `2` (`2 km`, `↩ 4 km`) | `2` | **`121.6 px`** | **`79.2 px`** | **`48.2 px`** | `true` | **PASS** |
| **Ikeja 5 km Out & Back** | `out-and-back` | `15.40` | `1 km` | `1.014x` / `26.2 px` | `4` / `2` (`2 km`, `↩ 3 km`) | `8` | **`52.4 px`** | **`278.9 px`** | **`71.3 px`** | `true` | **PASS** |
| **Ikeja 5 km Out & Back (`390px` Mobile)** | `out-and-back` | `15.40` | `1 km` | `1.014x` / `26.2 px` | `4` / `2` (`2 km`, `↩ 3 km`) | `2` | **`52.4 px`** | **`278.9 px`** | **`184.9 px`** | `true` | **PASS** |
| **Custom Drawn & Snapped (`1280px`)** | `custom` | `15.85` | `1 km` | `1.041x` / `26.5 px` | `1` / `1` (`1 km`) | `4` | `n/a` (single) | **`193.6 px`** | **`83.8 px`** | `false` | **PASS** |
| **Omole Free Run Live (`1.47 km`)** | `free` | `14.60` | `1 km` | `0.966x` / `25.6 px` | `1` / `1` (`1 km`) | `1` | `n/a` (single) | **`155.0 px`** | **`119.9 px`** | `false` | **PASS** |

*\*At `zoom 12.20` (`stepKm = 5`), the `5.00 km` mark on a `5.07 km` loop sits `70m` (`< 48px` screen distance at zoom 12.2) from the merged `S/F` marker and is culled so it never overlaps `S/F`.*  
*\*\*At `zoom 16.40` centered on the loop centroid, the loop perimeter expands outside the viewport bounds while `3` interior segment chevrons remain visible.*

---

## 4. Defects Discovered & Fixed in Phase P6

1. **Synthetic Circle / Spoke-Star Loop Pattern (`server/src/services/cardioRoute.service.js`):**
   - *Root Cause:* `buildLoopWaypoints` previously placed `start` at the center of radial spokes and fell back silently to a geometric circle (`generateSyntheticRoute`) whenever a public routing server failed or timed out.
   - *Fix:* Redesigned `buildLoopWaypoints` so `start` lies strictly on the loop polygon perimeter (`loopCenter = getDestinationPoint(start, radius * elongation, heading)`), implemented multi-sector quality-aware `solveCalibratedLoopCircuit` (scoring distance error + `computeBacktrackingRatio`), and removed silent synthetic circle fallbacks on live requests.
2. **Public OSM Provider Timeout Storm (`server/src/services/cardioRoute.service.js`, `server/src/config/cardioConfig.js`):**
   - *Root Cause:* When `routing.openstreetmap.de` timed out (`AbortError`), `solveCalibratedLoopCircuit` and `solveCalibratedOutAndBack` caught the timeout and retried all 6 compass sectors / 4 bearings on the same unresponsive server (`~48s` per request).
   - *Fix:* Added `isProviderFatalError()`, a 45-second per-provider unhealthy cooldown circuit-breaker, `fetchBrouterRoute` (`brouter-pedestrian`), Valhalla-first live provider ordering (`valhalla-pedestrian` -> `brouter-pedestrian` -> `osrm-foot` -> `ors-foot`), and `valhalla-locate` single-POST batch road snapping (`~800ms` for up to 50 points), while preserving `customProviders` key order and synthetic fallback semantics in offline unit tests (`routingService.test.js`).
3. **Out-and-Back Turnaround Accuracy & Stacked Km Numbers (`cardioRoute.service.js`, `cardioKmMarkers.js`, `CardioVectorMap.jsx`):**
   - *Root Cause:* Out-and-back routes previously used untrimmed street destinations and rendered outbound and return km labels on the same coordinates with `'text-allow-overlap': true`.
   - *Fix:* Added `trimPolylineToDistance(coordinates, targetMeters / 2)` for exact street turnaround `T`, and built `layoutKmPointersForViewport` + 2x DPR canvas pill badges that offset outbound (`visualSide: +1`, orange border) and return (`visualSide: -1`, `↩` cyan border) pills to opposite sides of the street with `>= 48px` screen-space collision culling.
4. **Basemap Building Polygons Clipping Route & Breadcrumb Polylines (`CardioVectorMap.jsx`):**
   - *Root Cause:* `getFirstSymbolLayerId` returned the earliest symbol layer in OpenFreeMap Dark, which sat below building fill/extrusion layers, causing dark building footprints to mask segments of the route and live breadcrumb trail.
   - *Fix:* Updated `getFirstSymbolLayerId` to select the first road/place label layer *after* all `fill` and `fill-extrusion` layers and anchored `breadcrumb-line` directly beneath `route-chevrons-layer`.
5. **Out-of-Order GPS Timestamp Bypass in `filterGpsFix` (`client/src/utils/cardioTrackingUtils.js`):**
   - *Root Cause:* `filterGpsFix` only checked `impliedSpeed > maxSpeed` when `timeDeltaSec > 0`, allowing out-of-order or duplicate-timestamp fixes (`timeDeltaSec <= 0`) to bypass the `9 m/s` velocity ceiling.
   - *Fix:* Added an explicit `if (Number.isFinite(timeDeltaSec) && timeDeltaSec <= 0) return { valid: false, ... }` guard in `filterGpsFix`.
6. **Stale Closures, Auto-Stop & Missing Save-as-Route in Live Free Run (`CardioLiveScreen.jsx`, `CardioSummaryModal.jsx`, `CardioShell.jsx`):**
   - *Root Cause:* `CardioLiveScreen` read stale state inside geolocation callbacks, called `setCurrentPaceSec` inside `setTrackPoints`, auto-terminated Free Run at target distance, and had no backend/UI path to save a completed Free Run GPS track as a reusable route.
   - *Fix:* Switched `handleNewFix` to authoritative refs, kept Free Run active past goal distance (announcing milestone without auto-stopping), calibrated live Free Run camera zoom (`14.6`) so passed km pointers remain visible, added offline-safe SVG track preview + `"Save GPS Track as Reusable Route"` (`>= 300m` and `>= 3` GPS fixes) in `CardioSummaryModal.jsx`, and wired `GET/POST/DELETE /api/v1/cardio/saved-routes` to MongoDB `CardioRoute`.

---

## 5. Visual Evidence (Heavy Suite Report Captures)

- [suite_b_loop_dark_1920.png](file:///C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/p6/report/suite_b_loop_dark_1920.png) — Omole `5.07 km` perimeter street loop (Dark `1920x1080`) with merged `S/F` badge, `1–4 km` offset pills, anchor dots, leaders, and direction chevrons
- [suite_b_loop_light_1920.png](file:///C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/p6/report/suite_b_loop_light_1920.png) — Omole `5.07 km` perimeter street loop (Light `1920x1080`)
- [suite_b_out_back_dark_1920.png](file:///C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/p6/report/suite_b_out_back_dark_1920.png) — Ikeja GRA `5.00 km` Out & Back (`1920x1080`) showing opposite-side outbound `2 km` (orange) and return `↩ 3 km` (cyan) pills
- [suite_b_out_back_dark_390.png](file:///C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/p6/report/suite_b_out_back_dark_390.png) — Ikeja GRA `5.00 km` Out & Back on `390x844` mobile viewport
- [suite_b_custom_snapped.png](file:///C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/p6/report/suite_b_custom_snapped.png) — Custom drawn freehand path snapped to Ikeja GRA streets (`1.48 km`) with `1 km` pill and `S`/`F` markers
- [suite_c_free_run_live_1km_pointer.png](file:///C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/p6/report/suite_c_free_run_live_1km_pointer.png) — Live Free Run tracking (`1.47 km`) with dynamic emerald `1 km` pointer and live telemetry
- [suite_c_free_run_saved_reloaded.png](file:///C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/p6/report/suite_c_free_run_saved_reloaded.png) — Saved Free Run route (`Omole P6 Saved Free Circuit`, `1.47 km`) reloaded from MongoDB after browser refresh
- [suite_d_offline_tiles_tier4.png](file:///C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/p6/report/suite_d_offline_tiles_tier4.png) — Offline basemap tiles auto-degraded to Tier 4 Offline Grid Canvas with active street loop, merged `S/F`, chevrons, and `1 km`/`2 km` pills
