# Module 4 → Module 5 Handoff Brief & Fresh Squad Prompts

**From:** Module 4 (Universal 6-Surface Reactive State Bus + Tarot Card Parity + Minimal Archival Account Drawer)  
**To:** Module 5 (**5-Chart End-to-End Proof Matrix & 3-Tier Adversarial Real Chrome Sign-Off**)  
**Status:** **APPROVED TO START** — Baseline **`106/106`** passing across **18 test files** (`node --test --test-concurrency=2 heavens/tests/*.test.mjs`), live dev server confirmed `HTTP 200` at **`http://127.0.0.1:8791/heavens/`**, zero open P0/P1 fix tickets.

---

## 1. Verified Module 1–4 System Inventory, Exact Exports & Live Debug Hooks

### A. Authoritative Contracts & Verification Floor
- **Mandatory Rules:** `heavens/AGENTS.md`, `heavens/ASTRONOMY_ASTROLOGY_CONTRACT.md` (Laws 1–4), root `AGENTS.md` (3-Tier Adversarial QA Protocol).
- **Test Floor (`106/106` across 18 suites):** Run with `node --test --test-concurrency=2 heavens/tests/*.test.mjs`.
  - Suites: `aperture-collar`, `astrology`, `compass-accuracy`, `consensus-matrix`, `ephemeris`, `esoteric-ui-parity`, `guided-checkpoints`, `labels-focus-hud`, `layout`, `onboarding-leda`, `personal-guide-pipeline`, `reading-sync`, `scene-directive`, `sky-sight`, `state-sync`, `themes`, `tropical-wedge`, `truth-engine`.
- **Live Local Server:** `http://127.0.0.1:8791/heavens/` (cache-bust query token `?v=20261218m4` in `heavens/index.html:21-24, 2312, 2315`).
- **Deleted Legacy File (MUST STAY DELETED):** `heavens/src/ui/guided-tour-data.js`.

### B. Verified `SHOWCASE_PERSONAS` (`heavens/src/ephemeris/astrology.js:62-145`)
Exact verified ephemeris outputs against `heavens/data/sky_meta.json`:

| ID | Name & Location | Birth Input | Verified Sun / Moon / Rising / MC | Houses / Element Sum | Key Stress Property |
|---|---|---|---|---|---|
| `rowan` | **Rowan** · Seattle, WA (`47.6062° N, -122.3321° E`) | `1994-10-14 09:45:00 -07:00` (`PDT`) | Sun **Libra 21°06'** · Moon **Aquarius 26°30'** · Rising **Scorpio** (`az 114.9°, alt 0.00°`) · MC **Leo** (`az 180.0°, alt 53.9°`) | `12` / `12` (`F:2, E:2, A:2, W:6`) | Default profile (`DEFAULT_BIRTH_PROFILE`), Air/Water, Scorpio Rising |
| `elena` | **Elena** · Brooklyn, NY (`40.6782° N, -73.9442° E`) | `1992-03-28 19:20:00 -04:00` (`EDT`) | Sun **Aries 8°31'** · Moon **Aquarius 9°37'** · Rising **Libra** (`az 95.3°, alt 0.00°`) · MC **Cancer** (`az 180.0°, alt 72.3°`) | `12` / `12` (`F:2, E:3, A:3, W:4`) | Evening chart, Libra Rising, `-04:00` locked by `M1-T4` |
| `soren` | **Soren** · London, UK (`51.5074° N, -0.1278° E`) | `1996-07-09 08:15:00 +01:00` (`BST`) | Sun **Cancer 17°21'** · Moon **Taurus 5°38'** · Rising **Leo** (`az 66.9°, alt 0.00°`) · MC **Taurus** (`az 180.0°, alt 52.8°`) | `12` / `12` (`F:3, E:4, A:3, W:2`) | High northern latitude (`51.51° N`), Leo Rising |
| `maren` | **Maren** · Sydney, Australia (`-33.8688° S, 151.2093° E`) | `1989-11-22 21:10:00 +11:00` (`AEDT`) | Sun **Sagittarius 0°05'** · Moon **Virgo 24°54'** · Rising **Gemini** (`az 61.9°, alt 0.00°`) · MC **Aries** (**`az 0.0°` due North**, `alt 53.9°`) | `12` / `12` (`F:3, E:5, A:1, W:3`) | **Southern Hemisphere** (`observation.hemisphere === "Southern"`, MC due North `az ≈ 0°`, ASC rising East `0° < az < 180°`, `alt ≈ 0°`) |
| `kenji` | **Kenji** · Tokyo, Japan (`35.6762° N, 139.6503° E`) | `1998-02-04 12:00:00 +09:00` (`JST`, **`timeUnknown: true`**) | Sun **Aquarius 15°05'** · Moon **Taurus 17°17'** · Rising **`null`** · MC **`null`** | **`0`** / **`10`** (`F:2, E:2, A:4, W:2`) | **Noon Chart Honesty** (`risingSign === null`, `houses: []`, `elementTally` sum === `10`, zero Rising/House copy, `activeHouse === null`) |

