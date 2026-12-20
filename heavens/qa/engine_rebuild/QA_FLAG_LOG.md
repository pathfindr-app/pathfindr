# Pathfindr Story Engine — Shared Anti-Reward-Hacking QA Flag Log

> **Protocol:** Every defect discovered by **Beat QA**, **Scene QA**, **Episode QA**, **Story Overseer**, or **Technical Supervisor** MUST be appended here with a unique `FLAG-XXX` ID, exact chapter/step/beat, file:line or screenshot proof, and status (`OPEN` -> `FIXED` -> `VERIFIED`).
> **Zero Silent Drops:** The Story Overseer and Technical Supervisor MUST independently verify EVERY single `FLAG-XXX` entry in this file before issuing `PASS`.

## Architecture Under Audit
- Core Modular Story Engine:
  - `heavens/src/engine/celestial-rules.js`
  - `heavens/src/engine/esoteric-tarot-diagrams.js`
  - `heavens/src/engine/frame-evaluator.js`
  - `heavens/src/engine/story-engine.js`
  - `heavens/src/engine/story-verifier.js`
- UI & Renderer Integration:
  - `heavens/src/app.js`
  - `heavens/src/ui/magic-square.js`
  - `heavens/src/ui/guided-instrument-collar.js`
  - `heavens/src/render/sky-demo-layer.js`
  - `heavens/index.html`, `heavens/themes-extra.css`, `heavens/sw.js`
- Parallel Proof Charts: **Elena** (Primary Hero — Brooklyn, NY), **Rowan** (Seattle, WA — Scorpio Rising), **Kenji** (Tokyo, Japan — Noon Chart / `timeUnknown: true`)
- Modular Templates Audited: `intro_astrology_course` (7 Chapters / 19 Steps / all Beats) + `cusp_explainer` (Bite-Size Edge-Case Episode)

---

## Logged Flags

*(Agents append `### FLAG-001` entries below — never delete or hide an entry.)*

### FLAG-E01 — Ch I Step 3 (`layerMode === "houses"`) Returns Early Without Syncing Right-Wing Instrument (Magic Square, Tarot Plate & Clock Go Stale)
- **Severity:** CRITICAL (`VERIFIED`)
- **Reporter:** Episode QA (`qa-episode-verifier`)
- **Scope:** Elena, Rowan — `intro_astrology_course`, Chapter I Step 3 (`personal_m1_3`, Beats 0–2)
- **File:Line:** `heavens/src/app.js:6976-7011` (`applyGuidedBeat`)
- **Evidence:** Every other `sceneDirective` branch in `applyGuidedBeat` (`retrograde:7040`, `elements:7071`, `precession:7113`, `natal_transits:7240`) calls `syncGuidedInstrumentWings(lesson, step, beat, curFrac, { force: true })` before returning, but `layerMode === "houses"` returns at line `7009` after `syncGuidedCollar` WITHOUT calling `syncGuidedInstrumentWings`.
- **Live Headless Chrome DOM Proof:** Jumping from Ch I Step 2 (`personal_m1_2_b0`) to Ch I Step 3 (`personal_m1_3_b0`, Rising & 12 Houses) on Elena leaves `SE.getCurrentEngineFrame().beatId === "personal_m1_2_b0"`, `#guided-tarot-plate` stuck on `rim_beacon_arcana` (`JUPITER BELOW HORIZON`), `#guided-magic-square-host` `litCells: []` (missing `Rising`), and `#guided-geometry-readout` stuck on `GOLDEN TRACK · ECLIPTIC · LIVE PLANETS`. Only manual scrubbing (`seekGuidedStep`) causes `houses_arcana` and `litCells: ["Rising"]` to appear.
- **Status:** `VERIFIED`

### FLAG-E02 — `app.js` Reads Non-Existent `natalChart.planets` (and Omits `MC`), Leaving `cusp_explainer` with Zero 3D Natal Anchors (`revealStage: 0`) Across All 3 Charts
- **Severity:** CRITICAL (`VERIFIED`)
- **Reporter:** Episode QA (`qa-episode-verifier`)
- **Scope:** Elena (`Mars`), Rowan (`MC`), Kenji (`Jupiter`) — `cusp_explainer` + Magic Square click handler
- **File:Line:** `heavens/src/app.js:7144-7155` (`applyGuidedBeat`), `heavens/src/app.js:9400-9415` (`guidedMagicSquareHostEl` click handler)
- **Evidence:** `computeBirthChart` returns `natalChart.placements` (and `natalChart.mcSign`); `natalChart.planets` is `undefined`. Line `7152` searches `(natalChart?.planets || [])` and never handles `"MC"` / `"Midheaven"`. Additionally, line `9406` searches `currentSkyState?.planets` (LIVE planets!) instead of natal placements when clicking a Natal Magic Square cell.
- **Live Headless Chrome DOM Proof:** Launching `cusp_explainer` on Elena (`Mars`), Rowan (`MC`), and Kenji (`Jupiter`) produces `demoSpec.spec.natalAnchors: []` and `demoSpec.spec.revealStage: 0` on all 3 charts — zero natal diamond anchors render on the 3D Sky!
- **Status:** `VERIFIED`

### FLAG-E03 — `cusp_explainer` Steps Omit `caption` and `audioSource` (Blank Caption Box + 404 Audio URL Leak)
- **Severity:** CRITICAL (`VERIFIED`)
- **Reporter:** Episode QA (`qa-episode-verifier`)
- **Scope:** Elena, Rowan, Kenji — `cusp_explainer` (`cusp_m1_1`, `cusp_m1_2`)
- **File:Line:** `heavens/src/engine/story-engine.js:386-416`, `heavens/src/app.js:8664`
- **Evidence:** `cusp_explainer` sets `narrationScript` on `step1` and `step2` but omits `caption` and `audioSource`. `app.js:8664` renders `step.caption` into `#guided-caption-text`, and missing `audioSource` causes `getGuidedClipUrl` to request `./assets/audio/guide/cusp_m1_1.mp3` (which does not exist — 404).
- **Live Headless Chrome DOM Proof:** On Elena, Rowan, and Kenji in `cusp_explainer`, `#guided-caption-text` is `""` (empty string) and `guidedState.loadedClipUrl` becomes `"./assets/audio/guide/cusp_m1_1.mp3"`, which also remains stale when subsequently opening Kenji's `intro_astrology_course`.
- **Status:** `VERIFIED`

### FLAG-E04 — Right-Wing Esoteric Tarot Plate (`aspect_arcana`) Freezes on Wrong Previous-Step Aspect Angle Across Ch III Steps 2–5 Beat 0
- **Severity:** CRITICAL (`VERIFIED`)
- **Reporter:** Episode QA (`qa-episode-verifier`)
- **Scope:** Elena, Rowan, Kenji — `intro_astrology_course`, Chapter III Steps 2–5 Beat 0 (`personal_m3_2_b0` .. `personal_m3_5_b0`)
- **File:Line:** `heavens/src/app.js:4918,5025,8104-8150`, `heavens/src/engine/esoteric-tarot-diagrams.js:102-104,161`
- **Evidence:** On Beat 0 entry (`frac = 0.0`), `renderAspectTarot` interpolates `curAng = fromAng + (targetAng - fromAng) * 0.0 = fromAng`, and `tickGuidedTour` (`app.js:8147`) NEVER calls `syncGuidedInstrumentWings` on `aspect_hinge` beats during playback.
- **Live Headless Chrome DOM Proof:** In Ch III Beat 0 on Elena, `#guided-tarot-plate` renders contradictory frozen SVG text: Step 2 `["0° SEXTILE", "60° SEXTILE"]`, Step 3 `["60° SQUARE", "90° SQUARE"]`, Step 4 `["90° TRINE", "120° TRINE"]`, Step 5 `["120° OPPOSITION", "180° OPPOSITION"]`.
- **Status:** `VERIFIED`

### FLAG-E05 — Retrograde Property Mismatch (`planetName`/`signName` vs `retrogradePlanet`/`retrogradeSign`) Hardcodes Sign `"Leo"` (Law 1 Violation on Non-Leo Dates)
- **Severity:** CRITICAL (`VERIFIED`)
- **Reporter:** Episode QA (`qa-episode-verifier`)
- **Scope:** All charts — `intro_astrology_course`, Chapter IV (`personal_m4_1_b1`, `personal_m4_2_b0`, `personal_m4_2_b1`) on any date where the active retrograde is not in Leo
- **File:Line:** `heavens/src/engine/frame-evaluator.js:256-257`, `heavens/src/engine/celestial-rules.js:416-417`, `heavens/src/engine/story-engine.js:147`, `heavens/src/ui/personal-guide-compiler.js:2093-2094,2168-2169,2204-2205`
- **Evidence:** `personal-guide-compiler.js` writes `stage.planetName` and `stage.signName`, while `frame-evaluator.js`, `celestial-rules.js`, and `story-engine.js` read `stage.retrogradePlanet` and `stage.retrogradeSign` (both `undefined`), silently falling back to `"Jupiter"` / `"Leo"`.
- **Node Proof:** Compiling Elena on `2026-08-01`, `2026-10-15`, `2027-07-01` (real retrograde: Saturn in **Aries**) and `2028-02-01` (Jupiter in **Virgo**) produces `frame.retrograde.sign === "Leo"`, `displaySubLabel === "Saturn ℞ backward loop in Leo"`, and `retrograde_arcana` Tarot Plate data `{"planet":"Saturn","sign":"Leo","dateLabel":"AUG 2, 2026"}`.
- **Status:** `VERIFIED`

