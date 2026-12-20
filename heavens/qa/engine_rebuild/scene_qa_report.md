# Map of the Heavens — Scene-Level Visual QA Report (`qa-scene-verifier`)

- **Audit Date:** 2026-12-19
- **Target URL:** `http://127.0.0.1:8792/heavens/?skipIntro=1&play=0&onboarding=0`
- **Browser / Viewports:** Real Google Chrome (`channel: "chrome"` via Playwright) — Desktop `1440×900` (`deviceScaleFactor: 2`) & Mobile `390×844` (`deviceScaleFactor: 2`)
- **Capture Script:** [`capture_all_chapters.mjs`](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/qa/engine_rebuild/capture_all_chapters.mjs)
- **Telemetry Dump:** [`capture_telemetry.json`](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/qa/engine_rebuild/shots/capture_telemetry.json)
- **Shared Flag Log:** [`QA_FLAG_LOG.md`](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/qa/engine_rebuild/QA_FLAG_LOG.md)
- **Total Screenshots Inspected Pixel-by-Pixel:** **16 / 16** (100% visually inspected via `read_file`)
- **Runtime / Console Errors:** `pageErrors = 0`, **`consoleErrors = 2`** (404 on `/heavens/assets/audio/guide/cusp_m1_1.mp3` and `cusp_m1_2.mp3` triggered by `cusp_explainer`)

## Final Verdict: **VETO**

The visual craft of the Esoteric Tarot Plates, Natal Magic Square, Archival Sun Light Paper parity, and unclipped desktop/mobile circular Pathfindr instrument is genuinely gallery-grade. However, **11 verified visual/pedagogical defects (`FLAG-S01` through `FLAG-S11`, including 4 CRITICAL blockers)** were caught in real Chrome screenshots and MUST be fixed and re-verified before release.

---

## Scene-by-Scene Inspection Matrix (All 16 Captures)

