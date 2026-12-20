# Module 2 -> Module 3 Handoff Brief & Parallel Build Prompts

**Prepared by:** Pass-Off Prompt Architect  
**Baseline Status:** Module 2 **APPROVED** (`75/75` tests passing across 14 suites via `node --test --test-concurrency=4 heavens/tests/*.test.mjs`; zero open P0/P1 blockers)  
**Module 3 Mission:** Build the deterministic **`SceneDirective` Script-to-Code Compiler** + **Daily Leda Reading Engine** (3A) and wire **Beat-Synced Playback, Viewport Reset Checkpoints, Below-Horizon Rim Beacon, & Legacy Kyle PII Purge** (3B) in strictly disjoint parallel lanes.

---

## 1. Verified Module 1 & Module 2 Contracts & Exact Exports

### A. 5-Tier Truth Engine & Canonical Consensus (Module 1)
- **`heavens/src/ephemeris/truth-engine.js`**
  - `TRUTH_ENGINE_VERSION` (`"1.0.0"`), `LEGACY_PII_PATTERNS` (`[/\bKyle\b/i, /1991-06-20/i, /June\s+20(?:th)?,?\s*1991/i, /Jun\s+20,?\s*1991/i, /\bWinchester\b/i]`)
  - `reconcileTropicalAndIau({ eclLonDeg, j2000Vec = null, jdUtc = 2451545.0, obliquityDeg = null, catalogs = null })` -> `{ tropical: { signName, signIndex, glyph, iauCode, element, modality, startDeg, endDeg, eclLonDeg, degInSign, degFormatted }, astronomical: { iauCode, iauName, entityIndex, j2000Vec, equatorial }, precessionReconciliation: { isOffset, offsetDegApprox, explanation } } | null`
  - `computeVerifiedTruthSnapshot({ birthProfile, observationDate, latDeg, lonDeg, tzOffsetStr, catalogs, majorOnly = true })` -> `{ schemaVersion, engineVersion, profile, timeUnknown, observation: { jdUtc, jdTt, lstDeg, obliquityDeg, latDeg, lonDeg, tzOffsetStr, hemisphere }, natalChart, skyState, liveNodes, natalPlacements, natalByName, livePlacements, liveByName, activeTransits, natalAspects, elementProfile: { tally, dominantElement, dominantCount, consensusElement } }`
  - `auditTruthClaims(claims, truthSnapshot, opts = { maxDegError: 1.5, allowHistoricalFixture: false })` -> `{ totalClaims, passedClaims, defects, passed }`
    - Claim `kind`s: `"placement" | "aspect" | "house" | "constellation" | "copy"`.
  - `enforceTruthVeto(auditResult)` -> `{ verdict: "PASS" | "VETO", blockingDefects, summary }`
- **`heavens/src/data/astro-consensus-matrix.js`**
  - `CONSENSUS_BODIES` (16 keys: `Sun..Pluto`, `Ascendant`, `Midheaven`, `Descendant`, `IC`, `North Node`, `South Node` — fields: `drive`, `verb`, `cycle`, `transitCue`, `shortRole`, `domainSpoken`, `paceSpoken`)
  - `CONSENSUS_SIGNS` (12 signs — fields: `index`, `startDeg`, `endDeg`, `glyph`, `iauCode`, `element`, `modality`, `season`, `style`, `styleTag`, `contrastSign`, `spokenPhrase`)
  - `CONSENSUS_ASPECTS`, `CONSENSUS_HOUSES`, `CONSENSUS_ELEMENTS`, `CONSENSUS_RETROGRADE`
  - `getPlanetaryFluency(bodyName, signName)`, `computeAspectDirectionality({ lonA, lonB, nextLonA, nextLonB, exactAngleDeg, bodyAName, bodyBName, bothNatal })`, `buildSkyFormulaBreakdown(...)`
- **`heavens/src/ephemeris/compass-engine.js`**
  - `toFiniteNumberOrNull(v)`, `COMPASS_ASPECTS` (`Conjunction` 8°, `Sextile` 6°, `Square` 7°, `Trine` 7°, `Opposition` 8° + minor aspects), `evaluateCompassMeasurement`, `findCompassAspectForDelta`, `findIauConstellationForJ2000Vec`, `projectJ2000ToLiveAltAz`
- **`heavens/src/ephemeris/astrology.js`**
  - `SHOWCASE_PERSONAS`: `rowan` (Seattle, Air/Water), `elena` (Brooklyn, Fire/Earth), `soren` (London, Water/Earth), `maren` (Sydney, Southern Sky), `kenji` (Tokyo, `timeUnknown: true` Noon Chart).
  - `DEFAULT_BIRTH_PROFILE === SHOWCASE_PERSONAS.rowan`.

### B. Sky Overlay, Engine Aperture & Rim Beacon (Module 2)
- **`heavens/src/render/sky-demo-layer.js`**
  - `MAX_EDITORIAL_RETICLE_RADIUS_M = 0.0068` (`<= 7.0 mm` hard cap on every reticle).
  - `computeTropicalWedgeSpec(eclLonDeg, opts = { signName, tone, alpha, showTicks, showGates })` -> `{ signIndex, signName, startDeg, endDeg, spanDeg: 30, degInSign, ... } | null` (Law 2: `null` on invalid input; preserves `0°` Aries).
  - `eclipticLonToJ2000Vec(lonDeg, jdUtc, obliquityDeg, precMatOverride)` -> `[x, y, z] | null`.
  - `spec.tropicalWedges` (`L1164, 1340, 1987`): consumed directly inside `engine.setSkyDemo(spec)`; skips invalid entries. Keep total overlay geometry within `createDynamicOverlayBuffer(9200)` (`27,600` vertex ceiling).
  - `layer.group.userData.overlayMarkers` (`L2880`): rendered overlay marker anchors.
