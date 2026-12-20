# Map of the Heavens — Cross-Team Dispatch Briefs (V4 Zero-Conflict Rollout)

**Issued:** 2026-12-18  
**Master Scaffold:** [OWNER_DIRECTIVE_V4_SCAFFOLD.md](./OWNER_DIRECTIVE_V4_SCAFFOLD.md)  
**Laws Governing All Teams:** [AGENTS.md](../AGENTS.md) & [ASTRONOMY_ASTROLOGY_CONTRACT.md](../ASTRONOMY_ASTROLOGY_CONTRACT.md) (Laws 1–4 mandatory; `node --test --test-concurrency=1 heavens/tests/*.test.mjs` must pass 100%).

---

## Wave 0 — Shared Foundational Contracts (Land FIRST by Integration Gatekeeper)

Before parallel teams execute Wave 1, land these **3 pure additive contracts** (zero edits to team-owned UI files):

1. **`heavens/src/data/celestial-tokens.js` *(NEW — pure ES module, zero DOM deps)*:**
   - **Single Canonical 12-Body Mineral Pigment Palette** (eliminating the current 8-way glyph/color fragmentation and yellow-ochre collision across Sun/Saturn/Jupiter/Rising/MC; WCAG verified on `#090c11`, `#1d352c`, and `ARCHIVAL_SUN` `#f2e8bc`):
     - `Sun ☉`: `#FFD447` (dark) / `#7D5200` (light)
     - `Moon ☽`: `#F4F0E4` / `#374152`
     - `Mercury ☿`: `#B3D6F2` / `#2F5170`
     - `Venus ♀`: `#FF9EB5` / `#942646`
     - `Mars ♂`: `#FF6E4E` / `#A62211`
     - `Jupiter ♃`: `#FFA347` / `#914308`
     - `Saturn ♄`: `#C9CC6B` / `#585E12`
     - `Uranus ♅`: `#5BE8F2` / `#0B6270`
     - `Neptune ♆`: `#6E9EFF` / `#1C3D8F`
     - `Pluto ♇`: `#DE8FE6` / `#73267D`
     - `Rising (ASC)`: `#6EE2A8` / `#146642`
     - `Midheaven (MC)`: `#A896FF` / `#46328A`
     - `NorthNode ☊`: `#DEC792` / `#6E5422`
   - **Canonical Morphology Law:**
     - **Shape = Temporal Layer:** **Natal** = inscribed 45° brass diamond lozenge (`◆`); **Live** = luminous circular astrolabe beacon (`◎`) with ecliptic velocity tick (`℞` cinnabar barb when retrograde).
     - **Color + Bespoke Vector Sigil = Planetary Identity:** ZERO anonymous cyan circles, ZERO bare gold squares, ZERO raw OS Unicode fallback drift.
   - **Shared `renderPlanetMedallionSvg(name, { role: "natal"|"live"|"neutral", size: 10|14|18|24, isLightPaper, isRetrograde, motionAngleDeg, focused })`** + **`ENGRAVING_TOKENS`** (`hairline: 0.65`, `structural: 0.95`, `glyph: 1.25`, `primaryArc: 1.65`, `emphatic: 2.20`) + **10-Theme `getThemeVisualPalette(presetId)`** covering all 10 presets (`ASA_SMITH_1850` through `ARCHIVAL_SUN`).

2. **`heavens/src/ui/state-bus.js` *(Additive Slices Only)*:**
   - Add `chronometer` slice (`SET_CHRONOMETER`): `{ syncedRevision, kind, isoUtc, jdUtc, dateIso, dateSpoken, dateUpper, timeLocalStr, tzLabel, exactStamp, isLiveWallClock, lstMode, lstDeg, kicker, subLabel, precessionYear, progressFrac }`.
     - **Date Honesty Law:** `"Today"`/`"Tonight"` allowed ONLY when `isLiveWallClock === true`. Every guided/delivered script and every scrubbed view MUST display `dateSpoken` / `dateUpper` (e.g., `"December 18, 2026"`).
   - Add `viewTransform` slice (`SET_VIEW_TRANSFORM` / `RESET_VIEW`): `{ syncedRevision, zoom, apertureZoom, panX, panY, bearingDeg, isDirty }` where `isDirty = zoom > 1.01 || apertureZoom > 1.01 || Math.hypot(panX, panY) > 2 || Math.abs(bearingDeg) > 0.5`.

