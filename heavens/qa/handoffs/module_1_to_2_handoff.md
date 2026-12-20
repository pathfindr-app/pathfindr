# Module 1 → Module 2 Handoff Brief & Fresh Squad Prompts

**Project:** Map of the Heavens — Ground-Up Rebuild  
**From:** Module 1 (5-Tier Truth Engine, Precession Reconciler, Consensus Matrix, Noon-Chart Honesty, 30° Tropical Wedge Geometry) — **SIGNED OFF (58/58 passing)**  
**To:** Module 2 Parallel Squad — **2A (Locked Outer Instrument Collar & Interior Aperture Zoom)** + **2B (Off-Icon Color-Matched Typography, Subtle Refined Focus, Clutter Dimming, `M1-T2` Hygiene & HUD Overlap Fix)**  
**Source Authority:** Verified directly against live repo files and `heavens/qa/handoffs/module_1_retrospect.md`.

---

## 1. Verified Module 1 Contracts & Exact Exported Symbols

Module 2 builders may rely on these verified exports **without re-reading Module 1 implementation**:

| File | Verified Exports / Signatures | Guaranteed Behavior |
|---|---|---|
| `heavens/src/ephemeris/truth-engine.js` | `TRUTH_ENGINE_VERSION` (`"1.0.0"`), `LEGACY_PII_PATTERNS`, `reconcileTropicalAndIau(eclLonDeg, j2000Vec, skyMatrix)`, `computeVerifiedTruthSnapshot(opts)`, `auditTruthClaims(claims, snapshot)`, `enforceTruthVeto(claims, snapshot)` | Deterministic 5-tier ephemeris + precession reconciler + consensus + fail-closed `VETO`. Rejects nullish/non-finite inputs (`null`), enforces Noon-chart (`timeUnknown: true`) honesty, Law 3 domain separation across all 76 non-zodiac IAU constellations + 31 fixed stars. |
| `heavens/src/ephemeris/astrology.js` | `ZODIAC_SIGNS`, `SHOWCASE_PERSONAS` (`rowan`, `elena`, `soren`, `maren`, `kenji`), `DEFAULT_BIRTH_PROFILE` (`rowan`), `KNOWN_LOCATIONS`, `OUTLOOK_RANGES`, `eclipticLonToZodiac(lonDeg, j2000Vec)`, `computeAscendantAndMc(...)`, `computeBirthChart(...)`, `scanOutlookAlerts(...)`, `samplePlanetTransitPath(...)`, `sampleMultiplePlanetTransitPaths(...)`, `buildRetrogradeJ2000Loop(...)`, `computeDailyNatalBrief(...)` | `eclipticLonToZodiac` obeys Law 2 (`strictMod360` -> `null` on invalid inputs; preserves `0°` Aries) and returns `iauHostCode: null` when `j2000Vec` is absent. `timeUnknown: true` omits Rising/MC/houses (`null` / `[]`). |
| `heavens/src/data/astro-consensus-matrix.js` | `CONSENSUS_BODIES` (16), `CONSENSUS_SIGNS` (12), `CONSENSUS_ASPECTS` (5), `CONSENSUS_HOUSES` (12), `CONSENSUS_ELEMENTS` (4), `CONSENSUS_RETROGRADE`, `getPlanetaryFluency(...)`, `computeAspectDirectionality(...)`, `buildSkyFormulaBreakdown(...)` | Gate-0 Law 3 separation (`domain !== "astrology"` emits sky-arc geometry only); Law 2 `toFiniteNumberOrNull` on all angles. |
| `heavens/src/render/sky-demo-layer.js` | `computeTropicalWedgeSpec(eclLonDeg, opts)`, `eclipticLonToJ2000Vec(lonDeg, jdUtc, obliquityDeg, precMatOverride)`, `createSkyDemoLayer({ sharedUniforms, onStateChange })` | `computeTropicalWedgeSpec` returns `null` on nullish/blank/non-finite inputs and preserves `0`/`-0`/`"0"`/`360` as Aries `[0°, 30°]`. `spec.tropicalWedges` already renders 30° wedges **before** beams/markers in `renderAspectMode` (`L1305`) and `renderNatalTransitsMode` (`L1926`), and reuses `drawTropicalSignWedge` in `renderPrecessionMode` (`L1706`) & `renderNatalPlacementMode` (`L2139`). |
| `heavens/src/ephemeris/compass-engine.js` | `toFiniteNumberOrNull(v)`, `classifyCompassTarget(...)`, `computeEclipticDeltaDeg(...)`, `isAstrologicalTarget(...)` | Single-engine routing + Law 2 strict numeric parsing (rejects `null`, `undefined`, `""`, booleans, `NaN`, `Infinity`, objects, arrays). |

