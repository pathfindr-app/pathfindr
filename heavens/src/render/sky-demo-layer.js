/**
 * Map of the Heavens — Live 3D WebGL On-Map Educational Demo & Aspect/Retrograde Overlay Layer
 * ============================================================================================
 * Renders museum-grade illuminated celestial overlays directly on the live 3D sky disc
 * (projected dynamically through `uSkyMatrix` at 60fps, strictly clipped to `r <= 0.992`,
 * positioned cleanly above `planets` and below `typography`):
 *
 *   1. `mode: "aspect"`         — True Ecliptic arc + glowing geometric chord + radial spokes +
 *                                 pulsing endpoint beacons (with Horizon Rim Directional Beacons
 *                                 at exact azimuth on `r = 0.985` if an endpoint is below horizon!).
 *   2. `mode: "retrograde"`     — Real 150-day 3D Retrograde S-Loop across the constellations
 *                                 (burnished gold prograde entry/exit + luminous cinnabar retrograde
 *                                 arc + Station ℞ / Station Direct diamonds + animated glowing planet
 *                                 beacon with live narration phase `getState().phase`).
 *   3. `mode: "precession"`     — Luminous 30° Tropical Zodiac sector band along the live Ecliptic
 *                                 with glowing boundary gates revealing the ~24° shift vs star figures.
 *   4. `mode: "elements"`       — Glowing Elemental Grand Trine triangle connecting the 3 ecliptic
 *                                 midpoints of Fire / Earth / Air / Water across the live sky.
 *   5. `mode: "natal_transits"` — Warm gold Natal Ecliptic anchors + luminous cyan live transiting
 *                                 beacons + glowing connecting aspect beams!
 *
 * Zero per-frame BufferGeometry allocations: pre-allocated dynamic typed arrays updated in-place!
 * Strictly isolated under `heavens/src/render/`.
 */

import * as THREE from "../../../vendor/three.module.js";
import { SHEET, uvToMeters } from "../contracts.js";
import {
  buildPrecessionNutationMatrix,
  computeDeltaTSec,
  trueObliquityDeg,
} from "../ephemeris/ephemeris.js";
import {
  classifyCompassTarget,
  computeEclipticDeltaDeg,
  getAspectTone,
  isAstrologicalTarget,
  toFiniteNumberOrNull,
} from "../ephemeris/compass-engine.js";
import { getCanonicalPlanetRgb } from "../data/celestial-tokens.js";

const DEG2RAD = Math.PI / 180.0;
const J2000_JD = 2451545.0;
const RETRO_PERIOD = 9.0;

function resolveEpochObliquityDeg(jdUtc = null) {
  const validJd = toFiniteNumberOrNull(jdUtc);
  if (validJd === null) return trueObliquityDeg(J2000_JD);
  const jdTt = validJd + computeDeltaTSec(validJd) / 86400.0;
  return trueObliquityDeg(jdTt);
}

// Hard editorial ceiling for any planet/natal reticle or focus perimeter trace (<= 6.8 mm; zero oversized shockwaves!)
export const MAX_EDITORIAL_RETICLE_RADIUS_M = 0.0068;

// Tarot & Illuminated Engraving Linear-Space Colors
const COL_GOLD = [0.98, 0.80, 0.34];
const COL_GOLD_SOFT = [0.85, 0.65, 0.28];
const COL_CYAN = [0.36, 0.92, 1.00];
const COL_CYAN_SOFT = [0.22, 0.72, 0.90];
const COL_CYAN_LIGHT_PAPER = [0.09, 0.365, 0.480];
const COL_EMBER = [0.98, 0.32, 0.20];
const COL_EMBER_SOFT = [0.92, 0.44, 0.24];
const COL_WHITE_HOT = [1.00, 0.96, 0.84];

function resolveLiveCyanRgb(presetId) {
  const key = String(presetId || "ASA_SMITH_1850").toUpperCase();
  if (key === "ARCHIVAL_SUN") return COL_CYAN_LIGHT_PAPER;
  if (key === "ROSE_AMETHYST" || key === "COSMIC_ROSE") return [0.92, 0.72, 0.88];
  if (key === "CELESTIAL_EMERALD" || key === "COSMIC_EMERALD") return [0.46, 0.92, 0.78];
  return COL_CYAN;
}

const PRESET_PALETTES = Object.freeze({
  ASA_SMITH_1850: Object.freeze({
    primary: [0.791, 0.540, 0.188],
    core:    [0.888, 0.799, 0.624],
    accent:  [0.584, 0.451, 0.246],
    ember:   [0.694, 0.122, 0.065],
  }),
  AHSOKA_HOLO: Object.freeze({
    primary: [0.905, 0.624, 0.156],
    core:    [0.716, 0.807, 0.913],
    accent:  [0.150, 0.761, 1.000],
    ember:   [0.913, 0.109, 0.048],
  }),
  GILDED_OBSIDIAN: Object.freeze({
    primary: [0.939, 0.591, 0.102],
    core:    [1.000, 0.871, 0.552],
    accent:  [0.624, 0.275, 0.042],
    ember:   [1.000, 0.122, 0.047],
  }),
  ROSE_AMETHYST: Object.freeze({
    primary: [0.960, 0.720, 0.860],
    core:    [1.000, 0.960, 0.985],
    accent:  [0.880, 0.580, 0.840],
    ember:   [0.950, 0.320, 0.480],
  }),
  DUNE_TAROT: Object.freeze({
    primary: [0.930, 0.620, 0.160],
    core:    [0.990, 0.860, 0.540],
    accent:  [0.140, 0.680, 1.000],
    ember:   [0.960, 0.260, 0.060],
  }),
  CELESTIAL_EMERALD: Object.freeze({
    primary: [0.890, 0.830, 0.620],
    core:    [0.980, 0.950, 0.860],
    accent:  [0.540, 0.880, 0.740],
    ember:   [0.920, 0.280, 0.160],
  }),
  COSMIC_ROSE: Object.freeze({
    primary: [0.960, 0.720, 0.860],
    core:    [1.000, 0.960, 0.985],
    accent:  [0.880, 0.580, 0.840],
    ember:   [0.950, 0.320, 0.480],
  }),
  COSMIC_EMERALD: Object.freeze({
    primary: [0.890, 0.780, 0.440],
    core:    [0.980, 0.950, 0.820],
    accent:  [0.320, 0.880, 0.680],
    ember:   [0.920, 0.280, 0.160],
  }),
  CELESTIAL_SKY: Object.freeze({
    primary: [0.960, 0.985, 1.000],
    core:    [1.000, 0.992, 0.920],
    accent:  [1.000, 0.910, 0.620],
    ember:   [0.960, 0.420, 0.340],
  }),
  ARCHIVAL_SUN: Object.freeze({
    primary: [0.220, 0.155, 0.075],
    core:    [0.140, 0.095, 0.045],
    accent:  [0.090, 0.365, 0.480],
    ember:   [0.680, 0.180, 0.105],
  }),
});

function smoothstepAsc(edge0, edge1, x) {
  const t = Math.max(0.0, Math.min(1.0, (x - edge0) / Math.max(1e-6, edge1 - edge0)));
  return t * t * (3.0 - 2.0 * t);
}

const ELEMENT_COLORS = Object.freeze({
  Fire:  [1.00, 0.56, 0.18],
  Earth: [0.84, 0.70, 0.32],
  Air:   [0.42, 0.92, 1.00],
  Water: [0.26, 0.72, 0.96],
});

const ELEMENT_MIDPOINTS_DEG = Object.freeze({
  Fire:  [15, 135, 255],
  Earth: [45, 165, 285],
  Air:   [75, 195, 315],
  Water: [105, 225, 345],
});

function mod360(d) {
  const r = d % 360.0;
  return r < 0 ? r + 360.0 : r;
}

function shortestArcDeg(aDeg, bDeg) {
  const a = toFiniteNumberOrNull(aDeg);
  const b = toFiniteNumberOrNull(bDeg);
  if (a === null || b === null) return 0;
  let d = Math.abs(mod360(a) - mod360(b));
  if (d > 180.0) d = 360.0 - d;
  return d;
}

const TROPICAL_SIGN_NAMES = Object.freeze([
  "Aries",
  "Taurus",
  "Gemini",
  "Cancer",
  "Leo",
  "Virgo",
  "Libra",
  "Scorpio",
  "Sagittarius",
  "Capricorn",
  "Aquarius",
  "Pisces",
]);

/**
 * Compute the exact 30° Western Tropical Ecliptic wedge spec for a verified ecliptic longitude.
 * Strictly obeys Law 2 (`toFiniteNumberOrNull`): non-finite / nullish / blank inputs return `null`
 * instead of coercing to 0° Aries. Legitimate `0` / `"0"` / `-0` preserves Aries `[0°, 30°]`.
 */
export function computeTropicalWedgeSpec(eclLonDeg, opts = {}) {
  const lon = toFiniteNumberOrNull(eclLonDeg);
  if (lon === null) return null;
  let normLon = mod360(lon);
  if (normLon >= 360.0 || Object.is(normLon, -0)) normLon = 0.0;
  const signIndex = Math.floor(normLon / 30.0) % 12;
  const startDeg = signIndex * 30;
  const spanDeg = 30;
  const endDeg = startDeg + spanDeg;
  const degInSign = normLon - startDeg;
  const spec = {
    signIndex,
    signName: (opts && typeof opts.signName === "string" && opts.signName.trim())
      ? opts.signName.trim()
      : TROPICAL_SIGN_NAMES[signIndex],
    startDeg,
    endDeg,
    spanDeg,
    degInSign,
  };
  if (opts && typeof opts === "object") {
    if (typeof opts.tone === "string" && opts.tone.trim()) {
      spec.tone = opts.tone.trim();
    }
    const alpha = toFiniteNumberOrNull(opts.alpha);
    if (alpha !== null) {
      spec.alpha = Math.max(0.0, Math.min(1.0, alpha));
    }
    if (typeof opts.showTicks === "boolean") spec.showTicks = opts.showTicks;
    if (typeof opts.showGates === "boolean") spec.showGates = opts.showGates;
  }
  return spec;
}

/**
 * Convert tropical-of-date ecliptic longitude (degrees, lat = 0) into a J2000 equatorial unit
 * vector `[ex, ey, ez]` using the exact transpose (inverse) of the composite precession-nutation
 * matrix `(N * P)^T = P^T * N^T` so multiplying by `uSkyMatrix (= E * N * P)` yields exact
 * `E * v_date` (< 0.0001° on the Ecliptic!).
 */
export function eclipticLonToJ2000Vec(lonDeg, jdUtc = null, obliquityDeg = null, precMatOverride = null) {
  const safeLon = toFiniteNumberOrNull(lonDeg);
  if (safeLon === null) return null;
  const safeObl = toFiniteNumberOrNull(obliquityDeg) ?? resolveEpochObliquityDeg(jdUtc);
  const lam = mod360(safeLon) * DEG2RAD;
  const oblRad = safeObl * DEG2RAD;
  const cl = Math.cos(lam);
  const sl = Math.sin(lam);
  const dx = cl;
  const dy = sl * Math.cos(oblRad);
  const dz = sl * Math.sin(oblRad);
  const P = precMatOverride || buildPrecessionNutationMatrix(jdUtc);
  // Column-major orthogonal transpose (N * P)^T: row k of (NP)^T is col k of NP
  return [
    P[0] * dx + P[1] * dy + P[2] * dz,
    P[3] * dx + P[4] * dy + P[5] * dz,
    P[6] * dx + P[7] * dy + P[8] * dz,
  ];
}

/**
 * Project J2000 unit vector through Three.js column-major `Matrix3` (`skyMatrix`) into
 * stereographic disc UV + physical sheet meters. Also returns exact azimuth rim anchor
 * on `r = 0.985` when the point is currently below the local horizon (`enuZ < 0`)!
 */
function projectVecThroughSky(vec, M) {
  if (!vec || !M || !M.elements) return null;
  const e = M.elements;
  const ex = vec[0], ey = vec[1], ez = vec[2];
  const enuX = e[0] * ex + e[3] * ey + e[6] * ez;
  const enuY = e[1] * ex + e[4] * ey + e[7] * ez;
  const enuZ = e[2] * ex + e[5] * ey + e[8] * ez;

  const horizLen = Math.hypot(enuX, enuY) || 1e-6;
  const rimU = (-enuX / horizLen) * 0.985;
  const rimV = (enuY / horizLen) * 0.985;
  const [rimXM, rimYM] = uvToMeters(rimU, rimV);

  if (enuZ < 0.0) {
    return {
      visible: false,
      enuZ,
      u: rimU,
      v: rimV,
      r: 0.985,
      xM: rimXM,
      yM: rimYM,
      rimU,
      rimV,
      rimXM,
      rimYM,
    };
  }
  const inv = 1.0 / (1.0 + enuZ);
  const u = -enuX * inv;
  const v = enuY * inv;
  const r = Math.hypot(u, v);
  const clampedR = Math.min(r, 0.988);
  const s = r > 1e-6 ? clampedR / r : 1.0;
  const [xM, yM] = uvToMeters(u * s, v * s);
  return {
    visible: r <= 0.992,
    enuZ,
    u: u * s,
    v: v * s,
    r: clampedR,
    xM,
    yM,
    rimU,
    rimV,
    rimXM,
    rimYM,
  };
}

/**
 * Reusable pre-allocated triangle-mesh builder for glowing ribbons, rings, diamonds & chevrons.
 */
