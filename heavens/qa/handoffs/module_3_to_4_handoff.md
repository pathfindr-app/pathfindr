# Module 3 -> Module 4 Handoff Brief & Parallel Builder Prompts

**Status:** Module 3 signed off (`91/91` tests passing across 16 test files via `node --test --test-concurrency=4 heavens/tests/*.test.mjs`; zero P0/P1 blockers).  
**Module 4 Mission:**  
1. **Module 4A:** Build a zero-dependency reactive **`HeavensStateBus`** (`heavens/src/ui/state-bus.js`) so EVERY click, selection, profile switch, date/time scrub, compass measurement, Daily Leda reading, and guided beat updates ALL 6 surfaces simultaneously from one verified truth object; expose ALL 5 Showcase Personas (**Rowan, Elena, Soren, Maren, Kenji**); close upstream tickets **`M3-T1`**, **`M3-T2`**, and **`M3-T3`**.  
2. **Module 4B:** Redesign the **Account / Login Drawer** into a calm, minimal, gallery-grade archival esoteric sheet (zero chunky RPG/Elder Scrolls corners/boxes); unify the **Front-Page / Intro Tarot Card** and **In-App Tarot View** via ONE canonical shared component (`heavens/src/ui/tarot-card-view.js`) with 100% visual parity across dark & `ARCHIVAL_SUN` light-paper themes; bump cache-bust query tokens to `?v=20261218m4`.

---

## 1. Verified Module 1–3 Contracts & Exact Exports (Module 4 Scope Only)

### Ephemeris, Truth & Compass Contracts
- **`heavens/src/ephemeris/compass-engine.js`**
  - `toFiniteNumberOrNull(v)` (`L206`) — mandatory Law 2 numeric guard (never `Number(x) || 0` or `?? 0` for coordinates/degrees/orbs).
  - `COMPASS_ASPECTS` (`L85`), `ASTROLOGICAL_BODY_NAMES` (`L31`), `mod360(deg)` (`L227`), `computeGreatCircleSepDeg(vecA, vecB)` (`L256`), `computeEclipticDeltaDeg(lonA, lonB)` (`L272`), `findIauConstellationForJ2000Vec(vec, catalogs)` (`L418`), `classifyCompassTarget(pt)` (`L513`), `isAstrologicalTarget(pt)` (`L538`), `evaluateCompassMeasurement(ptA, ptB, ctx)` (`L726`), `evaluateCompassAnchor(ptA, ctx)` (`L930`).
- **`heavens/src/ephemeris/truth-engine.js`**
  - `TRUTH_ENGINE_VERSION` (`L63`), `LEGACY_PII_PATTERNS` (`L155`), `reconcileTropicalAndIau(...)` (`L306`), `computeVerifiedTruthSnapshot({ birthProfile, observationDate, ... })` (`L398`), `auditTruthClaims(claims, truthSnapshot, opts)` (`L864`), `enforceTruthVeto(auditResult)` (`L1263`).
- **`heavens/src/ephemeris/astrology.js`**
  - `ZODIAC_SIGNS`, `DEFAULT_BIRTH_PROFILE` (`SHOWCASE_PERSONAS.rowan`, `L145`), and all 5 **`SHOWCASE_PERSONAS`** (`L62-143`):
    - `rowan` — Rowan · Seattle, Washington (`1994-10-14`, `09:45:00`, `-07:00`, `timeUnknown: false`)
    - `elena` — Elena · Brooklyn, New York (`1992-03-28`, `19:20:00`, `-04:00`, `timeUnknown: false`)
    - `soren` — Soren · London, United Kingdom (`1996-07-09`, `08:15:00`, `+01:00`, `timeUnknown: false`)
    - `maren` — Maren · Sydney, Australia (`1989-11-22`, `21:10:00`, `+11:00`, `timeUnknown: false`)
    - `kenji` — Kenji · Tokyo, Japan (`1998-02-04`, `12:00:00`, `+09:00`, `timeUnknown: true` — Noon Chart)

### UI, Script, Guided Collar & Account Contracts
- **`heavens/src/ui/scene-directive.js`**
  - `SCENE_DIRECTIVE_SCHEMA_VERSION` (`"heavens.scene-directive.v1"`), `selectBelowHorizonPlanet` (`L176`), `resolveInFrameObservationTimestamp` (`L259`), `buildSceneDirectiveBeat` (`L415`), `compileVerifiedBeatScript` (`L722`), `verifyLessonDirectives` (`L805`).
- **`heavens/src/ui/guided-instrument-collar.js`**
  - `COLLAR_VIEWBOX_SIZE` (`600`), `COLLAR_DISC_R` (`256`), `COLLAR_BOTTOM_SAFE_ZONE_DEG` (`{ min: 140, max: 220 }`), `renderExteriorInstrumentCollar(ctx)` (`L1258`), `renderInCircleMechanicalPortal(kind, ctx)` (`L2102`).
