# Module 2 Engineering Retrospective & Fix-Dispatch Report

**Scope:** Module 2A (Locked Outer Instrument Collar & Interior Aperture Zoom) + Module 2B (Off-Icon Color-Matched Typography, Subtle Refined Focus, `M1-T2` Closure, Exterior Collar Bottom-Safe Clearance & Mode Chrome Isolation)  
**Sign-Off Status:** **APPROVED FOR MODULE 3** (75/75 tests passing across 14 test files with `node --test --test-concurrency=4 heavens/tests/*.test.mjs`; zero open P0/P1 blockers)

---

## 1. What Shipped Cleanly (Verified Exports & Real Chrome Behavior)

### Module 2A — Locked Outer Instrument Collar & Interior Aperture Zoom
- **`heavens/src/layout/frame-geometry.js`**
  - **Exports:** `computeCollarTrackingState` (`L1252`), `buildLockedApertureCollarData` (`L1328`).
  - **Verified Invariants:** Constructs centered antique double rim (`innerRimRM = SHEET.discRM`, `outerRimRM = SHEET.discOuterRimRM`), 72 azimuth ticks (`0° N = +Y`, `90° E = -X`, `180° S = -Y`, `270° W = +X`), 12 angle strokes, and exterior aperture mask (`maskOuterRM >= 6.0 * SHEET.discRM` with upward `+Z` normals). Enforces exact 1:1 screen-space collar invariance (`zoom * collarScale === 1.0`, `0.000 px` radius drift across `1.0..2.6x`), pan-bearing & compass-bearing tracking, and Law 2 null guards (`toFiniteNumberOrNull`; preserves `0°` bearing).
- **`heavens/src/ui/guided-camera.js`**
  - **Exports:** `MIN_APERTURE_ZOOM` (`1.0`), `MAX_APERTURE_ZOOM` (`2.6`), `computeMaxAperturePan`, `clampAperturePan`, `uvToSafeAperturePan`, `isClientPointOutsideAperture` (`L147`), `applyApertureClip` (`L162`), `createGuidedCameraController` (`L185`).
  - **Verified Invariants:** `isClientPointOutsideAperture` hit-tests the base viewport circle identically at `1.0x` and `2.4x` (strictly independent of `zenithZoom`) and obeys Law 2 (invalid/nullish inputs return `false`; legitimate `clientX = 0` evaluates accurately). `applyApertureClip` toggles `circle(Rpx at CXpx CYpx)` cleanly for stage zoom and clears cleanly in plate mode.
- **`heavens/src/render/engine.js`**
  - **Exports / API:** `createHeavensEngine` exposing `getApertureState()` (`L2380`, `L3103`), plus `sharedUniforms.uApertureZoom` (`L301`).
  - **Verified Invariants:** Mounts `lockedApertureCollarGroup` (`Locked_Aperture_Mask`, `Locked_Aperture_Double_Rim`, `Locked_Aperture_Azimuth_Ticks`, `Locked_Aperture_Bearing_Index`), hides world `heavens_horizon_rim` strictly while `layoutMode === "stage" && !cleanPrintActive && cameraBlend <= 0.05 && zoom > 1.002`, and forwards zoom changes via `layoutInstance?.setApertureZoom?.(zenithZoom)` (`L1447`, `L2345`). Plate & `cleanPrint` modes remain untouched (`lockedApertureCollarGroup.visible = false`).
- **`heavens/src/app.js`**
  - **Verified Hooks:** `inExplorerStageZoomClip` applies circular aperture clipping during Explorer stage zoom; `handleTapOutsideAperture(clientX, clientY)` (`L12489`) uses `isClientPointOutsideAperture` to reset `guidedState.userManualTapOverride` back to the active script beat (or toggle detailed sky) in Guided Tour, and resets zoom/pan, clears active demo/isolation, and collapses reading context in Explorer.
- **Test Coverage:** `heavens/tests/aperture-collar.test.mjs` — **7/7 passing**.

