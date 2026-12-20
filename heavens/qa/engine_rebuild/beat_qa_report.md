# Beat-Level QA Audit Report — Modular Story Engine (`heavens/src/engine/`)

- **Auditor:** Beat QA Agent (`qa-beat-verifier`)
- **Verdict:** **`VETO`** — **12 concrete defects (`FLAG-B01` through `FLAG-B12`)** logged to [`QA_FLAG_LOG.md`](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/qa/engine_rebuild/QA_FLAG_LOG.md)
- **Scope Audited:**
  - **Templates:** `intro_astrology_course` (7 Chapters / 19 Steps: 58 beats on Elena & Rowan, 57 beats on Kenji Noon Chart) + `cusp_explainer` (1 Chapter / 2 Steps: 2 beats on all 3 charts)
  - **Parallel Proof Charts:** **Elena** (Brooklyn, NY — `1992-03-28`, `timeUnknown: false`), **Rowan** (Seattle, WA — Scorpio Rising, `timeUnknown: false`), **Kenji** (Tokyo, Japan — Noon Chart, `timeUnknown: true`)
  - **Pronoun Modes:** `"other"` AND `"self"`
  - **Playback Timestamps:** `t = 0.15`, `t = 0.50`, `t = 0.85` per beat (`358` total beat evaluations × `3` timestamps = `1,074` frame evaluations)
  - **Code Modules Audited:**
    - `heavens/src/engine/celestial-rules.js`
    - `heavens/src/engine/esoteric-tarot-diagrams.js`
    - `heavens/src/engine/frame-evaluator.js`
    - `heavens/src/engine/story-engine.js`
    - `heavens/src/engine/story-verifier.js`
    - `heavens/src/app.js`
    - `heavens/src/ui/magic-square.js`
    - `heavens/src/ui/guided-instrument-collar.js`
    - `heavens/src/render/sky-demo-layer.js`

---

## Executive Verdict Matrix