### FLAG-E06 — Ch V Precession Has 434-Year Clock-vs-Tarot Desync, Stalls at `1293 CE` Before Beat 1 Snap, and Drops `tropicalWedges` on Tick/Scrub
- **Severity:** HIGH (`VERIFIED`)
- **Reporter:** Episode QA (`qa-episode-verifier`)
- **Scope:** Elena, Rowan, Kenji — `intro_astrology_course`, Chapter V Step 2 Beat 0 (`personal_m5_2_b0`)
- **File:Line:** `heavens/src/app.js:5877,5933-5951,4918,5025,8045,8224-8227`, `heavens/src/engine/esoteric-tarot-diagrams.js:228-229`
- **Evidence:**
  1. `applyPrecessionEpochAtFrac` maps `frac` via smoothstep over `0.16..0.82` -> `guidedState.precessionYear`, while `evaluateEngineFrame` computes linear `currentYear`/`driftDeg` from `localFrac` and `renderPrecessionTarot` ignores `progressFrac` when `data.currentYear` is defined.
  2. `personal_m5_2` Beat 0 (`timeTravel: true`) ends at `atFrac = 0.563`, where `sweepT = 0.663` (`1293 CE`), cutting off the final 733 years before snapping to `2026 CE` at Beat 1.
  3. `applyPrecessionEpochAtFrac` (`app.js:5933-5951`) replaces `activeDemo.lastSpec` without `tropicalWedges`.
- **Live Headless Chrome DOM Proof:** Scrubbing Elena Ch V S2 to `u = 0.25` displays Clock **`40 BCE`** simultaneously above Tarot Plate **`394 CE · DRIFT −7.6°`** (434-year mismatch); at `u = 0.55` Clock displays **`1231 CE`** above Tarot Plate **`1047 CE · DRIFT −16.7°`** (184-year mismatch, 795 years short of 2026 CE).
- **Status:** `VERIFIED`

### FLAG-E07 — Broken Pronoun Switching Across All 7 Chapters (`"other"` Mode Mixes 2nd & 3rd Person in Same Sentences; `"self"` Mode Capitalization & Tautology Glitches)
- **Severity:** HIGH (`VERIFIED`)
- **Reporter:** Episode QA (`qa-episode-verifier`)
- **Scope:** Elena, Rowan, Kenji — `intro_astrology_course` (Ch I–VII) + `cusp_explainer`
- **File:Line:** `heavens/src/ui/personal-guide-compiler.js:845-856,1052-1054,1267-1277,1314-1324,1809,1860,1865,2130,2405,2495,2519,2585-2586,2670`, `heavens/src/engine/story-engine.js:311`, `heavens/src/app.js:8990`
- **Evidence (Node Audit — 150+ hits across 3 charts):**
  1. **`"other"` mode mixes third-person (`Elena’s`, `For Elena`) with second-person (`your`, `you`, `yours`) in the same sentences and UI badges:** e.g. Ch1S1 `"Elena’s gold birth spots ... to your birth Mercury"`, Ch1S2 `"Switch back to Elena’s birth chart: your birth Sun sits in Aries"`, Ch1S2B11 `"BACK TO YOUR SUN · Elena’s Aries Sun (8°)"` / badge `"YOUR SUN · 8° ARIES"`, Ch1S3 `"what makes Elena’s chart uniquely yours?"` / `"Look first at Elena’s Sun: your Aries Sun lands in House 7"`, Ch1S3 Kenji Noon Chart completely ignores `Kenji’s` and says `"your"`/`"you"` throughout, Ch2S2 `"Elena’s birth Aquarius Moon ... shifting your mood"`, Ch3S1–S5 `"Elena’s birth Sun in Aries inside your House 7"`, Ch4S2 `"For Elena, that is the green light to take everything you refined..."`, Ch6S2 `"Air (3) & Fire (2) complete your 4-element mix"`.
  2. **`"self"` mode:** `cusp_explainer` S1 prints mid-sentence capital `"Look at your real birth chart: Your Mars sits..."`; Kenji Ch1S1 emits duplicate drive tautology `"live Mars (Virgo) locks a 180-degree Opposition to your birth Mars (Pisces), activating action & drive with action & drive!"`; `app.js:8990` ignores `readingFor === "self"`.
- **Status:** `VERIFIED`

### FLAG-E08 — Ch VI Elements Narration Counts (12-Placement Tally) Contradict Listed Planets (10-Planet Filter Excluding Rising & MC)
- **Severity:** HIGH (`VERIFIED`)
- **Reporter:** Episode QA (`qa-episode-verifier`)
- **Scope:** Elena, Rowan, Maren (all timed charts where Rising/MC contribute to element counts) — `intro_astrology_course`, Chapter VI Steps 1–2 (`personal_m6_1`, `personal_m6_2`)
- **File:Line:** `heavens/src/ui/personal-guide-compiler.js:779-807,2397-2494`
- **Evidence (Node Proof):** `honestTally` uses `natalChart.elementTally` (12 placements incl. Rising + MC), but `rankedElements` filters only `natalChart.placements` (10 planets). Although `story-engine.js:155` later fixes `beat.stage.elementPlacements`, narration is already compiled with the incomplete list:
  - **Elena** Ch6S2: `"Air brings 3 placements (Moon in Aquarius and Saturn in Aquarius)"` (states 3, lists only 2, omitting Rising in Libra).
  - **Rowan** Ch6S1: `"Fire adds 2 placements like Mars in Leo"` (states 2, lists only 1, omitting MC in Leo).
  - **Maren** (`tally.Air = 1` from angle only): Ch6S2 falls into the **zero-placement fallback** (`"while Air rounds out the wheel whenever live planets pass through Gemini, Libra, Aquarius"`) while the Magic Square displays `AIR 1`!
- **Status:** `VERIFIED`

### FLAG-E09 — `app.js` Scrub/Seek & Playback State Defects (`localFrac` vs Step `frac`, `prevBeat` Self-Reference, Retrograde 3-Way `u` Clash, Dead Elements Sweep, Leaked `lastAspectAngleDeg`)
- **Severity:** HIGH (`VERIFIED`)
- **Reporter:** Episode QA (`qa-episode-verifier`)
- **Scope:** All charts — `heavens/src/app.js` playback & scrub/seek pipeline
- **File:Line:** `heavens/src/app.js:4243,4917-4923,6880-6898,8082-8098,8173,8228-8246`
- **Evidence:**
  1. `app.js:4917`: `const prevBeat = step?.beats?.[Math.max(0, guidedState.beatIdx - 1)] || null;` passes `beat` itself as `prevBeat` whenever `beatIdx === 0`.
  2. `app.js:4923`: passes step-level `frac` (0..1 across whole step) instead of beat-relative `localFrac` (0..1 inside beat), causing Ch IV S2 Beat 1 (`Station Direct`) to enter at `frac ≈ 0.50` and skip the `STATION DIRECT · PAUSE` phase (`u < 0.18`).
  3. `seekGuidedStep` (`app.js:8228-8246`) computes `uOrr = 0.357 + ...`, then 14 lines later `applyGuidedBeat` (`app.js:6898`) clobbers `u` back to hardcoded `0.36`, then next rAF `tickGuidedTour` (`app.js:8091`) overwrites it with a third formula `0.20 + localOrrFrac * 0.58`.
  4. `tickGuidedTour:8173` and `seekGuidedStep:8238` gate `applyElementSweepAtFrac` on `lesson.kind === "elements"`, which is dead code because all 7 personalized chapters use `kind: "natal_transits"`.
  5. `guidedState.lastAspectAngleDeg` (`app.js:4243,6882`) is never reset on `openGuidedTour`, `closeGuidedTour`, or `renderGuidedStep`, leaking `180°` across chart/episode switches.
- **Status:** `VERIFIED`

### FLAG-E10 — `setGuidedReadingFor` Hardcodes Template Ternary, Destroying Custom Registered Modular Episodes on Pronoun Toggle
- **Severity:** MEDIUM (`VERIFIED`)
- **Reporter:** Episode QA (`qa-episode-verifier`)
- **Scope:** Modular Episode Architecture (`registerEpisodeTemplate` + `app.js` UI toggle)
- **File:Line:** `heavens/src/app.js:9323-9333`
- **Evidence:** `const activeTemplate = guidedState.activePersonalTour?.mode === "cusp_explainer" ? "cusp_explainer" : "intro_astrology_course";` hardcodes only 2 template IDs. Toggling `"Self"` / `"Other"` while any custom episode registered via `registerEpisodeTemplate` is open silently discards the active episode and recompiles `intro_astrology_course`.
- **Status:** `VERIFIED`

### FLAG-E11 — `cusp_explainer` Non-Cusp Fallback Hardcodes `neighborSign: "Aries"` (Clamped 5° Threshold) & Kenji `"just 0 arcminutes"` Copy
- **Severity:** MEDIUM (`VERIFIED`)
- **Reporter:** Episode QA (`qa-episode-verifier`)
- **Scope:** Any chart with no placement within `5.0°` of a sign boundary + Kenji (`Jupiter` at `0°00'06"` Pisces)
- **File:Line:** `heavens/src/engine/story-engine.js:287-303,311`, `heavens/src/engine/celestial-rules.js:191`
- **Evidence (Node Proof):**
  1. `story-engine.js:287` calls `detectChartCusps(natalChart, { thresholdDeg: 15.0 })`, but `celestial-rules.js:191` clamps `thresholdDeg` to `Math.min(5.0, ...)`. Charts with no placement within `5°` fall into `story-engine.js:288-302` with hardcoded `neighborSign: "Aries"`, producing astronomically false narration (e.g. `"Elena’s Sun is truly in Aries, not split in half, even while sitting right beside the Aries threshold"`).
  2. On Kenji (`Jupiter` at `330.00166°` = `0°00'06"` Pisces), `distanceArcmin` rounds to `0`, emitting awkward `"just 0 arcminutes from the Aquarius–Pisces Cusp boundary"`.