### Verified Existing Module 2 Anchor Symbols (Exact Current Codebase State)

- **`heavens/src/render/engine.js`**:
  - `createHeavensEngine({ canvas, catalogs, layoutBuilder, initialPreset, quality, onFocusChange })`
  - Cameras & zoom state: `orthoCam` (`L188`, frustum scaled by `invZ = 1 / Math.max(0.5, zenithZoom)` at `L1202-1208`), `zenithZoom` (`L1039`), `zenithPanX`/`zenithPanY` (`L1040-1041`), `compassBearingDeg` (`L1042`), `layoutMode` (`"plate" | "stage"`, `L313`), `guidedTourFraming` (`L315`).
  - Glowing rim beacon: `horizonPullGeo` + `horizonPullMat` (`Mat_Horizon_Directional_Pull`, `L492-525`) — currently in world space, so it scales off-screen when `orthoCam` zooms in!
  - `layoutInstance = layoutBuilder(scene, layoutSharedMaterials, currentZStack)` (`L1011`).
  - Returned API (`L2794-2866`): `setZoom`, `getZoom`, `setPan`, `getPan`, `setCompassBearing`, `getCompassBearing`, `getPosterScreenBounds`, `clientToSheetPoint`, `projectWorldToClient`, `pickAtClientPoint`, `setHorizonPull`, `setSkyDemo`, `setSkyDemoDim`, `setSkyVeilMode`, `setGuidedConstellationVeil`, `focus`, `layoutRenderer: layoutInstance`, `layers: { stars, planets, constellations, milkyWay, skyDemo }`.
- **`heavens/src/layout/frame-geometry.js`**:
  - Exports: `EB_GARAMOND_ADV_REGULAR`, `EB_GARAMOND_ADV_ITALIC`, `charAdvancesM`, `measureTextM`, `formatDateHeader`, `formatDmsCoords`, `formatLstHms`, `buildArcTextSpec`, `buildHorizonTicksAndNumerals`, `buildSheetFrame`, `buildCompleteFrameGeometryData` (`L1110-1178`, returns `{ frameMerged, neatlineMerged, horizonRimMerged, natalRulesMerged, zenithMerged }`).
  - Sheet disc constants (`contracts.js` `SHEET`): `SHEET.discCxM`, `SHEET.discCyM`, `SHEET.discRM` (`0.1710 m`), `SHEET.discOuterRimRM` (`0.1738 m`).
- **`heavens/src/ui/guided-camera.js`**:
  - Exports: `MIN_APERTURE_ZOOM` (`1.0`), `MAX_APERTURE_ZOOM` (`2.6`), `DEFAULT_APERTURE_DURATION_SEC`, `DEFAULT_SKY_SLEW_DURATION_SEC`, `DEFAULT_DRIFT_RATE_MIN_PER_SEC`, `easeInOutCubic`, `easeInOutQuint`, `shortestModularDelta`, `computeMaxAperturePan`, `clampAperturePan`, `uvToSafeAperturePan`, `applyApertureClip(viewportSlotEl, bounds, { enabled })` (`L138-156`), `createGuidedCameraController(deps)`.