| Audit Criterion | Status | Evidence Summary | Logged Flags |
| --- | --- | --- | --- |
| **Camera Lock (`zoom === 1.0`)** | **PASS** *(minor manual-retrigger caveat)* | 358/358 beats locked to `beat.camera.zoom === 1.0`, `sceneDirective.camera.zoom === 1.0`, `engineFrame.camera.zoom === 1.0`. *(Note: `app.js:6222, 6302` still runs `retriggerZoomPulse` on manual legend/diagram click.)* | — |
| **Chalk & Narration Mention Binding** | **FAIL** | **16** unbound chalk planets, **9** unbound chalk signs, **5** empty Ch III portal beats, plus `L7S1` narration omission. | `FLAG-B03` |
| **Zero False Magic Square Lighting** | **FAIL** | Clean on live aspect-beam beats, **BUT FAILS** on Ch I `sign_compare` (`personal_m1_2_b9` falsely lights Elena `Rising`) and **ALL 4 Ch V Precession beats** (falsely lights 4 planets on Elena, `Saturn` on Rowan, and **7/10 planets** on Kenji!). | `FLAG-B02` |
| **Aspect Compass & Zero Snapback** | **FAIL** | Ch III `S1..S5` monotonic (`0→60→90→120→180`) with compass visible, **BUT FAILS** on Ch IV `personal_m4_1_b1` (`"0° Retrograde"` bogus compass), Ch I `S4` (`b1` `60→0`, `b2→b3` snapback `35→12`, `b5` `120→90`), Ch VII `S2B1` stray `60° Sextile`, and `app.js:4917` `prevBeat` self-reference at `beatIdx === 0`. | `FLAG-B06` |
| **Ch IV Retrograde Loop vs Station Direct** | **FAIL** | `evaluateEngineFrame` distinguishes dates (`DEC 19, 2026` vs `APR 14, 2027`), curves (`0.354..0.606` vs `0.708..0.932`), and phases, **BUT FAILS** at compiled/runtime level: stale `clockSpec.iso = 2026-12-19`, missing `observationIso`/`realDate` snaps 3D sky back to `2026-12-18`, `retrogradePlanet`/`retrogradeSign` mismatch, collar prints `"STATION RETROGRADE"` on `station_dir`, `sky-demo-layer` `wrapFade` desync. | `FLAG-B05` |
| **Ch VI Elements Count & Magic Square Sync** | **PARTIAL / LAW 3 FAIL** | **100% count & Magic Square cell parity** across all 4 elements × 3 charts (Elena `2/3/3/4` incl. MC; Rowan `2/2/2/6` incl. MC & Rising; Kenji `2/2/4/2` with 0 fake angles). **FAILS Law 3** by stamping namesake IAU constellations (`33/34` wrong!) and highlighting them via `app.js:7046-7050`. | `FLAG-B04` |
| **Automatic Below-Horizon Rim Beacons** | **FAIL** | `story-verifier.js:180-198` Law 9 is **vacuous** (never checks if below-horizon bodies got a beacon!). `frame-evaluator.js` missed **13** below-horizon natal bodies across Elena & Kenji; `story-verifier.js` omits `Pluto`; `app.js` `houses` branch skips `collectAutoOffHorizonBeacons` & `syncGuidedInstrumentWings`; `syncGuidedCollar` `quantKey` omits `offHorizonBeacons` & `rxPhase`. | `FLAG-B07` |
| **`cusp_explainer` Accuracy & Runtime** | **FAIL** | **Detection PASS on Elena (`Mars 0°42' Pisces`), Rowan (`MC 29°49' Leo`), Kenji (`Jupiter 0°00' Pisces`, 0 fake angles)** — **BUT CRITICAL RUNTIME FAIL in `app.js:7143-7155`** (`natalChart.planets` undefined & `MC` unhandled -> **zero gold diamond on 3D sky map** for all 3 charts!), plus `formatDegArcmin(29.995) === "29°00'"` (-59.7' bug) & 5° fallback clamp with hardcoded `neighborSign: "Aries"`. | `FLAG-B01`, `FLAG-B08` |
| **Tarot Plate & Clock Animation (`0.15→0.85`)** | **FAIL** | **30/58** beats have byte-identical static Tarot SVGs across `t = 0.15..0.85`; **7/58** beats have static clock dials; `2026 CE` hardcoded in `frame-evaluator.js:283, 286, 390`. | `FLAG-B11` |
| **Pronoun Personalization (`other` / `self`)** | **PARTIAL** | `readingFor: "self"` passed cleanly (0 possessive name leaks across 358 beats). `readingFor: "other"` leaked `"your"` in 4 chalk lines (`L1S2B11`, `L1S4B1`, `L1S4B4`, `L6S2B1`). | `FLAG-B12` |
| **Strict Laws 1–4 Compliance** | **FAIL** | Zero `Number.isFinite(Number(...))` in `heavens/src/engine/*` & `magic-square.js`. **FAILS Law 1** (`magic-square.js:164-166` registers `northNode` as `"MC"`), **Law 2** (`guided-instrument-collar.js:92-95` `num(null)===0` + legacy `app.js:317,318,366,7759`), and **Law 3** (`celestial-rules.js:291` + `app.js:7046-7050` tropical-to-IAU bleed). | `FLAG-B04`, `FLAG-B09`, `FLAG-B10` |

---

## Detailed Verification Proofs

### 1. Ch VI Elements Parity Table (Elena, Rowan, Kenji)

All 12 `(Chart × Element)` combinations achieved exact 4-way count parity between `natalChart.elementTally`, `collectElementPlacements`, Magic Square header pill `<strong>N</strong>`, and lit `.msq-cell.is-lit` cells:

| Chart | Element | `elementTally` | `collectElementPlacements` | Magic Square Pill | Magic Square Lit Cells | Law 3 Real IAU Mismatches |
| --- | --- | :---: | --- | :---: | --- | :---: |
| **Elena** | Fire | 2 | 2 (`Sun`, `Mercury`) | 2 | 2 (`Sun`, `Mercury`) | 2/2 (`Sun` Pisces, `Mercury` Pisces) |
| **Elena** | Earth | 3 | 3 (`Jupiter`, `Uranus`, `Neptune`) | 3 | 3 (`Jupiter`, `Uranus`, `Neptune`) | 3/3 (`Jupiter` Leo, `Uranus`/`Neptune` Sagittarius) |
| **Elena** | Air | 3 | 3 (`Moon`, `Saturn`, `Rising`) | 3 | 3 (`Moon`, `Rising`, `Saturn`) | 3/3 (`Moon`/`Saturn` Capricornus, `Rising` Virgo) |
| **Elena** | Water | 4 | 4 (`Venus`, `Mars`, `Pluto`, `MC`) | 4 | 4 (`Venus`, `Mars`, `Pluto`, `MC`) | 4/4 (`Venus`/`Mars` Aquarius, `Pluto` Libra, `MC` Gemini) |
| **Rowan** | Fire | 2 | 2 (`Mars`, `MC`) | 2 | 2 (`Mars`, `MC`) | 1/2 (`Mars` Cancer; `MC` Leo matches) |
| **Rowan** | Earth | 2 | 2 (`Uranus`, `Neptune`) | 2 | 2 (`Uranus`, `Neptune`) | 2/2 (`Uranus`/`Neptune` Sagittarius) |
| **Rowan** | Air | 2 | 2 (`Sun`, `Moon`) | 2 | 2 (`Sun`, `Moon`) | 2/2 (`Sun` Virgo, `Moon` Capricornus) |
| **Rowan** | Water | 6 | 6 (`Mercury`, `Venus`, `Jupiter`, `Saturn`, `Pluto`, `Rising`) | 6 | 6 (`Rising`, `Mercury`, `Venus`, `Jupiter`, `Saturn`, `Pluto`) | 6/6 (`Mercury` Virgo, `Saturn` Aquarius, 4× Libra) |
| **Kenji** *(Noon)* | Fire | 2 | 2 (`Saturn`, `Pluto`) | 2 | 2 (`Saturn`, `Pluto`) | 2/2 (`Saturn` Pisces, `Pluto` **Ophiuchus**) |
| **Kenji** *(Noon)* | Earth | 2 | 2 (`Moon`, `Venus`) | 2 | 2 (`Moon`, `Venus`) | 2/2 (`Moon` Aries, `Venus` Sagittarius) |
| **Kenji** *(Noon)* | Air | 4 | 4 (`Sun`, `Mercury`, `Uranus`, `Neptune`) | 4 | 4 (`Sun`, `Mercury`, `Uranus`, `Neptune`) | 4/4 (all 4 in Capricornus) |
| **Kenji** *(Noon)* | Water | 2 | 2 (`Mars`, `Jupiter`) | 2 | 2 (`Mars`, `Jupiter`) | 2/2 (`Mars`/`Jupiter` Aquarius) |

### 2. `cusp_explainer` Arcminute & Runtime Audit (Elena, Rowan, Kenji)

| Chart | Closest Cusp Detected | Raw λ (deg) | Raw `degInSign` | Exact Arcmin to Gate | `formatDegArcmin` | `astrology.js` `degFormatted` | `isAngle` | Runtime 3D Sky Anchor (`app.js:7143-7155`) |
| --- | --- | :---: | :---: | :---: | :---: | :---: | :---: | --- |
| **Elena** | `Mars` entering `Pisces` (vs `Aquarius`) | `330.6955°` | `0.6955°` | `41.73'` → `42'` | `0°42'` | `0°41'` *(floor)* | `false` | **BROKEN (`[]`)** — `natalChart.planets` undefined (`FLAG-B01`) |
| **Rowan** | `MC` exiting `Leo` (vs `Virgo`) | `149.8177°` | `29.8177°` | `10.94'` → `11'` | `29°49'` | `29°49'` | `true` | **BROKEN (`[]`)** — `MC` not handled (`FLAG-B01`) |
| **Kenji** *(Noon)* | `Jupiter` entering `Pisces` (vs `Aquarius`) *(+ `Neptune 0°13' Aquarius`)* | `330.0017°` | `0.0017°` | `0.10'` → `0'` | `0°00'` | `0°00'` | `false` *(0 fake angles)* | **BROKEN (`[]`)** — `natalChart.planets` undefined (`FLAG-B01`) |

Edge-case verification (`FLAG-B08`):
- `formatDegArcmin(29.995)` → **`"29°00'"`** (59.7-arcminute wrap bug at `celestial-rules.js:173`).
- Synthetic chart (`Sun 15° Leo`, `Mars 24° Libra` = 6° from Scorpio): `detectChartCusps(chart, { thresholdDeg: 15.0 })` clamped to `5.0°` (`celestial-rules.js:191`) → returned `[]` → `story-engine.js:288-302` fell back to **`Sun 15°00' Leo, neighborSign: "Aries"`** (120° away!).

### 3. Ch IV Step 1 (Retrograde Loop) vs Step 2 (Station Direct) Diff

| Property | Ch IV Step 1 Beat 2 (`personal_m4_1_b1`) | Ch IV Step 2 Beat 2 (`personal_m4_2_b1`) | Status |
| --- | --- | --- | --- |
| `clock.dateLabel` (`evaluateEngineFrame`) | `DEC 19, 2026` | `APR 14, 2027` | PASS |
| `retrograde.progress` (`t=0.15 / 0.50 / 0.85`) | `0.354 / 0.480 / 0.606` | `0.708 / 0.820 / 0.932` | PASS |
| `retrograde.phase` (`t=0.15 / 0.50 / 0.85`) | `retrograde / retrograde / retrograde` | `station_dir / forward_out / forward_out` | PASS |
| `beat.clockSpec.iso` | `2026-12-19T12:00:00Z` | **`2026-12-19T12:00:00Z` (STALE!)** | **FAIL (`FLAG-B05`)** |
| `beat.realDate.iso` / `observationIso` | `2026-12-19T12:00:00Z` | **`null` (3D sky resets to `2026-12-18`!)** | **FAIL (`FLAG-B05`)** |
| `compass.visible` | **`true` (`"0->0° Retrograde"`!)** | `false` | **FAIL (`FLAG-B06`)** |
| `stage.retrogradePlanet` / `retrogradeSign` | `undefined` (only `planetName`/`signName` set) | `undefined` (only `planetName`/`signName` set) | **FAIL (`FLAG-B05`)** |
| Exterior Collar Portal Label (`rxPhase="station_dir"`) | `"RETROGRADE · APPARENT WESTWARD S-LOOP ◂"` | **`"STATION RETROGRADE · APPARENT PAUSE"`** | **FAIL (`FLAG-B05`)** |

---

## Full 7-Chapter + `cusp_explainer` Beat-by-Beat Coverage Table

Baseline hero column shows **Elena (`other`)**, with **Rowan** and **Kenji (Noon)** divergences noted inline. All 358 chart×template×mode beat evaluations were audited at `t = 0.15, 0.50, 0.85`.

### Chapter I — Core Foundations (4 Steps · 25 Beats on Elena/Rowan, 24 Beats on Kenji)

| Step/Beat | Beat ID | Visual Mode | Zoom | Mentions (`natal` / `live` / `signs`) | Magic Square Lit | Compass | Rim Beacons (Elena) | Tarot Plate | Clock | Verdict / Flags |
| --- | --- | --- | :---: | --- | --- | --- | --- | --- | --- | --- |
| S1B1 | `personal_m1_1_b0` | `intro` | 1.0 | `[Sun,Rising]` / `[]` / `[Aries]` | `[Sun,Rising]` | off | `[]` *(Rising -28° missed!)* | `dual_sky_arcana` | `live:2026-12-18` | **FAIL** (`FLAG-B03` Moon & signs unbound; `FLAG-B07` Elena Rising & Kenji Sun beacon missing) |
| S1B2 | `personal_m1_1_b1` | `birth` | 1.0 | `[Sun,Moon]` / `[]` / `[Aries,Aquarius]` | `[Sun,Moon]` | off | `[]` | `dual_sky_arcana` | `birth:1992-03-28` | **FAIL** (`FLAG-B07` Kenji Sun/Moon below horizon; `FLAG-B11` static clock) |
| S1B3 | `personal_m1_1_b2` | `live` | 1.0 | `[]` / `[Sun..Jupiter]` / `[]` | `[]` | off | `live:Jup,Mars,Ven` | `rim_beacon_arcana` | `live:2026-12-18` | **FAIL** (`FLAG-B11` static Tarot SVG) |
| S1B4 | `personal_m1_1_b3` | `aspect_compass` | 1.0 | `[Mercury]` / `[Pluto]` / `[Aquarius,Aries]` | `[Mercury]` | `60→60° Sextile` | `[]` | `aspect_arcana` | `live:2026-12-18` | **FAIL** (`FLAG-B11` static Tarot SVG; `FLAG-B07` Pluto absent from `computeSolarSystem`) |
| S2B1 | `personal_m1_2_b0` | `ecliptic` | 1.0 | `[]` / `[Sun..Jupiter]` / `[]` | `[]` | off | `live:Jup,Mars,Ven` | `rim_beacon_arcana` | `live:2026-12-18` | **FAIL** (`FLAG-B11` static Tarot SVG) |
| S2B2 | `personal_m1_2_b1` | `live` | 1.0 | `[]` / `[Sun]` / `[Sagittarius]` | `[]` | off | `[]` | `dual_sky_arcana` | `live:2026-12-18` | PASS |
| S2B3 | `personal_m1_2_b2` | `live` | 1.0 | `[]` / `[Moon]` / `[Aries]` | `[]` | off | `[]` | `dual_sky_arcana` | `live:2026-12-18` | PASS |
| S2B4 | `personal_m1_2_b3` | `live` | 1.0 | `[]` / `[Mercury]` / `[Sagittarius]` | `[]` | off | `[]` | `dual_sky_arcana` | `live:2026-12-18` | PASS |
| S2B5 | `personal_m1_2_b4` | `live` | 1.0 | `[]` / `[Venus]` / `[Scorpio]` | `[]` | off | `live:Venus` | `rim_beacon_arcana` | `live:2026-12-18` | **FAIL** (`FLAG-B11` static Tarot SVG) |
| S2B6 | `personal_m1_2_b5` | `live` | 1.0 | `[]` / `[Mars]` / `[Virgo]` | `[]` | off | `live:Mars` | `rim_beacon_arcana` | `live:2026-12-18` | **FAIL** (`FLAG-B11` static Tarot SVG) |
| S2B7 | `personal_m1_2_b6` | `live` | 1.0 | `[]` / `[Jupiter]` / `[Leo]` | `[]` | off | `live:Jupiter` | `rim_beacon_arcana` | `live:2026-12-18` | **FAIL** (`FLAG-B11` static Tarot SVG) |
| S2B8 | `personal_m1_2_b7` | `ecliptic` | 1.0 | `[]` / `[]` / `[]` | `[]` | off | `[]` | `dual_sky_arcana` | `live:2026-12-18` | PASS |
| S2B9 | `personal_m1_2_b8` | `sign_compare` | 1.0 | `[Sun]` / `[]` / `[Aries]` | `[Sun]` | off | `[]` | `dual_sky_arcana` | `live:2026-12-18` | **FAIL** (`FLAG-B07` Kenji Sun below horizon) |
| S2B10 | `personal_m1_2_b9` | `sign_compare` | 1.0 | `[]` / `[]` / `[Libra]` | **`[Rising]` (FALSE!)** | off | `[]` | `dual_sky_arcana` | `live:2026-12-18` | **FAIL** (`FLAG-B02` false Rising light on Elena; `FLAG-B03` Sun unbound) |
| S2B11 | `personal_m1_2_b10` | `sign_compare` | 1.0 | `[Sun]` / `[]` / `[Aries]` | `[Sun]` | off | `[]` | `dual_sky_arcana` | `live:2026-12-18` | **FAIL** (`FLAG-B12` `"YOUR SUN"` in `other` mode; `FLAG-B07` Kenji Sun) |
| S3B1 | `personal_m1_3_b0` | `houses` *(Kenji: `birth`)* | 1.0 | `[Rising]` / `[]` / `[Libra]` | `[Rising]` | off | `[]` *(Rising -28° missed!)* | `houses_arcana` | `live:2026-12-18` | **FAIL** (`FLAG-B07` missing beacon + `app.js` early return skips wings; `FLAG-B11` static Tarot) |
| S3B2 | `personal_m1_3_b1` | `houses` *(Kenji: `birth`)* | 1.0 | `[Sun]` / `[]` / `[Aries]` | `[Sun]` | off | `[]` | `houses_arcana` | `live:2026-12-18` | **FAIL** (`FLAG-B03` Kenji `Venus`/`Capricorn` unbound; `FLAG-B07` `app.js` early return + Kenji Sun/Moon; `FLAG-B11` static Tarot) |
| S3B3 | `personal_m1_3_b2` *(timed only)* | `houses` | 1.0 | `[Moon]` / `[]` / `[Aquarius]` | `[Moon]` | off | `[]` | `houses_arcana` | `live:2026-12-18` | **FAIL** (`FLAG-B07` `app.js` early return; `FLAG-B11` static Tarot) |
| S4B1 | `personal_m1_4_b0` | `aspect_compass` | 1.0 | `[Mercury]` / `[Pluto]` / `[Aquarius,Aries]` | `[Mercury]` | `60→60° Sextile` | `[]` | `aspect_arcana` | `live:2026-12-18` | **FAIL** (`FLAG-B11` static Tarot; `FLAG-B12` `"your"` in `other` mode) |
| S4B2 | `personal_m1_4_b1` | `aspect_compass` | 1.0 | `[]` / `[]` / `[]` | `[]` | **`60→0° Conjunction`** | `[]` | `aspect_arcana` | `live:2026-12-18` | **FAIL** (`FLAG-B06` bleeds `60°` from `b0` into Earth intro) |
| S4B3 | `personal_m1_4_b2` | `aspect_compass` | 1.0 | `[]` / `[]` / `[]` | `[]` | **`0→35° Conjunction`** | `[]` | `aspect_arcana` | `live:2026-12-18` | **FAIL** (`FLAG-B03` Sun & sign unbound; `FLAG-B06` mislabeled `0→35° Conjunction`) |
| S4B4 | `personal_m1_4_b3` | `aspect_compass` | 1.0 | `[]` / `[Jupiter]` / `[]` | `[]` | **`12→35° Live Angle`** | `live:Jupiter` | `aspect_arcana` | `live:2026-12-18` | **FAIL** (`FLAG-B06` snaps backward `35°→12°`; `FLAG-B12` `"your"` in `other` mode) |
| S4B5 | `personal_m1_4_b4` | `aspect_compass` | 1.0 | `[]` / `[Jupiter]` / `[]` | `[]` | `35→120° Trine` | `live:Jupiter` | `aspect_arcana` | `live:2026-12-18` | PASS |
| S4B6 | `personal_m1_4_b5` | `aspect_compass` | 1.0 | `[]` / `[]` / `[]` | `[]` | **`120→90° Square`** | `[]` | `aspect_arcana` | `live:2026-12-18` | **FAIL** (`FLAG-B06` sweeps backward `120°→90°`) |
| S4B7 | `personal_m1_4_b6` | `aspect_compass` | 1.0 | `[]` / `[]` / `[]` | `[]` | `90→180° Opposition` | `[]` | `aspect_arcana` | `live:2026-12-18` | PASS |

### Chapter II — Birth Sky vs. Live Transits & Orbital Pace (2 Steps · 5 Beats)

| Step/Beat | Beat ID | Visual Mode | Zoom | Mentions (`natal` / `live` / `signs`) | Magic Square Lit | Compass | Rim Beacons (Elena) | Tarot Plate | Clock | Verdict / Flags |
| --- | --- | --- | :---: | --- | --- | --- | --- | --- | --- | --- |
| S1B1 | `personal_m2_1_b0` | `live` | 1.0 | `[]` / `[]` / `[]` | `[]` | off | `[]` | `dual_sky_arcana` | `live:2026-12-18` | PASS |
| S1B2 | `personal_m2_1_b1` | `birth` | 1.0 | `[Sun,Moon]` / `[]` / `[Aries,Aquarius]` | `[Sun,Moon]` | off | `[]` | `dual_sky_arcana` | `birth:1992-03-28` | **FAIL** (`FLAG-B07` Kenji Sun/Moon missing beacon; `FLAG-B11` static clock) |
| S1B3 | `personal_m2_1_b2` | `aspect_compass` | 1.0 | `[Mercury]` / `[Pluto]` / `[Aquarius,Aries]` | `[Mercury]` | `60→60° Sextile` | `[]` | `aspect_arcana` | `live:2026-12-18` | **FAIL** (`FLAG-B11` static Tarot SVG) |
| S2B1 | `personal_m2_2_b0` | `portal` | 1.0 | `[]` / `[]` / `[]` | `[]` | off | `[]` | `dual_sky_arcana` | `live:2026-12-18` | **FAIL** (`FLAG-B03` Moon, Jupiter, Saturn unbound) |
| S2B2 | `personal_m2_2_b1` | `aspect_compass` | 1.0 | `[Moon]` / `[Moon]` / `[Aquarius]` | `[Moon]` | `0→0° Conjunction` | `[]` | `aspect_arcana` | `real_date:JAN 9, 2027` | **FAIL** (`FLAG-B11` static Tarot SVG) |

### Chapter III — The Five Major Aspects (5 Steps · 10 Beats)

| Step/Beat | Beat ID | Visual Mode | Zoom | Mentions (`natal` / `live` / `signs`) | Magic Square Lit | Compass | Rim Beacons (Elena) | Tarot Plate | Clock | Verdict / Flags |
| --- | --- | --- | :---: | --- | --- | --- | --- | --- | --- | --- |
| S1B1 | `personal_m3_1_b0` | `aspect_compass` | 1.0 | `[]` / `[]` / `[]` | `[]` | `0→0° Conjunction` | `[]` | `aspect_arcana` | `real_date:0° CONJUNCTION` | **FAIL** (`FLAG-B03` portal bodies unbound; `FLAG-B11` static Tarot) |
| S1B2 | `personal_m3_1_b1` | `aspect_compass` | 1.0 | `[Sun]` / `[Sun]` / `[Aries]` | `[Sun]` | `0→0° Conjunction` | `live:Sun,natal:Sun` | `aspect_arcana` | `real_date:MAR 29, 2027` | **FAIL** (`FLAG-B11` static Tarot SVG) |
| S2B1 | `personal_m3_2_b0` | `aspect_compass` | 1.0 | `[]` / `[]` / `[]` | `[]` | `0→60° Sextile` | `[]` | `aspect_arcana` | `real_date:60° SEXTILE` | **FAIL** (`FLAG-B03` portal bodies unbound) |
| S2B2 | `personal_m3_2_b1` | `aspect_compass` | 1.0 | `[Sun]` / `[Venus]` / `[Gemini,Aries]` | `[Sun]` | `60→60° Sextile` | `[]` | `aspect_arcana` | `real_date:JUN 15, 2027` | **FAIL** (`FLAG-B11` static Tarot SVG) |
| S3B1 | `personal_m3_3_b0` | `aspect_compass` | 1.0 | `[]` / `[]` / `[]` | `[]` | `60→90° Square` | `[]` | `aspect_arcana` | `real_date:90° SQUARE` | **FAIL** (`FLAG-B03` portal bodies unbound) |
| S3B2 | `personal_m3_3_b1` | `aspect_compass` | 1.0 | `[Sun]` / `[Mars]` / `[Capricorn,Aries]` | `[Sun]` | `90→90° Square` | `live:Mars` | `aspect_arcana` | `real_date:DEC 6, 2027` | **FAIL** (`FLAG-B11` static Tarot SVG) |
| S4B1 | `personal_m3_4_b0` | `aspect_compass` | 1.0 | `[]` / `[]` / `[]` | `[]` | `90→120° Trine` | `[]` | `aspect_arcana` | `real_date:120° TRINE` | **FAIL** (`FLAG-B03` portal bodies unbound) |
| S4B2 | `personal_m3_4_b1` | `aspect_compass` | 1.0 | `[Moon]` / `[Sun]` / `[Gemini,Aquarius]` | `[Moon]` | `120→120° Trine` | `live:Sun` | `aspect_arcana` | `real_date:MAY 31, 2027` | **FAIL** (`FLAG-B11` static Tarot SVG) |
| S5B1 | `personal_m3_5_b0` | `aspect_compass` | 1.0 | `[]` / `[]` / `[]` | `[]` | `120→180° Opposition` | `[]` | `aspect_arcana` | `real_date:180° OPPOSITION` | **FAIL** (`FLAG-B03` portal bodies unbound) |
| S5B2 | `personal_m3_5_b1` | `aspect_compass` | 1.0 | `[Venus]` / `[Jupiter]` / `[Virgo,Pisces]` | `[Venus]` | `180→180° Opposition` | `live:Jupiter` | `aspect_arcana` | `real_date:OCT 21, 2027` | **FAIL** (`FLAG-B11` static Tarot SVG) |

### Chapter IV — Retrograde & Station Direct (2 Steps · 4 Beats)

| Step/Beat | Beat ID | Visual Mode | Zoom | Mentions (`natal` / `live` / `signs`) | Magic Square Lit | Compass | Rim Beacons (Elena) | Tarot Plate | Clock | Verdict / Flags |
| --- | --- | --- | :---: | --- | --- | --- | --- | --- | --- | --- |
| S1B1 | `personal_m4_1_b0` | `portal` | 1.0 | `[]` / `[Jupiter]` / `[Leo]` | `[]` | off | `live:Jupiter` | `retrograde_arcana` | `retrograde:RETROGRADE` | PASS *(frame ok)* |
| S1B2 | `personal_m4_1_b1` | `retrograde` | 1.0 | `[]` / `[Jupiter]` / `[Leo]` | `[]` | **`0→0° Retrograde`!** | `[]` | `retrograde_arcana` | `retrograde:DEC 19, 2026` | **FAIL** (`FLAG-B06` bogus `0° Retrograde` compass; `FLAG-B05` `retrogradePlanet` prop mismatch) |
| S2B1 | `personal_m4_2_b0` | `retrograde` | 1.0 | `[]` / `[Jupiter]` / `[Leo]` | `[]` | off | `live:Jupiter` | `retrograde_arcana` | `retrograde:APR 14, 2027` | **FAIL** (`FLAG-B05` stale `clockSpec.iso=2026-12-19`, missing `observationIso`, collar mislabel, `wrapFade` desync) |
| S2B2 | `personal_m4_2_b1` | `retrograde` | 1.0 | `[]` / `[Jupiter]` / `[Leo]` | `[]` | off | `live:Jupiter` | `retrograde_arcana` | `retrograde:APR 14, 2027` | **FAIL** (`FLAG-B05` stale `clockSpec.iso=2026-12-19`, missing `observationIso`, collar mislabel, `wrapFade` desync) |

### Chapter V — Signs vs. Constellations & 26,000-Year Precession (2 Steps · 4 Beats)

| Step/Beat | Beat ID | Visual Mode | Zoom | Mentions (`natal` / `live` / `signs`) | Magic Square Lit | Compass | Rim Beacons (Elena) | Tarot Plate | Clock | Verdict / Flags |
| --- | --- | --- | :---: | --- | --- | --- | --- | --- | --- | --- |
| S1B1 | `personal_m5_1_b0` | `precession` | 1.0 | `[]` / `[]` / `[Aries,Pisces]` | **`[Sun,Merc,Ven,Mars]`** *(Rowan: `[Sat]`; Kenji: `[Mar,Jup,Sat]`)* | off | `[]` | `precession_arcana` | `precession:2026 CE · 0° ♈` | **FAIL** (`FLAG-B02` false Magic Square lighting; `FLAG-B11` static Tarot/clock & hardcoded 2026) |
| S1B2 | `personal_m5_1_b1` | `precession` | 1.0 | `[]` / `[]` / `[Aries,Pisces]` | **`[Sun,Merc,Ven,Mars]`** *(Kenji: 7 planets!)* | off | `[]` | `precession_arcana` | `precession:2026 CE · 0° ♈` | **FAIL** (`FLAG-B02` false MSQ spread; `FLAG-B03` Sun unbound; `FLAG-B11` static Tarot/clock) |
| S2B1 | `personal_m5_2_b0` | `precession` | 1.0 | `[]` / `[]` / `[Aries,Pisces]` | **`[Sun,Merc,Ven,Mars]`** | off | `[]` | `precession_arcana` | `precession:938 CE` *(animates `-150→2026`)* | **FAIL** (`FLAG-B02` false Magic Square lighting during 26,000-yr wobble) |
| S2B2 | `personal_m5_2_b1` | `precession` | 1.0 | `[]` / `[]` / `[Aries,Pisces]` | **`[Sun,Merc,Ven,Mars]`** | off | `[]` | `precession_arcana` | `precession:2026 CE · 0° ♈` | **FAIL** (`FLAG-B02` false MSQ lighting; `FLAG-B03` Rowan/Kenji Sun sign unbound; `FLAG-B11` static) |

### Chapter VI — The Four Elements (2 Steps · 4 Beats)

| Step/Beat | Beat ID | Visual Mode | Zoom | Mentions (`natal` / `live` / `signs`) | Magic Square Lit | Compass | Rim Beacons (Elena) | Tarot Plate | Clock | Verdict / Flags |
| --- | --- | --- | :---: | --- | --- | --- | --- | --- | --- | --- |
| S1B1 | `personal_m6_1_b0` | `elements` | 1.0 | `[Venus,Mars,Pluto,MC]` / `[]` / `[Can,Sco,Pis]` | `[Venus,Mars,Pluto,MC]` *(4/4 exact!)* | off | `natal:Pluto,MC` | `elements_arcana` | `live:2026-12-18` | **FAIL** (`FLAG-B04` Law 3 namesake IAU constellations; `FLAG-B11` static Tarot SVG) |
| S1B2 | `personal_m6_1_b1` | `elements` | 1.0 | `[Jupiter,Uranus,Neptune]` / `[]` / `[Tau,Vir,Cap]` | `[Jupiter,Uranus,Neptune]` *(3/3 exact!)* | off | `natal:Jupiter` | `elements_arcana` | `live:2026-12-18` | **FAIL** (`FLAG-B04` Law 3 namesake IAU constellations; `FLAG-B11` static Tarot SVG) |
| S2B1 | `personal_m6_2_b0` | `elements` | 1.0 | `[Moon,Saturn,Rising]` / `[]` / `[Gem,Lib,Aqu]` | `[Moon,Rising,Saturn]` *(3/3 exact!)* | off | `natal:Rising` | `elements_arcana` | `live:2026-12-18` | **FAIL** (`FLAG-B04` Law 3; `FLAG-B11` static Tarot; `FLAG-B12` `"your"` in `other` mode) |
| S2B2 | `personal_m6_2_b1` | `elements` | 1.0 | `[Sun,Mercury]` / `[]` / `[Ari,Leo,Sag]` | `[Sun,Mercury]` *(2/2 exact!)* | off | `[]` | `elements_arcana` | `live:2026-12-18` | **FAIL** (`FLAG-B04` Law 3 namesake IAU constellations; `FLAG-B11` static Tarot SVG) |

### Chapter VII — App Mastery & Privacy Shield (2 Steps · 6 Beats)

| Step/Beat | Beat ID | Visual Mode | Zoom | Mentions (`natal` / `live` / `signs`) | Magic Square Lit | Compass | Rim Beacons (Elena) | Tarot Plate | Clock | Verdict / Flags |
| --- | --- | --- | :---: | --- | --- | --- | --- | --- | --- | --- |
| S1B1 | `personal_m7_1_b0` | `live` | 1.0 | `[]` / `[]` / `[Aries]` | `[]` | off | `[]` | `dual_sky_arcana` | `live:2026-12-18` | PASS |
| S1B2 | `personal_m7_1_b1` | `aspect_compass` | 1.0 | `[Mercury]` / `[Pluto]` / `[Aquarius,Aries]` | `[Mercury]` | `60→60° Sextile` | `[]` | `aspect_arcana` | `live:2026-12-18` | **FAIL** (`FLAG-B03` narration Moon unbound; `FLAG-B11` static Tarot) |
| S2B1 | `personal_m7_2_b0` | `live` | 1.0 | `[]` / `[]` / `[]` | `[]` | **`60→60° Sextile`!** | `[]` | `aspect_arcana` | `live:2026-12-18` | **FAIL** (`FLAG-B06` stray compass on non-aspect beat; `FLAG-B11` static Tarot) |
| S2B2 | `personal_m7_2_b1` | `rim_beacon` | 1.0 | `[]` / `[Mars]` / `[]` | `[]` | off | `live:Mars` | `rim_beacon_arcana` | `live:2026-12-18` | **FAIL** (`FLAG-B11` static Tarot SVG) |
| S2B3 | `personal_m7_2_b2` | `live` | 1.0 | `[]` / `[]` / `[]` | `[]` | off | `[]` | `dual_sky_arcana` | `live:2026-12-18` | PASS |
| S2B4 | `personal_m7_2_b3` | `intro` | 1.0 | `[]` / `[]` / `[]` | `[]` | off | `[]` | `dual_sky_arcana` | `live:2026-12-18` | PASS |

### Modular Micro-Episode — `cusp_explainer` (1 Chapter · 2 Steps · 2 Beats × 3 Charts)

| Step/Beat | Beat ID | Visual Mode | Zoom | Mentions (Elena / Rowan / Kenji) | Magic Square Lit | Compass | Tarot Plate | Clock | Verdict / Flags |
| --- | --- | --- | :---: | --- | --- | --- | --- | --- | --- |
| S1B1 | `cusp_m1_1_b0` | `cusp_gate` | 1.0 | `[Mars]` / `[MC]` / `[Jupiter]` | `[Mars]` / `[MC]` / `[Jupiter]` | off | `cusp_arcana` | `birth:1992-03-28` | **FAIL** (`FLAG-B01` ZERO gold diamond on 3D sky in `app.js`; `FLAG-B08` edge-case bugs; `FLAG-B11` static Tarot & clock) |
| S2B1 | `cusp_m1_2_b0` | `cusp_gate` | 1.0 | `[Mars]` / `[MC]` / `[Jupiter]` | `[Mars]` / `[MC]` / `[Jupiter]` | off | `cusp_arcana` | `birth:1992-03-28` | **FAIL** (`FLAG-B01` ZERO gold diamond on 3D sky in `app.js`; `FLAG-B08` edge-case bugs; `FLAG-B11` static Tarot & clock) |

---

## Summary of Logged Flags (All `OPEN`)

1. **`FLAG-B01`** — Critical Runtime Bug: `cusp_explainer` renders zero gold natal diamond on 3D sky map for Elena (`Mars`), Rowan (`MC`), and Kenji (`Jupiter`) (`app.js:7143-7155` reads non-existent `natalChart.planets` and omits `MC`).
2. **`FLAG-B02`** — False Magic Square lighting on Ch I `sign_compare` (`personal_m1_2_b9` lights Elena `Rising`) and all 4 Ch V `precession` beats (lights 4 planets on Elena, `Saturn` on Rowan, and 7/10 planets on Kenji!).
3. **`FLAG-B03`** — Mention ledger omissions: 16 unbound chalk planets, 9 unbound chalk signs, and 5 empty Ch III portal beats (`celestial-rules.js:314-448`).
4. **`FLAG-B04`** — Law 3 domain bleed: `SIGN_TO_IAU_CONSTELLATION` stamps wrong IAU constellations on **33/34** element placements (`celestial-rules.js:291`) and `app.js:7046-7050` highlights namesake IAU constellations for tropical elements.
5. **`FLAG-B05`** — Ch IV Step 2 Station Direct keeps stale `clockSpec.iso = 2026-12-19`, lacks `observationIso`/`realDate` (3D sky resets to `2026-12-18`), `retrogradePlanet`/`retrogradeSign` mismatch, collar prints `"STATION RETROGRADE"` on `station_dir`, `sky-demo-layer` `wrapFade` desync.
6. **`FLAG-B06`** — Aspect compass failures: bogus `"0° Retrograde"` compass on `L4S1B2`, Ch I `S4` backwards sweeps & `35°→12°` snapback (`b1..b5`), stray `"60° Sextile"` on `L7S2B1`, and `app.js:4917` `prevBeat` self-reference at `beatIdx === 0`.
7. **`FLAG-B07`** — Vacuous Law 9 rim beacon check in `story-verifier.js:180-198`, 13 missing below-horizon natal rim beacons in `frame-evaluator.js`, missing `Pluto` in headless `skyState`, `app.js:6976-7011` `houses` early return skipping beacons/wings, and `syncGuidedCollar` `quantKey` omitting `offHorizonBeacons`/`rxPhase`.
8. **`FLAG-B08`** — Cusp edge-case bugs: `formatDegArcmin(29.995) === "29°00'"` (-59.7' wrap bug) and `detectChartCusps` 5° clamp breaking `cusp_explainer` fallback into bogus `neighborSign: "Aries"`.
9. **`FLAG-B09`** — Law 2 null-to-zero coercion in `guided-instrument-collar.js:86-95` (`num(null) === 0`) and legacy `app.js:317-318, 366, 7759`.
10. **`FLAG-B10`** — Law 1 fabrication fallback in `magic-square.js:164-166` registering `northNode` as `"MC"` when `mcSign` is missing.
11. **`FLAG-B11`** — Static Esoteric Tarot plates on 30/58 beats & static clock dials on 7/58 beats across `t = 0.15..0.85` + hardcoded `2026 CE` precession year.
12. **`FLAG-B12`** — Third-person (`readingFor: "other"`) pronoun leaks (`"your"`) in 4 beat chalk lines.

**Final Beat QA Decision:** **`VETO`** until all 12 flags (`FLAG-B01` through `FLAG-B12`) are fixed and independently re-verified.
