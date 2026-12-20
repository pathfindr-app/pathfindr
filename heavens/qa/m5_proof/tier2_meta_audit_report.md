# QA Tier 2 — Adversarial Meta-Audit Report (Module 5 Sign-Off)

- **Auditor:** `qa-tier2-meta-auditor` (QA Tier 2 — Adversarial Meta-Auditor)
- **Date:** 2026-12-18
- **Target:** `/Users/bradleyarakaki/Desktop/Pathfindr/heavens/`
- **Live Server Tested:** `http://[::1]:8791/heavens/` in fresh Chrome `isolatedContext=m5_tier2` & `m5_tier2_reverify`, emulated exact `1440×900`, `dpr = 1` (tabs closed cleanly on exit)
- **Tier 1 Audit Reviewed:** [tier1_audit_report.md](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/qa/m5_proof/tier1_audit_report.md) + direct pixel re-inspection of 6 Tier 1 PNGs (`m5_rowan_explorer_reverify.png`, `m5_kenji_noon_chart.png`, `m5_mobile_rowan_guide.png`, `m5_rowan_guide_ch1.png`, `m5_rowan_daily_leda.png`, `m5_maren_southern_sky.png`)
- **Final QA Tier 2 Verdict:** **`PASS`** *(Post-fix re-verified — initial Tier 2 audit issued `VETO` overturning Tier 1 for 2 P1 blockers + Ch V collar typo; all blocking defects independently fixed and re-verified across source, `113/113` tests, and live Chrome)*

---

## Executive Verdict: `PASS` (Post-Fix Re-Verification)

Initial QA Tier 2 audit overturned Tier 1's `PASS` with a **`VETO`** for 2 P1 blocking defects (`state-bus.js` Brass Compass `aspectMatch.angleDeg === null` + stale `readout` after close, and remaining Law 2 null-to-zero coercions missed/softened by Tier 1 across 6 files) plus a P3 Ch V Step 2 collar typo. All blocking defects have been **independently re-verified as FIXED**:

1. **FIXED & VERIFIED — P1 #1 (Law 2 Null-to-Zero Coercions Across All 6 Files):**
   - Independent static grep across `planisphere-spandrels.js`, `constellation-inspector.js`, `target-resolver.js`, `sensors.js`, `sky-sight-dome.js`, and `world-location-picker.js` confirms **`0`** remaining `Number(x) || 0`, `Number(x || 0)`, `Number(x ?? 0)`, `Number.isFinite(Number(...))`, or `?? 0` coercions on any astronomical/astrological coordinate field.
   - Directly read and confirmed `toFiniteNumberOrNull` closures in `planisphere-spandrels.js:349-353` and `constellation-inspector.js:447-467`.
2. **FIXED & VERIFIED — P1 #2 (Live Chrome `stateBus` Brass Compass Contract):**
   - Directly read `state-bus.js:258, 265, 682-696` and re-tested live in fresh Chrome (`http://[::1]:8791/heavens/`, `isolatedContext=m5_tier2_reverify`, `1440×900`, `dpr=1`):
     - **Live `Sun ↔ Jupiter` (`120° Trine`, `0.52°` orb):** `compassState.measurement.aspectMatch` = `{ name: "Trine", angleDeg: 120, orbDeg: 0.5165 }`, `nearestAspect` = `{ name: "Trine", angleDeg: 120 }`, `domain: "astrology"`, `allSurfacesSynced: true`.
     - **After Closing Brass Compass (`#btn-fs-compass`) & Entering Ch V:** `compassState.active === false`, `surfaces.brassCompass` = `{ active: false, domain: null, readout: "" }`, `domParity.compassReadout === ""`, `allSurfacesSynced: true`.
     - **Console Errors / Warnings:** `0` errors, `0` warnings; Chrome tab closed cleanly.
3. **FIXED & VERIFIED — Ch V Step 2 Precession Collar (`guided-instrument-collar.js:1125-1129`):**
   - Live Chrome Ch V Step 2 collar confirmed: `"150 BCE · EQUINOX IN ARIES · 0°\n150 BCE → 2026 CE"` (no duplicate `"150 BCE → 150 BCE"`).
4. **FIXED & VERIFIED — Full Automated Test Suite (`113/113` PASS):**
   - Executed `node --test --test-concurrency=1 heavens/tests/*.test.mjs`: **`113 / 113` PASS** (`0` fail, `0` skipped, `0` cancelled, exit `0`, `10,933.8 ms`), including the new regression test `"QA Tier 2 VETO Fixes: Law 2 null-to-zero elimination across sky-sight/spandrels/inspector/location-picker & Ch V precession collar"`. *(Note: under simultaneous Chrome WebGL boot / `--test-concurrency=2` host CPU load, strict wall-clock timing thresholds in `layout.test.mjs` (`< 15 ms`) and `personal-guide-pipeline.test.mjs` (`< 250 ms`) can flake; sequential run passes cleanly at `113/113`.)*

