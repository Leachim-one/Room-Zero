# Igbo Module Improvement Plan (TG5)

> **STOP Gate 2 Status:** This document is a researched architectural plan only. No model fine-tuning, ASR/TTS weight downloads, or bulk dataset mirroring has been executed in TG5. All safe interim UX/telemetry improvements in TG5 operate strictly on existing MongoDB items, rule-based orthographic logic, and per-user SM-2 SRS cards.

---

## 1. Current State & Honest Gaps

Today, White Room's Igbo module (`/languages` -> Igbo tab) includes:
- `IgboItem` MongoDB catalog (levels 1–7, `word | phrase | sentence`, optional `audioUrl`, `notes`, `verified` boolean defaulting to `false` for user/AI-created entries).
- `recordShadowingAttempt`: user self-rates `1-5` after listening and recording locally via `MediaRecorder`, feeding an SM-2 review interval (`IgboProgress`).
- Three interactive drills: **Listen & Pick**, **English Prompt to Typed Igbo** (tolerance for omitted tones while flagging `tonesMissing: true`), and **Phrase Builder**.
- Sub-dot & tone diacritic button bar (`ị, ọ, ụ, ṅ, á, à, é, è, í, ì, ó, ò, ú, ù`).
- **TG5 Interim Enhancements (shipped safely now):**
  - Explicit `"Unverified — Verify with Native Speaker"` vs `"Verified"` badges across Shadowing, Drills, and Vocabulary Bank.
  - Tone/diacritic helper bar added directly inside the *Add Igbo Vocabulary Item* modal.
  - Automatic routing of missed drills and low-rated (`< 3`) shadowing items into the user's personal SM-2 **Missed Words SRS Deck** (`language: 'igbo'`), plus a dedicated `Personal Igbo SRS Deck` tab.
  - Unified TG0 `ProgressEvent` emission (`module: 'igbo'`) on shadowing and drill completions.

### Core Linguistic & Technical Gaps Remaining
1. **Sparseness of Native Audio:** Many user-added and seeded entries have no `audioUrl`, and generic browser `SpeechSynthesis` lacks native Igbo (`ig-NG`) voices on almost all Android, iOS, and desktop platforms.
2. **Tonal Phonology Sensitivity:** In Igbo, tone and sub-dot diacritics change lexical meaning entirely (e.g., *ákwá* = cry, *àkwà* = bed, *ákwà* = cloth, *àkwá* = egg). Generic LLMs frequently drop tone marks, conflate sub-dotted vowels (`ọ/o`, `ụ/u`, `ị/i`), or mix dialectal spellings (Central Standard Igbo vs Onitsha/Owerri variants).
3. **Lack of Objective Pronunciation Feedback:** Shadowing currently relies solely on learner self-rating (`1-5`) rather than acoustic/tonal comparison against reference pitch contours.

---

## 2. Architecture Options Evaluated

### Option A — Curated Open Datasets + Dictionary API + Native Audio Clips
- **Sources Researched:**
  - **Nkọwa Okwu / Igbo API (`igboapi.com`):** Open-source (`Apache-2.0` server codebase `nkowaokwu/igbo_api`), multi-dialectal Igbo-English dictionary funded by community grants (e.g., Lacuna Fund), offering definitions, parts of speech, tone-marked orthography, example sentences, and human-recorded audio URLs. Free developer access provides ~2,500 requests/day via API key (`IGBO_API_KEY` in server `.env`).
  - **Mozilla Common Voice (Igbo) & Knowledge 4 All / NaijaVoice:** Crowdsourced multi-dialect speech recordings under `CC0` public-domain licensing (hundreds of hours of gender-balanced clips).
  - **Masakhane (`AfricanNLP`) & Wiktionary (`CC-BY-SA`):** Open community corpora for Igbo translation, NER, and headword lookup.
