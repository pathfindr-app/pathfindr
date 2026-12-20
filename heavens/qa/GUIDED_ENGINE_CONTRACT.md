# Map of the Heavens — Guided Instrument Engine & Anti-Reward-Hacking QA Contract

> **Purpose:** This document permanently replaces the weak ad-hoc Guided Tour playback logic and rubber-stamp QA pattern that caused visual omissions, cut-off instrument circles, missing compass draws, dead retrograde animations, missing off-screen planet rim beacons, and unsynced element callouts.
>
> **Mandatory Rule:** Every builder and every QA agent working on Guided Mode MUST verify these invariants directly in real code, Node tests, AND multi-frame Google Chrome captures across **EVERY chapter and step** (never cherry-picking a single beat). Any violation is an automatic **VETO**.

---

## 1. Forensic Root-Cause Register (Closed Permanently)

The previous engine failed the owner's live inspection for 10 concrete structural reasons:
1. **Instrument Cut-Off (`app.js:4753`, `personal-guide-compiler.js:1905, 2022, 2178`):** `camera.zoom` zoomed the entire sky disc to `1.38–1.48x`, slicing off `NORTH / SOUTH / EAST / WEST HORIZON`, the 360° degree rim, and the compass itself.
2. **Bottom Text Crushing the Circle (`index.html:1600`, `styles.css`):** Stacked bottom caption + mini-diagram + chalk notes + scrubber consumed >240px vertically, shrinking the Pathfindr circle; no Full-Screen toggle existed in Guided Mode.
3. **Opaque RPG Callout Boxes Covering Planets & Aspect Lines (`app.js:4804–4850`):** `pinnedCallouts` drew heavy dark bordered boxes directly over Jupiter and aspect vectors.
4. **Missing Live Brass Compass on Aspect Sky Jumps (`personal-guide-compiler.js:1906–1915`, `app.js:6866`):** On March 8 / Dec 7 / Sept 22 / Oct 22 live sky beats, `portal` turned `"off"`, `collar` switched to `"dual_layer"`, and `renderNatalTransitsMode` drew only a thin red line with ZERO Brass Drafting Compass and ZERO exterior dynamic compass vernier.
5. **Angle-to-Angle Flash / Reset / Loop-Back Glitch (`app.js:6610, 7748–7802`):** Frame ticker ran BEFORE `resolveBeatIndexForStep`, and `applyGuidedBeat` reset `sweepFrac: 0.02` + `startAngleDeg: 0`, causing jarring snap-back and double-draw between 60° / 90° / 120° / 180°.
6. **Dead Retrograde Loop & Station Direct (`app.js:6479–6893, 7791`):** Personalized lessons all had `lesson.kind === "natal_transits"`, so `if (lesson.kind === "retrograde")` was dead code, AND `applyGuidedBeatInner`'s directive branch had ZERO `layerMode === "retrograde"` handler—returning early into a static `natal_transits` frame while `renderRetrogradeMode` sat unused. Step 2 (`m4_2`) also set `dimBackground: false` + `clearAllIsolation()`, lighting up all 88 random constellations.
7. **Missing Automatic Below-Horizon Planet-Colored Emissive Rim Indicators (`app.js:6483–6559`):** Rim beacons only fired on hardcoded `m7_2`, NEVER automatically when a real-date jump or spotlighted planet (e.g., Live Jupiter in Virgo on Oct 22, 2027) had `enuZ <= 0.02`.
8. **Precession Without Clock, Rim Drift, or Unclipped Circle (`app.js:6748–6776`, `sky-demo-layer.js:1781`):** Hardcoded `animateSweep: false` and `showRimHighlight: false`, drew pole caliper legs off into NE no-man's-land instead of locking the drift arc to the circular instrument rim, lacked a legible live Epoch Clock (`150 BCE → 2026 CE`), and failed to update on scrub (`lesson.kind === "precession"` dead check).
9. **Dead Four Elements Sync (`app.js:6730–6746, 7825`):** Hardcoded `activeSignIndex: -1`, passed ZERO natal placements/planets to `renderElementsMode`, never lit up spoken planets (`Venus`, `Mars`, `Pluto`, `Jupiter`, `Uranus`, `Moon`, `Saturn`) or their constellations, and had no synced Natal Magic Square.
10. **Missing "For Me (You)" vs "For Someone Else (Name)" Toggle:** Repeated `"Elena's"` robotically even when reading one's own chart.