- **`heavens/src/ui/stearns-margins.js`**
  - `createStearnsMargins(opts)` (`L327`) returning `updateSky(...)` (`L2808`), `updateStack(...)` (`L2852`), `selectClusterInset(code)` (`L2874`), `hasActiveReadingContext`, `getActiveReadingKey`, `setReadingBackLabel`, `focusNatalPlacement`, `renderEphemerisGrid`, `renderSymbolsLegend`, `hydrateTarotChrome()` (`L2888`).
  - **Preserved CamelCase aliases** (`NorthNode`, `SouthNode`, `ImumCoeli` — referenced by `heavens/tests/compass-accuracy.test.mjs:654`).
- **`heavens/src/ui/account-drawer.js`**
  - `createHeavensAccountDrawer({ drawerEl, backdropEl, openBtns, closeBtn, entitlements, onOpen, onOpenTiers, onProfileLoaded, onAuthChange })` (`L20`) returning `{ open, close, isOpen, sync }`.
- **`heavens/src/ui/esoteric-glyphs.js`**
  - `svgRadiantSun`, `svgLuminousMoon`, `svgBodyGlyph`, `svgZodiacGlyph`, `svgTarotDivider`, `svgTarotFrameCorners`, `svgUiGlyph`, `UI_GLYPH_NAMES`.
- **`heavens/src/ui/entitlements.js`**
  - `HEAVENS_PRICING`, `createEntitlementController`, `createPwaController`.
- **Verified DOM Anchors Bound in `heavens/src/app.js` (DO NOT BREAK THESE IDs):**
  - **Tarot Intro:** `#tarot-intro-overlay` (`L963`), `#btn-tarot-enter` (`L964`), `#btn-tarot-enter-3d` (`L965`), `#btn-tarot-share` (`L966`), `#btn-tarot-guide` (`L967`), `#btn-tarot-print` (`L968`), `#btn-tarot-skysight` (`L12569`), `#btn-intro-account` (`L10165`), `#btn-tarot-signin-cta` (`L10166`), `#btn-intro-sound`, `[data-intro-mode]`, `[data-quick-preset]`.
  - **Account Drawer:** `#heavens-account-drawer` (`L10157`), `#heavens-account-backdrop` (`L10158`), `#btn-account-drawer-close` (`L10169`), `#btn-account-replay-tour` (`L13937`), `#btn-account-erase-local` (`L13944`), plus all internal controls queried in `account-drawer.js:42-65` (`#account-user-summary`, `#account-tier-summary`, `#account-signed-out-block`, `#account-signed-in-block`, `#btn-account-apple`, `#btn-account-google`, `#btn-account-facebook`, `#btn-account-x`, `[data-account-mode]`, `#account-email-form`, `#account-username-input`, `#account-email-input`, `#account-password-input`, `#account-otp-input`, `#btn-account-email-submit`, `#btn-account-mode-toggle`, `#btn-account-signout`, `#btn-account-restore`, `#btn-account-delete`, `#btn-account-open-tiers`, `#btn-account-privacy-settings`, `#btn-account-export-data`, `#account-status-msg`).
  - **Showcase Switcher:** `#natal-showcase-strip` (`index.html:979`), `[data-showcase-persona]`, `#btn-save-client-chart`, `#saved-client-charts-strip`, `.guided-showcase-switcher` (`index.html:1564`), `[data-guided-showcase]`.
  - **Existing Debug Hook:** `window.__heavensDebug` (`app.js:14343`) currently exposes `getGuidedCheckpointState`.

---

## 2. Locked Invariants (Must Not Break)

1. **Laws 1–4 (`heavens/AGENTS.md` & `heavens/ASTRONOMY_ASTROLOGY_CONTRACT.md`):**
   - **Law 1:** Real catalog/ephemeris provenance only; zero invented angles, degrees, or coordinates.
   - **Law 2:** Strict `toFiniteNumberOrNull` everywhere — ZERO `Number(x) || 0`, `degInSign ?? 0`, `orbDeg ?? 0`, or null-to-zero coercion.
   - **Law 3:** Strict separation of Astronomy (88 IAU constellations, stars, great-circle sky arcs, alt/az) vs. Astrology (tropical 30° signs, planetary/natal aspects). Brass Compass MUST route all measurements through `compass-engine.js`.
   - **Law 4:** Single-engine routing (`compass-engine.js` & `truth-engine.js`) — zero duplicate aspect tables or parallel math.