### C. Verified Module Exports (Exact Paths & Signatures)
- **`heavens/src/ephemeris/astrology.js`:** `ZODIAC_SIGNS`, `SHOWCASE_PERSONAS`, `DEFAULT_BIRTH_PROFILE`, `eclipticLonToZodiac(eclLonDeg, catalogs, opts)`, `computeAscendantAndMc(lstDeg, latDeg, obliquityDeg)`, `computeBirthChart(profile, catalogs)`, `computeDailyNatalBrief(skyState, natalChart, catalogs)`.
- **`heavens/src/ephemeris/compass-engine.js`:** `ASTROLOGICAL_BODY_NAMES`, `COMPASS_ASPECTS`, `toFiniteNumberOrNull(v)`, `mod360(deg)`, `computeGreatCircleSepDeg(vecA, vecB)`, `computeEclipticDeltaDeg(lonA, lonB)`, `projectJ2000ToLiveAltAz(vec, skyMatrix)`, `findIauConstellationForJ2000Vec(vec, catalogs)`, `classifyCompassTarget(pt)`, `isAstrologicalTarget(pt)`, `isConstellationTarget(pt)`, `findCompassAspectForDelta(eclDelta)`, `evaluateCompassMeasurement(ptA, ptB, ctx)`, `evaluateCompassAnchor(ptA, ctx)`.
- **`heavens/src/ephemeris/truth-engine.js`:** `TRUTH_ENGINE_VERSION` (`"1.0.0"`), `LEGACY_PII_PATTERNS`, `reconcileTropicalAndIau({ eclLonDeg, j2000Vec, jdUtc, obliquityDeg, catalogs })`, `computeVerifiedTruthSnapshot({ birthProfile, observationDate, latDeg, lonDeg, tzOffsetStr, catalogs, majorOnly })`, `auditTruthClaims(claims, truthSnapshot, opts)`, `enforceTruthVeto(auditResult)`.
- **`heavens/src/ui/scene-directive.js`:** `SCENE_DIRECTIVE_SCHEMA_VERSION`, `selectBelowHorizonPlanet(...)`, `resolveInFrameObservationTimestamp(...)`, `buildSceneDirectiveBeat(spec, truthSnapshot, opts)`, `compileVerifiedBeatScript(...)`, `verifyLessonDirectives(lesson, truthSnapshot, opts)`.
- **`heavens/src/ui/personal-guide-compiler.js`:** `PERSONAL_TOUR_MODE`, `PERSONAL_TOUR_SCHEMA_VERSION` (`"4.0.0"`), `sanitizeUserName(displayName)`, `findPersonalShowcaseTransits(...)`, `buildPersonalizedChartAndAppTour({ displayName, birthProfile, natalChart, dailyBrief, nowDateStr, catalogs })` → returns `{ schemaVersion, mode, chartSignature, displayName, dateStr, timeUnknown, chartFacts, showcaseTransits, lessons (7), lessonCount: 7, stepCount: 19, estTotalSec }`.
  - Beat fields: `beat.sceneDirective.vetoReceipt` (`{ verdict: "PASS", totalClaims, blockingDefects: [] }`), `beat.sceneDirective.demoRimBeacon` (`{ active: true, bodyName, j2000Vec: [x,y,z], altDeg (< 0), azimuthDeg, tone }`), `beat.realDate` (`{ iso, dateLabel, liveBody, natalLon, aspectAngle, aspectName, orbDeg, natalSub ("Birth Sky..."), ... }`).