---

## 2. Non-Negotiable Mechanical Engine Invariants

### Invariant 1 — The Full Pathfindr Instrument Is Always Visible & Unclipped
- During Guided Mode, the **entire circular Pathfindr instrument** (all 4 cardinal horizons `NORTH / SOUTH / EAST / WEST HORIZON`, full 360° degree ticks, double archival rim, and exterior dynamic collar arcs) MUST remain **100% unclipped inside the viewport** (`zoom` for Guided Mode defaults and locks to `1.0` so the circle is NEVER sliced off!).
- **Desktop Side-Wing Layout (`>= 1024px`):**
  - **Center Stage:** Full unclipped circular Pathfindr instrument enlarged to occupy >= 68% of viewport height (`>= 620px` at `1440×900`) with zero bottom-bar overlap.
  - **Left Archival Wing:** Clean chapter/step readout, narration caption, compact scrub/transport controls, and **"For Me (You)" / "For Someone Else"** pronoun switch.
  - **Right Archival Wing:** Live **Pathfindr Chronometer / Epoch Clock** (always showing current date, time/era, and ticking smoothly during time-lapses, retrogrades, and `150 BCE → 2026 CE` precession), **Shirt-Style Natal Magic Square** (all natal planets/signs/elements glowing in real time as narration speaks them), and compact live geometry/angle formula readout.
- **Full-Screen Guided Mode Toggle:** Top bar exposes a clean Full-Screen toggle (`F` / button) that expands the Pathfindr instrument even further while preserving clean floating minimal controls and one-click exit.

### Invariant 2 — Live Dynamic Brass Compass on EVERY Aspect Beat & Smooth Monotonic Transitions
- On **EVERY** aspect beat (`0°`, `60°`, `90°`, `120°`, `180°`) — BOTH the geometric compass explanation beat AND the real-date sky jump beat (`March 8`, `Dec 7`, `Sept 22`, `Oct 22`, etc.):
  - `sky-demo-layer.js` MUST draw the **live Brass Drafting Compass / Protractor** anchored to the real planet/degree positions on the star map (tapered brass legs + graduated protractor arc + 90° right-angle corner for Square + mirror diameter & fulcrum for Opposition + 5°/15° ticks).
  - The **exterior instrument collar** MUST simultaneously mirror the live aspect angle, vertex markers, degree numerals, and formula on the outer rim (`aspect_vernier` / `dual_aspect_compass`) in the active theme's archival engraving palette.
- **Zero Flash / Reset / Loop-Back:**
  - `resolveBeatIndexForStep` runs **BEFORE** portal/collar animation updates every frame.
  - Consecutive aspect angles (`0° → 60° → 90° → 120° → 180°`) interpolate monotonically from `lastRenderedAngleDeg` to `targetAngleDeg` — NEVER snapping back to `0°` or double-drawing!
- **Zero Opaque RPG Callout Boxes Covering the Sky:** Remove heavy boxed `pinnedCallouts` covering planets/loops; use clean boxless archival typography (`EB Garamond`) + minimal hairline leader ticks on the rim/side wings.

### Invariant 3 — Automatic Planet-Colored Emissive Rim Indicators for Every Off-Horizon Target
- Whenever ANY active/spoken target planet (`focusedPlanetObj`, `rdRes.liveObj`, aspect beam endpoint, retrograde body, or element natal placement) has `enuZ <= 0.02` (below the horizon):
  - The engine **AUTOMATICALLY** activates a **planet-colored emissive rim glow band** along the instrument's outer circle at its exact azimuth bearing (`engine.setHorizonPull` + `sky-demo-layer` broad emissive rim arc), AND
  - Renders the **canonical planet symbol (`☉ ☽ ☿ ♀ ♂ ♃ ♄ ♅ ♆ ♇`) in its canonical planet color** on the exterior instrument rim with a clear bearing/track indicator (*e.g., `♃ JUPITER · VIRGO · BELOW HORIZON`*).
- Never leave a spoken planet invisible with zero rim indicator.

