# Map of the Heavens — Personalized Chart & App Guided Tour Pipeline (V3.1 Architecture)

**Status:** Backend, Compiler, 4-Level QA Gate & Live Audio Proof Verified (`heavens/src/app.js` UI wiring deferred cleanly until integration merge)  
**Scope:** End-to-end architecture, retrospective of Kyle's V1–V4 build & explainer videos, 4-Layer Quality System (3-Level QA + Tier 4 Executive Prompt-Adherence & Accuracy Overseer), Personalized Chart + App Tour Compiler, Gemini 3.8 Flash TTS (`Leda`) + `gemini-transcribe-1` Beat-Lock API Stack, and Supabase Account Delivery.

---

## 1. Retrospective: How We Built Kyle's Guide & What We Had to Fix to Lock Animations In

Before generalizing to *any* user, every hard-won fix from building Kyle's 6-module guide (`heavens/src/ui/guided-tour-data.js`, conversation `3c973d6b`, `GUIDED_INSTRUMENT_SPEC.md`, `REVIEW.md` Rounds 6–11) and our *Instruments of the Sky* explainer videos (`video-studio/STUDIO_BIBLE.md`, `video-studio/AGENT_ROSTER.md`) MUST be baked into the personalized pipeline as non-negotiable invariants — never re-learned the hard way.

### A. Animation, Camera & Viewport Locking Fixes (From Kyle's Guide)
| Failure Observed During Kyle's Build | Root Cause | Locked Invariant Baked Into Personalized Pipeline |
|---|---|---|
| **Outer circle jumped/shrunk on zoom** | Zooming camera directly resized the visible sky disc and blew labels off-screen | **Locked Bezel + Internal Aperture Lens (`guided-camera.js`):** `#poster-viewport-slot` stays clipped to a fixed pixel circle (`deltaPx === 0`); internal starfield smoothly zooms `1.0× → 2.4×` via `easeInOutCubic` / `easeInOutQuint` with radial pan clamping (`computeMaxAperturePan`) so zero blank margin ever shows. |
| **Laggy, jumpy frame-1 snaps on planet switches** | Exponential snaps (`1 - exp(-5.4 * dt)`) and hidden sidebar/print DOM rebuilds during playback | **Smooth S-Curve LST Slew + 60fps Bypass:** All LST rotations use `shortestModularDelta` S-curves; sidebars and print-plate builders pause while `isGuidedTourOpen` is true; gentle exhale to `zoom: 1.0` on step end. |
| **30° slices & angles drawn off-screen** | Camera pointed at zenith while aspect/sign sat near the horizon | **Framing Guarantee:** Real-date beats (`beat.realDate`) call `applyGuidedRealDate` to slew the 3D sky directly onto the live planet & natal target inside `r <= 0.78`; aperture zoom/pan smoothly frames visible focal targets (`resolveGuidedCameraFocusUv`). Note: when wiring generic non-`realDate` personalized beats into `app.js`, also slew LST (`setGuidedSkyTargetLons`) whenever the target planet/sign lies below the local horizon! |
| **Constellations didn't light up when named** | Planet highlight ran without host constellation isolation | **Host Constellation Lock:** Whenever a planet or zodiac sign is referenced on a `realDate` or spotlight beat, `applyGuidedBeat` automatically isolates the planet AND its host zodiac constellation (`replaceAtlasStack`). |
| **Static/inverted 2D Sky Compass** | Birth Sun arm flipped upside-down and live planet snapped instead of gliding | **Zero-Inversion Progressive `aspect_hinge` Portal (`guided-instrument-collar.js`):** Earth fixed at center, user's Birth anchor permanently locked at 12 o'clock, live planet glides smoothly clockwise (`fromAngleDeg → angleDeg` over `glideSec`) through progressive `storyStage` cues (`intro → earth → gold_arm → blue_arm → arc_chords → conjunction/sextile/square/trine/opposition`). |
| **Exterior collar text clipped or upside-down** | Labels overlapped needles, bottom dock, or rendered inverted on bottom arc | **Core-Facing Upright Rim (`addCurvedRimLabel`):** 7 declarative exterior collar modes (`dual_layer`, `degree_tracker`, `houses_dial`, `aspect_vernier`, `pace_compare`, `precession_dial`, `element_triad`) with automatic bottom-arc upright flip, capped inward needle tails, `<= 36`-char compact sky callout pills (`270px` box), and dynamic open-gap title placement for `element_triad`. |
| **Audio-to-animation drift & premature snaps** | Hand-guessed `atFrac` values drifted several seconds off Leda's voice | **Word-Level Timestamp Beat-Lock (`gemini-transcribe-1`):** Every beat carries an exact `anchorPhrase` aligned against `word_info[]` timestamps (with Unicode & ordinal normalization `"14th"` ↔ `"14"` ↔ `"fourteenth"`) and a **`-0.30s` anticipation lead** so transitions ease in *with* Leda's voice. Speed selector (`0.85× / 1× / 1.25×`) scales `audioEl.playbackRate` and animation `dtSec` in lockstep. |
| **Transport bugs (long pause fail, Prev wrap at Step 1)** | Browser evicted paused audio buffer; `advanceGuidedStep(-1)` wrapped modulo to Lesson VI | **Hardened Transport:** Step 1 `Prev` strictly disabled (`aria-disabled="true"`), pause snapshots exact `audioEl.currentTime`, resume reloads cleanly if `readyState === 0` or stalled, and Field Notebook legends/diagrams/formulas remain click-to-retrigger even while paused. |
| **Static Text Atlas wipe / missing Tonight cartouche** | Changing daily/real-date labels dirtied the static `textAtlas` shelf | **Dynamic Atlas Isolation (`staticEpoch === 0`):** Changing cartouche strings route to `dynTextAtlas` (`2048×512`) so real-date time-travel jumps never corrupt static star/frame lettering. |