2. **Existing Regression Floor:** All **`91/91`** existing tests across 16 files in `heavens/tests/*.test.mjs` MUST stay green (`node --test --test-concurrency=4 heavens/tests/*.test.mjs`).
3. **Noon-Chart Honesty (`kenji` & any `timeUnknown: true` chart):** Never fabricate Ascendant, Midheaven, or Houses (`activeHouse === null`, no `houses_dial`, honest `"Birth time unknown (Noon Chart)"` copy).
4. **Zero Legacy Kyle PII Leakage Across ALL Active `heavens/src/` Files:** Zero `"Kyle"`, `"Winchester"`, `"1991-06-20"`, `"28° Gemini"`, `"14° Libra"`, `"2° Leo"` in `stearns-margins.js`, `app.js`, `account-drawer.js`, `tarot-card-view.js`, `onboarding-tour.js`, and `index.html`.
5. **HUD Geometry & Bounded Captions:** `0 px` overlap on desktop (`1440×900`) and mobile (`390×844`); preserve bounded `.guided-tour-caption-stage` / `.guided-caption-text` (`styles.css:6475, 6645, 7192, 7243, 10297-10309`) and collar bottom safe-zone (`[140°, 220°]`, `r <= 268`).
6. **Cache-Bust Token Alignment:** `heavens/index.html:21-24, 2280` and `heavens/tests/guided-checkpoints.test.mjs:136-156` MUST agree on `?v=20261218m4`.
7. **Auth & Commerce Decoupling:** Apple Guideline 4.8 (Apple + Google + Email), Restore Purchases, Delete Account, Data Export, and Erase Local Data MUST remain wired, while unlimited local client/showcase charts and White-Label print exports remain 100% ungated by login.

---

## 3. Dispatched Upstream Fix Tickets Bundled Into Module 4

| Ticket | Owner | Exact File & Lines | Required Fix |
|---|---|---|---|
| **`M3-T1`** | **4A** | `heavens/src/app.js:6246-6270` | When entering a `demoRimBeacon` beat (`hasRimBeacon && !beat?.realDate?.iso && !directive.observationIso`), reset any prior beat's slewed LST offset back to baseline (`const baseOff = toFiniteNumberOrNull(guidedState.prevOffset) ?? 0; targetOffset = baseOff; guidedCamera.setSkyOffset(baseOff); applySkyAtContinuousOffset(baseOff, false, false);`) so an earlier slew cannot rotate a below-horizon planet back above the horizon. Cover with a unit test in `state-sync.test.mjs`. |
| **`M3-T2`** | **4A** | `heavens/src/ui/stearns-margins.js:101-106, 128, 272, 295, 314, 410-411, 737` | Purge legacy Kyle PII defaults (`"1991-06-20"`, `20, 1991`, `"Winchester, Virginia"`). Drive `currentBirthDateStr` and `currentBirthLocationLabel` strictly from the active truth snapshot / `stateBus` (neutral `"Birth Sky"` fallback when unset). Replace Law 2 `?? 0` fallbacks (`deriveOppositeSign` `L128`, `resolveNatalPlanetsAndNodes` `L272, L295, L314`, `getAscLonDeg` `L737`) with `toFiniteNumberOrNull` (returning `null` / omitting fabricated `0°` when missing). Cover with static + runtime tests in `state-sync.test.mjs`. |
| **`M3-T3`** | **4A** | `heavens/src/ui/guided-tour-data.js` | **Verified zero live imports** across `heavens/src/` and `heavens/tests/` (`rg -n "guided-tour-data" heavens/src/ heavens/tests/` returns 0 hits). Delete `heavens/src/ui/guided-tour-data.js` cleanly and assert its absence in `state-sync.test.mjs`. |

*(Deferred/Tracked non-blockers: `M1-T3` host-load timing sensitivity in `layout.test.mjs` -> always run with `--test-concurrency=4`; `M1-T4` Elena `-04:00` locked fixture in `truth-engine.test.mjs:158` -> do not alter.)*

---

## 4. Strict Disjoint File Partition & Cross-Builder Seams

| Builder | Exclusive File Ownership (ZERO Overlap) |
|---|---|
| **Module 4A** | `heavens/src/ui/state-bus.js` **[NEW]**, `heavens/src/app.js`, `heavens/src/ui/stearns-margins.js`, `heavens/tests/state-sync.test.mjs` **[NEW]**, delete `heavens/src/ui/guided-tour-data.js` (`M3-T3`). |
| **Module 4B** | `heavens/src/ui/tarot-card-view.js` **[NEW]**, `heavens/src/ui/account-drawer.js`, `heavens/src/ui/onboarding-tour.js`, `heavens/index.html`, `heavens/styles.css`, `heavens/themes-extra.css`, `heavens/tests/esoteric-ui-parity.test.mjs` **[NEW]**, `heavens/tests/guided-checkpoints.test.mjs` (ONLY lines `136-156` `?v=20261218m4` cache-bust update). |