- **`heavens/src/render/engine.js`**
  - `getApertureState()` (`L2380`): deterministic checkpoint readout `{ zoom, panX, panY, apertureLocked, collarVisible, collarScale, worldHorizonRimHidden, discCenterX, discCenterY, discRadiusPx, layoutMode }`.
  - `setHorizonPull(specOrNull)` (`L2071`, consumed at `L2787`): pass `{ vec: [x, y, z], tone: "gold" | "cyan" | "retrograde", label: "<Body>" }` to illuminate the glowing below-horizon outer rim beacon; pass `null` to clear.
  - `setSkyDemo(spec)`, `clearSkyDemo()`, `setGuidedConstellationVeil(mode)`.
- **`heavens/src/ui/guided-camera.js`**
  - `MIN_APERTURE_ZOOM = 1.0`, `MAX_APERTURE_ZOOM = 2.6`, `clampAperturePan`, `uvToSafeAperturePan`, `isClientPointOutsideAperture`, `applyApertureClip`, `createGuidedCameraController`.
- **`heavens/src/ui/guided-instrument-collar.js`**
  - `COLLAR_BOTTOM_SAFE_ZONE_DEG = { min: 140, max: 220 }`, `PINNED_CALLOUT_MIN_CLEARANCE_PX = 18`, `isAngleInBottomWhisperZone`, `avoidBottomWhisperZone`, `addCurvedRimLabel`, `renderExteriorInstrumentCollar`, `renderInCircleMechanicalPortal`.

### C. Existing Guided Tour & Leda Anchors (`app.js`, `personal-guide-compiler.js`, `leda-personalization.js`)
- **`heavens/src/ui/personal-guide-compiler.js`**
  - Exports: `PERSONAL_TOUR_MODE`, `PERSONAL_TOUR_SCHEMA_VERSION`, `sanitizeUserName`, `findPersonalShowcaseTransits`, `buildPersonalizedChartAndAppTour`, `applyAlignedBeatsToStep`.
  - **Locked Test Assertions (`personal-guide-pipeline.test.mjs`):** `tour.lessonCount === 7`, `tour.stepCount === 19`, every lesson `kind === "natal_transits"`, `validateGuidedLesson(lesson).valid === true`, zero raw birth year in `JSON.stringify(tour.lessons)` (Zero-DB-PII), `runFourLevelGuideQA(tour).verdict === "PASS"`, `lessons[2].steps.length === 5`, `lessons[4].steps[0].diagramKind === "precession_wobble"`, `lessons[6].steps[0].narrationScript` cites `moonReturn.dateSpoken`, Noon chart `elementTally` sums to `10`, avg compile `< 250 ms` across 8 personas.
- **`heavens/src/ui/leda-personalization.js`**
  - Exports: `LEDA_SESSION_MODES`, `SUPPORTED_COLLAR_MODES`, `SUPPORTED_PORTAL_KINDS`, `SUPPORTED_DIAGRAM_KINDS`, `LEDA_AUDIO_DEFAULTS`, `estimateNarrationSec`, `computeAnonymousChartSignature`, `buildDailyLedaLesson`, `buildMonthlyLedaLesson`, `buildNatalIntroLesson`, `isValidCameraFocus`, `isValidIsoTimestamp`, `validateGuidedLesson`, `createPersonalizedLedaAdapter`.
  - **Locked Test Assertions (`onboarding-leda.test.mjs`):** `step.narrationScript === step.caption` (`L159`), zero Kyle leakage across Daily/Monthly/Natal lessons, `adapter.getAvailableTracks()` returns 4 tracks including `COURSE_V1`, `adapter.compileTrack(LEDA_SESSION_MODES.COURSE_V1, { lessonIdx: 0 })` returns `id === "basics"` and `mode === LEDA_SESSION_MODES.COURSE_V1` (`L503-504`).
- **`heavens/src/app.js` verified playback anchors:**
  - `guidedState.userManualTapOverride` (`L4009`), `buildGuidedCollarCtx` (`L4665` `degree_tracker`, `L4805` `element_triad`), `setGuidedSkyTargetLons` (`L5178`), `applyGuidedRealDate` (`L5384`), `updateGuidedDiagramOnly` (`L5672`), `advanceGuidedStep` (`L5809`), `applyGuidedBeat` (`L5956`, declarative `beat.stage` at `L6282-6603`, non-`realDate` visibility guard at `L6731`), `renderGuidedStep` (`L7383`), `openGuidedTour` (`L7542`), `closeGuidedTour` (`L7610`), `openPersonalizedTour` (`L7706`), `openDefaultGuidedExperience` (`L7903`), `handleTapOutsideAperture` (`L12489`).

---

## 2. Locked Invariants (Must Not Be Broken)

