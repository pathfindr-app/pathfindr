# Module 3 Engineering Retrospective & Fix-Dispatch Report

**Scope:** Module 3A (`SceneDirective` Script-to-Code Compiler, Daily Leda Reading Engine, `CONSENSUS_*` Unification, `M1-T5`/`M1-T1` Closures) + Module 3B (Hard Viewport Reset Checkpoints, `beat.sceneDirective` Playback Consumer, Exterior Collar 12-Sign Divisions, `M2-T1`/`M2-T2` Closures & Chrome QA Hardening)  
**Sign-Off Status:** **APPROVED FOR MODULE 4** (`91/91` tests passing across 16 test files via `node --test heavens/tests/*.test.mjs`; zero open P0/P1 blockers)

---

## 1. What Shipped Cleanly (Verified Exports, Contracts & Upstream Closures)

### Module 3A — Code-First `SceneDirective` Compiler, Unified `CONSENSUS_*` & Daily Leda
- **`heavens/src/ui/scene-directive.js`**
  - **Exports:** `SCENE_DIRECTIVE_SCHEMA_VERSION` (`"heavens.scene-directive.v1"`), `selectBelowHorizonPlanet` (`L176`), `resolveInFrameObservationTimestamp` (`L259`), `buildSceneDirectiveBeat` (`L415`), `compileVerifiedBeatScript` (`L722`), `verifyLessonDirectives` (`L805`).
  - **Verified Invariants:** Enforces Code-First -> Script-Second -> Fail-Closed VETO (`auditTruthClaims` + `enforceTruthVeto`, throwing `TruthVetoError` with `code: "TRUTH_VETO"` on any blocking defect). Validates every `tropicalWedge` via `computeTropicalWedgeSpec` (strictly skipping `null` entries), validates `aspectBeam` against `COMPASS_ASPECTS` orbs, requires verified below-horizon `demoRimBeacon` (`altDeg < 0`, finite `j2000Vec`, `rotateToLons: []`), blocks Noon-chart fake houses (`timeUnknown: true`), and hard-blocks legacy Kyle/Winchester/1991-06-20 PII.
- **`heavens/src/ui/personal-guide-compiler.js` & `heavens/src/ui/leda-personalization.js`**
  - **Verified Invariants:** Ad-hoc planet/sign/house/aspect/element tables replaced with adapters backed directly by `CONSENSUS_BODIES`, `CONSENSUS_SIGNS`, `CONSENSUS_ASPECTS`, `CONSENSUS_HOUSES`, `CONSENSUS_ELEMENTS`, and `CONSENSUS_RETROGRADE`. All 5 Showcase Personas (`rowan`, `elena`, `soren`, `maren`, `kenji`) compile 7-chapter / 19-step Personalized Tours + Daily Leda lessons (`narrationScript === caption`) with `vetoReceipt.verdict === "PASS"`, single-planet spotlight beats, Sun -> Contrast -> Snap-Back `sign_compare` beats, verified below-horizon Rim Beacon beat (`personal_m7_2`), strict Kenji Noon-chart honesty (`elementTally` sums to `10`, `activeHouse === null`, zero `houses_dial`), and `COURSE_V1` adapter returning `id: "basics"` with zero Kyle PII.
- **Upstream Tickets Closed in Module 3A:**
  - **`M1-T5` (CLOSED):** `heavens/src/ephemeris/astrology.js:268-278` now derives `MAJOR_ASPECTS` directly from `COMPASS_ASPECTS` (`maxOrb`) and stores `dLonDegPerDay: toFiniteNumberOrNull(b.dLonDegPerDay)` (`L430`), unifying `computeBirthChart`, `computeDailyNatalBrief`, `truth-engine.js`, and `enforceTruthVeto` across the `4.6°–7.5°` orb band.
  - **`M1-T1` (CLOSED):** `heavens/src/ephemeris/astrology.js:769` hardens `buildRetrogradeJ2000Loop` via `toFiniteNumberOrNull(centerJdUtc) ?? 2461388.8`.
- **Test Coverage:** `heavens/tests/scene-directive.test.mjs` — **7/7 passing** (including static Law 2 guardrail confirming zero bare `Number(deg) || 0`, `Number.isFinite(Number(...))`, or `orbDeg`/`angleDeg ?? 0`).

