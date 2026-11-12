# ROOM ZERO: ASSET & MEDIA LICENSES LOG

This log tracks every third-party asset (3D model, mesh, texture, font, sound, video, or library) used in Room Zero's Body Forge and exercise visualization systems.

In accordance with Room Zero's strict licensing policy:
- Every asset must have a verified open/commercial license permitting redistribution of rendered output.
- No commercial library media may be scraped or imported without an explicit written license.

---

## 1. 3D Anatomical Base Model

| Field | Detail |
| :--- | :--- |
| **Asset Name** | MakeHuman / MPFB Continuous Athletic Mannequin (`athlete.glb`, `athlete.rig.json`) |
| **Original Author** | MakeHuman Community (MPFB 2 project) / Retopology by Ilyes Abd-Lillah |
| **Source URL** | https://github.com/makehumancommunity/mpfb2 / https://github.com/Ilyomix/lift |
| **Upstream Commit** | `afb9f530a7c2741dedb8df0ebae2e0b183caec21` |
| **License** | Creative Commons Zero (CC0 1.0 Universal - Public Domain Dedication) |
| **Commercial Use** | Unconditionally Permitted (Worldwide Public Domain) |
| **Modification / Derivatives** | Permitted (53-bone game engine skeleton, anonymous mannequin head retopology, 18 segmented anatomical muscle materials, procedural clay and emissive shader styling) |
| **Date Verified** | 2026-11-12 |
| **Usage** | Dev-only 3D baking pipeline (`tools/exercise-studio/models/athlete.glb`) to bake offline looping video assets. Excluded from production client bundle. |

---

## 2. Dev-Only Tooling & Encoding Binaries

| Field | Detail |
| :--- | :--- |
| **Tool Name** | Three.js (`three`) |
| **License** | MIT License |
| **Source URL** | https://github.com/mrdoob/three.js |
| **Usage** | Dev-only offline 3D scene construction and GLSL shader compilation in `tools/exercise-studio`. Not bundled in production client. |

| Field | Detail |
| :--- | :--- |
| **Tool Name** | FFmpeg via `ffmpeg-static` |
| **License** | LGPL 2.1+ / GPL 2+ |
| **Source URL** | https://ffmpeg.org / https://github.com/eugeneware/ffmpeg-static |
| **Usage** | Dev-only offline video transcoding and frame extraction (`H.264`, `yuv420p`, `WebP`). Executable binary never shipped to end-user clients. |

| Field | Detail |
| :--- | :--- |
| **Tool Name** | Playwright (`@playwright/test`) |
| **License** | Apache License 2.0 |
| **Source URL** | https://github.com/microsoft/playwright |
| **Usage** | Headless WebGL Chromium frame-stepping and automated video capture. |

---

## 3. Typography

| Field | Detail |
| :--- | :--- |
| **Font Family** | Inter |
| **Author** | Rasmus Andersson |
| **License** | SIL Open Font License 1.1 |
| **Source URL** | https://fonts.google.com/specimen/Inter |
| **Usage** | Application UI body font. |

| Field | Detail |
| :--- | :--- |
| **Font Family** | JetBrains Mono |
| **Author** | JetBrains |
| **License** | SIL Open Font License 1.1 |
| **Source URL** | https://fonts.google.com/specimen/JetBrains+Mono |
| **Usage** | Monospace headings, telemetry HUDs, phase tags, and labels. |


---

## 4. In-House Rendered Exercise Media (Full 69-Exercise Catalogue)

| Field | Detail |
| :--- | :--- |
| **Asset Type** | Looping MP4 videos, WebP posters, WebP keyframe stills, and JSON manifests |
| **Catalogue Coverage** | All 69 calisthenic exercises (`client/public/media/exercises/*`) |
| **Creation Method** | Procedurally synthesized in-house using the CC0 Athlete mannequin (`athlete.glb`) and analytical inverse kinematics solver (`athleteRig.js`, `exerciseRigs.js`) |
| **Licensing Status** | Original proprietary works rendered from CC0 public domain base assets |
| **Third-Party Scraping** | Strictly 0% (No external commercial exercise videos, YouTube rips, or exercise API assets used) |
| **Date Verified** | 2026-11-12 |
| **Output License** | Dedicated to Room Zero under CC0 1.0 Universal |