### Clean Parallel Seams (Zero Race Conditions or Circular Imports)
1. **5-Persona Switcher Seam:** 4B adds static buttons for `maren` and `kenji` into `#natal-showcase-strip` (`index.html:979-984`) and `.guided-showcase-switcher` (`index.html:1564-1568`). 4A's `app.js` (`L8383-8478`) idempotently ensures all 5 `Object.values(SHOWCASE_PERSONAS)` (`rowan`, `elena`, `soren`, `maren`, `kenji`) exist in both strips (deduplicating by `data-showcase-persona` / `data-guided-showcase`) before binding click listeners.
2. **Front-Page ↔ In-App Tarot Parity Seam:**
   - 4A's `app.js` updates `setAppView("tarot")` (`L1782-1796`) and `returnToTarotCard` (`L1707-1753`) so clicking Tarot from ANY mode (including `isFullScreenMode === true`) displays the unified `#tarot-intro-overlay` with `dataset.tarotSurface = "in_app"` (vs `"intro"` on initial load) and sets `document.body.dataset.appView = appView`, `document.body.dataset.preset = activePresetId`, `document.body.dataset.skyMode = activeMode`, and dispatches a `CustomEvent("heavens:tarot-surface-sync", { detail: { surface, presetId, mode, title, subtitle, isFullScreenReturn } })` on `window`.
   - 4B's `tarot-card-view.js` exports pure renderers + `initTarotCardView()` (mounted from `onboarding-tour.js` and/or inline `<script type="module">` in `index.html`) that hydrates `#tarot-intro-overlay` and listens for `heavens:tarot-surface-sync` so Front-Page Intro and In-App Tarot render through the **exact same canonical Tarot card component, proportions, hairlines, glyphs, preset seals, and dark/light `ARCHIVAL_SUN` palette**. Zero static import of `tarot-card-view.js` inside `app.js` is required during parallel builds!

---

## 5. Copy-Ready Fresh Prompts for Module 4 Parallel Squads

### Prompt for Module 4A — Universal Reactive State Bus, 6-Surface Sync, 5-Persona Switcher & `M3-T1/T2/T3` Engineer