### Module 3B — Hard Viewport Reset Checkpoints, `sceneDirective` Playback & `M2-T1`/`M2-T2` Closures
- **`heavens/src/app.js`**
  - **Verified Hooks:** `getGuidedCheckpointState()` (`L4496`), `enforceGuidedViewportCheckpoint(reason, ...)` (`L4508`), `window.__heavensDebug` (`L14343`) exposing live `apertureState` (`engine.getApertureState()`), `checkpointCount`, `lastCheckpointReason`, `activeBeatId`, and `activeRimBeacon`.
  - **Verified Invariants:** Every `chapter`, `step`, and `midpoint` beat reclaims manual tap/portal/detailed-sky overrides, clears stray isolation and expired rim beacons, resets camera zoom/pan to `1.0x` centered via `guidedCamera.reset({ immediate: true })` + `engine.setZoom(1.0)` + `engine.setPan(0, 0)`, and consumes `beat.sceneDirective` (`tropicalWedges`, `clutterDim`, `spotlight.focusedTransitName`, `houseHighlightBodies`, `demoRimBeacon` -> `engine.setHorizonPull`, `resolveTruthfulIauHostEntity` via `findIauConstellationForJ2000Vec`). Zero `GUIDED_LESSONS` or `btn-guided-switch-kyle` routing remains.
- **`heavens/src/ui/guided-instrument-collar.js`, `heavens/src/ui/guided-tour-board.js`, `heavens/src/ui/onboarding-tour.js`**
  - **Verified Invariants:** 12-division zodiac wheel (`showZodiacWheelDivisions`) renders all 12 sectors while strictly clearing `COLLAR_BOTTOM_SAFE_ZONE_DEG` (`[140°, 220°]`); `renderGuidedMiniDiagram` parameterizes `natal_card`, `active_transit`, `sign_slice`, `aspect_protractor` (synthesis), and `houses_wheel` with Noon-chart honesty; `renderInCircleRetrogradeOrrery` parameterizes `planetName`, `signName`, and `isInferiorPlanet`.
- **Upstream Tickets Closed in Module 3B:**
  - **`M2-T1` (CLOSED):** `heavens/index.html:21-24, 2280` bumped all 4 stylesheet links and `src/app.js` to `?v=20261218m3` (zero stale `?v=20261217*` tokens).
  - **`M2-T2` (CLOSED for guided/onboarding surfaces):** Zero legacy Kyle/Winchester/1991-06-20/`28° Gemini`/`14° Libra`/`2° Leo` strings across `index.html`, `guided-instrument-collar.js`, `guided-tour-board.js`, `onboarding-tour.js` (`"Preview Rowan’s 101 Sample Course instead"`), and `app.js`.
- **Test Coverage:** `heavens/tests/guided-checkpoints.test.mjs` — **9/9 passing** (total suite **`91/91`** passing).

---

## 2. Chrome QA Defects Closed (`1440×900` & `390×844` Re-Verified)