### Module 2B — Off-Icon Color-Matched Typography, Subtle Focus, `M1-T2` & HUD Clearance
- **`heavens/src/layout/label-solver.js`**
  - **Exports:** `MIN_MARKER_LABEL_CLEARANCE_M` (`0.0014 m`), `getMarkerExclusionRadiusM` (`L79`), `formatAstroBodyLabel` (`L111`), `computeOffIconCenterForAngle` (`L186`), `pointToObbDistM` (`L494`), `solveSkyLabels` (`L1592`, routing `rigidMotionLock: true` to `solveSkyLabelsRigid` at `L2810`), `auditLabelSolution` (`L3583`).
  - **Verified Invariants:** Guarantees exact outside-circle clearance across all `360°`, zero pairwise OBB overlaps in tight outer-planet + Gold Birth Diamond conjunction clusters (`Saturn/Uranus/Pluto/Moon + Natal Sun/Moon`), semantic `labelRole` tagging (`natal` vs `live_focus`/`live_planet`), Law 2 null-safe sign formatting (never coerces missing longitudes to `ARIES`), and full preservation of Track 3 layout & 60-step rigid celestial lock gates (`46/46` live art, `44/44` benchmark art, `0` collisions, `95.1%` pocket hold stability).
- **`heavens/src/layout/layout-renderer.js` & `heavens/src/layout/text-atlas.js`**
  - **Exports:** `computeApertureLabelScale(zoom, { isAstroLabel })` (`layout-renderer.js:69`), `setApertureZoom(zoom)` (`L1499`, `L1588`); `encodeLabelRoleTint` (`text-atlas.js:693`), `getRoleTintPaletteForPreset` (`L701`).
  - **Verified Invariants:** Inverse sub-linear aperture zoom scaling (`1 / z^exp`) keeps apparent label size editorial (`~1.10–1.45x` at `2.4x` zoom). Per-vertex `aRoleTint` in `createDynamicTextBatch` (`L1109`, `L1206`) renders color-matched gold natal vs cyan live labels on dark observatory grounds and adapts to high-contrast bronze-gold (`#6f4306`) & deep cerulean (`#0d5472`) on light `ARCHIVAL_SUN` paper.
- **`heavens/src/render/sky-demo-layer.js` & `heavens/src/render/planet-meshes.js`**
  - **Exports:** `MAX_EDITORIAL_RETICLE_RADIUS_M` (`0.0068 m` <= `7.0 mm`), `computeTropicalWedgeSpec`, `eclipticLonToJ2000Vec`, `createSkyDemoLayer`.
  - **Verified Invariants:** All legacy oversized focus rings (`8.6 mm` natal ring, `16.0 mm` pulse ring, `18.7 mm` expanding shockwave, `1.38`/`1.32` spotlight reticles) are removed; every spotlight/selection reticle stays `<= 7.0 mm` across time. `planet-meshes.js:1277-1296` refines focused body scale (`1.28` vs `0.94` dimmed unfocused), subtle HDR boost (`1.42` vs `0.56`), and per-body focus accent tinting. `group.userData.overlayMarkers` (`sky-demo-layer.js:2880`) exposes rendered pickables cleanly.
- **`heavens/src/ui/guided-instrument-collar.js`, `heavens/styles.css`, `heavens/themes-extra.css`, `heavens/index.html`**
  - **Exports:** `COLLAR_VIEWBOX_SIZE` (`600`), `COLLAR_DISC_R` (`256`), `COLLAR_BOTTOM_SAFE_ZONE_DEG` (`{ min: 140, max: 220 }`), `PINNED_CALLOUT_MIN_CLEARANCE_PX` (`18`), `isAngleInBottomWhisperZone`, `avoidBottomWhisperZone`, `getCollarPalette`, `addCurvedRimLabel`, `renderExteriorInstrumentCollar`, `renderInCircleMechanicalPortal`.
  - **Verified Invariants:** Zero 6-o'clock bottom-rim text collisions with `#guided-whisper-cue` across all collar modes (including `"◎ LIVE SKY · DEC 18"` relocated to upper shoulder in cyan); pinned sky callouts enforce `>= 18 px` outside-circle clearance and zero pairwise pill overlap; desktop `.sky-zoom-pill` sits at `bottom: 74px` clearing the 6-o'clock outer aperture rim.