```text
You are the Module 4A Builder for Map of the Heavens: Universal Reactive State Bus, 6-Surface Sync, 5-Persona Switcher, and Upstream Fix Engineer (M3-T1, M3-T2, M3-T3).

READ FIRST (Mandatory):
- heavens/AGENTS.md
- heavens/ASTRONOMY_ASTROLOGY_CONTRACT.md
- heavens/qa/handoffs/module_3_to_4_handoff.md

STRICT FILE OWNERSHIP (touch ONLY these files):
- CREATE: heavens/src/ui/state-bus.js
- EDIT:   heavens/src/app.js
- EDIT:   heavens/src/ui/stearns-margins.js
- CREATE: heavens/tests/state-sync.test.mjs
- DELETE: heavens/src/ui/guided-tour-data.js (M3-T3 — verified zero live imports)
DO NOT edit heavens/index.html, styles.css, themes-extra.css, account-drawer.js, onboarding-tour.js, or guided-checkpoints.test.mjs (owned by parallel builder 4B).

REQUIREMENTS:
1. Reactive Single-Source-of-Truth State Bus (heavens/src/ui/state-bus.js):
   - Zero external dependencies; works identically in Node and Browser.
   - Export `STATE_BUS_VERSION = "heavens.state-bus.v1"`, `ACTION_TYPES`, and `createHeavensStateBus(initialState = {})`.
   - Canonical state shape:
     {
       revision: 0,
       activeProfile: null,        // normalized active birth/persona profile (rowan/elena/soren/maren/kenji/user/client)
       activePersonaId: "rowan",   // persona key or "custom"
       observationDate: null,      // ISO string or Date timestamp
       truthSnapshot: null,        // single computed computeVerifiedTruthSnapshot(...) object
       selectedTarget: null,       // { kind: "planet"|"star"|"constellation"|"natal"|"aspect"|null, id, name, entityIndex, signName, degInSign, eclLonDeg, iauCode, altDeg, isRetrograde, isAstrological }
       activeAspect: null,         // { transitBody, natalBody, aspectName, exactAngleDeg, orbDeg, summary } | null
       activeMode: "local",        // "local" | "birth" | "outlook" | "guided" | "compass"
       activeView: "tarot",        // "tarot" | "sky" | "relief3d" | "skysight"
       activeBeatId: null,         // current Guided Tour / Daily Leda beat ID or null
       activeWedges: [],           // validated tropical wedge specs
       compassState: { active: false, anchorA: null, anchorB: null, measurement: null },
       ledaState: { mode: null, beatId: null, caption: "", vetoVerdict: null },
       surfaces: {
         sidePanel: { syncedRevision: 0, headline: "", birthStamp: "", targetKey: null, timeUnknown: false },
         outerCollar: { syncedRevision: 0, mode: null, activeSign: null, activeBody: null, activeHouse: null },
         mapLegend: { syncedRevision: 0, activeLayer: "both", activeEntityKey: null, highlightedBody: null },
         focusPin: { syncedRevision: 0, visible: false, label: "", wedgeCount: 0, wedgeSigns: [] },
         brassCompass: { syncedRevision: 0, active: false, domain: null, readout: "" },
         dailyLeda: { syncedRevision: 0, beatId: null, caption: "", personaId: null },
       },
     }
   - Provide `getState()`, `dispatch(actionType, payload)`, `subscribe(listener)` (returns unsubscribe fn), `subscribeSurface(surfaceName, listener)`, `markSurfaceSynced(surfaceName, summary)`, and `getSyncedStateSnapshot()` (immutable deep-cloned JSON-safe snapshot of all 6 surface states + revision + truth metadata).
   - Enforce Law 2 (`toFiniteNumberOrNull`) on all numeric fields in actions and snapshots; enforce Noon-chart honesty (`activeProfile?.timeUnknown === true` => `activeHouse` MUST be `null`, never fabricated).

2. Wire ALL Click/Selection/Profile/Date/Beat Mutations in heavens/src/app.js through `stateBus.dispatch(...)`:
   - Route Explorer planet/star/constellation/natal click (`replaceAtlasStack`, `startSkyDemo`, `clearSkyDemo`, `clearAllIsolation`), Birth Profile / Persona Switch (`applyBirthProfileUpdate`, `selectShowcasePersona`), Observation Date / Sky Offset scrub (`applySkyAtContinuousOffset`), Brass Compass selection (`syncCompassUi`, `syncCompassArcLabel`), Guided Tour beat progression (`applyGuidedStepBeat` / `enforceGuidedViewportCheckpoint`), and Daily Leda launch (`openPersonalizedLeda`, `openPersonalizedTour`) through `stateBus`.
   - Fan out synchronously from ONE computed truth object (`computeVerifiedTruthSnapshot` when birthProfile/observationDate changes, cached by key so 60fps scrubs stay fast) to ALL 6 surfaces:
     1) Side Reading Panel / Inspector (`stearnsMargins.updateSky` / `updateStack` / `renderReadingInsert`)
     2) Outer Instrument Border / Margin / Collar (`stearnsMargins` + `guided-instrument-collar.js`)
     3) Map Legend & Keys (`#sky-map-legend`, `stearnsMargins.renderSymbolsLegend()`)
     4) Projected On-Map Focus Pin & Active 30° Tropical Wedge (`syncSkyFocusPin()` + `sky-demo-layer` wedges)
     5) Brass Compass Readout (`syncCompassUi`, `syncCompassArcLabel` strictly via `compass-engine.js`, obeying Law 3)
     6) Daily Leda Reading Script / Active Beat (`ledaPersonalizer` / `guidedState`)
   - Expose `window.__heavensDebug.getSyncedState()` alongside `getGuidedCheckpointState` (at `app.js:14343`) returning `stateBus.getSyncedStateSnapshot()` plus live DOM/HUD parity fields so Chrome QA can deterministically assert all 6 surfaces agree on the same revision, persona, target, and truth values.
   - Expose ALL 5 Showcase Personas (**Rowan, Elena, Soren, Maren, Kenji**) in `app.js:8380-8479`: idempotently ensure buttons for all 5 `Object.values(SHOWCASE_PERSONAS)` exist in `#natal-showcase-strip` (inserted before `#btn-save-client-chart`) and `.guided-showcase-switcher` (deduplicating by `data-showcase-persona` / `data-guided-showcase`), wire all 5 click handlers, and sync active pill state cleanly for all 5 (including `kenji` Noon Chart honesty and `maren` Southern Hemisphere Sydney sky).
   - Tarot Parity Seam in `app.js:1707-1824`: Ensure `setAppView("tarot")` ALWAYS presents the canonical unified Tarot overlay (`#tarot-intro-overlay`) even when `isFullScreenMode === true` (recording whether to restore fullscreen on `"Return to Explorer"`), sets `tarotIntroOverlayEl.dataset.tarotSurface = "in_app"` vs `"intro"`, updates `document.body.dataset.appView / preset / skyMode`, and dispatches `window.dispatchEvent(new CustomEvent("heavens:tarot-surface-sync", { detail: { surface, presetId: activePresetId, mode: activeMode, activePersonaId, isFullScreenReturn } }))`.

