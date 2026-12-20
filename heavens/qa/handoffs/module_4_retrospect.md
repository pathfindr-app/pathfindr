# Module 4 Engineering Retrospective & Fix-Dispatch Report

**Scope:** Module 4A (Universal 6-Surface Reactive State Bus, 5-Persona Switcher, `M3-T1`/`M3-T2`/`M3-T3` Closures) + Module 4B (Front-Page ↔ In-App Tarot Card Parity, Minimal Archival Esoteric Account Drawer, Onboarding 1px Alignment, `?v=20261218m4` Cache-Bust & Chrome QA Hardening)  
**Sign-Off Status:** **APPROVED FOR MODULE 5** (`106/106` tests passing across 18 test files via `node --test --test-concurrency=2 heavens/tests/*.test.mjs`; zero open P0/P1 blockers)

---

## 1. What Shipped Cleanly (Verified Exports, Contracts & Upstream Closures)

### Module 4A — Universal Reactive Single-Source-of-Truth State Bus & `M3-T1`/`M3-T2`/`M3-T3` Closures
- **`heavens/src/ui/state-bus.js`**
  - **Exports:** `STATE_BUS_VERSION` (`"heavens.state-bus.v1"`), `SURFACE_NAMES` (`["sidePanel", "outerCollar", "mapLegend", "focusPin", "brassCompass", "dailyLeda"]`), `ACTION_TYPES` (14 typed actions), `createHeavensStateBus` (`L542`, returning frozen `{ version, getState, dispatch, subscribe, subscribeSurface, markSurfaceSynced, getSyncedStateSnapshot }`).
  - **Verified Invariants:** Zero-dependency Node/Browser parity; synchronous atomic 6-surface fan-out sharing exact `revision === syncedRevision` (`allSurfacesSynced: true`); strict Law 2 (`toFiniteNumberOrNull` on all numeric fields, preserving `0`, normalizing `-0 -> 0`); strict Law 3 (constellations/stars strip `signName`/`degInSign`/`eclLonDeg`/`houseNum` and route Brass Compass to `domain: "astronomy"` with `eclDelta: null`); strict Noon-Chart Honesty (`timeUnknown: true => activeHouse === null, houseNum === null` enforced before and after surface fan-out); JSON-safe deep-cloned snapshots.
- **`heavens/src/app.js` & `heavens/src/ui/stearns-margins.js`**
  - **Verified Wiring:** Instantiates `stateBus` (`L1008`), exposes `window.__heavensDebug.getSyncedState()` (`L15005-15044`) with full `domParity` inspection across all 6 surfaces, idempotently populates and syncs all 5 `SHOWCASE_PERSONAS` (`rowan`, `elena`, `soren`, `maren`, `kenji`) in both `#natal-showcase-strip` and `.guided-showcase-switcher` (`L8693-8791`), routes `setAppView("tarot")` unconditionally to the unified Tarot overlay (`returnToTarotCard({ fromInApp: true })`) with `heavens:tarot-surface-sync` custom event, and routes Explorer/stack/search clicks through `syncInspectedTargetToStateBus()` (`L11176`).
  - **`stearns-margins.js`:** Exports `formatBirthStamp` (`L101`, honest `"Birth Sky"` fallback) and `deriveOppositeSign` (`L129`, Law 2 `toFiniteNumberOrNull` with zero `degInSign ?? 0`).
- **Upstream Tickets Closed in Module 4A:**
  - **`M3-T1` (CLOSED):** `app.js:6476-6512` resets `demoRimBeacon` beats to baseline offset `0` (`baseOff = 0`) and verifies live `enuZ < -0.02` via deterministic anti-transit search before calling `engine.setHorizonPull(rimSpec)`.
  - **`M3-T2` (CLOSED):** Purged all residual Kyle/Winchester/`1991-06-20` defaults (`currentBirthDateStr = ""`, `currentBirthLocationLabel = ""`) and `degInSign ?? 0` coercions from `stearns-margins.js` while preserving `NorthNode`/`SouthNode`/`ImumCoeli` aliases.
  - **`M3-T3` (CLOSED):** Deleted obsolete 74 KB `heavens/src/ui/guided-tour-data.js` cleanly from disk (verified non-existent by `state-sync.test.mjs:622-625`).
- **Test Coverage:** `heavens/tests/state-sync.test.mjs` — **8/8 passing**.