- **`heavens/server/guide-qa-gate.cjs` (CommonJS — import via `createRequire(import.meta.url)`):** `runFourLevelGuideQA(tour, opts)` → returns `{ verdict: "PASS" | "VETO", ... }`.
- **`heavens/src/ui/leda-personalization.js`:** `LEDA_SESSION_MODES`, `computeAnonymousChartSignature(birthProfile)`, `buildDailyLedaLesson({ birthProfile, natalChart, dailyBrief, nowDateStr, displayName, catalogs })` → returns `{ id, mode, label, kind, personalized, chartSignature, dateStr, timeUnknown, steps (4, 11 beats) }`, `validateGuidedLesson(lesson)`.
- **`heavens/src/ui/state-bus.js`:** `STATE_BUS_VERSION` (`"heavens.state-bus.v1"`), `SURFACE_NAMES` (`["sidePanel", "outerCollar", "mapLegend", "focusPin", "brassCompass", "dailyLeda"]`), `ACTION_TYPES` (14 typed actions), `createHeavensStateBus(initialState)` → frozen `{ version, getState, dispatch, subscribe, subscribeSurface, markSurfaceSynced, getSyncedStateSnapshot }`.
- **`heavens/src/render/sky-demo-layer.js`:** `MAX_EDITORIAL_RETICLE_RADIUS_M` (`0.0068`), `computeTropicalWedgeSpec(eclLonDeg, opts)`, `eclipticLonToJ2000Vec(lonDeg, jdUtc, obliquityDeg, precMatOverride)`, `createSkyDemoLayer({ sharedUniforms })`.
- **`heavens/src/ui/guided-instrument-collar.js`:** `COLLAR_VIEWBOX_SIZE` (`600`), `COLLAR_DISC_R` (`256`), `COLLAR_BOTTOM_SAFE_ZONE_DEG` (`{ min: 140, max: 220 }`), `PINNED_CALLOUT_MIN_CLEARANCE_PX` (`18`), `isAngleInBottomWhisperZone(deg)`, `avoidBottomWhisperZone(deg, preferredSide)`, `renderExteriorInstrumentCollar(ctx)`, `renderInCircleMechanicalPortal(kind, ctx)`.
- **`heavens/src/ui/tarot-card-view.js`:** `TAROT_CARD_VERSION` (`"heavens.tarot-card.v1"`), `TAROT_CARD_THEME_PRESETS` (10 presets incl. `ARCHIVAL_SUN`), `renderTarotCardFrameSvg(...)`, `renderTarotCardShellMarkup({ surface: "intro" | "in_app", ... })`, `syncTarotCardSurface(overlayEl, state)`, `initSharedTarotCardSync(overlayEl)`.
- **`heavens/src/ui/account-drawer.js`:** `renderArchivalAccountEmblemSvg(...)`, `createHeavensAccountDrawer(...)`.
- **`heavens/src/ui/stearns-margins.js`:** `formatBirthStamp(dateStr, locationLabel)`, `deriveOppositeSign(signObj, catalogs)`, `createStearnsMargins(...)`.

### D. Verified Live Browser Debug Hooks (`heavens/src/app.js`)
- **`window.__heavensDebug` (`app.js:15040-15044`, frozen):**
  - `window.__heavensDebug.getSyncedState()` (`app.js:15005-15038`): returns `{ ...stateBus.getSyncedStateSnapshot(), domParity: { sidePanelStamp, sidePanelHeadline, activeShowcasePill, activeGuidedShowcasePill, showcasePersonaCount, guidedShowcaseCount, collarVisible, collarMode, focusPinVisible, focusPinLabel, compassActive, compassReadout, ledaBeatId, ledaCaption, tarotSurface, tarotVisible, appView, presetId, skyMode, isFullScreenMode, timeUnknown } }` — verify `allSurfacesSynced === true`, `revision === syncedRevision`.
  - `window.__heavensDebug.getGuidedCheckpointState()` (`app.js:4640-4650`): returns `{ checkpointCount, lastCheckpointReason, userManualTapOverride, apertureState, activeBeatId, activeRimBeacon }`.