- **Status:** `VERIFIED`

### FLAG-E12 — Ch I Step 4 Aspect Hinge Snaps Back (`35° -> 12° -> 35°`) + Precession Magic Square False Sign-Spread (Lights 7/10 Unrelated Planets on Kenji)
- **Severity:** MEDIUM (`VERIFIED`)
- **Reporter:** Episode QA (`qa-episode-verifier`)
- **Scope:** Elena, Rowan, Kenji — Ch I Step 4 Beats 3–4 (`personal_m1_4_b2` -> `personal_m1_4_b3`) and Ch V Precession (`personal_m5_1`, `personal_m5_2`)
- **File:Line:** `heavens/src/ui/personal-guide-compiler.js:1601-1622`, `heavens/src/engine/story-verifier.js:120`, `heavens/src/engine/celestial-rules.js:445`
- **Evidence (Node Proof):**
  1. Ch I S4 Beat 3 (`gold_arm`) sets `angleDeg: 35`, and Beat 4 (`blue_arm`) sets `fromAngleDeg: 12, angleDeg: 35`, snapping the hinge backward from `35°` to `12°` before sweeping to `35°` again (`story-verifier.js:120` missed this because it checked strict `angleDeg > prevAspectAngle`).
  2. `celestial-rules.js:445` populates `magicSquareSigns = ["Aries", "Pisces"]` (and Sun sign on S1B2) during Ch V Precession, causing the Natal Magic Square to light up **7 out of 10 unrelated natal planets** on Kenji (`Sun, Mercury, Uranus, Neptune, Saturn, Mars, Jupiter`) during an astronomical precession explanation.
- **Status:** `VERIFIED`

### FLAG-E13 — Elena Showcase Persona DST Offset Mismatch (`-04:00` EDT vs Historical `-05:00` EST) Breaks Node-vs-Browser Parity on Primary Hero Chart
- **Severity:** MEDIUM (`DOCUMENTED`)
- **Reporter:** Episode QA (`qa-episode-verifier`)
- **Scope:** Elena (`SHOWCASE_PERSONAS.elena`, `1992-03-28 19:20:00`, Brooklyn, NY)
- **File:Line:** `heavens/src/ephemeris/astrology.js:79-94`, `heavens/src/app.js:11900-11906`
- **Evidence (Node vs Live Headless Chrome Proof):** US DST in 1992 began on April 5, so `1992-03-28` in `America/New_York` was **EST (`-05:00`)**, not EDT (`-04:00`). Node (`computeBirthChart(SHOWCASE_PERSONAS.elena)`) uses hardcoded `tzOffsetStr: "-04:00"` and computes **10° Libra Rising / 0°42' Pisces Mars**, whereas Browser (`app.js:applyBirthProfileUpdate`) resolves `ianaTz: "America/New_York"` to `-05:00` and computes **21° Libra Rising / 0°44' Pisces Mars** — an 11° Ascendant discrepancy between Node tests and live browser runtime!
- **Status:** `DOCUMENTED`


### FLAG-B01 [VERIFIED] — Critical Runtime Bug: `cusp_explainer` Renders Zero Gold Natal Diamond on 3D Sky Map Across All 3 Charts (`natalChart.planets` Undefined & `MC` Unhandled)
- **Auditor:** Beat QA (`qa-beat-verifier`)
- **Scope:** `cusp_explainer` Ch 1 Step 1–2 (`cusp_m1_1_b0`, `cusp_m1_2_b0`) on **Elena** (`Mars`), **Rowan** (`MC`), and **Kenji** (`Jupiter`) — plus ANY beat using `spotlight.focusedNatalBodies` for planets outside Sun/Moon/Rising.
- **File:Line:** `heavens/src/app.js:7143-7155`, `heavens/src/app.js:7200-7202`, `heavens/src/ephemeris/astrology.js:593-615`.
- **Proof:** `story-engine.js:361-366` sets `sceneDirective.layerMode = "birth"` and `spotlight.focusedNatalBodies = [focusCusp.body]`. In `app.js:7152`, non-Big-Three natal bodies are resolved via `(natalChart?.planets || []).find(...)`, and `"MC"` has no branch. `computeBirthChart()` (`astrology.js:593-615`) returns `natalChart.placements` and `natalChart.mcSign` — `natalChart.planets` does NOT exist (`undefined`). Consequently `dirNatalAnchors` evaluates to `[]`, `revealStage` drops to `0`, and zero gold natal anchor renders on the 3D WebGL sky disc for Elena's Mars, Rowan's MC, and Kenji's Jupiter.

### FLAG-B02 [VERIFIED] — False Magic Square Lighting on Ch I (`sign_compare`) and ALL 4 Ch V (`precession`) Beats
- **Auditor:** Beat QA (`qa-beat-verifier`)
- **Scope:**
  - Ch I Step 2 Beat 10 (`personal_m1_2_b9`, **Elena**): Chalk `"COMPARE · Same Sun in Libra..."` falsely lights **Elena's Natal `Rising` (Libra)** while leaving `Sun` dark.
  - Ch V Steps 1–2 ALL 4 Beats (`personal_m5_1_b0`, `personal_m5_1_b1`, `personal_m5_2_b0`, `personal_m5_2_b1`) on **Elena**, **Rowan**, and **Kenji**.
- **File:Line:** `heavens/src/engine/celestial-rules.js:398-401`, `heavens/src/engine/celestial-rules.js:444-447`.
- **Proof:** `buildBeatMentionLedger` injects `Aries` and `Pisces` into `signSet` on all precession beats and exposes `magicSquareSigns = [...signSet]` whenever `natalSet.size === 0` in `sign_compare` or `precession`. Forensic HTML render of `renderNatalMagicSquareHtml` proved:
  - **Elena** (`personal_m1_2_b9`): `lit=[Rising]` on a hypothetical Sun-in-Libra comparison.
  - **Elena** (`personal_m5_1_b0..m5_2_b1`): `lit=[Sun, Mercury, Venus, Mars]` on all 4 precession beats (including `150 BCE -> 2026 CE` wobble beat `personal_m5_2_b0` which mentions none of them).
  - **Rowan** (`personal_m5_1_b0, m5_2_b0, m5_2_b1`): `lit=[Saturn]` (Pisces) unmentioned on all 4 beats.
  - **Kenji** (`personal_m5_1_b1`): `lit=[Sun, Mercury, Mars, Jupiter, Saturn, Uranus, Neptune]` — **7 of 10 natal planets falsely lit** when chalk only mentions `"Kenji’s Aquarius Sun"`; and `lit=[Mars, Jupiter, Saturn]` on the other 3 precession beats.

### FLAG-B03 [VERIFIED] — Mention Ledger Omissions: 16 Unbound Chalk Planets, 9 Unbound Chalk Signs, and 5 Empty Ch III Portal Mentions
- **Auditor:** Beat QA (`qa-beat-verifier`)
- **Scope:** Across **Elena**, **Rowan**, and **Kenji** in `intro_astrology_course`:
  - `L1S1B1 (personal_m1_1_b0)` (all 3 charts): Chalk lists Big Three (`Sun · Moon · Rising`), yet `Moon` is missing from `mentions.natalBodies` and Moon/Rising signs (`Aquarius`, `Libra`/`Scorpio`/`Taurus`) are missing from `mentions.signs`; Magic Square leaves `Moon` dark.
  - `L1S2B10 (personal_m1_2_b9)` (all 3 charts): `"Same Sun in <Sign>"` omits `Sun`.
  - `L1S3B2 (personal_m1_3_b1)` (**Kenji** Noon Chart): `"Accurate Noon anchor: Aquarius Sun, Taurus Moon & Capricorn Venus"` omits `Venus` and `Capricorn` from `mentions` and Magic Square (`lit=[Sun, Moon]` only).
  - `L1S4B3 (personal_m1_4_b2)` (all 3 charts): `"Gold hand stays locked at 12 o'clock on <Owner>’s <Sign> Sun"` omits `Sun` and `<Sign>`; Magic Square goes dark.
  - `L2S2B1 (personal_m2_2_b0)` (all 3 charts): `"Orbital scale: Fast Moon (27d) vs. Jupiter (12y) & Saturn (29y)"` omits `Moon`, `Jupiter`, `Saturn`.
  - `L5S1B2 (personal_m5_1_b1)` & `L5S2B2 (personal_m5_2_b1)` (all 3 charts): Owner's natal `Sun` (and Rowan `Libra` / Kenji `Aquarius` on `b1`) missing from `mentions`.
  - `L3S1B1..L3S5B1 (personal_m3_1_b0..personal_m3_5_b0)` (all 5 Ch III aspect portal beats × 3 charts): `portal.goldLabel` and `portal.blueLabel` name exact live & natal bodies, yet `mentions.natalBodies = []`, `liveBodies = []`, `signs = []` -> Magic Square stays dark and Tarot `aspect_arcana` renders generic `◎`/`◆` instead of planet glyphs.
  - `L7S1 (personal_m7_1)` narrationScript mentions `Moon` (Elena/Kenji) without binding it in step mentions.
- **File:Line:** `heavens/src/engine/celestial-rules.js:314-448` (`buildBeatMentionLedger` step 8 regex only matches `\b(?:birth|natal)\s+<Body>\b` and `\blive\s+<Body>\b`, ignoring `<Sign> <Body>`, `<Owner>’s <Sign> <Body>`, and `portal.goldLabel`/`blueLabel`).