### Module 4B — Front-Page ↔ In-App Tarot Parity & Minimal Archival Esoteric Account Drawer
- **`heavens/src/ui/tarot-card-view.js`**
  - **Exports:** `TAROT_CARD_VERSION` (`"heavens.tarot-card.v1"`), `TAROT_CARD_THEME_PRESETS` (all 10 presets including `ARCHIVAL_SUN` light paper + `COSMIC_ROSE`/`COSMIC_EMERALD` aliases), `TAROT_CARD_STRIP_PRESETS` (8 strip presets), `TAROT_CARD_DESIGN_TOKENS`, `renderTarotCardFrameSvg` (`L211`, crisp 1px `vector-effect="non-scaling-stroke"`, zero filters/glows), `renderTarotCardShellMarkup` (`L248`, 100% structural parity across `surface: "intro"` `"Enter the Sky"` and `surface: "in_app"` `"Return to Explorer"`), `syncTarotCardSurface` (`L365`), `initSharedTarotCardSync` (`L465`).
- **`heavens/src/ui/account-drawer.js`, `heavens/index.html`, `heavens/styles.css`, `heavens/themes-extra.css`, `heavens/src/ui/onboarding-tour.js`**
  - **Exports & UI:** `renderArchivalAccountEmblemSvg` (`L24`, 1px astrolabe & crescent SVG) and `createHeavensAccountDrawer` (`L46`). `#heavens-account-drawer` uses `.archival-account-sheet` with zero RPG/Elder Scrolls chrome (`.tarot-plate`, `.tarot-corners-host`, `.tarot-divider-host` removed), full dark & `body.is-sun` (`ARCHIVAL_SUN`) 1px hairline contrast, all compliance IDs preserved (Apple 4.8 + Google + Facebook + X + Email Magic/Password/Signup + Restore Purchases + Delete Account + Privacy Settings + JSON Export + Erase Local Data), and clear guest decoupling (unlimited local client charts, showcase personas, and White-Label prints work without sign-in). `onboarding-tour.js` migrated to shared 1px `renderTarotCardFrameSvg` / `initSharedTarotCardSync`.
  - **Cache-Bust & Static Persona Coverage:** `heavens/index.html:21-24, 2312, 2315` bumped cleanly to `?v=20261218m4` (zero stale `m3` tokens); static buttons for all 5 personas present in both `#natal-showcase-strip` and `.guided-showcase-switcher`.
- **Test Coverage:** `heavens/tests/esoteric-ui-parity.test.mjs` — **7/7 passing**; `heavens/tests/guided-checkpoints.test.mjs` — **9/9 passing** (updated `M2-T1` token assertion); full suite **`106/106`** passing across 18 test files.

---

## 2. Chrome QA Defects Caught & Closed

| # | Defect Caught in Live Chrome QA | Root Cause | Permanent Fix Verified | Regression Guard |
|---|---|---|---|---|
| **1** | **`M3-T1` stale Explorer `prevOffset` on `demoRimBeacon` beats** | Falling back to `guidedState.prevOffset` carried an Explorer time-scrub offset into Rim Beacon beats, potentially lifting the target planet above the live horizon. | `app.js:6476-6512` resets non-`realDate` Rim Beacon beats unconditionally to baseline `0` (`baseOff = 0`) and verifies `enuZ < -0.02` via live `skyMatrix` anti-transit search (`[720, 540, 900, ...]`) before `engine.setHorizonPull(rimSpec)`. | `state-sync.test.mjs:432-461` |
| **2** | **`topTransit.transitBody` empty & stale Whole-Sign house on persona switch** | `truth-engine.js` emits `liveBody` (not `transitBody`), leaving `truthMeta.topTransit.transitBody` `null`; switching personas with an active planet kept the prior persona's `houseNum`. | `state-bus.js:194, 343` reads `liveBody ?? transitBody ?? transitBodyName`; `state-bus.js:577-600` (`recomputeSelectedTargetHouse()`) recomputes Whole-Sign house on every dispatch (`Jupiter` in `Leo`: `10 -> 11 -> 1 -> 3 -> null` across Rowan/Elena/Soren/Maren/Kenji). | `state-sync.test.mjs:235-247, 463-529` |
| **3** | **Stale `focusPin` text & Law 3 `outerCollar.activeSign` bleed on `Jupiter -> Orion`** | Switching from a planet (`Jupiter`) to an IAU constellation (`Orion`) left stale Jupiter label text in hidden `#sky-focus-pin` and fell back `outerCollar.activeSign` to the natal Sun's tropical sign. | `state-bus.js:451-455` sets `outerCollar.activeSign = null` for non-astrological targets (`Orion`); `state-bus.js:480-486` hides/clears `focusPin` on constellations; `app.js:10704-10714` clears `skyFocusPinLabelEl.textContent = ""` when hiding. | `state-sync.test.mjs:531-565` |
| **4** | **`.guided-showcase-switcher` `.is-active` pill desync** | Switching personas outside the Guided modal updated `#natal-showcase-strip` but left `.guided-showcase-switcher [data-guided-showcase]` `.is-active` stale. | `app.js:8740-8752` and global `stateBus` subscriber (`app.js:14988-14992`) dynamically synchronize `.is-active` and `aria-pressed` on both `[data-showcase-persona]` and `[data-guided-showcase]` pills. | `state-sync.test.mjs:558-561` |
| **5** | **`#heavens-account-drawer` duplicate privacy copy & mobile 3-tab wrap** | Account drawer repeated the on-device privacy disclaimer in a second lower block, and the 3 email mode tabs wrapped onto 2 lines at `390×844`. | `index.html:2006, 2028-2032` consolidated to one concise decoupling sentence (zero `.archival-decoupling-note`); `styles.css:10849-10875, 11097-11112` enforces single-row `grid-template-columns: repeat(3, minmax(0, 1fr)); flex-wrap: nowrap;` + `white-space: nowrap` down to `<= 430px`. | `esoteric-ui-parity.test.mjs:387-405, 417-427` |
| **6** | **Atlas stack & `#sky-search` bypass of 6-surface state sync** | `addToAtlasStack` and `removeFromAtlasStack` updated the engine focus stack and side panel without dispatching the newly inspected target to `stateBus`. | `app.js:11052, 11068, 11210` invoke `syncInspectedTargetToStateBus()` inside `addToAtlasStack`, `removeFromAtlasStack`, and `replaceAtlasStack` so search picks, map toggles, and chip removals fan out atomically to all 6 surfaces. | `state-sync.test.mjs:567-585` |

