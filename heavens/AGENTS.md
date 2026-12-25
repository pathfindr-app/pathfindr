# Pathfindr Astro Tool — Engineering & Astronomical Accuracy Laws

Mandatory ruleset for **every agent and developer** editing anything inside `heavens/` (the internal codebase/route for the **Pathfindr Astro Tool**; never use the retired name `"Map of the Heavens"` in public copy or docs).
These rules are non-negotiable and exist because silent type coercion and domain conflation previously produced false astrological claims (for example, coercing `eclLonDeg: null` on Hercules and Sextans into `0° Aries` and reporting a bogus `"0° Conjunction"`).

---

## Strict Law 1 — Real Data Provenance

Every sky coordinate, angular separation, star, constellation, planet position, lunar node, chart angle, and transit **MUST** come from verified astronomical catalogs or analytical ephemeris modules inside `heavens/`:

- **Catalogs (J2000.0 canonical unit sphere):**
  - `heavens/data/sky_meta.json` (88 IAU constellations with `entityIndex 1..88`, `iauCode`, `centroidJ2000`, `angularRadiusDeg`, `labelPocketsJ2000`; named stars)
  - `heavens/data/stars.bin` (`HSTR` Hipparcos/bright star J2000 vectors, magnitudes, B-V color indices)
  - `heavens/data/constellations.bin` (`HCON` J2000 artwork strokes)
  - `heavens/data/milkyway.bin` (`HMWY` J2000 stipple density)
- **Analytical Ephemeris & Astrology:**
  - `heavens/src/ephemeris/ephemeris.js` (IAU 1976 / Meeus Ch. 7, 12, 21, 22 / JPL Standish 1800–2050 orbital elements / Meeus Ch. 47 ELP-2000/82 topocentric Moon / column-major `buildSkyMatrix`)
  - `heavens/src/ephemeris/astrology.js` (exact eastern-horizon Ascendant, upper-meridian Midheaven, True & Mean Lunar Nodes, Whole-Sign houses, natal aspects, station bisection)
  - `heavens/src/data/constellation-lore.js` (factual historical and cross-cultural constellation provenance)

**Prohibited:**
- Zero hand-guessed RA/Dec, ecliptic longitudes, or separation angles.
- Zero placeholder copy presented as calculated astronomical or astrological data.
- Zero synthetic fallback coordinates (`?? 0`) when a real catalog vector or ecliptic longitude is absent.

---

## Strict Law 2 — Zero Null-to-Zero Coercion

JavaScript's `Number(null) === 0`, `Number("") === 0`, `Number(false) === 0`, and `Number([]) === 0` are **forbidden** on astronomical and astrological fields.

- **BANNED:** Bare `Number.isFinite(Number(x))`, `Number(x) || 0`, or `+x` on any nullable numeric field:
  - `eclLonDeg`, `eclLatDeg`, `raDeg`, `decDeg`, `orbDeg`, `angleDeg`, `latDeg`, `lonDeg`, `altDeg`, `azDeg`, `greatCircleDeg`, `eclipticDeltaDeg`.
- **MANDATORY:** Always use `toFiniteNumberOrNull(x)` from `heavens/src/ephemeris/compass-engine.js`.
  - Rejects `null`, `undefined`, booleans, objects, arrays, empty or whitespace-only strings, `NaN`, `Infinity`, and `-Infinity` by returning `null`.
  - Normalizes `-0` to `0`.
  - Preserves legitimate `0` (for example, `0° Aries` or `0°` declination) **only** when the input is genuinely numeric `0` or `"0"`.

---

## Strict Law 3 — Strict Astronomy vs. Astrology Domain Separation

The Pathfindr Astro Tool unites rigorous positional astronomy with classical Western tropical astrology. The two domains **must never bleed into one another**:

1. **Astrological Ecliptic Aspects (Astrology Domain):**
   - Major aspects (`0° Conjunction`, `60° Sextile`, `90° Square`, `120° Trine`, `180° Opposition`) and minor aspects (`30°`, `45°`, `72°`, `135°`, `150°`) are **ONLY** valid between two astrological targets (`isAstrologicalTarget(pt) === true`):
     - Solar System bodies (`Sun`, `Moon`, `Mercury`, `Venus`, `Mars`, `Jupiter`, `Saturn`, `Uranus`, `Neptune`, `Pluto`)
     - Chart angles (`Ascendant`, `Descendant`, `Midheaven`, `IC`)
     - Lunar Nodes (`North Node`, `South Node`)
     - Verified natal chart placements carrying `kind: "natal"` or `isNatal: true`
   - **BOTH** targets must carry verified, finite tropical ecliptic longitudes (`toFiniteNumberOrNull(pt.eclLonDeg) !== null`).

2. **Constellations, Fixed Stars, and Generic Sky Points (Astronomy Domain):**
   - The 88 IAU constellations are fixed celestial-sphere regions, **not** zodiac signs and **not** planetary aspect bodies.
   - Constellations (`kind: "constellation"` or `entityIndex 1..88`), fixed stars (`kind: "star" | "fixed_star"`), and arbitrary sky points (`kind: "sky_point"`) **MUST NEVER** receive:
     - Ecliptic aspect badges (`Conjunction`, `Sextile`, `Square`, `Trine`, `Opposition`, etc.)
     - Planetary aspect psychology blurbs (`"Merges both energies..."`, etc.)
     - Ecliptic longitude delta (`eclDelta`) when either endpoint is a constellation (`eclDelta` MUST remain `null`).
   - Between constellations (or planet ↔ constellation), report **true astronomical metrics only**:
     - Exact J2000 great-circle angular separation: `atan2(|vA x vB|, vA · vB)`
     - J2000 Right Ascension & Declination centroids (`j2000VecToEquatorial`)
     - Angular span radius (`angularRadiusDeg` from `sky_meta.json`)
     - Live observer Altitude, Azimuth, compass bearing, and above/below-horizon status (`projectJ2000ToLiveAltAz`)
     - Host-constellation containment when applicable
     - Factual historical/astronomical lore from `heavens/src/data/constellation-lore.js`

See [ASTRONOMY_ASTROLOGY_CONTRACT.md](./ASTRONOMY_ASTROLOGY_CONTRACT.md) for the complete target taxonomy, measurement matrix, equations, and canonical test vectors.

---

## Strict Law 4 — Single Deterministic Engine & Mandatory Test Gate

- **Single Engine:** All Brass Compass numeric validation, coordinate conversion, aspect eligibility checks, measurement evaluation, and domain-specific readout copy routing live exclusively in:
  - `heavens/src/ephemeris/compass-engine.js`
- UI controllers (`heavens/src/app.js`) and WebGL overlay renderers (`heavens/src/render/sky-demo-layer.js`) **MUST NOT** re-implement parallel aspect tables, ad-hoc `Number(x)` parsing, or separate aspect copy branches.
- **Mandatory Verification Gate:** Every PR or edit touching any of:
  - `heavens/src/ephemeris/*`
  - `heavens/src/render/sky-demo-layer.js`
  - `heavens/src/app.js` (compass, ephemeris, or chart flows)
  **MUST** execute and pass the full Heavens test suite before handoff:

```bash
node --test heavens/tests/*.test.mjs
```

No visual or functional claim is valid if any unit test or static determinism guardrail fails.