3. Close Upstream Fix Tickets:
   - M3-T1 (`heavens/src/app.js:6246-6270`): When `hasRimBeacon && !beat?.realDate?.iso && !directive.observationIso`, reset any prior beat's slewed LST offset back to baseline (`const baseOff = toFiniteNumberOrNull(guidedState.prevOffset) ?? 0; targetOffset = baseOff; guidedCamera.setSkyOffset(baseOff); applySkyAtContinuousOffset(baseOff, false, false);`) before/alongside setting `engine.setHorizonPull(rimSpec)`.
   - M3-T2 (`heavens/src/ui/stearns-margins.js:101-106, 128, 272, 295, 314, 410-411, 737`): Purge ALL hardcoded Kyle defaults (`"1991-06-20"`, `20, 1991`, `"Winchester, Virginia"`). Initialize `currentBirthDateStr = ""` and `currentBirthLocationLabel = ""`; have `formatBirthStamp` fall back cleanly to `"Birth Sky"` (or `"Birth Sky · <city>"`) when date is missing. Replace Law 2 `?? 0` degree fallbacks (`deriveOppositeSign`, `resolveNatalPlanetsAndNodes`, `getAscLonDeg`) with `toFiniteNumberOrNull` (no fabricated `0°00'` when missing). Preserve CamelCase aliases (`NorthNode`, `SouthNode`, `ImumCoeli`).
   - M3-T3: Delete `heavens/src/ui/guided-tour-data.js` cleanly.

4. Unit Tests (`heavens/tests/state-sync.test.mjs`):
   - Test `HeavensStateBus` atomic fan-out across all 6 surfaces for: (a) Explorer planet click, (b) switching through all 5 Showcase Personas (Rowan, Elena, Soren, Maren, Kenji) including Kenji Noon-chart `activeHouse === null` honesty, (c) Brass Compass Law 3 domain separation (constellation vs. planet), (d) Guided Tour / Daily Leda beat update.
   - Test `M3-T1`: verify static/logic guard in `app.js` resets prior slewed LST offset on `demoRimBeacon` entry when `!beat?.realDate?.iso && !directive.observationIso`.
   - Test `M3-T2`: verify `stearns-margins.js` has ZERO legacy Kyle PII (`Kyle`, `Winchester`, `1991-06-20`) and ZERO `degInSign ?? 0` Law 2 violations.
   - Test `M3-T3`: verify `heavens/src/ui/guided-tour-data.js` no longer exists on disk.

VERIFICATION GATE:
Run `node --test --test-concurrency=4 heavens/tests/*.test.mjs` and confirm ALL tests (91 existing + all new `state-sync.test.mjs` tests) pass with 0 failures.
```

---

### Prompt for Module 4B — Minimal Archival Esoteric Login Drawer & Front-Page/In-App Tarot Parity Engineer

```text
You are the Module 4B Builder for Map of the Heavens: Minimal Archival Esoteric Account/Login Drawer & Front-Page/In-App Tarot Card Parity Engineer.

READ FIRST (Mandatory):
- heavens/AGENTS.md
- heavens/ASTRONOMY_ASTROLOGY_CONTRACT.md
- heavens/qa/handoffs/module_3_to_4_handoff.md

STRICT FILE OWNERSHIP (touch ONLY these files):
- CREATE: heavens/src/ui/tarot-card-view.js
- EDIT:   heavens/src/ui/account-drawer.js
- EDIT:   heavens/src/ui/onboarding-tour.js
- EDIT:   heavens/index.html
- EDIT:   heavens/styles.css
- EDIT:   heavens/themes-extra.css
- CREATE: heavens/tests/esoteric-ui-parity.test.mjs
- EDIT:   heavens/tests/guided-checkpoints.test.mjs (ONLY lines 136-156 to bump expected cache-bust token from ?v=20261218m3 to ?v=20261218m4)
DO NOT edit heavens/src/app.js, heavens/src/ui/stearns-margins.js, heavens/src/ui/state-bus.js, or heavens/src/ui/guided-tour-data.js (owned by parallel builder 4A).