- **`window.__heavens` (`app.js:14694-14875`):**
  - Inspection: `engine`, `catalogs`, `getSkyState()`, `getNatalChart()`, `getDailyNatalBrief()`, `getMetrics()`, `getAtlasStack()`, `getGuidedState()`, `getGuidedCheckpointState()`, `getSkyDemoState()`, `getAppView()`, `isTarotIntro()`, `isFullScreen()`.
  - Actions: `applyBirthProfileUpdate(...)`, `enterExplorerFromTarot()`, `returnToTarotCard(opts)`, `setAppView(view)`, `setPreset(id, immediate)`, `setMode(mode, opts)`, `setOffsetMinutes(min, scrubbing)`, `isolate(tokens, snap)`, `clearIsolation()`, `setZoom(z)`, `setPan(x, y)`, `openGuidedTour(lessonIdx)`, `closeGuidedTour()`, `jumpToGuidedStep(lessonIdx, stepIdx)`, `enforceGuidedViewportCheckpoint(reason, opts)`.

---

## 2. Locked Invariants & Tracked Non-Blocking Carry-Overs

1. **Laws 1–4 (`heavens/ASTRONOMY_ASTROLOGY_CONTRACT.md`):**
   - Law 1: Real astronomical ephemeris & J2000 IAU boundaries (`heavens/data/sky_meta.json`).
   - Law 2: Strict `toFiniteNumberOrNull` everywhere — zero `null`/`undefined`/`""`/`NaN` coercion into `0° Aries` or `0° Conjunction`.
   - Law 3: Strict astronomy vs. astrology separation — constellations & stars (`Hercules ↔ Sextans`, `Orion`) NEVER emit astrological aspects (`eclDelta: null`, `aspectMatch: null`, `outerCollar.activeSign: null`, `activeHouse: null`, `isAstrological: false`).
   - Law 4: Single Compass Engine (`compass-engine.js`) + Single 5-Tier Truth Engine (`truth-engine.js`) + Single 6-Surface State Bus (`state-bus.js`).
2. **Precession Honesty:** Tropical 30° wedges are seasonal ecliptic segments; background IAU star constellations reflect ~24° axial precession (e.g., Tropical Scorpio sits predominantly over IAU Libra/Virgo — never falsely equate them).
3. **Noon-Chart Honesty (`kenji`):** `timeUnknown: true` ⇒ `risingSign === null`, `mcSign === null`, `houses: []`, `elementTally` sum === `10`, zero Rising/MC/House assertions in any Tour or Daily Leda beat, `activeHouse === null` on every surface.
4. **Zero Legacy PII:** Zero runtime `Kyle`, `Winchester` (outside generic city lookup tables `world-cities.js` / `KNOWN_LOCATIONS` / `PRESET_LOCATIONS`), or `1991-06-20` in live `heavens/src/`, `heavens/index.html`, compiled tours, or rendered DOM (only VETO regex matchers in `truth-engine.js` / `scene-directive.js` are permitted).
5. **Non-Blocking Carry-Overs (Do Not Churn):**
   - `M1-T3`: Always run Node tests with `--test-concurrency=2` (`node --test --test-concurrency=2 heavens/tests/*.test.mjs`) to avoid host CPU spikes on `layout.test.mjs`'s `< 15 ms` check.
   - `M1-T4`: Keep `SHOWCASE_PERSONAS.elena.tzOffsetStr === "-04:00"` (locked by `truth-engine.test.mjs:158`).

---

## 3. Copy-Ready Fresh Prompts for Module 5 Squad

### Prompt 5A — Automated 5-Chart Proof Matrix Engineer (`heavens/tests/five-chart-proof-matrix.test.mjs` [NEW])

