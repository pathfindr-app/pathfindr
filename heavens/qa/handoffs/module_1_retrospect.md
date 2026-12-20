# Module 1 Engineering Retrospective & Fix-Dispatch Report

**Scope:** 5-Tier Deterministic Truth Engine, Precession Reconciler, Canonical Consensus Matrix, Noon-Chart Honesty, and 30° Tropical Ecliptic Wedge Geometry  
**Sign-Off Status:** **APPROVED FOR MODULE 2** (58/58 tests passing across 12 test files with `node --test --test-concurrency=4 heavens/tests/*.test.mjs`; zero open P0/P1 blockers)

---

## 1. What Shipped Cleanly (Verified Exports & Invariants)

### `heavens/src/ephemeris/truth-engine.js`
- **Exports:** `TRUTH_ENGINE_VERSION` (`"1.0.0"`), `LEGACY_PII_PATTERNS`, `reconcileTropicalAndIau`, `computeVerifiedTruthSnapshot`, `auditTruthClaims`, `enforceTruthVeto`.
- **Verified Invariants:**
  - **Tier 1 (Ephemeris):** Compiles deterministic natal + live sky (`Sun..Pluto` + Lunar Nodes + exact `+1h` ephemeris for directionality) via `computeBirthChart`, `computeSkyState`, `computePluto`, `computeLunarNodes`.
  - **Tier 2 (Precession Reconciler):** `reconcileTropicalAndIau` strictly separates 30° seasonal Tropical zodiac wedges from true J2000 IAU star constellation boundaries (`findIauConstellationForJ2000Vec`), rejects nullish/non-finite inputs (`null`), and projects live bodies to observer Alt/Az + stereographic disc `(discU, discV, discR, aboveHorizon)`.
  - **Tier 3 (Canonical Consensus):** Enriches every placement and active transit with consensus meanings, fluency, retrograde context, Applying/Exact/Separating + Waxing/Waning directionality, and 5-step `formulaBreakdown` (including accurate minor-aspect override when `majorOnly: false`).
  - **Tier 4 & Tier 5 (Auditor + Fail-Closed Veto):** `auditTruthClaims` + `enforceTruthVeto` enforce sign/degree (`<= 1.5°`), house, aspect, precession honesty, Law 3 domain separation, Noon-chart honesty, PII zero-leakage, and fail closed (`VETO`) on malformed/empty inputs.

### `heavens/src/ephemeris/astrology.js`
- **Exports:** `ZODIAC_SIGNS`, `SHOWCASE_PERSONAS` (`rowan`, `elena`, `soren`, `maren`, `kenji`), `DEFAULT_BIRTH_PROFILE` (`rowan`), `KNOWN_LOCATIONS`, `OUTLOOK_RANGES`, `eclipticLonToZodiac`, `computeAscendantAndMc`, `computeBirthChart`, `scanOutlookAlerts`, `samplePlanetTransitPath`, `sampleMultiplePlanetTransitPaths`, `buildRetrogradeJ2000Loop`, `computeDailyNatalBrief`.
- **Verified Invariants:**
  - `eclipticLonToZodiac` obeys Law 2 (`strictMod360` -> `null` on invalid inputs; preserves legitimate `0°` Aries) and never fabricates a namesake constellation as IAU host when `j2000Vec` is absent (`iauHostCode: null`, `entityIndex: null`).
  - `computeBirthChart` enforces `timeUnknown: true` honesty (Kenji): `risingSign`, `descendantSign`, `mcSign`, `icSign` are `null`, `houses` is `[]`, every placement has `house: null`, and zero natal aspects touch time-dependent angles.
  - `computeDailyNatalBrief` guards `timeUnknown` and omits Rising/MC targets and Whole-Sign houses when birth time is unknown.