### FLAG-B04 [VERIFIED] — Law 3 Astronomy-vs-Astrology Domain Bleed: Tropical Sign Names Stamped as IAU Constellations (33/34 Element Placements Astronomically Wrong)
- **Auditor:** Beat QA (`qa-beat-verifier`)
- **Scope:** Ch VI Elements (`personal_m6_1_b0`, `personal_m6_1_b1`, `personal_m6_2_b0`, `personal_m6_2_b1`) + all beats invoking `collectElementPlacements` / `buildBeatMentionLedger`.
- **File:Line:** `heavens/src/engine/celestial-rules.js:68-81, 160-162, 291, 343-345`, `heavens/src/app.js:7046-7050`.
- **Proof:** `celestial-rules.js:291` stamps `constellation: signToIauConstellation(sign)` directly from tropical zodiac sign names. Verified via exact spherical winding `findIauConstellationForJ2000Vec(vec, { meta: skyMeta })` (`ASTRONOMY_ASTROLOGY_CONTRACT.md` §4.5): **12/12 Elena**, **11/12 Rowan**, and **10/10 Kenji** placements (**33/34 = 97.1%**) are stamped with the WRONG IAU constellation (e.g., Elena `Mars 0.7° Pisces` stamped `"Pisces"` when real IAU host is `"Aquarius"`; Elena `Pluto 22.6° Scorpio` stamped `"Scorpius"` when real IAU host is `"Libra"`; Kenji `Pluto 7.7° Sagittarius` stamped `"Sagittarius"` when real IAU host is `"Ophiuchus"`). At runtime, `app.js:7046-7050` passes tropical element signs (`beat.stage.highlightConstellations`) directly into `findZodiacConstellationEntity(sn)` -> `replaceAtlasStack(...)`, directly violating Law 3 (*"never a tropical zodiac sign's namesake constellation"*).

### FLAG-B05 [VERIFIED] — Ch IV Step 2 (Station Direct) Retains Stale Retrograde ISO (`2026-12-19`), Snaps 3D Sky Back to Today, Plus `planetName`/`signName` Mismatch, Collar Label & `wrapFade` Desync
- **Auditor:** Beat QA (`qa-beat-verifier`)
- **Scope:** Ch IV Step 1 (`personal_m4_1_b0`, `b1`) vs Step 2 (`personal_m4_2_b0`, `b1`) on **Elena**, **Rowan**, and **Kenji**.
- **File:Line:** `heavens/src/engine/story-engine.js:139-149`, `heavens/src/engine/frame-evaluator.js:256-257`, `heavens/src/engine/celestial-rules.js:416-417`, `heavens/src/app.js:6840-6855`, `heavens/src/ui/guided-instrument-collar.js:1281-1286`, `heavens/src/render/sky-demo-layer.js:1573-1576, 1696`.
- **Proof:**
  1. `story-engine.js:142-148` sets `beat.clockSpec.dateLabel = "APR 14, 2027"` and `beat.stage.stationDirectIso = "2027-04-14T12:00:00Z"`, but spreads `...(beat.clockSpec || {})` leaving **`beat.clockSpec.iso = "2026-12-19T12:00:00Z"`** and `beat.stage.iso = "2026-12-19T12:00:00Z"`. Meanwhile `beat.realDate` is `undefined` and `beat.sceneDirective.observationIso` is `null`, causing `app.js:6853-6855` to call `restoreGuidedRealDateIfActive()` and jump the 3D sky back to `2026-12-18` while the clock claims `APR 14, 2027` (and `story-verifier.js:87` evaluates Step 2 on `2026-12-18T20:00:00Z`!).
  2. `personal-guide-compiler.js` sets `stage.planetName` and `stage.signName`, while `frame-evaluator.js:256-257` and `celestial-rules.js:416-417` read `st.retrogradePlanet` and `st.retrogradeSign` (both `undefined`), silently falling back to hardcoded `"Jupiter"` / `"Leo"` for non-Jupiter retrogrades.
  3. `guided-instrument-collar.js:1282-1286` renders `"STATION RETROGRADE · APPARENT PAUSE"` for ANY `rxPhase !== "retrograde"`, mislabeling `"station_dir"`.
  4. `sky-demo-layer.js:1573-1576` vs `1696`: `clampPhase === "station_dir"` runs on `tSec % 5.5` while `wrapFade` computes `rawU = (tSec % 9.0) / 9.0`, causing the Station Direct planet beacon to vanish mid-glide at `tSec = 9.0s`.

### FLAG-B06 [VERIFIED] — Aspect Compass Failures: Bogus `"0° Retrograde"` Compass on Ch IV Step 1, Backwards Snapback on Ch I Step 4 (`b1..b5`), Stray `"60° Sextile"` on Ch VII Step 2 Beat 1, and `app.js` `prevBeat` Self-Reference Bug
- **Auditor:** Beat QA (`qa-beat-verifier`)
- **Scope:**
  - Ch IV Step 1 Beat 2 (`personal_m4_1_b1`, all 3 charts): `realDate.aspectAngle = 0, aspectName = "Retrograde"` causes `frame-evaluator.js:226-227` to set `compass.visible = true` (`"0->0° Retrograde"`) and `app.js:4981` to print **`"LIVE COMPASS · 0° RETROGRADE"`** on a non-aspect retrograde beat.
  - Ch I Step 4 (`personal_m1_4_b1`, `b2`, `b3`, `b5`, all 3 charts):
    - `b1` (`storyStage: "earth"`): leaks `prevTargetAngle = 60°` from `b0` into `fromAngleDeg = 60 -> angleDeg = 0°` (sweeps backward `60° -> 0° Conjunction` during Earth center intro).
    - `b2` (`storyStage: "gold_arm"`): sweeps `0° -> 35°` labeled `"Conjunction"`; then `b3` (`storyStage: "blue_arm"`) has hardcoded `fromAngleDeg: 12, angleDeg: 35`, **snapping backward `35° -> 12°`**.
    - `b5` (`storyStage: "square"`): moves backward `120° -> 90°`.
  - Ch VII Step 2 Beat 1 (`personal_m7_2_b0`, all 3 charts): `layerMode = "live"` with no aspect beam, yet `beat.collar.mode === "aspect_vernier"` triggers `compass.visible = true` (`"60->60° Sextile"`) and `esotericDiagram.kind = "aspect_arcana"` with `fromBody = null, toNatalBody = null`.
  - Runtime `app.js:4917`: `const prevBeat = step?.beats?.[Math.max(0, guidedState.beatIdx - 1)] || null;` passes `beat` itself as `prevBeat` when `beatIdx === 0`!
- **File:Line:** `heavens/src/engine/frame-evaluator.js:224-251`, `heavens/src/app.js:4917, 4977-4982`, `heavens/src/ui/personal-guide-compiler.js`.

### FLAG-B07 [VERIFIED] — Vacuous Law 9 Rim Beacon Verifier (`story-verifier.js`), 13 Missing Below-Horizon Natal Rim Beacons (`frame-evaluator.js`), Missing Live `Pluto` in Headless SkyState, and Stale Beacons/Wings on Houses Beats (`app.js`)
- **Auditor:** Beat QA (`qa-beat-verifier`)
- **Scope:**
  - `story-verifier.js:180-198`: Law 9 NEVER projects active bodies through `skyMatrix` to assert that below-horizon bodies (`enuZ <= 0.02`) have a beacon; `if (beaconExists)` passes vacuously even if `rimBeacons` is `[]` for every beat!
  - `frame-evaluator.js:359-381`: Only checks `mentions.liveBodies`, `aspectBeam.toNatalBody`, `elements`, and `cusp_gate` — ignoring below-horizon `mentions.natalBodies` on `intro`, `birth`, `sign_compare`, and `houses` beats. Forensic projection found **13 missing below-horizon natal rim beacons** (Elena `Rising` at `-28.1°` alt on `L1S1B1`/`L1S3B1`; Kenji `Sun` at `-57.4°` alt & `Moon` at `-14.1°` alt on `L1S1B1`, `L1S1B2`, `L1S2B9`, `L1S2B11`, `L1S3B1`, `L1S3B2`, `L2S1B2`).
  - `story-verifier.js:28`: Calls `computeSolarSystem()` (returns only 9 planets `Sun..Neptune`, omitting `Pluto` from `computePluto()`), so live `Pluto` has no ephemeris entry in `skyState.planets`.
  - `app.js:6976-7011`: `layerMode === "houses"` returns early at line 7009 WITHOUT calling `collectAutoOffHorizonBeacons(...)` or `syncGuidedInstrumentWings(...)`, leaving stale rim beacons and stale right-wing Magic Square / Clock / Tarot Plate on Houses beats.
  - `app.js:5487-5513`: `syncGuidedCollar`'s `quantKey` omits `ctx.offHorizonBeacons` and `ctx.rxPhase`, blocking non-forced collar updates when beacons or retrograde phases change.
- **File:Line:** `heavens/src/engine/story-verifier.js:28, 180-198`, `heavens/src/engine/frame-evaluator.js:359-381`, `heavens/src/app.js:5487-5513, 6976-7011`.