> **Role:** Automated 5-Chart Proof Matrix Engineer (Module 5A) for Map of the Heavens.  
> **Task:** Create a single, deterministic Node test suite at `/Users/bradleyarakaki/Desktop/Pathfindr/heavens/tests/five-chart-proof-matrix.test.mjs` proving all **5 Showcase Personas** end-to-end through the unified engine stack (`truth-engine.js` → `personal-guide-compiler.js` → `leda-personalization.js` → `state-bus.js` → `compass-engine.js` → `sky-demo-layer.js` → `guided-instrument-collar.js` → `tarot-card-view.js` + `heavens/server/guide-qa-gate.cjs`).
>
> **Exact Files to Read First (do not guess):**
> - `/Users/bradleyarakaki/Desktop/Pathfindr/heavens/qa/handoffs/module_4_to_5_handoff.md`
> - `/Users/bradleyarakaki/Desktop/Pathfindr/heavens/ASTRONOMY_ASTROLOGY_CONTRACT.md`
> - `/Users/bradleyarakaki/Desktop/Pathfindr/heavens/tests/state-sync.test.mjs` (for `loadCatalogsForTests()` pattern)
>
> **Exact File to Create:**
> - `/Users/bradleyarakaki/Desktop/Pathfindr/heavens/tests/five-chart-proof-matrix.test.mjs` (**NEW** — do not edit production `heavens/src/` files unless a real defect is uncovered; if one is uncovered, report it immediately).
>
> **Mandatory Assertions (ALL 5 Showcase Personas: `rowan`, `elena`, `soren`, `maren`, `kenji`):**
> 1. **Persona Ephemeris & Hemisphere/Noon-Chart Contracts (via `computeBirthChart`, `computeAscendantAndMc`, `computeVerifiedTruthSnapshot` with `heavens/data/sky_meta.json`):**
>    - **Rowan** (Seattle, `1994-10-14 09:45 PDT`): Sun Libra, Moon Aquarius, Rising Scorpio, `12` houses, `elementTally` sum === `12`, `hemisphere === "Northern"`.
>    - **Elena** (Brooklyn, `1992-03-28 19:20 EDT`): Sun Aries, Moon Aquarius, Rising Libra, `12` houses, `elementTally` sum === `12`.
>    - **Soren** (London, `1996-07-09 08:15 BST`): Sun Cancer, Moon Taurus, Rising Leo, `12` houses, `elementTally` sum === `12`.
>    - **Maren** (Sydney, `1989-11-22 21:10 AEDT`): `observation.hemisphere === "Southern"`; MC due North (`az < 1° || az > 359°`); Ascendant rising East (`0° < az < 180°` and `|altDeg| < 0.2°`); valid 30° tropical wedges via `computeTropicalWedgeSpec` for every natal planet; real below-horizon Rim Beacon (`demoRimBeacon.active === true && altDeg < 0`); `12` houses, `elementTally` sum === `12`.
>    - **Kenji** (Tokyo, `1998-02-04`, `timeUnknown: true`): `risingSign === null`, `mcSign === null`, `houses.length === 0`, `elementTally` sum === `10`; zero Rising/Ascendant/Midheaven/House assertions across ALL 19 Guided Tour steps + Daily Leda + `state-bus.js` (`activeHouse === null` on every surface).
> 2. **Full 7-Chapter / 19-Step Guided Tour Proof (ALL 5 Personas via `buildPersonalizedChartAndAppTour` + `runFourLevelGuideQA` from `heavens/server/guide-qa-gate.cjs`):**
>    - `tour.lessons.length === 7`, `tour.stepCount === 19`.
>    - Every single beat across all 7 chapters has `beat.sceneDirective?.vetoReceipt?.verdict === "PASS"` and `blockingDefects.length === 0`.
>    - At least one beat activates `beat.sceneDirective.demoRimBeacon` with `active === true`, valid 3D `j2000Vec`, and `altDeg < 0`.
>    - Every beat carrying `beat.realDate` has valid ISO date, finite `orbDeg`, and `natalSub` without raw birth year (zero raw birth year `1994|1992|1996|1989|1998` leaked in serialized tour manifest!).
>    - `runFourLevelGuideQA(tour).verdict === "PASS"` for all 5 charts.
>    - Zero legacy Kyle PII (`/\\bKyle\\b|1991-06-20|June\\s+20,?\\s*1991|\\bWinchester\\b/i`) anywhere in serialized tour JSON.
> 3. **Daily Leda Reading Proof (ALL 5 Personas via `buildDailyLedaLesson` + `validateGuidedLesson`):**
>    - `validateGuidedLesson(daily).ok === true` (or valid with zero errors — check exact return shape).
>    - Every beat has `beat.sceneDirective` and `beat.sceneDirective.vetoReceipt.verdict === "PASS"`.
>    - Kenji's Daily Leda contains zero Rising/House assertions (`auditTruthClaims` + `enforceTruthVeto` === `"PASS"`).
> 4. **6-Surface `HeavensStateBus` + Compass Law 3 + Collar + Tarot Card Proof (ALL 5 Personas):**
>    - Create `createHeavensStateBus`, switch cleanly across all 5 personas verifying `allSurfacesSynced === true`, `revision === syncedRevision`, and Whole-Sign house recomputation (`Jupiter` in `Leo`: `10 -> 11 -> 1 -> 3 -> null` across Rowan/Elena/Soren/Maren/Kenji).
>    - Planet click vs. Constellation click (`Orion`): verify Law 3 (`activeSign === null`, `activeHouse === null`, `isAstrological === false`, `focusPin.visible === false`).
>    - Brass Compass via `evaluateCompassMeasurement`: planetary pair (`mode === "astrological_aspect"`, finite `eclDelta`) AND constellation pair (`Hercules ↔ Sextans`: `domain === "astronomy"`, `eclDelta === null`, `aspectMatch === null`).
>    - Collar & Tarot sanity: `renderExteriorInstrumentCollar` respects bottom whisper zone (`COLLAR_BOTTOM_SAFE_ZONE_DEG`), and `renderTarotCardShellMarkup` produces structural parity between `surface: "intro"` and `surface: "in_app"` including `ARCHIVAL_SUN`.
> 5. **Static Source PII Scan:**
>    - Scan all live files under `heavens/src/` and `heavens/index.html` verifying zero runtime Kyle/`1991-06-20` PII outside explicit VETO pattern matchers in `truth-engine.js` / `scene-directive.js` and comments, and zero `Winchester` outside generic city tables (`world-cities.js`, `astrology.js` `KNOWN_LOCATIONS`, `app.js` `PRESET_LOCATIONS`).
>
> **Verification Gate:** Run `node --test --test-concurrency=2 heavens/tests/*.test.mjs` and confirm `100%` pass (`> 106` passing, `0` failing, `0` skipped). Report exact test count and pass summary.