### `heavens/src/data/astro-consensus-matrix.js`
- **Exports:** `CONSENSUS_BODIES` (16 entries), `CONSENSUS_SIGNS` (12 entries with `startDeg`/`endDeg`/`styleTag`/`contrastSign`/`spokenPhrase`), `CONSENSUS_ASPECTS` (5 major Ptolemaic aspects), `CONSENSUS_HOUSES` (12 Whole-Sign houses), `CONSENSUS_ELEMENTS` (4 elements), `CONSENSUS_RETROGRADE` (parallax mechanics, inner/outer planets, 5 station phases), `getPlanetaryFluency`, `computeAspectDirectionality`, `buildSkyFormulaBreakdown`.
- **Verified Invariants:** Gate-0 Law 3 separation in `buildSkyFormulaBreakdown` (`domain !== "astrology"` emits pure sky-arc geometry only); Law 2 `toFiniteNumberOrNull` on all angles in `computeAspectDirectionality`.

### `heavens/src/render/sky-demo-layer.js` (Module 1 Tropical Wedge Surface)
- **Exports:** `computeTropicalWedgeSpec`, `eclipticLonToJ2000Vec`, `createSkyDemoLayer`.
- **Verified Invariants:**
  - `computeTropicalWedgeSpec` rejects all nullish/blank/boolean/NaN/Infinity/object/array inputs (`null`), preserves `0`/`-0`/`"0"`/`360`/`-1e-16` as Aries `[0°, 30°]`, and maps arbitrary longitudes cleanly (e.g. `214°` -> Scorpio `[210°, 240°]`).
  - Single unified `drawTropicalSignWedge` + `renderTropicalWedges` helper renders precessed 30° bands, twin normal-offset rails, 5°/10° ticks, and caliper end-gates `[ ... ]` with zero per-frame allocations inside the rail loop, wired **before** beams/markers in `renderAspectMode` (L1305) and `renderNatalTransitsMode` (L1926), and reused by `renderPrecessionMode` (L1706) and `renderNatalPlacementMode` (L2139).

### `heavens/src/ui/leda-personalization.js` & Test Coverage
- `leda-personalization.js:1797`: `const risingStyle = risingSign?.name ? getSignStyle(risingSign.name) : null;` prevents runtime crash when building Natal Intro lessons for `timeUnknown: true` Noon charts (e.g. Kenji).
- **Tests Shipped:** `heavens/tests/truth-engine.test.mjs` (8 tests) and `heavens/tests/tropical-wedge.test.mjs` (5 tests), both passing with static Law 2 guardrails.

---

## 2. Defects Caught & Closed During QA

| Defect / QA VETO Loophole | Permanent Fix Verified | Regression Guard |
|---|---|---|
| **Noon-chart `isNatalB` aspect bypass** | `truth-engine.js:956-971` checks BOTH `isNatalA && TIME_DEPENDENT_ANGLES.has(bodyKey)` and `isNatalB && TIME_DEPENDENT_ANGLES.has(bodyBKey)` -> `FAKE_ANGLE_TIME_UNKNOWN`. | `truth-engine.test.mjs:380-396` (Live Jupiter/Sun -> Natal ASC/MC on Kenji) |
| **Law 3 copy bypass on non-zodiac constellations & fixed stars** | `truth-engine.js:122-150, 1235` enumerates all 76 non-zodiac IAU constellations from `sky_meta.json` (plus ASCII `Bootes`) + 31 bright fixed stars/asterisms against `ASPECT_WORDS_RE`. | `truth-engine.test.mjs:414-435` (asserts all 76/76 non-zodiac IAU entries + `Puppis` + `Sirius`) |
| **Colon / abbreviation Rising & MC regex bypass** | `truth-engine.js:110-116` (`RISING_ASSERTION_RE`) matches `Rising: Taurus`, `Ascendant: Gemini 12°`, `ASC Scorpio`, `MC: Pisces`, and hyphen/en-dash/em-dash variants. | `truth-engine.test.mjs:399-411` |
| **Empty structured claims passing silently** | `truth-engine.js:993, 1117, 1168` fail closed with `MISSING_CLAIM_ASSERTION` when `placement`, `aspect`, or `constellation` claims omit assertions. | `truth-engine.test.mjs:438-454` |
| **Shallow PII check missing nested/alternate fields** | `truth-engine.js:812-850` (`collectClaimStrings` with `WeakSet` cycle guard, depth 6) recursively scans `caption`, `narrationScript`, and arbitrary nested keys. | `truth-engine.test.mjs:457-467` (incl. cyclic object test) |
| **Minor-aspect contradictory `formulaBreakdown` copy** | `truth-engine.js:692-707` overrides step 3 & synthesis with verified minor-aspect definition when `majorOnly: false`. | `truth-engine.test.mjs:470-487` |
| **Law 2 guard in `sky-demo-layer.js:794`** | `eclipticLonToUnitVec` validates `lonDeg` and `latDeg` via `toFiniteNumberOrNull`; all wedge/mode callers pre-validate and skip null entries before invoking projection. | `tropical-wedge.test.mjs:223-296, 323-366` |