| # | Blocker / Hygiene Fix | Root Cause | Permanent Fix Verified | Regression Guard |
|---|---|---|---|---|
| **1** | **Guided caption overflow on desktop & mobile** | Long narration captions could expand `.guided-tour-caption-stage` into the sky aperture / bottom whisper zone on `1440×900` and `390×844`. | `heavens/styles.css:6475, 6645, 7192, 7243, 10297-10309` bounds `.guided-tour-caption-stage` (`max-height: min(256px, 31dvh); overflow: hidden;`, compact `<=920px` height `min(246px, 29dvh)`) and `.guided-caption-text` (`max-height: 3.9em` / `3.78em` / `3.75em; overflow-y: auto;`). | `guided-checkpoints.test.mjs:319-324` |
| **2** | **`PIS` / `ARI` overlap at 12 o'clock** | When `showZodiacWheelDivisions: true`, the default `0°` curved collar banner collided with `PIS` (`345°`) and `ARI` (`15°`). | `guided-instrument-collar.js:428, 574-576, 682` omits the `0°` curved banner in `degree_tracker` idle mode when `showZodiacWheelDivisions` is active and deflects `dual_layer` solo / modifier labels off `0°` (`312°` / `[310, 50, 252, 108]`). | `guided-checkpoints.test.mjs:260-285` |
| **3** | **Bottom-rim protrusion on Libra (`180°–210°`)** | `degree_tracker` and `renderZodiacWheelDivisions` exterior brackets, ticks, and pointer carets in `[150°, 210°]` poked down into `#guided-whisper-cue` and bottom voice CTA. | `guided-instrument-collar.js:526-548, 611-652` caps bottom-zone sector, tick, inward pointer, and caret radii strictly `<= COLLAR_DISC_R + 12` (`<= 268` in `600×600` viewBox). | `guided-checkpoints.test.mjs:287-318` |
| **4** | **Hygiene: `personal_m7_2` mini-diagram mismatch** | Rim Beacon step `personal_m7_2` rendered an unrelated `aspect_protractor` mini-diagram instead of the user's chart summary card. | `personal-guide-compiler.js:2537` switched `personal_m7_2.diagramKind` to `"natal_card"`. | `scene-directive.test.mjs:210-214` |
| **5** | **Hygiene: Law 2 strict null guards on `orbDeg` / `angleDeg`** | Remaining `orbDeg ?? 0` / `angleDeg ?? 0` fallbacks and `0.04` orb default could fabricate `0.0°` exact conjunctions on missing data. | `guided-tour-board.js:142, 450-454`, `guided-instrument-collar.js:483-486`, `app.js` (removed `?? 0.04` fallback), `personal-guide-compiler.js:611`, and `scene-directive.js:554-555` enforce `toFiniteNumberOrNull` with clean `"Active"` / omitted display on `null`. | `guided-checkpoints.test.mjs:351-364, 474-484`; `scene-directive.test.mjs:606-610` |

---

## 3. Upstream Fix Tickets Dispatched for Module 4

| ID | Location | Finding & Required Fix | Priority |
|---|---|---|---|
| **`M3-T1`** | `heavens/src/app.js:6246-6270` | **Reset prior slewed LST offset on `demoRimBeacon` entry:** Entering a `demoRimBeacon` beat (e.g., `personal_m7_2_b1`) sets `engine.setHorizonPull?.(rimSpec)` and skips visibility slew (`!hasRimBeacon` at `L6336`), but does NOT clear an earlier beat's slewed `renderedOffset` / `guidedCamera` sky offset. If the user jumps directly from a slewed beat, the prior LST shift can rotate the compiled `altDeg < 0` planet back above the live horizon. When `hasRimBeacon && !beat?.realDate?.iso && !directive.observationIso`, reset sky offset back to baseline (`const baseOff = toFiniteNumberOrNull(guidedState.prevOffset) ?? 0; targetOffset = baseOff; guidedCamera.setSkyOffset(baseOff); applySkyAtContinuousOffset(baseOff, false, false);`). | **Required in Module 4 (1-block fix + unit test)** |
| **`M3-T2`** | `heavens/src/ui/stearns-margins.js:102-105, 128, 410-411` | **Residual Kyle PII defaults & Law 2 nit in active margins module:** `formatBirthStamp` defaults to `"1991-06-20"` / `20, 1991` (`L102, L105`), `createStearnsMargins` initializes `currentBirthDateStr = "1991-06-20"` (`L410`) and `currentBirthLocationLabel = "Winchester, Virginia"` (`L411`), and `deriveOppositeSign` uses `signObj.degInSign ?? 0` (`L128`). Purge Kyle defaults (drive strictly from active universal truth snapshot / neutral `"Birth Sky"`) and replace `?? 0` with `toFiniteNumberOrNull` when wiring Module 4 universal state sync. | **Required in Module 4 (Mandatory PII Gate)** |
| **`M3-T3`** | `heavens/src/ui/guided-tour-data.js` | **Unreferenced legacy Kyle file on disk:** Zero live imports remain in `heavens/src/` or `heavens/tests/`, but 74 KB of hardcoded Kyle/Winchester/June 20, 1991 script still sits in `src/ui/`. Delete or archive outside `heavens/src/` in Module 4 so no import or audit scanner can trip on it. | **Bundle in Module 4 Cleanup** |
| **`M1-T3`** | `heavens/tests/layout.test.mjs:373, 471` | Wall-clock `< 15.0 ms` solve-time check currently passes `91/91` in parallel (`1.64 s` total), but remains host-load sensitive; retain `--test-concurrency=4` fallback awareness in CI/QA. | **Track / Defer** |
| **`M1-T4`** | `heavens/src/ephemeris/astrology.js:87-91` | Elena showcase `-04:00` offset locked by `truth-engine.test.mjs:158`. Do not churn without explicit fixture re-baseline. | **Track / Defer** |