REQUIREMENTS:
1. Minimal, Calm, Artistic Archival Esoteric Account / Login Drawer (`account-drawer.js`, `index.html`, `styles.css`, `themes-extra.css`):
   - STRIP ALL chunky fantasy / RPG / "Elder Scrolls" chrome from `#heavens-account-drawer`:
     * Remove `.tarot-plate`, `.tarot-corners-host`, and bulky `.tarot-divider-host` decorative dividers from `#heavens-account-drawer` in `index.html:1967-2047`.
     * Replace with a dedicated `.archival-account-sheet` class: crisp single 1px hairlines (`rgba(..., 0.16)`), subtle centered minimalist geometric astrolabe/crescent SVG emblem (thin 1px strokes, no glow/emboss), generous breathing room/padding, calm refined EB Garamond serif + quiet small-caps hierarchy, and clean hairline auth rows.
     * Full harmony in BOTH dark themes (`ASA_SMITH_1850`, `GILDED_OBSIDIAN`, `AHSOKA_HOLO`, etc.) AND archival light-paper theme (`body.is-sun` / `ARCHIVAL_SUN` — crisp dark-sepia ink on warm rag paper, zero unreadable light-on-light text).
   - Preserve EVERY bound DOM ID (`#heavens-account-drawer`, `#heavens-account-backdrop`, `#btn-account-drawer-close`, `#account-user-summary`, `#account-tier-summary`, `#account-signed-out-block`, `#account-signed-in-block`, `#btn-account-apple`, `#btn-account-google`, `#btn-account-facebook`, `#btn-account-x`, `[data-account-mode]`, `#account-email-form`, `#account-username-input`, `#account-email-input`, `#account-password-input`, `#account-otp-input`, `#btn-account-email-submit`, `#btn-account-mode-toggle`, `#btn-account-signout`, `#btn-account-restore`, `#btn-account-delete`, `#btn-account-open-tiers`, `#btn-account-privacy-settings`, `#btn-account-export-data`, `#btn-account-erase-local`, `#btn-account-replay-tour`, `#account-status-msg`).
   - Store & Privacy Decoupling: Keep Apple Guideline 4.8 (Apple + Google + Email Magic Link/Password/Sign-Up), Restore Purchases, Delete Account, Export Data, and Erase Local Data intact. Clarify calm copy that local client charts, showcase charts, and White-Label print exports work freely without signing in (birth data stays strictly on-device).
   - Export pure helper `renderArchivalAccountEmblemSvg()` from `account-drawer.js` (thin 1px geometric astrolabe/crescent SVG, zero heavy filters/glows) and wire clean focus/Escape handling.

2. 100% Front-Page / Intro <-> In-App Tarot Card Parity (`heavens/src/ui/tarot-card-view.js`, `onboarding-tour.js`, `index.html`, `styles.css`, `themes-extra.css`):
   - Create ONE canonical shared Tarot Card component (`heavens/src/ui/tarot-card-view.js`, zero external deps, Node-testable):
     * Export `TAROT_CARD_VERSION = "heavens.tarot-card.v1"`.
     * Export `TAROT_CARD_THEME_PRESETS` (canonical ordered presets including `ASA_SMITH_1850`, `AHSOKA_HOLO`, `GILDED_OBSIDIAN`, `ROSE_AMETHYST`, `DUNE_TAROT`, `CELESTIAL_EMERALD`, `CELESTIAL_SKY`, `ARCHIVAL_SUN`, plus `COSMIC_ROSE` / `COSMIC_EMERALD` compatibility).
     * Export `TAROT_CARD_DESIGN_TOKENS` (exact shared hairline stroke, aspect proportion, corner geometry, typography scale, dark + `ARCHIVAL_SUN` light-paper tokens).
     * Export `renderTarotCardFrameSvg({ width, height, strokeOpacity })` (minimalist archival 1px geometric frame — zero heavy fantasy corner blobs).
     * Export `renderTarotCardShellMarkup({ surface = "intro" | "in_app", presetId = "ASA_SMITH_1850", mode = "local", signedInLabel = "", isFullScreenReturn = false })` producing the EXACT same canonical header/footer/frame structure for both `"intro"` and `"in_app"` surfaces (only adjusting primary CTA copy: `"Enter the Sky"` on `"intro"` vs `"Return to Explorer"` on `"in_app"`).
     * Export `syncTarotCardSurface(overlayEl, state)` and `initSharedTarotCardSync(overlayEl)` which attaches a `window.addEventListener("heavens:tarot-surface-sync", ...)` listener so switching between Front-Page Intro and In-App Tarot view keeps 100% identical DOM geometry, theme seals, Tonight/Birth pills, archival hairlines, and `ARCHIVAL_SUN` contrast.
   - Update `#tarot-intro-overlay` in `heavens/index.html:40-138` to match `renderTarotCardShellMarkup({ surface: "intro" })` 1:1 (preserving every existing button ID `#btn-tarot-enter`, `#btn-tarot-signin-cta`, `#btn-tarot-enter-3d`, `#btn-tarot-share`, `#btn-tarot-guide`, `#btn-tarot-print`, `#btn-tarot-skysight`, `#btn-intro-account`, `#btn-intro-sound`, `[data-intro-mode]`, `[data-quick-preset]`) and mount `initSharedTarotCardSync` cleanly (also import/use `TAROT_CARD_THEME_PRESETS` & `renderTarotCardFrameSvg` inside `onboarding-tour.js` so the Welcome/Birth inscription modal shares the exact same refined archival hairlines and zero chunky RPG corner frames).
   - Ensure `body.is-sun` (`ARCHIVAL_SUN`) styles `#tarot-intro-overlay` (`tarot-enter-cta`, `tarot-signin-cta`, `tarot-mode-pill`, `tarot-sub-link`) and `#heavens-account-drawer` with high-contrast archival ink on warm rag paper (zero washed-out gold-on-cream or dark black slabs on light paper).

