# Pathfindr Astro Tool — Astronomy & Astrology Accuracy Contract

Authoritative technical specification for target classification, coordinate epochs, spherical math, valid measurement modes, and canonical regression test vectors.
Implemented deterministically by [`heavens/src/ephemeris/compass-engine.js`](./src/ephemeris/compass-engine.js) and verified by [`heavens/tests/compass-accuracy.test.mjs`](./tests/compass-accuracy.test.mjs).

---

## 1. Target Taxonomy

Every target entering the Brass Compass or sky measurement pipeline belongs to exactly one taxonomy class:

| Taxonomy | `pt.kind` Values | `entityIndex` Range | Has Tropical `eclLonDeg`? | Astrological Aspect Eligible? |
| --- | --- | --- | --- | --- |
| `sky_planet` | `"sky"`, `"planet"`, `"angle"`, `"node"` | `100..111` (or `null` for angles) | **Yes** (ephemeris of date) | **Yes** (if finite `eclLonDeg` & valid body/angle) |
| `natal_body` | `"natal"` (or `isNatal: true`) | `null` (or natal placement ID) | **Yes** (birth-chart tropical λ) | **Yes** (if finite `eclLonDeg`) |
| `constellation` | `"constellation"` | `1..88` (`sky_meta.json`) | **Never** (`null`) | **NEVER** |
| `fixed_star` | `"star"`, `"fixed_star"` | `140..255` (or `starIndex`) | Optional / J2000-derived | **NEVER** |
| `sky_point` | `"sky_point"` | `null` | Optional (cursor projection) | **NEVER** |

Valid astrological body & angle names (`ASTROLOGICAL_BODY_NAMES`):
`Sun`, `Moon`, `Mercury`, `Venus`, `Mars`, `Jupiter`, `Saturn`, `Uranus`, `Neptune`, `Pluto`, `Ascendant`, `Descendant`, `Midheaven`, `IC`, `North Node`, `South Node`.

---

## 2. Valid Measurement Matrix

`evaluateCompassMeasurement(ptA, ptB, ctx)` routes every unordered pair `(A, B)` to one deterministic `mode`:

| Pair `(A, B)` | `mode` | `sepDeg` (Great-Circle) | `eclDelta` (Δλ) | `aspectMatch` / `nearestAspect` | Required Readout Metrics |
| --- | --- | --- | --- | --- | --- |
| `sky_planet` ↔ `sky_planet` | `"astrological_aspect"` | Exact J2000 arc | Exact `min(\|Δλ\|, 360-\|Δλ\|)` | Evaluated via `COMPASS_ASPECTS` | Tropical aspect + orb (or nearest major), Δλ, sky arc |
| `sky_planet` ↔ `natal_body` | `"astrological_aspect"` | Exact J2000 arc (when vecs exist) | Exact `min(\|Δλ\|, 360-\|Δλ\|)` | Evaluated via `COMPASS_ASPECTS` | Transit-to-natal aspect + orb, Δλ, sky arc |
| `natal_body` ↔ `natal_body` | `"astrological_aspect"` | Exact J2000 arc (when vecs exist) | Exact `min(\|Δλ\|, 360-\|Δλ\|)` | Evaluated via `COMPASS_ASPECTS` | Natal aspect + orb, Δλ |
| `constellation` ↔ `constellation` | `"constellation_pair"` | Exact J2000 arc | **`null`** | **`null`** | J2000 great-circle arc, J2000 RA/Dec centroids, angular radii, live Alt/Az visibility, factual lore |
| `sky_planet` / `natal_body` ↔ `constellation` | `"body_to_constellation"` | Exact J2000 arc | **`null`** | **`null`** | Great-circle arc to centroid, host-constellation containment check, J2000 RA/Dec, live Alt/Az visibility, factual lore |
| Any pair with `fixed_star` or `sky_point` (not both astrological) | `"sky_geometry"` | Exact J2000 arc | `null` if either is constellation or lacks finite `eclLonDeg`; else finite Δλ | **`null`** | Great-circle arc, J2000 RA/Dec, live Alt/Az visibility |

**Hard Invariants:**
1. If either `ptA` or `ptB` is a `constellation`, `eclDelta === null`, `aspectMatch === null`, `nearestAspect === null`, and `nearestGap === null`.
2. `aspectMatch`, `nearestAspect`, and `nearestGap` are **ALWAYS `null`** unless `mode === "astrological_aspect"`.
3. `toFiniteNumberOrNull(v)` MUST gate every numeric input so `null`, `undefined`, `""`, `"  "`, `false`, `true`, `{}`, `[]`, `NaN`, and `±Infinity` never coerce to `0`.