---

## 3. Upstream Fix Tickets Dispatched

**None — zero new P0/P1 upstream defects remain entering Module 5.**

- **Closed Tickets:** `M3-T1`, `M3-T2`, `M3-T3` (verified by `state-sync.test.mjs`), `M2-T1` cache-bust aligned to `?v=20261218m4`.
- **Tracked Non-Blocking Carry-Overs:**
  - **`M1-T3` (`heavens/tests/layout.test.mjs:373, 471`):** Wall-clock `< 15.0 ms` solve-time check remains host-CPU-load sensitive under unbounded parallel Node workers. Run QA/CI verification with `node --test --test-concurrency=2 heavens/tests/*.test.mjs` (or `--test-concurrency=1` under heavy load).
  - **`M1-T4` (`heavens/src/ephemeris/astrology.js:87-91`):** Elena showcase `-04:00` offset remains locked by `truth-engine.test.mjs:158`; do not churn without explicit fixture re-baseline.
- **Minor Architectural Hygiene Notes (Non-Blocking):**
  - `body.is-sun .archival-account-sheet` has base rules in `styles.css:11170` and refinements in `themes-extra.css:2833`; cascade order is deterministic (`themes-extra.css` loads second), but keep future light-paper edits consolidated to avoid rule drift.
  - `heavens/src/` PII scan verified zero runtime Kyle/Winchester/`1991-06-20` leaks (only VETO regex matchers in `truth-engine.js`/`scene-directive.js`, historical comments, and generic US city lookup tables `world-cities.js` / `PRESET_LOCATIONS`).

---

## 4. Readiness & Scope for Module 5 (5-Chart End-to-End Proof Matrix & 3-Tier Adversarial Sign-Off)

Module 5 executes full-stack live Chrome proof + automated regression verification across **all 5 diverse showcase charts**, both viewports (**Desktop `1440×900`** and **Mobile `390×844`**), dark + `ARCHIVAL_SUN` light paper, and **3-Tier Adversarial QA Sign-Off** (`qa-tier1-prompt-auditor` -> `qa-tier2-meta-auditor` -> `qa-tier3-enforcer` PASS/VETO).

### 5-Chart End-to-End Proof Matrix