### B. Pedagogy & Storytelling Fixes (From Kyle's Guide + Explainer Videos)
1. **Never explain astrology in the abstract — anchor every concept to REAL dates on the user's OWN chart:**
   - Kyle's breakthrough moment (`3c973d6b`, step 890): *"Find specific dates that would have happened and call those out... switching dynamically back and forth between the simplified Sky Compass and the actual star map."*
   - **For ANY user:** `personal-guide-compiler.js` precomputes a 365-day ephemeris grid (`< 60 ms`) to discover **that user's own diverse, exact upcoming transit dates** (Conjunction `0°`, Sextile `60°`, Square `90°`, Trine `120°`, Opposition `180°`, Fast Moon Return within 29 days, and an outer-planet Retrograde/Station window).
2. **Hard Division of Labor from `video-studio/STUDIO_BIBLE.md` — Zero AI Hallucination on Precision:**
   - Just as the explainer videos NEVER let generative video invent astrolabe gears or star positions, our personalized guide pipeline **NEVER lets an LLM compute or guess a planet's sign, degree, house, aspect angle, orb, or transit date**.
   - **Math & Ephemeris Engine** (`ephemeris.js` + `astrology.js`) computes 100% of placements, honest Noon-chart 10-planet element tallies, and real transit dates deterministically.
   - **Optional Polish (`gemini-4-hydrogen`)** ONLY smooths conversational phrasing around locked astronomical facts — and automatically reverts if ANY locked sign, degree, date, element, or beat anchor phrase is altered.
3. **Plain-English 101 Progression + Personalized App Mastery:**
   - Greets the user by name (Unicode- and honorific-safe: `"Maya"`, `"José"`, `"美咲"`, `"Dr. Patel"`, `"Chris’"`).
   - Walks through **how their chart works** AND **how to use Map of the Heavens** (Tonight vs. Birth Sky, Daily Reading, 30-Day Monthly Outlook & Timeline citing their real `< 29d` Moon Return, Brass Compass, Sky Veils & Engraved Themes, Tap-outside-the-circle Full Starfield, and On-Device Privacy Shield).
4. **Locked Master Narrator Voice (`Leda`):**
   - Model: **`gemini-3.8-flash-tts`** via `POST /v1beta/interactions` (`stream: false`, `store: false`, `Api-Revision: 2026-05-20`).
   - Voice: **`Leda`** with locked close-mic `speech_metadata` style (never switches voices; never falls back to OS `window.speechSynthesis`).

---