- **`heavens/src/layout/layout-renderer.js`**:
  - `createLayoutRenderer(scene, sharedMaterials, zState)`: creates `neatlineMesh` (`"heavens_neatline_rect"`, `L396`), `horizonRimMesh` (`"heavens_horizon_rim"`, `L401`), `planetLeaderLines` (`"heavens_planet_leaders"`, `L444`), `textBatch` / `dynTextBatch` (`matTypography`, `matDynTypography`).
  - Note: Currently `horizonRimMesh` sits inside `root` in world coordinates, so zooming `orthoCam` pushes it outside the circular aperture!
- **`heavens/src/layout/label-solver.js`**:
  - Exports: `pointToObbDistM`, `solveSkyLabels`, `auditLabelSolution`.
  - Planet label placement lives in BOTH full solve (`L1032-1141`) and rigid celestial lock scrub solve (`L2042-2200`). Currently uses `rMin = isMoon ? 0.0076 : (isCrowded ? 0.0092 : 0.0064)` and `displayTxt = "${glyph} ${pname}${rxTag}"` (missing Tropical Sign/Role on highlighted birth/live placements; no marker-radius exclusion check against reticle/ring radius).
- **`heavens/src/render/planet-meshes.js`**:
  - Exports: `buildSunGeometry`, `createPlanetLayer` (`{ planetGroup, knockoutGroup, update, stepAnimations, setTransitTrails, setCleanPrintMode, setPlanetsBoost, applyPresetState, pick, getVisibleBodies, dispose }`).
  - Already has authentic per-planet dark/light palettes (`PLANET_COLORS_DARK`, `PLANET_COLORS_LIGHT`, `L32-56`) and subtle retrograde aura (`createRetrogradeAuraMaterial`, `L78-154`).