3. **Zero-Collision File Boundary Law:**
   - **NO parallel team directly edits `heavens/src/app.js`, `heavens/index.html`, `heavens/styles.css`, `heavens/sw.js`, `heavens/src/render/engine.js`, or another team's CSS/JS.**
   - Each team works strictly inside its owned files and appends any needed `app.js`/`index.html`/`styles.css`/`sw.js` glue hook to its handoff notes; the Integration Gatekeeper applies shared wiring once and bumps ONE unified cache version (`?v=20261219v4` + `sw.js` `v46`).

---

## Dispatch 1 — Mobile UI Redesign Team (`4940907f-811b-4a06-876a-56fddf6d0a64`)
- **Owned Files:** `heavens/src/ui/mobile-instruments.js`, `heavens/mobile-ui.css`, `heavens/src/ui/text-scale.js`, `heavens/tests/mobile-ui.test.mjs`.
- **Mandatory V4 Actions:**
  1. **Universal Color-Coded Planet Icons:** Import `renderPlanetMedallionSvg` & `resolvePlanetToken` from `../data/celestial-tokens.js` across `#mobile-compass-stage`, `#mobile-chalk-top-readout`, and Bottom Chalkboard legend. Delete `mobile-ui.css:2733–2736` hiding `.ephem-vis-below svg` so below-horizon planets keep their color-coded glyph inside a dimmed medallion.
  2. **Single-Source-of-Truth Integrated Clock (Zero Sky Cut-Over):** Subscribe `deps.stateBus.subscribeSurface("chronometer", ...)` so `#mobile-chalk-top-readout` & `#mobile-edge-timeline-panel` never show stale `"Local Horizon · Live Sky"` or drift from the sky disc. Move chronometer cleanly into the flush bezel/equator channel (never cutting across the circle!). Fix `.m-chalk-meta-row` `flex-wrap: nowrap`.
  3. **Maximize Sky Circle + Simultaneous Chalkboard + Tap-to-Expand Folio:** Target `364–368 px` sky disc on `390×844` (`338–342 px` on `375×667`). Support simultaneous **Bottom Chalkboard Diagram Slot** (Aspect Compass + Orbital Pace side-by-side/elastic beneath the live circle) + **Tap-to-Pause Expanded Reading Folio** collapsing chalkboard to a `32–44 px` planet-icon strip while reading.
  4. **Accidental-Scroll Guard, Unified Reset View & Open QA Fixes:** Subscribe to `viewTransform` and replace the colliding `#sky-zoom-pill` + `.m-collar-north-reset` (`top: 96px`) with ONE engraved **`↺ Reset View`** control (zero `1.005–1.06×` dead zone; hide desktop `#btn-sky-zoom-panels` on `<= 1039px`). Add `overscroll-behavior-y: contain` on `.m-moments-list` & drawers; fix collapsed-dock drawer `bottom`; align `MOBILE_TEXT_SCALE_STEPS` (`L82`) to `text-scale.js` min `0.90`; fix `buildEdgeTimelineTicksSvg()` `height="112"`; fix dead `is-cosmic-rose`/`is-cosmic-emerald` selectors via `data-theme-preset`; finish `p2_14_rotated_135`.

---