- **Test Coverage:** `heavens/tests/labels-focus-hud.test.mjs` — **10/10 passing**.

---

## 2. Defects Caught & Closed During Chrome QA (+ `M1-T2` Closure)

| Blocker / Ticket | Root Cause Found in QA | Permanent Fix Verified | Regression Guard |
|---|---|---|---|
| **1. Rigid motion lock jump** | Static sky/constellation/degree labels jumped during `rigidMotionLock` scrub transitions (including under `isPlanetsVeil: true`). | `label-solver.js:2810-3331` locks canonical J2000 sphere anchors and fixed zenith/great-circle/degree sides before solving dynamic planet & natal markers last. | `astrology.test.mjs` 60-step gate (`maxJump = 1.463 mm < 2.2 mm`) & `labels-focus-hud.test.mjs:699-724` |
| **2. Track 1 solve latency regression** | Per-candidate OBB/trig object allocations pushed Track 1 solve latency up under scrub and live updates. | `label-solver.js:438-466, 2535-2650` added reusable `SCRATCH_OBB`/`TMP_OBB`/`RING_PTS_POOL`, `fillObb`/`fillOffIconCenterForAngle`, axis-aligned zero-SAT fast path in `obbIntersectsObb`, and precomputed `RING_TRIG_10/12/16` tables — bringing clean Track 1 solve back to `~4.5–6.5 ms` (`5.95–6.45 ms` QA closure; scrub avg `2.48–3.34 ms`). | `layout.test.mjs:373, 471` (`< 15.0 ms` solve & scrub gates) |
| **3. Explorer chrome bleed in Guided Tour & Print Studio** | `.fs-control-bar` and `.fs-tools-dock` could remain visible inside Guided Tour and Print Studio; desktop `.sky-zoom-pill` sat too close to the 6-o'clock outer rim. | `styles.css:5831-5832, 5851-5852` explicitly forces `display: none !important` on `.fs-control-bar` and `.fs-tools-dock` in `body.is-guided-tour` and `body.is-print-studio`; desktop `.sky-zoom-pill` shifted to `bottom: 74px`. | `labels-focus-hud.test.mjs:726-740` |
| **4. `solveSkyLabelsRigid` collisions & rim-clipping** | Near-rim planets and Gold Birth Diamonds clipped the inner horizon rim or overlapped `ZENITH`/constellations during rigid motion lock. | `label-solver.js:3333-3530` solves planets & Gold Birth Diamonds after all static/degree OBBs (`rigidStaticObbs`, `rigidDegreeObbs`), enforces hard `obbCornersInsideRim(SCRATCH_OBB, 0.955)` + inward angle flip (`mk.r > 0.72`), and penalizes own/neighbor marker infringement + static/degree collisions. | `labels-focus-hud.test.mjs:625-698` |
| **Upstream Ticket `M1-T2` (CLOSED)** | `eclipticLonToJ2000Vec` & internal `eclipticLonToUnitVec` lacked strict Law 2 `null` return; unreachable dead inner `pick()` remained inside `createDynamicOverlayBuffer`. | `sky-demo-layer.js:207-209, 800-803` both validate via `toFiniteNumberOrNull` and return `null` on invalid input (zero `[1, 0, 0]` / `0°` Aries coercion); dead inner `pick()` deleted (single `function pick(` at `L2916`). | `labels-focus-hud.test.mjs:395-420` |

---

## 3. Upstream Fix Tickets Dispatched (for Module 3)