- **`heavens/src/ui/guided-instrument-collar.js`**:
  - Exports: `COLLAR_VIEWBOX_SIZE` (`600`), `COLLAR_DISC_R` (`256`), `renderExteriorInstrumentCollar(ctx)` (`L1093`), `renderInCircleMechanicalPortal(kind, ctx)`.
  - **Root cause of `"LIVE SKY · DEC 18"` vs `"Tap outside the circle for full starfield"` overlap:** `buildDualLayerMode` (`L425-434`) renders `botTitle` (`◎ LIVE SKY · DEC 18`) along `180°` (6 o'clock) at `R_LABEL = COLLAR_DISC_R + 22 = 278` (extending down to `r ≈ 290` below the sky circle), colliding directly with `#guided-whisper-cue` (`heavens/index.html:1583`, `.guided-whisper-cue` in `heavens/styles.css:6562, 10273`) at the top of `.guided-tour-caption-stage`!
  - Also contains `renderPinnedSkyCallouts(callouts, pal)` (`L1193-1290`) which pins on-sky callout pills in Guided Tour mode.
- **`heavens/src/app.js`** (Tap-outside-circle & aperture clip):
  - `syncGuidedOrreryBounds()` (`L4054-4087`) calls `applyApertureClip(posterSlotEl, ...)` ONLY when `isGuidedTourOpen && !guidedState.detailedSkyView` (not Explorer zoom!).
  - Tap-outside-circle handlers (`L12470-12508`) test `engine.clientToSheetPoint(e.clientX, e.clientY)` (`pt.u^2 + pt.v^2 > 1.0`). When zoomed IN (`zenithZoom > 1.0`), `clientToSheetPoint` uses the zoomed `orthoCam`, so screen clicks outside the visual circular aperture can misclassify as inside the disc, AND CSS `clip-path` on `#poster-viewport-slot` blocks pointer events outside the circle from reaching `#heavens-canvas`!

---

## 2. Locked Invariants That Must Not Be Broken

1. **Laws 1–4 (`heavens/AGENTS.md` & `heavens/ASTRONOMY_ASTROLOGY_CONTRACT.md`):**
   - **Law 1:** Real catalog/ephemeris provenance only; zero invented positions or aspects.
   - **Law 2:** Zero `Number(null)` / `|| 0` null-to-zero coercion on astronomical angles/longitudes — always use `toFiniteNumberOrNull` and omit geometry if `null` while preserving legitimate `0°` Aries.
   - **Law 3:** Strict separation between astronomy (IAU constellations/stars/sky arcs) and astrology (30° Tropical wedges, planetary/natal aspects); never conflate Tropical signs with IAU star constellations.
   - **Law 4:** Single-engine routing in `heavens/src/ephemeris/compass-engine.js`.
2. **Existing Test Gates (MUST stay 100% green):**
   - `node --test --test-concurrency=4 heavens/tests/*.test.mjs` — **all 58/58 existing tests MUST remain passing** (plus new Module 2 tests).
   - `heavens/tests/astrology.test.mjs`: 20-step smooth motion gate (`0` collisions, `<= 2` constellation jumps `> 6 mm`) & 60-step rigid celestial lock (`maxRigidJumpMm < 2.2 mm`).
   - `heavens/tests/layout.test.mjs`: `0` pairwise overlaps, `0` Mag 1..4 star collisions, `0` railroad collisions, `0` rim violations (`r <= 0.965`), `100%` visible art constellations (`46/46` live, `44/44` benchmark incl. `PUPPIS` & `TRIANGULUM`), `< 15.0 ms` solve time, `>= 75%` scrub pocket hold stability, `primaryMilkyWayPocketCount <= 64`.
   - `heavens/tests/tropical-wedge.test.mjs`: Preserve `computeTropicalWedgeSpec` edge-case behavior and vertex-delta assertions (`L245-296`) when refining reticles/rings in `sky-demo-layer.js`.
   - `heavens/tests/truth-engine.test.mjs`: Preserve all 8 Truth Engine / Noon-chart / Law 3 / PII / minor-aspect tests.
3. **Buffer & Performance Ceilings:**
   - Monitor `createDynamicOverlayBuffer(9200)` (`sky-demo-layer.js:734`): zero silent geometry drops (`vCursor + 3 <= maxVerts`); raise cap explicitly if needed. Zero per-frame `BufferGeometry` or `Float32Array` allocations inside hot render loops.

---

## 3. Dispatched Fix Tickets Bundled Into Module 2

| Ticket | Owner | Exact File & Lines | Required Fix |
|---|---|---|---|
| **M1-T2** | **Module 2B** | `heavens/src/render/sky-demo-layer.js:195, 594-607, 792-805` | 1) Guard exported `eclipticLonToJ2000Vec` with `toFiniteNumberOrNull(lonDeg)` — return `null` on invalid input instead of coercing via `mod360(lonDeg)`.<br>2) In internal `eclipticLonToUnitVec` (`L792`), return `null` (instead of falling back to `[1, 0, 0]` = `0°` Aries) when `safeLon === null`, and guard all callers cleanly to skip `null` vectors.<br>3) Delete unreachable dead inner `pick()` at `L594-607` inside `createDynamicOverlayBuffer` (real `pick()` is at `L2812`). |

*(Deferred tickets `M1-T1`, `M1-T3`, `M1-T4`, `M1-T5` are explicitly OUT OF SCOPE for Module 2 — do NOT churn `astrology.js` or showcase fixtures.)*

---

## 4. Strict File-Ownership Partition (Zero Parallel Merge Conflicts)

Module 2A and Module 2B run **in parallel** on **strictly disjoint files**:

