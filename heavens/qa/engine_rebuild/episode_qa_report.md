# Episode-Level & Cross-Chart Parity QA Audit Report

- **Auditor:** Episode QA Agent (`qa-episode-verifier`)
- **Date:** 2026-12-19
- **Verdict:** **VETO** (13 open defects logged: 5 CRITICAL, 4 HIGH, 4 MEDIUM — `FLAG-E01` through `FLAG-E13`)
- **Proof Matrix Audited:**
  - **Charts:** Elena (Brooklyn, NY — timed), Rowan (Seattle, WA — Scorpio Rising, timed), Kenji (Tokyo, Japan — Noon Chart, `timeUnknown: true`) (+ Maren cross-check for Ch VI Elements)
  - **Templates:** `intro_astrology_course` (7 Chapters / 19 Steps / all Beats), `cusp_explainer`, and custom template registration via `registerEpisodeTemplate`
  - **Modes:** `"other"` and `"self"` pronoun switching
  - **Verification Methods:** Direct Node ES module compilation & frame-evaluation audits (`episode_audit.mjs`, `episode_probe2.mjs`), existing test suite (`node --test heavens/tests/*.test.mjs`), AND real live **Headless Chrome CDP DOM/WebGL runtime** execution of `heavens/index.html` (`runtime_dom_audit.mjs`, 0 console exceptions).

---

## Executive Summary Matrix

| Audit Pillar | Status | Key Evidence / Logged Flags |
| --- | --- | --- |
| **1. Modularity (`registerEpisodeTemplate` / `compileEpisode` / `compileGuidedCourse`) & Cross-Chart Isolation** | **FAIL (VETO)** | Pure Node compilation is deterministic and state-isolated (`Elena` byte-identical before/after `Rowan` + `Kenji`, zero cross-chart string leakage, custom template compiles). **HOWEVER**, live runtime fails on `cusp_explainer` (`FLAG-E02`, `FLAG-E03`), non-cusp charts (`FLAG-E11`), and custom template pronoun toggling (`FLAG-E10`). |
| **2. Chapter & Step Transitions, Checkpoints & Monotonic Aspect Progression** | **FAIL (VETO)** | All 7 chapters have valid `"chapter"`, `"step"`, `"midpoint"` checkpoints and Ch III Steps 1–5 compiled angles progress monotonically (`0° -> 60° -> 90° -> 120° -> 180°`). **HOWEVER**, live Ch I S2 -> S3 (`houses`) fails to update right-wing instruments (`FLAG-E01`), Ch III Beat 0 Tarot Plate freezes on wrong previous-step angles (`FLAG-E04`), Ch I S4 snaps `35° -> 12° -> 35°` (`FLAG-E12`), and `lastAspectAngleDeg` leaks across sessions (`FLAG-E09`). |
| **3. Scrub/Seek & Playback Safety (`app.js`: Precession, Retrograde, Elements, Magic Square, Tarot Plate)** | **FAIL (VETO)** | Multiple concrete live-DOM failures: Ch V Precession Clock vs Tarot Plate desync by up to 434 years & stops at `1293 CE` (`FLAG-E06`), Ch IV Retrograde hardcodes sign `"Leo"` on non-Leo dates (`FLAG-E05`) & clashes 3 formulas on scrub (`FLAG-E09`), Ch VI Elements sweep is dead code (`FLAG-E09`) & narration contradicts 12-placement Magic Square (`FLAG-E08`), step `frac` passed as beat `localFrac` (`FLAG-E09`), Magic Square false sign-spread on Precession (`FLAG-E12`). |
| **4. Pronoun Switching (`"self"` vs `"other"`) Across All 7 Chapters + `cusp_explainer`** | **FAIL (VETO)** | `"other"` mode has **150+ mixed-person defects** combining third-person (`Elena’s`, `For Elena`) with second-person (`your`, `you`, `yours`) inside the same sentences and UI badges (`FLAG-E07`). `"self"` mode has zero third-person possessives (`Elena’s`), but has mid-sentence capitalization (`Your Mars`), Kenji self-aspect tautology (`activating action & drive with action & drive!`), and ignored `readingFor` in save toast (`FLAG-E07`). |
| **5. Noon-Chart Honesty on Kenji (All 7 Chapters + `cusp_explainer` + Magic Square + Tarot Plate)** | **PASS (with 1 note)** | **ZERO fabricated Rising, MC, or House numbers** across all 7 chapters, `cusp_explainer`, `detectChartCusps`, Magic Square (`Rising: Noon`, `MC: Noon`, `elementTally` sum = 10: Fire 2 / Earth 2 / Air 4 / Water 2), and Tarot Plate (never renders `houses_arcana`). *(Note: Ch I S3 Noon-Chart narration ignores `Kenji’s` in `"other"` mode — tracked in `FLAG-E07`; `cusp_explainer` Jupiter `0°00'06"` says `"just 0 arcminutes"` — tracked in `FLAG-E11`.)* |
| **6. Zero Kyle / Winchester / 1991-06-20 PII Leakage** | **PASS** | **0 hits** across all compiled JSON payloads for Elena, Rowan, and Kenji × 2 templates × 2 pronoun modes; zero raw user birthdates in `narrationScript`. |
| **7. Cross-Chart Node-vs-Browser Parity** | **FAIL (VETO)** | `SHOWCASE_PERSONAS.elena` hardcodes `-04:00` (EDT) on `1992-03-28`, when Brooklyn NY was historically `-05:00` (EST), causing Node (`10° Libra Rising`, `0°42' Pisces Mars`) and Browser (`21° Libra Rising`, `0°44' Pisces Mars`) to diverge by 11° (`FLAG-E13`). |