No blocking fixes are required before starting Module 3, but **three targeted fix tickets** MUST be bundled into Module 3 (two new from Module 2's audit + `M1-T5` promoted because it directly governs Module 3's `SceneDirective` compiler):

| ID | Location | Finding | Classification |
|---|---|---|---|
| **M2-T1** | `heavens/index.html:21-24, 2280` | Cache-bust query parameter on `styles.css`, `themes-extra.css`, `onboarding-tour.css`, `sky-sight-ui.css`, and `src/app.js` is still stuck at `?v=20261217r`. Stale browser/PWA/CDN caches can serve pre-Module 2/3 CSS or JS. Bump the version token in `index.html` cleanly when Module 3 ships. | **Bundle into Module 3** |
| **M2-T2** | `heavens/src/ui/guided-instrument-collar.js:1791, 1804` (+ legacy `guided-tour-data.js`, `guided-tour-board.js:141`, `onboarding-tour.js:2540`) | **Residual Kyle PII fallback strings:** `renderInCircleMechanicalPortal("aspect_hinge", ctx)` still contains hardcoded fallbacks `"GOLD HAND · KYLE'S GEMINI SUN"` (`L1791`) and `"Frozen gold diamond locked at 28° Gemini (June 20, 1991)"` (`L1804`) when `ctx.footTitle` / `ctx.footSub` are omitted. Purge these alongside the legacy Kyle tour data in Module 3 and drive portal labels strictly from active persona / `truth-engine.js` context. | **Bundle into Module 3 (Mandatory PII Gate)** |
| **M1-T5** | `heavens/src/ephemeris/astrology.js:257-263, 415` vs `heavens/src/ephemeris/compass-engine.js:85-125` | **Aspect orb & velocity divergence — now directly critical for Module 3:** `astrology.js` `MAJOR_ASPECTS` uses tighter orbs (`5.0° / 4.5° / 3.5°`) for `natalAspects` & `computeDailyNatalBrief` (and defaults missing `dLonDegPerDay` to `0` at `L415`), while `compass-engine.js` `COMPASS_ASPECTS` uses wider orbs (`8.0° / 7.0° / 6.0°`) for `truth-engine.js` `activeTransits` & `auditTruthClaims`. Module 3's `SceneDirective` compiler and Daily Leda Reading Engine MUST unify or explicitly source from one orb policy (`computeVerifiedTruthSnapshot`) so daily readings and `enforceTruthVeto` never disagree in the `4.6°–8.0°` orb band. | **Escalate & Resolve in Module 3** |
| **M1-T1** | `heavens/src/ephemeris/astrology.js:754` | Pre-existing `Number(centerJdUtc)` in `buildRetrogradeJ2000Loop` -> replace with `toFiniteNumberOrNull(centerJdUtc) ?? 2461388.8` when `astrology.js` is touched for `M1-T5`. | **Bundle with `M1-T5` in Module 3** |
| **M1-T3** | `heavens/tests/layout.test.mjs:373, 471` | Wall-clock `< 15.0 ms` solve-time assertion still flakes under unrestricted 14-way parallel `node --test heavens/tests/*.test.mjs` (`1/75` fail due to host CPU contention; `75/75` pass cleanly at `--test-concurrency=4` and `4.53–11.17 ms` standalone). Continue running QA with `--test-concurrency=4`, or add warmup/median-of-3 measurement in a test-harness pass. | **Track / Defer** |
| **M1-T4** | `heavens/src/ephemeris/astrology.js:87-91` | Elena showcase EDT/EST offset note (`-04:00` on 1992-03-28); locked by `truth-engine.test.mjs:158`. Do not churn unless showcase fixtures are intentionally re-baselined. | **Track / Defer** |

---

## 4. Watch-Items for Module 3 (`SceneDirective` Script-to-Code Compiler, Daily Leda Reading Engine & Viewport Reset Checkpoints)