| Builder | Exclusive File Ownership | Cross-Module Interface Contract |
|---|---|---|
| **Module 2A** | `heavens/src/render/engine.js`<br>`heavens/src/layout/frame-geometry.js`<br>`heavens/src/ui/guided-camera.js`<br>`heavens/src/app.js` *(minimal aperture sync + tap-outside-circle reset hook only)*<br>`heavens/tests/aperture-collar.test.mjs` *(new)* | Exposes `engine.getZoom()`, `engine.getApertureState()` (`{ zoom, panX, panY, compassBearingDeg, apertureLocked, discCenterX, discCenterY, discRadiusPx }`), sets `sharedUniforms.uApertureZoom` (float, default `1.0`), and invokes `layoutInstance?.setApertureZoom?.(zenithZoom)` when zoom changes. |
| **Module 2B** | `heavens/src/render/sky-demo-layer.js`<br>`heavens/src/layout/label-solver.js`<br>`heavens/src/layout/layout-renderer.js`<br>`heavens/src/layout/text-atlas.js`<br>`heavens/src/render/planet-meshes.js`<br>`heavens/src/ui/guided-instrument-collar.js`<br>`heavens/styles.css`<br>`heavens/themes-extra.css`<br>`heavens/index.html`<br>`heavens/tests/labels-focus-hud.test.mjs` *(new)* | Implements optional `layoutRenderer.setApertureZoom(zoom)` (gracefully defaults to `1.0` if uncalled) and reads `sharedUniforms.uApertureZoom?.value ?? 1.0` for dynamic legibility scaling. Does NOT touch `engine.js`, `frame-geometry.js`, `guided-camera.js`, or `app.js`. |

---

## 5. Copy-Ready Fresh Prompts for Module 2 Builders

### Prompt 2A — Locked Outer Instrument Collar & Interior Aperture Zoom Engineer

```text
You are Module 2A Builder (Locked Outer Instrument Collar & Interior Aperture Zoom Engineer) for Map of the Heavens.

READ FIRST:
- heavens/AGENTS.md & heavens/ASTRONOMY_ASTROLOGY_CONTRACT.md (Laws 1–4 are mandatory)
- heavens/qa/handoffs/module_1_to_2_handoff.md (full verified contracts & invariants)

EXCLUSIVE FILE OWNERSHIP (DO NOT EDIT ANY OTHER FILES):
1. heavens/src/render/engine.js
2. heavens/src/layout/frame-geometry.js
3. heavens/src/ui/guided-camera.js
4. heavens/src/app.js (ONLY the aperture clip sync + tap-outside-circle reset hooks)
5. heavens/tests/aperture-collar.test.mjs (NEW unit tests)

OBJECTIVES:
1. Locked Outer Instrument Collar (NEVER disappears off-screen on zoom):
   - In `frame-geometry.js`, add a pure-math helper `buildLockedApertureCollarData(options)` (reusing the exact antique double-rim + 72 azimuth ticks + subtle degree/bearing angle strokes geometry style) and a pure-math helper `computeCollarTrackingState({ zoom, panX, panY, compassBearingDeg, discRM })` returning the locked collar scale (`1 / zoom`), tracking azimuth rotation / pan-bearing indicator angle, and outer aperture mask radius.
   - In `engine.js`, add a dedicated `lockedApertureCollarGroup` (double engraved horizon rim + 72 azimuth ticks + subtle cardinal/angle strokes + exterior aperture mask ring strictly outside `r = SHEET.discRM` in `"stage"` mode so interior sky layers never bleed past the circular aperture) AND bind `horizonPullMesh` (`Mat_Horizon_Directional_Pull`, the glowing rim beacon) to the same locked viewport border frame!
   - When `layoutMode === "stage"` (both Guided Tour AND Explorer Sky Circle mode), zooming IN (`zenithZoom > 1.0`) MUST zoom ONLY the sky interior inside the circular aperture while:
     * Hiding world-space `layoutInstance.root.getObjectByName("heavens_horizon_rim")` while `zenithZoom > 1.002` (preventing double rims or floating zoomed rings inside the starfield),
     * Keeping `lockedApertureCollarGroup` and `horizonPullMesh` permanently locked 1:1 to the fixed circular viewport frame border (positioned at `(camCenterX, camCenterY)`, scaled by `invZ = 1 / zenithZoom`),
     * Dynamically rotating/updating the collar bearing ticks & subtle rim index stroke to track the zoomed/panned sky & `compassBearingDeg`,
     * Preserving 16×20 `"plate"` print/tarot mode byte-cleanly (`lockedApertureCollarGroup` stays hidden in `"plate"` mode and during `cleanPrintMode`).
   - Add `uApertureZoom: { value: 1.0 }` to `sharedUniforms` in `engine.js`, call `layoutInstance?.setApertureZoom?.(zenithZoom)` inside `setZoom` / `updateCameras`, and expose `getApertureState()` on the returned engine API.

2. Interior Aperture Clip & Safe Panning Across BOTH Guided Tour & Explorer Stage Mode:
   - In `guided-camera.js`, add a pure helper `isClientPointOutsideAperture(clientX, clientY, bounds, marginPx = 0)` that tests screen-space distance against the locked base circular viewport (`hypot(clientX - discCenterX, clientY - discCenterY) > discRadiusPx + marginPx`), independent of `zenithZoom`!
   - In `app.js`, apply `applyApertureClip` cleanly in Guided Tour AND whenever Explorer `"stage"` mode is zoomed (`zenithZoom > 1.005`), AND ensure tapping/clicking outside the circular viewport border (including clicks landing on `#stage` outside CSS-clipped `#poster-viewport-slot`!) ALWAYS fires the tap-outside-circle reset cleanly:
     * In Guided Tour: toggles cleanly between full starfield and restoring the active guide beat targets, camera zoom/pan, collar, and dim state.
     * In Explorer mode: resets zoom/pan cleanly to `1.0×` centered view and clears active isolation/spotlight/reading pane.