## Dispatch 2 — Desktop UI & Onboarding Team (`ff68736d-0c63-4d3d-b814-c124f19e6fe9`)
- **Owned Files:** `heavens/src/ui/desktop-instruments.js`, `heavens/desktop-ui.css`, `heavens/src/ui/stearns-margins.js`, `heavens/src/ui/aspect-geometry-inset.js`, `heavens/src/data/astronomical-events.js`, `heavens/tests/desktop-ui-redesign.test.mjs`, `heavens/tests/reading-sync.test.mjs`.
- **Mandatory V4 Actions:**
  1. **Universal Color-Coded Planet Icons:**
     - `aspect-geometry-inset.js`: Delete duplicated `MINI_BODY_PATHS_24` (`L161–247`) & `MINI_ZODIAC_PATHS_24` (`L100–158`); replace anonymous concentric `<circle>` planet nodes (`L879, L989–1003, L1117–1123, L1476–1503`) with `renderPlanetMedallionSvg`.
     - `desktop-instruments.js`: Replace anonymous Point A diamond (`L767`), Point B circle (`L782`), and zenith dots (`L566–569`) in `renderCompassCrossSectionSvg` with planet-colored `renderPlanetMedallionSvg` (keeping delicate star crosshairs for constellations/stars — Law 3).
     - `stearns-margins.js`: Tint every `svgBodyGlyph` in Celestial Key (`L3413`), Live Ephemeris (`L4528`), and Natal Folio (`L3962`) via `celestial-tokens.js` (`Natal◆` vs `Live◎`).
  2. **Single-Source-of-Truth Clock & Citations Parity:** Wire `desktop-instruments.js` & `stearns-margins.js` to `stateBus.subscribeSurface("chronometer", ...)`; remove duplicate `Intl.DateTimeFormat` cascades. Fix **T1-2** (unhidden `.panel-live-clock` sub-header rail inside Reading/Sky Weather). Add Desktop **"Sources & Lineage"** drawer parity from `astro-citations.js`.
  3. **Stearns Visual Unity & Symmetric Center Corridor:** Align `aspect-geometry-inset.js` stroke weights to `ENGRAVING_TOKENS` and all 10 themes via `getThemeVisualPalette`; ensure `316 px` symmetric wings leave a `780 px` unclipped center corridor (`724–760 px` circle, zero `28.2 px` drawer-rim overlap!). Remove duplicate `NATAL_ASPECT_RULES` (`L249`) in favor of `compass-engine.js` (Law 4).
  4. **Scroll Guard, Reset View & Open QA Tier 1/2 Fixes:** Add `overscroll-behavior: contain` to `.st-scroll`, `#compass-drawer`, `#saved-moments-drawer`; mount engraved **`↺ Reset View`** in `#desktop-sky-context-strip` driven by `stateBus.viewTransform.isDirty`. Close **T1-3** (`.is-compact-themes-open` CSS match `L1470`), **T1-5** (compass horizon label collision guard), **T1-6** (`natalChart.placements`/`.eclLonDeg` in `syncCompassToReadingAspect`), **T1-7** (`#compass-tray-quickpick` `Jupiter` clip), **T1-10** (Law 2 `toFiniteNumberOrNull` in `aspect-geometry-inset.js`).

---

## Dispatch 3 — Deterministic Readings DB Team (`57295493-cc72-491c-8d79-c6447e353248`)
- **Owned Files:** `heavens/src/ephemeris/readings-engine.js`, `heavens/src/data/transit-interpretations-db.js`, `heavens/src/data/astro-citations.js`, `heavens/src/data/sky-events-catalog.js`, `heavens/tests/readings-engine.test.mjs`.
- **Mandatory V4 Actions:**
  1. **Universal Planet Tokens in Reading Payloads:** Delete duplicated `PLANET_SYMBOLS` (`readings-engine.js:114–131`); import `celestial-tokens.js` and attach `bodyTokens: [{ bodyName, role, tokenId, glyph, darkHex, lightHex, isRetrograde }]` on every transit/planet/aspect item so Mobile, Desktop, and Guided Mode render 1:1 matching medallions.
  2. **Date Honesty Law (Zero Stale `"Today"/"Tonight"` Leaks):** Add `isLiveWallClock` (default `false`) + `dateLabel` to `computeMultiHorizonReading`; anchor all relative copy in `readings-engine.js` (`L225, 2902, 2917–3216`) and `transit-interpretations-db.js` (`L602–2308`) to explicit `asOf.dateLabel` (*"Active on Dec 18, 2026"*, *"7-Day Arc from Dec 18, 2026"*). Unify `LIFE_ARENAS` labels between `readings-engine.js:168–172` and `transit-interpretations-db.js:73–91`.
  3. **Structured Reference-Frame Dataset for `houses_vs_constellations` & Expanded Reading Folio:** Export `REFERENCE_FRAME_EXPLAINER` + `buildHousesVsConstellationsBrief(natalChart, skyState, catalogs)` separating **12 Local Houses** (Earth 24h spin, suppressed on `timeUnknown: true`), **12 Tropical Zodiac Signs** (30° seasonal equinox wedges), and **88 IAU Star Constellations** (fixed J2000 star regions, pure astronomy, Law 3). Emit `conciseCaption (<= 140 chars)` + `expandedFolio` on reading items for the Tap-to-Pause Reading Viewer.
  4. **Tests:** Add date-honesty zero-`"tonight"`/`"today"`, `bodyTokens`, and `buildHousesVsConstellationsBrief` (including Kenji Noon Chart) tests to `readings-engine.test.mjs`.