---

## Detailed Defect Audit

### CRITICAL Defects

#### 1. `FLAG-E01` — Ch I Step 3 (`layerMode === "houses"`) Leaves Right Wing Completely Stale
- **Location:** [app.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/src/app.js#L6976-L7011)
- **Root Cause:** In `applyGuidedBeat`, `layerMode === "houses"` sets `engine.setSkyDemo(houseSpec)`, updates camera and collar, and executes `return;` at line `7009` **without calling `syncGuidedInstrumentWings(lesson, step, beat, curFrac, { force: true })`** — unlike `retrograde` (line 7040), `elements` (line 7071), `precession` (line 7113), and `natal_transits` (line 7240).
- **Live Headless Chrome Verification:**
  - On Elena, jumping from Ch I Step 2 (`personal_m1_2_b0`) to Ch I Step 3 (`personal_m1_3_b0`):
    - `SE.getCurrentEngineFrame().beatId` remained `"personal_m1_2_b0"` (`visualMode: "ecliptic"`)
    - `#guided-tarot-plate` remained `rim_beacon_arcana` (`JUPITER BELOW HORIZON`) instead of `houses_arcana`
    - `#guided-magic-square-host` `litCells` remained `[]` instead of `["Rising"]`
    - `#guided-geometry-readout` remained `"ACTIVE MEASUREGOLDEN TRACK · ECLIPTIC · LIVE PLANETS"`
  - Only after `seekGuidedStep(0.5)` did `houses_arcana` (`H1 / HOUSE 1`) and `litCells: ["Rising"]` appear.
- **Required Fix:** Add `syncGuidedInstrumentWings(lesson, step, beat, curFrac, { force: true });` immediately before `return;` at `app.js:7009`.

#### 2. `FLAG-E02` — `app.js` Reads Undefined `natalChart.planets` (and Omits `MC`), Dropping All 3D Natal Anchors in `cusp_explainer`
- **Location:** [app.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/src/app.js#L7144-L7155) & [app.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/src/app.js#L9400-L9415)
- **Root Cause:** `computeBirthChart` returns `natalChart.placements` (and `natalChart.mcSign`), NOT `natalChart.planets` (`undefined`). Consequently, resolving `spotlight.focusedNatalBodies` for `["Mars"]` (Elena), `["MC"]` (Rowan), or `["Jupiter"]` (Kenji) returns `dirNatalAnchors = []`, dropping `revealStage` to `0`. Separately, clicking a Natal Magic Square cell (`app.js:9406`) looks up `body` in `currentSkyState.planets` (live sky!) instead of `natalChart.placements`/`risingSign`/`mcSign`.
- **Live Headless Chrome Verification:** `elenaCuspDom`, `rowanCuspDom`, and `kenjiCuspDom` ALL showed `demoSpec.spec.natalAnchors: []` and `demoSpec.spec.revealStage: 0`.
- **Required Fix:** Resolve `nb === "MC" || nb === "Midheaven"` from `!isNoon && natalChart?.mcSign`, and search `(natalChart?.placements || natalChart?.planets || [])` for planets in both `applyGuidedBeat` (`app.js:7144-7155`) and the Magic Square click handler (`app.js:9400-9415`).

#### 3. `FLAG-E03` — `cusp_explainer` Omits `caption` and `audioSource` (Blank Caption Box + 404 MP3 Leak)
- **Location:** [story-engine.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/src/engine/story-engine.js#L386-L416), [app.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/src/app.js#L8664)
- **Root Cause:** `step1` and `step2` set `narrationScript` but omit `caption` (so `#guided-caption-text` renders `""`) and omit `audioSource` (so `getGuidedClipUrl` resolves to non-existent `./assets/audio/guide/cusp_m1_1.mp3`, which also stays in `guidedLoadedClipUrl` when switching tours).
- **Live Headless Chrome Verification:** All 3 proof charts rendered `caption: ""` and `loadedClipUrl: "./assets/audio/guide/cusp_m1_1.mp3"`.
- **Required Fix:** Populate `caption: s1Script` / `caption: s2Script` and a valid `audioSource` (or on-demand TTS descriptor) on `cusp_explainer` steps, and clear `guidedLoadedClipUrl = ""` on `openPersonalizedTour` / `launchEpisode`.

#### 4. `FLAG-E04` — Ch III Steps 2–5 Beat 0 Tarot Plate Freezes on Wrong Previous-Step Aspect Angle
- **Location:** [app.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/src/app.js#L4918-L5037), [app.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/src/app.js#L8104-L8150), [esoteric-tarot-diagrams.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/src/engine/esoteric-tarot-diagrams.js#L100-L162)
- **Root Cause:** At Beat 0 entry (`frac = 0.0`), `renderAspectTarot` computes `curAng = fromAng + (targetAng - fromAng) * 0.0 = fromAng`, and `tickGuidedTour` never calls `syncGuidedInstrumentWings` on `aspect_hinge` beats during playback.
- **Live Headless Chrome Verification:**
  - Ch III S2 Beat 0: `["0° SEXTILE", "60° SEXTILE"]`
  - Ch III S3 Beat 0: `["60° SQUARE", "90° SQUARE"]`
  - Ch III S4 Beat 0: `["90° TRINE", "120° TRINE"]`
  - Ch III S5 Beat 0: `["120° OPPOSITION", "180° OPPOSITION"]`
- **Required Fix:** Call `syncGuidedInstrumentWings` (using beat-relative `localFrac`, synced to `glideSec`) during `aspect_hinge` playback in `tickGuidedTour`, AND when paused at beat entry (`frac = 0`), display the settled `targetAngleDeg` (or sync `progressFrac` to the portal's `sweepFrac`).

#### 5. `FLAG-E05` — Retrograde `planetName`/`signName` Property Mismatch Silently Hardcodes `"Leo"` (Law 1 Violation)
- **Location:** [frame-evaluator.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/src/engine/frame-evaluator.js#L256-L257), [celestial-rules.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/src/engine/celestial-rules.js#L416-L417), [story-engine.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/src/engine/story-engine.js#L147), [personal-guide-compiler.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/src/ui/personal-guide-compiler.js#L2093-L2205)
- **Root Cause:** `personal-guide-compiler.js` sets `beat.stage.planetName` and `beat.stage.signName`, while the Story Engine modules read `st.retrogradePlanet` and `st.retrogradeSign` (`undefined`), silently falling back to `"Jupiter"` and `"Leo"`.
- **Node Proof:**
  - `nowDate = "2026-08-01"` (real retrograde: Saturn in **Aries**): `frame.retrograde.sign === "Leo"`, `displaySubLabel === "Saturn ℞ backward loop in Leo"`, Tarot Plate data `{"planet":"Saturn","sign":"Leo","dateLabel":"AUG 2, 2026"}`.
  - `nowDate = "2028-02-01"` (real retrograde: Jupiter in **Virgo**): `frame.retrograde.sign === "Leo"`, `displaySubLabel === "Jupiter ℞ backward loop in Leo"`.
- **Required Fix:** Support `st.retrogradePlanet || st.planetName` and `st.retrogradeSign || st.signName || beat?.collar?.activeSign` across `frame-evaluator.js`, `celestial-rules.js`, and `story-engine.js`, and remove hardcoded `"Leo"` fallback.

---

### HIGH Defects

#### 6. `FLAG-E06` — Ch V Precession: 434-Year Clock vs Tarot Desync, Stalls at `1293 CE`, Drops `tropicalWedges`
- **Location:** [app.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/src/app.js#L5877-L5952), [app.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/src/app.js#L4918-L5037), [esoteric-tarot-diagrams.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/src/engine/esoteric-tarot-diagrams.js#L226-L250)
- **Live Headless Chrome Verification:**
  - Scrub `u = 0.25`: Chronometer Clock shows **`40 BCE`**, Tarot Plate directly beneath shows **`394 CE · DRIFT −7.6°`** (434-year contradiction!).
  - Scrub `u = 0.55` (Beat 0 ends at `atFrac = 0.563`): Chronometer Clock shows **`1231 CE`**, Tarot Plate shows **`1047 CE · DRIFT −16.7°`** (never reaches `2026 CE` before snapping at Beat 1!).
  - `applyPrecessionEpochAtFrac` overwrites `activeDemo.lastSpec` without `tropicalWedges`.
- **Required Fix:** Pass beat-relative `localFrac` (spanning `0..1` across Beat 0's `0..0.563` window) into `applyPrecessionEpochAtFrac` AND `evaluateEngineFrame`, use the SAME `sweepT`/`currentYear`/`driftDeg` curve for Clock, 3D Sky, and Tarot Plate, and preserve `tropicalWedges` in `applyPrecessionEpochAtFrac`.

#### 7. `FLAG-E07` — Pronoun Switching Broken Across All 7 Chapters (`"other"` Mixes 2nd & 3rd Person; `"self"` Glitches)
- **Location:** [personal-guide-compiler.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/src/ui/personal-guide-compiler.js#L258-L288), [story-engine.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/src/engine/story-engine.js#L305-L315), [app.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/src/app.js#L8990)
- **Node Proof (150+ hits across Elena, Rowan, Kenji):**
  - `"other"` mode mixes `"Elena’s"` and `"your"`/`"you"` inside the same sentence across Ch I–VII:
    - Ch 1 S1: `"Hey Elena, welcome to Pathfindr! ... Because your Aries Sun ... Pathfindr maps Elena’s chart ... one of Elena’s gold birth spots ... to your birth Mercury"`
    - Ch 1 S2: `"Switch back to Elena’s birth chart: your birth Sun sits in Aries..."`, Beat 11 `"BACK TO YOUR SUN · Elena’s Aries Sun (8°)"` / badge `"YOUR SUN · 8° ARIES"`
    - Ch 1 S3 (Elena/Rowan): `"what makes Elena’s chart uniquely yours?"` / `"Look first at Elena’s Sun: your Aries Sun lands in House 7"`
    - Ch 1 S3 (Kenji Noon Chart): Uses `"your"`/`"you"` throughout and never references `Kenji’s`
    - Ch 2 S2: `"the live Moon races straight across Elena’s birth Aquarius Moon ... shifting your mood"`
    - Ch 3 S1–S5: `"locks into an exact 0-degree Conjunction with Elena’s birth Sun in Aries inside your House 7"`
    - Ch 4 S2: `"For Elena, that is the green light to take everything you refined during the pit stop..."`
    - Ch 6 S2: `"Air (3) & Fire (2) complete your 4-element mix"` + `"and Elena can read any sky effortlessly! And we're going to pick up how to use every live tool on your map"`
  - `"self"` mode:
    - `cusp_explainer` S1: `"Look at your real birth chart: Your Mars sits..."` (stray capital `Your` after colon)
    - Kenji Ch 1 S1: `"live Mars (Virgo) locks a 180-degree Opposition to your birth Mars (Pisces), activating action & drive with action & drive!"` (duplicate drive string when live body === natal body)
    - `app.js:8990`: `"Saved Elena’s personal guide to your account"` ignores `readingFor === "self"`.
- **Required Fix:** Introduce complete perspective token set (`subj`, `obj`, `poss`, `possPronoun`, `chartPoss`, `greeting`) for `"self"` vs `"other"` and eliminate all hardcoded `"your"`/`"yours"`/`"you"` references to the chart owner in `"other"` mode. Deduplicate `liveRole.drive === natalRole.drive` in `liveAlignSentence`.

#### 8. `FLAG-E08` — Ch VI Elements Narration Counts (12-Placement Tally) Contradict Listed Planets (10-Planet Filter)
- **Location:** [personal-guide-compiler.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/src/ui/personal-guide-compiler.js#L779-L808)
- **Node Proof:**
  - **Elena** Ch 6 S2: `"Air brings 3 placements (Moon in Aquarius and Saturn in Aquarius)"` — omits Rising in Libra.
  - **Rowan** Ch 6 S1: `"Fire adds 2 placements like Mars in Leo"` — omits MC in Leo.
  - **Maren** (`tally.Air = 1` from angle): Ch 6 S2 says `"while Air rounds out the wheel whenever live planets pass through Gemini, Libra, Aquarius"` (zero-placement copy!) while Magic Square shows `AIR 1`.
- **Required Fix:** Build `rankedElements` using `collectElementPlacements(natalChart, el, { timeUnknown: effectiveTimeUnknown })` so narration counts, listed placements, 3D sky, and Magic Square share one single source of truth.

#### 9. `FLAG-E09` — `app.js` Scrub/Seek & Playback Recovery Defects
- **Location:** [app.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/src/app.js#L4243), [app.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/src/app.js#L4917-L4923), [app.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/src/app.js#L6880-L6898), [app.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/src/app.js#L8082-L8253)
- **Defects Verified:**
  1. `prevBeat` self-reference on `beatIdx === 0` (`Math.max(0, 0 - 1) === 0`).
  2. Step-level `frac` passed as beat-level `localFrac`, causing Ch IV S2 Beat 1 (`Station Direct`) to enter at `frac ≈ 0.50` and skip `"STATION DIRECT · PAUSE"`.
  3. Retrograde Orrery scrub 3-way `u` formula clash (`seekGuidedStep` `0.357 + ...` -> `applyGuidedBeat` hardcoded `0.36` -> `tickGuidedTour` `0.20 + localOrrFrac * 0.58`).
  4. Dead `lesson.kind === "elements"` guard in `tickGuidedTour:8173` and `seekGuidedStep:8238`.
  5. Unreset `guidedState.lastAspectAngleDeg` leaking across chart/episode transitions.
- **Required Fix:** Compute beat-relative `localFrac` once and pass it consistently; set `prevBeat = guidedState.beatIdx > 0 ? step.beats[guidedState.beatIdx - 1] : null`; unify retrograde portal `u` computation; replace `lesson.kind === "elements"` with `curBeat?.stage?.mode === "elements"`; reset `guidedState.lastAspectAngleDeg = null` in `openGuidedTour`/`closeGuidedTour`.

---

### MEDIUM Defects

#### 10. `FLAG-E10` — `setGuidedReadingFor` Hardcodes Template Ternary (Breaks Arbitrary Modular Templates)
- **Location:** [app.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/src/app.js#L9323-L9333)
- **Evidence:** Toggling `"Self"` / `"Other"` checks `mode === "cusp_explainer" ? "cusp_explainer" : "intro_astrology_course"`, destroying any custom template registered via `registerEpisodeTemplate`.
- **Required Fix:** Store `templateId` on compiled episodes (or read `guidedState.activePersonalTour?.templateId || guidedState.activePersonalTour?.mode`) and validate against `listEpisodeTemplates()`.

#### 11. `FLAG-E11` — `cusp_explainer` Non-Cusp Fallback Hardcodes `neighborSign: "Aries"` & Kenji `"0 arcminutes"`
- **Location:** [story-engine.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/src/engine/story-engine.js#L287-L315), [celestial-rules.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/src/engine/celestial-rules.js#L191)
- **Node Proof:** `detectChartCusps` clamps `thresholdDeg` at `5.0°`, ignoring `15.0°`. When no placement is within `5°`, `story-engine.js` falls back to `neighborSign: "Aries"`, emitting `"Elena’s Sun is truly in Aries, not split in half, even while sitting right beside the Aries threshold"`. On Kenji (`Jupiter` `0°00'06"` Pisces), `distanceArcmin` rounds to `0` (`"just 0 arcminutes"`).
- **Required Fix:** Allow `detectChartCusps` to accept up to `15.0°` (or compute true nearest boundary & adjacent sign from `signIdx ± 1`), and render `< 1'` as `"less than one arcminute"` / exact arcseconds.

#### 12. `FLAG-E12` — Ch I Step 4 Aspect Hinge Snap-Back (`35° -> 12° -> 35°`) & Ch V Precession Magic Square False Sign-Spread
- **Location:** [personal-guide-compiler.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/src/ui/personal-guide-compiler.js#L1601-L1622), [story-verifier.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/src/engine/story-verifier.js#L120), [celestial-rules.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/src/engine/celestial-rules.js#L445)
- **Node Proof:** Ch I S4 Beat 3 (`angleDeg: 35`) -> Beat 4 (`fromAngleDeg: 12, angleDeg: 35`) snaps backward by 23° (`story-verifier.js:120` missed it via strict `>`). On Ch V Precession, `magicSquareSigns` spreads `["Aries", "Pisces"]` + Sun sign across the Natal Magic Square, lighting 7/10 unrelated natal planets on Kenji.
- **Required Fix:** Set Ch I S4 Beat 3 `angleDeg: 0` (locking gold arm at 12 o'clock) or Beat 4 `fromAngleDeg: 35 -> 60` so there is zero backward snap; tighten `story-verifier.js:120` to `>=`; restrict Ch V Precession Magic Square highlighting to ONLY `Sun` on S1 Beat 1 (`natalBodies: ["Sun"]`) and `[]` on general Aries/Pisces equinox beats.

#### 13. `FLAG-E13` — Elena Showcase Persona DST Offset Mismatch (`-04:00` EDT vs Historical `-05:00` EST)
- **Location:** [astrology.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/src/ephemeris/astrology.js#L79-L94), [app.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/src/app.js#L11900-L11906)
- **Node vs Live Chrome Proof:** `1992-03-28` in Brooklyn, NY preceded US DST (April 5, 1992). Node computes **10° Libra Rising / 0°42' Pisces Mars** (`-04:00`), whereas Browser computes **21° Libra Rising / 0°44' Pisces Mars** (`-05:00` EST via `America/New_York`).
- **Required Fix:** Correct `SHOWCASE_PERSONAS.elena` to `tzOffsetStr: "-05:00", tzLabel: "EST"` (or choose a post-April-5 1992 date if EDT is desired) so Node tests and Browser runtime agree to the arcminute.

---

## Verified Passing Invariants
- **Kenji Noon-Chart Honesty:** 0 fabricated Rising/MC/Houses across all 7 chapters, `cusp_explainer`, Magic Square (`Rising: Noon`, `MC: Noon`, 10-planet tally = `Fire 2, Earth 2, Air 4, Water 2`), and Tarot Plate (`houses_arcana` never emitted).
- **Zero PII Leakage:** 0 occurrences of `Kyle`, `Winchester`, or `1991-06-20` across all compiled outputs for Elena, Rowan, and Kenji × both templates × both pronoun modes; 0 raw birthdates in `narrationScript`.
- **Ch III Compiled Aspect Progression:** Monotonic `0° Conjunction -> 60° Sextile -> 90° Square -> 120° Trine -> 180° Opposition` in compiled step/beat definitions across Elena, Rowan, and Kenji.
- **Pure-Node Cross-Chart Isolation:** Compiling Elena -> Rowan -> Kenji -> Elena yields byte-identical Elena output with zero cross-chart string leakage.
- **Test Suite Status:** `ephemeris.test.mjs`, `layout.test.mjs`, `story-engine.test.mjs`, `personal-guide-pipeline.test.mjs`, and all other tests pass when run cleanly (`personal-guide-pipeline.test.mjs` can flake its `< 250ms` perf assertion only under heavy parallel CPU load).