### Invariant 4 — Real Animated Retrograde S-Loop & Station Direct
- Both `m4_1` (Retrograde Decoded — real date e.g. Dec 19, 2026 Jupiter ℞ in Leo) and `m4_2` (Station Direct) MUST dispatch `mode: "retrograde"` in `sky-demo-layer.js` using a **real computed 150-day J2000 orbital S-loop path** for `rxEv.planet` around `rxEv.iso`!
  - `m4_1` Beat 1: Animates the planet visibly gliding backward along the luminous cinnabar retrograde segment of its S-loop against its host zodiac constellation (e.g., Leo), with the Chronometer Clock ticking through the retrograde dates and ZERO pillbox hiding Jupiter.
  - `m4_2` Beat 0 & 1: Animates `clampPhase: "station_dir"` — the planet pauses at the Station Direct diamond and glides forward again along the golden prograde track, keeping ONLY the relevant zodiac constellation focused (NEVER lighting up all 88 random constellations!).

### Invariant 5 — Instrument-Locked Precession Drift & Live Epoch Clock
- Precession (`m5_1`, `m5_2`) locks `zoom = 1.0` (entire circular instrument visible), disables stray off-rim pole calipers (`showPoleCaliper: false`), enables `animateSweep: true` and `showRimHighlight: true`, marks **`0° ARIES · VERNAL EQUINOX`** cleanly on the instrument rim, shows ONLY zodiac constellations (`zodiac_belt` / `["Aries", "Pisces"]` + owner's Sun constellation), and smoothly ticks BOTH the **live Epoch Clock (`150 BCE → 2026 CE`)** and the **~30° rim drift arc** during playback AND scrubbing!

### Invariant 6 — Word/Cue-Synced Four Elements, Constellations & Natal Magic Square
- Every Elements beat (`m6_1`, `m6_2`) attaches the real natal placements belonging to the spoken element (`planets`, `lonDeg`, `sign`, `constellation`) PLUS timed `entityCues` matching the spoken text (`Water: Venus in Pisces, Mars in Pisces, Pluto in Scorpio`; `Earth: Jupiter in Virgo, Uranus in Capricorn`; `Air: Moon in Aquarius, Saturn in Aquarius`; `Fire: ...`).
- `renderElementsMode` renders every active element's natal placements with **enlarged canonical planet symbols + legible map labels** (or automatic planet-colored emissive rim beacons if below horizon), lights up ONLY the spoken element's zodiac constellations (hiding unrelated non-zodiac clutter), and illuminates the matching cells inside the **Right-Wing Natal Magic Square** in real time!

### Invariant 7 — Pronoun Personalization ("For Me" vs "For Someone Else")
- Expose an explicit **"For Me (You)" / "For Someone Else"** toggle in the Guided UI & Personalize drawer.
- `compilePersonalizedGuide(..., { readingFor: "self" | "other" })` switches narration cleanly between natural second-person (`"your birth Sun in Aries"`, `"your sky on March 8, 2027"`, `"you"`) and third-person (`"Elena's birth Sun in Aries"`).

### Invariant 8 — Theme Cohesion Across All Dynamic Overlays
- Every dynamic element (Exterior Collar, Clock, Magic Square, Aspect Compass, Emissive Rim Indicators, In-Circle Portals) adapts cleanly to the active theme palette (dark parchment/archival themes AND light-paper `ARCHIVAL_SUN`).

---

## 3. Fresh 3-Tier Adversarial + "Piece of Paper" Pedagogy QA Protocol

All previous QA agents are retired. Release sign-off requires a **brand-new, context-free 3-tier QA team**:
1. **QA Tier 1 — Mechanical Invariant & Engine Auditor:** Runs full Node tests (including new invariant suites), inspects source code for Law 1–4 compliance, verifies monotonic angle progression, verifies non-zero animation deltas on Retrograde & Precession, and verifies automatic off-horizon rim beacons on Oct 22 Jupiter & Elements.
2. **QA Tier 2 — "Piece of Paper" Pedagogy & Full-Chapter Chrome Auditor:** Captures and inspects real Google Chrome screenshots across **EVERY SINGLE CHAPTER (Ch I–VII)** on Elena (`1440×900` desktop + `390×844` mobile + `ARCHIVAL_SUN` light paper + "For Me" mode + Full-Screen Guided Mode). For every beat asks: *"If I handed a human a piece of paper to reproduce this measurement/concept, is the full instrument unclipped, is the compass anchored and legible, is the spoken planet/constellation/element clearly lit up, is the clock readable, and is the theme cohesive?"*
3. **QA Tier 3 — Anti-Reward-Hacking Oversight Enforcer:** Independently audits both Tier 1 and Tier 2, re-opens raw screenshots and DOM telemetry, rejects any hand-waving or skipped chapters, and holds final **PASS / VETO** authority before deployment.