## 2. End-to-End Personalized Pipeline Architecture (Any Name -> Voice -> Account)

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│ 1. ON-DEVICE ASTRONOMICAL ENGINE (Browser / Capacitor iOS & Android)        │
│    User enters Display Name + Birth Date / Time (or Noon) / Birthplace      │
│    • Birth profile stays local-only by default (Zero-DB-PII Privacy Shield) │
│    • computeBirthChart() + precomputed 365-day transit scanner (< 60 ms)    │
│    • personal-guide-compiler.js compiles 4-Module Personalized Chart +      │
│      App Tour (kind: "natal_transits", zero raw birthdates in manifest!)    │
│    • Computes non-reversible chartSignature ("leda_<16hex>")                │
└───────────────────────────────────┬─────────────────────────────────────────┘
                                    │ Zero-PII compiled tour + derived chartFacts
                                    │ + Supabase Auth Bearer JWT (required!)
                                    ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│ 2. SERVERLESS GENERATION & ALIGNMENT STACK (Vercel /api/heavens-*)          │
│                                                                             │
│  POST /api/heavens-leda-narration      POST /api/heavens-personal-guide     │
│  (Single-step live TTS + sync)         (Full multi-module tour -> Account)  │
│    ├─► Fail CLOSED (503) if Supabase store unconfigured; 401 if unsigned    │
│    ├─► Verify Supabase Auth JWT + Entitlement (paid enforced by default!)   │
│    ├─► Composite cache lookup `(cache_key, script_hash, voice_id)`          │
│    │     (prevents displayName collisions & alignBeats=false poisoning)     │
│    ├─► Optional `gemini-4-hydrogen` fact-locked warm script polish          │
│    ├─► `gemini-3.8-flash-tts` (`Leda`, `stream:false`, `store:false`)       │
│    ├─► WAV RIFF parser + RMS/peak silence validator                         │
│    ├─► `gemini-transcribe-1` (`verbatim` + `word` timestamps, UTF-8 safe)   │
│    └─► `beat-aligner.cjs` maps `word_info[]` -> `beats[i].atFrac` (-0.30s)  │
└───────────────────────────────────┬─────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│ 3. MANDATORY 4-LEVEL QA & OVERSIGHT GATE (heavens/server/guide-qa-gate.cjs) │
│    • Tier 1 — Schema, Engine Contract, Zero-Leakage & Zero-DB-PII Auditor   │
│    • Tier 2 — Astronomical Ephemeris, Noon-Chart & Orbital Fact-Lock        │
│    • Tier 3 — Audio Integrity, Voice Lock & Beat-Sync Enforcer (>= 60%)     │
│    • Tier 4 — Executive Prompt-Adherence, Pedagogy & Quality Overseer       │
│    (Any Tier 1–4 VETO returns HTTP 422 and blocks account delivery)         │
└───────────────────────────────────┬─────────────────────────────────────────┘
                                    │ Signed-off QA receipt + aligned manifest
                                    ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│ 4. ISOLATED HEAVENS SUPABASE DELIVERY (muhoktuvudgtrtavrtmq.supabase.co)    │
│    • Upload audio -> Private Storage `heavens-leda-audio/ephemeral/...`     │
│    • Cache row    -> `public.leda_audio_cache` (composite PK + TTL)         │
│    • Account row  -> `public.personalized_guides` (stores canonical         │
│                      `storagePath`; re-signs fresh 6h URLs on every GET!)   │
│    • Storage cleanup -> `purgeExpiredAudioBlobs()` via Storage REST API     │
│    • Full GDPR/Apple 5.1.1(v) support (`export_own_data`, `delete_own_...`) │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Built Stack & Module Inventory