---

## Historical Audit Trail — Initial `VETO` Defects (Now Resolved)

### P1 #1 — Remaining Banned Law 2 Null-to-Zero Coercions on Astronomical Fields (Missed & Softened by Tier 1)
`heavens/AGENTS.md` (Lines 29–39) explicitly bans bare `Number.isFinite(Number(x))`, `Number(x) || 0`, and `?? 0` coercions on nullable astronomical fields (`eclLonDeg`, `latDeg`, `lonDeg`, `altDeg`, `azDeg`, `angleDeg`, etc.) and mandates `toFiniteNumberOrNull(x)` from `heavens/src/ephemeris/compass-engine.js`.

Tier 1 claimed `planisphere-spandrels.js` was "FIXED & VERIFIED" (citing lines `25, 29-53`) and downgraded `target-resolver.js` to P3, while missing multiple additional live violations:

1. **`heavens/src/ui/planisphere-spandrels.js:349, 351` (MISSED IN A FILE TIER 1 CLAIMED FIXED):**
   - Line 349: `const lstDeg = sk.timeState?.lstDeg ?? 0;` — silently formats missing LST as `00h 00m` instead of `"—"`.
   - Line 351: `const decZen = \`${sk.latDeg >= 0 ? "+" : ""}${Number(sk.latDeg || 0).toFixed(1)}\u00b0\`;` — bypasses naive `Number(x) || 0` greps by nesting `|| 0` inside `Number(...)`; silently renders `+0.0°` when `latDeg` is `null`.
   - **Fix:** Gate `sk.timeState?.lstDeg` and `sk.latDeg` with `toFiniteNumberOrNull(...)` (already imported at line 25) and render `"—"` on `null`.
2. **`heavens/src/ui/constellation-inspector.js:456` (MISSED BY TIER 1):**
   - Line 456: `` `Altitude ${Number(body.altDeg ?? 0).toFixed(1)}° · Azimuth ${Number(body.azDeg ?? 0).toFixed(0)}°...` `` — right below lines `439–440` that guard with `Number.isFinite(...)`, line 456 silently coerces `null` `altDeg`/`azDeg` to `0.0°` / `0°`.
   - **Fix:** Use `toFiniteNumberOrNull(body.altDeg)` / `toFiniteNumberOrNull(body.azDeg)` and omit/show `"—"` when `null`.
3. **`heavens/src/sky-sight/target-resolver.js:90-91, 121, 130, 133` (IMPROPERLY DOWNGRADED TO P3 BY TIER 1):**
   - Exported helpers `azAltToEnu`, `formatCompassCardinal`, `formatAzAlt` still execute banned `Number(azDeg) || 0` and `Number(altDeg) || 0`, silently emitting `[0, 1, 0]`, `"N"`, and `"000° N · +0.0°"` on `null`.
   - **Fix:** Use `toFiniteNumberOrNull` (return `null` / `"—"` when invalid).
4. **`heavens/src/sky-sight/sensors.js:202-203, 333-334, 428, 545, 706, 897-907, 1153` & `heavens/src/render/sky-sight-dome.js:1990-1991, 2052, 2960` & `heavens/src/ui/world-location-picker.js:48, 83, 113` (MISSED BY TIER 1):**
   - Multiple banned `Number(azDeg) || 0`, `Number(altDeg) || 0`, `Number(latDeg) || 0`, `Number(lonDeg) || 0`, and `x != null && Number.isFinite(Number(x))` patterns (note: `""`, `false`, `[]` pass `x != null` and coerce to `0` under `Number(x)`).
   - **Fix:** Replace with `toFiniteNumberOrNull(...)`.

### P1 #2 — Live `stateBus` Brass Compass Contract Defect: `aspectMatch.angleDeg === null` & Stale `readout` After Close (Missed by Tier 1)
Tier 1 never executed a live planetary Brass Compass measurement in Chrome and therefore missed two runtime `stateBus` bugs verified during Break-Test B:

1. **`heavens/src/ui/state-bus.js:258, 265` — Dropped Aspect Angle (`angleDeg: null` on Live `120° Trine`):**
   - `sanitizeCompassMeasurement()` reads `raw.aspectMatch.angleDeg ?? raw.aspectMatch.deg` (line 258) and `raw.nearestAspect.angleDeg ?? raw.nearestAspect.deg` (line 265).
   - `evaluateCompassMeasurement()` in `compass-engine.js` returns `aspectMatch.angle` (NOT `angleDeg` or `deg`).
   - **Observed Live Chrome Result (`Live Sun` ↔ `Live Jupiter`, Δλ = `119.48°`):**
     `compassState.measurement.aspectMatch` was `{ name: "Trine", angleDeg: null, orbDeg: 0.5165 }` and `nearestAspect` was `{ name: "Trine", angleDeg: null }` instead of `angleDeg: 120`.
   - **Fix:** Read `raw.aspectMatch.angleDeg ?? raw.aspectMatch.angle ?? raw.aspectMatch.deg` (same for `nearestAspect`) and add a unit test in `heavens/tests/state-sync.test.mjs` passing a real `evaluateCompassMeasurement()` return object directly into `UPDATE_COMPASS`.
2. **`heavens/src/ui/state-bus.js:682-688` + `heavens/src/app.js:3541` — Stale `brassCompass.readout` After Closing Compass:**
   - After closing Brass Compass (`active: false, domain: null`) and entering Guided Tour Ch V, `window.__heavensDebug.getSyncedState()` still reported:
     - `surfaces.brassCompass`: `{ active: false, domain: null, readout: "119.5° sky arc · △ 120° Trine (0.5° orb)" }`
     - `domParity.compassReadout`: `"119.5° sky arc · △ 120° Trine (0.5° orb)"`
   - **Cause:** `markSurfaceSynced("brassCompass", { active: false })` preserves `cur.readout` when `patch.readout` is omitted, and closing Compass hides `#st-compass-readout` without clearing `#compass-sep-deg` / `#compass-aspect-val` text.
   - **Fix:** In `state-bus.js:683-688`, when `nextActive === false`, force `domain: null, readout: ""`; in `app.js`, clear `#compass-sep-deg` and `#compass-aspect-val` when `!readout || !active`.

---

## Non-Blocking Findings (P2–P3) Missed by Tier 1

