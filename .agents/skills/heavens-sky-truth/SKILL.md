---
name: heavens-sky-truth
description: >-
  Astronomical and astrological accuracy guardrail for the Pathfindr Astro Tool
  (heavens/). Trigger whenever editing heavens/src/ephemeris/*, sky catalogs,
  natal charts, readings, Leda narration accuracy, compass measurements, or
  heavens/src/render/sky-demo-layer.js.
---

# Pathfindr Astro Tool — Sky Truth & Ephemeris Guardrail

Read `heavens/AGENTS.md` and `heavens/ASTRONOMY_ASTROLOGY_CONTRACT.md` when touching core calculations or target taxonomy. Every edit to sky data or readings must satisfy all four laws:

## Law 1 — Real Data Provenance Only
Every coordinate, angular separation, star, constellation, planet, lunar node, chart angle, and transit must come from verified repo catalogs or ephemeris modules:
- **J2000.0 Catalogs:** `heavens/data/sky_meta.json`, `stars.bin`, `constellations.bin`, `milkyway.bin`
- **Analytical Engines:** `heavens/src/ephemeris/ephemeris.js`, `heavens/src/ephemeris/astrology.js`, `heavens/src/data/constellation-lore.js`
- **Forbidden:** Hand-guessed RA/Dec/ecliptic longitudes, placeholder claims presented as calculations, or `?? 0` coordinate fallbacks.

## Law 2 — Zero Null-to-Zero Coercion
Never use `Number(x)`, `Number(x) || 0`, or `+x` on nullable numeric fields (`eclLonDeg`, `eclLatDeg`, `raDeg`, `decDeg`, `orbDeg`, `angleDeg`, `latDeg`, `lonDeg`, `altDeg`, `azDeg`, `greatCircleDeg`, `eclipticDeltaDeg`).
- Always use `toFiniteNumberOrNull(x)` from `heavens/src/ephemeris/compass-engine.js` so `null`, `""`, `false`, `[]`, `undefined`, and `NaN` return `null` while genuine numeric `0` (`0° Aries`) is preserved.

## Law 3 — Strict Astronomy vs. Astrology Domain Separation
- **Astrological Ecliptic Aspects** (`0°`, `60°`, `90°`, `120°`, `180°`, and minor aspects) apply **only** between two verified astrological targets (`isAstrologicalTarget(pt) === true`: Solar System planets, Ascendant/Descendant/MC/IC, Lunar Nodes, verified natal placements) where **both** carry finite tropical `eclLonDeg`.
- **Constellations (88 IAU), Fixed Stars, and Sky Points** belong strictly to **Astronomy**. They must **never** receive ecliptic aspect badges, aspect psychology blurbs, or `eclDelta` values. Report only true astronomical metrics: J2000 great-circle separation, J2000 RA/Dec, `angularRadiusDeg`, live Alt/Az & horizon state, host-constellation containment, and factual historical lore.

## Law 4 — Single Deterministic Engine & Mandatory Test Gate
- Keep all compass validation, coordinate conversion, aspect eligibility, and domain copy routing inside `heavens/src/ephemeris/compass-engine.js`. Do not duplicate aspect tables or parsing in `app.js` or `sky-demo-layer.js`.
- **Mandatory before handoff:**
  ```bash
  node --test heavens/tests/*.test.mjs
  ```
- **Privacy rule for demos/captures:** Never display Kyle's personal birthday (`6/20/91`) in any demo chart, screenshot, or video render — always use a neutral modern or fictional sample date.