- **How it works in White Room:** Server queries Igbo API on demand (with MongoDB TTL caching, mirroring TG4's `DictionaryWord` pattern) or pre-loads small curated level packs (`audioUrl` streamed as compressed MP3/Opus ~15–40 KB per phrase). Community/LLM entries stay `Unverified — Verify with Native Speaker` until confirmed against a cited source or native speaker.

### Option B — Fine-Tuned Open-Weight TTS & ASR Models
- **Models Researched:**
  - **Meta MMS (`facebook/mms-tts-ibo` VITS & `facebook/mms-1b-all` wav2vec2):** Covers `ibo` across TTS synthesis and wav2vec2 ASR; community fine-tunes exist on Hugging Face (e.g., `NCAIR1/Igbo-ASR`, `chimezie90/igbo-asr-mms`, `Shinzmann/soro-tts-ibo`). Requires `HF_TOKEN` for Hugging Face Inference API or dedicated GPU hosting.
  - **YarnGPT (`yarngpt.ai` / community HF weights):** West-African-accented Voice AI supporting Igbo, Yorùbá, Hausa, and Nigerian Pidgin TTS with natural Nigerian cadence. Free tier / paid API plans or self-hosted GPU checkpoints.
  - **Whisper Fine-Tunes:** Large encoder-decoder ASR models (`~500 MB–3 GB` weights) capable of word-level transcription, though still prone to stripping tone diacritics unless trained explicitly on tone-marked transcripts.
- **Constraints:** Hosting GPU models in-app violates lightweight single-server MERN simplicity and incurs GPU inference cost or cold-start latency (`2–15 s` on serverless Hugging Face endpoints). Downloading checkpoints requires significant storage (violates STOP Gate 2 without explicit user authorization).

### Option C — Prompt-Engineered LLM (Groq) + Rule-Based Phonetic/Orthographic Engine
- **How it works in White Room:** Uses Groq LLM (`llama-3.3-70b-versatile` via TG1 caching & rate-limit resilience) for contextual explanations, morphology notes, and draft example sentences, combined with deterministic Unicode NFD + sub-dot rules (`stripIgboTones`, `normalizeIgbo`, `evaluateTypedIgboAnswer`).
- **Risks:** LLMs are **not trustworthy ground truth** for Igbo tone marks or dialectal orthography. Without native human verification or dictionary grounding, LLM outputs must never be auto-labeled `Verified`. Furthermore, an LLM cannot hear audio recordings for shadowing evaluation.

---

## 3. Side-by-Side Comparison

| Dimension | (A) Dictionary API + Curated Clips (`Igbo API` / `Common Voice`) | (B) Fine-Tuned TTS/ASR (`Meta MMS` / `YarnGPT` / `Whisper`) | (C) Prompt-Engineered LLM (Groq) + Orthographic Rules |
| :--- | :--- | :--- | :--- |
| **Cost** | **Free** (`Apache-2.0` / `CC0` datasets; Igbo API free tier ~2,500 req/day) | **Free weights, paid/throttled inference** (serverless HF rate-limits; GPU hosting \$20–\$150+/mo or YarnGPT paid API) | **Free tier** via Groq (`TG1` dedup + cache keeps daily token spend minimal) |
| **Tone & Dialect Accuracy** | **Very High** (human-curated tones, Standard + regional dialects, real human pronunciation) | **Medium–High for voice cadence**, but ASR still drops tone diacritics unless tone-annotated | **Low–Medium** (rules exact for checking known items; LLM frequently mis-marks high/low tones) |
| **Latency** | **Fast (`50–250 ms`)** when cached in MongoDB; instant audio from CDN/local compressed Opus | **Slow on cold serverless (`2–15 s`)**, `400–1200 ms` warm API; heavy if local | **Fast (`300–900 ms`)** text-only via Groq + MongoDB cache; **0 ms** for rule checks |
| **Licensing** | Clean open licenses (`Apache-2.0`, `CC0`, `CC-BY-SA`) | Open-weight `CC-BY-NC-4.0` (Meta MMS — non-commercial research restriction!) or commercial API terms (YarnGPT) | Groq API ToS; generated text unverified until human review |
| **Offline Behaviour** | **Strong** once active level phrases & short Opus audio clips are cached in MongoDB/PWA cache | **Online-only** unless shipping multi-hundred-MB on-device models (impractical for web PWA) | **Text rules offline-ready** (`evaluateTypedIgboAnswer`); Groq explanations require network |
| **Nigerian Bandwidth Impact** | **Lowest** (`1–3 KB` JSON entries cached locally; compressed MP3/Opus audio `< 30 KB` per phrase) | **Medium–High** (WAV/PCM audio streams or round-trip mic audio uploads on unstable 3G/4G) | **Very Low** (`< 2 KB` JSON text payloads) |

> **Important License Finding:** Meta's `facebook/mms-*` checkpoints carry **CC-BY-NC-4.0** (non-commercial) licensing, whereas Nkọwa Okwu's `igbo_api` is **Apache-2.0** and Mozilla Common Voice datasets are **CC0**. Any production redistribution must respect these distinctions.

---

## 4. Recommended Phased Hybrid Approach

Adopt a **3-Phase Hybrid Strategy** prioritizing **Nigerian bandwidth resilience, native accuracy, and zero upfront cost**:

### Phase 1 — Grounded Dictionary + Verified Native SRS (Immediate / Safe)
1. **Rule-First Orthographic Engine + Personal SM-2 SRS (Completed in TG5):** Keep deterministic Unicode checks (`evaluateTypedIgboAnswer`) enforcing Standard Igbo sub-dots (`ị, ọ, ụ, ṅ`) while tolerating omitted tones with an explicit `Tones Missing` flag and routing weak items to the user's personal `MissedWord` SM-2 deck.
2. **Optional Nkọwa Okwu Igbo API Connector (Needs `IGBO_API_KEY`):** Add an optional server-side lookup adapter (`server/src/services/igbo.service.js`) that queries `https://igboapi.com/api/v1/words` **on user lookup**, persists results in MongoDB (`IgboItem` + `audioUrl` cache), and tags source dialect + `"Verified (Nkọwa Okwu)"`. Zero bulk mirroring; strictly cached per word.
3. **Human Verification Gate:** Every user-added or Groq-assisted suggestion starts `verified: false` (`"Unverified — Verify with Native Speaker"`), and only an explicit verification action marks it `verified: true`.

### Phase 2 — Lightweight Audio & Native TTS Fallback (User-Approved Later)
1. **Native Speaker Audio Clips First:** Prefer short, compressed Opus/MP3 clips cached on demand (either recorded by native speakers in the user's circle via White Room's built-in recorder or linked from Igbo API / CC0 Common Voice).
2. **On-Demand Synthetic TTS Fallback (Only if User Supplies Key):** When an unverified/personal item has no native clip, offer a `"Generate Preview Audio"` button backed by YarnGPT or Hugging Face Inference (`facebook/mms-tts-ibo`, cached after generation so bandwidth is used once per phrase). Clearly label generated clips as `Synthetic Preview Audio`.

### Phase 3 — Acoustic Pitch Contour Comparison (No Heavy ASR Required)
Instead of sending every shadowing attempt to a `1 GB+` ASR model on a slow connection:
- Compute lightweight **client-side fundamental frequency ($F_0$) pitch contours** in Web Audio API for both reference audio and learner recording, visualizing High vs Low pitch movement side-by-side (`100%` offline, zero server GPU cost, ideal for Igbo tone training).
- Only add full Whisper/MMS ASR grading if explicitly requested under STOP Gate 2 later.

---

## 5. Required Environment Variables (Future Opt-In Only)
None required today for TG5 interim features. If Phase 1B / Phase 2B APIs are enabled later:
- `IGBO_API_KEY` — Free developer key from Nkọwa Okwu (`igboapi.com`) for on-demand Igbo dictionary + audio lookups.
- `YARNGPT_API_KEY` or `HF_TOKEN` — Optional future TTS fallback key (subject to STOP Gate 2 & provider license review).