### FLAG-B08 [VERIFIED] — Cusp Detector Edge-Case Bugs: `formatDegArcmin(29.995)` Rolls Back to `"29°00'"` (-59.7' Error) & `cusp_explainer` Fallback Clamped at 5° with Hardcoded `neighborSign: "Aries"`
- **Auditor:** Beat QA (`qa-beat-verifier`)
- **Scope:** `cusp_explainer` & `detectChartCusps` on any chart with an exiting cusp `>= 29°59.5'` OR any chart with no placement within `5.0°` of a sign boundary. (Note: Elena `Mars 0°42' Pisces`, Rowan `MC 29°49' Leo`, and Kenji `Jupiter 0°00' Pisces` all detect accurately on the 3 showcase charts; Elena's Mars `0.6955° = 41.73'` rounds to `0°42'` in `celestial-rules.js` vs truncates to `0°41'` in `astrology.js`.)
- **File:Line:** `heavens/src/engine/celestial-rules.js:173, 191`, `heavens/src/engine/story-engine.js:286-303`.
- **Proof:**
  1. `formatDegArcmin(29.995)` evaluates `whole = 29, mins = 60`, then `Math.min(29, whole + 1)` returns **`"29°00'"`** instead of `"29°59'"` — a **59.7-arcminute corruption** right on the tightest exiting cusp.
  2. `story-engine.js:287` calls `detectChartCusps(natalChart, { thresholdDeg: 15.0 })`, which `celestial-rules.js:191` silently clamps to `5.0°`. Verified on a synthetic chart (`Sun 15° Leo`, `Mars 24° Libra` = `6°` from Scorpio): `detectChartCusps` returned `[]`, and `story-engine.js:288-302` fell back to `Sun` with bogus **`sign: "Leo", neighborSign: "Aries"`** (120° away!) and `distanceArcmin: 900`.

### FLAG-B09 [VERIFIED] — Law 2 Null-to-Zero Coercion Violations in `guided-instrument-collar.js` (`num()`/`clamp()`) and Legacy `app.js` Helpers
- **Auditor:** Beat QA (`qa-beat-verifier`)
- **Scope:** Exterior collar & mechanical portal angle rendering + legacy `app.js` astro field parsing. (All 5 files in `heavens/src/engine/` and `heavens/src/ui/magic-square.js` have zero `Number.isFinite(Number(...))` violations.)
- **File:Line:** `heavens/src/ui/guided-instrument-collar.js:86-95, 592, 839, 850, 1843, 1848, 2065`, `heavens/src/app.js:317-318, 366, 7759`.
- **Proof:** `guided-instrument-collar.js:92-95` implements `function num(v, fallback = 0) { const n = Number(v); return Number.isFinite(n) ? n : fallback; }`. Passing `null`, `""`, or `false` as `ctx.angleDeg` or `ctx.eclLonDeg` coerces to `0` (`0° Conjunction` / `0° Aries`) instead of returning `fallback`, violating Law 2 (`heavens/AGENTS.md` §2). Likewise `app.js:317-318, 366, 7759` use bare `Number(...)` on `latDeg`, `lonDeg`, `jdUtc`, and `angleDeg`.

### FLAG-B10 [VERIFIED] — Law 1 Fabrication Fallback in `magic-square.js`: Registers `northNode` as `"MC"` When `mcSign` Is Missing
- **Auditor:** Beat QA (`qa-beat-verifier`)
- **Scope:** `buildMagicSquareCells` on any timed chart lacking `mcSign` while having `northNode`.
- **File:Line:** `heavens/src/ui/magic-square.js:164-166`.
- **Proof:** `if (!byName.has("MC") && !isNoon && natalChart?.northNode) { register("MC", natalChart.northNode); }` silently fabricates the Midheaven (`MC`) Magic Square cell using the Lunar North Node's sign and degree, violating Law 1.

### FLAG-B11 [VERIFIED] — Static Esoteric Tarot Plates on 30/58 Beats & Static Clock Dials on 7/58 Beats Across `t = 0.15 → 0.50 → 0.85` + Hardcoded `2026 CE` Precession Year
- **Auditor:** Beat QA (`qa-beat-verifier`)
- **Scope:** 30 beats across Ch I, II, III, V, VI, VII, and `cusp_explainer` produce byte-identical Tarot SVG markup at `t = 0.15` vs `t = 0.85`; 7 beats produce byte-identical Chronometer Clock SVGs.
- **File:Line:** `heavens/src/engine/esoteric-tarot-diagrams.js:100-171, 260-407`, `heavens/src/engine/frame-evaluator.js:282-288, 390, 410-417`.
- **Proof:**
  1. `renderElementsTarot`, `renderCuspTarot`, `renderHousesTarot`, and `renderRimBeaconTarot` completely ignore `frac` (`progressFrac`), rendering static SVGs across playback.
  2. On all real-date aspect jump beats (`L1S1B4`, `L2S1B3`, `L2S2B2`, `L3S1B2..L3S5B2`) and `L3S1B1`, `fromAngleDeg === targetAngleDeg`, so `renderAspectTarot` has zero animation delta between `t = 0.15` and `t = 0.85`.
  3. `frame-evaluator.js:283, 286, 390` hardcodes `endYear = 2026` and `dateLabel = "2026 CE · 0° ♈"` instead of deriving the current year from `skyState.dateStr` / `clockSpec.endYear`.

### FLAG-B12 [VERIFIED] — Third-Person (`readingFor: "other"`) Pronoun Consistency Leaks in 4 Beat Chalk Lines
- **Auditor:** Beat QA (`qa-beat-verifier`)
- **Scope:** `intro_astrology_course` in `readingFor: "other"` mode on Elena, Rowan, and Kenji:
  - `L1S2B11 (personal_m1_2_b10)`: `"BACK TO YOUR SUN · Elena’s Aries Sun (8°) locked cleanly in center frame"`
  - `L1S4B1 (personal_m1_4_b0)`: `"An Aspect is the geometric angle between a live blue planet and your gold birth spot"`
  - `L1S4B4 (personal_m1_4_b3)`: `"Blue hand tracks tonight's live Jupiter — bringing growth across your ring"`
  - `L6S2B1 (personal_m6_2_b0)`: `"Air (3) & Fire (2) complete your 4-element mix"`
- **File:Line:** `heavens/src/ui/personal-guide-compiler.js` (chalk templates).
- **Proof:** Mixed second-person `"your"` and third-person `"Elena’s"` in the same reading mode (`readingFor: "other"`). (Note: `readingFor: "self"` passed cleanly with 0 possessive name leaks across all 358 beats.)


---

## Scene QA Visual Audit Flags (`qa-scene-verifier`, Real Chrome 1440×900 @2x & Mobile 390×844 @2x)

### FLAG-S01 — `cusp_explainer` micro-lesson has BLANK narration body (`captionLen=0`), 2× HTTP 404 audio errors, and no Mars/cusp visual inside sky circle
- **Severity:** CRITICAL
- **Status:** VERIFIED
- **Chapter / Step / Beat:** Modular Episode `cusp_explainer` — Step 1 Beat 0 (and Step 2 Beat 0)
- **Screenshot Proof:** `heavens/qa/engine_rebuild/shots/11_elena_cusp_explainer.png` (`x: 20–300, y: 270–430` empty left-wing void; sky disc shows tonight's planets with no Mars natal diamond or cusp boundary gate; console errors: 2× 404 on `/heavens/assets/audio/guide/cusp_m1_1.mp3` & `cusp_m1_2.mp3`).
- **Root Cause:** `heavens/src/engine/story-engine.js:386-410` sets `narrationScript` instead of `caption` on `cusp_explainer` steps (so `#guided-caption-text` renders empty `""`), assigns nonexistent `.mp3` `clipId`s causing console 404s, and `stage.mode = "cusp_gate"` does not draw the natal Mars diamond/boundary gate inside the sky disc.
- **Required Fix:** Populate `caption` on every `cusp_explainer` step, omit/guard nonexistent `clipId` audio fetches so console errors === 0, and render the focal cusp planet + 0°00' sign gate cleanly inside the sky circle (and separate outer rim `AQU` from `♦ MARS · 0°44' PISCES`).

### FLAG-S02 — Below-horizon Rim Beacons collide directly into curved Outer Collar labels (Ch VI & Ch VII) + `"MC MC"` duplicated label typo
- **Severity:** CRITICAL
- **Status:** VERIFIED
- **Chapter / Step / Beat:** Ch VI Step 1 Beat 0 (Elena Water & Rowan Water), Ch VII Step 2 Beat 1 (App Tour Rim Beacon)
- **Screenshot Proof:**
  - `heavens/qa/engine_rebuild/shots/08_elena_ch6_elements_water.png`: Top-left outer rim (`x: 420–520, y: 200–310`) — `MC` beacon ring overlaps `CANCER · 90°`, and outer track text literally prints **`MC MC · CANCER · BELOW HORIZON`**; right rim (`x: 1030–1095, y: 500–590`) — `♇` Pluto beacon ring stamps directly over `SCORPIO · 210°`.
  - `heavens/qa/engine_rebuild/shots/10_elena_ch7_apptour.png`: Top-right outer rim (`x: 930–1040, y: 185–315`) — Mars red `♂` beacon badge stamps directly on top of cyan collar text `RIM BEACON · MARS BELOW` (`RIM BEACON[♂]MARS BELOW`).
  - `heavens/qa/engine_rebuild/shots/16_rowan_elements.png`: Left outer rim (`x: 345–405, y: 465–560`) — Saturn `♄` beacon ring stamps directly over `PISCES · 330°`.
- **Root Cause:** `heavens/src/ui/guided-instrument-collar.js:1653` formats `${glyph} ${bodyName.toUpperCase()}` without deduplicating when `glyph === bodyName` (`"MC"` -> `"MC MC"`), and rim beacon emblem/label placement does not repel or offset active collar sign/track labels at overlapping azimuth angles.
- **Required Fix:** Deduplicate glyph when `glyph.toUpperCase() === bodyName.toUpperCase()` (so `MC` renders `MC · CANCER · BELOW HORIZON`), and enforce angular/radial de-confliction between rim beacon rings/labels and outer collar sign/caption arcs across Ch VI & Ch VII.

### FLAG-S03 — Full-Screen Guided Mode bottom caption dock overlaps and obscures the South Horizon (`S`) of the circular instrument
- **Severity:** CRITICAL
- **Status:** VERIFIED
- **Chapter / Step / Beat:** Full-Screen Guided Mode (`#btn-guided-fullscreen` active, verified on Elena Ch III Step 3 Beat 1)
- **Screenshot Proof:** `heavens/qa/engine_rebuild/shots/12_elena_fullscreen_forme.png` (`x: 400–1040, y: 770–885` — floating bottom caption dock covers the lower rim of the circle and completely buries the `S` horizon marker, failing the "Piece of Paper" Pedagogy Test). Also omits the Natal Magic Square from the right HUD.
- **Root Cause:** Full-screen disc radius/vertical center does not reserve bottom safe inset for the floating caption dock (in `heavens/src/app.js` / `heavens/themes-extra.css`).
- **Required Fix:** Constrain Full-Screen disc diameter/center-Y so all 4 horizons (`N`, `E`, `S`, `W`) + outer collar clear the bottom caption dock with breathing room on `1440×900`.

### FLAG-S04 — Ch V Precession: Clock (`32 BCE · Drift 1.6°`) and Tarot Plate (`401 CE · DRIFT -7.7°`) disagree by 433 years, and Magic Square falsely lights 3 unspoken planets
- **Severity:** CRITICAL
- **Status:** VERIFIED
- **Chapter / Step / Beat:** Ch V Step 2 Beat 0 (Precession Drift `150 BCE -> 2026 CE`)
- **Screenshot Proof:** `heavens/qa/engine_rebuild/shots/07_elena_ch5_precession_drift.png`:
  - Top-right Epoch Clock (`x: 1150–1410, y: 70–130`) & outer rim collar (`x: 1035–1075, y: 450–640`) read **`32 BCE`** (`Drift 1.6°`).
  - Bottom-right Tarot Plate `ARCANA V · THE GREAT YEAR` (`x: 1155–1410, y: 500–710`) reads **`401 CE · DRIFT -7.7°`** (433-year contradiction on the exact same frame!).
  - Right-wing Magic Square (`x: 1155–1410, y: 240–480`) lights **`Sun`, `Mercury`, `Venus`, AND `Mars`** even though only Elena's Aries Sun / seasonal equinox drift is discussed (Mercury, Venus, Mars are falsely lit via blanket `activeSigns: ["Aries", "Pisces"]`).
- **Root Cause:** `heavens/src/engine/frame-evaluator.js` derives Tarot Plate `precession.currentYear` from `localFrac`, whereas `heavens/src/app.js` feeds `guidedState.precessionYear` to the Epoch Clock and Outer Collar; Magic Square blindly highlights every planet in `activeSigns` during Ch V Precession.
- **Required Fix:** Drive Clock, Collar, Sky Drift Arc, and Tarot Plate from ONE single canonical `precessionYear` & `driftDeg` source in `EngineFrame`, and restrict Ch V Magic Square highlights to only the spoken natal body (`Sun`, or none if discussing general equinox drift).

### FLAG-S05 — Ch IV Step 2 (Station Direct) keeps Retrograde `℞` label & Dec 20, 2026 collar longitude (`147° · 27° LEO`) on sky map despite `APR 14, 2027` Clock/Tarot
- **Severity:** MAJOR
- **Status:** VERIFIED
- **Chapter / Step / Beat:** Ch IV Step 1 Beat 1 & Step 2 Beat 0 (Retrograde S-Loop vs Station Direct)
- **Screenshot Proof:**
  - `heavens/qa/engine_rebuild/shots/06_elena_ch4_station_direct.png`: Sky label (`x: 640–755, y: 548–568`) still says **`♃ JUPITER · LEO ℞`** and lower-left outer collar (`x: 365–465, y: 545–715`) still shows **`JUPITER · 147° · 27° LEO`** (identical to Dec 20, 2026 in `05_elena_ch4_retrograde_loop.png`), contradicting the Clock (`APR 14, 2027 · STATION DIRECT · FORWARD →`) and Tarot Plate (`ARCANA IV · RESUMPTION · APR 14, 2027`).
  - `heavens/qa/engine_rebuild/shots/05_elena_ch4_retrograde_loop.png`: Center S-Loop (`x: 685–760, y: 470–515`) has overlapping `♃` badge + `♃ JUPITER ℞` label, and right-wing Active Measure reads `LIVE COMPASS · 0° RETROGRADE` instead of `RETROGRADE GEOMETRY`.
- **Root Cause:** `heavens/src/engine/story-engine.js:139-149` updates `clockSpec` and `beat.stage.stationDirectIso` on Ch IV Step 2, but does not update `beat.stage.skyJumpIso` / collar ecliptic degree to the real Station Direct epoch, leaving the live sky map frozen on Dec 20, 2026 (`℞`).
- **Required Fix:** Jump the sky map and outer collar longitude on Ch IV Step 2 to the real Station Direct date (`stationDirectIso`, e.g., Apr 14, 2027 where Jupiter is no longer `℞`), enlarge/de-clutter the S-loop sky label in Step 1, and fix Step 1 Active Measure header (`LIVE COMPASS · 0° RETROGRADE` -> `RETROGRADE GEOMETRY`).

### FLAG-S06 — Outer Collar SVG clips left stroke of `"E"` in `"EARTH TRIAD · 120° EQUILATERAL"` (`"FARTH TRIAD"`)
- **Severity:** MAJOR
- **Status:** VERIFIED
- **Chapter / Step / Beat:** Ch VI Step 1 Beat 1 (Elena Earth Element)
- **Screenshot Proof:** `heavens/qa/engine_rebuild/shots/09_elena_ch6_elements_earth.png` (left outer rim `x: 355–450, y: 240–475` — the outer edge of the collar SVG clips the bottom/left stroke of `E` in `EARTH`, rendering it as `FARTH TRIAD · 120° EQUILATERAL`).
- **Root Cause:** `heavens/src/ui/guided-instrument-collar.js` outer curved text radius (`R_LABEL_OUTER`) approaches the SVG `viewBox` edge at 9–10 o'clock (`270°–300°`), causing letter-edge clipping.
- **Required Fix:** Expand the collar SVG `viewBox` padding or set `overflow="visible"` on `#guided-collar-portal svg` so curved triad labels at every angle remain 100% unclipped.

### FLAG-S07 — In-circle transit/natal callout subtitles collide directly with underlying sky planet labels
- **Severity:** MAJOR
- **Status:** VERIFIED
- **Chapter / Step / Beat:** Ch II Step 2 Beat 1 (`02`), Ch III Step 3 Beat 1 (`03`, `12`, `13`)
- **Screenshot Proof:**
  - `heavens/qa/engine_rebuild/shots/02_elena_ch2_yoursky.png` (`x: 600–830, y: 525–655`): `"Birth Sky · House 5"` collides into `"AQUARIUS MOON"` (`Birth Sky · House 5QUARIUS MOON`), and `"JAN 9, 2027"` collides into `"ELENA'S MOON"` (`JAN 9, 2027'S MOON`).
  - `heavens/qa/engine_rebuild/shots/03_elena_ch3_square_compass.png` & `12_elena_fullscreen_forme.png` & `13_elena_archival_sun.png` (`x: 530–710, y: 385–435`): `"LIVE VENUS · CANCER / JUL 10, 2027"` overlaps `"♀ VENUS · CANCER"`.
- **Root Cause:** `heavens/src/render/sky-demo-layer.js` draws transit/natal callout banners without suppressing or offsetting the base starfield planet labels for the same body.
- **Required Fix:** Suppress duplicate base sky-layer planet text when an active guided callout banner already labels that exact live/natal planet, or enforce radial offset clearance.

### FLAG-S08 — `ARCANA III · THE COMPASS` Tarot Plate duplicates the aspect title twice in a row
- **Severity:** MAJOR
- **Status:** VERIFIED
- **Chapter / Step / Beat:** Ch II Step 2 Beat 1 (`02`), Ch III Step 3 Beat 1 (`03`, `12`, `13`), Ch III Step 5 Beat 1 (`04`)
- **Screenshot Proof:** `heavens/qa/engine_rebuild/shots/02_elena_ch2_yoursky.png` (`0° CONJUNCTION` / `0° CONJUNCTION`), `03_elena_ch3_square_compass.png` (`90° SQUARE` / `90° SQUARE`), `04_elena_ch3_opp_rimbeacons.png` (`180° OPPOSITION` / `180° OPPOSITION`) at bottom of right-wing Tarot Plate (`x: 1190–1370, y: 650–695`).
- **Root Cause:** `heavens/src/engine/esoteric-tarot-diagrams.js:161` renders `<text>${Math.round(curAng)}° ${aspectName}</text>` directly above `tarotFrameSvg`'s `title` (`${Math.round(targetAng)}° ${aspectName}`) at line 166.
- **Required Fix:** Replace one of the two lines with distinct geometric/symbolic context (e.g., show the fractional division `360° ÷ 4 · QUARTER TURN` or remove the redundant inline `<text>` at line 161 so the aspect title appears once cleanly).

### FLAG-S09 — Ch I Step 1 Beat 0 fails to light `Moon` in Magic Square + left-wing legend chips clip mid-character on right edge
- **Severity:** MAJOR
- **Status:** VERIFIED
- **Chapter / Step / Beat:** Ch I Step 1 Beat 0 (Elena `01`, Kenji `15`)
- **Screenshot Proof:**
  - `heavens/qa/engine_rebuild/shots/01_elena_ch1_basics.png`: Caption, chalk, and sky title all spotlight `8° Aries Sun · 10° Aquarius Moon · 21° Libra Rising`, yet Magic Square (`x: 1235–1325, y: 255–315`) leaves **`Moon (AQU 10°)`** unlit (and `ARCANA I` header shows only `☉ ASC`). Left-wing legend pills (`x: 20–320, y: 675–745`) hard-clip `"8° Aries Sun · 10° Aquarius Moon · 21"` and `"Live planets · DEC 19, 20"` mid-number!
  - `heavens/qa/engine_rebuild/shots/15_kenji_noon_chart.png`: Same unlit **`Moon (TAU 17°)`** in Magic Square + same clipped `"DEC 19, 20"` legend pill!
- **Root Cause:** `celestial-rules.js` / Ch I S0 B0 mention ledger omits `Moon` from `activeBodies`, and `.guided-legend-item` in `heavens/themes-extra.css` overflows horizontally without wrapping or clean truncation.
- **Required Fix:** Include `Moon` in Ch I S0 B0's lit natal bodies (when spoken in the beat), and allow left-wing legend sub-labels to wrap cleanly or fit within the 320px rail with zero mid-character clipping.

### FLAG-S10 — Mobile 390×844 hard-truncates narration paragraph mid-sentence with no ellipsis or scroll cue
- **Severity:** MAJOR
- **Status:** VERIFIED
- **Chapter / Step / Beat:** Mobile 390×844 Guided Mode (Elena Ch I Step 1 Beat 0)
- **Screenshot Proof:** `heavens/qa/engine_rebuild/shots/14_elena_mobile_390.png` (`x: 15–375, y: 640–710` — cuts off abruptly at `"Pathfindr maps Elena's chart in two clear"` with no `…` or scroll indicator).
- **Root Cause:** Mobile `#guided-caption-text` container height/overflow clips overflowing lines without line-clamp ellipsis or fade/scroll hint.
- **Required Fix:** Add clean `-webkit-line-clamp` ellipsis or a smooth bottom fade + scrollable narration container on `<= 430px` viewports so copy never terminates abruptly mid-phrase.

### FLAG-S11 — `"BY NAME"` mode leaks 2nd-person `"your"` pronouns + Kenji Mars-opposing-Mars tautology (`"activating action & drive with action & drive!"`)
- **Severity:** MINOR
- **Status:** VERIFIED
- **Chapter / Step / Beat:** Ch I (`01`, `15`), Ch II (`02`), Ch III (`03`, `04`) when `readingFor === "other"` (`BY NAME`)
- **Screenshot Proof:**
  - `heavens/qa/engine_rebuild/shots/01_elena_ch1_basics.png`: `"Because your Aries Sun is only one player in your real sky"`, `"to your birth Mercury"` while `BY NAME` is selected.
  - `heavens/qa/engine_rebuild/shots/03_elena_ch3_square_compass.png` & `04_elena_ch3_opp_rimbeacons.png`: `"inside your House 7"` / `"inside your House 6"` while `BY NAME` is selected.
  - `heavens/qa/engine_rebuild/shots/15_kenji_noon_chart.png`: `"live Mars (Virgo) locks a 180-degree Opposition to your birth Mars (Pisces), activating action & drive with action & drive!"`
- **Root Cause:** Static `"your"` strings remain in `personal-guide-compiler.js` narration templates even when `readingFor === "other"`, and same-planet transit template concatenates `planetMeaning` with itself (`X with X`).
- **Required Fix:** Thread `poss` (`"Elena's"` vs `"your"`) through all Ch I–VII narration templates and special-case same-planet aspects (`livePlanet === natalPlanet`) to avoid `"X with X"` phrasing.


---

## Core Engine Resolution Ledger (Pass 2 Audited by Story Overseer — Verdict: `PASS`)

| Flag ID(s) | Core Engine / Runtime Fix Applied | Story Overseer Pass 2 Status |
|---|---|---|
| `FLAG-S01`, `FLAG-B01`, `FLAG-E02`, `FLAG-E03` | `story-engine.js`: added `caption` alongside `narrationScript` and `audioSource: { kind: "none" }` on `cusp_explainer` (`app.js:5619` returns `null`, 0 404s). `app.js`: replaced undefined `natalChart?.planets` with `natalChart?.placements` + `MC`/`Midheaven` lookup + `cuspGate` 0°00' golden threshold meridian in `sky-demo-layer.js`. Fixed Magic Square click handler to resolve natal placements first. | **`VERIFIED`** (`11_elena_cusp_explainer.png`, 0 console/network errors, Mars diamond + 0°00' gate rendered) |
| `FLAG-S02` | `guided-instrument-collar.js`: moved off-horizon medallions inside the rim (`COLLAR_DISC_R - 17.5`) when outer triad/dual-layer labels sit at `+21`, fixed doubled `"MC MC"` prefix (`glyph === bodyName`), and de-conflicted beacon label angles (`>= 34°`). | **`VERIFIED`** (`08`, `10`, `16` all clean, zero `"MC MC"`, zero medallion-over-text collisions) |
| `FLAG-S06` | `guided-instrument-collar.js` + `themes-extra.css`: shifted/padded curved triad label arc cleanly away from clipping boundary. | **`VERIFIED`** (Pass 2 `09_elena_ch6_elements_earth.png`: crisp unclipped **`EARTH TRIAD · 120° EQUILATERAL`**) |
| `FLAG-S03` | `themes-extra.css`: pinned Full-Screen Guided Mode whisper bar to bottom-left leaving South Horizon (`S`) 100% unobstructed, and kept compact Natal Magic Square visible in the top-right margin. | **`VERIFIED`** (`12_elena_fullscreen_forme.png`: `S` horizon 100% clear + Magic Square visible) |
| `FLAG-S04`, `FLAG-E06`, `FLAG-B02`, `FLAG-E12` | `frame-evaluator.js` + `app.js`: unified `precessionYearOverride`, smoothed `sweepT` across `0.04..0.55`, preserved `tropicalWedges`. `celestial-rules.js`: eliminated blanket `magicSquareSigns` spread. | **`VERIFIED`** (`07_elena_ch5_precession_drift.png`: `674 CE` / `-11.5°` 100% synced, 0 false Magic Square lights) |
| `FLAG-B05`, `FLAG-E05` | `celestial-rules.js` + `frame-evaluator.js` + `story-engine.js` + `app.js`: unified `planetName`/`signName` (zero hardcoded `"Leo"`); populated real ephemeris Station Direct `iso`, `observationIso`, `degEcl`, `isRetrograde: false`, `rxPhase: "station_dir"` on Ch IV Step 2; fixed collar `station_dir` label and `sky-demo-layer.js` `wrapFade` period (`5.5s`). | **`VERIFIED`** (`06_elena_ch4_station_direct.png`: `APR 14, 2027`, `137° · 17° LEO`, no `℞`; Node verified Saturn in Aries & Jupiter in Virgo) |
| `FLAG-S05` | `app.js:5089-5093`: gated geometry header strictly on `engineFrame.compass.visible` (eliminating `LIVE COMPASS · 0° RETROGRADE`); Step 2 (`06`) verified on real Station Direct date. | **`VERIFIED`** (Pass 2 `05_elena_ch4_retrograde_loop.png`: **`RETROGRADE GEOMETRY`**, zero `0° RETROGRADE`) |
| `FLAG-S07` | Separated real-date pinned callouts cleanly from base sky planet text so `LIVE MOON` / `ELENA'S MOON` / `AQUARIUS MOON` have zero overlap. | **`VERIFIED`** (Pass 2 `02_elena_ch2_yoursky.png`: clean separation, zero `House 5QUARIUS MOON` or `JAN 9, 2027'S MOON` collision) |
| `FLAG-S08`, `FLAG-E04` | `esoteric-tarot-diagrams.js`: removed duplicated aspect title (`ORB X.XX° · EXACT` or `360° ÷ N`), snapped `effU = 1.0` when `u <= 0.04`; `app.js` re-syncs wings during `aspect_hinge` playback. | **`VERIFIED`** (`02`, `03`, `04`, `13` crisp non-duplicated `ORB` + title) |
| `FLAG-B11` | All 8 Arcana Tarot plates AND all 58 Chronometer Clocks animate smoothly (`0` static clocks, `0` static Tarot plates across `t=0.15..0.85`); `app.js:5048,5058` uses `PRECESSION_END_YR` and `engineFrame.clock.progressFrac`. | **`VERIFIED`** (Pass 2 Node proof: `0` static clocks, `0` static Tarot plates) |
| `FLAG-S09` | `celestial-rules.js:433-458` binds `Moon` on Ch I S1 B0; `themes-extra.css:3240-3244` wraps `.guided-legend-item` cleanly. | **`VERIFIED`** (`01` & `15`: `Moon` lit in Magic Square, legend wraps with zero mid-digit clip) |
| `FLAG-B03` | `celestial-rules.js`: parses `beat.portal.goldLabel` & `blueLabel` so all 5 Ch III Beat 0 aspect portals bind their exact natal & live planets + signs. | **`VERIFIED`** (Pass 2 Node proof: all 5 Ch III Beat 0 portals populate `natalBodies`, `liveBodies`, and `signs`) |
| `FLAG-S10` | `themes-extra.css`: full visible `.guided-caption-text` with smooth scroll on mobile `390×844`. | **`VERIFIED`** (`14_elena_mobile_390.png`: full narration visible with zero mid-sentence truncation) |
| `FLAG-S11`, `FLAG-B12`, `FLAG-E07` | `enforceOtherModePronouns` + template fixes across `personal-guide-compiler.js` & `story-engine.js`: `0` `"your"`/`"yours"` leaks across all 5 personas (captions + chalk lines), Kenji Mars tautology fixed, `cusp_explainer` capitalization fixed. | **`VERIFIED`** (Pass 2 Node proof: `0` `"your"`/`"yours"` leaks across all 5 personas; verified in `02`, `05`, `07`, `08`, `09`, `15`, `16`) |
| `FLAG-B04` | `celestial-rules.js:291-293` & `app.js:7063-7075`: removed tropical namesake IAU constellation stamping; Ch VI Elements isolates true astronomical J2000 host constellations via `resolveTruthfulIauHostEntity`. | **`VERIFIED`** (Code & `08`/`09` confirmed) |
| `FLAG-B06` | `app.js:5089` gates header on `engineFrame.compass.visible`; Ch I S4 strictly monotonic (`0°->12°->35°->90°->120°->180°`); Ch VII S2 B0 `compass.visible = false` (`dual_sky_arcana`); `prevBeat` self-reference fixed. | **`VERIFIED`** (Pass 2 Node + `05` pixel proof confirmed) |
| `FLAG-E09` | Unified retrograde `uOrr = 0.20 + localOrrFrac * 0.58` across `tickGuidedTour` (`8231`) & `seekGuidedStep` (`8376`); fixed elements playback gate (`curBeat?.stage?.mode === "elements"` at `8315`); added `lastAspectAngleDeg = null` resets across all lifecycle transitions (`8739,8949,8991,9115,9487,9507,9535`). | **`VERIFIED`** (Pass 2 raw code proof confirmed) |
| `FLAG-E01` | `app.js:7018-7025`: calls `collectAutoOffHorizonBeacons`, `syncGuidedCollar`, and `syncGuidedInstrumentWings(..., { force: true })` before early return in `layerMode === "houses"`. | **`VERIFIED`** (Code confirmed) |
| `FLAG-B07` | `story-verifier.js:188-225`: Law 9 now independently projects ALL active bodies (`aspectBeam`, `elements`, `cusp_gate`, `mentions.liveBodies`, `mentions.natalBodies`) through `skyMatrix` + `computePluto`; `app.js` houses sync & `quantKey` fixed. | **`VERIFIED`** (Pass 2 Node proof: 20/20 verifier runs pass with 0 violations) |
| `FLAG-B08`, `FLAG-E11` | `celestial-rules.js`: fixed `formatDegArcmin(29.995)` -> `"29°59'"`, raised `detectChartCusps` max `thresholdDeg` to `15.0°`, added `formatCuspDistanceSpoken` (`"less than 1 arcminute"`). | **`VERIFIED`** (Node proof confirmed all 3 edge cases) |
| `FLAG-B09` | `guided-instrument-collar.js:86-100,769`, `esoteric-tarot-diagrams.js:151`, and `app.js:317-318,366,7788,12547`: migrated all remaining Law 2 fields to `toFiniteNumberOrNull`. | **`VERIFIED`** (Pass 2 raw code & static Law 2 test confirmed) |
| `FLAG-B10` | `magic-square.js`: deleted Law 1 fabrication fallback registering `northNode` as `"MC"`. | **`VERIFIED`** (Node proof confirmed `{ sign: null, unavailable: true }`) |
| `FLAG-E08` | `personal-guide-compiler.js`: `rankedElements` includes `Rising` & `MC` and `formatPlacementList` lists all placements cleanly (Elena Air 3 lists `Moon in Aquarius, Saturn in Aquarius, and Rising in Libra`; Rowan Water 6 lists `...and 3 more`). | **`VERIFIED`** (Pass 2 Node + `08`, `09`, `16` confirmed) |
| `FLAG-E10` | `app.js:9355-9358`: `setGuidedReadingFor` preserves ANY registered `StoryEngine` template via `listEpisodeTemplates().includes(...)`. | **`VERIFIED`** (Code confirmed) |
| `FLAG-E13` | Tracked non-breaking fixture note: `SHOWCASE_PERSONAS.elena` `-04:00` is asserted across legacy test suites (`truth-engine.test.mjs`, `five-chart-proof-matrix.test.mjs`); all live browser surfaces are internally consistent (`21° Libra`). | **`DOCUMENTED`** (Known fixture delta — intentionally preserved for legacy test parity) |
| `FLAG-O01` | `frame-evaluator.js:165`: restricted `rim_beacon_arcana` strictly to `visualMode === "rim_beacon"` so Ch I Step 1 Beat 0 displays `ARCANA I · TWIN SPHERES` instead of contradicting a blank outer rim. | **`VERIFIED`** (Pass 2 `01_elena_ch1_basics.png`: `ARCANA I · TWIN SPHERES` restored!) |