function createDynamicOverlayBuffer(maxTris = 6400) {
  const maxVerts = maxTris * 3;
  const positions = new Float32Array(maxVerts * 3);
  const colors = new Float32Array(maxVerts * 4); // RGBA linear + alpha

  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  const colAttr = new THREE.BufferAttribute(colors, 4);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  colAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute("position", posAttr);
  geo.setAttribute("aColor", colAttr);
  geo.setDrawRange(0, 0);

  let vCursor = 0;
  let rimBeaconDrawn = false;

  function reset() {
    vCursor = 0;
    rimBeaconDrawn = false;
  }

  function pushTri(ax, ay, bx, by, cx, cy, rgb, alpha) {
    if (vCursor + 3 > maxVerts) return;
    const p3 = vCursor * 3;
    positions[p3] = ax;     positions[p3 + 1] = ay;     positions[p3 + 2] = 0;
    positions[p3 + 3] = bx; positions[p3 + 4] = by;     positions[p3 + 5] = 0;
    positions[p3 + 6] = cx; positions[p3 + 7] = cy;     positions[p3 + 8] = 0;
    const c4 = vCursor * 4;
    for (let k = 0; k < 3; k++) {
      colors[c4 + k * 4] = rgb[0];
      colors[c4 + k * 4 + 1] = rgb[1];
      colors[c4 + k * 4 + 2] = rgb[2];
      colors[c4 + k * 4 + 3] = alpha;
    }
    vCursor += 3;
  }

  function pushQuad(ax, ay, bx, by, cx, cy, dx, dy, rgb, alpha) {
    pushTri(ax, ay, bx, by, cx, cy, rgb, alpha);
    pushTri(ax, ay, cx, cy, dx, dy, rgb, alpha);
  }

  function addSegment(x0, y0, x1, y1, halfW, rgb, alpha) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) return;
    const nx = (-dy / len) * halfW;
    const ny = (dx / len) * halfW;
    pushQuad(
      x0 + nx, y0 + ny,
      x0 - nx, y0 - ny,
      x1 - nx, y1 - ny,
      x1 + nx, y1 + ny,
      rgb,
      alpha
    );
  }

  /**
   * Add a softly glowing hairline ribbon segment (delicate outer aura + crisp engraved core).
   */
  function addGlowSegment(x0, y0, x1, y1, coreHalfW, rgb, alpha) {
    addSegment(x0, y0, x1, y1, coreHalfW * 1.85, rgb, alpha * 0.16);
    addSegment(x0, y0, x1, y1, coreHalfW, rgb, alpha);
  }

  function addDashedSegment(x0, y0, x1, y1, dashLen, gapLen, halfW, rgb, alpha, glow = false) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const total = Math.hypot(dx, dy);
    if (total < 1e-5) return;
    const step = dashLen + gapLen;
    for (let s = 0; s < total; s += step) {
      const t0 = s / total;
      const t1 = Math.min(total, s + dashLen) / total;
      const ax = x0 + dx * t0, ay = y0 + dy * t0;
      const bx = x0 + dx * t1, by = y0 + dy * t1;
      if (glow) {
        addSegment(ax, ay, bx, by, halfW * 1.9, rgb, alpha * 0.22);
      }
      addSegment(ax, ay, bx, by, halfW, rgb, alpha);
    }
  }

  function addRing(cx, cy, radius, halfW, rgb, alpha, segs = 32) {
    const rOut = radius + halfW;
    const rIn = Math.max(0.0001, radius - halfW);
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0);
      const c1 = Math.cos(a1), s1 = Math.sin(a1);
      pushQuad(
        cx + rIn * c0, cy + rIn * s0,
        cx + rOut * c0, cy + rOut * s0,
        cx + rOut * c1, cy + rOut * s1,
        cx + rIn * c1, cy + rIn * s1,
        rgb,
        alpha
      );
    }
  }

  function addDisc(cx, cy, radius, rgb, alpha, segs = 20) {
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      pushTri(
        cx, cy,
        cx + radius * Math.cos(a0), cy + radius * Math.sin(a0),
        cx + radius * Math.cos(a1), cy + radius * Math.sin(a1),
        rgb,
        alpha
      );
    }
  }

  function addDiamond(cx, cy, rOuter, strokeW, rgb, alpha, filled = false) {
    const pts = [
      [cx, cy + rOuter],
      [cx + rOuter, cy],
      [cx, cy - rOuter],
      [cx - rOuter, cy],
    ];
    if (filled) {
      pushQuad(pts[0][0], pts[0][1], pts[1][0], pts[1][1], pts[2][0], pts[2][1], pts[3][0], pts[3][1], rgb, alpha);
    } else {
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        addSegment(pts[i][0], pts[i][1], pts[j][0], pts[j][1], strokeW * 0.5, rgb, alpha);
      }
    }
  }

  /**
   * Pin a directional beacon on the horizon rim (`r = 0.985`) pointing outward along azimuth
   * when an aspect/trine target is just below the local horizon! Smoothly fades out when
   * deep below horizon (`enuZ < -0.32`) to eliminate nadir azimuth-whip artifacts!
   */
  function addHorizonRimBeacon(proj, rgb, pulse, opts = null) {
    if (!proj) return;
    const forceAlways = Boolean(opts?.force);
    const depthFade = forceAlways ? 1.0 : smoothstepAsc(-0.34, -0.05, proj.enuZ ?? -1.0);
    const horizonFade = forceAlways ? 1.0 : (1.0 - smoothstepAsc(-0.015, 0.025, proj.enuZ ?? -1.0));
    const fade = Math.max(0.0, Math.min(1.0, depthFade * horizonFade));
    if (fade < 0.03) return;

    const cx = proj.rimXM;
    const cy = proj.rimYM;
    const rl = Math.hypot(proj.rimU, proj.rimV) || 1;
    const ux = proj.rimU / rl;
    const uy = proj.rimV / rl;
    const tx = -uy;
    const ty = ux;

    // Broad planet-colored emissive paint arc along the circular instrument rim (±18°)
    // clearly indicating "below horizon — following this rim track here"
    const rimR = SHEET.discRM * 0.996;
    const baseAng = Math.atan2(uy, ux);
    const arcHalfRad = (opts?.broadArc === false ? 9 : 18) * (Math.PI / 180);
    const arcSegs = 20;
    for (let s = 0; s < arcSegs; s++) {
      const f0 = -1 + (2 * s) / arcSegs;
      const f1 = -1 + (2 * (s + 1)) / arcSegs;
      const fm = 0.5 * (f0 + f1);
      const env = Math.max(0.10, Math.cos(fm * Math.PI * 0.5));
      const a0 = baseAng + f0 * arcHalfRad;
      const a1 = baseAng + f1 * arcHalfRad;
      const x0 = SHEET.discCxM + Math.cos(a0) * rimR;
      const y0 = SHEET.discCyM + Math.sin(a0) * rimR;
      const x1 = SHEET.discCxM + Math.cos(a1) * rimR;
      const y1 = SHEET.discCyM + Math.sin(a1) * rimR;
      // Soft outer emissive band + crisp inner rim core
      addGlowSegment(x0, y0, x1, y1, 0.0024 * env, rgb, 0.44 * env * pulse * fade);
      addSegment(x0, y0, x1, y1, 0.00062 * (0.58 + 0.42 * env), rgb, 0.96 * env * pulse * fade);
    }

    // Outward-pointing engraved chevron arrow + crisp radial pointer tick on horizon rim
    const tipX = cx + ux * 0.0026;
    const tipY = cy + uy * 0.0026;
    const baseL_X = cx - ux * 0.0062 + tx * 0.0046;
    const baseL_Y = cy - uy * 0.0062 + ty * 0.0046;
    const baseR_X = cx - ux * 0.0062 - tx * 0.0046;
    const baseR_Y = cy - uy * 0.0062 - ty * 0.0046;
    addGlowSegment(baseL_X, baseL_Y, tipX, tipY, 0.00058, rgb, 0.98 * pulse * fade);
    addGlowSegment(baseR_X, baseR_Y, tipX, tipY, 0.00058, rgb, 0.98 * pulse * fade);
    addGlowSegment(cx - ux * 0.0054, cy - uy * 0.0054, cx + ux * 0.0030, cy + uy * 0.0030, 0.00044, rgb, 0.95 * pulse * fade);
    addSegment(cx - ux * 0.0032, cy - uy * 0.0032, cx + ux * 0.0024, cy + uy * 0.0024, 0.00020, COL_WHITE_HOT, 0.90 * pulse * fade);
    addRing(cx - ux * 0.0038, cy - uy * 0.0038, 0.0036 + 0.0012 * pulse, 0.00032, rgb, 0.80 * pulse * fade, 24);
    rimBeaconDrawn = true;
  }

  function addPulsingBeacon(cx, cy, rgb, timeSec, phaseOffset = 0, scale = 1.0) {
    const breath = 0.92 + 0.08 * Math.sin(timeSec * 1.4 + phaseOffset);
    const clampedScale = Math.min(1.06, Math.max(0.72, toFiniteNumberOrNull(scale) ?? 1.0));
    // Restrained single exterior engraved hairline ring strictly <= 6.0 mm
    const innerR = Math.min(0.0060, 0.0050 * clampedScale);
    addRing(cx, cy, innerR, 0.00016, rgb, 0.62 * breath, 32);
  }

  /**
   * Refined editorial astrolabe focus hair-ring: ONE crisp, tight engraved perimeter trace
   * strictly <= MAX_EDITORIAL_RETICLE_RADIUS_M (6.8 mm including 4 cardinal vernier micro-ticks)
   * with minimal steady breath — zero oversized pulsing/shockwave rings!
   */
  function addSpotlightReticle(cx, cy, rgb, timeSec, scale = 1.0) {
    const breath = 0.94 + 0.06 * Math.sin(timeSec * 1.4);
    const clampedScale = Math.min(1.05, Math.max(0.76, toFiniteNumberOrNull(scale) ?? 1.0));
    const rRing = Math.min(0.0061, 0.0056 * clampedScale);

    addRing(cx, cy, rRing, 0.00018, rgb, 0.84 * breath, 36);

    // Subtle steady 4-cardinal short vernier micro-ticks strictly within <= 6.8 mm outer radius
    const t0 = rRing + 0.00014;
    const t1 = Math.min(MAX_EDITORIAL_RETICLE_RADIUS_M, rRing + 0.00062);
    addSegment(cx - t1, cy, cx - t0, cy, 0.00011, rgb, 0.60 * breath);
    addSegment(cx + t0, cy, cx + t1, cy, 0.00011, rgb, 0.60 * breath);
    addSegment(cx, cy - t1, cx, cy - t0, 0.00011, rgb, 0.60 * breath);
    addSegment(cx, cy + t0, cx, cy + t1, 0.00011, rgb, 0.60 * breath);
  }

  /**
   * Engraved 19th-century brass astronomer's drafting compass / divider:
   * Hinge finial at (hx, hy), fixed leg at (ax, ay), sweeping scriber leg at (bx, by),
   * plus calibrated brass protractor arc between the two legs!
   * When `opts?.machined === true`, renders tapered machined brass legs, top finial lug,
   * double protractor arc with 5°/15° graduation ticks, and precision needle tips.
   */
  function addDraftingCompass(hx, hy, ax, ay, bx, by, rgb, alpha = 0.88, opts = null) {
    if (alpha < 0.02) return;
    const machined = Boolean(opts?.machined);
    const showProtractorArc = opts?.showProtractorArc !== false;
    const showDegreeTicks = opts?.showDegreeTicks !== false;
    const colPrimary = opts?.primaryRgb || COL_GOLD;
    const colCore = opts?.coreRgb || COL_WHITE_HOT;

    const daX = ax - hx, daY = ay - hy;
    const dbX = bx - hx, dbY = by - hy;
    const lenA = Math.hypot(daX, daY);
    const lenB = Math.hypot(dbX, dbY);

    if (machined) {
      const drawTaperedLeg = (tx, ty, legRgb, legAlpha) => {
        const segs = 8;
        const hwBase = 0.00062;
        const hwTip = 0.00016;
        for (let i = 0; i < segs; i++) {
          const f0 = i / segs;
          const f1 = (i + 1) / segs;
          const x0 = hx + (tx - hx) * f0, y0 = hy + (ty - hy) * f0;
          const x1 = hx + (tx - hx) * f1, y1 = hy + (ty - hy) * f1;
          const hw = hwBase + (hwTip - hwBase) * (0.5 * (f0 + f1));
          addSegment(x0, y0, x1, y1, hw, legRgb, legAlpha);
          addSegment(x0, y0, x1, y1, hw * 0.34, colCore, legAlpha * 0.62);
        }
      };
      drawTaperedLeg(ax, ay, colPrimary, alpha * 0.90);
      drawTaperedLeg(bx, by, rgb, alpha * 0.96);

      // Ornate triple brass hinge medallion + center pin
      addRing(hx, hy, 0.0046, 0.00028, colPrimary, alpha * 0.92, 28);
      addRing(hx, hy, 0.0028, 0.00022, colPrimary, alpha * 0.86, 24);
      addRing(hx, hy, 0.0012, 0.00016, colCore, alpha * 0.94, 16);
      addDisc(hx, hy, 0.0011, colCore, alpha * 0.94, 14);

      // Top brass thumb-lug finial extending along outward bisector away from chord
      if (lenA > 1e-4 && lenB > 1e-4) {
        const uax = daX / lenA, uay = daY / lenA;
        const ubx = dbX / lenB, uby = dbY / lenB;
        let bxDir = -(uax + ubx);
        let byDir = -(uay + uby);
        const bLen = Math.hypot(bxDir, byDir);
        if (bLen > 1e-4) {
          bxDir /= bLen;
          byDir /= bLen;
          const lugX = hx + bxDir * 0.0056;
          const lugY = hy + byDir * 0.0056;
          addSegment(hx + bxDir * 0.0044, hy + byDir * 0.0044, lugX, lugY, 0.00046, colPrimary, alpha * 0.90);
          addRing(lugX + bxDir * 0.0014, lugY + byDir * 0.0014, 0.0014, 0.00022, colPrimary, alpha * 0.92, 16);
        }
      }
    } else {
      // Delicate caliper legs (fine engraved brass + luminous sweeping leg)
      addGlowSegment(hx, hy, ax, ay, 0.00019, colPrimary, alpha * 0.82);
      addGlowSegment(hx, hy, bx, by, 0.00021, rgb, alpha * 0.94);

      // Hinge finial joint (double concentric brass rings + center pin)
      addRing(hx, hy, 0.0030, 0.00022, colPrimary, alpha * 0.92, 24);
      addRing(hx, hy, 0.0013, 0.00016, colCore, alpha * 0.90, 16);
    }

    // Calibrated brass protractor arc between the two legs (omitted on non-conformal screen hinges)
    if (lenA > 0.008 && lenB > 0.008) {
      if (showProtractorArc) {
        const arcR = Math.max(0.014, Math.min(0.038, Math.min(lenA, lenB) * 0.36));
        const angA = Math.atan2(daY, daX);
        let dAng = Math.atan2(dbY, dbX) - angA;
        while (dAng > Math.PI) dAng -= Math.PI * 2;
        while (dAng < -Math.PI) dAng += Math.PI * 2;
        const segs = Math.max(10, Math.min(44, Math.ceil(Math.abs(dAng) * 20)));
        let px = hx + Math.cos(angA) * arcR;
        let py = hy + Math.sin(angA) * arcR;
        const arcR2 = arcR + 0.0022;
        let px2 = hx + Math.cos(angA) * arcR2;
        let py2 = hy + Math.sin(angA) * arcR2;
        for (let i = 1; i <= segs; i++) {
          const a = angA + (dAng * i) / segs;
          const ca = Math.cos(a), sa = Math.sin(a);
          const nx = hx + ca * arcR;
          const ny = hy + sa * arcR;
          addSegment(px, py, nx, ny, machined ? 0.00018 : 0.00015, colPrimary, alpha * 0.78);
          px = nx;
          py = ny;
          if (machined) {
            const nx2 = hx + ca * arcR2;
            const ny2 = hy + sa * arcR2;
            addSegment(px2, py2, nx2, ny2, 0.00013, rgb, alpha * 0.54);
            px2 = nx2;
            py2 = ny2;
          }
        }
        if (machined && showDegreeTicks) {
          const absDeg = Math.abs(dAng) * (180 / Math.PI);
          const stepDeg = 5;
          const dirSign = dAng >= 0 ? 1 : -1;
          for (let d = stepDeg; d < absDeg - 1.5; d += stepDeg) {
            const isMaj = (d % 15) === 0;
            const a = angA + dirSign * (d * DEG2RAD);
            const ca = Math.cos(a), sa = Math.sin(a);
            const tLen = isMaj ? 0.0022 : 0.0011;
            addSegment(
              hx + ca * arcR, hy + sa * arcR,
              hx + ca * (arcR + tLen), hy + sa * (arcR + tLen),
              isMaj ? 0.00016 : 0.00011,
              isMaj ? colCore : colPrimary,
              alpha * (isMaj ? 0.88 : 0.62)
            );
          }
        }
      }
      if (machined) {
        addDiamond(ax, ay, 0.0022, 0.00020, colPrimary, alpha * 0.94, false);
        addDiamond(ax, ay, 0.0011, 0.00014, colCore, alpha * 0.96, true);
        addDiamond(bx, by, 0.0022, 0.00020, rgb, alpha * 0.96, false);
        addDiamond(bx, by, 0.0011, 0.00014, colCore, alpha * 0.98, true);
      } else {
        // Subtle scriber highlight at moving tip
        addDiamond(bx, by, 0.0022, 0.00022, colCore, alpha * 0.96, true);
      }
    }
  }

  /**
   * High-contrast engraved Natal Planet Medallion (strictly <= 6.6 mm outer radius):
   * solid contrast backing disc + warm amber-gold outer bezel + 4 tiny cardinal diamond ticks +
   * recognizable per-body vector icon (Sunburst, Crescent Moon, Mercury..Pluto, ASC, MC, Nodes)
   * so birth placements pop unmistakably off ivory constellations and never look like generic dots!
   */
  function addNatalBodyMedallion(cx, cy, bodyName, radius, alpha, opts = {}) {
    const isLight = Boolean(opts.isLightPaper);
    const isFocused = Boolean(opts.isFocused);
    const r = Math.min(0.0056, Math.max(0.0038, radius || 0.0046));
    const bgRgb = isLight ? [0.955, 0.925, 0.855] : [0.055, 0.048, 0.038];
    const bezelRgb = opts.bezelRgb || (isLight ? [0.54, 0.30, 0.04] : [1.00, 0.72, 0.14]);
    const glyphRgb = opts.glyphRgb || (isLight ? [0.42, 0.22, 0.02] : [1.00, 0.92, 0.44]);

    // 1. Contrast backing disc so the natal icon pops cleanly off ivory constellation strokes
    addDisc(cx, cy, r * 0.98, bgRgb, Math.min(0.96, alpha * 0.92), 24);

    // 2. Warm amber-gold outer medallion bezel + crisp cardinal natal diamond pips
    addRing(cx, cy, r, isFocused ? 0.00034 : 0.00026, bezelRgb, 0.98 * alpha, 28);
    if (isFocused) {
      addRing(cx, cy, Math.min(0.0064, r + 0.0009), 0.00016, glyphRgb, 0.72 * alpha, 32);
    }
    const pipR = Math.min(0.0064, r + 0.00065);
    const pipSz = isFocused ? 0.00068 : 0.00052;
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) * 0.5;
      addDiamond(cx + Math.cos(a) * pipR, cy + Math.sin(a) * pipR, pipSz, 0.00012, bezelRgb, 0.92 * alpha, true);
    }

    // 3. Per-body vector icon inside the medallion
    const key = String(bodyName || "").replace(/^(?:Natal|Birth)\s+/i, "").trim().toLowerCase();
    const s = r * 0.62;
    const hw = Math.max(0.00016, r * 0.055);

    const drawArc = (ox, oy, rad, a0, a1, segs = 14, strokeHw = hw, col = glyphRgb) => {
      let px = ox + Math.cos(a0) * rad;
      let py = oy + Math.sin(a0) * rad;
      for (let j = 1; j <= segs; j++) {
        const a = a0 + ((a1 - a0) * j) / segs;
        const nx = ox + Math.cos(a) * rad;
        const ny = oy + Math.sin(a) * rad;
        addSegment(px, py, nx, ny, strokeHw, col, 0.98 * alpha);
        px = nx;
        py = ny;
      }
    };

    if (key === "sun") {
      // Luminous golden Sunburst (solid core disc + 8 fine rays)
      addDisc(cx, cy, s * 0.42, glyphRgb, 0.98 * alpha, 16);
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4;
        const r0 = s * 0.54;
        const r1 = k % 2 === 0 ? s * 1.04 : s * 0.84;
        addSegment(
          cx + Math.cos(a) * r0, cy + Math.sin(a) * r0,
          cx + Math.cos(a) * r1, cy + Math.sin(a) * r1,
          k % 2 === 0 ? hw * 0.95 : hw * 0.72,
          glyphRgb,
          0.98 * alpha
        );
      }
    } else if (key === "moon") {
      // Crisp luminous golden Crescent Moon (outer disc + offset shadow cutout)
      const rm = s * 0.86;
      addDisc(cx - s * 0.08, cy, rm, glyphRgb, 0.98 * alpha, 20);
      addDisc(cx + s * 0.30, cy + s * 0.06, rm * 0.78, bgRgb, 0.98 * alpha, 20);
      // Tiny companion star glint in the crescent cradle
      addDiamond(cx + s * 0.34, cy + s * 0.02, s * 0.22, 0.00010, glyphRgb, 0.96 * alpha, true);
    } else if (key === "mercury") {
      addRing(cx, cy + s * 0.08, s * 0.38, hw, glyphRgb, 0.98 * alpha, 16);
      drawArc(cx, cy + s * 0.68, s * 0.36, Math.PI * 1.18, Math.PI * 1.82, 10);
      addSegment(cx, cy - s * 0.30, cx, cy - s * 0.92, hw, glyphRgb, 0.98 * alpha);
      addSegment(cx - s * 0.36, cy - s * 0.62, cx + s * 0.36, cy - s * 0.62, hw, glyphRgb, 0.98 * alpha);
    } else if (key === "venus") {
      addRing(cx, cy + s * 0.24, s * 0.44, hw, glyphRgb, 0.98 * alpha, 18);
      addSegment(cx, cy - s * 0.20, cx, cy - s * 0.92, hw, glyphRgb, 0.98 * alpha);
      addSegment(cx - s * 0.40, cy - s * 0.56, cx + s * 0.40, cy - s * 0.56, hw, glyphRgb, 0.98 * alpha);
    } else if (key === "mars") {
      const ox = cx - s * 0.18;
      const oy = cy - s * 0.18;
      const rm = s * 0.42;
      addRing(ox, oy, rm, hw, glyphRgb, 0.98 * alpha, 18);
      const tx = cx + s * 0.72;
      const ty = cy + s * 0.72;
      addSegment(ox + rm * 0.71, oy + rm * 0.71, tx, ty, hw, glyphRgb, 0.98 * alpha);
      addSegment(tx - s * 0.40, ty, tx, ty, hw, glyphRgb, 0.98 * alpha);
      addSegment(tx, ty - s * 0.40, tx, ty, hw, glyphRgb, 0.98 * alpha);
    } else if (key === "jupiter") {
      drawArc(cx - s * 0.22, cy + s * 0.34, s * 0.38, -Math.PI * 0.15, Math.PI * 0.95, 12);
      addSegment(cx - s * 0.58, cy - s * 0.26, cx + s * 0.62, cy - s * 0.26, hw, glyphRgb, 0.98 * alpha);
      addSegment(cx + s * 0.26, cy + s * 0.66, cx + s * 0.26, cy - s * 0.86, hw, glyphRgb, 0.98 * alpha);
    } else if (key === "saturn") {
      addSegment(cx - s * 0.54, cy + s * 0.54, cx + s * 0.08, cy + s * 0.54, hw, glyphRgb, 0.98 * alpha);
      addSegment(cx - s * 0.24, cy + s * 0.84, cx - s * 0.24, cy - s * 0.64, hw, glyphRgb, 0.98 * alpha);
      drawArc(cx + s * 0.12, cy - s * 0.12, s * 0.38, -Math.PI * 0.42, Math.PI * 0.82, 12);
    } else if (key === "uranus") {
      addRing(cx, cy - s * 0.48, s * 0.28, hw, glyphRgb, 0.98 * alpha, 14);
      addSegment(cx, cy - s * 0.20, cx, cy + s * 0.82, hw, glyphRgb, 0.98 * alpha);
      addSegment(cx - s * 0.52, cy + s * 0.20, cx + s * 0.52, cy + s * 0.20, hw, glyphRgb, 0.98 * alpha);
      addSegment(cx - s * 0.52, cy - s * 0.20, cx - s * 0.52, cy + s * 0.66, hw, glyphRgb, 0.98 * alpha);
      addSegment(cx + s * 0.52, cy - s * 0.20, cx + s * 0.52, cy + s * 0.66, hw, glyphRgb, 0.98 * alpha);
    } else if (key === "neptune") {
      addSegment(cx, cy + s * 0.82, cx, cy - s * 0.86, hw, glyphRgb, 0.98 * alpha);
      addSegment(cx - s * 0.36, cy - s * 0.50, cx + s * 0.36, cy - s * 0.50, hw, glyphRgb, 0.98 * alpha);
      drawArc(cx, cy + s * 0.52, s * 0.52, Math.PI * 1.05, Math.PI * 1.95, 12);
    } else if (key === "pluto") {
      addRing(cx, cy + s * 0.46, s * 0.24, hw, glyphRgb, 0.98 * alpha, 14);
      drawArc(cx, cy + s * 0.42, s * 0.50, Math.PI * 1.12, Math.PI * 1.88, 12);
      addSegment(cx, cy - s * 0.08, cx, cy - s * 0.86, hw, glyphRgb, 0.98 * alpha);
      addSegment(cx - s * 0.36, cy - s * 0.52, cx + s * 0.36, cy - s * 0.52, hw, glyphRgb, 0.98 * alpha);
    } else if (key === "ascendant" || key === "rising") {
      // Rising eastern horizon chord + golden sunrise chevron
      addSegment(cx - s * 0.78, cy - s * 0.28, cx + s * 0.78, cy - s * 0.28, hw, glyphRgb, 0.98 * alpha);
      addSegment(cx - s * 0.56, cy - s * 0.28, cx, cy + s * 0.64, hw, glyphRgb, 0.98 * alpha);
      addSegment(cx, cy + s * 0.64, cx + s * 0.56, cy - s * 0.28, hw, glyphRgb, 0.98 * alpha);
      addDisc(cx, cy + s * 0.04, s * 0.16, glyphRgb, 0.96 * alpha, 12);
    } else if (key === "midheaven" || key === "mc") {
      // Zenith meridian pinnacle (vertical meridian + golden peak diamond)
      addSegment(cx, cy - s * 0.72, cx, cy + s * 0.72, hw, glyphRgb, 0.98 * alpha);
      addSegment(cx - s * 0.54, cy + s * 0.14, cx, cy + s * 0.72, hw, glyphRgb, 0.98 * alpha);
      addSegment(cx + s * 0.54, cy + s * 0.14, cx, cy + s * 0.72, hw, glyphRgb, 0.98 * alpha);
      addDiamond(cx, cy - s * 0.24, s * 0.28, hw * 0.8, glyphRgb, 0.96 * alpha, true);
    } else if (key.includes("north") && key.includes("node")) {
      addRing(cx - s * 0.46, cy - s * 0.46, s * 0.22, hw, glyphRgb, 0.98 * alpha, 12);
      addRing(cx + s * 0.46, cy - s * 0.46, s * 0.22, hw, glyphRgb, 0.98 * alpha, 12);
      drawArc(cx, cy - s * 0.18, s * 0.54, -Math.PI * 0.08, Math.PI * 1.08, 14);
    } else if (key.includes("south") && key.includes("node")) {
      addRing(cx - s * 0.46, cy + s * 0.46, s * 0.22, hw, glyphRgb, 0.98 * alpha, 12);
      addRing(cx + s * 0.46, cy + s * 0.46, s * 0.22, hw, glyphRgb, 0.98 * alpha, 12);
      drawArc(cx, cy + s * 0.18, s * 0.54, Math.PI * 0.92, Math.PI * 2.08, 14);
    } else {
      addDiamond(cx, cy, s * 0.62, hw, glyphRgb, 0.98 * alpha, false);
      addDiamond(cx, cy, s * 0.28, hw * 0.7, glyphRgb, 0.98 * alpha, true);
    }
  }

  function commit() {
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
    geo.setDrawRange(0, vCursor);
  }

  function dispose() {
    geo.dispose();
  }

  return {
    geo,
    reset,
    pushTri,
    pushQuad,
    addSegment,
    addGlowSegment,
    addDashedSegment,
    addRing,
    addDisc,
    addDiamond,
    addNatalBodyMedallion,
    addHorizonRimBeacon,
    addPulsingBeacon,
    addSpotlightReticle,
    addDraftingCompass,
    commit,
    dispose,
    getVertexCount: () => vCursor,
    hasRimBeacon: () => rimBeaconDrawn,
  };
}

function createSkyDemoMaterial(sharedUniforms, { additive = false } = {}) {
  return new THREE.ShaderMaterial({
    name: additive ? "Mat_SkyDemo_Additive" : "Mat_SkyDemo_Alpha",
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    uniforms: {
      uDiscCenter: sharedUniforms.uDiscCenter,
      uDiscRadius: sharedUniforms.uDiscRadius,
      uClipR: { value: 1.035 },
    },
    vertexShader: /* glsl */ `
      attribute vec4 aColor;
      uniform vec2 uDiscCenter;
      uniform float uDiscRadius;
      varying vec4 vColor;
      varying vec2 vDiscUV;
      void main() {
        vColor = aColor;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vDiscUV = (wp.xy - uDiscCenter) / uDiscRadius;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uClipR;
      varying vec4 vColor;
      varying vec2 vDiscUV;
      void main() {
        float r = length(vDiscUV);
        if (r > uClipR + 0.003) discard;
        float clip = 1.0 - smoothstep(uClipR - 0.004, uClipR + 0.002, r);
        float a = clamp(vColor.a * clip, 0.0, 1.0);
        if (a < 0.005) discard;
        gl_FragColor = vec4(max(vColor.rgb, vec3(0.0)), a);
      }
    `,
  });
}

function resolveAspectToneKey(tone, aspectName = null) {
  const aspTone = getAspectTone(aspectName);
  const raw = typeof tone === "string" ? tone.trim().toLowerCase() : "";
  // Tension aspects (Square, Opposition, etc.) must ALWAYS render in crimson tension
  // unless explicitly overridden with a non-default tone — never forced to cyan by a default "flow"!
  if (aspTone === "tension" && (!raw || raw === "flow" || raw === "open")) {
    return "tension";
  }
  if (raw) return raw;
  return aspTone || "focus";
}

function toneToRgb(tone, aspectName = null, presetId = null) {
  const resolved = resolveAspectToneKey(tone, aspectName);
  const isLight = String(presetId || "").toUpperCase() === "ARCHIVAL_SUN";
  if (
    resolved === "tension" ||
    resolved === "pivot" ||
    resolved === "square" ||
    resolved === "opposition" ||
    resolved === "retrograde" ||
    resolved === "ember"
  ) {
    return isLight ? PRESET_PALETTES.ARCHIVAL_SUN.ember : COL_EMBER;
  }
  if (resolved === "flow" || resolved === "open" || resolved === "trine" || resolved === "sextile") {
    return isLight ? PRESET_PALETTES.ARCHIVAL_SUN.accent : COL_CYAN;
  }
  return isLight ? PRESET_PALETTES.ARCHIVAL_SUN.primary : COL_GOLD;
}

const WEDGE_PALETTE_CYAN = Object.freeze({
  rail: COL_CYAN,
  band: COL_CYAN_SOFT,
  gate: COL_GOLD,
  center: COL_GOLD,
  diamond: COL_GOLD,
  tick: COL_CYAN,
});

const WEDGE_PALETTE_GOLD = Object.freeze({
  rail: COL_GOLD,
  band: COL_GOLD_SOFT,
  gate: COL_GOLD,
  center: COL_GOLD,
  diamond: COL_CYAN,
  tick: COL_GOLD,
});

const WEDGE_PALETTE_EMBER = Object.freeze({
  rail: COL_EMBER,
  band: COL_EMBER_SOFT,
  gate: COL_GOLD,
  center: COL_GOLD,
  diamond: COL_EMBER,
  tick: COL_EMBER,
});

function resolveWedgePalette(tone) {
  const t = typeof tone === "string" ? tone.trim().toLowerCase() : "";
  if (t === "tension" || t === "pivot" || t === "square" || t === "opposition" || t === "retrograde" || t === "ember") {
    return WEDGE_PALETTE_EMBER;
  }
  if (t === "gold" || t === "natal" || t === "warm" || t === "conjunction") {
    return WEDGE_PALETTE_GOLD;
  }
  return WEDGE_PALETTE_CYAN;
}

/**
 * Create the 3D WebGL On-Map Educational Demo & Aspect/Retrograde Overlay Layer.
 */