| Showcase Chart | Profile Edge-Case Coverage | Guided Tour (7 Ch / 19 Steps) | Brass Compass (In-Frame & Law 3) | Daily Leda Reading | Click-Everything 6-Surface Sync (`__heavensDebug.getSyncedState`) | Viewports & Hygiene Gate |
|---|---|---|---|---|---|---|
| **1. Rowan** | `1994-10-14 09:45 PDT` · Seattle (`47.61° N`, default sample) | Full checkpoint resets (`zoom=1.0`, `pan=0`), single-planet spotlights, `demoRimBeacon` (`enuZ < -0.02`), zero caption/collar overlap | Planetary pair (`mode: "astrological_aspect"`) + Constellation pair `Hercules ↔ Sextans` (`102.9°`, `eclDelta: null`, `aspectMatch: null`) | Verified snapshot (`vetoVerdict: "PASS"`, `narrationScript === caption`) | `allSurfacesSynced: true`; `Jupiter` (`House 10`) -> `Orion` (`focusPin.visible: false`, `outerCollar.activeSign: null`); `#sky-search` + chip removal | `1440×900` + `390×844`; Front-Page ↔ In-App Tarot (`intro` / `in_app`); `.archival-account-sheet`; 0 console errors; 0 Kyle PII |
| **2. Elena** | `1992-03-28 19:20 EDT` · Brooklyn (`40.68° N`, Fire/Earth evening chart) | Persona switch resets prior sky/focus, compiles personalized tour with `PASS` veto receipt & live rim beacon | Live transit ↔ Elena natal body aspect within `COMPASS_ASPECTS` orb + planet ↔ constellation (`body_to_constellation`, `eclDelta: null`) | Personalized Daily Leda updates `dailyLeda.personaId: "elena"` & `truthMeta.topTransit.transitBody` | `Jupiter` in `Leo` recomputes to `House 11`; both `#natal-showcase-strip` & `.guided-showcase-switcher` mark `elena` `.is-active` | `1440×900` + `390×844`; `ARCHIVAL_SUN` light-paper Tarot & Account Drawer contrast check; 0 console errors; 0 Kyle PII |
| **3. Soren** | `1996-07-09 08:15 BST` · London (`51.51° N`, high-latitude UK chart) | Full 7-chapter tour compilation & playback; high-latitude horizon & rim beacon verify `enuZ < -0.02` | In-frame planetary aspect beam matches `compass-engine.js` Δλ & orb; zero Law 2 `0° Aries` coercion | Daily Leda script matches Soren's real active transit & element profile (`PASS`) | `Jupiter` in `Leo` recomputes to `House 1`; `domParity` matches `surfaces` across all 6 slots | `1440×900` + `390×844`; locked aperture collar (`1.0x..2.6x` zoom invariance); 0 console errors; 0 Kyle PII |
| **4. Maren** | `1989-11-22 21:10 AEDT` · Sydney (**`-33.87° S` Southern Hemisphere**) | Southern-sky projection, inverted diurnal motion & below-horizon `demoRimBeacon` verified (`hemisphere: "south"`, `enuZ < -0.02`) | Southern-sky constellation pair & planetary aspect measure accurately with live Alt/Az and strict Law 3 domain separation | Daily Leda compiles Southern Hemisphere snapshot (`PASS`), zero Northern-sky copy assumptions | `Jupiter` in `Leo` recomputes to `House 3`; Explorer click, stack chip, and mode switches stay 100% synced | `1440×900` + `390×844`; zero clipped labels or collar collisions; 0 console errors; 0 Kyle PII |
| **5. Kenji** | `1998-02-04 12:00 JST` · Tokyo (**`timeUnknown: true` Noon Chart**) | Strict Noon-Chart honesty: `elementTally` sums to `10`, zero `houses_dial`, zero fabricated Rising/MC/House claims (`vetoVerdict: "PASS"`) | Noon-Chart planet ↔ planet aspects valid; zero fake Ascendant/MC anchor injection; Law 3 constellation checks clean | Daily Leda omits Rising/House transits and passes Tier 5 `enforceTruthVeto` cleanly | `Jupiter` in `Leo` recomputes to **`House null`** (`outerCollar.activeHouse === null`, `sidePanel.timeUnknown === true`, `birthStamp` includes `Noon Chart`) | `1440×900` + `390×844`; mobile 3-tab `.account-mode-tabs` single-row; 0 console errors; 0 Kyle PII |

### Module 5 Hard Exit Gates
1. **Automated Suite:** `node --test --test-concurrency=2 heavens/tests/*.test.mjs` — `100%` passing (`>= 106/106`, zero skipped/failing).
2. **Live Chrome Proof:** Full 5-chart matrix executed in real Chrome across `1440×900` and `390×844` with screenshot artifacts, `window.__heavensDebug.getSyncedState()` JSON captures (`allSurfacesSynced: true`), `0` console errors / uncaught page errors, and `0` Kyle/Winchester/`1991-06-20` PII matches in rendered DOM.
3. **3-Tier Adversarial Sign-Off:** Independent line-by-line & pixel audits from **Tier 1 (`qa-tier1-prompt-auditor`)**, **Tier 2 (`qa-tier2-meta-auditor`)**, and final **PASS** from **Tier 3 (`qa-tier3-enforcer`)** before owner handoff.