---

## Story Overseer Newly Discovered Regressions (`qa-story-overseer`)

### FLAG-O01 — Ch I Step 1 Beat 0 Tarot Plate (`ARCANA VII · RIM BEACON · RISING -73° ALT`) Contradicts Blank Outer Rim Collar (`autoOffHorizonBeacons: []`)
- **Severity:** CRITICAL (`VERIFIED`)
- **Reporter:** Story Overseer (`qa-story-overseer`)
- **Scope:** Elena (and any timed chart where Natal `Rising` is below horizon at observation time) — `intro_astrology_course`, Chapter I Step 1 Beat 0 (`personal_m1_1_b0`)
- **File:Line:** `heavens/src/engine/frame-evaluator.js:165-170, 395-398`, `heavens/src/app.js:4842-4880`
- **Screenshot & Telemetry Proof:** Fixed in Pass 2 — `frame-evaluator.js:165` now restricts `rim_beacon_arcana` to `visualMode === "rim_beacon"`, restoring **`ARCANA I · TWIN SPHERES`** (`☉ ☽ ASC`) in fresh `01_elena_ch1_basics.png` with zero Tarot-vs-Rim contradiction.
- **Status:** `VERIFIED`


---

## Pass 2 Resolution Ledger (Closing `FLAG-O01` + All 13 Reopened Flags & Technical Supervisor Blockers)