| # | Screenshot | Chart / Scene | Piece of Paper Pedagogy Test | Esoteric Tarot Aesthetic Test | Logged Flags |
|---|---|---|---|---|---|
| 01 | [`01_elena_ch1_basics.png`](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/qa/engine_rebuild/shots/01_elena_ch1_basics.png) | Elena · Ch I S1 B0 (Birth Sky) | **FAIL** — Unclipped circle & N/E/S/W PASS, but `Moon (AQU 10°)` is NOT lit in Magic Square despite being spoken & titled | **FAIL** — Tarot Plate & Magic Square look gorgeous, but left-wing legend pills clip mid-number (`…21`, `…DEC 19, 20`) | `FLAG-S09`, `FLAG-S11` |
| 02 | [`02_elena_ch2_yoursky.png`](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/qa/engine_rebuild/shots/02_elena_ch2_yoursky.png) | Elena · Ch II S2 B1 (Jan 9, 2027 Moon Return) | **FAIL** — Circle, Moon lighting & Clock PASS, but sky callouts collide with planet labels (`House 5QUARIUS MOON`, `JAN 9, 2027'S MOON`) | **FAIL** — `ARCANA III · THE COMPASS` prints `0° CONJUNCTION` twice stacked | `FLAG-S07`, `FLAG-S08`, `FLAG-S11` |
| 03 | [`03_elena_ch3_square_compass.png`](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/qa/engine_rebuild/shots/03_elena_ch3_square_compass.png) | Elena · Ch III S3 B1 (90° Square Venus □ Sun) | **PARTIAL** — 90° Brass Compass, Clock, and exact Magic Square (`Sun` ONLY — zero false Mercury/Venus!) PASS; `LIVE VENUS · CANCER` overlaps `♀ VENUS · CANCER` | **FAIL** — `ARCANA III` prints `90° SQUARE` twice stacked | `FLAG-S07`, `FLAG-S08`, `FLAG-S11` |
| 04 | [`04_elena_ch3_opp_rimbeacons.png`](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/qa/engine_rebuild/shots/04_elena_ch3_opp_rimbeacons.png) | Elena · Ch III S5 B1 (180° Opp Jupiter ☍ Venus) | **PASS** — Dual emissive planet-colored rim beacons (`♃` & `♀`) clean, exact Magic Square (`Venus` ONLY — zero false Mars!), 180° beam & Clock crisp | **FAIL** — `ARCANA III` prints `180° OPPOSITION` twice stacked | `FLAG-S08`, `FLAG-S11` |
| 05 | [`05_elena_ch4_retrograde_loop.png`](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/qa/engine_rebuild/shots/05_elena_ch4_retrograde_loop.png) | Elena · Ch IV S1 B1 (Retrograde S-Loop) | **PARTIAL** — Clock (`DEC 20, 2026`) & `ARCANA IV · THE LOOP` PASS; center S-Loop is cramped (`♃` badge collides with `♃ JUPITER ℞`) & header says `LIVE COMPASS · 0° RETROGRADE` | **PARTIAL** — Tarot Plate is museum-grade, center sky loop label overlaps | `FLAG-S05` |
| 06 | [`06_elena_ch4_station_direct.png`](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/qa/engine_rebuild/shots/06_elena_ch4_station_direct.png) | Elena · Ch IV S2 B0 (Station Direct) | **FAIL** — Clock (`APR 14, 2027`) & `ARCANA IV · RESUMPTION` & zodiac-only veil PASS, **but sky map still shows `♃ JUPITER · LEO ℞` and collar still shows Dec 20, 2026 `147° · 27° LEO`!** | **PASS** — Right-wing Tarot Plate & collar engraving look crisp | `FLAG-S05` |
| 07 | [`07_elena_ch5_precession_drift.png`](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/qa/engine_rebuild/shots/07_elena_ch5_precession_drift.png) | Elena · Ch V S2 B0 (Precession 150 BCE → 2026 CE) | **FAIL** — Unclipped top nav & circle PASS, **but Clock (`32 BCE · Drift 1.6°`) and Tarot Plate (`401 CE · DRIFT -7.7°`) disagree by 433 years**, and Magic Square falsely lights `Mercury`, `Venus`, `Mars`! | **PARTIAL** — Great Year Tarot Plate looks great visually but contradicts Clock | `FLAG-S04` |
| 08 | [`08_elena_ch6_elements_water.png`](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/qa/engine_rebuild/shots/08_elena_ch6_elements_water.png) | Elena · Ch VI S1 B0 (Water Element — 4 placements) | **FAIL** — Magic Square lights ALL 4 Water cells (`Venus`, `Mars`, `Pluto`, `MC`) & Tarot Plate shows all 4 glyphs cleanly, **but rim beacons collide straight into `CANCER · 90°` & `SCORPIO · 210°` and print `"MC MC"`!** | **FAIL** — Severe outer-rim ring/text collisions + `"MC MC"` typo | `FLAG-S02` |
| 09 | [`09_elena_ch6_elements_earth.png`](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/qa/engine_rebuild/shots/09_elena_ch6_elements_earth.png) | Elena · Ch VI S1 B1 (Earth Element — 3 placements) | **PASS** — ALL 3 Earth cells glowing (`Jupiter`, `Uranus`, `Neptune`), Tarot Plate shows all 3 glyphs, unclipped circle | **FAIL** — Left SVG rim clips `"E"` in `"EARTH TRIAD"` so it reads `"FARTH TRIAD"` | `FLAG-S06` |
| 10 | [`10_elena_ch7_apptour.png`](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/qa/engine_rebuild/shots/10_elena_ch7_apptour.png) | Elena · Ch VII S2 B1 (App Tour · Mars Rim Beacon) | **FAIL** — `ARCANA VII · RIM BEACON` (`MARS · -11° ALT`) is awesome, **but red `♂` rim beacon badge stamps directly over cyan collar text (`RIM BEACON[♂]MARS BELOW`)!** | **FAIL** — Overlapping rim text & emblem on top-right outer rim | `FLAG-S02` |
| 11 | [`11_elena_cusp_explainer.png`](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/qa/engine_rebuild/shots/11_elena_cusp_explainer.png) | Elena · `cusp_explainer` (Mars 0°44' Pisces) | **FAIL** — Left-wing narration body text is **COMPLETELY BLANK (`0` chars)**, no Mars/cusp visual inside sky circle, + **2× 404 audio console errors**! (`ARCANA VIII`, Clock, Magic Square Mars highlight PASS) | **PARTIAL** — `ARCANA VIII · THE THRESHOLD` is gorgeous, but left wing has a giant blank void and `AQU` crowds `MARS · 0°44' PISCES` | `FLAG-S01` |
| 12 | [`12_elena_fullscreen_forme.png`](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/qa/engine_rebuild/shots/12_elena_fullscreen_forme.png) | Elena · Full-Screen Guided + "For Me" Mode | **FAIL** — `"For Me"` (`YOUR SUN · ARIES`) works, **but bottom caption bar overlaps and buries the South Horizon (`S`) of the circle**, and Magic Square is hidden! | **FAIL** — Bottom dock clips circle rim; `90° SQUARE` duplicated in Tarot Plate | `FLAG-S03`, `FLAG-S07`, `FLAG-S08` |
| 13 | [`13_elena_archival_sun.png`](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/qa/engine_rebuild/shots/13_elena_archival_sun.png) | Elena · `ARCHIVAL_SUN` Light Paper Parity | **PASS on Light Paper Parity** — Tarot Plate, Magic Square, Clock, Collar, Brass Compass, and Left Wing ALL match warm parchment/ink palette seamlessly! (Carries shared Ch III label/title bugs) | **PASS on Palette** (shared `FLAG-S07` & `FLAG-S08` apply) | `FLAG-S07`, `FLAG-S08` |
| 14 | [`14_elena_mobile_390.png`](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/qa/engine_rebuild/shots/14_elena_mobile_390.png) | Elena · Mobile `390×844` @2x | **FAIL** — `EXIT ×` is cleanly unclipped and circular instrument with N/E/S/W horizons is crisp & unclipped, **but narration copy hard-truncates mid-sentence (`"…in two clear"`) with no ellipsis or scroll cue** | **PARTIAL** — Clean mobile layout, abrupt clipped text edge | `FLAG-S10` |
| 15 | [`15_kenji_noon_chart.png`](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/qa/engine_rebuild/shots/15_kenji_noon_chart.png) | Kenji · Noon Chart (`timeUnknown: true`) | **PARTIAL** — Honest **`ASC NOON`** and **`MC NOON`** in Magic Square & `Noon` in sky title PASS 100%! Carries Ch I unlit `Moon` + clipped legend chip + Mars-opposing-Mars copy tautology (`"activating action & drive with action & drive!"`) | **PARTIAL** — Legend pill clips `"DEC 19, 20"` | `FLAG-S09`, `FLAG-S11` |
| 16 | [`16_rowan_elements.png`](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/qa/engine_rebuild/shots/16_rowan_elements.png) | Rowan · Ch VI S1 B0 (Water Element — 6 placements) | **PARTIAL** — Cross-chart generalization PASSES (ALL 6 Water cells lit in Magic Square + all 6 glyphs in `ARCANA VI`), **but left rim `♄` Saturn beacon collides directly into `PISCES · 330°`** | **FAIL** — Outer rim `♄` badge stamps over `PISCES` text | `FLAG-S02` |

---

## Verified Wins (Do NOT Regress During Fixes)
1. **Unclipped Circular Instrument (Desktop Standard & Mobile 390×844):** `apertureZoom === 1.0` across all 16 captures; all 4 horizons (`N`, `E`, `S`, `W`) are unclipped everywhere *except* Full-Screen Guided Mode (`FLAG-S03`).
2. **Mobile `390×844` Top Bar:** `EXIT ×` sits comfortably inside the viewport (`right <= 390`), completely unclipped.
3. **`ARCHIVAL_SUN` Light Paper Parity (`13_elena_archival_sun.png`):** 100% cohesive parchment & copperplate ink styling across Sky Plate, Collar, Clock, Magic Square, Brass Compass, and Esoteric Tarot Plate.
4. **Ch III Exact Magic Square Mention Separation (`03`, `04`):**
   - Ch III Step 3 (90° Square Live Venus □ Birth Sun): ONLY `Sun` is lit — Natal Mercury & Natal Venus are NOT falsely lit!
   - Ch III Step 5 (180° Opposition Live Jupiter ☍ Birth Venus): ONLY `Venus` is lit — ZERO false Mars lighting, and BOTH automatic planet-colored emissive rim beacons (`♃` amber & `♀` gold) render cleanly!
5. **Ch VI Complete Element Counts & Cross-Chart Generalization (`08`, `09`, `16`):**
   - Elena Water: ALL 4 cells lit (`Venus`, `Mars`, `Pluto`, `MC`).
   - Elena Earth: ALL 3 cells lit (`Jupiter`, `Uranus`, `Neptune`).
   - Rowan Water: ALL 6 cells lit (`ASC`, `Mercury`, `Venus`, `Jupiter`, `Saturn`, `Pluto`).
6. **Kenji Honest Noon Chart (`15_kenji_noon_chart.png`):** Both `ASC` and `MC` cells cleanly show `NOON` with zero hallucinated Rising/MC signs or houses.
7. **Esoteric Tarot Plates (`ARCANA I` through `ARCANA VIII`):** Museum-grade copperplate vector engraving aesthetic — zero clinical/sciencey boxes anywhere.

---

## Summary of Open Flags (`QA_FLAG_LOG.md`)
- **CRITICAL (4):** `FLAG-S01`, `FLAG-S02`, `FLAG-S03`, `FLAG-S04`
- **MAJOR (6):** `FLAG-S05`, `FLAG-S06`, `FLAG-S07`, `FLAG-S08`, `FLAG-S09`, `FLAG-S10`
- **MINOR (1):** `FLAG-S11`