---

## 3. Upstream Fix Tickets Dispatched (Classified)

No blocking **Fix Now** upstream tickets are required before starting Module 2. Five low-risk/pre-existing hygiene items are logged and classified below:

| ID | Location | Finding | Classification |
|---|---|---|---|
| **M1-T1** | `heavens/src/ephemeris/astrology.js:754` | Pre-existing `const centerJdTt = Number(centerJdUtc) + 69.2 / 86400.0` in `buildRetrogradeJ2000Loop` will coerce `null`/`""` to JD `0` if called explicitly with a nullish value. Replace with `toFiniteNumberOrNull(centerJdUtc) ?? 2461388.8`. | **Track / Defer** (pre-existing; safe under default param; bundle in next `astrology.js` touch) |
| **M1-T2** | `heavens/src/render/sky-demo-layer.js:195, 794` | `eclipticLonToUnitVec` falls back to `[1, 0, 0]` (0° Aries) if `safeLon === null`, and exported `eclipticLonToJ2000Vec` calls `mod360(lonDeg)` directly without `toFiniteNumberOrNull`. Current callers pre-validate, but returning `null` (or guarding callers) eliminates latent Law 2 drift. Also remove dead inner `pick()` at `L594-607` (unreachable; real `pick()` is at `L2812`). | **Bundle into Module 2** (Module 2 already modifies `sky-demo-layer.js`) |
| **M1-T3** | `heavens/tests/layout.test.mjs:373, 471` | Wall-clock `< 15.0 ms` solve-time assertion passes comfortably standalone (`4.58 ms` solve, `2.81 ms` max scrub) and at `--test-concurrency=4` (`58/58` pass), but flakes under default 12-way parallel `node --test heavens/tests/*.test.mjs` due to host CPU contention. | **Track / Defer** (run QA gates with `--test-concurrency=4` or add a median-of-3/warmup adjustment in a dedicated test-harness pass) |
| **M1-T4** | `heavens/src/ephemeris/astrology.js:87-91` | Historical DST note: Elena's showcase profile uses `1992-03-28 19:20:00 -04:00 EDT` in `America/New_York`; historically US DST began April 5, 1992 (so March 28 was `-05:00 EST`). Ephemeris math is self-consistent with the explicit `-04:00` offset, and `truth-engine.test.mjs:158` locks Elena's Rising (`Libra` / IAU `Vir`). | **Track / Defer (Do Not Churn Now)** — fictional showcase fixture; only change if showcase copy/tests are intentionally re-baselined |
| **M1-T5** | `heavens/src/ephemeris/astrology.js:257-263` vs `compass-engine.js:85-120` | Orb width divergence: `astrology.js` `MAJOR_ASPECTS` uses tighter orbs (`5.0° / 4.5° / 3.5°`) for `natalAspects` & `computeDailyNatalBrief`, whereas `compass-engine.js` `COMPASS_ASPECTS` uses wider orbs (`8.0° / 7.0° / 6.0°`) for `truth-engine.js` `activeTransits` & `auditTruthClaims`. Also `astrology.js:415` defaults missing `dLonDegPerDay` to `0` while `truth-engine.js:467` preserves `null`. | **Track for Module 3/4** (ensure narration/UI explicitly notes which source drives daily highlights vs live transit list) |