---

## 3. Data Sources & Coordinate Epochs

| Frame / Epoch | Source | Convention |
| --- | --- | --- |
| **J2000.0 Equatorial Unit Sphere** | `heavens/data/sky_meta.json`, `stars.bin`, `constellations.bin`, `milkyway.bin` | Right-handed unit vector `(ex, ey, ez)`: `ex = cos(δ) cos(α)`, `ey = cos(δ) sin(α)`, `ez = sin(δ)` |
| **Equatorial of Date (Precessed)** | `heavens/src/ephemeris/ephemeris.js` (`buildPrecessionMatrix`, `precessJ2000ToDate`) | IAU 1976 / Meeus Ch. 21 precession `J2000.0 -> jdUtc` |
| **Local Horizontal ENU (Live Sky)** | `buildSkyMatrix(lstDeg, latDeg, jdUtc)` | Column-major 3×3 orthogonal matrix `M = R_eq_to_enu(LST, φ) · R_precess(J2000 -> jdUtc)`; `enu = M · v_J2000` with `enu.x = East`, `enu.y = North`, `enu.z = Up = sin(Alt)` |
| **Tropical Ecliptic of Date (λ, β)** | `computeSolarSystem`, `computePluto`, `computeLunarNodes`, `computeAscendantAndMc` | JPL Standish 1800–2050 elements + Meeus Ch. 47 ELP-2000/82 topocentric Moon + mean obliquity (Meeus Eq. 22.2); `0° = Vernal Equinox (0° Aries)` |

---

## 4. Exact Mathematical Formulas

### 4.1 Great-Circle Angular Separation (Numerically Stable `[0°, 180°]`)
Given normalized J2000 unit vectors $\hat{a}, \hat{b} \in \mathbb{R}^3$:
$$\theta = \operatorname{atan2}\!\left(\|\hat{a} \times \hat{b}\|_2,\; \operatorname{clamp}(\hat{a} \cdot \hat{b}, -1, 1)\right) \cdot \frac{180^\circ}{\pi}$$
Uses `atan2` instead of `acos` to preserve full precision near `0°` and `180°`.

### 4.2 Shortest Tropical Ecliptic Longitude Separation (`[0°, 180°]`)
Given validated finite tropical longitudes $\lambda_A, \lambda_B$ (if either is `null`, return `null`):
$$r = \operatorname{mod360}(\lambda_A - \lambda_B), \qquad \Delta\lambda = \min(r,\; 360^\circ - r)$$

### 4.3 J2000 Unit Vector to Equatorial (RA / Dec)
$$\alpha = \operatorname{mod360}\!\left(\operatorname{atan2}(e_y, e_x) \cdot \frac{180^\circ}{\pi}\right), \qquad \alpha_{\text{hr}} = \frac{\alpha}{15}, \qquad \delta = \arcsin(\operatorname{clamp}(e_z, -1, 1)) \cdot \frac{180^\circ}{\pi}$$

### 4.4 Live Observer Horizon Projection (Column-Major `uSkyMatrix`)
With column-major 9-element array `e` (`M.elements` or `Float32Array(9)`) and J2000 unit vector `(ux, uy, uz)`:
$$\begin{aligned}
\text{enu}_x &= e_0 u_x + e_3 u_y + e_6 u_z \quad (\text{East}) \\
\text{enu}_y &= e_1 u_x + e_4 u_y + e_7 u_z \quad (\text{North}) \\
\text{enu}_z &= e_2 u_x + e_5 u_y + e_8 u_z \quad (\text{Up} = \sin\text{Alt})
\end{aligned}$$
$$\text{Alt} = \operatorname{atan2}\!\left(\text{enu}_z,\; \sqrt{\text{enu}_x^2 + \text{enu}_y^2}\right) \cdot \frac{180^\circ}{\pi}, \qquad \text{Az} = \operatorname{mod360}\!\left(\operatorname{atan2}(\text{enu}_x, \text{enu}_y) \cdot \frac{180^\circ}{\pi}\right)$$
Azimuth convention: `0° = N`, `90° = E`, `180° = S`, `270° = W`. Geometric horizon visibility: `aboveHorizon = (enu_z >= 0)`.