1. **Laws 1–4 (`heavens/ASTRONOMY_ASTROLOGY_CONTRACT.md`):** Real ephemeris/catalog provenance (Law 1); zero null-to-zero coercion via `toFiniteNumberOrNull` preserving legitimate `0` (Law 2); strict astronomy vs. tropical astrology separation — lighting a 30° Tropical Wedge NEVER alters or mislabels the background IAU star constellation (Law 3); single-engine routing via `compass-engine.js` / `truth-engine.js` (Law 4).
2. **Test Floor:** All **75/75** existing tests pass under `node --test --test-concurrency=4 heavens/tests/*.test.mjs`.
3. **Noon-Chart Honesty (`timeUnknown: true`, e.g., `kenji`):** Never emit Rising, Ascendant, Midheaven, or Whole-Sign House claims in any `SceneDirective`, narration beat, collar label, or mini-diagram when `timeUnknown` is true; `elementTally` counts ONLY the 10 real planets (`sum === 10`).
4. **Zero Legacy Kyle PII & Zero-DB-PII:** Zero `Kyle` / `Winchester` / `1991-06-20` / `June 20, 1991` strings in live UI, fallbacks, compiled tours, or Daily Leda readings; zero raw birth year in persisted personalized tour manifests (`JSON.stringify(tour.lessons)`).
5. **Module 2 Spatial & Visual Caps:** `COLLAR_BOTTOM_SAFE_ZONE_DEG` (`[140°, 220°]`), `PINNED_CALLOUT_MIN_CLEARANCE_PX` (`18 px`), `MAX_EDITORIAL_RETICLE_RADIUS_M = 0.0068 m` (`<= 7.0 mm`), exact `zoom * collarScale === 1.0`, Explorer `.fs-control-bar` / `.fs-tools-dock` hidden in Guided Tour & Print Studio.

---

## 3. Dispatched Upstream Fix Tickets Bundled Into Module 3

| Ticket | Owner | Exact Files & Anchor Lines | Required Fix |
|---|---|---|---|
| **M1-T5** (+ **M1-T1**) | **3A** | `heavens/src/ui/scene-directive.js`, `personal-guide-compiler.js`, `leda-personalization.js`, (optionally `astrology.js:257-263, 415, 754`) | Route all aspect discovery & verification in `SceneDirective`, `personal-guide-compiler.js`, and `buildDailyLedaLesson` through `computeVerifiedTruthSnapshot` / `compass-engine.js` (`COMPASS_ASPECTS` / `evaluateCompassMeasurement`) so Daily Readings and `enforceTruthVeto` share ONE orb contract (zero disagreement in the `4.6°–8.0°` band). Do NOT break `astrology.test.mjs` or `compass-accuracy.test.mjs`. If touching `astrology.js`, also fix `M1-T1` (`L754`: `toFiniteNumberOrNull(centerJdUtc) ?? 2461388.8`) and avoid masking missing `dLonDegPerDay` as `0` where `null` is cleaner. |
| **M2-T1** | **3B** | `heavens/index.html:21-24, 2280` | Bump cache-bust query params on `styles.css`, `themes-extra.css`, `onboarding-tour.css`, `sky-sight-ui.css`, and `src/app.js` from `?v=20261217r` to `?v=20261218m3`. |
| **M2-T2** | **3B** | `guided-instrument-collar.js:1791, 1804`; `guided-tour-board.js:139-142, 401-405`; `onboarding-tour.js:2540`; `app.js:97, 825, 4070, 4499, 4528, 4540, 4597, 4608, 5382, 5682, 5684, 5706, 7550, 7627, 7693-7694, 13331, 13340` | Purge ALL hardcoded Kyle / June 20, 1991 / 28° Gemini / 14° Libra / 2° Leo fallback strings from live UI renderers and onboarding (`onboarding-tour.js:2540` -> `"Preview Rowan’s 101 Sample Course instead"` or `"Explore Sample Guided Course"`). Stop routing ANY live UI button/fallback (`openGuidedTour`, `onLaunchLedaGuide`, `onLaunchSampleGuide`, `btnGuidedSwitchKyle`) to legacy Kyle `guided-tour-data.js` — route default/sample tours through `openPersonalizedTour` with `SHOWCASE_PERSONAS.rowan` / active user chart. (Note: leave `guided-tour-data.js` untouched on disk if `onboarding-leda.test.mjs:503` still checks `COURSE_V1` `id === "basics"`, OR let 3A update `COURSE_V1` in `leda-personalization.js` to return a zero-Kyle Rowan lesson with `id: "basics"`!) |

---

## 4. Shared `beat.sceneDirective` Wire Contract (3A Producer <-> 3B Consumer)

Every compiled beat in `personal-guide-compiler.js` and `buildDailyLedaLesson` MUST attach `beat.sceneDirective` matching this exact contract so 3A and 3B integrate cleanly with zero guesswork:

```js
beat.sceneDirective = {
  schemaVersion: "heavens.scene-directive.v1",
  beatId: "personal_m1_1_b2",              // deterministic ID
  checkpoint: "chapter" | "step" | "midpoint" | null, // triggers Hard Viewport Reset Checkpoint in 3B
  layerMode: "intro" | "birth" | "live" | "dual_transit" | "ecliptic" | "sign_compare" | "houses" | "rim_beacon" | "elements" | "precession" | "retrograde" | "portal",
  camera: {
    zoom: 1.0..2.4,                        // clamped to [MIN_APERTURE_ZOOM, MAX_APERTURE_ZOOM]
    focus: "center" | "natal_core" | "live_planets" | "transit_beam" | "moon" | "horizon:east" | "aspect_pair" | "planet:<Body>" | "sign_slice:<Sign>" | "sign:<Sign>",
    framing: "wide" | "medium" | "tight",
    easeSec: 1.0..1.4,
  },
  observationIso: "2026-12-18T..." | null, // exact UTC timestamp if time-traveling (`realDate`)
  rotateToLons: [/* verified eclLonDeg[] guaranteeing featured targets are above horizon unless demoRimBeacon === true */],
  clutterDim: {
    dimBackgroundStars: true | false,
    veilMode: "spotlight" | "zodiac_belt" | "off",
    starDimFactor: 0.25..1.0,              // applied when dimming background clutter
  },
  spotlight: {
    focusedTransitName: "Sun" | "Moon" | ... | null,  // ONE live planet spotlighted at a time (never all cyan rings unless explicitly multi)
    focusedTransitNames: [/* optional multi-body list ONLY when beat explicitly introduces collective live planets */],
    focusedNatalLabel: "Natal Sun" | "Natal Moon" | ... | null,
    focusedNatalBodies: ["Sun"] | ["Sun", "Moon"] | [],
    showEclipticTrack: true | false,
    showZodiacWheelDivisions: true | false, // illuminates all 12 zodiac divisions cleanly on outer collar
    activeHouse: 1..12 | null,
    houseHighlightBodies: ["Sun"] | ["Moon"] | ["Sun", "Moon"] | [],
  },
  tropicalWedges: [
    // Validated via `computeTropicalWedgeSpec(lonDeg, { signName, tone, alpha })` — ZERO null entries!
    // e.g. Scorpio Moon at 214° lights up [210°, 240°] while IAU background stars stay strictly truthful!
  ],
  iauConstellations: [/* verified IAU names or zodiac names to highlight ONLY when truthful */],
  aspectBeam: {
    fromBody: "Jupiter", fromLonDeg: 112.4, fromSign: "Cancer",
    toNatalBody: "Sun",  toLonDeg: 201.2,   toSign: "Libra",
    aspectName: "Square", angleDeg: 90, orbDeg: 1.1,
    directionality: "Applying" | "Separating" | "Exact",
  } | null,
  demoRimBeacon: false | {
    active: true,
    bodyName: "<currently below-horizon live planet>",
    j2000Vec: [x, y, z],                   // verified unit vector with altDeg < 0 at observation instant
    altDeg: -18.4,
    azimuthDeg: 214.0,
    tone: "cyan" | "gold",
  },
  truthClaims: [/* structured claims audited by auditTruthClaims + enforceTruthVeto -> verdict === "PASS" */],
  vetoReceipt: { verdict: "PASS", totalClaims: 4, blockingDefects: [] },
};
```

---

## 5. Strict Disjoint File Partition for Parallel Module 3 Builders

- **Module 3A owns ONLY:**
  1. `heavens/src/ui/scene-directive.js` *(NEW)*
  2. `heavens/src/ui/personal-guide-compiler.js`
  3. `heavens/src/ui/leda-personalization.js`
  4. `heavens/src/ephemeris/astrology.js` *(ONLY if needed for `M1-T5`/`M1-T1` — 3B MUST NOT touch this file)*
  5. `heavens/tests/scene-directive.test.mjs` *(NEW)*
- **Module 3B owns ONLY:**
  1. `heavens/src/app.js`
  2. `heavens/src/ui/guided-tour-board.js`
  3. `heavens/src/ui/guided-instrument-collar.js`
  4. `heavens/src/ui/onboarding-tour.js`
  5. `heavens/index.html`
  6. `heavens/tests/guided-checkpoints.test.mjs` *(NEW)*

Zero overlapping files. Both lanes can execute 100% in parallel.

---

## 6. Copy-Ready Fresh Prompts for Parallel Module 3 Squads

### Prompt 3A — `SceneDirective` Script-to-Code Compiler & Daily Leda Reading Engine Engineer