---

## 4. Watch-Items for Module 2 (Locked Outer Instrument Collar, Interior Aperture Zoom & Off-Icon Color-Matched Labels)

1. **`sky-demo-layer.js` already renders `spec.tropicalWedges` — do not duplicate it:**
   - Wire Module 2 overlays through `computeTropicalWedgeSpec` + `spec.tropicalWedges` (already called before beams/markers in `renderAspectMode` at `L1305` and `renderNatalTransitsMode` at `L1926`).
   - Respect the `createDynamicOverlayBuffer(9200)` triangle cap (`L734`): `pushTri` silently drops geometry once `vCursor + 3 > 27600`. If Module 2 adds simultaneous collar ticks + multiple wedges, monitor `buf.getVertexCount()` or raise the buffer cap explicitly.
2. **Legacy oversized rings / reticles in `sky-demo-layer.js` to replace in Module 2:**
   - `renderNatalTransitsMode` (`L1994`): `buf.addRing(p.xM, p.yM, 0.0086, ...)` (`8.6 mm` radius) on focused/ignited natal anchors; `hitRadiusM` up to `0.0135 m` (`L2006, L2049`).
   - `renderNatalPlacementMode` (`L2207, L2229`): `16.0 mm` pulsing outer ring (`0.0138 + 0.0022 * breath`) and expanding shockwave ring (`0.0052 + 0.0135 * lockT`, up to `18.7 mm` radius).
   - `renderAspectMode` (`L1323, L1388, L1392, L1466, L1472`): `addSpotlightReticle(..., 1.38)` (`~8.8 mm` radius).
   - Replace these cleanly without disturbing `spec.tropicalWedges` or `tropical-wedge.test.mjs` vertex-delta assertions (`L245-296`).
3. **Aperture clip uniform & rim interaction (`sky-demo-layer.js:646, 2737-2738`):**
   - `uClipR` toggles between `0.992` (interior sky disc) and `1.032` when `showRimHighlight` or `selectionReticle` is active. When Module 2 locks the Outer Instrument Collar and zooms the interior aperture, verify that zoomed interior layers strictly clip to the aperture radius while the exterior collar stays unscaled and crisp in sheet-space.
4. **Hard `label-solver.js` regression gates Module 2 MUST preserve:**
   - `heavens/tests/astrology.test.mjs:172`: **20-step smooth motion gate** (`0` collisions and `<= 2` constellation jumps `> 6 mm`).
   - `heavens/tests/astrology.test.mjs:215`: **60-step rigid celestial lock gate** (`maxRigidJumpMm < 2.2 mm`).
   - `heavens/tests/layout.test.mjs:369-374, 467-487`: **0 pairwise overlaps, 0 Mag 1..4 star collisions, 0 railroad collisions, 0 rim violations, 100% art constellations (`46/46` live, `44/44` benchmark incl. `PUPPIS` & `TRIANGULUM`), `< 15.0 ms` solve time, `>= 75%` scrub pocket hold stability, and `primaryMilkyWayPocketCount <= 64`**.
   - Any off-icon color-matched planet/natal label offset added in Module 2 must remain inside the `label-solver.js` OBB collision & `r <= 0.965` rim audit and stay within the 64-slot Milky Way pocket budget.
5. **Precession & Law 2 contracts remain binding:**
   - Never pass `null`/`undefined` longitudes into `computeTropicalWedgeSpec`, `eclipticLonToZodiac`, or `reconcileTropicalAndIau`; check for `null` returns and omit geometry rather than falling back to `0°`.
   - Any Module 2 collar/label referencing a Tropical sign must keep its 30° Tropical wedge visibly distinct from the background J2000 IAU star constellation label (no namesake conflation).