---

## Dispatch 4 — Guided Story Engine V4 Team (`24c5713e` / `268fdd43`)
- **Owned Files:** `heavens/src/engine/{celestial-rules,esoteric-tarot-diagrams,frame-evaluator,story-engine,story-verifier}.js`, `heavens/src/ui/{magic-square,guided-instrument-collar,personal-guide-compiler,esoteric-glyphs}.js`, `heavens/src/render/{sky-demo-layer,planet-meshes,constellation-layer}.js`, `heavens/src/layout/{focus-typography,layout-renderer,focused-orbit-solver,label-solver}.js`, and engine tests.
- **Mandatory V4 Actions:**
  1. **Close All Missing/Frozen Beats + Add Mechanical Laws 11 & 12 (`story-verifier.js`):** Add `m2s2` Beat 2 (`"Meanwhile, slow outer planets"` — Jupiter/Saturn live spotlight + chalkboard pace plate), fix `m6s2`, `m7s1`, `m1s3`, `m5s1`, `m5s2`, `m4s2`, `m6s1`, `m1s4`, `m3s1–5`, `m7s2`, and enforce `BEAT_VISUAL_UNBACKED` + `CLAUSE_UNCOVERED_VISUAL` in `story-verifier.js`.
  2. **Restore Locked-Rim Internal Aperture Zoom (`1.0× → 2.1×`):** Remove forced `zoom = 1.0` wipe in `story-engine.js:164–178` & `frame-evaluator.js:216–223`; enforce `rimLocked: true` (`zoom * collarScale === 1.0`) with `1.0×` on full-wheel modes and `1.35×–2.10×` quintic S-curve aperture zoom on planet/cusp/precession spotlights.
  3. **`GuideSnapshotEpoch` Single Source of Truth + Date Honesty:** Unify `frame.epoch` across Clock, WebGL `uSkyMatrix`, Collar, and Narration; fix `houses`/`elements` falling through to `"LIVE SKY CLOCK"` (`frame-evaluator.js:438–454`); replace all 31 `"tonight"` + 9 `"today"` + 11 hardcoded `"2026"` strings with `snapshotDateSpoken`/`snapshotYear`; key daily clips on `dateBucket` (`YYYY-MM-DD`).
  4. **Golden 30° Band + Truthful Glowing Beam:** Explicitly explain the golden 30° tropical zodiac band in `m1s1` B1 and defer cyan wedges in `m1s2` until B7; remove dead code `app.js:7948–7979`; when `liveAlign.hasActiveAspect === false`, jump honestly to the next real tight aspect date; add additive bloom `Sky_Demo_Beam_Glow_Mesh` + tight conjunction starburst (`|Δλ| < 3°`).
  5. **Law 3 Constellation Art + Strict Z-Order + `+15%` Eased Focus Typography:** Pass loaded `catalogs` to highlight true J2000 IAU host constellations via smooth `smoothstep` in `constellation-layer.js:327–348`; split `sky-demo-layer.js` into Underlay (`renderOrder 13.5`) and Hollow Overlay (`renderOrder 16`) so 3D color-coded planet glyphs (`15`) always sit cleanly above stars & wedges; fix `solveSkyLabelsRigid` collisions; implement zero-churn `+15%` (`1.0 → 1.15×`) ease-in/out `renderScale` in `layout-renderer.js`.
  6. **Universal Color-Coded Planet Icons & 10-Theme Tarot Plates:** Re-export `celestial-tokens.js` from `celestial-rules.js`; add 3D `natalPlanetGroup` glyphs inside open gold diamonds in `planet-meshes.js`; add `addPlanetGlyphStrokes` in `sky-demo-layer.js`; fix all 5 anonymous-dot sites in `guided-instrument-collar.js`; upgrade `esoteric-tarot-diagrams.js` to all 10 themes + `renderPlanetMedallionSvg` + `pace_arcana` + `three_wheels_arcana`.
  7. **Build & Verify New Stress-Test Episode `houses_vs_constellations`:** Register in `story-engine.js`, test across Elena/Rowan/Kenji × `self`/`other` (`18/18` full matrix PASS under Laws 1–12!).