- **P2 — Rim-Clipped Planet Label in Tier 1's Own Screenshot (`m5_maren_southern_sky.png`):** Direct visual inspection of Tier 1's own `m5_maren_southern_sky.png` (upper-left ~10 o'clock inside the aperture) shows the `MARS` label clipped by the circular aperture border (reads `"RS"`). Tier 1 missed this and reported `PASS` with zero clipping.
- **P2 — Constellation Label Collision in Tier 1's Own Explorer Screenshot (`m5_rowan_explorer_reverify.png`):** Upper-left (~10:30) shows `ARIES` and `TRIANGULUM` colliding (`ARISTRIANGULUM`).
- **P3 — Duplicate Epoch Arrow in Ch V Step 2 Precession Collar:** Live inspection of `guided-collar-portal` in Ch V Step 2 at `t = 0.5s` (`precessionYear === -150`) showed `"150 BCE → 150 BCE → 2026 CE"`.
- **P2 (Re-confirmed from Tier 1) — Elena Timezone Parity:** `SHOWCASE_PERSONAS.elena` hardcodes `tzOffsetStr: "-04:00"`, while browser IANA `America/New_York` accurately resolves `1992-03-28` as `EST (-05:00)` (DST started Apr 5, 1992), shifting Elena's Moon by 30' between Node tests (`9°37'`) and live Chrome (`10°07'`).

---

## Independent Verification & Adversarial Break-Test Matrix Results

| Check | Scope & Method | Measured Evidence | Result |
|---|---|---|---|
| **Test Suite** | `node --test --test-concurrency=2 heavens/tests/*.test.mjs` | **`112 / 112` PASS** (`0` fail, `0` skipped, `2026.8 ms`, exit `0`) | **PASS** |
| **Kyle PII Grep** | `grep -rniE "\bkyle\b\|1991-06-20\|winchester\|june\s+20" heavens/src/ heavens/index.html` | **`0` runtime PII leaks** (only intentional PII-blocker regexes in `scene-directive.js` & `truth-engine.js`, plus legitimate city entries for Winchester, VA in `world-cities.js` & `astrology.js`) | **PASS** |
| **Law 2 Grep** | Comprehensive grep across `heavens/src/` & `heavens/index.html` | Found **unfixed Law 2 coercions** in `planisphere-spandrels.js:349,351`, `constellation-inspector.js:456`, `target-resolver.js:90-91,121,130,133`, `sensors.js`, `sky-sight-dome.js`, `world-location-picker.js` | **FAIL (P1 #1)** |
| **Break-Test A** (Sabotage & Checkpoint Recovery) | Rowan Guided Tour Ch I Step 2 → zoom `2.4×`, pan `(0.05, -0.04)`, isolate `Orion (60)` & `Cassiopeia (14)` → test outside-aperture tap (`x=30, y=450`), midpoint seek (`0.52`), step advance (`#btn-guided-next`), chapter advance (`Ch II`) | Outside tap: `userManualTapOverride: false`, `zoom: 1`, `pan: (0,0)`. Midpoint/Step/Chapter checkpoints ALL reclaimed `userManualTapOverride === false`, cleared stray focus (`selectedTarget: null`), `allSurfacesSynced: true`. Proof: [m5_tier2_checkpoint_recovery.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/qa/m5_proof/m5_tier2_checkpoint_recovery.png) | **PASS** |
| **Break-Test B** (Brass Compass Law 3 + Planetary Aspect) | Real Chrome clicks on `#btn-fs-compass` + canvas hits on `Hercules (40)` & `Sextans (75)` at `offset=+480m`, then quick-pick `Sun` ↔ `Jupiter` at `offset=0` | **Hercules ↔ Sextans:** `mode: "constellation_pair"`, `sepDeg: 102.8740°` (`102.9° ARC`), `eclDelta: null`, `aspectMatch: null`, `nearestAspect: null`, `brassCompass.domain: "astronomy"`, ZERO aspect badge. Proof: [m5_tier2_compass_law3.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/qa/m5_proof/m5_tier2_compass_law3.png). **Sun ↔ Jupiter:** UI drawer renders `△ 120° TRINE (0.5° orb)`, `Δλ = 119.5°`, `hostConName: "Ophiuchus"` — **BUT** `stateBus` dropped `aspectMatch.angleDeg: null` and retained stale `readout` after close. | **PARTIAL / FAIL (P1 #2)** |
| **Break-Test C** (Rapid 5-Persona Stress + Precession Honesty) | Focused `Jupiter` (`entityIndex 105`), clicked real persona pills `Rowan → Elena → Soren → Maren → Kenji → Rowan` at `60ms` intervals; inspected Ch I Step 3 (`Scorpio` wedge), Ch V Steps 1–2 (`Aries` equinox vs drifting stars), live Sun (`266.5°` Sgr vs IAU `Ophiuchus`) | Exact Whole-Sign house sequence on both `selectedTarget.houseNum` and `outerCollar.activeHouse`: **`10 → 11 → 1 → 3 → null → 10`**. `allSurfacesSynced: true` at every step; Kenji `timeUnknown: true, risingSign: null, mcSign: null, housesCount: 0`; Maren `planetNaNs: [], domHasNaN: false`; Precession honesty verified live. | **PASS** |
| **Break-Test D** (Tight Outer-Planet Cluster & Console) | Explorer `PLANETS` view at `offset=0`: western cluster `Moon (10.5°) / Saturn (8.1°) / Neptune (1.6°)` & eastern cluster `Jupiter (147.0°) / Natal Leo MC (149.8°) / Mars (157.4°)`; verified `MAX_EDITORIAL_RETICLE_RADIUS_M = 0.0068` (`6.8 mm`); inspected `list_console_messages(error, warn)` | Zero planet-ring or label overlap in western & eastern clusters; all reticles `<= 6.8 mm`; **`0` console errors, `0` console warnings**. Proof: [m5_tier2_cluster_clearance.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/qa/m5_proof/m5_tier2_cluster_clearance.png) | **PASS** |

---

## Tier 2 Adversarial Proof Artifacts (All Inspected via `read_file`)

1. [m5_tier2_checkpoint_recovery.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/qa/m5_proof/m5_tier2_checkpoint_recovery.png) — Post-sabotage step checkpoint recovery (`1.0×` clean aperture, `EAST HORIZON · RISING SIGN (ASC)` collar, zero stray focus)
2. [m5_tier2_compass_law3.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/qa/m5_proof/m5_tier2_compass_law3.png) — Live Brass Compass `Hercules (Her) ↔ Sextans (Sex)`: exact `102.9° ARC`, `J2000 Great-Circle Geodesic`, `DOMAIN: Pure Astronomy`, zero aspect badge
3. [m5_tier2_cluster_clearance.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/heavens/qa/m5_proof/m5_tier2_cluster_clearance.png) — Tight `Moon/Saturn/Neptune` & `Jupiter/Leo MC/Mars` clusters with zero overlap and `<= 6.8 mm` editorial rings

---

## Final Tier 2 Disposition

- **All P1 blocking defects (P1 #1 Law 2 closures across 6 files, P1 #2 `stateBus` Brass Compass `angleDeg === 120` & close-readout clearing) + Ch V collar typo have been fixed and independently re-verified.**
- **Final QA Tier 2 Verdict:** **`PASS`** — Cleared for **QA Tier 3 (Oversight Enforcer)** final sign-off.