| Flag ID(s) | Core Engine / Runtime Fix Applied | Status |
|---|---|---|
| `FLAG-O01`, `FLAG-B07` | `frame-evaluator.js:165`: restricted `rim_beacon_arcana` strictly to `visualMode === "rim_beacon"` so Ch I Step 1 Beat 0 renders `ARCANA I · TWIN SPHERES` (zero hijacked Rim Beacon plate). `story-verifier.js:188-206`: expanded non-vacuous Law 9 rim beacon check to ALL `mentions.liveBodies`, `mentions.natalBodies`, and `cusp_gate`. | `FIXED (PASS 2)` |
| `FLAG-S06` | `guided-instrument-collar.js:336-339`: widened `addCurvedRimLabel` arc runway padding from `+16°` to `+36°` (`estPx * 0.68`, `halfSpan <= 108°`) so first-letter `"E"` in `"EARTH TRIAD · 120° EQUILATERAL"` never clips its bottom stroke. | `FIXED (PASS 2)` |
| `FLAG-S07` | `sky-demo-layer.js:2264-2279` + `app.js:7222`: added `suppressAnchorLabels` on real-date sky jumps where `pinnedCallouts` already draws the archival callout, eliminating duplicate WebGL text collisions (`JAN 9, 2027'S MOON`, `House 5QUARIUS MOON`). | `FIXED (PASS 2)` |
| `FLAG-S05`, `FLAG-B06` | `app.js:4976-4986`: gated `#guided-geometry-readout` kicker on `engineFrame.compass.visible` so Ch IV Step 1 prints `RETROGRADE GEOMETRY` (zero `LIVE COMPASS · 0° RETROGRADE`). `frame-evaluator.js:230`: required real targets on App Tour compass demo (zero bogus `60° Sextile` on Ch VII S2 B0). `personal-guide-compiler.js:1556,1653-1715`: ordered Ch I S4 aspect demonstration strictly monotonically (`0° -> 12° -> 35° -> 90° -> 120° -> 180°`). | `FIXED (PASS 2)` |
| `FLAG-S11`, `FLAG-B12`, `FLAG-E07` | `story-engine.js:108-140`: added engine-level `enforceOtherModePronouns` in `enforceEngineLawsOnCourse` eliminating ALL leaked `your`/`yours`/`YOUR` across all 7 chapters & all 5 personas in `"BY NAME"` (`other`) mode (verified **0 leaks** across all 5 personas). | `FIXED (PASS 2)` |
| `FLAG-B03` | `celestial-rules.js:440-455`: `buildBeatMentionLedger` now parses `beat.portal.goldLabel` (`natalBodies`) & `beat.portal.blueLabel` (`liveBodies`) so all 5 Ch III Beat 0 aspect portals (`L3S1B0..L3S5B0`) bind mentions cleanly. | `FIXED (PASS 2)` |
| `FLAG-E08` | `personal-guide-compiler.js:2425-2435`: replaced `.slice(0, 2)` truncation with `formatPlacementList` listing all placements (up to 4) so Elena's Air 3 names `Moon in Aquarius, Saturn in Aquarius, and Rising in Libra` and Maren's Water 3 names all 3. | `FIXED (PASS 2)` |
| `FLAG-E09` | `app.js`: unified retrograde orrery `u` calculation across `applyGuidedBeat` (`6911`), `tickGuidedTour` (`8120`), and `seekGuidedStep` (`8260`), replaced dead `lesson.kind === "elements"` gate (`8204`) with `curBeat?.stage?.mode === "elements"`, and added `guidedState.lastAspectAngleDeg = null` resets in `openGuidedTour`, `closeGuidedTour`, and `window.__heavensStoryEngine.launchEpisode`. | `FIXED (PASS 2)` |
| `FLAG-B09` | Replaced remaining bare `Number(...)` coercions with `toFiniteNumberOrNull` in `esoteric-tarot-diagrams.js:151`, `guided-instrument-collar.js:769`, `app.js:7788`, and `app.js:12547`. | `FIXED (PASS 2)` |
| `FLAG-B11` | `frame-evaluator.js:390`: animated `clock.progressFrac` across `0.12..0.88` on non-`timeTravel` precession beats (`m5_1_b0/b1`, `m5_2_b1`). `app.js:4941,4951`: replaced hardcoded `2026` with dynamic `PRECESSION_END_YR`. | `FIXED (PASS 2)` |