3. Static 5-Persona Buttons & Cache-Bust Bump (`heavens/index.html`, `heavens/tests/guided-checkpoints.test.mjs`):
   - In `heavens/index.html:979-985` (`#natal-showcase-strip`), add buttons for `maren` (`title="Maren · Sydney, Australia (Southern Sky Example)"`) and `kenji` (`title="Kenji · Tokyo, Japan (Noon Chart Example)"`) right after `soren` and before `#btn-save-client-chart`.
   - In `heavens/index.html:1564-1568` (`.guided-showcase-switcher`), add buttons for `maren` and `kenji` with `data-guided-showcase="maren"` and `data-guided-showcase="kenji"`.
   - Bump ALL 5 cache-bust tokens in `heavens/index.html` (`L21-24, L2280`) from `?v=20261218m3` to `?v=20261218m4`, and update `heavens/tests/guided-checkpoints.test.mjs:136-156` to assert `?v=20261218m4` cleanly.

4. Unit Tests (`heavens/tests/esoteric-ui-parity.test.mjs`):
   - Assert Front-Page (`surface: "intro"`) and In-App (`surface: "in_app"`) Tarot card outputs from `renderTarotCardShellMarkup` share 100% identical structure, preset seals, mode tabs, archival hairline attributes, and required action IDs.
   - Assert `#tarot-intro-overlay` in `heavens/index.html` matches `tarot-card-view.js` canonical preset IDs and required control IDs.
   - Assert `#heavens-account-drawer` in `heavens/index.html` has ZERO `.tarot-plate`, ZERO `.tarot-corners-host`, and ZERO `.tarot-divider-host` RPG chrome, uses `.archival-account-sheet`, preserves all required Apple 4.8 / Restore / Delete / Erase Local / Privacy DOM IDs, and decouples local charts & White-Label prints from login.
   - Assert `styles.css` + `themes-extra.css` define both dark and `body.is-sun` (`ARCHIVAL_SUN`) rules for `.archival-account-sheet` and `.tarot-intro-overlay` with crisp `1px` hairlines.
   - Assert all 5 showcase persona buttons (`rowan`, `elena`, `soren`, `maren`, `kenji`) exist in both `#natal-showcase-strip` and `.guided-showcase-switcher` in `heavens/index.html`.
   - Assert zero legacy Kyle PII across `tarot-card-view.js`, `account-drawer.js`, `onboarding-tour.js`, and `index.html`.

VERIFICATION GATE:
Run `node --test --test-concurrency=4 heavens/tests/*.test.mjs` and confirm ALL tests (91 existing + all new `esoteric-ui-parity.test.mjs` tests) pass with 0 failures.
```

---

## 6. Module 4 Integrated Verification & Chrome QA Gate

After **4A** and **4B** both complete, run the unified gate before sign-off:
1. **Unit Test Suite:** `node --test --test-concurrency=4 heavens/tests/*.test.mjs` -> **`91/91` existing + all new `state-sync.test.mjs` + `esoteric-ui-parity.test.mjs` passing (0 failures, 0 skipped)**.
2. **Real Chrome Visual & Interactive QA (`1440×900` Desktop + `390×844` Mobile):**
   - **6-Surface Live Click Sync:** Click a live planet, constellation, natal placement, Brass Compass pair, and Guided Tour / Daily Leda beat -> inspect `window.__heavensDebug.getSyncedState()` and confirm all 6 surfaces share the exact same `revision`, `activePersonaId`, and verified truth snapshot with `0 px` HUD overlaps.
   - **5-Persona Switcher:** Switch live across **Rowan -> Elena -> Soren -> Maren (Southern Sky) -> Kenji (Noon Chart)** in both Natal Folio & Guided Tour; confirm Kenji shows honest Noon-Chart state (no fabricated Ascendant/Houses) and zero Kyle PII anywhere.
   - **Front-Page ↔ In-App Tarot Parity:** Compare initial Front-Page Tarot Card vs. switching to Tarot inside Explorer (`setAppView("tarot")` from fullscreen & standard views) in both `ASA_SMITH_1850` (dark) and `ARCHIVAL_SUN` (light paper) -> verify 100% visual parity and clean framing.
   - **Minimal Archival Esoteric Login Drawer:** Open `#heavens-account-drawer` on desktop & mobile in both dark (`ASA_SMITH_1850`) and light paper (`ARCHIVAL_SUN`) -> verify thin 1px hairlines, minimalist astrolabe/crescent emblem, generous whitespace, zero chunky RPG corners/boxes, and Apple/Google/Email + Restore/Delete/Local Erase controls intact without gating local client charts or White-Label print exports.