ACCEPTANCE CRITERIA & VERIFICATION GATE:
- Run `node --test --test-concurrency=4 heavens/tests/*.test.mjs`: ALL existing 58/58 tests + new `heavens/tests/aperture-collar.test.mjs` MUST pass (covering locked collar scale/position invariance across zoom `1.0..2.6×`, collar tracking azimuth math, `isClientPointOutsideAperture` hit-testing at `1×` and `2.4×`, Law 2 null guards, and `"plate"` mode preservation).
- Zero edits outside your 5 owned files. Report exact test output and changed symbols.
```

---

### Prompt 2B — Off-Icon Color-Matched Typography, Subtle Refined Focus, Clutter Dimming, `M1-T2` & HUD Overlap Fix Engineer

```text
You are Module 2B Builder (Off-Icon Color-Matched Typography, Subtle Refined Focus, Clutter Dimming & HUD Overlap Fix Engineer) for Map of the Heavens.

READ FIRST:
- heavens/AGENTS.md & heavens/ASTRONOMY_ASTROLOGY_CONTRACT.md (Laws 1–4 are mandatory)
- heavens/qa/handoffs/module_1_to_2_handoff.md (full verified contracts, invariants & M1-T2 ticket)

EXCLUSIVE FILE OWNERSHIP (DO NOT EDIT ANY OTHER FILES):
1. heavens/src/render/sky-demo-layer.js
2. heavens/src/layout/label-solver.js
3. heavens/src/layout/layout-renderer.js
4. heavens/src/layout/text-atlas.js
5. heavens/src/render/planet-meshes.js
6. heavens/src/ui/guided-instrument-collar.js
7. heavens/styles.css
8. heavens/themes-extra.css
9. heavens/index.html
10. heavens/tests/labels-focus-hud.test.mjs (NEW unit tests)