| Layer | File | Purpose |
|---|---|---|
| **Client Compiler** | `heavens/src/ui/personal-guide-compiler.js` | Compiles ANY user's name + birth chart into a full 4-module (12-step) Personalized Chart & App Guided Tour (`kind: "natal_transits"`, `< 60 ms` 365-day ephemeris scan, honest Noon-chart 10-planet tally, Zero-DB-PII manifest, `anchorPhrase` per beat). |
| **Client Delivery Bridge** | `heavens/src/ui/personal-guide-client.js` | Browser/Capacitor client for `/api/heavens-leda-narration` & `/api/heavens-personal-guide`; attaches Supabase JWT, tracks signed URL `expiresAt`, decouples `AbortSignal`, surfaces `UNAUTHORIZED`/`ENTITLEMENT_REQUIRED`, supports `deleteAccountGuide`. |
| **Gemini Audio Engine** | `heavens/server/gemini-audio.cjs` | Zero-dependency Node.js REST client for `v1beta/interactions` (`stream: false`, `store: false`, `Api-Revision: 2026-05-20`): `gemini-3.8-flash-tts`, WAV chunk/RMS validator, `gemini-transcribe-1` (with UTF-8 byte-offset fallback), and fact-locked `gemini-4-hydrogen` polish. |
| **Word Beat Aligner** | `heavens/server/beat-aligner.cjs` | Unicode- & ordinal-safe matcher (`"April 14th"` ↔ `"April 14"` ↔ `"April fourteenth"`) aligning `word_info[]` or segment timestamps onto beat `anchorPhrases` with `-0.30s` anticipation lead. |
| **4-Level Runtime QA Gate** | `heavens/server/guide-qa-gate.cjs` | Automated Tier 1 (Schema/Leak/Zero-PII), Tier 2 (Astronomical/Noon/Orbital Fact-Lock), Tier 3 (Audio/Voice/Sync Enforcer), and Tier 4 (Unicode Prompt-Adherence & Pedagogy Overseer) before account delivery. |
| **Supabase Delivery Store** | `heavens/server/guide-delivery-store.cjs` | Fail-closed Auth JWT + entitlement verification, hardened path sanitizer, composite cache `(cache_key, script_hash, voice_id)`, anonymous `ephemeral/` storage paths, fresh URL re-signing on `GET`, Storage REST API blob purge, and memory test store. |
| **Serverless Endpoints** | `api/heavens-leda-narration.js` & `api/heavens-personal-guide.js` | Production Vercel endpoints (`maxDuration: 60` in `vercel.json`, static access to `/heavens/server`, `/supabase`, `/scripts` blocked with 404). |
| **Supabase Migration** | `supabase/heavens/002_personalized_guides_and_audio_cache.sql` | Adds `public.personalized_guides` (FK `public.users`), `public.leda_audio_cache` (composite PK), private `heavens-leda-audio` bucket, and updated GDPR/retention RPCs. |
| **Local CLI & Tests** | `scripts/build_personal_guide.mjs` & `heavens/tests/personal-guide-pipeline.test.mjs` | Local CLI builder (with `--live-tts` & `--reuse-audio`) + comprehensive automated test suite covering all personas, QA VETOs, wire contracts, security, and delivery. |

---

## 4. Environment Variables Required for Production Deployment (Vercel)

Set these on the Vercel project (`pathfindralpha`) for Map of the Heavens production:
- `GEMINI_API_KEY` — Google Gemini API key (paid tier, access to `gemini-3.8-flash-tts`, `gemini-transcribe-1`, `gemini-4-hydrogen`).
- `HEAVENS_SUPABASE_URL` — `https://muhoktuvudgtrtavrtmq.supabase.co` (dedicated isolated Map of the Heavens Supabase project).
- `HEAVENS_SUPABASE_SERVICE_ROLE_KEY` — Service role key for `muhoktuvudgtrtavrtmq.supabase.co`.
- `HEAVENS_ENFORCE_PAID_LEDA` — Defaults to **`true`** (fail-closed paid entitlement enforcement; only set `"false"` explicitly on non-production staging).
- `HEAVENS_LEDA_STORAGE_BUCKET` — Optional override (defaults to `heavens-leda-audio`).
- `HEAVENS_LEDA_PREVIEW_KEY` — Optional high-entropy (`>= 16` chars) owner/QA preview header key (`X-Heavens-Preview-Key`); returns ephemeral preview receipts without touching FK-bound `personalized_guides` rows.
- `HEAVENS_ALLOWED_ORIGINS` — Optional comma-separated extra CORS origins.

---

## 5. Exact Post-Lock Wiring Checklist for `heavens/src/app.js` & UI Modules

All new personalized stack files are completely decoupled from `heavens/src/app.js` to avoid merge conflicts. When wiring the live UI into `heavens/src/app.js` + `guided-tour-board.js`:

1. **Async Audio Fetch Guard (Zero Silent-Clock Drift or Step-Skip Race):**
   - Before awaiting `personalGuideClient.requestStepNarration(step)`, pause the fallback step clock (`guidedState.loadingAudio = true`) and capture `const token = guidedState.speechToken`.
   - On resolve, check `if (guidedState.speechToken !== token || !isGuidedTourOpen) return;`.
   - If `res.ok && res.audioUrl`, assign **`step.audioSource.audioUrl = res.audioUrl`**, call `applyAlignedBeatsToStep(step, res.alignedBeats, res.durationSec)`, clear `guidedState.loadingAudio = false`, and start `guidedAudio` playback + call `personalGuideClient.prefetchNextStep(activeGuidedLessons, guidedState.lessonIdx, guidedState.stepIdx)`.
   - If `!res.ok`, clear `guidedState.loadingAudio = false` and fall back seamlessly to timed `captioned_instrument` playback.
2. **Chart Profile Sync When Launching `openPersonalizedTour()`:**
   - Always call `applyBirthProfileUpdate(birthProfileOverride, { persistLocal: false, skipServerSync: true })` BEFORE `openGuidedTour(0, { lessonsOverride: tour.lessons })` if an override profile is passed, so the WebGL sky (`natal_core`, `horizon:east`) and Field Notebook match the tour's subject 1:1.
3. **Hardening 5 Remaining V1 Kyle Assumptions in `app.js` & `guided-tour-board.js` (Caught by Tier 2 QA):**
   - Guard `app.js:5467-5481` & `6895-6954` (`natal_transits` V1 staged reveal & today's `currentDailyBrief` beams) behind `activeGuidedLessons === GUIDED_LESSONS` when a personalized step is displaying a portal or future `realDate`.
   - In `app.js:4024-4038` & `4911-4912` (`element_triad` collar + mini-diagram), prefer `collarCfg.signIndices`, `collarCfg.element`, and `collarCfg.activeSign` before `step.signIndices` / `step.element` / `beat.legendKey`.
   - In `app.js:3920` (`degree_tracker` collar), respect `collarCfg.isRetrograde` / `collarCfg.motionDir` even when `activeSign` is set, and in `app.js:4895` pass `beat.realDate.orbDeg` instead of hardcoded `0.04`.
   - In `app.js:3526-3643`, call `setGuidedSkyTargetLons` for non-`realDate` personalized `planet:<Body>` / `sign_slice:<Sign>` beats whose target currently sits below the local horizon.
   - In `guided-tour-board.js`, parameterize `svgPersonalNatalRibbon` (respect `timeUnknown`), `svgSignSliceMini` (pass user's Sun sign vs contrast sign), and `renderInCircleRetrogradeOrrery` (pass `rxEv.planet` & `rxEv.sign` instead of hardcoded Jupiter/Leo).

---

## 6. Cost, Cache & Latency Budget Per Personalized User

| Mode | Steps | Approx. Words | Gemini 3.8 Flash TTS | Gemini Transcribe 1 | Total Est. Cost / User | Cache Strategy |
|---|---|---|---|---|---|---|
| **Full Personal Chart & App Tour (4 Modules)** | 12 steps | ~1,350 words (~8.7 min) | ~$0.03–$0.06 | ~$0.01 | **~$0.05 one-time** | 4-segment `cacheKey` (`leda_<sig>:YYYY-MM:personal_chart_and_app_tour:<clipId>`) + composite `(cache_key, script_hash, voice_id)` cached 30 days in `heavens-leda-audio` (re-plays = **$0**) |
| **Daily Leda Briefing** | 4 steps | ~420 words (~2.7 min) | ~$0.01–$0.02 | ~$0.003 | **~$0.015 / day** | 4-segment `cacheKey` (`leda_<sig>:YYYY-MM-DD:daily_leda:<clipId>`) cached 24h |
| **Monthly Leda 30-Day Outlook** | 4 steps | ~450 words (~2.9 min) | ~$0.01–$0.02 | ~$0.003 | **~$0.015 / month** | 4-segment `cacheKey` (`leda_<sig>:YYYY-MM-DD:monthly_leda:<clipId>`) cached 7 days |

**Latency UX:** Step 1 (`~100` words) synthesizes + aligns in **~3–5s**, so playback starts immediately on Step 1 while Steps 2..12 prefetch silently in the background via `personalGuideClient.prefetchNextStep()`.