---

## 4. Watch-Items for Module 4 (Universal State Sync, Front-Page Tarot Parity & Minimal Archival Esoteric Login)

1. **Single-Truth Universal Reactive State Sync (Zero Surface Desync):**
   - All 6 reactive surfaces MUST subscribe to and render from **one computed truth object** (`computeVerifiedTruthSnapshot` + active selection/focus state) across **Explorer**, **Guided Tour**, **Brass Compass**, and **Daily Leda Readings**:
     1. Side reading panel (`#st-reading-plate` / `heavens/src/ui/stearns-margins.js`)
     2. Outer instrument border / exterior brass collar (`guided-instrument-collar.js` + `frame-geometry.js` locked aperture collar)
     3. Map legend / keys (`.guided-legend`, Stearns margin keys, active veil/layer badges)
     4. Projected focus pin (`#sky-focus-pin` + `sky-demo-layer.js` `overlayMarkers` / `MAX_EDITORIAL_RETICLE_RADIUS_M`)
     5. Brass Compass readout (`#st-compass-bar`, `#sky-compass-pill`, `#sky-compass-arc-label` routed strictly through `compass-engine.js`)
     6. Daily Leda script (`leda-personalization.js` -> `scene-directive.js` -> `enforceTruthVeto`)
   - Changing birth profile, observation timestamp, focus target, or mode MUST fan out atomically to all 6 surfaces (and immediately clear stale `currentBirthDateStr` / `currentBirthLocationLabel` from `M3-T2`).

2. **Front-Page / Intro Tarot Card Parity vs. In-App Tarot View:**
   - Audit and unify styling, proportions, ornament geometry, sky framing, and theme adaptation between `#tarot-intro-overlay` (`heavens/index.html:40-130`, `styles.css`, `themes-extra.css`, `onboarding-tour.js`) and the in-app locked Tarot Poster view (`data-app-view="tarot"`, `setAppView("tarot")`, `heavens/src/render/dune-tarot-layer.js`, `engine.setLayoutMode("plate")`).
   - Verify Tonight vs. Birth Sky intro pills (`data-intro-mode="local"|"birth"`), theme seals (all 10 presets including light `ARCHIVAL_SUN`), and mobile/desktop framing match 1:1 with zero clipped typography or mismatched borders.

3. **Minimal, Calm, Artistic Archival Esoteric Account / Login Drawer:**
   - Refine `heavens/src/ui/account-drawer.js`, `#heavens-account-drawer` in `heavens/index.html`, and its rules in `heavens/themes-extra.css`:
     - **Aesthetic:** Thin `1px` archival hairlines, generous whitespace, subtle celestial geometry emblem, refined monochrome/warm-brass Apple, Google, and Email sign-in controls — **zero RPG / Elder Scrolls heavy ornate corners or cluttered chrome**.
     - **Store & Privacy Decoupling:** Keep Apple 4.8 (Apple + Google + Email), Restore Purchases, Delete Account, and Local Data Erase intact, while keeping authentication strictly decoupled from unlimited local client/showcase charts and White-Label print exports (zero local birth-data paywall or DB PII leakage).

4. **Hard Regression, Cache-Bust & PII Gates for Module 4 Sign-Off:**
   - Preserve **`91/91`** existing unit tests passing (`node --test heavens/tests/*.test.mjs`) plus new Module 4 state-sync, Tarot parity, `M3-T1`, and account-drawer tests.
   - Bump `?v=` cache-bust tokens in `heavens/index.html:21-24, 2280` (e.g. `?v=20261218m4`) and update the `M2-T1` token assertion in `guided-checkpoints.test.mjs:136` to match cleanly.
   - Enforce **zero** Kyle / Winchester / `1991-06-20` / `28° Gemini` / `14° Libra` / `2° Leo` leakage across ALL active `heavens/src/` files (expanding `M2-T2` test coverage to include `stearns-margins.js` after closing `M3-T2`).