---

### Prompt 5B — QA Tier 1: Prompt & Delivery Auditor (`qa-tier1-prompt-auditor`)

> **Role:** QA Tier 1 — Prompt & Delivery Auditor (`qa-tier1-prompt-auditor`) operating under the root `AGENTS.md` **3-Tier Adversarial QA Protocol**.  
> **Mandate:** Audit EVERY requirement across Modules 1–5 against real code, real Node tests, and real live Google Chrome (`chrome-devtools` MCP) pixels across **all 5 Showcase Charts** and **both viewports (`1440×900` desktop + `390×844` mobile)**. Never trust prior summaries — inspect raw outputs and screenshots directly.
>
> **Live App URL:** `http://127.0.0.1:8791/heavens/`  
> **Screenshot Output Dir:** `/Users/bradleyarakaki/Desktop/Pathfindr/heavens/qa/m5_proof/`  
> **Audit Report Path:** `/Users/bradleyarakaki/Desktop/Pathfindr/heavens/qa/m5_proof/tier1_audit.md`
>
> **Required Execution Steps:**
> 1. **Full Automated Test Gate:** Run `node --test --test-concurrency=2 heavens/tests/*.test.mjs` (including `five-chart-proof-matrix.test.mjs`) and record exact pass/fail counts and runtime.
> 2. **Live Real-Chrome 5-Chart Verification (`chrome-devtools` MCP — never sandbox browser):**
>    - Verify `0` console errors and `0` uncaught page errors throughout the entire session.
>    - Verify **Front-Page Tarot Intro** (`surface: "intro"`, `"Enter the Sky"`) → click into Explorer → **In-App Tarot** (`surface: "in_app"`, `"Return to Explorer"`) + `ARCHIVAL_SUN` light paper parity; capture screenshots.
>    - Verify **Esoteric Account Drawer** (`#heavens-account-drawer` `.archival-account-sheet`) on Desktop `1440×900` (dark + `ARCHIVAL_SUN`) and Mobile `390×844` (3-tab `.account-mode-tabs` single row, single concise decoupling sentence, all compliance buttons present); capture screenshots.
>    - For **ALL 5 Showcase Personas (`rowan`, `elena`, `soren`, `maren`, `kenji`)** in live Chrome:
>      * Switch persona, verify `#natal-showcase-strip` & `.guided-showcase-switcher` `.is-active` parity, and capture `window.__heavensDebug.getSyncedState()` (`allSurfacesSynced === true`, exact `domParity` match, Kenji `timeUnknown: true` + `activeHouse === null` + `Noon Chart`).
>      * Test Click-Everything 6-Surface Sync: select a planet (e.g., `Jupiter`) then an IAU constellation (`Orion`), asserting Law 3 (`focusPinVisible: false`, `focusPinLabel: ""`, `outerCollar.activeSign: null`) and House recomputation across all 5 charts.
>      * Test **Guided Tour** (open tour, step through spotlight + `demoRimBeacon` + in-frame Compass aspect `realDate` beat), inspecting `window.__heavensDebug.getGuidedCheckpointState()`, zero caption/collar overlap, and **Daily Leda Reading** snapshot.
>      * Test **Maren (Sydney, Southern Hemisphere)** live sky rendering & **Kenji (Tokyo, Noon Chart)** zero Rising/House UI copy.
>      * Capture and visually inspect screenshots (`read_file` on each PNG!) saved under `heavens/qa/m5_proof/` covering Desktop `1440×900` and Mobile `390×844` for all 5 charts + Tarot + Account Drawer + Guided Tour + Compass.
>    - Run DOM PII scan (`document.body.innerText`) verifying `0` matches for `/\bKyle\b|1991-06-20|June\s+20,?\s*1991|\bWinchester\b/i`.
> 3. **Output:** Write blunt, requirement-by-requirement evidence matrix to `heavens/qa/m5_proof/tier1_audit.md` citing exact file paths, JSON outputs, console counts, and screenshot inspections. Flag EVERY defect without softening.