export function createSkyDemoLayer({ sharedUniforms }) {
  const group = new THREE.Group();
  group.name = "Sky_Educational_Demo_Layer";
  group.visible = false;

  const buf = createDynamicOverlayBuffer(16000);
  const mat = createSkyDemoMaterial(sharedUniforms, { additive: false });
  const mesh = new THREE.Mesh(buf.geo, mat);
  mesh.name = "Sky_Demo_Overlay_Mesh";
  mesh.frustumCulled = false;
  group.add(mesh);

  let currentSpec = null;
  let selectionReticle = null;
  let reticleTimeSec = 0.0;
  let elapsedSec = 0.0;
  let rxProgress = 0.0;
  let rxRawU = 0.0;
  let rxStationRxU = 0.30;
  let rxStationDirU = 0.70;
  let rxPhase = "idle";
  let lastSweepFrac = 1.0;
  let lastLockT = 1.0;

  // Live epoch time-state for exact J2000 un-precession/un-nutation alignment (zero frame drift!)
  let skyJdUtc = null;
  let skyObliquityDeg = resolveEpochObliquityDeg(null);
  let skyCosObl = Math.cos(skyObliquityDeg * DEG2RAD);
  let skySinObl = Math.sin(skyObliquityDeg * DEG2RAD);
  let skyPrecMat = buildPrecessionNutationMatrix(null);

  function setSkyTimeState(timeState) {
    if (!timeState) return;
    const nextJd = timeState.jdUtc ?? timeState.jdTt ?? null;
    if (nextJd != null && nextJd !== skyJdUtc) {
      skyJdUtc = nextJd;
      skyPrecMat = buildPrecessionNutationMatrix(skyJdUtc);
      bumpDirty();
    }
    const nextObl = toFiniteNumberOrNull(timeState.obliquityDeg)
      ?? (skyJdUtc != null ? resolveEpochObliquityDeg(skyJdUtc) : null);
    if (nextObl !== null && nextObl !== skyObliquityDeg) {
      skyObliquityDeg = nextObl;
      const oblRad = skyObliquityDeg * DEG2RAD;
      skyCosObl = Math.cos(oblRad);
      skySinObl = Math.sin(oblRad);
      bumpDirty();
    }
  }

  let currentPresetId = "ASA_SMITH_1850";
  let activePalette = PRESET_PALETTES.ASA_SMITH_1850;
  let activeHorizonPull = null;
  let activeHorizonPullTargets = [];
  let lastMeasurement = null;
  let lastNatalSweep = null;
  let renderedPickables = [];
  let planetsOnlyVeil = false;
  let specVersion = 0;
  let lastCommittedSpecVersion = -1;
  let lastCommittedElapsed = -1;
  let lastCommittedReticleTime = -1;
  let lastCommittedMatrix = null;
  let lastAmbientBuildMs = 0;
  let lastCommittedResolverRef = null;

  function bumpDirty() {
    specVersion += 1;
  }

  function hasSameMatrix(mat3) {
    const e = mat3?.elements;
    if (!e || !lastCommittedMatrix || lastCommittedMatrix.length !== 9) return false;
    for (let i = 0; i < 9; i++) {
      if (Math.abs(e[i] - lastCommittedMatrix[i]) > 1e-6) return false;
    }
    return true;
  }

  function snapshotMatrix(mat3) {
    const e = mat3?.elements;
    if (!e) return null;
    if (!lastCommittedMatrix) lastCommittedMatrix = new Float64Array(9);
    for (let i = 0; i < 9; i++) lastCommittedMatrix[i] = e[i];
    return lastCommittedMatrix;
  }

  function isAmbientStaticNatalTransits(spec) {
    if (!spec || spec.mode !== "natal_transits") return false;
    if (spec.animateBeams || spec.spotlight || spec.showEclipticClock || spec.cuspGate || spec.drawLiveCompass) {
      return false;
    }
    return true;
  }

  function isAnimating() {
    if (!currentSpec) return false;
    const isPaused = Boolean(currentSpec.paused === true || currentSpec.animated === false);
    if (isPaused) return false;
    if (isAmbientStaticNatalTransits(currentSpec)) return false;
    return true;
  }

  function hasAmbientPulse() {
    if (selectionReticle) return true;
    if (!currentSpec) return false;
    const isPaused = Boolean(currentSpec.paused === true || currentSpec.animated === false);
    if (isPaused) return false;
    return isAmbientStaticNatalTransits(currentSpec);
  }

  function setPlanetsOnlyVeil(on) {
    const next = Boolean(on);
    if (next === planetsOnlyVeil) return;
    planetsOnlyVeil = next;
    bumpDirty();
  }

  function setPresetPalette(presetId) {
    const key = String(presetId || "ASA_SMITH_1850").toUpperCase();
    if (key === currentPresetId) return;
    currentPresetId = key;
    activePalette = PRESET_PALETTES[key] || PRESET_PALETTES.ASA_SMITH_1850;
    bumpDirty();
  }

  function pushHorizonPullTarget(target) {
    if (!target || !Array.isArray(target.vec) || target.vec.length < 3) return;
    const vx = toFiniteNumberOrNull(target.vec[0]);
    const vy = toFiniteNumberOrNull(target.vec[1]);
    const vz = toFiniteNumberOrNull(target.vec[2]);
    if (vx === null || vy === null || vz === null) return;
    const len = Math.hypot(vx, vy, vz);
    if (!Number.isFinite(len) || len <= 1e-6) return;
    const ux = vx / len;
    const uy = vy / len;
    const uz = vz / len;
    const normLabel = typeof target.label === "string" ? target.label.trim().toLowerCase() : "";
    const entry = {
      active: true,
      vec: [ux, uy, uz],
      tone: target.tone || "gold",
      label: target.label || "",
      isBelow: Boolean(target.isBelow),
    };
    for (let i = 0; i < activeHorizonPullTargets.length; i++) {
      const existing = activeHorizonPullTargets[i];
      const ex = existing.vec;
      const existingNormLabel = typeof existing.label === "string" ? existing.label.trim().toLowerCase() : "";
      const sameLabel = Boolean(normLabel && existingNormLabel && normLabel === existingNormLabel);
      const dot = ex[0] * ux + ex[1] * uy + ex[2] * uz;
      if (sameLabel || dot > 0.996) {
        if (entry.isBelow && !existing.isBelow) {
          existing.isBelow = true;
        }
        return;
      }
    }
    if (activeHorizonPullTargets.length < 2) {
      if (entry.isBelow && activeHorizonPullTargets.length === 1 && !activeHorizonPullTargets[0].isBelow) {
        activeHorizonPullTargets.unshift(entry);
      } else {
        activeHorizonPullTargets.push(entry);
      }
    } else if (entry.isBelow) {
      // Below-horizon targets take precedence over above-horizon off-aperture slots
      const replaceIdx = activeHorizonPullTargets.findIndex((t) => !t.isBelow);
      if (replaceIdx >= 0) {
        activeHorizonPullTargets[replaceIdx] = entry;
      }
    }
    activeHorizonPull = activeHorizonPullTargets[0] || null;
  }

  function getHorizonPullTarget() {
    return activeHorizonPull;
  }

  function getHorizonPullTargets() {
    return activeHorizonPullTargets;
  }

  function eclipticLonToUnitVec(lonDeg, latDeg = 0.0) {
    const safeLon = toFiniteNumberOrNull(lonDeg);
    const safeLat = toFiniteNumberOrNull(latDeg);
    if (safeLon === null || safeLat === null) return null;
    const lam = mod360(safeLon) * DEG2RAD;
    const bet = safeLat * DEG2RAD;
    const cl = Math.cos(lam);
    const sl = Math.sin(lam);
    const cb = Math.cos(bet);
    const sb = Math.sin(bet);
    const dx = cb * cl;
    const dy = cb * sl * skyCosObl - sb * skySinObl;
    const dz = cb * sl * skySinObl + sb * skyCosObl;
    const P = skyPrecMat;
    return [
      P[0] * dx + P[1] * dy + P[2] * dz,
      P[3] * dx + P[4] * dy + P[5] * dz,
      P[6] * dx + P[7] * dy + P[8] * dz,
    ];
  }

  function eqOfDateToJ2000Vec(raDeg, decDeg) {
    const ra = raDeg * DEG2RAD;
    const dec = decDeg * DEG2RAD;
    const cd = Math.cos(dec);
    const dx = cd * Math.cos(ra);
    const dy = cd * Math.sin(ra);
    const dz = Math.sin(dec);
    const P = skyPrecMat;
    const jx = P[0] * dx + P[1] * dy + P[2] * dz;
    const jy = P[3] * dx + P[4] * dy + P[5] * dz;
    const jz = P[6] * dx + P[7] * dy + P[8] * dz;
    const len = Math.hypot(jx, jy, jz) || 1.0;
    return [jx / len, jy / len, jz / len];
  }

  function drawEclipticArcSigned(lonStartDeg, diffDeg, M, coreHalfW, rgb, alpha, steps = 48) {
    const safeStart = toFiniteNumberOrNull(lonStartDeg);
    const safeDiff = toFiniteNumberOrNull(diffDeg);
    if (safeStart === null || safeDiff === null) return;
    const a0 = mod360(safeStart);
    let prev = null;
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const lon = mod360(a0 + safeDiff * f);
      const vec = eclipticLonToUnitVec(lon);
      const proj = vec ? projectVecThroughSky(vec, M) : null;
      if (proj && proj.visible && prev && prev.visible) {
        if (Math.hypot(proj.xM - prev.xM, proj.yM - prev.yM) < 0.06) {
          const hzFade = smoothstepAsc(0.0, 0.04, Math.min(proj.enuZ, prev.enuZ));
          if (hzFade > 0.02) {
            buf.addGlowSegment(prev.xM, prev.yM, proj.xM, proj.yM, coreHalfW, rgb, alpha * hzFade);
          }
        }
      }
      prev = proj;
    }
  }

  /**
   * Draw a dashed or solid spherical great-circle chord smoothly clipped to the visible horizon
   * (`enuZ > 0`), eliminating any straight-line whip toward a below-horizon nadir singularity!
   */
  function drawGreatCircleHorizonClipped(vecA, vecB, M, halfW, rgb, alpha, { dashed = true, steps = 28 } = {}) {
    if (!vecA || !vecB || alpha < 0.02) return;
    const dot = Math.max(-1, Math.min(1, vecA[0] * vecB[0] + vecA[1] * vecB[1] + vecA[2] * vecB[2]));
    const omega = Math.acos(dot);
    if (omega < 1e-4) return;
    const sinO = Math.sin(omega);
    let prev = null;
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      let vx, vy, vz;
      if (sinO < 1e-4) {
        vx = vecA[0] * (1 - f) + vecB[0] * f;
        vy = vecA[1] * (1 - f) + vecB[1] * f;
        vz = vecA[2] * (1 - f) + vecB[2] * f;
        const l = Math.hypot(vx, vy, vz) || 1;
        vx /= l; vy /= l; vz /= l;
      } else {
        const w0 = Math.sin((1 - f) * omega) / sinO;
        const w1 = Math.sin(f * omega) / sinO;
        vx = w0 * vecA[0] + w1 * vecB[0];
        vy = w0 * vecA[1] + w1 * vecB[1];
        vz = w0 * vecA[2] + w1 * vecB[2];
      }
      const p = projectVecThroughSky([vx, vy, vz], M);
      if (p.visible && prev && prev.visible) {
        if (Math.hypot(p.xM - prev.xM, p.yM - prev.yM) < 0.065) {
          const hzFade = smoothstepAsc(0.0, 0.045, Math.min(p.enuZ, prev.enuZ));
          if (hzFade > 0.02 && (!dashed || (i % 2 === 1))) {
            buf.addGlowSegment(prev.xM, prev.yM, p.xM, p.yM, halfW, rgb, alpha * hzFade);
          }
        }
      }
      prev = p;
    }
  }

  function drawEclipticArc(lonStartDeg, lonEndDeg, M, coreHalfW, rgb, alpha, steps = 48, shortest = true) {
    const safeStart = toFiniteNumberOrNull(lonStartDeg);
    const safeEnd = toFiniteNumberOrNull(lonEndDeg);
    if (safeStart === null || safeEnd === null) return;
    const a0 = mod360(safeStart);
    const a1 = mod360(safeEnd);
    let diff = a1 - a0;
    if (shortest) {
      if (diff > 180.0) diff -= 360.0;
      if (diff < -180.0) diff += 360.0;
    } else if (diff < 0) {
      diff += 360.0;
    }
    drawEclipticArcSigned(a0, diff, M, coreHalfW, rgb, alpha, steps);
  }

  /**
   * Choose the hemisphere (+180° vs -180°) with greater above-horizon visibility for 180° Opposition.
   */
  function pickBestOppositionDiff(lonA, M) {
    const safeLonA = toFiniteNumberOrNull(lonA);
    if (safeLonA === null) return +180.0;
    let posVis = 0, posAltSum = 0;
    let negVis = 0, negAltSum = 0;
    const samples = 24;
    for (let i = 1; i < samples; i++) {
      const f = i / samples;
      const vPos = eclipticLonToUnitVec(safeLonA + 180.0 * f);
      const pPos = vPos ? projectVecThroughSky(vPos, M) : null;
      if (pPos && pPos.enuZ > 0) { posVis++; posAltSum += pPos.enuZ; }
      const vNeg = eclipticLonToUnitVec(safeLonA - 180.0 * f);
      const pNeg = vNeg ? projectVecThroughSky(vNeg, M) : null;
      if (pNeg && pNeg.enuZ > 0) { negVis++; negAltSum += pNeg.enuZ; }
    }
    if (posVis > negVis) return +180.0;
    if (negVis > posVis) return -180.0;
    return posAltSum >= negAltSum ? +180.0 : -180.0;
  }

  /**
   * Draw engraved perpendicular degree tick marks along the live Ecliptic arc.
   */
  function drawEclipticDegreeTicks(lonStartDeg, diffDeg, M, rgb, stepDeg = 15, majorDeg = 30, alphaScale = 1.0, majorRgb = COL_GOLD) {
    const validStart = toFiniteNumberOrNull(lonStartDeg);
    const validDiff = toFiniteNumberOrNull(diffDeg);
    if (validStart === null || validDiff === null) return;
    const absDiff = Math.abs(validDiff);
    const sign = validDiff >= 0 ? 1.0 : -1.0;
    for (let deg = stepDeg; deg < absDiff - 1.5; deg += stepDeg) {
      const isMajor = (deg % majorDeg) === 0;
      const lon = mod360(validStart + sign * deg);
      const v0 = eclipticLonToUnitVec(lon);
      const v1 = eclipticLonToUnitVec(lon + 0.6 * sign);
      if (!v0 || !v1) continue;
      const p0 = projectVecThroughSky(v0, M);
      const p1 = projectVecThroughSky(v1, M);
      if (!p0 || !p1 || !p0.visible || !p1.visible) continue;
      const hzFade = smoothstepAsc(0.0, 0.04, p0.enuZ);
      if (hzFade <= 0.02) continue;
      const dx = p1.xM - p0.xM;
      const dy = p1.yM - p0.yM;
      const len = Math.hypot(dx, dy);
      if (len < 1e-6) continue;
      const nx = -dy / len;
      const ny = dx / len;
      const halfTick = isMajor ? 0.0036 : 0.0019;
      const halfW = isMajor ? 0.00024 : 0.00015;
      const tickCol = isMajor ? majorRgb : rgb;
      const tickAlpha = (isMajor ? 0.88 : 0.68) * alphaScale * hzFade;
      buf.addSegment(
        p0.xM - nx * halfTick, p0.yM - ny * halfTick,
        p0.xM + nx * halfTick, p0.yM + ny * halfTick,
        halfW,
        tickCol,
        tickAlpha
      );
    }
  }

  /**
   * Render a crisp 30° Tropical Ecliptic Wedge (`[startDeg, startDeg + spanDeg]`) directly along
   * the live precessed Ecliptic using `eclipticLonToUnitVec` and `projectVecThroughSky`:
   *   - Subtle luminous ecliptic band + centerline
   *   - Twin normal-offset parallel ecliptic rails (`offsetM = 0.0024` default)
   *   - Inscribed 5° / 10° ecliptic protractor ticks
   *   - Clean inward caliper end-gates `[ ... ]` with fine gold/cyan diamonds (or horizon rim
   *     beacon if an endpoint sits below the local horizon; zero nadir-whip segments)
   * Strictly obeys Law 2 (`toFiniteNumberOrNull`) with zero per-frame object/array allocations.
   */
  function drawTropicalSignWedge(startDeg, spanDeg, M, tSec, opts = null) {
    const validStart = toFiniteNumberOrNull(startDeg);
    if (validStart === null || !M) return;
    const rawSpan = toFiniteNumberOrNull(spanDeg);
    const effSpan = rawSpan !== null ? rawSpan : 30.0;
    if (effSpan <= 0.0) return;

    const rawAlpha = toFiniteNumberOrNull(opts?.alpha);
    const alpha = rawAlpha !== null ? Math.max(0.0, Math.min(1.0, rawAlpha)) : 0.88;
    if (alpha < 0.02) return;

    const safeTime = toFiniteNumberOrNull(tSec) ?? 0.0;
    const rawPulse = toFiniteNumberOrNull(opts?.pulse);
    const pulse = rawPulse !== null ? rawPulse : (0.86 + 0.14 * Math.sin(safeTime * 2.1));

    const rawOffsetM = toFiniteNumberOrNull(opts?.offsetM);
    const offsetM = rawOffsetM !== null ? Math.max(0.0, rawOffsetM) : 0.0024;
    const rawSegs = toFiniteNumberOrNull(opts?.segs);
    const segs = rawSegs !== null ? Math.max(8, Math.min(72, Math.round(rawSegs))) : 36;
    const rawRailHalfW = toFiniteNumberOrNull(opts?.railHalfW);
    const railHalfW = rawRailHalfW !== null ? rawRailHalfW : 0.00032;
    const rawBandHalfW = toFiniteNumberOrNull(opts?.bandHalfW);
    const bandHalfW = rawBandHalfW !== null ? rawBandHalfW : offsetM;
    const rawCenterHalfW = toFiniteNumberOrNull(opts?.centerHalfW);
    const centerHalfW = rawCenterHalfW !== null ? rawCenterHalfW : 0.00020;
    const rawCenterAlphaScale = toFiniteNumberOrNull(opts?.centerAlphaScale);
    const centerAlphaScale = rawCenterAlphaScale !== null ? rawCenterAlphaScale : 1.0;
    const rawGateHalf = toFiniteNumberOrNull(opts?.gateHalf);
    const gateHalf = rawGateHalf !== null ? rawGateHalf : Math.max(0.0056, offsetM * 2.45);
    const rawSerifLen = toFiniteNumberOrNull(opts?.serifLen);
    const serifLen = rawSerifLen !== null ? rawSerifLen : gateHalf * 0.50;
    const rawGateHalfW = toFiniteNumberOrNull(opts?.gateHalfW);
    const gateHalfW = rawGateHalfW !== null ? rawGateHalfW : 0.00036;
    const rawDiamondR = toFiniteNumberOrNull(opts?.diamondR);
    const diamondR = rawDiamondR !== null ? rawDiamondR : 0.0024;
    const rawEndGateDeg = toFiniteNumberOrNull(opts?.endGateDeg);
    const endGateDeg = rawEndGateDeg !== null ? rawEndGateDeg : (validStart + effSpan);

    const pal = resolveWedgePalette(opts?.tone);
    const railRgb = opts?.railRgb || pal.rail;
    const bandRgb = opts?.bandRgb || pal.band;
    const gateRgb = opts?.gateRgb || pal.gate;
    const centerRgb = opts?.centerRgb || pal.center;
    const diamondRgb = opts?.diamondRgb || pal.diamond;
    const tickRgb = opts?.tickRgb || pal.tick;

    const showBand = opts?.showBand !== false;
    const showCenterArc = opts?.showCenterArc !== false;
    const showRails = opts?.showRails !== false && offsetM > 1e-5;
    const showTicks = opts?.showTicks !== false;
    const showGates = opts?.showGates !== false;
    const showStartGate = showGates && opts?.showStartGate !== false;
    const showEndGate = showGates && opts?.showEndGate !== false;
    const showDiamonds = opts?.showDiamonds !== false;
    const showRimBeacons = opts?.showRimBeacons !== false;

    // 1. Subtle luminous ecliptic band + fine center hairline along the precessed Ecliptic
    if (showBand && bandHalfW > 1e-5) {
      drawEclipticArcSigned(validStart, effSpan, M, bandHalfW, bandRgb, 0.18 * pulse * alpha, segs);
    }
    if (showCenterArc) {
      drawEclipticArcSigned(validStart, effSpan, M, centerHalfW, centerRgb, 0.72 * centerAlphaScale * alpha, segs);
    }

    // 2. Twin normal-offset parallel ecliptic rails (scalar tracking -> zero per-step object allocs)
    if (showRails) {
      let hasPrev = false;
      let prevTopX = 0.0, prevTopY = 0.0;
      let prevBotX = 0.0, prevBotY = 0.0;
      let prevEnuZ = 0.0;
      for (let i = 0; i <= segs; i++) {
        const f = i / segs;
        const lon = mod360(validStart + effSpan * f);
        const v0 = eclipticLonToUnitVec(lon);
        const v1 = eclipticLonToUnitVec(lon + 0.7);
        const p0 = v0 ? projectVecThroughSky(v0, M) : null;
        const p1 = v1 ? projectVecThroughSky(v1, M) : null;
        if (p0 && p1 && p0.visible && p1.visible) {
          const dx = p1.xM - p0.xM;
          const dy = p1.yM - p0.yM;
          const len = Math.hypot(dx, dy);
          if (len > 1e-6) {
            const nx = -dy / len;
            const ny = dx / len;
            const topX = p0.xM + nx * offsetM;
            const topY = p0.yM + ny * offsetM;
            const botX = p0.xM - nx * offsetM;
            const botY = p0.yM - ny * offsetM;
            if (
              hasPrev &&
              Math.hypot(topX - prevTopX, topY - prevTopY) < 0.05 &&
              Math.hypot(botX - prevBotX, botY - prevBotY) < 0.05
            ) {
              const hzFade = smoothstepAsc(0.0, 0.04, Math.min(p0.enuZ, prevEnuZ));
              if (hzFade > 0.02) {
                const railAlpha = 0.92 * alpha * hzFade;
                buf.addGlowSegment(prevTopX, prevTopY, topX, topY, railHalfW, railRgb, railAlpha);
                buf.addGlowSegment(prevBotX, prevBotY, botX, botY, railHalfW, railRgb, railAlpha);
              }
            }
            prevTopX = topX;
            prevTopY = topY;
            prevBotX = botX;
            prevBotY = botY;
            prevEnuZ = p0.enuZ;
            hasPrev = true;
          } else {
            hasPrev = false;
          }
        } else {
          hasPrev = false;
        }
      }
    }

    // 3. Crisp 5° / 10° ecliptic protractor ticks inscribed inside the 30° wedge
    if (showTicks) {
      drawEclipticDegreeTicks(validStart, effSpan, M, tickRgb, 5, 10, alpha, gateRgb);
    }

    // 4. Clean inward caliper end-gates `[ ... ]` with fine gold/cyan diamonds (or rim beacon if below horizon)
    if (showStartGate || showEndGate) {
      const drawWedgeGate = (gateDeg, dirSign) => {
        const vGate = eclipticLonToUnitVec(gateDeg);
        const p0 = vGate ? projectVecThroughSky(vGate, M) : null;
        if (!p0) return;
        if (!p0.visible) {
          if (showRimBeacons) {
            buf.addHorizonRimBeacon(p0, railRgb, pulse * alpha);
          }
          return;
        }
        const hzFade = smoothstepAsc(0.0, 0.035, p0.enuZ);
        if (hzFade <= 0.02) return;
        let dx = 0.0;
        let dy = 0.0;
        const vFwd = eclipticLonToUnitVec(gateDeg + 0.8 * dirSign);
        const pFwd = vFwd ? projectVecThroughSky(vFwd, M) : null;
        if (pFwd && pFwd.visible) {
          dx = pFwd.xM - p0.xM;
          dy = pFwd.yM - p0.yM;
        } else {
          const vBack = eclipticLonToUnitVec(gateDeg - 0.8 * dirSign);
          const pBack = vBack ? projectVecThroughSky(vBack, M) : null;
          if (!pBack || !pBack.visible) return;
          dx = p0.xM - pBack.xM;
          dy = p0.yM - pBack.yM;
        }
        const len = Math.hypot(dx, dy);
        if (len < 1e-6) return;
        const tx = dx / len;
        const ty = dy / len;
        const nx = -ty;
        const ny = tx;
        const gx0 = p0.xM - nx * gateHalf;
        const gy0 = p0.yM - ny * gateHalf;
        const gx1 = p0.xM + nx * gateHalf;
        const gy1 = p0.yM + ny * gateHalf;
        const gAlpha = alpha * hzFade;
        buf.addGlowSegment(gx0, gy0, gx1, gy1, gateHalfW, gateRgb, 0.96 * gAlpha);
        buf.addGlowSegment(gx0, gy0, gx0 + tx * serifLen, gy0 + ty * serifLen, gateHalfW * 0.80, gateRgb, 0.92 * gAlpha);
        buf.addGlowSegment(gx1, gy1, gx1 + tx * serifLen, gy1 + ty * serifLen, gateHalfW * 0.80, gateRgb, 0.92 * gAlpha);
        if (showDiamonds) {
          buf.addDiamond(p0.xM, p0.yM, diamondR, 0.00026, diamondRgb, 0.96 * gAlpha, true);
          buf.addDiamond(p0.xM, p0.yM, diamondR * 0.46, 0.00018, COL_WHITE_HOT, 0.76 * gAlpha, true);
        }
      };
      if (showStartGate) drawWedgeGate(validStart, 1);
      if (showEndGate) drawWedgeGate(endGateDeg, -1);
    }
  }

  /**
   * Render an array of `spec.tropicalWedges` entries strictly obeying Law 2:
   * skips any entry whose `startDeg` and `signIndex` are both non-finite (zero null-to-0 coercion).
   */
  function renderTropicalWedges(wedges, M, tSec) {
    if (!Array.isArray(wedges) || wedges.length === 0) return;
    for (let i = 0; i < wedges.length; i++) {
      const w = wedges[i];
      if (!w || typeof w !== "object") continue;
      const rawStart = toFiniteNumberOrNull(w.startDeg);
      const rawSignIdx = toFiniteNumberOrNull(w.signIndex);
      const startDeg = rawStart !== null
        ? rawStart
        : (rawSignIdx !== null ? rawSignIdx * 30.0 : null);
      if (startDeg === null) continue;
      const rawSpan = toFiniteNumberOrNull(w.spanDeg);
      const rawEnd = toFiniteNumberOrNull(w.endDeg);
      let spanDeg = 30.0;
      if (rawSpan !== null) {
        if (rawSpan <= 0.0) continue;
        spanDeg = rawSpan;
      } else if (rawEnd !== null) {
        spanDeg = mod360(rawEnd - startDeg) || 30.0;
      }
      drawTropicalSignWedge(startDeg, spanDeg, M, tSec, w);
    }
  }

  /**
   * Compute the visible Ecliptic Pole unit vector in J2000 equatorial coordinates (`enuZ > 0`),
   * plus its stereographic projection on the sky disc. By stereographic conformality, spherical
   * ecliptic meridians meeting at the visible Ecliptic Pole preserve exact angles (60°/90°/120°)!
   */
  function getVisibleEclipticPole(M) {
    const P = skyPrecMat;
    // North ecliptic pole in epoch-of-date equatorial coords: (0, -sin(eps), cos(eps))
    const dy = -skySinObl;
    const dz = skyCosObl;
    let pJ2000 = [
      P[1] * dy + P[2] * dz,
      P[4] * dy + P[5] * dz,
      P[7] * dy + P[8] * dz,
    ];
    let proj = projectVecThroughSky(pJ2000, M);
    if (proj.enuZ < 0) {
      pJ2000 = [-pJ2000[0], -pJ2000[1], -pJ2000[2]];
      proj = projectVecThroughSky(pJ2000, M);
    }
    return { vec: pJ2000, proj };
  }

  /**
   * Draw a conformal spherical ecliptic meridian geodesic from the visible Ecliptic Pole `pVec`
   * to an ecliptic point `lonDeg`, so the screen angle at the pole equals the exact ecliptic Δλ!
   */
  function drawConformalMeridianLeg(pVec, lonDeg, M, halfW, rgb, alpha, segs = 16) {
    const eVec = eclipticLonToUnitVec(lonDeg);
    if (!eVec) return;
    let prev = null;
    for (let i = 0; i <= segs; i++) {
      const s = (i / segs) * (Math.PI * 0.5);
      const cs = Math.cos(s);
      const ss = Math.sin(s);
      const w = [
        cs * pVec[0] + ss * eVec[0],
        cs * pVec[1] + ss * eVec[1],
        cs * pVec[2] + ss * eVec[2],
      ];
      const proj = projectVecThroughSky(w, M);
      if (proj && proj.visible && prev && prev.visible) {
        if (Math.hypot(proj.xM - prev.xM, proj.yM - prev.yM) < 0.08) {
          buf.addGlowSegment(prev.xM, prev.yM, proj.xM, proj.yM, halfW, rgb, alpha);
        }
      }
      prev = proj;
    }
  }

  /**
   * Draw a machined, tapered 19th-century brass celestial divider leg along the conformal
   * ecliptic meridian from the Ecliptic Pole hinge (`hwBase`) tapering to a needle point (`hwTip`)!
   */
  function drawTaperedConformalCompassLeg(pVec, lonDeg, M, hwBase, hwTip, rgb, alpha, segs = 18) {
    const eVec = eclipticLonToUnitVec(lonDeg);
    if (!eVec) return;
    const legCoreRgb = currentPresetId === "ARCHIVAL_SUN"
      ? PRESET_PALETTES.ARCHIVAL_SUN.core
      : COL_WHITE_HOT;
    let prev = null;
    let prevW = null;
    for (let i = 0; i <= segs; i++) {
      const f = i / segs;
      const s = f * (Math.PI * 0.5);
      const cs = Math.cos(s);
      const ss = Math.sin(s);
      const w = [
        cs * pVec[0] + ss * eVec[0],
        cs * pVec[1] + ss * eVec[1],
        cs * pVec[2] + ss * eVec[2],
      ];
      const proj = projectVecThroughSky(w, M);
      if (proj && prev) {
        if (proj.visible && prev.visible) {
          if (Math.hypot(proj.xM - prev.xM, proj.yM - prev.yM) < 0.08) {
            const hw = hwBase + (hwTip - hwBase) * f;
            buf.addGlowSegment(prev.xM, prev.yM, proj.xM, proj.yM, hw, rgb, alpha);
            buf.addSegment(prev.xM, prev.yM, proj.xM, proj.yM, hw * 0.36, legCoreRgb, alpha * 0.58);
          }
        } else if (prev.visible !== proj.visible && prevW) {
          // Interpolate smooth horizon crossing (enuZ = 0) so nighttime legs terminate cleanly at the horizon rim
          const denom = prev.enuZ - proj.enuZ;
          const tH = Math.abs(denom) > 1e-6 ? Math.max(0, Math.min(1, prev.enuZ / denom)) : 0.5;
          const hxW = prevW[0] + (w[0] - prevW[0]) * tH;
          const hyW = prevW[1] + (w[1] - prevW[1]) * tH;
          const hzW = prevW[2] + (w[2] - prevW[2]) * tH;
          const hLen = Math.hypot(hxW, hyW, hzW) || 1;
          const pCross = projectVecThroughSky([hxW / hLen, hyW / hLen, hzW / hLen], M);
          if (pCross) {
            const visPt = prev.visible ? prev : proj;
            const rimX = pCross.visible ? pCross.xM : pCross.rimXM;
            const rimY = pCross.visible ? pCross.yM : pCross.rimYM;
            if (Math.hypot(rimX - visPt.xM, rimY - visPt.yM) < 0.08) {
              const hw = hwBase + (hwTip - hwBase) * f;
              buf.addGlowSegment(visPt.xM, visPt.yM, rimX, rimY, hw, rgb, alpha * 0.92);
              buf.addSegment(visPt.xM, visPt.yM, rimX, rimY, hw * 0.36, legCoreRgb, alpha * 0.50);
            }
          }
        }
      }
      prev = proj;
      prevW = w;
    }
  }

  /**
   * Draw calibrated conformal central-angle protractor arc around the visible Ecliptic Pole!
   */
  function drawConformalPoleProtractor(pVec, lonStartDeg, diffDeg, M, rgb, alpha, radiusRad = 0.24, segs = 28) {
    const safeStart = toFiniteNumberOrNull(lonStartDeg);
    const safeDiff = toFiniteNumberOrNull(diffDeg);
    if (safeStart === null || safeDiff === null) return;
    const ca = Math.cos(radiusRad);
    const sa = Math.sin(radiusRad);
    let prev = null;
    for (let i = 0; i <= segs; i++) {
      const f = i / segs;
      const eVec = eclipticLonToUnitVec(safeStart + safeDiff * f);
      if (!eVec) { prev = null; continue; }
      const c = [
        ca * pVec[0] + sa * eVec[0],
        ca * pVec[1] + sa * eVec[1],
        ca * pVec[2] + sa * eVec[2],
      ];
      const proj = projectVecThroughSky(c, M);
      if (proj && proj.visible && prev && prev.visible) {
        if (Math.hypot(proj.xM - prev.xM, proj.yM - prev.yM) < 0.06) {
          buf.addGlowSegment(prev.xM, prev.yM, proj.xM, proj.yM, 0.00032, rgb, alpha);
        }
      }
      prev = proj;
    }
  }

  /**
   * Outer calibrated wheel highlight ring (`spec.showRimHighlight`) illuminating the 360° degree ticks!
   */
  function renderRimDegreeHighlight(tSec) {
    const pulse = 0.78 + 0.22 * Math.sin(tSec * 2.4);
    const cx = SHEET.discCxM;
    const cy = SHEET.discCyM;
    const rRim = SHEET.discRM * 1.006;
    buf.addRing(cx, cy, rRim, 0.00048, COL_GOLD, 0.86 * pulse, 108);
    buf.addRing(cx, cy, rRim * 0.992, 0.00022, COL_CYAN, 0.44 * pulse, 108);

    const sweepAng = (tSec * 0.85) % (Math.PI * 2);
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      const isMajor = i % 3 === 0;
      const shimmer = 0.55 + 0.45 * Math.pow(0.5 + 0.5 * Math.cos(a - sweepAng), 3);
      const ca = Math.cos(a), sa = Math.sin(a);
      const r0 = SHEET.discRM * (isMajor ? 0.986 : 0.994);
      const r1 = SHEET.discRM * (isMajor ? 1.020 : 1.013);
      buf.addGlowSegment(
        cx + ca * r0, cy + sa * r0,
        cx + ca * r1, cy + sa * r1,
        isMajor ? 0.00032 : 0.00020,
        isMajor ? COL_CYAN : COL_GOLD,
        (isMajor ? 0.92 : 0.68) * shimmer
      );
    }
  }

  function easeOutCubic(u) {
    const t = Math.max(0, Math.min(1, u));
    return 1 - Math.pow(1 - t, 3);
  }

  function normalizeOptionalUnitVec3(v) {
    if (!Array.isArray(v) || v.length < 3) return null;
    const x = toFiniteNumberOrNull(v[0]);
    const y = toFiniteNumberOrNull(v[1]);
    const z = toFiniteNumberOrNull(v[2]);
    if (x === null || y === null || z === null) return null;
    const len = Math.hypot(x, y, z);
    if (!Number.isFinite(len) || len < 1e-9) return null;
    return [x / len, y / len, z / len];
  }

  function drawConformalSquareCorner(poleVec, hx, hy, lonStartDeg, curDiffDeg, M, sqAlpha) {
    const eA = eclipticLonToUnitVec(lonStartDeg);
    const eB = eclipticLonToUnitVec(lonStartDeg + curDiffDeg);
    if (!eA || !eB) return;
    const stepS = 0.04;
    const pStepA = projectVecThroughSky([
      Math.cos(stepS) * poleVec[0] + Math.sin(stepS) * eA[0],
      Math.cos(stepS) * poleVec[1] + Math.sin(stepS) * eA[1],
      Math.cos(stepS) * poleVec[2] + Math.sin(stepS) * eA[2],
    ], M);
    const pStepB = projectVecThroughSky([
      Math.cos(stepS) * poleVec[0] + Math.sin(stepS) * eB[0],
      Math.cos(stepS) * poleVec[1] + Math.sin(stepS) * eB[1],
      Math.cos(stepS) * poleVec[2] + Math.sin(stepS) * eB[2],
    ], M);
    if (!pStepA || !pStepB) return;
    const ux = pStepA.xM - hx, uy = pStepA.yM - hy;
    const vx = pStepB.xM - hx, vy = pStepB.yM - hy;
    const lu = Math.hypot(ux, uy) || 1;
    const lv = Math.hypot(vx, vy) || 1;
    const s = 0.0155;
    const p1x = hx + (ux / lu) * s, p1y = hy + (uy / lu) * s;
    const p2x = hx + (vx / lv) * s, p2y = hy + (vy / lv) * s;
    const pcx = p1x + (vx / lv) * s, pcy = p1y + (vy / lv) * s;
    const sqCol = currentPresetId === "ARCHIVAL_SUN" ? PRESET_PALETTES.ARCHIVAL_SUN.primary : COL_GOLD;
    buf.addGlowSegment(p1x, p1y, pcx, pcy, 0.00042, sqCol, sqAlpha);
    buf.addGlowSegment(p2x, p2y, pcx, pcy, 0.00042, sqCol, sqAlpha);
  }

  function drawEclipticLatitudeDropTick(bodyVec, footVec, bodyPt, footPt, M, rgb, alpha = 0.86) {
    if (!bodyVec || !footVec || !bodyPt || !footPt) return;
    const dot = bodyVec[0] * footVec[0] + bodyVec[1] * footVec[1] + bodyVec[2] * footVec[2];
    // Only draw perpendicular drop tick when celestial latitude |beta| > 0.35 deg
    if (dot > Math.cos(0.35 * DEG2RAD)) return;
    if (bodyPt.visible && footPt.visible) {
      buf.addDashedSegment(bodyPt.xM, bodyPt.yM, footPt.xM, footPt.yM, 0.0026, 0.0018, 0.00024, rgb, alpha, true);
      buf.addDiamond(footPt.xM, footPt.yM, 0.0016, 0.00018, rgb, alpha * 0.92, true);
    } else if (bodyPt.visible || footPt.visible) {
      drawGreatCircleHorizonClipped(bodyVec, footVec, M, 0.00022, rgb, alpha * 0.82, { dashed: true, steps: 12 });
      if (footPt.visible) {
        buf.addDiamond(footPt.xM, footPt.yM, 0.0016, 0.00018, rgb, alpha * 0.92, true);
      }
    }
  }

  function drawPeakGhostMarker(spec, lonB, M, cyanRgb, pulse) {
    const peakLon = toFiniteNumberOrNull(spec?.peakLonDeg);
    if (peakLon === null || shortestArcDeg(peakLon, lonB) <= 0.3) return;
    let peakDiff = mod360(peakLon) - mod360(lonB);
    if (peakDiff > 180.0) peakDiff -= 360.0;
    if (peakDiff < -180.0) peakDiff += 360.0;
    // Subtle dashed cyan ecliptic arc from current live transit lonB to exact peak longitude
    const steps = Math.max(8, Math.min(32, Math.ceil(Math.abs(peakDiff) * 1.5)));
    let prev = null;
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const lon = mod360(lonB + peakDiff * f);
      const v = eclipticLonToUnitVec(lon);
      const p = v ? projectVecThroughSky(v, M) : null;
      if (p && p.visible && prev && prev.visible) {
        if (Math.hypot(p.xM - prev.xM, p.yM - prev.yM) < 0.06 && (i % 2 === 1)) {
          const hzFade = smoothstepAsc(0.0, 0.04, Math.min(p.enuZ, prev.enuZ));
          if (hzFade > 0.02) {
            buf.addGlowSegment(prev.xM, prev.yM, p.xM, p.yM, 0.00024, cyanRgb, 0.54 * hzFade);
          }
        }
      }
      prev = p;
    }
    const peakVec = eclipticLonToUnitVec(peakLon);
    const ptPeak = peakVec ? projectVecThroughSky(peakVec, M) : null;
    if (!ptPeak) return;
    if (ptPeak.visible) {
      const hzFade = smoothstepAsc(0.0, 0.04, ptPeak.enuZ);
      if (hzFade > 0.02) {
        // Hollow cyan diamond ghost marker mirroring `.agi-peak-ghost` in aspect-geometry-inset.js
        const peakCore = currentPresetId === "ARCHIVAL_SUN" ? PRESET_PALETTES.ARCHIVAL_SUN.core : COL_WHITE_HOT;
        buf.addDiamond(ptPeak.xM, ptPeak.yM, 0.0036, 0.00028, cyanRgb, 0.74 * hzFade * pulse, false);
        buf.addDiamond(ptPeak.xM, ptPeak.yM, 0.0012, 0.00016, peakCore, 0.52 * hzFade, true);
      }
    } else {
      buf.addHorizonRimBeacon(ptPeak, cyanRgb, 0.54 * pulse, { force: true, broadArc: false });
    }
  }

  function renderAspectMode(spec, M, tSec) {
    const lonA = toFiniteNumberOrNull(spec.lonADeg);
    const lonB = toFiniteNumberOrNull(spec.lonBDeg);
    if (lonA === null || lonB === null) return;
    const angleDeg = toFiniteNumberOrNull(spec.angleDeg) ?? 0;
    const isLightPal = currentPresetId === "ARCHIVAL_SUN";
    const resolvedToneKey = resolveAspectToneKey(spec.tone, spec.aspectName);
    const rgb = toneToRgb(spec.tone, spec.aspectName, currentPresetId);
    const cyanRgb = resolveLiveCyanRgb(currentPresetId);
    const goldRoleRgb = isLightPal ? PRESET_PALETTES.ARCHIVAL_SUN.primary : COL_GOLD;
    const coreHighlightRgb = isLightPal ? PRESET_PALETTES.ARCHIVAL_SUN.core : COL_WHITE_HOT;
    const pulse = 0.78 + 0.22 * Math.sin(tSec * 2.6);

    // Endpoint role separation:
    //   - `isGlobal` (Live <-> Live): BOTH endpoints Live Cyan / sky role (never pretending one is Natal Gold!)
    //   - `isNatal`  (Natal <-> Natal): BOTH endpoints Natal Gold (never pretending one is Live Cyan!)
    //   - Default    (Transit <-> Natal): Anchor A = Natal Gold, Target B = Live Cyan
    const isGlobalPair = Boolean(spec.isGlobal || (spec.roleA === "live" && spec.roleB === "live"));
    const isNatalPair = !isGlobalPair && Boolean(spec.isNatal || (spec.roleA === "natal" && spec.roleB === "natal"));
    const endpointARgb = isGlobalPair ? cyanRgb : goldRoleRgb;
    const endpointBRgb = isNatalPair
      ? (isLightPal ? [0.38, 0.25, 0.10] : [1.00, 0.88, 0.52])
      : (isGlobalPair ? (isLightPal ? [0.14, 0.45, 0.58] : [0.56, 0.96, 1.00]) : cyanRgb);
    const hingeRgb = isGlobalPair ? cyanRgb : goldRoleRgb;

    // Optional 30° Tropical Ecliptic Wedge(s) rendered BEFORE aspect arcs/compass/markers
    renderTropicalWedges(spec.tropicalWedges, M, tSec);

    const eclVecA = eclipticLonToUnitVec(lonA);
    const eclVecB = eclipticLonToUnitVec(lonB);
    if (!eclVecA || !eclVecB) return;
    // Support true 3D J2000 planet vectors (Moon ~5°, Pluto ~15.5° off ecliptic!) with ecliptic fallback for angles
    const vecA = normalizeOptionalUnitVec3(spec.vecAJ2000) || eclVecA;
    const vecB = normalizeOptionalUnitVec3(spec.vecBJ2000) || eclVecB;
    const ptA = projectVecThroughSky(vecA, M);
    const ptB = projectVecThroughSky(vecB, M);
    const footPtA = projectVecThroughSky(eclVecA, M);
    const footPtB = projectVecThroughSky(eclVecB, M);
    if (!ptA || !ptB) return;

    const aspectLabelA = spec.labelA || spec.bodyA || spec.nameA || spec.fromLabel || "Anchor";
    const aspectLabelB = spec.labelB || spec.bodyB || spec.nameB || spec.toLabel || "Planet";
    const isTensionAspect =
      resolvedToneKey === "tension" ||
      resolvedToneKey === "pivot" ||
      resolvedToneKey === "square" ||
      resolvedToneKey === "opposition" ||
      resolvedToneKey === "retrograde";
    const aspectToneA = isGlobalPair ? "cyan" : "gold";
    const aspectToneB = isTensionAspect
      ? "tension"
      : (isNatalPair ? "gold" : "cyan");
    pushHorizonPullTarget({ vec: vecA, tone: aspectToneA, label: aspectLabelA, isBelow: !ptA.visible });
    pushHorizonPullTarget({ vec: vecB, tone: aspectToneB, label: aspectLabelB, isBelow: !ptB.visible });

    // 1. Conjunction (0°): Brass center hinge + conformal meridian leg pointing to Anchor (A) & Sweeping Leg (B)!
    if (Math.abs(angleDeg) < 5.0 || spec.aspectName === "Conjunction") {
      const conjSweepDur = Number(spec.sweepDurationSec ?? 1.2);
      lastSweepFrac = spec.animateSweep === false ? 1.0 : easeOutCubic(tSec / Math.max(0.25, conjSweepDur));
      lastLockT = lastSweepFrac;
      let conjDiff = mod360(lonB) - mod360(lonA);
      if (conjDiff > 180.0) conjDiff -= 360.0;
      if (conjDiff < -180.0) conjDiff += 360.0;
      // Draw clipped ecliptic arc even when one endpoint sits below the horizon (matching all other aspect branches)
      if (Math.abs(conjDiff) > 0.25) {
        drawEclipticArcSigned(lonA, conjDiff * Math.max(0.02, lastSweepFrac), M, 0.00040, rgb, 0.94, 24);
      }
      const pole = getVisibleEclipticPole(M);
      if (pole.proj && pole.proj.visible && pole.proj.enuZ >= 0.12 && (ptA.visible || ptB.visible)) {
        drawTaperedConformalCompassLeg(pole.vec, lonA, M, 0.00068, 0.00028, endpointARgb, 0.86, 18);
        if (Math.abs(mod360(lonB - lonA)) > 0.4) {
          drawTaperedConformalCompassLeg(pole.vec, lonB, M, 0.00062, 0.00026, endpointBRgb, 0.84, 18);
        }
        buf.addRing(pole.proj.xM, pole.proj.yM, 0.0060, 0.00034, hingeRgb, 0.94, 28);
        buf.addRing(pole.proj.xM, pole.proj.yM, 0.0038, 0.00026, hingeRgb, 0.88, 24);
        buf.addDisc(pole.proj.xM, pole.proj.yM, 0.0018, coreHighlightRgb, 0.96, 16);
      }
      drawEclipticLatitudeDropTick(vecA, eclVecA, ptA, footPtA, M, endpointARgb, 0.86);
      drawEclipticLatitudeDropTick(vecB, eclVecB, ptB, footPtB, M, endpointBRgb, 0.88);
      if (ptA.visible) {
        buf.addSpotlightReticle(ptA.xM, ptA.yM, endpointARgb, tSec, 1.0);
      } else {
        buf.addHorizonRimBeacon(ptA, endpointARgb, pulse, { force: true });
      }
      if (ptB.visible) {
        const sepM = ptA.visible ? Math.hypot(ptB.xM - ptA.xM, ptB.yM - ptA.yM) : Infinity;
        buf.addSpotlightReticle(ptB.xM, ptB.yM, endpointBRgb, tSec, sepM > 0.003 ? 0.96 : 0.86);
        if (ptA.visible && sepM > 0.003) {
          const ex = ptA.xM + (ptB.xM - ptA.xM) * lastSweepFrac;
          const ey = ptA.yM + (ptB.yM - ptA.yM) * lastSweepFrac;
          buf.addGlowSegment(ptA.xM, ptA.yM, ex, ey, 0.00036, endpointBRgb, 0.94);
        }
      } else if (ptA.visible || Math.hypot(ptB.rimXM - ptA.rimXM, ptB.rimYM - ptA.rimYM) > 0.004) {
        buf.addHorizonRimBeacon(ptB, endpointBRgb, pulse, { force: true });
      }
      if (lastSweepFrac > 0.84) {
        drawPeakGhostMarker(spec, lonB, M, endpointBRgb, pulse);
      }
      return;
    }

    const isOpposition = Math.abs(angleDeg - 180.0) < 5.0 || spec.aspectName === "Opposition";
    const isSextile = Math.abs(angleDeg - 60.0) < 5.0 || spec.aspectName === "Sextile";
    const isSquare = Math.abs(angleDeg - 90.0) < 5.0 || spec.aspectName === "Square";

    // 2. True Ecliptic arc from lonA to lonB with animated sweep
    const sweepDur = Number(spec.sweepDurationSec ?? 2.4);
    const sweepFrac = spec.animateSweep === false ? 1.0 : easeOutCubic(tSec / Math.max(0.25, sweepDur));
    lastSweepFrac = sweepFrac;
    lastLockT = sweepFrac;
    let diffDeg;
    if (isOpposition) {
      const curHalf = 180.0 * Math.max(0.02, sweepFrac);
      // Draw both +180° and -180° ecliptic hemispheres smoothly clipped to visible sky -> 100% continuous!
      drawEclipticArcSigned(lonA, +curHalf, M, 0.00044, rgb, 0.96, 56);
      drawEclipticArcSigned(lonA, -curHalf, M, 0.00044, rgb, 0.96, 56);
      drawEclipticDegreeTicks(lonA, +curHalf, M, rgb, 15, 30, 1.0, hingeRgb);
      drawEclipticDegreeTicks(lonA, -curHalf, M, rgb, 15, 30, 1.0, hingeRgb);
      diffDeg = +180.0;
    } else {
      diffDeg = mod360(lonB) - mod360(lonA);
      if (diffDeg > 180.0) diffDeg -= 360.0;
      if (diffDeg < -180.0) diffDeg += 360.0;
      const curDiff = diffDeg * Math.max(0.02, sweepFrac);
      // High-visibility engraved ecliptic arc + live inscribed 15°/30° protractor ticks
      drawEclipticArcSigned(lonA, curDiff, M, 0.00044, rgb, 0.98, 68);
      drawEclipticDegreeTicks(lonA, curDiff, M, rgb, 15, 30, 1.0, hingeRgb);
    }
    const curDiff = diffDeg * Math.max(0.02, sweepFrac);

    // 3. Opposition (180°): Full-dome luminous mirror diameter + brass fulcrum + drift flicker guard (`enuZ >= -0.04`)
    if (isOpposition) {
      const aNear = ptA.visible || ptA.enuZ >= -0.04;
      const bNear = ptB.visible || ptB.enuZ >= -0.04;
      const ax = ptA.visible ? ptA.xM : ptA.rimXM;
      const ay = ptA.visible ? ptA.yM : ptA.rimYM;
      const bx = ptB.visible ? ptB.xM : ptB.rimXM;
      const by = ptB.visible ? ptB.yM : ptB.rimYM;
      const ex = ax + (bx - ax) * sweepFrac;
      const ey = ay + (by - ay) * sweepFrac;
      buf.addGlowSegment(ax, ay, ex, ey, 0.00044, hingeRgb, 0.72);
      buf.addDashedSegment(ax, ay, ex, ey, 0.0056, 0.0030, 0.00040, rgb, 0.96, true);
      // Ornate brass mirror fulcrum medallion at center once past halfway
      if (sweepFrac > 0.45) {
        const fAlpha = Math.min(1.0, (sweepFrac - 0.45) / 0.35);
        const mx = 0.5 * (ax + bx);
        const my = 0.5 * (ay + by);
        buf.addRing(mx, my, 0.0060, 0.00034, hingeRgb, 0.94 * fAlpha * pulse, 32);
        buf.addRing(mx, my, 0.0038, 0.00024, hingeRgb, 0.84 * fAlpha, 24);
        buf.addGlowSegment(mx - 0.0082, my, mx + 0.0082, my, 0.00022, hingeRgb, 0.72 * fAlpha);
        buf.addGlowSegment(mx, my - 0.0082, mx, my + 0.0082, 0.00022, hingeRgb, 0.72 * fAlpha);
        buf.addDiamond(mx, my, 0.0022, 0.00024, coreHighlightRgb, 0.96 * fAlpha, true);
      }
      drawEclipticLatitudeDropTick(vecA, eclVecA, ptA, footPtA, M, endpointARgb, 0.86);
      if (sweepFrac > 0.94) drawEclipticLatitudeDropTick(vecB, eclVecB, ptB, footPtB, M, endpointBRgb, 0.86);
      if (ptA.visible) buf.addSpotlightReticle(ptA.xM, ptA.yM, endpointARgb, tSec, 1.0);
      else if (aNear) buf.addSpotlightReticle(ax, ay, endpointARgb, tSec, 0.92);
      else buf.addHorizonRimBeacon(ptA, endpointARgb, pulse, { force: true });
      if (sweepFrac > 0.94) {
        if (ptB.visible) buf.addSpotlightReticle(ptB.xM, ptB.yM, endpointBRgb, tSec, 1.0);
        else if (bNear) buf.addSpotlightReticle(bx, by, endpointBRgb, tSec, 0.92);
        else buf.addHorizonRimBeacon(ptB, endpointBRgb, pulse, { force: true });
        drawPeakGhostMarker(spec, lonB, M, endpointBRgb, pulse);
      }
      return;
    }

    // 4. Conformal 3D Brass Drafting Compass / Celestial Divider!
    // Hinged at the conformal Visible Ecliptic Pole (Earth/Measurement Center), tapered brass legs sweep A -> B!
    // Gated on (ptA.visible || ptB.visible) so nighttime aspects (e.g. Sun below horizon, MC overhead) STILL render!
    const pole = getVisibleEclipticPole(M);
    if (pole.proj && pole.proj.visible && pole.proj.enuZ >= 0.12 && (ptA.visible || ptB.visible)) {
      const compassAlpha = sweepFrac < 0.99 ? 0.96 : 0.80 + 0.14 * Math.sin(tSec * 1.9);
      // Tapered dual divider legs: Fixed leg (Anchor A) + Sweeping Active leg (Target B)
      drawTaperedConformalCompassLeg(pole.vec, lonA, M, 0.00072, 0.00028, endpointARgb, compassAlpha * 0.92, 18);
      drawTaperedConformalCompassLeg(pole.vec, lonA + curDiff, M, 0.00072, 0.00028, rgb, compassAlpha, 18);

      // Double calibrated conformal brass protractor arcs around the hinge
      drawConformalPoleProtractor(pole.vec, lonA, curDiff, M, hingeRgb, compassAlpha * 0.92, 0.24, 28);
      drawConformalPoleProtractor(pole.vec, lonA, curDiff, M, rgb, compassAlpha * 0.72, 0.29, 28);

      // Ornate triple brass hinge pivot medallion + 4 axial cross-ticks marking Earth/Measurement Center
      const hx = pole.proj.xM;
      const hy = pole.proj.yM;
      buf.addRing(hx, hy, 0.0060, 0.00036, hingeRgb, compassAlpha * 0.94, 32);
      buf.addRing(hx, hy, 0.0038, 0.00026, hingeRgb, compassAlpha * 0.88, 24);
      buf.addDisc(hx, hy, 0.0018, coreHighlightRgb, compassAlpha * 0.96, 16);
      buf.addGlowSegment(hx - 0.0085, hy, hx - 0.0060, hy, 0.00024, hingeRgb, compassAlpha * 0.86);
      buf.addGlowSegment(hx + 0.0060, hy, hx + 0.0085, hy, 0.00024, hingeRgb, compassAlpha * 0.86);
      buf.addGlowSegment(hx, hy - 0.0085, hx, hy - 0.0060, 0.00024, hingeRgb, compassAlpha * 0.86);
      buf.addGlowSegment(hx, hy + 0.0060, hx, hy + 0.0085, 0.00024, hingeRgb, compassAlpha * 0.86);

      // Exact conformal 90° right-angle square corner at the brass hinge!
      if (isSquare && sweepFrac > 0.65) {
        const sqAlpha = Math.min(1.0, (sweepFrac - 0.65) / 0.30) * 0.98;
        drawConformalSquareCorner(pole.vec, hx, hy, lonA, curDiff, M, sqAlpha);
      }
    } else if (ptA.visible || ptB.visible) {
      // Fallback when Ecliptic Pole is below/near horizon: clean caliper legs WITHOUT bogus screen-hinge protractor ticks
      const vCurB = eclipticLonToUnitVec(lonA + curDiff);
      const pCurB = vCurB ? projectVecThroughSky(vCurB, M) : null;
      if (ptA.visible && pCurB && pCurB.visible) {
        buf.addDraftingCompass(SHEET.discCxM, SHEET.discCyM, ptA.xM, ptA.yM, pCurB.xM, pCurB.yM, rgb, 0.86, {
          showProtractorArc: false,
          showDegreeTicks: false,
          primaryRgb: hingeRgb,
          coreRgb: coreHighlightRgb,
        });
      }
    }

    // 5. High-visibility dashed geometric chord for 90° Square & 120° Trine (omitted on 60° Sextile to avoid fake triangle!)
    if (!isSextile && ptA.visible && ptB.visible && sweepFrac > 0.80) {
      const chordAlpha = Math.min(1.0, (sweepFrac - 0.80) / 0.20) * 0.92;
      buf.addDashedSegment(ptA.xM, ptA.yM, ptB.xM, ptB.yM, 0.0046, 0.0028, 0.00036, rgb, chordAlpha, true);
    }

    // 5b. Perpendicular ecliptic latitude drop ticks when a 3D planet sits off the ecliptic plane (Moon/Pluto/etc.)
    drawEclipticLatitudeDropTick(vecA, eclVecA, ptA, footPtA, M, endpointARgb, 0.86);
    if (sweepFrac > 0.84) {
      drawEclipticLatitudeDropTick(vecB, eclVecB, ptB, footPtB, M, endpointBRgb, 0.88);
    }

    // 6. Refined Tight Editorial Endpoint Hair-Rings (strictly <= 6.8 mm!)
    if (ptA.visible) {
      buf.addSpotlightReticle(ptA.xM, ptA.yM, endpointARgb, tSec, 1.0);
    } else {
      buf.addHorizonRimBeacon(ptA, endpointARgb, pulse, { force: true });
    }
    if (sweepFrac > 0.84) {
      if (ptB.visible) {
        buf.addSpotlightReticle(ptB.xM, ptB.yM, endpointBRgb, tSec, 1.0);
      } else {
        buf.addHorizonRimBeacon(ptB, endpointBRgb, pulse, { force: true });
      }
      drawPeakGhostMarker(spec, lonB, M, endpointBRgb, pulse);
    }
  }

  function getRetrogradeTiming(spec) {
    const path = Array.isArray(spec?.pathJ2000) ? spec.pathJ2000 : [];
    const n = path.length;
    if (n < 4) return { n, sRx: 1, sDir: 2, rxU: 0.30, dirU: 0.70 };
    const sRx = Math.max(1, Math.min(n - 3, Number(spec.stationRxIdx ?? Math.floor(n * 0.30))));
    const sDir = Math.max(sRx + 2, Math.min(n - 2, Number(spec.stationDirIdx ?? Math.floor(n * 0.70))));
    return { n, sRx, sDir, rxU: sRx / (n - 1), dirU: sDir / (n - 1) };
  }

  function renderRetrogradeMode(spec, M, tSec) {
    const path = Array.isArray(spec.pathJ2000) ? spec.pathJ2000 : [];
    const { n, sRx, sDir, rxU, dirU } = getRetrogradeTiming(spec);
    if (n < 4) return;

    // Smooth 9-second looping progress with gentle dramatic pauses at Station ℞ & Station Direct!
    // Optional `clampPhase` ("forward_in" or "station_dir") constrains Lesson IV Steps 1 & 4 so normal eastward narration NEVER loops backward!
    const rawU = (tSec % RETRO_PERIOD) / RETRO_PERIOD;
    rxRawU = rawU;
    rxStationRxU = rxU;
    rxStationDirU = dirU;
    let prog = rawU;
    if (spec.clampPhase === "forward_in") {
      const span = Math.max(0.08, rxU * 0.88);
      prog = (tSec % 5.5) / 5.5 * span;
    } else if (spec.clampPhase === "station_dir") {
      const startU = Math.max(dirU - 0.015, 0.0);
      const span = Math.max(0.08, 1.0 - startU);
      prog = Math.min(0.99, startU + ((tSec % 5.5) / 5.5) * span);
    } else if (spec.progress != null && spec.animated === false && !spec.jumpToPhase && !spec.keepProgress) {
      prog = Math.max(0, Math.min(1, Number(spec.progress)));
    } else {
      // Smooth non-linear time warp slowing slightly at rxU and dirU
      const w1 = Math.exp(-Math.pow((rawU - rxU) / 0.075, 2));
      const w2 = Math.exp(-Math.pow((rawU - dirU) / 0.075, 2));
      const pull1 = (rxU - rawU) * 0.34 * w1;
      const pull2 = (dirU - rawU) * 0.34 * w2;
      prog = Math.max(0.0, Math.min(1.0, rawU + pull1 + pull2));
    }
    rxProgress = prog;

    // Classify live phase for narration ribbon sync
    if (Math.abs(prog - rxU) < 0.032) {
      rxPhase = "station_rx";
    } else if (Math.abs(prog - dirU) < 0.032) {
      rxPhase = "station_dir";
    } else if (prog < rxU) {
      rxPhase = "forward_in";
    } else if (prog <= dirU) {
      rxPhase = "retrograde";
    } else {
      rxPhase = "forward_out";
    }

    // Project all J2000 orbital samples directly through live skyMatrix at their TRUE
    // astronomical sky coordinates (zero synthetic perpendicular S-wave detour away from stars!).
    const projPts = new Array(n);
    for (let i = 0; i < n; i++) {
      const p = path[i];
      projPts[i] = {
        ...projectVecThroughSky([p[0], p[1], p[2]], M),
        isRx: Boolean(p[3]),
      };
    }

    // Draw prograde (warm burnished gold / bright cyan on Station Direct) and retrograde (luminous cinnabar-ember) loop segments
    const isStationDirView = spec.clampPhase === "station_dir";
    for (let i = 0; i < n - 1; i++) {
      const a = projPts[i];
      const b = projPts[i + 1];
      if (!a.visible || !b.visible) continue;
      if (Math.hypot(b.xM - a.xM, b.yM - a.yM) > 0.12) continue;
      const hzFade = smoothstepAsc(0.0, 0.04, Math.min(a.enuZ, b.enuZ));
      if (hzFade < 0.02) continue;
      const segRx = a.isRx || b.isRx;
      const isForwardOut = i >= sDir;
      const col = segRx
        ? COL_EMBER
        : (isStationDirView && isForwardOut ? resolveLiveCyanRgb(currentPresetId) : COL_GOLD);
      const hw = segRx
        ? (isStationDirView ? 0.00068 : 0.00125)
        : (isStationDirView && isForwardOut ? 0.00118 : 0.00072);
      const alpha = segRx
        ? (isStationDirView ? 0.50 : 0.98) * hzFade
        : (isStationDirView && isForwardOut ? 0.98 : 0.72) * hzFade;
      buf.addGlowSegment(a.xM, a.yM, b.xM, b.yM, hw, col, alpha);
    }

    // Crisp engraved diamond markers at Station ℞ (ember) and Station Direct (gold-cyan)
    const pRx = projPts[sRx];
    const pDir = projPts[sDir];
    if (pRx?.visible) {
      buf.addDiamond(pRx.xM, pRx.yM, isStationDirView ? 0.0044 : 0.0062, 0.00056, COL_EMBER, isStationDirView ? 0.65 : 0.98, false);
      buf.addDiamond(pRx.xM, pRx.yM, 0.0022, 0.00032, COL_WHITE_HOT, 0.92, true);
    }
    if (pDir?.visible) {
      buf.addDiamond(pDir.xM, pDir.yM, isStationDirView ? 0.0068 : 0.0052, 0.00060, COL_CYAN, 0.98, false);
      buf.addDiamond(pDir.xM, pDir.yM, 0.0025, 0.00034, COL_WHITE_HOT, 0.96, true);
    }

    // Animated traveling planet beacon gliding along the real orbital S-loop (with smooth wrap fade!)
    const fIdx = prog * (n - 1);
    const i0 = Math.min(n - 2, Math.floor(fIdx));
    const frac = fIdx - i0;
    const pa = projPts[i0];
    const pb = projPts[i0 + 1];
    // Match wrapFade cycle period to active loop period (`5.5s` when clamped, `RETRO_PERIOD` otherwise — closes FLAG-B05!)
    const activeCycleU = (spec.clampPhase === "forward_in" || spec.clampPhase === "station_dir")
      ? ((tSec % 5.5) / 5.5)
      : rawU;
    const wrapFade = Math.min(smoothstepAsc(0.0, 0.06, activeCycleU), 1.0 - smoothstepAsc(0.94, 1.0, activeCycleU));
    if (pa.visible && pb.visible && wrapFade > 0.04) {
      const bx = pa.xM + (pb.xM - pa.xM) * frac;
      const by = pa.yM + (pb.yM - pa.yM) * frac;
      const beaconCol = rxPhase === "retrograde" || rxPhase === "station_rx" ? COL_EMBER : resolveLiveCyanRgb(currentPresetId);
      buf.addPulsingBeacon(bx, by, beaconCol, tSec, 0.0, 1.0 * (0.72 + 0.28 * wrapFade));
    } else if (pa && !pa.visible) {
      const pulse = 0.78 + 0.22 * Math.sin(tSec * 2.6);
      buf.addHorizonRimBeacon(pa, COL_EMBER, pulse * wrapFade);
      const midVec = path[i0];
      if (midVec) {
        pushHorizonPullTarget({ vec: [midVec[0], midVec[1], midVec[2]], tone: "retrograde", label: spec.planetName || "Retrograde", isBelow: true });
      }
    }
  }

  function renderPrecessionMode(spec, M, tSec) {
    const signIdxFallback = toFiniteNumberOrNull(spec.signIndex) ?? 0;
    const startDeg = toFiniteNumberOrNull(spec.tropicalStartDeg) ?? (signIdxFallback * 30);
    const endDeg = toFiniteNumberOrNull(spec.tropicalEndDeg) ?? (startDeg + 30);
    const spanDeg = mod360(endDeg - startDeg) || 30.0;
    const pulse = 0.82 + 0.18 * Math.sin(tSec * 2.2);

    // Lesson V Step 3 Dual-Layer Proof: Clean side-by-side 30° Tropical Cyan Boxes vs. Unequal Gold IAU Spans
    // (Skip single-sign twin caliper + north Ecliptic Pole wedge so ZERO visual clutter overlaps the comparison!)
    if (Array.isArray(spec.multiBrackets) && spec.multiBrackets.length) {
      const drawOffsetBand = (sDeg, spDeg, offsetM, col, hw, alpha, isDashed = false) => {
        const steps = 22;
        let prev = null;
        for (let i = 0; i <= steps; i++) {
          const lon = mod360(sDeg + spDeg * (i / steps));
          const v0 = eclipticLonToUnitVec(lon);
          const v1 = eclipticLonToUnitVec(lon + 0.7);
          const p0 = v0 ? projectVecThroughSky(v0, M) : null;
          const p1 = v1 ? projectVecThroughSky(v1, M) : null;
          if (p0 && p1 && p0.visible && p1.visible) {
            const dx = p1.xM - p0.xM, dy = p1.yM - p0.yM;
            const len = Math.hypot(dx, dy) || 1;
            const nx = -dy / len, ny = dx / len;
            const pt = { xM: p0.xM + nx * offsetM, yM: p0.yM + ny * offsetM };
            if (prev && Math.hypot(pt.xM - prev.xM, pt.yM - prev.yM) < 0.05) {
              if (isDashed) buf.addDashedSegment(prev.xM, prev.yM, pt.xM, pt.yM, 0.0038, 0.0024, hw, col, alpha, true);
              else buf.addGlowSegment(prev.xM, prev.yM, pt.xM, pt.yM, hw, col, alpha);
            }
            prev = pt;
          } else {
            prev = null;
          }
        }
        for (const endLon of [sDeg, sDeg + spDeg]) {
          const v0 = eclipticLonToUnitVec(endLon);
          const v1 = eclipticLonToUnitVec(endLon + 0.7);
          const p0 = v0 ? projectVecThroughSky(v0, M) : null;
          const p1 = v1 ? projectVecThroughSky(v1, M) : null;
          if (p0 && p1 && p0.visible && p1.visible) {
            const dx = p1.xM - p0.xM, dy = p1.yM - p0.yM;
            const len = Math.hypot(dx, dy) || 1;
            const nx = -dy / len, ny = dx / len;
            buf.addGlowSegment(p0.xM, p0.yM, p0.xM + nx * offsetM, p0.yM + ny * offsetM, hw * 1.15, col, alpha);
          }
        }
      };

      for (const b of spec.multiBrackets) {
        const bStart = toFiniteNumberOrNull(b?.startDeg);
        if (bStart === null) continue;
        const bSpan = toFiniteNumberOrNull(b?.spanDeg) ?? 30;
        drawOffsetBand(bStart, bSpan, +0.0088, COL_CYAN, 0.00038, 0.94 * pulse, false);
        drawEclipticDegreeTicks(bStart, bSpan, M, COL_CYAN, 10, 30);
      }
      if (Array.isArray(spec.iauSpans)) {
        for (const s of spec.iauSpans) {
          const sStart = toFiniteNumberOrNull(s?.startDeg);
          const sSpan = toFiniteNumberOrNull(s?.spanDeg);
          if (sStart === null || sSpan === null) continue;
          drawOffsetBand(sStart, sSpan, -0.0098, COL_GOLD, 0.00040, 0.96, true);
        }
      }
      return;
    }

    // Optional full-Ecliptic 12 × 30° seasonal division ticks ("Dividing the 360-degree path by twelve")
    if (spec.showAllTwelveDivisions) {
      drawEclipticArcSigned(0, 180, M, 0.00030, COL_GOLD, 0.78, 48);
      drawEclipticArcSigned(180, 180, M, 0.00030, COL_GOLD, 0.78, 48);
      drawEclipticDegreeTicks(0, 360, M, COL_GOLD, 30, 30);
    }

    // Animated sweep across the 30° Tropical slice
    const sweepDur = toFiniteNumberOrNull(spec.sweepDurationSec) ?? 2.4;
    const sweepFrac = spec.animateSweep === false ? 1.0 : easeOutCubic(tSec / Math.max(0.25, sweepDur));
    const curSpan = spanDeg * Math.max(0.04, sweepFrac);

    // Refined engraved 30° archival caliper arc along the live Ecliptic (slender, zero chunky bar!)
    drawTropicalSignWedge(startDeg, curSpan, M, tSec, {
      offsetM: 0.0016,
      bandHalfW: 0.0010,
      railHalfW: 0.00022,
      centerHalfW: 0.00014,
      gateHalf: 0.0052,
      serifLen: 0.0026,
      gateHalfW: 0.00028,
      diamondR: 0.0022,
      segs: 40,
      pulse,
      alpha: 0.82,
      tone: "cyan",
      showTicks: true,
      showGates: true,
      showStartGate: true,
      showEndGate: sweepFrac > 0.88,
      endGateDeg: startDeg + spanDeg,
      showDiamonds: true,
      showRimBeacons: true,
    });

    // Conformal Ecliptic Pole caliper legs: OPT-IN only (`showPoleCaliper === true`) so Precession
    // NEVER shoots stray compass legs into NE no-man's-land — drift stays locked to the instrument!
    if (spec.showPoleCaliper === true) {
      const pole = getVisibleEclipticPole(M);
      const vStart = eclipticLonToUnitVec(startDeg);
      const pStart = vStart ? projectVecThroughSky(vStart, M) : null;
      if (pole.proj && pole.proj.visible && pole.proj.enuZ >= 0.14 && pStart && pStart.visible) {
        const compassAlpha = sweepFrac < 0.99 ? 0.72 : 0.34 + 0.08 * Math.sin(tSec * 1.8);
        drawConformalMeridianLeg(pole.vec, startDeg, M, 0.00018, COL_GOLD, compassAlpha, 14);
        drawConformalMeridianLeg(pole.vec, startDeg + curSpan, M, 0.00020, COL_CYAN, compassAlpha, 14);
        drawConformalPoleProtractor(pole.vec, startDeg, curSpan, M, COL_GOLD, compassAlpha, 0.22, 16);
      }
    }

    // Crisp 0° Aries (Vernal Equinox) anchor marker so viewers immediately see where 0° Aries starts!
    if (spec.showVernalEquinoxAnchor !== false) {
      const vEq = eclipticLonToUnitVec(0);
      const pEq = vEq ? projectVecThroughSky(vEq, M) : null;
      if (pEq && pEq.visible) {
        buf.addSpotlightReticle(pEq.xM, pEq.yM, COL_GOLD, tSec, 0.98);
        buf.addDiamond(pEq.xM, pEq.yM, 0.0044, 0.00038, COL_WHITE_HOT, 0.96, true);
      } else if (pEq) {
        buf.addHorizonRimBeacon(pEq, COL_GOLD, pulse, { force: true });
      }
    }

    // Optional spotlighted planet reticle sitting right inside its glowing 30° seasonal slice (Lesson I Step 3)
    const highlightLonDeg = toFiniteNumberOrNull(spec.highlightLonDeg);
    if (highlightLonDeg !== null) {
      const vHi = eclipticLonToUnitVec(highlightLonDeg);
      const hp = vHi ? projectVecThroughSky(vHi, M) : null;
      if (hp && hp.visible) {
        buf.addSpotlightReticle(hp.xM, hp.yM, resolveLiveCyanRgb(currentPresetId), tSec, 0.98);
      } else if (hp) {
        buf.addHorizonRimBeacon(hp, resolveLiveCyanRgb(currentPresetId), pulse);
      }
    }

    // Optional animated axial precession drift bridge (~30° for 150 BCE -> 2026 CE)
    if (spec.showDriftArc) {
      const targetDrift = toFiniteNumberOrNull(spec.driftSpanDeg) ?? 30.4;
      const explicitDriftFrac = toFiniteNumberOrNull(spec.driftFrac);
      const driftFrac = explicitDriftFrac !== null
        ? Math.max(0.0, Math.min(1.0, explicitDriftFrac))
        : easeOutCubic(Math.max(0, tSec - 0.35) / 2.2);
      if (driftFrac > 0.02) {
        const midTrop = mod360(startDeg + 15.0);
        const curDrift = targetDrift * driftFrac;
        drawEclipticArcSigned(midTrop, curDrift, M, 0.00038, COL_GOLD, 0.96 * pulse, 28);
        drawEclipticDegreeTicks(midTrop, curDrift, M, COL_GOLD, 5, 10);
        const vTrop = eclipticLonToUnitVec(midTrop);
        const vSid = eclipticLonToUnitVec(midTrop + curDrift);
        const pTrop = vTrop ? projectVecThroughSky(vTrop, M) : null;
        const pSid = vSid ? projectVecThroughSky(vSid, M) : null;
        if (pTrop && pTrop.visible) buf.addDiamond(pTrop.xM, pTrop.yM, 0.0028, 0.00028, COL_CYAN, 0.96, true);
        if (pSid && pSid.visible) buf.addSpotlightReticle(pSid.xM, pSid.yM, COL_GOLD, tSec, 0.96);
      }
    }
  }

  const HOUSE_ROMAN_LABELS = Object.freeze([
    "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII",
  ]);

  const VECTOR_GLYPH_STROKES = Object.freeze({
    I: [
      [[0.0, -0.5], [0.0, 0.5]],
      [[-0.24, 0.5], [0.24, 0.5]],
      [[-0.24, -0.5], [0.24, -0.5]],
    ],
    V: [
      [[-0.38, 0.5], [0.0, -0.5]],
      [[0.0, -0.5], [0.38, 0.5]],
    ],
    X: [
      [[-0.36, 0.5], [0.36, -0.5]],
      [[-0.36, -0.5], [0.36, 0.5]],
    ],
    A: [
      [[-0.38, -0.5], [0.0, 0.5]],
      [[0.0, 0.5], [0.38, -0.5]],
      [[-0.22, -0.1], [0.22, -0.1]],
    ],
    S: [
      [[0.34, 0.36], [0.08, 0.5]],
      [[0.08, 0.5], [-0.26, 0.38]],
      [[-0.26, 0.38], [-0.32, 0.16]],
      [[-0.32, 0.16], [0.32, -0.14]],
      [[0.32, -0.14], [0.26, -0.40]],
      [[0.26, -0.40], [-0.08, -0.5]],
      [[-0.08, -0.5], [-0.34, -0.36]],
    ],
    C: [
      [[0.36, 0.34], [0.08, 0.5]],
      [[0.08, 0.5], [-0.26, 0.36]],
      [[-0.26, 0.36], [-0.36, 0.0]],
      [[-0.36, 0.0], [-0.26, -0.36]],
      [[-0.26, -0.36], [0.08, -0.5]],
      [[0.08, -0.5], [0.36, -0.34]],
    ],
    D: [
      [[-0.34, -0.5], [-0.34, 0.5]],
      [[-0.34, 0.5], [0.10, 0.5]],
      [[0.10, 0.5], [0.36, 0.22]],
      [[0.36, 0.22], [0.36, -0.22]],
      [[0.36, -0.22], [0.10, -0.5]],
      [[0.10, -0.5], [-0.34, -0.5]],
    ],
    M: [
      [[-0.40, -0.5], [-0.40, 0.5]],
      [[-0.40, 0.5], [0.0, -0.04]],
      [[0.0, -0.04], [0.40, 0.5]],
      [[0.40, 0.5], [0.40, -0.5]],
    ],
  });

  function drawVectorTag(text, xM, yM, charH, rgb, alpha) {
    if (!text || alpha < 0.04) return;
    const str = String(text).toUpperCase();
    const charW = charH * 0.78;
    const gap = charH * 0.26;
    const totalW = str.length * charW + Math.max(0, str.length - 1) * gap;
    const xStart = xM - totalW * 0.5 + charW * 0.5;
    const hw = Math.max(0.00014, charH * 0.055);
    for (let i = 0; i < str.length; i++) {
      const strokes = VECTOR_GLYPH_STROKES[str[i]];
      if (!strokes) continue;
      const cxChar = xStart + i * (charW + gap);
      for (let s = 0; s < strokes.length; s++) {
        const [a, b] = strokes[s];
        buf.addSegment(
          cxChar + a[0] * charW, yM + a[1] * charH,
          cxChar + b[0] * charW, yM + b[1] * charH,
          hw,
          rgb,
          alpha
        );
      }
    }
  }

  /**
   * Animated 12-House Ecliptic Horizon & Meridian overlay (Lesson I Step 4):
   * Projects true Whole-Sign House ecliptic cusp longitudes (`signStart + h * 30`,
   * where `signStart = Math.floor(mod360(ascLonDeg) / 30) * 30`)
   * onto the live precessed above-horizon Ecliptic for BOTH Northern & Southern Hemispheres,
   * marks exact ASC (East horizon), DSC (West horizon), and MC (Local Meridian using `spec.mcLonDeg`),
   * labels visible houses (VII..XII) cleanly along the ecliptic arc, and indicates underground
   * houses (I..VI) subtly along the lower horizon rim without drawing fake spokes across the sky dome!
   */
  function renderHousesMode(spec, M, tSec) {
    const pulse = 0.84 + 0.16 * Math.sin(tSec * 2.1);
    const cx = SHEET.discCxM;
    const cy = SHEET.discCyM;
    const R = SHEET.discRM * 0.982;
    const cyanCol = resolveLiveCyanRgb(currentPresetId);

    // 1. High-visibility gold local horizon ring
    buf.addRing(cx, cy, R, 0.00046, COL_GOLD, 0.88 * pulse, 96);
    buf.addRing(cx, cy, R * 0.972, 0.00020, COL_GOLD, 0.42, 96);

    const ascLonDeg = toFiniteNumberOrNull(spec.ascLonDeg);
    if (ascLonDeg === null) {
      // Noon-chart / time-unknown honesty: draw local horizon ring only; never fabricate house cusps.
      return;
    }

    const dscLonDeg = mod360(ascLonDeg + 180.0);
    const mcLonDeg = toFiniteNumberOrNull(spec.mcLonDeg);

    const vAsc = eclipticLonToUnitVec(ascLonDeg);
    const vDsc = eclipticLonToUnitVec(dscLonDeg);
    const vMc = mcLonDeg !== null ? eclipticLonToUnitVec(mcLonDeg) : null;
    const pAsc = vAsc ? projectVecThroughSky(vAsc, M) : null;
    const pDsc = vDsc ? projectVecThroughSky(vDsc, M) : null;
    const pMc = vMc ? projectVecThroughSky(vMc, M) : null;

    // 2. Project all 12 Whole-Sign House ecliptic cusps (`Math.floor(ascLonDeg / 30) * 30 + h * 30`)
    //    along the real Ecliptic, matching astrology.js / truth-engine.js / readings-engine.js 1:1.
    //    Above-horizon houses draw curved ecliptic house arcs, transverse caliper cusp gates, and
    //    engraved Roman numerals; underground houses render only as subtle horizon-rim azimuth ticks.
    const risingSignIdx = Math.floor(mod360(ascLonDeg) / 30.0) % 12;
    const risingSignStartDeg = risingSignIdx * 30.0;
    const mcHouseNum =
      mcLonDeg !== null
        ? ((Math.floor(mod360(mcLonDeg) / 30.0) - risingSignIdx + 12) % 12) + 1
        : 10;
    const icHouseNum =
      mcLonDeg !== null
        ? ((Math.floor(mod360(mcLonDeg + 180.0) / 30.0) - risingSignIdx + 12) % 12) + 1
        : 4;
    const revealCount = Math.min(12, Math.max(1, Math.floor(1 + (tSec / 0.22))));
    let visibleHouseSeq = 0;

    for (let h = 0; h < 12; h++) {
      const hNum = h + 1;
      const cuspLon = mod360(risingSignStartDeg + h * 30.0);
      const midLon = mod360(cuspLon + 15.0);
      const vCusp = eclipticLonToUnitVec(cuspLon);
      const vMid = eclipticLonToUnitVec(midLon);
      const vMidNext = eclipticLonToUnitVec(mod360(midLon + 1.0));
      const pCusp = vCusp ? projectVecThroughSky(vCusp, M) : null;
      const pMid = vMid ? projectVecThroughSky(vMid, M) : null;
      const pMidNext = vMidNext ? projectVecThroughSky(vMidNext, M) : null;

      const isAboveHorizon = Boolean(pMid && pMid.visible && pMid.enuZ > 0.005);

      if (isAboveHorizon) {
        const orderIdx = visibleHouseSeq++;
        if (orderIdx >= revealCount) continue;
        const arcT = easeOutCubic(Math.min(1.0, Math.max(0.0, (tSec - orderIdx * 0.18) / 0.48)));
        const isAngular = (hNum === 1 || hNum === 7 || hNum === mcHouseNum || hNum === icHouseNum);
        const arcCol = isAngular ? COL_GOLD : cyanCol;

        // Curved ecliptic house arc + soft luminous band along the true precessed Ecliptic
        if (arcT > 0.04) {
          const spanDeg = 30.0 * arcT;
          drawEclipticArcSigned(cuspLon, spanDeg, M, 0.00145, arcCol, (isAngular ? 0.20 : 0.14) * pulse, 24);
          drawEclipticArcSigned(cuspLon, spanDeg, M, isAngular ? 0.00044 : 0.00032, arcCol, (isAngular ? 0.94 : 0.80), 24);
          drawEclipticDegreeTicks(cuspLon, spanDeg, M, arcCol, 10, 30, 0.72, COL_GOLD);
        }

        // Transverse caliper boundary gate at visible house cusp along true ecliptic normal
        if (pCusp && pCusp.visible && pCusp.enuZ > 0.01) {
          const vCuspNext = eclipticLonToUnitVec(mod360(cuspLon + 1.0));
          const pCuspNext = vCuspNext ? projectVecThroughSky(vCuspNext, M) : null;
          if (pCuspNext && pCuspNext.visible) {
            const dx = pCuspNext.xM - pCusp.xM;
            const dy = pCuspNext.yM - pCusp.yM;
            const dLen = Math.hypot(dx, dy);
            if (dLen > 1e-6) {
              const nx = -dy / dLen;
              const ny = dx / dLen;
              const gateHalf = isAngular ? 0.0072 : 0.0052;
              buf.addGlowSegment(
                pCusp.xM - nx * gateHalf, pCusp.yM - ny * gateHalf,
                pCusp.xM + nx * gateHalf, pCusp.yM + ny * gateHalf,
                isAngular ? 0.00036 : 0.00024,
                isAngular ? COL_GOLD : cyanCol,
                0.92 * arcT
              );
              buf.addDiamond(pCusp.xM, pCusp.yM, isAngular ? 0.0032 : 0.0022, 0.00024, COL_GOLD, 0.94 * arcT, true);
            }
          }
        }

        // Engraved Roman numeral (`VII`..`XII`) offset cleanly from the ecliptic rail toward disc interior
        if (arcT > 0.55 && pMid && pMidNext && pMidNext.visible) {
          const dx = pMidNext.xM - pMid.xM;
          const dy = pMidNext.yM - pMid.yM;
          const dLen = Math.hypot(dx, dy) || 1.0;
          let nx = -dy / dLen;
          let ny = dx / dLen;
          // Orient normal toward zenith/disc center so labels never clip off the horizon rim in either hemisphere
          const toCenterX = cx - pMid.xM;
          const toCenterY = cy - pMid.yM;
          if (nx * toCenterX + ny * toCenterY < 0) {
            nx = -nx;
            ny = -ny;
          }
          const lblOff = 0.0115;
          const lx = pMid.xM + nx * lblOff;
          const ly = pMid.yM + ny * lblOff;
          if (Math.hypot(lx - cx, ly - cy) < R * 0.93) {
            drawVectorTag(HOUSE_ROMAN_LABELS[h], lx, ly, 0.0052, isAngular ? COL_GOLD : COL_WHITE_HOT, 0.90 * arcT);
          }
        }
      } else if (pCusp) {
        // Underground houses (I..VI): subtle short horizon-rim tick only — NEVER draw lines across the visible sky dome!
        const rx = pCusp.rimXM - cx;
        const ry = pCusp.rimYM - cy;
        const rLen = Math.hypot(rx, ry);
        if (rLen > 0.01) {
          const ux = rx / rLen;
          const uy = ry / rLen;
          const tickIn = R * 0.962;
          const tickOut = R * 0.996;
          buf.addSegment(
            cx + ux * tickIn, cy + uy * tickIn,
            cx + ux * tickOut, cy + uy * tickOut,
            0.00020,
            COL_GOLD_SOFT,
            0.42
          );
        }
      }
    }

    // 3. True Eastern Horizon Ascendant (ASC) marker & spotlight reticle
    if (pAsc) {
      const ax = pAsc.visible ? pAsc.xM : pAsc.rimXM;
      const ay = pAsc.visible ? pAsc.yM : pAsc.rimYM;
      buf.addSpotlightReticle(ax, ay, COL_GOLD, tSec, 0.98);
      buf.addDiamond(ax, ay, 0.0040, 0.00032, COL_GOLD, 0.98, true);
      if (pAsc.visible) {
        buf.addPulsingBeacon(ax, ay, cyanCol, tSec, 0.0, 0.92);
      }
      const inX = cx - ax;
      const inY = cy - ay;
      const inL = Math.hypot(inX, inY) || 1.0;
      drawVectorTag("ASC", ax + (inX / inL) * 0.0145, ay + (inY / inL) * 0.0145, 0.0050, COL_GOLD, 0.95);
    }

    // 4. True Western Horizon Descendant (DSC) marker
    if (pDsc) {
      const dxM = pDsc.visible ? pDsc.xM : pDsc.rimXM;
      const dyM = pDsc.visible ? pDsc.yM : pDsc.rimYM;
      buf.addDiamond(dxM, dyM, 0.0038, 0.00030, COL_GOLD, 0.94, true);
      buf.addRing(dxM, dyM, 0.0064, 0.00024, COL_GOLD, 0.72 * pulse, 28);
      const inX = cx - dxM;
      const inY = cy - dyM;
      const inL = Math.hypot(inX, inY) || 1.0;
      drawVectorTag("DSC", dxM + (inX / inL) * 0.0145, dyM + (inY / inL) * 0.0145, 0.0050, COL_GOLD, 0.88);
    }

    // 5. True Midheaven (MC) on the Local Meridian (`spec.mcLonDeg` — NEVER ignored!)
    if (pMc) {
      const mx = pMc.visible ? pMc.xM : pMc.rimXM;
      const my = pMc.visible ? pMc.yM : pMc.rimYM;
      // Subtle local meridian vertical tick anchoring MC onto the observer's N-S meridian (`x = cx`)
      if (pMc.visible) {
        const meridHalf = 0.012;
        buf.addGlowSegment(mx, my - meridHalf, mx, my + meridHalf, 0.00030, COL_GOLD, 0.78 * pulse);
        buf.addSpotlightReticle(mx, my, COL_GOLD, tSec, 0.96);
        buf.addDiamond(mx, my, 0.0040, 0.00032, COL_WHITE_HOT, 0.96, true);
        const mcOffY = my >= cy ? -0.013 : 0.013;
        drawVectorTag("MC", mx, my + mcOffY, 0.0052, COL_GOLD, 0.96);
      } else {
        buf.addDiamond(mx, my, 0.0034, 0.00028, COL_GOLD, 0.82, true);
      }
    }
  }

  /**
   * Draw a subtle fading directional ray along the true Ecliptic from a visible vertex
   * toward a below-horizon neighbor, stopping cleanly at the horizon rim!
   */
  function drawDirectionalEclipticRay(lonVisDeg, lonHidDeg, M, rgb) {
    const safeVis = toFiniteNumberOrNull(lonVisDeg);
    const safeHid = toFiniteNumberOrNull(lonHidDeg);
    if (safeVis === null || safeHid === null) return;
    let diff = mod360(safeHid) - mod360(safeVis);
    if (diff > 180.0) diff -= 360.0;
    if (diff < -180.0) diff += 360.0;
    // Cap directional stub to ~26° along the Ecliptic so below-horizon triad pointers
    // read as short directional vectors rather than a misleading 180° diameter line!
    const cappedDiff = Math.sign(diff) * Math.min(Math.abs(diff), 26.0);
    const steps = 16;
    let prev = null;
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const lon = mod360(safeVis + cappedDiff * f);
      const v = eclipticLonToUnitVec(lon);
      const proj = v ? projectVecThroughSky(v, M) : null;
      if (!proj || !proj.visible) break;
      if (prev && prev.visible) {
        if (Math.hypot(proj.xM - prev.xM, proj.yM - prev.yM) < 0.05) {
          const fade = Math.max(0.10, 0.65 * (1.0 - f * 0.85));
          buf.addSegment(prev.xM, prev.yM, proj.xM, proj.yM, 0.00038, rgb, fade);
        }
      }
      prev = proj;
    }
  }

  function renderElementsMode(spec, M, tSec) {
    const elName = spec.element || "Fire";
    const rgb = ELEMENT_COLORS[elName] || COL_GOLD;
    const lons = Array.isArray(spec.signIndices) && spec.signIndices.length === 3
      ? spec.signIndices.map((idx) => mod360(idx * 30 + 15))
      : (ELEMENT_MIDPOINTS_DEG[elName] || ELEMENT_MIDPOINTS_DEG.Fire);
    const pulse = 0.78 + 0.22 * Math.sin(tSec * 2.4);

    // 1. Delicate translucent 30° Ecliptic arc segments of the active element's 3 signs
    for (let i = 0; i < 3; i++) {
      const sStart = mod360(lons[i] - 15.0);
      drawEclipticArcSigned(sStart, 30.0, M, 0.00072, rgb, 0.16 * pulse, 24);
      drawEclipticArcSigned(sStart, 30.0, M, 0.00026, rgb, 0.86, 24);
    }

    const vecs = lons.map((lon) => eclipticLonToUnitVec(lon));
    const pts = vecs.map((v) => (v ? projectVecThroughSky(v, M) : null));

    // 2. Honest Grand Trine geometry smoothly clipped along spherical great circles (zero horizon pop!)
    const triSweep = easeOutCubic(tSec / 1.8);
    for (let i = 0; i < 3; i++) {
      const j = (i + 1) % 3;
      const a = pts[i];
      const b = pts[j];
      if (!a || !b) continue;
      if (a.visible && b.visible) {
        const hzFade = smoothstepAsc(0.0, 0.04, Math.min(a.enuZ, b.enuZ));
        const ex = a.xM + (b.xM - a.xM) * triSweep;
        const ey = a.yM + (b.yM - a.yM) * triSweep;
        buf.addGlowSegment(a.xM, a.yM, ex, ey, 0.00028, rgb, 0.88 * hzFade);
      } else if (a.visible || b.visible) {
        drawGreatCircleHorizonClipped(vecs[i], vecs[j], M, 0.00026, rgb, 0.72, { dashed: false, steps: 24 });
      }
    }

    // 3. Refined editorial hair-rings at visible midpoints or Horizon Rim Chevrons
    const activeIdx = Number.isInteger(spec.activeSignIndex) ? spec.activeSignIndex : -1;
    for (let i = 0; i < 3; i++) {
      const p = pts[i];
      if (!p) continue;
      if (p.visible) {
        buf.addSpotlightReticle(p.xM, p.yM, rgb, tSec, i === activeIdx ? 1.0 : 0.78);
      } else {
        buf.addHorizonRimBeacon(p, rgb, pulse, { force: i === activeIdx });
      }
    }

    // 4. Real Natal Placements belonging to this Element — lit up synchronously with narration!
    const elPlacements = Array.isArray(spec.elementPlacements) ? spec.elementPlacements : [];
    const activeBodySet = new Set((Array.isArray(spec.activeBodies) ? spec.activeBodies : []).map((b) => String(b || "").toLowerCase()));
    const isLightElPal = currentPresetId === "ARCHIVAL_SUN";
    const elCoreRgb = isLightElPal ? PRESET_PALETTES.ARCHIVAL_SUN.core : COL_WHITE_HOT;
    for (let i = 0; i < elPlacements.length; i++) {
      const ep = elPlacements[i];
      const lon = toFiniteNumberOrNull(ep?.lonDeg);
      if (lon === null) continue;
      const v = eclipticLonToUnitVec(lon);
      const p = v ? projectVecThroughSky(v, M) : null;
      if (!p) continue;
      const pCol = ep?.name ? getCanonicalPlanetRgb(ep.name, isLightElPal) : rgb;
      const isSpoken = activeBodySet.size === 0 || activeBodySet.has(String(ep.name || "").toLowerCase());
      if (p.visible) {
        buf.addSpotlightReticle(p.xM, p.yM, pCol, tSec, isSpoken ? 1.05 : 0.82);
        buf.addDiamond(p.xM, p.yM, isSpoken ? 0.0052 : 0.0038, 0.00038, pCol, isSpoken ? 0.98 : 0.78, false);
        buf.addDiamond(p.xM, p.yM, 0.0020, 0.00022, elCoreRgb, 0.95, true);
        renderedPickables.push({
          type: "natal_anchor",
          label: `${ep.name} · ${ep.sign || ""}`.trim(),
          bodyName: ep.name,
          sign: ep.sign || TROPICAL_SIGN_NAMES[Math.floor(mod360(lon) / 30.0) % 12],
          lonDeg: lon,
          xM: p.xM,
          yM: p.yM,
          isFocused: isSpoken,
          markerRadiusM: isSpoken ? 0.0066 : 0.0050,
          hitRadiusM: 0.0135,
        });
      } else {
        buf.addHorizonRimBeacon(p, pCol, pulse, { force: true });
        if (isSpoken) {
          pushHorizonPullTarget({ vec: v, tone: "gold", label: ep.name, isBelow: true });
        }
      }
    }
  }

  function renderNatalTransitsMode(spec, M, tSec) {
    const pulse = 0.78 + 0.22 * Math.sin(tSec * 2.4);
    const natalAnchors = Array.isArray(spec.natalAnchors) ? spec.natalAnchors : [];
    const transitPoints = Array.isArray(spec.transitPoints) ? spec.transitPoints : [];
    const beams = Array.isArray(spec.beams) ? spec.beams : [];
    const revealStage = toFiniteNumberOrNull(spec.revealStage) ?? 3; // 1=diamonds, 2=+planets, 3=+beams
    const useSpotlight = Boolean(spec.spotlight);
    const showGold = spec.showGold !== false;
    const showCyan = spec.showCyan !== false;
    const showBeams = spec.showBeams !== false;
    const focusGoldAll = Boolean(spec.focusGoldAll);
    const focusCyanAll = Boolean(spec.focusCyanAll);

    // Optional clean Ecliptic clock-face highlight (Lesson I Step 2 Beat 0: fixed background stars + delicate Ecliptic clock track, ZERO planet reticles!)
    if (spec.showEclipticClock) {
      drawEclipticArcSigned(0, 180, M, 0.00026, COL_GOLD, 0.62 * pulse, 48);
      drawEclipticArcSigned(180, 180, M, 0.00026, COL_GOLD, 0.62 * pulse, 48);
      drawEclipticDegreeTicks(0, 360, M, COL_GOLD, 30, 30);
    }

    // Optional 30° Tropical Ecliptic Wedge(s) rendered BEFORE beams/markers so the tropical sector
    // frames highlighted tropical placements while background IAU star constellations remain truthful.
    renderTropicalWedges(spec.tropicalWedges, M, tSec);

    // Optional Cusp Boundary Gate meridian (exact 0°00' threshold line for modular `cusp_explainer`!)
    if (spec.cuspGate && toFiniteNumberOrNull(spec.cuspGate.boundaryLonDeg) !== null) {
      const bLon = mod360(spec.cuspGate.boundaryLonDeg);
      drawEclipticArcSigned(mod360(bLon - 8), 16, M, 0.00046, COL_GOLD, 0.92 * pulse, 20);
      drawEclipticDegreeTicks(mod360(bLon - 5), 10, M, COL_GOLD, 1, 5);
      const vGate = eclipticLonToUnitVec(bLon);
      const pGate = vGate ? projectVecThroughSky(vGate, M) : null;
      if (pGate && pGate.visible) {
        buf.addSpotlightReticle(pGate.xM, pGate.yM, COL_GOLD, tSec, 0.96);
        buf.addDiamond(pGate.xM, pGate.yM, 0.0056, 0.00044, COL_WHITE_HOT, 0.98, false);
      } else if (pGate) {
        buf.addHorizonRimBeacon(pGate, COL_GOLD, pulse, { force: true });
      }
    }

    // 1. Connecting live transit beams (smooth orb-weighted hairline arcs + horizon-clipped spherical chords)
    //    In Planets-only veil without a specific focused aspect/planet, suppress ambient below-horizon beams so the
    //    isolated planetary field stays razor-clean.
    const hasFocusedTarget = Boolean(useSpotlight || spec.focusedTransitName || spec.focusedNatalLabel);
    if (revealStage >= 3 && showBeams) {
      const beamSweep = spec.animateBeams ? easeOutCubic(tSec / 1.4) : 1.0;
      for (let i = 0; i < beams.length; i++) {
        const bm = beams[i];
        if (!bm) continue;
        const lonA = toFiniteNumberOrNull(bm.fromLonDeg ?? bm.lonA);
        const lonB = toFiniteNumberOrNull(bm.toLonDeg ?? bm.lonB);
        if (lonA === null || lonB === null) continue;
        const rawBmAlpha = toFiniteNumberOrNull(bm.alpha);
        const bmAlpha = rawBmAlpha !== null ? Math.max(0.0, Math.min(1.0, rawBmAlpha)) : 1.0;
        if (bmAlpha < 0.03) continue;

        const vecA = Array.isArray(bm.fromVec) && bm.fromVec.length >= 3 ? bm.fromVec : eclipticLonToUnitVec(lonA);
        const vecB = Array.isArray(bm.toVec) && bm.toVec.length >= 3 ? bm.toVec : eclipticLonToUnitVec(lonB);
        if (!vecA || !vecB) continue;
        const pa = projectVecThroughSky(vecA, M);
        const pb = projectVecThroughSky(vecB, M);
        if (!pa || !pb) continue;
        if (planetsOnlyVeil && !hasFocusedTarget && (!pa.visible || !pb.visible)) continue;
        const isLightBeamPal = currentPresetId === "ARCHIVAL_SUN";
        const beamGoldCol = isLightBeamPal ? PRESET_PALETTES.ARCHIVAL_SUN.primary : COL_GOLD;
        const beamCoreCol = isLightBeamPal ? PRESET_PALETTES.ARCHIVAL_SUN.core : COL_WHITE_HOT;
        const rgb = toneToRgb(bm.tone, bm.aspectName, currentPresetId);
        const ang = toFiniteNumberOrNull(bm.angleDeg);

        let beamDiffDeg = 0;
        let beamCurDiff = 0;
        if (ang !== null && Math.abs(ang - 180.0) < 5.0) {
          // Draw BOTH +180° and -180° ecliptic hemispheres anchored at Gold Natal (lonB) -> ZERO flip teleport!
          const curHalf = 180.0 * Math.max(0.05, beamSweep);
          drawEclipticArcSigned(lonB, +curHalf, M, 0.00028, rgb, 0.80 * bmAlpha, 36);
          drawEclipticArcSigned(lonB, -curHalf, M, 0.00028, rgb, 0.80 * bmAlpha, 36);
          if (spec.drawLiveCompass) {
            drawEclipticDegreeTicks(lonB, +curHalf, M, rgb, 15, 30, 1.0, beamGoldCol);
            drawEclipticDegreeTicks(lonB, -curHalf, M, rgb, 15, 30, 1.0, beamGoldCol);
          }
          beamDiffDeg = 180.0;
          beamCurDiff = curHalf;
        } else {
          // Universal Legend parity: sweep from GOLD Natal Anchor (lonB = toLonDeg) -> CYAN Live Transit (lonA = fromLonDeg)
          let diffDeg = mod360(lonA) - mod360(lonB);
          if (diffDeg > 180.0) diffDeg -= 360;
          if (diffDeg < -180.0) diffDeg += 360;
          beamDiffDeg = diffDeg;
          beamCurDiff = diffDeg * Math.max(0.05, beamSweep);
          if (Math.abs(diffDeg) >= 3.0) {
            drawEclipticArcSigned(lonB, beamCurDiff, M, 0.00044, rgb, 0.92 * bmAlpha, 48);
            if (spec.drawLiveCompass) {
              drawEclipticDegreeTicks(lonB, beamCurDiff, M, rgb, 15, 30, 1.0, beamGoldCol);
            }
          } else if (pa.visible) {
            // Tight Conjunction (|Δλ| < 3°): luminous concentric Conjunction Halo + 4-point Compass Starburst!
            const cPulse = 0.88 + 0.12 * Math.sin(tSec * 2.4);
            buf.addRing(pa.xM, pa.yM, 0.0054, 0.00028, beamGoldCol, 0.88 * bmAlpha * cPulse, 32);
            buf.addRing(pa.xM, pa.yM, 0.0068, 0.00018, rgb, 0.56 * bmAlpha * cPulse, 32);
            buf.addGlowSegment(pa.xM - 0.0065, pa.yM, pa.xM + 0.0065, pa.yM, 0.00028, beamGoldCol, 0.78 * bmAlpha);
            buf.addGlowSegment(pa.xM, pa.yM - 0.0065, pa.xM, pa.yM + 0.0065, 0.00028, beamGoldCol, 0.78 * bmAlpha);
          }
        }

        const ax = pa.visible ? pa.xM : pa.rimXM;
        const ay = pa.visible ? pa.yM : pa.rimYM;
        const bx = pb.visible ? pb.xM : pb.rimXM;
        const by = pb.visible ? pb.yM : pb.rimYM;

        if (pa.visible && pb.visible) {
          const hzFade = smoothstepAsc(0.0, 0.04, Math.min(pa.enuZ, pb.enuZ));
          const ex = pb.xM + (pa.xM - pb.xM) * beamSweep;
          const ey = pb.yM + (pa.yM - pb.yM) * beamSweep;
          // Luminous two-pass glowing beam sweeping from Natal Anchor (pb) -> Live Transit (pa)
          buf.addGlowSegment(pb.xM, pb.yM, ex, ey, 0.00095, rgb, 0.34 * bmAlpha * hzFade);
          buf.addGlowSegment(pb.xM, pb.yM, ex, ey, 0.00046, rgb, 0.86 * bmAlpha * hzFade);
          buf.addDashedSegment(pb.xM, pb.yM, ex, ey, 0.0046, 0.0028, 0.00042, rgb, 0.98 * bmAlpha * hzFade, true);
        } else if (pa.visible || pb.visible) {
          // Clip smoothly along the true spherical great circle to enuZ = 0 (ZERO nadir-whip chord!)
          drawGreatCircleHorizonClipped(vecB, vecA, M, 0.00028, rgb, 0.68 * bmAlpha, { dashed: true, steps: 26 });
        }

        // LIVE CONFORMAL ECLIPTIC-POLE BRASS COMPASS on real-date aspect sky jumps (60°, 90°, 120°, 180°)!
        // Uses the conformal Visible Ecliptic Pole so 60°/90°/120° angles & 90.00° right-angle squares are genuinely conformal!
        if (spec.drawLiveCompass && i === 0) {
          const isOppBeam = ang !== null && Math.abs(ang - 180.0) < 5.0;
          const isSqBeam = ang !== null && Math.abs(ang - 90.0) < 5.0;
          if (isOppBeam) {
            const ex = bx + (ax - bx) * beamSweep;
            const ey = by + (ay - by) * beamSweep;
            buf.addGlowSegment(bx, by, ex, ey, 0.00040, beamGoldCol, 0.72 * bmAlpha);
            if (beamSweep > 0.45) {
              const mx = 0.5 * (ax + bx);
              const my = 0.5 * (ay + by);
              buf.addRing(mx, my, 0.0064, 0.00034, beamGoldCol, 0.94 * pulse, 32);
              buf.addRing(mx, my, 0.0040, 0.00024, rgb, 0.86, 24);
              buf.addDiamond(mx, my, 0.0022, 0.00024, beamCoreCol, 0.96, true);
            }
          } else {
            const pole = getVisibleEclipticPole(M);
            if (pole.proj && pole.proj.visible && pole.proj.enuZ >= 0.12 && (pa.visible || pb.visible) && Math.abs(beamDiffDeg) >= 3.0) {
              const cAlpha = 0.96 * bmAlpha;
              // GOLD fixed leg anchors at Natal (lonB = toLonDeg); CYAN/tone sweeping leg sweeps Natal -> Live Transit (lonA = fromLonDeg)
              drawTaperedConformalCompassLeg(pole.vec, lonB, M, 0.00070, 0.00028, activePalette.primary || COL_GOLD, cAlpha * 0.92, 18);
              drawTaperedConformalCompassLeg(pole.vec, lonB + beamCurDiff, M, 0.00070, 0.00028, rgb, cAlpha, 18);
              drawConformalPoleProtractor(pole.vec, lonB, beamCurDiff, M, activePalette.primary || COL_GOLD, cAlpha * 0.90, 0.24, 28);
              drawConformalPoleProtractor(pole.vec, lonB, beamCurDiff, M, rgb, cAlpha * 0.72, 0.29, 28);
              const hx = pole.proj.xM;
              const hy = pole.proj.yM;
              buf.addRing(hx, hy, 0.0060, 0.00036, activePalette.primary || COL_GOLD, cAlpha * 0.94, 32);
              buf.addRing(hx, hy, 0.0038, 0.00026, activePalette.primary || COL_GOLD, cAlpha * 0.88, 24);
              buf.addDisc(hx, hy, 0.0018, activePalette.core || COL_WHITE_HOT, cAlpha * 0.96, 16);
              if (isSqBeam && beamSweep > 0.55) {
                drawConformalSquareCorner(pole.vec, hx, hy, lonB, beamCurDiff, M, 0.94 * bmAlpha);
              }
            }
            // When Ecliptic Pole is below horizon, keep clean geodesic beams + ecliptic ticks without fake skewed hinge or 90° diamond!
          }
        }
      }
    }

    // 2. High-contrast warm amber-gold Natal Planet Medallions (distinct per-body icons, strictly <= 6.4 mm)
    if (revealStage >= 1 && showGold) {
      const nAlpha = toFiniteNumberOrNull(spec.natalAlpha) ?? 1.0;
      const ignite = Boolean(spec.natalIgnitePulse || focusGoldAll);
      const isLightPal = currentPresetId === "ARCHIVAL_SUN";
      for (let i = 0; i < natalAnchors.length; i++) {
        const na = natalAnchors[i];
        const lon = toFiniteNumberOrNull(na?.lonDeg);
        if (lon === null) continue;
        const naVec = eclipticLonToUnitVec(lon);
        const p = naVec ? projectVecThroughSky(naVec, M) : null;
        if (!p) continue;
        const isFocusedAnchor = Boolean(
          spec.focusedNatalLabel &&
          String(na.label || "").toLowerCase() === String(spec.focusedNatalLabel).toLowerCase()
        );
        const isPrimaryNatalTarget = isFocusedAnchor || (useSpotlight && natalAnchors.length === 1);
        if (p.visible) {
          const hzFade = smoothstepAsc(0.0, 0.035, p.enuZ);
          const eff = nAlpha * hzFade;
          if (eff > 0.02) {
            const natalBodyName = na.bodyName || String(na.label || "").replace(/^(?:Natal|Birth)\s+/i, "").trim();
            const rMed = (ignite || isFocusedAnchor) ? 0.0053 : 0.0046;
            buf.addNatalBodyMedallion(p.xM, p.yM, natalBodyName, rMed, eff, {
              isLightPaper: isLightPal,
              isFocused: ignite || isFocusedAnchor,
            });
            const resolvedSign = na.sign || TROPICAL_SIGN_NAMES[Math.floor(mod360(lon) / 30.0) % 12];
            if (!spec.suppressAnchorLabels) {
              renderedPickables.push({
                type: "natal_anchor",
                label: na.label || "Birth Placement",
                bodyName: natalBodyName || "Birth",
                sign: resolvedSign,
                lonDeg: lon,
                xM: p.xM,
                yM: p.yM,
                isFocused: ignite || isFocusedAnchor,
                markerRadiusM: (ignite || isFocusedAnchor) ? 0.0064 : 0.0054,
                hitRadiusM: isFocusedAnchor ? 0.0135 : 0.0115,
              });
            }
          }
          if (isPrimaryNatalTarget) {
            pushHorizonPullTarget({ vec: naVec, tone: "gold", label: na.label || na.bodyName || "Natal", isBelow: false });
          }
        } else if (useSpotlight || isFocusedAnchor) {
          buf.addHorizonRimBeacon(p, activePalette.primary || COL_GOLD, pulse * nAlpha, { force: true });
          pushHorizonPullTarget({ vec: naVec, tone: "gold", label: na.label || na.bodyName || "Natal", isBelow: true });
        }
      }
    }

    // 3. Live Planet points: crisp celestial cyan collar ring (<= 6.4 mm) when Cyan Live Planets is ON,
    //    plus focused spotlight reticle ONLY on explicitly focused/spotlighted planets (never dumping signs on all planets!).
    const transitBeaconRgb = resolveLiveCyanRgb(currentPresetId);
    if (revealStage >= 2 && showCyan) {
      for (let i = 0; i < transitPoints.length; i++) {
        const tp = transitPoints[i];
        const lon = toFiniteNumberOrNull(tp?.lonDeg);
        const vec = Array.isArray(tp?.vec) && tp.vec.length >= 3
          ? tp.vec
          : (lon !== null ? eclipticLonToUnitVec(lon) : null);
        if (!vec) continue;
        const p = projectVecThroughSky(vec, M);
        if (!p) continue;
        const isFocusedTp = Boolean(
          spec.focusedTransitName &&
          String(tp.label || "").toLowerCase() === String(spec.focusedTransitName).toLowerCase()
        );
        const isPrimaryTransitTarget = isFocusedTp || Boolean(tp.spotlight) || (useSpotlight && transitPoints.length === 1);
        if (p.visible) {
          const hzFade = smoothstepAsc(0.0, 0.035, p.enuZ);
          if (hzFade > 0.03) {
            const isExplicitFocus = Boolean(useSpotlight || tp.spotlight || isFocusedTp);
            const showCollar = Boolean(isExplicitFocus || focusCyanAll || spec.forceCyanRings);
            if (isExplicitFocus) {
              const sc = isFocusedTp ? 1.0 : 0.90;
              const isLightPal = currentPresetId === "ARCHIVAL_SUN";
              const planetRgb = tp.label ? getCanonicalPlanetRgb(tp.label, isLightPal) : transitBeaconRgb;
              buf.addSpotlightReticle(p.xM, p.yM, planetRgb, tSec, sc * (0.86 + 0.14 * hzFade));
              buf.addRing(p.xM, p.yM, 0.0064 * sc, 0.00020, transitBeaconRgb, 0.88 * hzFade, 32);
            } else if (showCollar) {
              // Subtle live-cyan perimeter collar clearly linking live planet glyphs to "Cyan = Live Planets"
              buf.addRing(p.xM, p.yM, 0.0056, 0.00017, transitBeaconRgb, 0.56 * hzFade, 28);
            }
            const resolvedSign = tp.sign || (lon !== null ? TROPICAL_SIGN_NAMES[Math.floor(mod360(lon) / 30.0) % 12] : "");
            renderedPickables.push({
              type: "transit_point",
              label: tp.label || "Planet",
              bodyName: tp.label || "Planet",
              sign: resolvedSign,
              lonDeg: lon,
              xM: p.xM,
              yM: p.yM,
              isFocused: isExplicitFocus,
              isRetrograde: Boolean(tp.isRetrograde),
              markerRadiusM: isExplicitFocus ? 0.0064 : 0.0056,
              hitRadiusM: isFocusedTp ? 0.0135 : 0.0115,
            });
          }
          if (isPrimaryTransitTarget) {
            pushHorizonPullTarget({ vec, tone: tp.isRetrograde ? "retrograde" : "cyan", label: tp.label || "Planet", isBelow: false });
          }
          // Bold fast-motion cyan wake behind + dashed +24h forward trajectory ahead of Moon (Lesson II Step 3)
          const motionArcDeg = toFiniteNumberOrNull(tp.motionArcDeg);
          if (lon !== null && motionArcDeg !== null && Math.abs(motionArcDeg) > 0.5) {
            const span = motionArcDeg;
            drawEclipticArcSigned(lon, span, M, 0.00145, COL_CYAN, 0.28, 28);
            drawEclipticArcSigned(lon, span, M, 0.00064, COL_CYAN, 0.98, 28);
            drawEclipticDegreeTicks(lon, span, M, COL_CYAN, 3, 6);
            const vOrigin = eclipticLonToUnitVec(mod360(lon + span));
            const pOrigin = vOrigin ? projectVecThroughSky(vOrigin, M) : null;
            if (pOrigin && pOrigin.visible) {
              buf.addDiamond(pOrigin.xM, pOrigin.yM, 0.0046, 0.00055, COL_GOLD, 0.92);
            }
          }
          const forwardArcDeg = toFiniteNumberOrNull(tp.forwardArcDeg);
          if (lon !== null && forwardArcDeg !== null && Math.abs(forwardArcDeg) > 1.0) {
            const fSpan = forwardArcDeg;
            const segs = 12;
            for (let s = 0; s < segs; s += 2) {
              const lonA = mod360(lon + (fSpan * s) / segs);
              const lonB = mod360(lon + (fSpan * Math.min(segs, s + 1.15)) / segs);
              const vA = eclipticLonToUnitVec(lonA);
              const vB = eclipticLonToUnitVec(lonB);
              const pA = vA ? projectVecThroughSky(vA, M) : null;
              const pB = vB ? projectVecThroughSky(vB, M) : null;
              if (pA && pB && pA.visible && pB.visible) {
                buf.addGlowSegment(pA.xM, pA.yM, pB.xM, pB.yM, 0.00046, COL_CYAN, 0.84);
              }
            }
            const vPrev = eclipticLonToUnitVec(mod360(lon + fSpan * 0.82));
            const vTip = eclipticLonToUnitVec(mod360(lon + fSpan));
            const pPrev = vPrev ? projectVecThroughSky(vPrev, M) : null;
            const pTip = vTip ? projectVecThroughSky(vTip, M) : null;
            if (pPrev && pTip && pPrev.visible && pTip.visible) {
              const dx = pTip.xM - pPrev.xM;
              const dy = pTip.yM - pPrev.yM;
              const dLen = Math.hypot(dx, dy);
              if (dLen > 1e-5) {
                const ux = dx / dLen, uy = dy / dLen;
                const nx = -uy, ny = ux;
                const ah = 0.0048, aw = 0.0028;
                buf.addGlowSegment(pTip.xM, pTip.yM, pTip.xM - ux * ah + nx * aw, pTip.yM - uy * ah + ny * aw, 0.00046, COL_CYAN, 0.94);
                buf.addGlowSegment(pTip.xM, pTip.yM, pTip.xM - ux * ah - nx * aw, pTip.yM - uy * ah - ny * aw, 0.00046, COL_CYAN, 0.94);
              }
            }
          }
        } else if (
          useSpotlight ||
          tp.spotlight ||
          (spec.focusedTransitName && String(tp.label || "").toLowerCase() === String(spec.focusedTransitName).toLowerCase())
        ) {
          const rimCol = tp.label
            ? getCanonicalPlanetRgb(tp.label, currentPresetId === "ARCHIVAL_SUN")
            : transitBeaconRgb;
          buf.addHorizonRimBeacon(p, rimCol, pulse, { force: true });
          pushHorizonPullTarget({ vec, tone: tp.isRetrograde ? "retrograde" : "cyan", label: tp.label || "Planet", isBelow: true });
        }
      }
    }
  }

  /**
   * Animated Natal Placement Degree Sweep (`mode: "natal_placement"`):
   * Engraved 30° zodiac bracket + smooth 0° -> degInSign vernier sweep + astrolabe diamond lock,
   * handing off seamlessly to the Horizon-Circle Directional Pull Shader if below horizon!
   */
  function renderNatalPlacementMode(spec, M, tSec) {
    const pal = activePalette || PRESET_PALETTES.ASA_SMITH_1850;
    const rawTargetLon = toFiniteNumberOrNull(spec.targetLonDeg);
    if (rawTargetLon === null) return;
    const targetLon = mod360(rawTargetLon);
    const signIdx = Number.isInteger(spec.signIndex)
      ? ((spec.signIndex % 12) + 12) % 12
      : Math.floor(targetLon / 30.0);
    const rawSignStart = toFiniteNumberOrNull(spec.signStartLonDeg);
    const signStart = rawSignStart !== null
      ? mod360(rawSignStart)
      : signIdx * 30.0;
    const rawDegInSign = toFiniteNumberOrNull(spec.degreeInSign);
    const degInSign = rawDegInSign !== null
      ? Math.max(0.0, Math.min(30.0, rawDegInSign))
      : mod360(targetLon - signStart);

    const targetVec = Array.isArray(spec.vec) && spec.vec.length >= 3
      ? spec.vec
      : eclipticLonToUnitVec(targetLon);
    if (!targetVec) return;
    const pTarget = projectVecThroughSky(targetVec, M);
    if (!pTarget) return;
    const fadeIn = easeOutCubic(tSec / 0.28);
    const sweepDur = Math.max(0.25, toFiniteNumberOrNull(spec.sweepDurationSec) ?? 1.55);
    const sweepFrac = spec.animateSweep === false ? 1.0 : easeOutCubic((tSec - 0.12) / sweepDur);
    const curDeg = degInSign * sweepFrac;
    const tone = String(spec.tone || "gold").toLowerCase();
    const sweepCol = tone === "tension" || tone === "retrograde"
      ? pal.ember
      : (tone === "flow" ? pal.accent : pal.primary);

    // 1. Quiet 30° zodiac sign calibration bracket + `[` `]` end-gates
    drawTropicalSignWedge(signStart, 30.0, M, tSec, {
      alpha: fadeIn,
      segs: 36,
      showBand: false,
      showRails: false,
      showCenterArc: true,
      centerHalfW: 0.00018,
      centerAlphaScale: 0.50,
      centerRgb: pal.primary,
      tickRgb: pal.primary,
      gateRgb: pal.primary,
      gateHalf: 0.0058,
      serifLen: 0.0028,
      gateHalfW: 0.00028,
      showTicks: true,
      showGates: true,
      showDiamonds: false,
      showRimBeacons: false,
    });

    // 2. Calibrated 0° -> degInSign illuminated sweep + 1°/2°/5°/10° vernier ticks
    if (curDeg >= 0.15) {
      drawEclipticArcSigned(signStart, curDeg, M, 0.00092, sweepCol, 0.20 * fadeIn, 48);
      drawEclipticArcSigned(signStart, curDeg, M, 0.00038, sweepCol, 0.96 * fadeIn, 48);
      const minorStep = degInSign <= 12 ? 1 : 2;
      for (let d = minorStep; d <= curDeg - 0.2; d += minorStep) {
        const is10 = (d % 10) === 0;
        const is5 = !is10 && (d % 5) === 0;
        const lon = mod360(signStart + d);
        const v0 = eclipticLonToUnitVec(lon);
        const v1 = eclipticLonToUnitVec(lon + 0.5);
        const p0 = v0 ? projectVecThroughSky(v0, M) : null;
        const p1 = v1 ? projectVecThroughSky(v1, M) : null;
        if (!p0 || !p1 || !p0.visible || !p1.visible) continue;
        const dx = p1.xM - p0.xM, dy = p1.yM - p0.yM;
        const len = Math.hypot(dx, dy);
        if (len < 1e-6) continue;
        const nx = -dy / len, ny = dx / len;
        const halfTick = is10 ? 0.0035 : (is5 ? 0.0022 : 0.0012);
        const halfW = is10 ? 0.00024 : (is5 ? 0.00016 : 0.00011);
        const tCol = is10 ? pal.core : sweepCol;
        const tAlpha = (is10 ? 0.94 : (is5 ? 0.80 : 0.62)) * fadeIn;
        buf.addSegment(p0.xM - nx * halfTick, p0.yM - ny * halfTick, p0.xM + nx * halfTick, p0.yM + ny * halfTick, halfW, tCol, tAlpha);
      }

      // Leading-edge vernier needle gliding along Ecliptic
      const lonCur = mod360(signStart + curDeg);
      const vCur = eclipticLonToUnitVec(lonCur);
      const vCurNext = eclipticLonToUnitVec(lonCur + 0.5);
      const pCur = vCur ? projectVecThroughSky(vCur, M) : null;
      const pCurNext = vCurNext ? projectVecThroughSky(vCurNext, M) : null;
      if (pCur && pCurNext && pCur.visible && pCurNext.visible) {
        const dx = pCurNext.xM - pCur.xM, dy = pCurNext.yM - pCur.yM;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len, ny = dx / len;
        buf.addGlowSegment(pCur.xM - nx * 0.0058, pCur.yM - ny * 0.0058, pCur.xM - nx * 0.0018, pCur.yM - ny * 0.0018, 0.00020, pal.core, 0.90 * fadeIn);
        buf.addGlowSegment(pCur.xM + nx * 0.0018, pCur.yM + ny * 0.0018, pCur.xM + nx * 0.0058, pCur.yM + ny * 0.0058, 0.00020, pal.core, 0.90 * fadeIn);
        buf.addDisc(pCur.xM, pCur.yM, 0.0010, pal.core, 0.96 * fadeIn, 12);
      }
    }

    // 3. Refined Editorial Astrolabe Diamond Lock (tight <= 6.8 mm perimeter trace + subtle steady vernier ticks; zero shockwaves!)
    const lockT = spec.animateSweep === false
      ? 1.0
      : easeOutCubic((tSec - (0.12 + sweepDur * 0.92)) / 0.36);
    lastSweepFrac = sweepFrac;
    lastLockT = lockT;

    const isTargetVisible = Boolean(pTarget.visible && pTarget.enuZ >= 0.012);
    pushHorizonPullTarget({
      vec: targetVec,
      tone: spec.tone || "gold",
      label: spec.label || spec.planetName || "Placement",
      isBelow: !isTargetVisible,
    });
    if (isTargetVisible) {
      if (lockT > 0.02) {
        const isLightPal = currentPresetId === "ARCHIVAL_SUN";
        const rPerimeter = 0.0060; // Strictly <= 0.0068 m editorial cap
        const bodyKey = spec.planetName || spec.label || "Birth";
        buf.addNatalBodyMedallion(pTarget.xM, pTarget.yM, bodyKey, 0.0054, lockT, {
          isLightPaper: isLightPal,
          isFocused: true,
        });
        const resolvedSign = spec.signName || spec.sign || TROPICAL_SIGN_NAMES[signIdx];
        renderedPickables.push({
          type: "natal_anchor",
          label: spec.label || spec.planetName || "Birth Placement",
          bodyName: spec.planetName || spec.label || "Placement",
          sign: resolvedSign,
          lonDeg: targetLon,
          degreeInSign: degInSign,
          xM: pTarget.xM,
          yM: pTarget.yM,
          isFocused: true,
          markerRadiusM: 0.0064,
          hitRadiusM: 0.0140,
        });
        // Subtle steady ecliptic-normal vernier hairlines strictly within <= 6.8 mm outer radius
        const vNext = eclipticLonToUnitVec(targetLon + 0.6);
        const pNext = vNext ? projectVecThroughSky(vNext, M) : null;
        if (pNext && pNext.visible) {
          const dx = pNext.xM - pTarget.xM, dy = pNext.yM - pTarget.yM;
          const len = Math.hypot(dx, dy) || 1;
          const nx = -dy / len, ny = dx / len;
          const vIn = rPerimeter + 0.00014;
          const vOut = MAX_EDITORIAL_RETICLE_RADIUS_M;
          buf.addSegment(pTarget.xM - nx * vOut, pTarget.yM - ny * vOut, pTarget.xM - nx * vIn, pTarget.yM - ny * vIn, 0.00012, pal.core, 0.72 * lockT);
          buf.addSegment(pTarget.xM + nx * vIn, pTarget.yM + ny * vIn, pTarget.xM + nx * vOut, pTarget.yM + ny * vOut, 0.00012, pal.core, 0.72 * lockT);
        }
      }
    }

    lastNatalSweep = {
      liveDeg: Number(curDeg.toFixed(1)),
      targetDeg: Number(degInSign.toFixed(1)),
      visible: pTarget.visible,
      locked: lockT >= 0.98,
    };
  }

  /**
   * Resolve ANY sky measurement endpoint (live planet, constellation, star, RA/Dec, J2000 vec, or ecliptic lon).
   * Enforces Strict Laws 2 & 3: zero null->0 coercion and never emits `eclLonDeg` for constellations or fixed stars.
   * Live solar system bodies (`100..111`, non-natal) resolve from `resolverCtx.planets` BEFORE falling back to
   * any cached `t.vec` so the 3D WebGL brass divider tracks moving planets in real time during playback/scrubbing.
   */
  function resolveMeasureTarget(t, resolverCtx, skyMatrix = null) {
    if (!t || typeof t !== "object") return null;
    const taxonomy = classifyCompassTarget(t);
    const isConOrStar = taxonomy === "constellation" || taxonomy === "fixed_star";
    const resolvedKind = typeof t.kind === "string" && t.kind
      ? t.kind
      : (taxonomy === "sky_planet" ? "sky" : taxonomy === "natal_body" ? "natal" : taxonomy);
    const isNatalTarget = Boolean(t.isNatal || resolvedKind === "natal");
    const validEclLon = isConOrStar ? null : toFiniteNumberOrNull(t.eclLonDeg);
    const ent = toFiniteNumberOrNull(t.entityIndex);
    const intEnt = ent !== null && Number.isInteger(ent) ? ent : null;

    // 0. Live Local Zenith tracks current `uSkyMatrix` up-column dynamically during time scrub
    if (t.isLiveZenith === true && skyMatrix) {
      const e = (ArrayBuffer.isView(skyMatrix) || Array.isArray(skyMatrix)) ? skyMatrix : skyMatrix.elements;
      if (e && e.length >= 9) {
        const zx = e[2], zy = e[5], zz = e[8];
        const zl = Math.hypot(zx, zy, zz);
        if (Number.isFinite(zl) && zl > 1e-12) {
          return {
            vec: [zx / zl, zy / zl, zz / zl],
            eclLonDeg: null,
            kind: "sky_point",
            bodyName: null,
            shortName: null,
            label: t.label || t.name || "Local Zenith",
            name: t.name || t.label || "Local Zenith",
            entityIndex: null,
            isNatal: false,
            isRetrograde: false,
          };
        }
      }
    }

    // 1. Live Solar System bodies & Lunar Nodes (100..111, non-natal): ALWAYS prefer live ephemeris over frozen `t.vec`
    if (intEnt !== null && intEnt >= 100 && intEnt <= 111 && !isNatalTarget && Array.isArray(resolverCtx?.planets)) {
      const p = resolverCtx.planets.find((x) => toFiniteNumberOrNull(x?.entityIndex) === intEnt);
      if (p) {
        let vec = null;
        if (Array.isArray(p.j2000Vec) && p.j2000Vec.length >= 3) {
          vec = p.j2000Vec;
        } else {
          const pRa = toFiniteNumberOrNull(p.raDeg);
          const pDec = toFiniteNumberOrNull(p.decDeg);
          if (pRa !== null && pDec !== null) {
            vec = eqOfDateToJ2000Vec(pRa, pDec);
          }
        }
        if (vec) {
          return {
            vec,
            eclLonDeg: toFiniteNumberOrNull(p.eclLonDeg),
            kind: t.kind || "sky",
            bodyName: t.bodyName || p.name || null,
            shortName: t.shortName || p.name || null,
            label: t.label || t.name || p.name || "Planet",
            name: t.name || p.name || "Planet",
            entityIndex: intEnt,
            isNatal: false,
            isRetrograde: Boolean(p.isRetrograde),
          };
        }
      }
    }

    // 2. Direct J2000 unit vector (natal points, constellations with centroidJ2000, stars, sky points, or fallback)
    if (Array.isArray(t.vec) && t.vec.length >= 3) {
      const vx = toFiniteNumberOrNull(t.vec[0]);
      const vy = toFiniteNumberOrNull(t.vec[1]);
      const vz = toFiniteNumberOrNull(t.vec[2]);
      if (vx !== null && vy !== null && vz !== null) {
        const l = Math.hypot(vx, vy, vz);
        if (l > 1e-12) {
          return {
            vec: [vx / l, vy / l, vz / l],
            eclLonDeg: validEclLon,
            kind: resolvedKind,
            bodyName: t.bodyName ?? null,
            shortName: t.shortName ?? null,
            label: t.label || t.name || "Sky Point",
            name: t.name || t.label || "Sky Point",
            entityIndex: intEnt,
            isNatal: isNatalTarget,
            isRetrograde: Boolean(t.isRetrograde),
          };
        }
      }
    }

    // 3. IAU Constellation by entityIndex (1..88)
    if (intEnt !== null && intEnt >= 1 && intEnt <= 88 && typeof resolverCtx?.getConstellationVec === "function") {
      const cv = resolverCtx.getConstellationVec(intEnt);
      if (cv) {
        return {
          vec: cv,
          eclLonDeg: null,
          kind: "constellation",
          bodyName: null,
          shortName: null,
          label: t.label || t.name || `Constellation #${intEnt}`,
          name: t.name || t.label || `Constellation #${intEnt}`,
          entityIndex: intEnt,
          isNatal: false,
          isRetrograde: false,
        };
      }
    }

    // 4. Fixed star by catalog starIndex
    if (Number.isInteger(t.starIndex) && resolverCtx?.starsCatalog?.positions) {
      const i3 = t.starIndex * 3;
      const pos = resolverCtx.starsCatalog.positions;
      if (i3 >= 0 && i3 + 2 < pos.length) {
        return {
          vec: [pos[i3], pos[i3 + 1], pos[i3 + 2]],
          eclLonDeg: null,
          kind: "fixed_star",
          bodyName: null,
          shortName: null,
          label: t.label || t.name || "Star",
          name: t.name || "Star",
          entityIndex: intEnt,
          isNatal: false,
          isRetrograde: false,
        };
      }
    }

    // 5. Explicit RA/Dec coordinates (J2000 default; `raDecFrame: "of_date"` precessed)
    const raDeg = toFiniteNumberOrNull(t.raDeg);
    const decDeg = toFiniteNumberOrNull(t.decDeg);
    if (raDeg !== null && decDeg !== null) {
      const vec = t.raDecFrame === "of_date"
        ? eqOfDateToJ2000Vec(raDeg, decDeg)
        : (() => {
            const ra = raDeg * DEG2RAD;
            const dec = decDeg * DEG2RAD;
            const cd = Math.cos(dec);
            return [cd * Math.cos(ra), cd * Math.sin(ra), Math.sin(dec)];
          })();
      return {
        vec,
        eclLonDeg: validEclLon,
        kind: resolvedKind,
        bodyName: t.bodyName ?? null,
        shortName: t.shortName ?? null,
        label: t.label || t.name || "Sky Point",
        name: t.name || "Sky Point",
        entityIndex: intEnt,
        isNatal: isNatalTarget,
        isRetrograde: false,
      };
    }

    // 6. Ecliptic longitude fallback (NEVER for constellations or fixed stars)
    if (!isConOrStar && validEclLon !== null) {
      const latDeg = toFiniteNumberOrNull(t.eclLatDeg) ?? 0;
      const vec = eclipticLonToUnitVec(validEclLon, latDeg);
      if (!vec) return null;
      return {
        vec,
        eclLonDeg: mod360(validEclLon),
        kind: resolvedKind,
        bodyName: t.bodyName ?? null,
        shortName: t.shortName ?? null,
        label: t.label || t.name || "Ecliptic Point",
        name: t.name || "Ecliptic Point",
        entityIndex: intEnt,
        isNatal: isNatalTarget,
        isRetrograde: false,
      };
    }
    return null;
  }

  /**
   * Interactive Live Brass Compass Measurement (`mode: "compass_measure"`):
   * Measures true great-circle separation & ecliptic aspect between ANY two live targets,
   * animates a machined brass astronomer's divider with interior clamped hinge, and aims the
   * Horizon-Circle Directional Pull Shader if either endpoint dips below the horizon!
   */
  function renderCompassMeasureMode(spec, M, tSec, resolverCtx) {
    const pal = activePalette || PRESET_PALETTES.ASA_SMITH_1850;
    const natalCol = currentPresetId === "ARCHIVAL_SUN" ? pal.primary : COL_GOLD;
    const liveCol = resolveLiveCyanRgb(currentPresetId);
    const resA = resolveMeasureTarget(spec.targetA, resolverCtx, M);
    const resB = resolveMeasureTarget(spec.targetB, resolverCtx, M);

    if (resA && !resB) {
      const colA = resA.isNatal ? natalCol : liveCol;
      const toneA = resA.isNatal ? "gold" : "cyan";
      const ptA = projectVecThroughSky(resA.vec, M);
      if (ptA.visible) {
        buf.addSpotlightReticle(ptA.xM, ptA.yM, colA, tSec, 1.02);
      }
      pushHorizonPullTarget({ vec: resA.vec, tone: toneA, label: resA.name, isBelow: !ptA.visible });
      lastMeasurement = {
        greatCircleDeg: null,
        eclipticDeltaDeg: null,
        nameA: resA.name,
        nameB: null,
        visibleA: ptA.visible,
        visibleB: false,
        midpointSheetXY: ptA.visible ? [ptA.xM, ptA.yM] : null,
      };
      return;
    }
    if (!resA || !resB) return;

    const vA = resA.vec;
    const vB = resB.vec;
    const cx = vA[1] * vB[2] - vA[2] * vB[1];
    const cy = vA[2] * vB[0] - vA[0] * vB[2];
    const cz = vA[0] * vB[1] - vA[1] * vB[0];
    const crossLen = Math.hypot(cx, cy, cz);
    const dotAB = Math.max(-1.0, Math.min(1.0, vA[0] * vB[0] + vA[1] * vB[1] + vA[2] * vB[2]));
    const omegaRad = Math.atan2(crossLen, dotAB);
    const greatCircleDeg = omegaRad * (180.0 / Math.PI);

    const bothAstrological = isAstrologicalTarget(resA) && isAstrologicalTarget(resB);
    const eclipticDeltaDeg = bothAstrological
      ? computeEclipticDeltaDeg(resA.eclLonDeg, resB.eclLonDeg)
      : null;

    const openDur = Math.max(0.20, Number(spec.openDurationSec ?? 0.78));
    const openFrac = spec.animateOpen === false ? 1.0 : easeOutCubic(tSec / openDur);

    const ptA = projectVecThroughSky(vA, M);
    const ptB = projectVecThroughSky(vB, M);

    // 1. True Great-Circle SLERP Arc with calibrated 5° / 15° graduation ticks
    const segs = Math.max(16, Math.min(72, Math.ceil(greatCircleDeg * 0.75)));
    const sinO = Math.sin(omegaRad);
    let prev = null;
    let tipProj = ptB;
    const sampleSlerp = (f) => {
      if (sinO < 1e-4) {
        const vx = vA[0] * (1 - f) + vB[0] * f;
        const vy = vA[1] * (1 - f) + vB[1] * f;
        const vz = vA[2] * (1 - f) + vB[2] * f;
        const l = Math.hypot(vx, vy, vz) || 1;
        return [vx / l, vy / l, vz / l];
      }
      const w0 = Math.sin((1 - f) * omegaRad) / sinO;
      const w1 = Math.sin(f * omegaRad) / sinO;
      return [w0 * vA[0] + w1 * vB[0], w0 * vA[1] + w1 * vB[1], w0 * vA[2] + w1 * vB[2]];
    };

    const visibleArcPts = [];
    for (let i = 0; i <= segs; i++) {
      const f = (i / segs) * openFrac;
      const proj = projectVecThroughSky(sampleSlerp(f), M);
      if (i === segs) tipProj = proj;
      if (proj.visible) {
        visibleArcPts.push([proj.xM, proj.yM]);
      }
      if (proj.visible && prev && prev.visible) {
        if (Math.hypot(proj.xM - prev.xM, proj.yM - prev.yM) < 0.065) {
          const hzFade = smoothstepAsc(0.0, 0.04, Math.min(proj.enuZ, prev.enuZ));
          if (hzFade > 0.02) {
            buf.addGlowSegment(prev.xM, prev.yM, proj.xM, proj.yM, 0.00034, pal.primary, 0.94 * hzFade);
          }
        }
      }
      prev = proj;
    }

    // Perpendicular graduation ticks every 5° (minor) & 15° (major) along SLERP arc
    const curDeg = greatCircleDeg * openFrac;
    for (let deg = 5; deg < curDeg - 1.5; deg += 5) {
      const isMaj = (deg % 15) === 0;
      const f0 = deg / Math.max(1e-4, greatCircleDeg);
      const f1 = Math.min(1.0, (deg + 0.6) / Math.max(1e-4, greatCircleDeg));
      const p0 = projectVecThroughSky(sampleSlerp(f0), M);
      const p1 = projectVecThroughSky(sampleSlerp(f1), M);
      if (!p0.visible || !p1.visible) continue;
      const dx = p1.xM - p0.xM, dy = p1.yM - p0.yM;
      const len = Math.hypot(dx, dy);
      if (len < 1e-6) continue;
      const nx = -dy / len, ny = dx / len;
      const hTick = isMaj ? 0.0030 : 0.0015;
      buf.addSegment(
        p0.xM - nx * hTick, p0.yM - ny * hTick,
        p0.xM + nx * hTick, p0.yM + ny * hTick,
        isMaj ? 0.00020 : 0.00012,
        isMaj ? pal.core : pal.primary,
        isMaj ? 0.88 : 0.64
      );
    }

    // Optional ecliptic comparison arc when requested (astrological targets only)
    let signedEclDiff = null;
    if (bothAstrological && resA.eclLonDeg != null && resB.eclLonDeg != null) {
      let diff = mod360(resB.eclLonDeg) - mod360(resA.eclLonDeg);
      if (diff > 180) diff -= 360;
      if (diff < -180) diff += 360;
      signedEclDiff = diff;
      if (spec.arcType === "ecliptic" || spec.arcType === "both") {
        drawEclipticArcSigned(resA.eclLonDeg, diff * openFrac, M, 0.00024, pal.accent, 0.68, 42);
        drawEclipticDegreeTicks(resA.eclLonDeg, diff * openFrac, M, pal.accent, 15, 30);
      }
    }

    // 2. Visible SLERP midpoint (persists even when one endpoint dips below horizon!) + Brass Divider
    let midXY = null;
    if (visibleArcPts.length > 0) {
      midXY = visibleArcPts[Math.floor(visibleArcPts.length / 2)];
    } else if (ptA.visible && tipProj.visible) {
      midXY = [0.5 * (ptA.xM + tipProj.xM), 0.5 * (ptA.yM + tipProj.yM)];
    }

    const pole = bothAstrological ? getVisibleEclipticPole(M) : null;
    const useConformalPoleDivider = Boolean(
      bothAstrological
      && signedEclDiff !== null
      && Math.abs(signedEclDiff) >= 3.0
      && Math.abs(Math.abs(signedEclDiff) - 180.0) >= 5.0
      && pole?.proj?.visible
      && pole.proj.enuZ >= 0.12
      && (ptA.visible || ptB.visible)
    );

    const colA = resA.isNatal ? natalCol : liveCol;
    const colB = resB.isNatal ? natalCol : liveCol;
    const toneA = resA.isNatal ? "gold" : "cyan";
    const toneB = resB.isNatal ? "gold" : "cyan";

    if (useConformalPoleDivider) {
      // True conformal Ecliptic-Pole divider for astrological aspects (exact conformal angles!)
      // Universal Visual Legend: Gold = Natal, Cyan = Live (never assume slot A = Gold / slot B = Cyan)
      const curEclDiff = signedEclDiff * openFrac;
      drawTaperedConformalCompassLeg(pole.vec, resA.eclLonDeg, M, 0.00068, 0.00026, colA, 0.90, 18);
      drawTaperedConformalCompassLeg(pole.vec, resA.eclLonDeg + curEclDiff, M, 0.00068, 0.00026, colB, 0.94, 18);
      drawConformalPoleProtractor(pole.vec, resA.eclLonDeg, curEclDiff, M, pal.primary, 0.88, 0.24, 28);
      drawConformalPoleProtractor(pole.vec, resA.eclLonDeg, curEclDiff, M, pal.accent, 0.70, 0.29, 28);
      const hx = pole.proj.xM;
      const hy = pole.proj.yM;
      buf.addRing(hx, hy, 0.0056, 0.00032, pal.primary, 0.94, 28);
      buf.addRing(hx, hy, 0.0034, 0.00024, pal.primary, 0.86, 24);
      buf.addDisc(hx, hy, 0.0016, pal.core, 0.96, 16);
      if (eclipticDeltaDeg !== null && Math.abs(eclipticDeltaDeg - 90.0) <= 7.0 && openFrac > 0.55) {
        drawConformalSquareCorner(pole.vec, hx, hy, resA.eclLonDeg, curEclDiff, M, 0.92);
      }
    } else if (ptA.visible && tipProj.visible) {
      // Clean machined caliper legs WITHOUT bogus 5°/15° hinge protractor ticks on a non-conformal screen hinge
      const mx = 0.5 * (ptA.xM + tipProj.xM);
      const my = 0.5 * (ptA.yM + tipProj.yM);
      const dx = tipProj.xM - ptA.xM;
      const dy = tipProj.yM - ptA.yM;
      const chord = Math.hypot(dx, dy);
      if (chord > 0.006) {
        let nx = -dy / chord;
        let ny = dx / chord;
        // Always orient hinge inward toward disc center!
        if ((SHEET.discCxM - mx) * nx + (SHEET.discCyM - my) * ny < 0) {
          nx = -nx;
          ny = -ny;
        }
        const h = Math.max(0.028, Math.min(0.090, chord * 0.62));
        let hx = mx + nx * h;
        let hy = my + ny * h;
        // Soft-clamp hinge inside 0.84 * discRM so finial never clips horizon rim
        const hdx = hx - SHEET.discCxM;
        const hdy = hy - SHEET.discCyM;
        const hr = Math.hypot(hdx, hdy);
        const maxHr = SHEET.discRM * 0.84;
        if (hr > maxHr && hr > 1e-6) {
          const s = maxHr / hr;
          hx = SHEET.discCxM + hdx * s;
          hy = SHEET.discCyM + hdy * s;
        }
        buf.addDraftingCompass(hx, hy, ptA.xM, ptA.yM, tipProj.xM, tipProj.yM, colB, 0.94, {
          machined: true,
          showProtractorArc: false,
          showDegreeTicks: false,
          primaryRgb: colA,
          coreRgb: pal.core,
        });
      }
    }

    // 3. Refined Endpoint Reticles + Below-Horizon / Off-Aperture Pull Handoff (both endpoints colored by isNatal)
    if (ptA.visible) {
      buf.addSpotlightReticle(ptA.xM, ptA.yM, colA, tSec, 0.96);
    }
    if (ptB.visible) {
      buf.addSpotlightReticle(ptB.xM, ptB.yM, colB, tSec, 0.96);
    }
    pushHorizonPullTarget({ vec: vA, tone: toneA, label: resA.name, isBelow: !ptA.visible });
    pushHorizonPullTarget({ vec: vB, tone: toneB, label: resB.name, isBelow: !ptB.visible });

    // 4. Interactive Constellations Traversed Traveler Bead along true J2000 SLERP arc
    const rawTravT = toFiniteNumberOrNull(spec.traversalProgress);
    if (rawTravT !== null) {
      const travT = Math.max(0.0, Math.min(1.0, rawTravT));
      const vTrav = sampleSlerp(travT);
      const ptTrav = projectVecThroughSky(vTrav, M);
      const travPulse = 0.84 + 0.16 * Math.sin(tSec * 4.2);
      if (ptTrav && ptTrav.visible) {
        buf.addSpotlightReticle(ptTrav.xM, ptTrav.yM, pal.core, tSec * 1.4, 0.92);
        buf.addDiamond(ptTrav.xM, ptTrav.yM, 0.0024 * travPulse, 0.00024, pal.core, 0.96, true);
      } else if (ptTrav) {
        buf.addHorizonRimBeacon(ptTrav, pal.core, travPulse, { force: true, broadArc: false });
      }
      pushHorizonPullTarget({
        vec: vTrav,
        tone: "gold",
        label: spec.traversalLabel || "Traversed Constellation",
        isBelow: !ptTrav?.visible,
      });
    }

    lastMeasurement = {
      greatCircleDeg: Number(greatCircleDeg.toFixed(2)),
      eclipticDeltaDeg: eclipticDeltaDeg != null ? Number(eclipticDeltaDeg.toFixed(2)) : null,
      nameA: resA.name,
      nameB: resB.name,
      visibleA: ptA.visible,
      visibleB: ptB.visible,
      midpointSheetXY: midXY,
    };
  }

  function setDemo(spec) {
    if (!spec || typeof spec !== "object" || !spec.mode) {
      clearDemo();
      return;
    }
    const prevMode = currentSpec?.mode ?? null;
    const keepProg = Boolean(prevMode === "retrograde" && spec.mode === "retrograde" && spec.keepProgress === true);
    const keepElapsed = Boolean(prevMode === spec.mode && spec.keepElapsed === true);
    currentSpec = { ...spec };

    if (spec.mode === "retrograde" && spec.jumpToPhase === true && spec.phaseId) {
      const { rxU, dirU } = getRetrogradeTiming(currentSpec);
      const pid = String(spec.phaseId).toLowerCase();
      let targetU = rxU * 0.45;
      if (pid === "station_rx") targetU = rxU;
      else if (pid === "retrograde") targetU = (rxU + dirU) * 0.5;
      else if (pid === "station_dir" || pid === "direct") targetU = dirU;
      else if (pid === "forward_out") targetU = dirU + (1.0 - dirU) * 0.55;
      else targetU = rxU * 0.45; // "forward" | "forward_in"
      elapsedSec = targetU * RETRO_PERIOD;
      rxProgress = targetU;
    } else if (!keepProg && !keepElapsed) {
      elapsedSec = (spec.mode === "retrograde" && spec.progress != null)
        ? Math.max(0.0, Math.min(1.0, Number(spec.progress))) * RETRO_PERIOD
        : 0.0;
      rxProgress = Number(spec.progress ?? 0.0);
      rxPhase = spec.mode === "retrograde" ? "forward_in" : "active";
    }
    group.visible = true;
    bumpDirty();
  }

  function setSelectionReticle(target) {
    if (!target || typeof target !== "object") {
      selectionReticle = null;
      bumpDirty();
      if (!currentSpec) {
        activeHorizonPull = null;
        activeHorizonPullTargets = [];
        lastMeasurement = null;
        lastNatalSweep = null;
        renderedPickables = [];
        group.userData.overlayMarkers = [];
        group.userData.overlayActive = false;
        group.userData.overlayMode = null;
        group.visible = false;
        buf.reset();
        buf.commit();
      }
      return;
    }
    const sameTarget = Boolean(
      selectionReticle &&
      target.name &&
      selectionReticle.name === target.name
    );
    selectionReticle = { ...target };
    if (!sameTarget) {
      reticleTimeSec = 0.0;
    }
    group.visible = true;
    bumpDirty();
  }

  function clearDemo() {
    currentSpec = null;
    bumpDirty();
    rxProgress = 0.0;
    rxRawU = 0.0;
    rxStationRxU = 0.30;
    rxStationDirU = 0.70;
    rxPhase = "idle";
    lastSweepFrac = 1.0;
    lastLockT = 1.0;
    activeHorizonPull = null;
    activeHorizonPullTargets = [];
    lastMeasurement = null;
    lastNatalSweep = null;
    renderedPickables = [];
    group.userData.overlayMarkers = [];
    group.userData.overlayActive = false;
    group.userData.overlayMode = null;
    if (!selectionReticle) {
      group.visible = false;
      buf.reset();
      buf.commit();
    }
  }

  function setElapsed(sec) {
    if (!currentSpec) return;
    const next = Math.max(0.0, Number(sec) || 0.0);
    if (next === elapsedSec) return;
    elapsedSec = next;
    bumpDirty();
  }

  function setPaused(paused) {
    if (!currentSpec) return;
    const next = Boolean(paused);
    if (Boolean(currentSpec.paused) === next) return;
    currentSpec = { ...currentSpec, paused: next };
    bumpDirty();
  }

  function setCompassTraversalProgress(t, label = "") {
    if (!currentSpec || currentSpec.mode !== "compass_measure") return;
    const validT = toFiniteNumberOrNull(t);
    currentSpec = {
      ...currentSpec,
      traversalProgress: validT !== null ? Math.max(0.0, Math.min(1.0, validT)) : null,
      traversalLabel: validT !== null ? String(label || "") : "",
    };
    bumpDirty();
  }

  function renderSelectionReticle(target, M, tSec) {
    if (!target || !M) return;
    let unitVec = null;
    if (Array.isArray(target.vec) && target.vec.length >= 3) {
      unitVec = target.vec;
    } else {
      const reticleLon = toFiniteNumberOrNull(target.lonDeg);
      if (reticleLon !== null) {
        unitVec = eclipticLonToUnitVec(reticleLon);
      }
    }
    if (!unitVec) return;

    const p = projectVecThroughSky(unitVec, M);
    const pulse = 0.76 + 0.24 * Math.sin(tSec * 2.2);
    const pal = activePalette || PRESET_PALETTES.ASA_SMITH_1850;
    const col = target.isRetrograde ? pal.ember : pal.primary;

    if (p && p.visible) {
      // Single restrained, tight engraved focus sight <= 6.8 mm — never swallows neighboring planets!
      buf.addSpotlightReticle(p.xM, p.yM, col, tSec, 1.0);
      pushHorizonPullTarget({
        vec: unitVec,
        tone: target.isRetrograde ? "retrograde" : "gold",
        label: target.name || "Target",
        isBelow: false,
      });
    } else if (p) {
      // Hand off below-horizon reticle smoothly to the Horizon-Circle Directional Pull Shader + crisp rim marker!
      pushHorizonPullTarget({
        vec: unitVec,
        tone: target.isRetrograde ? "retrograde" : "gold",
        label: target.name || "Target",
        isBelow: true,
      });
      buf.addHorizonRimBeacon(p, col, pulse, { force: true });
    }
  }

  function update(skyMatrix3, dtSec = 0.0, resolverCtx = null) {
    if ((!currentSpec && !selectionReticle) || !skyMatrix3) {
      activeHorizonPull = null;
      activeHorizonPullTargets = [];
      lastMeasurement = null;
      lastNatalSweep = null;
      renderedPickables = [];
      return;
    }
    const dtClamped = Math.max(0.0, Math.min(0.1, Number(dtSec) || 0.0));
    if (selectionReticle) {
      reticleTimeSec += dtClamped;
    }
    if (currentSpec) {
      const isPaused = Boolean(currentSpec.paused === true || currentSpec.animated === false);
      if (!isPaused) {
        elapsedSec += dtClamped;
      }
    }

    const specDirty = specVersion !== lastCommittedSpecVersion;
    const matrixSame = hasSameMatrix(skyMatrix3);
    const resolverChanged = currentSpec?.mode === "compass_measure" && resolverCtx !== lastCommittedResolverRef;
    const timeChanged =
      (Boolean(currentSpec) && Math.abs(elapsedSec - lastCommittedElapsed) > 1e-4) ||
      (Boolean(selectionReticle) && Math.abs(reticleTimeSec - lastCommittedReticleTime) > 1e-4);

    if (!specDirty && matrixSame && !resolverChanged) {
      if (!timeChanged) {
        return;
      }
      // Ambient personal transit markers gently breathe at ~15fps instead of rebuilding/uploading buffers at 60-120Hz.
      if (!selectionReticle && isAmbientStaticNatalTransits(currentSpec)) {
        const nowMs = typeof performance !== "undefined" ? performance.now() : Date.now();
        if (nowMs - lastAmbientBuildMs < 64) {
          return;
        }
        lastAmbientBuildMs = nowMs;
      }
    } else if (!selectionReticle && isAmbientStaticNatalTransits(currentSpec)) {
      lastAmbientBuildMs = typeof performance !== "undefined" ? performance.now() : Date.now();
    }

    activeHorizonPull = null;
    activeHorizonPullTargets = [];
    lastMeasurement = null;
    lastNatalSweep = null;
    renderedPickables = [];
    buf.reset();

    if (currentSpec?.showRimHighlight) {
      renderRimDegreeHighlight(elapsedSec);
    }

    if (currentSpec) {
      switch (currentSpec.mode) {
        case "aspect":
          renderAspectMode(currentSpec, skyMatrix3, elapsedSec);
          break;
        case "retrograde":
          renderRetrogradeMode(currentSpec, skyMatrix3, elapsedSec);
          break;
        case "precession":
          renderPrecessionMode(currentSpec, skyMatrix3, elapsedSec);
          break;
        case "houses":
          renderHousesMode(currentSpec, skyMatrix3, elapsedSec);
          break;
        case "elements":
          renderElementsMode(currentSpec, skyMatrix3, elapsedSec);
          break;
        case "natal_transits":
          renderNatalTransitsMode(currentSpec, skyMatrix3, elapsedSec);
          break;
        case "natal_placement":
          renderNatalPlacementMode(currentSpec, skyMatrix3, elapsedSec);
          break;
        case "compass_measure":
          renderCompassMeasureMode(currentSpec, skyMatrix3, elapsedSec, resolverCtx);
          break;
        default:
          break;
      }
    }

    if (selectionReticle) {
      renderSelectionReticle(selectionReticle, skyMatrix3, reticleTimeSec);
    }

    const hasBelowHorizonPull = activeHorizonPullTargets.some((t) => t.isBelow);
    const needRimClip = Boolean(currentSpec?.showRimHighlight || selectionReticle || hasBelowHorizonPull || buf.hasRimBeacon());
    mat.uniforms.uClipR.value = needRimClip ? 1.035 : 0.992;

    group.userData.overlayMarkers = renderedPickables;
    group.userData.overlayActive = Boolean(group.visible && renderedPickables.length > 0);
    group.userData.overlayMode = currentSpec?.mode ?? null;

    buf.commit();
    lastCommittedSpecVersion = specVersion;
    lastCommittedElapsed = elapsedSec;
    lastCommittedReticleTime = reticleTimeSec;
    lastCommittedResolverRef = resolverCtx;
    snapshotMatrix(skyMatrix3);
  }

  function applyZState(zStack) {
    if (!zStack?.planets) return;
    // Sit cleanly above `planets` and strictly below `typography`
    group.position.z = zStack.planets.zTop + 0.000010;
    mesh.renderOrder = zStack.planets.renderOrder + 2;
  }

  function getState() {
    return {
      active: Boolean(currentSpec),
      mode: currentSpec?.mode ?? null,
      paused: Boolean(currentSpec?.paused === true || currentSpec?.animated === false),
      elapsedSec: Number(elapsedSec.toFixed(4)),
      reticleTimeSec: Number(reticleTimeSec.toFixed(4)),
      retroPeriod: RETRO_PERIOD,
      progress: Number(rxProgress.toFixed(5)),
      rawU: Number(rxRawU.toFixed(5)),
      rxU: Number(rxStationRxU.toFixed(4)),
      dirU: Number(rxStationDirU.toFixed(4)),
      sweepFrac: Number(lastSweepFrac.toFixed(4)),
      lockT: Number(lastLockT.toFixed(4)),
      phase: rxPhase,
      spec: currentSpec,
      measurement: lastMeasurement,
      natalSweep: lastNatalSweep,
      horizonPull: activeHorizonPull,
      horizonPullTargets: activeHorizonPullTargets,
    };
  }

  function pick(xM, yM) {
    if (!group.visible || !renderedPickables.length) return null;
    let best = null;
    let bestDist = Infinity;
    for (let i = 0; i < renderedPickables.length; i++) {
      const item = renderedPickables[i];
      const d = Math.hypot(xM - item.xM, yM - item.yM);
      if (d <= item.hitRadiusM && d < bestDist) {
        bestDist = d;
        best = { ...item, distM: d };
      }
    }
    return best;
  }

  function dispose() {
    buf.dispose();
    mat.dispose();
  }

  return {
    group,
    mesh,
    setSkyTimeState,
    setPresetPalette,
    setPlanetsOnlyVeil,
    getHorizonPullTarget,
    getHorizonPullTargets,
    setDemo,
    setSelectionReticle,
    setElapsed,
    setPaused,
    setCompassTraversalProgress,
    clearDemo,
    isAnimating,
    hasAmbientPulse,
    update,
    applyZState,
    getState,
    pick,
    resolveMeasureTarget,
    dispose,
  };
}
