# Leda Guided Tour & Live Map Engine Stress Report — Dispatch #01

**Episode:** `2026-12-20_winter-solstice-tonight` ("Winter Solstice Eve: 4 Sights to Catch Tonight")  
**Capture Date (UTC):** `2026-12-20T22:04Z`  
**Observer Anchor:** Chicago, IL (`41.8781°N, 87.6298°W`, `America/Chicago`, `-06:00` CST)  
**Browser / Stack:** Headless Chromium `1254` (`playwright-core@1.65.0`), ANGLE/D3D11 WebGL, `1080x1080 @ 1x`, `24 fps`  
**Outputs:** `captures/map_beats/*.mp4` (8 live beats, `806` frames total) + `captures/capture_manifest.json`

---

## Executive Summary

| Suite | Status | Key Result |
|---|---|---|
| Live `/heavens/?studioRender=1&clean=1` Capture (8 beats) | **PASS (with CSS workaround)** | `806` frames @ `24 fps`, `0` console errors, `0` visible modals after injected CSS, `10.6–16.6 ms` avg WebGL render (`~60–94 fps` headroom), `32.2–37.4 ms` avg JPEG screenshot. |
| Locked Aperture Bezel (`engine.js` stage mode) | **PASS** | All 8 beats held crisp circular engraved horizon rim at `discRadiusPx = 423.58px` (`discOuterRadiusPx = 430.77px`) across `1.0x–1.72x` zooms with zero blank out-of-disc bleed. |
| `first-sky-episode.js` (Dec 20, 2026, Chicago) | **PASS** | `5/5` chapters, `5/5` steps, `10/10` beats returned `vetoReceipt.verdict === "PASS"` on both timed & Noon-chart profiles (`noonAllHousesNull === true`). |
| `beat-aligner.cjs` (real Dispatch #01 word timings) | **PASS (note edge ceiling)** | `8/8` exact phrase matches (`alignmentRatio = 1.0`, `108` words); final CTA phrase barely stayed below `MAX_BEAT_FRAC = 0.94` (`0.9330`). |
| Entitlement Gates (`openGuidedTour` / `getLedaTracks`) | **PASS** | Unsigned session cleanly locked `daily_leda`, `monthly_leda`, `natal_intro` (`allowed: false, locked: true`) and allowed `course_v1`. |
| Astronomical Truth, Rounding & UI Audits | **9 DEFECTS LOGGED** | **2 Critical** (mobile UI collisions & Guided Tour mobile clipping), **3 High** (Solstice delta, `269.999999°` rounding/audit gap, Moon `0.379°` parallax split), **3 Medium**, **1 Low**. |

---

## Detailed Defect Log

### CRITICAL-01 — Mobile `?studioRender=1` (`width <= 1039px`) Collides Header Controls Over Sky Disc
- **Severity:** Critical  
- **Repro:** Load `/heavens/?studioRender=1&skipIntro=1&qa_no_consent=1&preset=CELESTIAL_SKY&mode=local&frame=stage&play=0` at `540x540 @ 2x` or `432x768 @ 2.5x`.
- **Evidence:** Scratch probe screenshots `probe_sq540_2x_stage.png` and `probe_port432_25_stage.png`.
- **Observed:** `#mobile-crown` (`h = 56px`), `FIGURES / VEILED / STARS`, `OVERHEAD / NATAL / ARCS`, and `Chicago, IL · Dec 20, 2026 · 8:00 PM CST` stack on top of one another across the upper hemisphere of the sky disc.
- **Root Cause:** `body.is-studio-render` CSS in `heavens/src/app.js:567-637` sets fixed `top` offsets for `#mobile-chalk-top-readout` and `#mobile-chalk-stage-bar` without coordinating vertical flow clearance with `frame=stage` mobile veil/legend bars.
- **Workaround Used for Dispatch #01:** Capture at `1080x1080 @ 1x` (`width = 1080 > 1039px` desktop stage layout) where the circular disc fills `847px` diameter cleanly with zero mobile header collisions.
- **Fix Recommendation:** Compute mobile `studioRender` vertical offsets dynamically or convert stacked mobile bars into a single flex column above `#poster-viewport-slot`.

---

### CRITICAL-02 — Guided Tour Mobile Overlay (`432x768 @ 2.5x`) Clips Text, Overlaps Rim Beacon & Covers `"S"` Tick
- **Severity:** Critical  
- **Repro:** Load `/heavens/?skipIntro=1&qa_no_consent=1&preset=ASA_SMITH_1850&mode=local&play=0` at `432x768 @ 2.5x`, invoke `openGuidedTour(0, { bypassGate: true })`, and step across `jumpToGuidedStep(0..4, 0)`.
- **Evidence:** Scratch probe `probe_guided_tour_mobile.png` and `probe_report.json`.
- **Observed Defects (7 distinct issues):**
  1. Top chapter nav clips left tab (`"STARS VS SIGNS"` clipped to `"RS VS SIGNS"`).
  2. Sky Snapshot clock box (`"DEC 21, 2026"`) overlaps the curved cyan `"JUPITER · BELOW HORIZON"` rim beacon text at the upper right of the bezel.
  3. `"FOR ME / BY NAME"` pill directly covers the bottom `"S"` south cardinal tick on the horizon bezel.
  4. Narration body text truncates mid-sentence (`"...so personal birth"` cut off before the sentence ends).
  5. Right CTA pill (`"COMPARE VS. ORIGINAL"`) clips off the right viewport edge.
  6. `#poster-viewport-slot` CSS `clip-path` radius changed between unzoomed and zoomed states (`circle(173.81px at 216px 278.97px)` at `zoom = 1.0` vs `circle(180.52px at 216px 278.97px)` at `zoom = 1.95`), violating the invariant locked-aperture contract.
  7. **Astronomical double-representation (Lesson 4, Dec 21, 2026):** Live `Jupiter` (`-8° alt`, below horizon) rendered BOTH as the cyan outer Rim Beacon arc (~2 o'clock) AND visibly drawn inside the inner sky circle next to `MARS`.
- **Fix Recommendation:** Enforce scrollable/fade-hinted chapter tabs + responsive flex wrapping on CTAs, give the Sky Snapshot clock box and `"FOR ME / BY NAME"` pill explicit margin outside `discOuterRadiusPx`, lock `clip-path` radius to `discOuterRadiusPx` regardless of zoom, and suppress interior drawing of planets whose `altDeg < 0` when represented by a Rim Beacon.

---

### HIGH-01 — `ephemeris.js` Winter Solstice 2026 Timestamp Delta: `-174.19s` (`-2m 54s`) vs USNO
- **Severity:** High (Astronomical Accuracy)  
- **Location:** `heavens/src/ephemeris/ephemeris.js:770-776` (`computeBodyEclipticLonDeg`)
- **Repro Result (verified via pure-Node binary search):**
  - USNO exact Winter Solstice: `2026-12-21T20:50:00.000Z` (`ephemeris.js` reports Sun lon = **`270.002053°`**)
  - `ephemeris.js` solved `270.00000000°` crossing: `2026-12-21T20:47:05.809Z`
  - **Delta:** **`-174.19s` (`-2m 54s`)**
- **Root Cause:** `computeBodyEclipticLonDeg("Sun", jdTt)` derives solar longitude solely from simplified Keplerian Earth elements plus linear precession (`+ 1.396971 * tC`), omitting lunar/planetary perturbations (e.g., VSOP87/Meeus Ch. 25), nutation in longitude (`Δψ`), and annual aberration / light-time correction for `"Sun"`.
- **Fix Recommendation:** Add Meeus Ch. 25 apparent solar longitude (equation of center + nutation + aberration, ~25 lines) so equinox/solstice timestamps land within `±20s` of USNO/JPL Horizons.

---

### HIGH-02 — `reconcileTropicalAndIau` Floors `269.999999°` to `29°59' Sagittarius`; `maxDegError: 1.5` Allows Wrong Sign Claim
- **Severity:** High (Truth Pipeline Integrity)  
- **Location:** `heavens/src/ephemeris/truth-engine.js:316-320` and `heavens/src/ui/scene-directive.js:652`
- **Repro Result:**
  - `reconcileTropicalAndIau({ eclLonDeg: 269.999999, jdUtc })` → **`Sagittarius 29°59'`** (whereas `270.0` → **`Capricorn 0°00'`**) because `Math.floor(lon / 30.0)`, `Math.floor(degInSign)`, and `Math.floor((degInSign - wholeDeg) * 60.0)` truncate instead of rounding to the nearest arcminute with carry-over across `60'` → `1°` → `30°` sign boundary.
  - `auditTruthClaims([{ kind: "copy", text: "The Sun reaches 0° Capricorn at the Winter Solstice." }], snap, { maxDegError: 1.5 })` against live Sun `269.999990° (29°59' Sagittarius)` returned **`passed: true, defects: []`**, silently passing a sign mismatch caused by the `1.5°` tolerance (`d01_b1_hook` claimed `0° Capricorn` while `truth_receipt.json` recorded `29°59' Sagittarius`).
- **Fix Recommendation:** Round to nearest arcminute (`totalArcMin = Math.round(lon * 60) % 21600`) before splitting `signIdx / wholeDeg / arcMin` so `269.999999°` formats cleanly as `0°00' Capricorn`, AND tighten sign-boundary audit rules or document when `maxDegError` bridges a cusp.

---

### HIGH-03 — `readings-engine.js` Moon Altitude Mismatch (`+0.379°` / `22.7'`) & `phasePct` vs `illumPct` Schema Drift
- **Severity:** High (Internal Astronomical Consistency)  
- **Location:** `heavens/src/ephemeris/readings-engine.js:3110` vs `3166-3170`, and `3138` vs `3213`
- **Repro Result (Chicago, `2026-12-21T02:00:00Z` / `2026-12-20 20:00:00 CST`):**
  - `sections.visiblePlanets[Moon].altDeg` = **`67.48°`** (projects `body.j2000Vec`, which **includes topocentric lunar parallax** from `computeSolarSystem`).
  - `liveMoment.moon.altDeg` (`moonSummary`) = **`67.86°`** (reconstructs `moonVec` from **geocentric** `(moonLonDeg, moonLatDeg)` via `eclipticLonLatToJ2000Vec`, **dropping topocentric parallax**).
  - **Discrepancy:** **`+0.379°` (`22.7 arcmin`)** — over three-quarters of a full lunar diameter between two fields of the exact same `computeGlobalSkyWeatherForHorizon` response.
  - **Schema drift:** `visiblePlanets[Moon]` emits `phasePct` (no `illumPct`, causing `truth_receipt.json`'s `planets20Local[Moon].illumPct` to serialize as `null`), whereas `liveMoment.moon` emits `illumPct`.
- **Fix Recommendation:** Reuse `skyState.planets.find(p => p.name === "Moon").j2000Vec` for `liveMoment.moon` horizontal projection (`altDeg`/`azDeg`/`compassDir`) so topocentric parallax matches everywhere, and expose `illumPct` consistently alongside `phasePct`.

---

### MEDIUM-01 — `?clean=1` Fails to Hide 8 Desktop Fullscreen Controls
- **Severity:** Medium  
- **Location:** `heavens/styles.css:171-191`
- **Observed:** Loading `1080x1080` with `?studioRender=1&clean=1&frame=stage` left `#fs-control-bar`, `#fs-tools-dock`, `#desktop-veil-toolbar`, `#view-orb-instrument`, `#desktop-compass-orb`, `#saved-moments-trigger`, `#sky-zoom-pill` (`"1.5x · RESET 1x"`), and `#sky-map-legend` fully visible over the captured frames until overridden by injected `PURE_MAP_CSS` inside `capture_leda_dispatch.cjs`.
- **Fix Recommendation:** Add those 8 selectors under `body.is-clean` (and/or `body.is-studio-render` when `clean=1`) in `heavens/styles.css`.

---

### MEDIUM-02 — Label Solver Collisions: `URSA MINOR` Over `POLE STAR` & Detached `MOON (87%)` Label
- **Severity:** Medium  
- **Evidence:** `captures/qa/b08_ursids_note_mid.png`, `captures/qa/b01_hook_mid.png`, `captures/qa/b04_moon_mid.png`, `captures/qa/b07_jupiter_late_end.png`.
- **Observed:**
  - On `b08_ursids_note_mid.png` (`GILDED_OBSIDIAN`, Ursa Minor spotlight), the bright cyan **`URSA MINOR`** label collides directly over the engraved gold **`POLE STAR`** label (`"MINOR"` overlaps `"POLE"`).
  - On `b01_hook_mid.png` / `b04_moon_mid.png` / `b07_jupiter_late_end.png`, the **`MOON (87%)`** / **`MOON (88%)`** text label drifts ~100–140px away from the rendered lunar disc (down into `CETUS` at 8 PM CST and over toward the west horizon at 10 PM CST) without a leader line or tighter anchor penalty.
- **Fix Recommendation:** Increase anchor-distance penalty for primary solar-system bodies (`Moon`, `Sun`, planets) or draw a subtle hairline leader tick when displaced `> 28px`, and include engraved fixed-label boxes (`POLE STAR`, `ZENITH`) as hard obstacles in `label-solver.js`.

---

### MEDIUM-03 — Missing `window.__heavens.setObservationDateTime(iso)` Hook & Default Showcase Natal Clutter
- **Severity:** Medium (Developer & Automation Ergonomics)  
- **Location:** `heavens/src/app.js:13823-13837`, `18765-18976`, `1082`
- **Observed:**
  - No direct `setObservationDateTime(iso)` API exists on `window.__heavens`. Furthermore, `applyLocalLocation` resets `localProfile.dateStr` to the system live clock whenever `isBenchmarkMode === false`, forcing capture scripts to solve `offsetMin = (targetJd - jd0) * 1440` relative to `localBaseTime.jdUtc` to reach `2026-12-20 20:00 CST` or `2026-12-21 14:47 CST`.
  - Default public `TONIGHT` mode boots with Rowan's sample `natal` markers (`showNatal: true`) and orange personal aspect vectors (`showMyAspectsOnSky: true`), cluttering public sky dispatches with an extra gold Moon diamond in `Capricornus` until cleared via `window.__heavens.setMyAspectsOnSky(false)`.
  - `window.__heavens.getMetrics()` omits current `zoom`, `panX`, `panY` (forcing external tracking).
  - `first-sky-episode.js` `sampleBeat1ObsIso` drops local tz offset when `nowDateStr` is date-only (`"2026-12-20"` → `"2026-12-20T20:00:00Z"`).
- **Fix Recommendation:** Expose `window.__heavens.setObservationDateTime(isoStr)` (updating `localBaseTime` cleanly with `offsetMin = 0`), keep sample natal overlays gated behind `birth` / signed-in state or a `?publicSky=1` flag, and add `{ zoom, panX, panY }` to `getMetrics()`.

---

### LOW-01 — D3D11 Shader Mip Bias Warning & `beat-aligner.cjs` `MAX_BEAT_FRAC` Ceiling
- **Severity:** Low  
- **WebGL warning (`GILDED_OBSIDIAN` only):** `THREE.WebGLProgram: warning X4713: Sample Bias value is limited to the range [-16.00, 15.99], using -16.000000 instead of -100.000000` (clamped harmlessly by ANGLE/D3D11; clamp bias to `-16.0` in shader to keep console output clean).
- **`beat-aligner.cjs:12`:** `MAX_BEAT_FRAC = 0.94` leaves little headroom for CTA anchors near the end of short 35–40s social videos (`"pathfindr.world"` landed at `atFrac = 0.9330`, `34.51s / 36.98s`). Consider raising to `0.96` for `<= 45s` dispatches.

---

## Verified Capture Performance & Telemetry (`1080x1080 @ 24fps`, Chicago CST)

| Beat ID | Preset | Frames | Target (s) | Captured (s) | Size | Avg Render | Avg Shot | Modals | Errors |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `b01_hook` | `GILDED_OBSIDIAN` | 102 | 4.184 | 4.250 | 8.56 MB | 12.8 ms | 35.9 ms | 0 | 0 |
| `b02_solstice` | `ARCHIVAL_SUN` | 80 | 3.262 | 3.333 | 4.83 MB | 14.0 ms | 32.7 ms | 0 | 0 |
| `b04_moon` | `CELESTIAL_SKY` | 103 | 4.215 | 4.292 | 9.24 MB | 11.5 ms | 36.8 ms | 0 | 0 |
| `b05_saturn` | `ASA_SMITH_1850` | 119 | 4.911 | 4.958 | 9.05 MB | 12.0 ms | 36.3 ms | 0 | 0 |
| `b06_orion_taurus` | `CELESTIAL_EMERALD` | 129 | 5.329 | 5.375 | 6.17 MB | 10.6 ms | 32.8 ms | 0 | 0 |
| `b07_jupiter_late` | `ROSE_AMETHYST` | 84 | 3.436 | 3.500 | 8.66 MB | 16.6 ms | 37.4 ms | 0 | 0 |
| `b08_ursids_note` | `GILDED_OBSIDIAN` | 83 | 3.379 | 3.458 | 2.73 MB | 11.5 ms | 32.2 ms | 0 | 0 |
| `b09_cta` | `ASA_SMITH_1850` | 106 | 4.367 | 4.417 | 8.75 MB | 12.7 ms | 35.0 ms | 0 | 0 |

- **Total wall-clock capture time (all 8 live beats):** `~80s` (`1m 20s`).
- **Measured key pixel verification:**
  - `b04_moon` mid: `Moon` `alt=67.92°`, `px=(521.4, 564.5)` — visually confirmed dead-center on bright 87% gibbous disc.
  - `b05_saturn` mid: `Saturn` `alt=43.10°`, `px=(603.3, 596.9)`.
  - `b06_orion_taurus` mid: `Orion` `px=(392.2, 611.1)`, `Taurus` `px=(541.2, 556.4)`.
  - `b07_jupiter_late`: `Jupiter` genuinely sweeps from **`alt=-10.34°`** (`20:00 CST`, below horizon) to **`alt=+10.82°`** (`22:00 CST`, due East at `px=(210.1, 473.0)`), visually confirmed hitting the glowing `♃` glyph.
  - `b08_ursids_note` mid: `Ursa Minor` `px=(502.5, 316.8)`.
- **Note on named star coordinates (`Betelgeuse`, `Rigel`, `Polaris`):** `h.catalogs` does not expose unpacked J2000 float vectors under `starPos`/`starVecs`/`stars.pos`; `capture_manifest.json` includes all 4 solar-system bodies (`Sun`, `Moon`, `Jupiter`, `Saturn`) plus all 3 constellations (`Orion`, `Taurus`, `Ursa Minor`). Exact bright-star coordinates remain available in `truth_receipt.json` (`stars20Local`).