---

### Prompt 5C — QA Tier 2: Adversarial Meta-Auditor (`qa-tier2-meta-auditor`)

> **Role:** QA Tier 2 — Adversarial Meta-Auditor (`qa-tier2-meta-auditor`) operating under the root `AGENTS.md` **3-Tier Adversarial QA Protocol**.  
> **Mandate:** Independently audit **Tier 1's report (`heavens/qa/m5_proof/tier1_audit.md`)**, re-inspect raw source files and screenshots directly (`read_file`), and execute **adversarial break tests** in live Google Chrome (`chrome-devtools` MCP at `http://127.0.0.1:8791/heavens/`) specifically hunting for anything Tier 1 missed, softened, or failed to stress-test.
>
> **Audit Report Path:** `/Users/bradleyarakaki/Desktop/Pathfindr/heavens/qa/m5_proof/tier2_meta_audit.md`
>
> **Mandatory Adversarial Break Tests (Run Live in Chrome + Verify Pixels):**
> 1. **Mid-Lesson Manual Sabotage → Checkpoint Reset Proof:** Open Guided Tour, manually inject `window.__heavens.setZoom(2.4)` + `window.__heavens.setPan(0.35, -0.25)` + isolate a random star/constellation (`Orion` / `Sirius`), verify `userManualTapOverride === true`, then advance to next step/chapter and assert `window.__heavensDebug.getGuidedCheckpointState()` cleanly reclaims `zoom === 1.0`, `pan === (0, 0)`, `userManualTapOverride === false`, and clears stray isolation.
> 2. **Tight Outer-Planet Cluster Clearance:** Inspect tight planetary conjunctions / outer-planet clusters on Desktop `1440×900` and Mobile `390×844` — verify zero overlapping unreadable labels, zero clipped reticles, and locked aperture collar (`1.0× → 2.6×` zoom invariance).
> 3. **Precession Honesty Proof (Scorpio Wedge vs. Virgo/Libra IAU Stars):** Inspect Rowan's Scorpio Rising / tropical Scorpio wedge (`210°–240°`) against true J2000 IAU star constellations — verify the app explicitly distinguishes the 30° seasonal Tropical wedge from the background IAU Libra/Virgo star boundaries (`isOffset === true`) and never falsely equates them.
> 4. **Brass Compass Law 3 Stress Test (`Hercules ↔ Sextans`):** Measure `Hercules` ↔ `Sextans` directly in the live Brass Compass UI (and via `evaluateCompassMeasurement`) — confirm great-circle arc (`~102.9°`), `domain === "astronomy"`, `eclDelta === null`, `aspectMatch === null`, and zero astrological aspect copy rendered in the DOM.
> 5. **Kenji Noon-Chart Hostile Probe & Maren Southern-Sky Probe:** Switch rapidly `rowan → kenji → maren → kenji`, inspect every visible DOM surface, side panel, collar, legend, Guided Tour step, and Daily Leda beat for ANY leaked Rising sign, House number, or Northern-hemisphere assumption.
> 6. **Console, Network & DOM PII Forensics:** Verify `0` console errors, `0` failed network requests (`404`/`500`), `?v=20261218m4` cache-bust active on loaded scripts/styles, and `0` Kyle/Winchester/`1991-06-20` leaks in `document.body.innerText` and `window.__heavensDebug.getSyncedState()`.
>
> **Output:** Write an adversarial critique to `heavens/qa/m5_proof/tier2_meta_audit.md` explicitly grading Tier 1's thoroughness, documenting every break test with raw JSON/screenshot evidence, and listing all uncovered defects (or explicitly proving zero defects after hostile testing).