1. **Exact Verified Plug-In Hooks (Do Not Re-Implement):**
   - **Truth & Consensus Spine:**
     - `heavens/src/ephemeris/truth-engine.js`: `computeVerifiedTruthSnapshot`, `reconcileTropicalAndIau`, `auditTruthClaims`, `enforceTruthVeto`, `LEGACY_PII_PATTERNS`. Every compiled `SceneDirective` beat and Daily Leda reading must be compiled from a verified snapshot and gated through `enforceTruthVeto`.
     - `heavens/src/data/astro-consensus-matrix.js`: `CONSENSUS_BODIES`, `CONSENSUS_SIGNS`, `CONSENSUS_ASPECTS`, `CONSENSUS_HOUSES`, `CONSENSUS_ELEMENTS`, `CONSENSUS_RETROGRADE`, `getPlanetaryFluency`, `computeAspectDirectionality`, `buildSkyFormulaBreakdown`.
   - **Sky Overlay & Tropical Wedge Surface:**
     - `heavens/src/render/sky-demo-layer.js`: Feed pre-validated `spec.tropicalWedges` built via `computeTropicalWedgeSpec` (always skip `null` returns — Law 2); read `layer.group.userData.overlayMarkers` (`L2880`) for live rendered overlay anchor coordinates; keep all focus rings `<= MAX_EDITORIAL_RETICLE_RADIUS_M` (`6.8 mm`); monitor `createDynamicOverlayBuffer(9200)` (`L737`, `27,600` vertex ceiling) when combining multi-aspect beams + tropical wedges in a single `SceneDirective`.
   - **Aperture Camera, Outside-Tap & Viewport Reset Checkpoints:**
     - `heavens/src/ui/guided-camera.js`: `createGuidedCameraController`, `clampAperturePan`, `uvToSafeAperturePan`, `isClientPointOutsideAperture`, `applyApertureClip`.
     - `heavens/src/render/engine.js`: `getApertureState()` (`L2380`) — use as the single deterministic readout for Viewport Reset Checkpoints (`zoom`, `panX`, `panY`, `apertureLocked`, `collarVisible`, `collarScale`, `worldHorizonRimHidden`, `discCenterX/Y`, `discRadiusPx`, `layoutMode`).
     - `heavens/src/app.js`: `handleTapOutsideAperture(clientX, clientY)` (`L12489`) — already handles `guidedState.userManualTapOverride` snap-back to active beat vs `toggleGuidedDetailedSky()` vs Explorer reset. Wire Module 3's compiled beat reset checkpoints into this path instead of attaching parallel click/tap listeners on `#stage`.
   - **Exterior Instrument Collar & Bottom-Safe Whisper Zones:**
     - `heavens/src/ui/guided-instrument-collar.js`: All dynamic `SceneDirective` collar annotations MUST route through `addCurvedRimLabel` / `avoidBottomWhisperZone` respecting `COLLAR_BOTTOM_SAFE_ZONE_DEG` (`[140°, 220°]`) so zero text ever overlaps `#guided-whisper-cue`, and pinned callouts MUST preserve `>= PINNED_CALLOUT_MIN_CLEARANCE_PX` (`18 px`) clearance.
2. **Hard Regression Floor & Zero Legacy PII:**
   - Maintain **75/75** existing tests passing under `node --test --test-concurrency=4 heavens/tests/*.test.mjs` (plus new Module 3 compiler, Daily Leda, and checkpoint tests).
   - Enforce **zero** Kyle / Winchester / June 20, 1991 legacy PII leakage across `guided-tour-data.js`, `guided-tour-board.js`, `onboarding-tour.js`, `guided-instrument-collar.js` (`M2-T2`), and all compiled `SceneDirective` + Daily Leda copy (`LEGACY_PII_PATTERNS` + `enforceTruthVeto`).
   - Enforce Noon-chart honesty (`timeUnknown: true` e.g. Kenji) in both the `SceneDirective` compiler and Daily Leda Reading Engine — never compile Rising, MC, or Whole-Sign House beats when birth time is unknown.