OBJECTIVES:
1. Off-Icon Color-Matched Typography & Hard Outside-Circle Geometry Invariant:
   - Every highlighted Gold Birth Diamond and Cyan/Blue Live Planet Ring MUST display its Planet Name + Sign/Role (e.g., `SUN · GEMINI`, `SCORPIO MOON`, `JUPITER`, `SATURN`, `URANUS` — never bare icons alone).
   - Color-match typography cleanly to marker semantics: warm burnished gold for birth/natal placements, crisp celestial cyan/blue for live transiting/focused planets (respecting light-paper archival/sun theme legibility). Implement per-label role tinting cleanly in `text-atlas.js` + `layout-renderer.js` (and keep `guided-instrument-collar.js` pinned callouts color-matched).
   - Dynamic aperture zoom legibility: implement `setApertureZoom(zoom)` on `layout-renderer.js` (and respect `sharedUniforms.uApertureZoom?.value ?? 1.0`) so planet/natal labels scale smoothly inversely/sub-linearly with zoom (never ballooning into giant text at 2.4× nor shrinking below legibility at 1.0×).
   - HARD GEOMETRY INVARIANT in `label-solver.js` (and `guided-instrument-collar.js` pinned callouts):
     * Every planet and natal label OBB MUST sit strictly OUTSIDE its circular marker/reticle (`center-to-OBB-edge clearance >= markerRadiusM + minClearanceM`, never inside or touching the ring!).
     * Fix tight outer-planet clustering (Saturn / Uranus / Pluto / Moon conjunctions) via deterministic radial-angle staggering + stepped leader spacing so clustered labels NEVER overlap each other or any neighbor planet ring while strictly preserving ALL existing `layout.test.mjs` and `astrology.test.mjs` regression gates (0 collisions, <= 2 jumps > 6 mm, < 15 ms solve, <= 64 Milky Way pockets, `r <= 0.965`).

2. Kill Oversized Cartoonish Pulse/Shockwave Rings → Subtle Refined Editorial Emphasis & Clutter Dimming:
   - In `sky-demo-layer.js`, eliminate ALL oversized pulsing/expanding shockwave circles:
     * Replace `renderNatalPlacementMode` `16.0 mm` pulsing ring (`L2207`: `0.0138 + 0.0022 * breath`) and `18.7 mm` expanding shockwave (`L2229`: `0.0052 + 0.0135 * lockT`) with a crisp, tight engraved perimeter trace (`<= 0.0068 m` outer radius) and subtle steady vernier ticks.
     * Replace `renderNatalTransitsMode` oversized `8.6 mm` ring (`L1994`: `buf.addRing(..., 0.0086, ...)`) and oversized `addSpotlightReticle(..., 1.38)` calls (`L1323, L1388, L1392, L1466, L1472`) with refined, tight editorial perimeter hair-rings (`<= 0.0068 m` max radius, minimal subtle breath) + crisp per-body accent tinting in `planet-meshes.js` + stronger background dimming of uninvolved stars/constellations/bodies when focus or sky-demo spotlight is active.
     * Keep `spec.tropicalWedges` rendering intact and verify `tropical-wedge.test.mjs` vertex-delta assertions (`L245-296`) remain 100% green.

3. Bundle Upstream Ticket `M1-T2` in `sky-demo-layer.js`:
   - Guard exported `eclipticLonToJ2000Vec` (`L195`) with `toFiniteNumberOrNull(lonDeg)` — return `null` on invalid input.
   - In internal `eclipticLonToUnitVec` (`L792`), return `null` on invalid `lonDeg`/`latDeg` (zero silent fallback to `[1, 0, 0]` = 0° Aries) and ensure all callers skip `null` vectors cleanly.
   - Delete unreachable dead inner `pick()` at `L594-607` inside `createDynamicOverlayBuffer` (keep real `pick()` at `L2812`).