---

### Prompt 5D — QA Tier 3: Oversight Enforcer (`qa-tier3-enforcer`)

> **Role:** QA Tier 3 — Oversight Enforcer (`qa-tier3-enforcer`) holding final **PASS / VETO** release authority under the root `AGENTS.md` **3-Tier Adversarial QA Protocol**.  
> **Mandate:** Oversee BOTH Tier 1 (`heavens/qa/m5_proof/tier1_audit.md`) and Tier 2 (`heavens/qa/m5_proof/tier2_meta_audit.md`) to verify genuine code, test, DOM, and pixel inspection occurred (zero rubber-stamping or LARP).
>
> **Sign-Off Report Path:** `/Users/bradleyarakaki/Desktop/Pathfindr/heavens/qa/m5_proof/tier3_signoff.md`
>
> **Mandatory Verification Steps:**
> 1. Independently execute `node --test --test-concurrency=2 heavens/tests/*.test.mjs` and confirm exit code `0` and `100%` passing (including `five-chart-proof-matrix.test.mjs`).
> 2. Independently inspect the actual PNG screenshots in `heavens/qa/m5_proof/` via `read_file` (Desktop `1440×900` + Mobile `390×844`, all 5 personas, Tarot Intro/In-App + `ARCHIVAL_SUN`, Account Drawer, Guided Tour + Compass). Apply the blunt owner test: *"Does anything look generic, clipped, misaligned, fabricated, or like AI slop?"*
> 3. Cross-check Tier 1 and Tier 2 claims against raw source files and `heavens/ASTRONOMY_ASTROLOGY_CONTRACT.md` (Laws 1–4). If either Tier 1 or Tier 2 skipped a persona, viewport, break test, or pixel inspection, issue a **VETO** and force re-inspection.
> 4. **Final Verdict:** Write `heavens/qa/m5_proof/tier3_signoff.md` with an explicit **`VERDICT: PASS`** (ready for owner delivery) or **`VERDICT: VETO`** (listing exact blocking defects & responsible fix owner). Any single unresolved Tier 1/2/3 defect forces **`VETO`**.