```markdown
You are the **Module 3A Engineer (`SceneDirective` Script-to-Code Compiler & Daily Leda Reading Engine)** for Map of the Heavens.

Read first (mandatory):
- `heavens/AGENTS.md` and `heavens/ASTRONOMY_ASTROLOGY_CONTRACT.md`
- `heavens/qa/handoffs/module_2_to_3_handoff.md` (exact contracts, `beat.sceneDirective` wire schema, locked assertions)
- `heavens/src/ephemeris/truth-engine.js`, `heavens/src/data/astro-consensus-matrix.js`, `heavens/src/render/sky-demo-layer.js` (`computeTropicalWedgeSpec`)
- `heavens/src/ui/personal-guide-compiler.js` and `heavens/src/ui/leda-personalization.js`

**Strict File Ownership (touch ONLY these files):**
- `heavens/src/ui/scene-directive.js` (NEW)
- `heavens/src/ui/personal-guide-compiler.js`
- `heavens/src/ui/leda-personalization.js`
- `heavens/src/ephemeris/astrology.js` (ONLY if needed for `M1-T5`/`M1-T1`)
- `heavens/tests/scene-directive.test.mjs` (NEW)

**Core Engineering Requirements:**
1. **Create `heavens/src/ui/scene-directive.js`** — the single canonical `SceneDirective` Script-to-Code Engine powered directly by `computeVerifiedTruthSnapshot`, `reconcileTropicalAndIau`, `auditTruthClaims`, `enforceTruthVeto` (`truth-engine.js`), `CONSENSUS_*` (`astro-consensus-matrix.js`), and `computeTropicalWedgeSpec` (`sky-demo-layer.js`).
   - Export: `SCENE_DIRECTIVE_SCHEMA_VERSION`, `buildSceneDirectiveBeat`, `compileVerifiedBeatScript`, `selectBelowHorizonPlanet`, `resolveInFrameObservationTimestamp`, `verifyLessonDirectives`.
   - **Code-First -> Script-Second -> Fail-Closed VETO:**
     1. Compute verified astronomical & astrological truth FIRST (live & natal targets, exact `observationIso` / `rotateToLons` guaranteeing featured targets sit above the horizon unless `demoRimBeacon` is requested, camera framing `wide`/`medium`/`tight`, `clutterDim`, exact validated `tropicalWedges` via `computeTropicalWedgeSpec` — skipping any `null` — while keeping background IAU star constellations strictly truthful to `reconcileTropicalAndIau`, and `checkpoint: "chapter" | "step" | "midpoint" | null`).
     2. Assemble beat narration & chalk/formula copy directly from the verified `SceneDirective` and `CONSENSUS_*` dictionaries (eliminate duplicated `SIGN_STYLES`/`PLANET_ROLES`/`HOUSE_THEMES`/`ASPECT_DEFS` ad-hoc drift across `personal-guide-compiler.js` and `leda-personalization.js`).
     3. Audit EVERY beat & step through `auditTruthClaims` + `enforceTruthVeto` (hard throw on `VETO` — never emit an unverified beat!).
     4. Guarantee strict 1:1 visual-spoken parity:
        - Nothing is spoken that isn't visibly focused, centered, and cleanly labeled on screen in that beat's `sceneDirective`.
        - Nothing is drawn (gold diamond, blue ring, aspect beam) without Leda explicitly naming both bodies, what the birth placement means, and what today's live planet activates.
        - Smooth chapter-ending bridge handoffs (`"And we're going to pick up ... in the next lesson. Follow along."`).
2. **Fix ALL Live-QA Beat-Sync Defects in `personal-guide-compiler.js`** (while keeping `tour.lessonCount === 7`, `tour.stepCount === 19`, Zero-DB-PII, and `personal-guide-pipeline.test.mjs` + `runFourLevelGuideQA` 100% green!):
   - **Ch I Step 1 (Two Layers):** Label both Gold Birth Spots and Tonight's Blue Live Planets; dim background stars (`clutterDim.dimBackgroundStars = true`) when introducing blue live planets; on the live-alignment aspect beam beat, resolve a real verified active transit (or tightest live-to-natal alignment from `truthSnapshot`) and explicitly name BOTH bodies, what the birth placement means, and what today's live planet activates.
   - **Ch I Step 2 (Ecliptic & Planets):** When saying *"Sun, Moon, and planets glide along this golden track called the ecliptic"*, dim background stars, light up the golden Ecliptic track + `ECLIPTIC` label (`showEclipticTrack: true`), and name the live planets gliding on it. When introducing `Sun / Moon / Mercury / Venus / Mars / Jupiter`, state clearly whether we are inspecting Birth vs. Live sky and spotlight each planet **ONE BY ONE** (`focusedTransitName` single body — never lighting all blue rings at once!). When saying *"Now add the 12 zodiac signs"*, set `showZodiacWheelDivisions: true` so all 12 zodiac divisions illuminate cleanly on the outer circular collar.
   - **Ch I Step 2–3 (Sign Comparison `Sun Sign` <-> `Contrast Sign`):** Center & highlight user's Sun sign + its 30° `tropicalWedges` -> smoothly shift to Contrast Sign + its 30° `tropicalWedges` -> **snap cleanly BACK to the user's Sun sign** in the closing beat of that comparison (zero stuck wrong constellation!).
   - **Ch I Step 3 (12 Houses):** For charts with known birth time (`!timeUnknown`), keep the wheel centered (`focus: "center"`, `zoom: 1.0`), light up Sun + Sun's House in one beat (`activeHouse: sun.house`, `houseHighlightBodies: ["Sun"]`), then light up Moon + Moon's House in the next beat (`activeHouse: moon.house`, `houseHighlightBodies: ["Moon"]`) in exact beat sync! For `timeUnknown: true` (`Kenji`), preserve strict Noon-Chart honesty (zero Rising/House claims).
   - **Below-Horizon Rim Beacon Beat:** Add an explicit beat (inside Chapter VII App Tour or Chapter I/II without changing `lessonCount === 7` / `stepCount === 19`) teaching the glowing outer rim beacon: *"When you tap or measure a planet that is currently below the horizon, this glowing light on the outer rim shows its exact direction beneath you as it makes its way around the sky."* Populate `sceneDirective.demoRimBeacon` using `selectBelowHorizonPlanet(truthSnapshot)` so a real currently below-horizon planet (`altDeg < 0`, verified `j2000Vec`) actually triggers the rim beacon during that beat!
   - Tag `checkpoint: "chapter"` on beat 0 of every chapter's step 0, `checkpoint: "step"` on beat 0 of every subsequent step, and `checkpoint: "midpoint"` on midpoint milestone beats (e.g., Sign Comparison snap-back, Houses beat 1, Compass-to-Real-Sky jump).
3. **Wire `SceneDirective` + 5-Tier Truth Engine + `M1-T5` into Daily Leda Readings (`buildDailyLedaLesson` in `leda-personalization.js`):**
   - Resolve `truthSnapshot = computeVerifiedTruthSnapshot(...)` and select today's top & secondary live-to-natal transits through the unified `truth-engine.js` / `compass-engine.js` single orb contract (`M1-T5` — zero orb disagreement with `enforceTruthVeto` in the `4.6°–8.0°` band; if `astrology.js` is touched, also close `M1-T1` at `L754` without breaking `astrology.test.mjs`).
   - Attach verified `beat.sceneDirective` + `tropicalWedges` + `checkpoint` flags to every beat of `buildDailyLedaLesson`, preserve `step.narrationScript === step.caption` and zero Kyle leakage, and pass `enforceTruthVeto`.
   - Keep `adapter.compileTrack(LEDA_SESSION_MODES.COURSE_V1, { lessonIdx: 0 })` returning `id: "basics"` and `mode: LEDA_SESSION_MODES.COURSE_V1` (required by `onboarding-leda.test.mjs:503`), while sourcing zero Kyle PII!
4. **Write `heavens/tests/scene-directive.test.mjs`:**
   - Test all **5 Showcase Personas** (`rowan`, `elena`, `soren`, `maren`, `kenji`) through BOTH `buildPersonalizedChartAndAppTour` and `buildDailyLedaLesson`:
     - Every beat carries a valid `sceneDirective` with `vetoReceipt.verdict === "PASS"`.
     - Zero Kyle/legacy PII and zero raw birth year in personalized manifests.
     - `kenji` (`timeUnknown: true`) emits zero Rising/House claims and `elementTally` sums to `10`.
     - Ch I Step 2 planet walkthrough spotlights ONE planet per beat (`focusedTransitName`) + illuminates 12 zodiac divisions; Sign Comparison snaps cleanly back to user's Sun sign; Ch I Step 3 separates Sun House beat and Moon House beat; Below-Horizon Rim Beacon beat has a real `altDeg < 0` planet with finite `j2000Vec`.
     - `Scorpio Moon` (e.g. `214°`) emits Tropical Wedge `[210°, 240°]` while keeping IAU star constellation truthful to `reconcileTropicalAndIau`.
     - `M1-T5` single orb contract: a transit in the `4.6°–7.5°` band passes `buildDailyLedaLesson` AND `enforceTruthVeto` with zero orb contradiction.
     - Intentional mismatch / PII / fake Noon House injected into `compileVerifiedBeatScript` triggers hard `VETO` throw.

**Verification Gate:** Run `node --test --test-concurrency=4 heavens/tests/*.test.mjs` — ALL 75 existing tests + new `scene-directive.test.mjs` MUST pass 100%.
```

---

### Prompt 3B — Guided Playback Engine, Reset Checkpoints, Rim Beacon Wiring & PII Cleanup Engineer

```markdown
You are the **Module 3B Engineer (Guided Playback Engine, Viewport Reset Checkpoints, Rim Beacon Wiring & Legacy PII Cleanup)** for Map of the Heavens.

Read first (mandatory):
- `heavens/AGENTS.md` and `heavens/ASTRONOMY_ASTROLOGY_CONTRACT.md`
- `heavens/qa/handoffs/module_2_to_3_handoff.md` (exact `beat.sceneDirective` wire schema, Module 2 exports, `M2-T1`/`M2-T2` tickets, locked invariants)
- `heavens/PERSONALIZED_GUIDE_PIPELINE.md` Section 5 (5 V1 Kyle assumptions)
- Anchor lines in `heavens/src/app.js` (`L4009, 4499-4617, 4665-4825, 5178, 5384-5454, 5672-5715, 5809-5845, 5956-6758, 7383-7755, 12489, 13329-13345`), `heavens/src/ui/guided-tour-board.js`, `heavens/src/ui/guided-instrument-collar.js`, `heavens/src/ui/onboarding-tour.js`, `heavens/index.html`

**Strict File Ownership (touch ONLY these files):**
- `heavens/src/app.js`
- `heavens/src/ui/guided-tour-board.js`
- `heavens/src/ui/guided-instrument-collar.js`
- `heavens/src/ui/onboarding-tour.js`
- `heavens/index.html`
- `heavens/tests/guided-checkpoints.test.mjs` (NEW)

**Core Engineering Requirements:**
1. **Consume `beat.sceneDirective` Cleanly in `heavens/src/app.js`** (`applyGuidedBeat`, `applyGuidedRealDate`, `syncGuidedCollar`, `updateGuidedDiagramOnly`):
   - **Tropical Wedges:** Whenever `beat.sceneDirective?.tropicalWedges?.length > 0`, pass those pre-validated wedges into `engine.setSkyDemo({ ...spec, tropicalWedges })` (preserving Law 2 & `sky-demo-layer.js` `27,600` vertex budget).
   - **Clutter Dimming & Veil:** Respect `directive.clutterDim` (`dimBackgroundStars`, `veilMode`) and `directive.spotlight.showEclipticTrack` / `showZodiacWheelDivisions` (pass `showZodiacWheelDivisions: true` into exterior collar ctx so all 12 zodiac divisions light cleanly around the outer circular rim without violating `COLLAR_BOTTOM_SAFE_ZONE_DEG` `[140°, 220°]`).
   - **Single-Planet Spotlight:** When `directive.spotlight.focusedTransitName` is set, spotlight ONLY that single live planet (`transitPoints` = 1 focused body, never all blue rings simultaneously!), isolate it cleanly with its truthful IAU host constellation, and keep all focus reticles `<= MAX_EDITORIAL_RETICLE_RADIUS_M` (`6.8 mm`).
   - **Visibility Slew vs. Below-Horizon Rim Beacon:**
     - If `directive.demoRimBeacon?.active && Array.isArray(directive.demoRimBeacon.j2000Vec)`: do NOT slew that planet above the horizon — deliberately call `engine.setHorizonPull({ vec: directive.demoRimBeacon.j2000Vec, tone: directive.demoRimBeacon.tone || "cyan", label: directive.demoRimBeacon.bodyName })` so the user sees the glowing below-horizon rim beacon live during the rim-beacon teaching beat!
     - On ALL other beats (and on checkpoint reset / tour close), call `engine.setHorizonPull(null)` and slew LST (`setGuidedSkyTargetLons`) whenever any featured target in `directive.rotateToLons` or `beat.camera.focus` sits below the local horizon!
   - **Houses Beat Sync:** When `directive.layerMode === "houses"` and `directive.spotlight.activeHouse` is set, keep the wheel centered, pass `activeHouse` to both `skyDemo` (`mode: "houses"`) and `houses_dial` collar, and highlight `houseHighlightBodies` (`Sun` then `Moon`) cleanly.
2. **Enforce Hard Viewport Reset Checkpoints (`chapter`, `step`, `midpoint`) in `heavens/src/app.js`:**
   - Implement a single deterministic helper `enforceGuidedViewportCheckpoint(reason, { lesson, step, beat, immediate = false } = {})` invoked at:
     1. Every **chapter transition** (clicking lesson tab or advancing across chapters),
     2. Every **step transition** (`renderGuidedStep`, `advanceGuidedStep`),
     3. Every **midpoint milestone beat** (`beat?.sceneDirective?.checkpoint === "midpoint"` or `checkpoint === "chapter" | "step"`).
   - What a Hard Reset Checkpoint MUST cleanly reclaim (even if the user manually zoomed to `2.4x`, panned away, clicked a random star/nebula, or toggled manual portal/override):
     - Clear `guidedState.userManualTapOverride = false`, `guidedState.manualPortalOverride = null`, `guidedState.detailedSkyView = false`.
     - Clear stray user-clicked star/nebula focus (`clearAllIsolation()` before applying the beat's canonical atlas stack) and clear `engine.setHorizonPull(null)` (unless the checkpoint beat itself sets `demoRimBeacon`).
     - Reclaim camera zoom/pan to the canonical `beat.camera` / `directive.camera` preset (or `zoom: 1.0, pan: (0, 0)` on step/chapter reset) via `guidedCamera` + `engine.setZoom`/`engine.setPan`, verified against `engine.getApertureState()`.
     - Restore canonical active icons, labels, `tropicalWedges`, and exterior instrument collar state cleanly (integrating cleanly with existing `handleTapOutsideAperture` at `L12489` — do NOT attach duplicate `#stage` tap listeners).
   - Expose read-only test/debug hook `window.__heavensDebug?.getGuidedCheckpointState?.()` (or extend existing debug export in `app.js`) returning `{ checkpointCount, lastCheckpointReason, userManualTapOverride, apertureState: engine.getApertureState(), activeBeatId, activeRimBeacon }` so real Chrome QA can deterministically assert checkpoint resets!
3. **Harden ALL 5 V1 Kyle Assumptions (`PERSONALIZED_GUIDE_PIPELINE.md` Section 5):**
   - Guard V1 `natal_transits` staged reveals & `currentDailyBrief` hijacks (`app.js:6610, 6629, 6828, 7025, 8356, 8516-8550`) cleanly so personalized / `sceneDirective` steps are never hijacked.
   - In `buildGuidedCollarCtx` (`app.js:4665-4825`) and `updateGuidedDiagramOnly` (`app.js:5672-5715`), prefer `collarCfg.signIndices`, `collarCfg.element`, `collarCfg.activeSign`, `collarCfg.isRetrograde`/`motionDir`, `beat.realDate.orbDeg` (NO hardcoded `0.04` fallback when `orbDeg` is missing — use `toFiniteNumberOrNull`), and pass active user's `primarySign` / `primaryStyle` / `contrastSign` / `contrastStyle` (never hardcoded `"Gemini"`/`"Taurus"`!).
   - In `guided-tour-board.js`: parameterize `svgPersonalNatalRibbon` (respect `timeUnknown`; purge `"28° Gemini"`, `"14° Libra"`, `"2° Leo"` fallbacks at `L401-405` -> neutral `"—" / "Birth Sky"`), purge Kyle synthesis diagram (`L139-142` -> parameterized chart owner / active transit), verify `svgSignSliceMini` (`L653-710`) dynamically highlights `primarySign` vs `contrastSign`, and ensure `renderInCircleRetrogradeOrrery` receives `planetName`, `signName`, `isInferiorPlanet` from the active beat portal!
4. **Close Upstream Tickets `M2-T1` & `M2-T2` (Mandatory PII Gate):**
   - **`M2-T1`:** Bump `?v=20261217r` -> `?v=20261218m3` in `heavens/index.html:21-24, 2280`.
   - **`M2-T2`:**
     - Purge hardcoded Kyle fallback strings in `heavens/src/ui/guided-instrument-collar.js:1791, 1804` (`"GOLD HAND · KYLE'S GEMINI SUN"` -> `"GOLD HAND · YOUR BIRTH SUN"`, `"Frozen gold diamond locked at 28° Gemini (June 20, 1991)"` -> `"Frozen gold diamond locked at 12 o'clock on your birth sky"`).
     - Purge `heavens/src/ui/onboarding-tour.js:2540` (`"Preview Kyle’s 101 Sample Course instead"` -> `"Preview Rowan’s 101 Sample Course instead"`).
     - Purge ALL hardcoded Kyle fallback strings & live routing to legacy `GUIDED_LESSONS` in `heavens/src/app.js` (`L4499, 4528, 4540, 4597, 4608, 5382, 5682, 5684, 5706, 7550, 7627, 7693-7694, 13331, 13340`): default/sample tour launches MUST route through `openPersonalizedTour` with `SHOWCASE_PERSONAS.rowan` (or active user chart), with zero Kyle PII anywhere in live UI!
5. **Write `heavens/tests/guided-checkpoints.test.mjs`:**
   - Static & unit tests verifying:
     - Zero `Kyle` / `Winchester` / `1991-06-20` / `June 20, 1991` / `28° Gemini` / `14° Libra` / `2° Leo` legacy PII strings across `guided-instrument-collar.js`, `guided-tour-board.js`, `onboarding-tour.js`, `index.html`, and live UI paths in `app.js`.
     - `index.html` cache-bust tokens all match `?v=20261218m3`.
     - `renderInCircleMechanicalPortal("aspect_hinge", { storyStage: "gold_arm" })` with omitted `footTitle`/`footSub` emits zero Kyle PII and respects `COLLAR_BOTTOM_SAFE_ZONE_DEG`.
     - `renderGuidedMiniDiagram` (`natal_card`, `active_transit`, `sign_slice`, `aspect_protractor` synthesis) respects `timeUnknown: true` (`NOON CHART`, zero Rising), parameterizes `primarySign` vs `contrastSign`, and emits zero Kyle PII.
     - `renderExteriorInstrumentCollar` with `showZodiacWheelDivisions: true` keeps `[140°, 220°]` bottom whisper safe zone clear.
     - Checkpoint reset contract tests verifying chapter/step/midpoint reset clears `userManualTapOverride`, restores camera zoom/pan, clears stray focus, and toggles `setHorizonPull` cleanly for `demoRimBeacon` vs normal beats.

**Verification Gate:** Run `node --test --test-concurrency=4 heavens/tests/*.test.mjs` — ALL 75 existing tests + new `guided-checkpoints.test.mjs` MUST pass 100%.
```

---

## 7. Module 3 Integration & Real Chrome QA Gate (Post-Merge)

After both **3A** and **3B** finish, run the full verification gate before Module 3 sign-off:

1. **Automated Suite (Zero Regressions):**
   ```bash
   node --test --test-concurrency=4 heavens/tests/*.test.mjs
   ```
   Must report **100% PASS** (`75/75` existing + `scene-directive.test.mjs` + `guided-checkpoints.test.mjs`).
2. **Real Google Chrome Visual & Interactive Step-Through QA (Desktop `1440×900` & Mobile `390×844` via `chrome-devtools`):**
   - **Zero Console / Page Errors & Zero Kyle PII:** Verify fresh `?v=20261218m3` load, default showcase opens **Rowan** (zero Kyle strings anywhere in DOM, SVG collar, or mini-diagrams).
   - **Ch I Step 1 (Two Layers):** Gold Birth Spots + Blue Live Planets labeled cleanly; background stars dim when blue rings appear; aspect beam beat names BOTH bodies + birth meaning + live transit trigger.
   - **Ch I Step 2 (Ecliptic, Single-Planet Spotlights & 12 Zodiac Divisions):** Golden Ecliptic track & `ECLIPTIC` label light up with dimmed background stars; planets spotlight **one by one**; 12 zodiac divisions illuminate cleanly on the outer circular collar (bottom whisper zone `[140°, 220°]` clear).
   - **Ch I Step 2–3 (Sign Comparison Snap-Back):** Sun Sign (`tropicalWedge`) -> Contrast Sign (`tropicalWedge`) -> snaps cleanly BACK to Sun Sign (zero stuck wrong constellation).
   - **Ch I Step 3 (12 Houses & Noon Honesty):** For Rowan (`!timeUnknown`), wheel stays centered and highlights Sun + Sun's House then Moon + Moon's House in sync; switch to **Kenji** (`timeUnknown: true`) and confirm honest Noon Chart with zero Rising/House claims.
   - **Below-Horizon Rim Beacon Beat:** Confirm the glowing outer rim beacon actually illuminates at the verified azimuth of a currently below-horizon planet while Leda explains it, and clears on the next beat.
   - **Compass-to-Real-Sky In-Frame Aspect:** Confirm real-date jump frames both bodies inside the aperture (`r <= 0.78`) with zero clipped labels or oversized reticles (`<= 6.8 mm`).
   - **Daily Leda Reading:** Launch Daily Leda Reading and verify verified `SceneDirective` beats, tropical wedges, and zero Truth Engine veto defects.
   - **Mid-Lesson Manual Zoom / Random Tap Checkpoint Reset:** During playback, manually zoom to `~2.2×`, pan off-center, tap a random star/nebula -> advance to next midpoint / step / chapter checkpoint -> verify `userManualTapOverride === false`, camera cleanly reclaims canonical zoom/pan, stray star focus clears, and active beat icons/labels/wedges restore 100%.