4. Fix HUD Overlap Bug (`"LIVE SKY · DEC 18"` vs `"Tap outside the circle for full starfield"`):
   - Root cause verified in `heavens/src/ui/guided-instrument-collar.js:425-434` (`buildDualLayerMode` draws `botTitle` at `180°` / 6 o'clock extending to `r ≈ 290` right onto `#guided-whisper-cue` at the top of `.guided-tour-caption-stage`!).
   - Relocate/rebalance the `"LIVE SKY · <DATE>"` collar arc/pill (e.g., upper-right/shoulder arc or clean top-arc split / safe clearance spacing above `.guided-whisper-row`) AND adjust `.guided-whisper-row` / `.guided-whisper-cue` / `#sky-live-clock` / `#sky-target-status` / `#sky-zoom-pill` spacing in `styles.css` / `themes-extra.css` / `index.html` so `"LIVE SKY · <DATE>"` (and any date pills or collar arcs) NEVER clip or collide with `"Tap outside the circle for full starfield"` or the sky rim on BOTH desktop (`1440×900`) and mobile (`390×844`).

ACCEPTANCE CRITERIA & VERIFICATION GATE:
- Run `node --test --test-concurrency=4 heavens/tests/*.test.mjs`: ALL existing 58/58 tests + new `heavens/tests/labels-focus-hud.test.mjs` MUST pass (testing: 1) off-icon outside-circle clearance invariant for planet & clustered Saturn/Uranus/Pluto labels, 2) max reticle/ring radius cap <= 7.0 mm & zero expanding shockwaves in `sky-demo-layer.js`, 3) `M1-T2` null-safety on `eclipticLonToJ2000Vec` and removal of dead inner `pick()`, 4) collar SVG geometry clearance verifying zero 6-o'clock bottom-rim collision with `.guided-whisper-cue`).
- Zero edits outside your 10 owned files. Report exact test output and changed symbols.
```

---

## 6. Module 2 Verification & Sign-Off Gate (Before Module 3 Handoff)

1. **Automated Node Test Suite (Mandatory — Zero Skips):**
   ```bash
   node --test --test-concurrency=4 heavens/tests/*.test.mjs
   ```
   - Must pass **100%** of all 12 existing test files (`58/58`) PLUS both new Module 2 test suites (`aperture-collar.test.mjs` and `labels-focus-hud.test.mjs`).
   - Specifically confirm zero regressions in `astrology.test.mjs` (`<= 2` jumps `> 6 mm`), `layout.test.mjs` (`0` collisions, `< 15.0 ms`, `<= 64` Milky Way pockets), `tropical-wedge.test.mjs`, and `truth-engine.test.mjs`.
2. **Real Chrome Visual & Interactive QA via `chrome-devtools` MCP (Desktop `1440×900` + Mobile `390×844`):**
   - Start local static server for `/heavens/` and inspect in **real Google Chrome** via `chrome-devtools` MCP (both `1440×900` desktop and `390×844` mobile):
     1. **Aperture Zoom & Locked Outer Collar:** Zoom in to `1.8×`–`2.4×` in both Guided Tour and Explorer Stage mode — verify the antique outer degree ring, horizon bearings, subtle angle strokes, and glowing rim beacon stay **permanently locked to the circular viewport border** while ONLY the interior starfield zooms (zero clipped bleed outside the circle, zero missing bezel).
     2. **Tap-Outside-Circle Reset:** Click/tap outside the circular aperture while zoomed in — verify clean reset to active beat targets (Guided Tour) or 1× unobstructed full view (Explorer).
     3. **Off-Icon Color-Matched Labels & Cluster Clearance:** Inspect highlighted Gold Birth Diamonds (`SUN · GEMINI`, `SCORPIO MOON`, etc.) and Cyan/Blue Live Planet Rings (`JUPITER`, `SATURN`, `URANUS`, etc.) — verify every highlighted body shows its color-matched Name + Sign/Role cleanly **outside** its marker ring with zero overlap in clustered regions.
     4. **Refined Focus & Zero Oversized Shockwaves:** Confirm zero cartoonish expanding pulse rings; confirm subtle perimeter emphasis + crisp dimming of background stars/constellations.
     5. **Zero HUD Collisions:** Measure bounding boxes (`getBoundingClientRect()`) of `"LIVE SKY · <DATE>"` / collar SVG bottom arc vs `#guided-whisper-cue` (`"Tap outside the circle for full starfield"`) and `#sky-live-clock` / `#sky-zoom-pill` / `#sky-target-status` — assert **0 px intersection** on both `1440×900` and `390×844`, plus zero console errors.
