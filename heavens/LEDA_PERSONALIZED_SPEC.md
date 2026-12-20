# Map of the Heavens — Personalized & Premium Leda Architecture Specification (V2)

**Status:** Runtime Compiler Implemented (`heavens/src/ui/leda-personalization.js`)  
**Engine Compatibility:** 100% Drop-in with V1 Guided Instrument Engine (`GUIDED_INSTRUMENT_SPEC.md`)  
**Premium Entitlement Tier:** `HEAVENS_PRICING.tiers.daily_oracle` (`featureKey: "daily_ai_oracle"`, `$3.99/mo` or `$29.99/yr`)

---

## 1. Unified Instrument Engine Reuse (V1 Course ↔ V2 Personalized Leda)

V1 (`GUIDED_LESSONS`, the 6-lesson Astrology 101 Course) and V2 (`Daily Leda`, `Monthly Leda`, and `Natal Intro`) do **not** run two separate renderers or UI shells. `heavens/src/ui/leda-personalization.js` compiles any user's live on-device chart (`computeBirthChart`), daily brief (`computeDailyNatalBrief`), and 30-day outlook (`scanOutlookAlerts` + lunation/transit scan) into the **exact declarative step/beat schema** already executed by the V1 Guided Instrument Engine:

| Engine Module | V1 Course (`GUIDED_LESSONS`) | V2 Personalized (`Daily Leda` / `Monthly Leda`) |
|---|---|---|
| **`guided-camera.js`** | Smooth S-curve internal aperture zoom (`1.0×`–`2.6×`) + LST slew with locked outer bezel | Reused 100% via verified `beat.camera.focus` tokens (`center`, `natal_core`, `live_planets`, `transit_beam`, `moon`, `horizon:east`, `planet:<Body>`, `sign:<Sign>`, `sign_slice:<Sign>`) |
| **`guided-instrument-collar.js`** | 7 exterior copperplate modes (`dual_layer`, `degree_tracker`, `houses_dial`, `aspect_vernier`, `pace_compare`, `precession_dial`, `element_triad`), `beat.pinnedCallouts`, + 3 in-circle mechanical portals (`planetary_pace`, `aspect_hinge` with `storyStage`, `retrograde`) | Reused 100% — Daily & Monthly beats emit exact `collar.mode`, `angleDeg`, `divisor`, `orbDeg`, `activeBody`, `pinnedCallouts`, and `portal.kind` / `portal.storyStage` (`intro`, `earth`, `gold_arm`, `blue_arm`, `arc_chords`, `conjunction`, `sextile`, `square`, `trine`, `opposition`) |
| **`guided-tour-board.js`** | Illuminated Field Notebook dock, bespoke copperplate legends (`renderLegendIcon`), progressive chalk reveal, clickable formulas & mini-diagrams (`natal_card`, `active_transit`, `rhythm_compare`, `retrograde_orbit`, `houses_wheel`, `elements_triad`) | Reused 100% — every compiled step emits native `EB Garamond` glyphs (zero OS emojis) and validated `diagramKind` + `legend` icon keys |
| **`app.js` Transport & Time-Travel** | Play/Pause/Resume recovery, `0.85×/1×/1.25×` pacing, scrubber beat ticks, first-step Prev guard, `applyGuidedRealDate(beat.realDate)` + `restoreGuidedRealDateIfActive()`, and `window.__heavens` controls (`openGuidedTour`, `closeGuidedTour`, `jumpToGuidedStep`, `seekGuidedStep`, `pauseGuidedTour`, `resumeGuidedTour`, `getGuidedState`) | Reused 100% — every Monthly Leda step and Daily Leda headline transit emits `beat.realDate` (`{ iso, dateLabel, liveBody, natalLon, aspectAngle, aspectName, headline, subline, natalLabel, natalSub, liveLabel, liveSub, natalShort }`), automatically jumping the 3D sky, centering the planets, drawing the live aspect beam, syncing the mini-diagram, pinning 3 de-collided callouts, and restoring the live clock via `restoreGuidedRealDateIfActive()` |