### 4.5 Exact IAU Constellation Boundary Containment (`findIauConstellationForJ2000Vec`)
Host-constellation containment **MUST** use exact spherical winding over the 89 closed J2000 IAU boundary polygons in `heavens/data/sky_meta.json` (`boundaries`, covering all 88 IAU constellations including disjoint Serpens Caput & Serpens Cauda) — **never** a bounding circle (`sepDeg <= angularRadiusDeg`) and **never** a tropical zodiac sign's namesake constellation:
$$W(P) = \sum_{j=0}^{n-1} \operatorname{atan2}\!\left(P \cdot (A_j \times B_j),\; (A_j \cdot B_j) - (P \cdot A_j)(P \cdot B_j)\right), \qquad \text{inside} \iff |W(P)| > \pi$$
Each polygon is accelerated via a bounding-cone pre-check (`dot(P, center) >= cosBound`, max radius `54.79° < 90°`) cached by `WeakMap` on the `boundaries` array reference.

---

## 5. Canonical Verification Test Vectors

### Vector A — Constellation Pair: `Hercules` ↔ `Sextans` (Primary Regression Case)
- Source: `heavens/data/sky_meta.json`
  - **Hercules** (`entityIndex: 40`, `iauCode: "Her"`):
    - `centroidJ2000 = [-0.205369, -0.841805, 0.499188]`
    - `RA = 256.2898°` (`17h 05m`), `Dec = +29.9463°` (`+29° 57'`), `angularRadiusDeg = 20.65°`
  - **Sextans** (`entityIndex: 75`, `iauCode: "Sex"`):
    - `centroidJ2000 = [-0.888642, 0.456694, -0.041789]`
    - `RA = 152.8003°` (`10h 11m`), `Dec = -2.3950°` (`-02° 24'`), `angularRadiusDeg = 8.48°`
- Expected Result:
  - `mode === "constellation_pair"`
  - `sepDeg = 102.8740°` (`102.9° Fixed Sky Arc`, tolerance `±0.05°`)
  - `eclDelta === null`
  - `aspectMatch === null`, `nearestAspect === null`, `nearestGap === null`
  - Observer Alt/Az at Maui Benchmark (`2026-12-13 21:11:15 HST`, `20.7984° N, 156.3319° W`):
    - Hercules: `Alt = -25.10°`, `Az = 320.08° (NW)`, `aboveHorizon = false`
    - Sextans: `Alt = -27.64°`, `Az = 81.62° (E)`, `aboveHorizon = false`

### Vector B — Exhaustive All-Constellation Sweep (88 IAU Regions)
- All $\binom{88}{2} = 3{,}828$ unique constellation pairs from `heavens/data/sky_meta.json`:
  - `mode === "constellation_pair"` for all 3,828 pairs
  - `sepDeg` finite and strictly in `(0°, 180°]`
  - `eclDelta === null` and `aspectMatch === null` for **0 false aspects out of 3,828**

### Vector C — Planet ↔ Constellation: Live `Mars` ↔ `Hercules`
- Source: Maui Benchmark (`2026-12-13 21:11:15 HST`) `Mars` (`eclLonDeg ≈ 156.29°`) vs `Hercules` (`eclLonDeg: null`)
- Expected Result:
  - `mode === "body_to_constellation"`
  - `eclDelta === null`, `aspectMatch === null` (NEVER compares `Mars` to `0° Aries`)
  - Finite `sepDeg` computed directly from J2000 vectors

### Vector D — Verified Ephemeris Planetary & Natal Aspects
- **New Moon Conjunction** (`2026-12-09 00:00 UTC`): `Sun` ↔ `Moon` `Δλ ≈ 0.40°` → `Conjunction` (within `8.0°` orb)
- **Full Moon Opposition** (`2026-12-24 00:00 UTC`): `Sun` ↔ `Moon` `Δλ ≈ 179.11°` → `Opposition` (within `8.0°` orb)
- **Maui Benchmark** (`2026-12-13 21:11:15 HST`):
  - `Venus` ↔ `Mars`: `Δλ ≈ 60.98°` → `Sextile` (`~0.98°` orb)
  - `Mars` ↔ `Uranus`: `Δλ ≈ 93.37°` → `Square` (`~3.37°` orb)
  - `Sun` ↔ `Jupiter`: `Δλ ≈ 115.25°` → `Trine` (`~4.75°` orb)
- **Non-Aspect** (`2026-06-21 00:00 UTC`): `Sun` ↔ `Moon` `Δλ ≈ 79.02°` → `aspectMatch === null`, `nearestAspect.name === "Square"` (`~10.98°` away)
- **Live-to-Natal Transit**: Live `Jupiter` (`2026-12-13 21:11:15 HST`, `147.05°`) ↔ Natal `Sun` (Winchester, VA `1991-06-20 08:30 EDT`, `88.70°`) → `Δλ ≈ 58.35°` → `Sextile` (`~1.65°` orb)