### Compiled Session Modes (`LEDA_SESSION_MODES`)
- **`course_v1`** — Static 6-lesson Sky & Astrology 101 curriculum (`GUIDED_LESSONS`, pre-rendered studio MP3s).
- **`daily_leda`** — 4-step daily personalized briefing:
  1. *Your Birth Sky Foundation* (`dual_layer`, Gold birth diamonds vs Cyan live sky; explicit Noon-chart handling when `timeUnknown` is true).
  2. *Today’s Tightest Live Transit* (`aspect_vernier` + `aspect_hinge` / `planet:<Body>` + `transit_beam`, exact orb & plain-English guidance).
  3. *Secondary Active Aspect / Lunar Mood* (`pace_compare` + `degree_tracker` + `planetary_pace`, exact timing window in hours/days).
  4. *Your Actionable Daily Takeaway* (`dual_layer`, dominant element + daily synthesis).
- **`monthly_leda`** — 4-step 30-day time-traveling outlook:
  1. *30-Day Sky Horizon* (`beat.realDate` anchored to window start).
  2. *Peak Personal Transit Window* (`beat.realDate` jumps 3D star map to tightest 30-day transit day).
  3. *Retrograde, Station, or Outer-Planet Tide* (`beat.realDate` jumps to exact station/Rx date from `scanOutlookAlerts`, or slow Jupiter/Saturn chapter).
  4. *Lunar Reset & Closing Compass* (`beat.realDate` jumps to the month's exact New/Full Moon sign & house).
- **`natal_intro`** — 3-step personalized Birth Sky Blueprint (Sun & Moon, Rising/12 Houses or Noon-chart anchor, Dominant Element triad).

---

## 2. Zero-DB-PII Privacy Flow

Personal birth data (exact birth date, birth minute, and birth coordinates) **never leaves the user's device and is never stored in Supabase or any server database**.

```text
[On-Device Browser / Capacitor App]
  birthProfile (localStorage only)
     │
     ├─► computeBirthChart() + computeDailyNatalBrief() + scanOutlookAlerts()
     │     (100% client-side pure ES math, zero network calls)
     │
     ├─► computeAnonymousChartSignature(birthProfile)
     │     Quantizes lat/lon to 0.25° & time to 5-min bucket
     │     ──► Dual-lane FNV-1a + Murmur3 fmix32 ──► "leda_<16hex>" (non-reversible)
     │
     └─► buildDailyLedaLesson() / buildMonthlyLedaLesson()
           Produces zero-PII narrationScript (signs, planets, angles, houses, future dates only;
           NO raw birth date, NO birth city, NO coordinates)
                 │
                 ▼  (Daily Oracle subscribers only, on play)
[POST /api/heavens-leda-narration]
  Body: { voiceId: "leda-v1", cacheKey: "leda_<16hex>:2026-12-17:daily_leda:daily_leda_2", clipId, script, wpm }
     │
     ├─► Verify Daily Oracle entitlement token (Stripe / RevenueCat JWT)
     ├─► Ephemeral Edge/R2/Storage cache lookup by anonymous `cacheKey`
     │     • Daily Leda TTL:   24 hours (auto-expires)
     │     • Monthly Leda TTL: 7 days (auto-expires)
     └─► Cache miss ──► Gemini 3.8 Flash TTS (`Leda`) ──► Master MP3 + word timings ──► Return signed ephemeral URL
```

- **Zero PII in `cacheKey`:** Cannot reverse `"leda_<16hex>"` back into a birthday, city, or user identity.
- **Zero PII in `script`:** Every `narrationScript` generated by `buildDailyLedaLesson`, `buildMonthlyLedaLesson`, and `buildNatalIntroLesson` describes astrological placements and current/upcoming transit dates without embedding the user's raw birth date or birthplace.
- **Zero Server Profile Table:** If a user switches charts or enters a friend's chart, a fresh anonymous signature is computed client-side with zero database writes.

---

## 3. Voice Generation & Beat-Sync Pipeline

Personalized narration uses the exact same locked master voice pipeline codified in `scripts/generate_heavens_guide_audio.py`:

1. **TTS Synthesis (Locked Master Voice):**
   - Model: `gemini-3.8-flash-tts`
   - Voice: `Leda` (locked canonical voice — never OS Web Speech fallback)
   - Style prompt: *"Warm, cozy, intimate close-mic storytelling; genuinely human, calm, and conversational like a knowledgeable friend showing you the night sky, natural unhurried pacing, zero announcer polish, zero whisperiness."*
   - Loudness normalization: EBU R128 `-14.2 LUFS` / `-1.4 dBTP`, 24 kHz mono MP3 @ 128 kbps (matches V1 pre-rendered clips seamlessly over the `-24 LUFS` Lyria yoga ambient bed).
2. **Word-Level Beat Alignment (`beats[i].atFrac`):**
   - At compile time (pre-audio), `estimateNarrationSec(script, 155)` and proportional beat weights generate accurate initial `estSec` and strictly monotonic `beats[i].atFrac` values in `[0, 1]`.
   - When `/api/heavens-leda-narration` generates the MP3, it optionally runs `gemini-transcribe-1` phrase/word alignment (matching the V1 course workflow) and returns `{ audioUrl, durationSec, wordTimings }`, allowing the client to refine `beats[i].atFrac` with the same `0.25–0.35s` anticipation lead.
3. **Instant Zero-Error Captioned Fallback (`captioned_instrument`):**
   - `adapter.requestNarrationAudio(step, { signal })` catches offline state, missing/unlaunched endpoint (`404`/`501`/`503`), aborted requests, and malformed responses cleanly, returning `{ ok: false, mode: "captioned_instrument", fallbackMode: "captioned_instrument" }`.
   - When `mode === "captioned_instrument"`, the V1 Guided Instrument Engine runs the exact step clock (`step.estSec` at `155 wpm` scaled by the `0.85×/1×/1.25×` speed selector), driving all 3D star-map time travel, internal aperture lens zooms, exterior brass collar telemetry, in-circle mechanical portals, and progressive Field Notebook chalk captions with zero errors.

---

## 4. Exact 5-Line Wiring Hook into `heavens/src/app.js` (Post-Lock Integration)

Once Stream 1 (`3c973d6b`) and Stream 3 (`3d7e41d7`) released the shared-file lock on `heavens/src/app.js`, personalized tracks were wired directly into the live Guided Instrument Engine via `activeGuidedLessons` + `openPersonalizedLeda(mode, opts)` (and `app.js` line 4584's `customHeader` now reads `beat.realDate.chartOwnerLabel || (activeGuidedLessons === GUIDED_LESSONS ? "KYLE’S CHART" : "YOUR CHART")`):

```js
// 1. Import the pure compiler & adapter at the top of heavens/src/app.js:
import { LEDA_SESSION_MODES, createPersonalizedLedaAdapter } from "./ui/leda-personalization.js";

// 2. Instantiate once beside `entitlements`:
const ledaPersonalizer = createPersonalizedLedaAdapter({
  entitlements,
  getBirthProfile: () => birthProfile,
  getNatalChart: () => natalChart,
  getDailyBrief: () => currentDailyBrief,
  getMonthlyOutlook: () => ({ alerts: scanOutlookAlerts(currentSkyState.timeState.jdUtc, 30, catalogs, natalChart), rangeDays: 30 }),
});

// 3. Support passing a compiled lesson array into `openGuidedTour` (replacing static `GUIDED_LESSONS` lookup with `activeGuidedLessons`):
let activeGuidedLessons = GUIDED_LESSONS;
function openPersonalizedLeda(mode = LEDA_SESSION_MODES.DAILY_LEDA, opts = {}) {
  const compiled = ledaPersonalizer.compileTrack(mode, opts);
  activeGuidedLessons = [compiled];
  openGuidedTour(0);
}

// 4. In step audio loader, check `step.audioSource?.kind === "on_demand_tts"` -> `await ledaPersonalizer.requestNarrationAudio(step)` (falls back smoothly to timed `captioned_instrument` when `!res.ok`).

// 5. Generalized `app.js` L4584 mini-diagram header:
//    customHeader: `${beat.realDate.dateLabel || "REAL SKY"} · ${beat.realDate.chartOwnerLabel || "KYLE’S CHART"}`,
```

Expose `openPersonalizedLeda` and `getLedaTracks: () => ledaPersonalizer.getAvailableTracks()` on `window.__heavens` alongside Stream 1's verified runtime controls (`openGuidedTour`, `closeGuidedTour`, `jumpToGuidedStep`, `seekGuidedStep`, `pauseGuidedTour`, `resumeGuidedTour`, `getGuidedState`) for instant UI switcher & QA testability.
