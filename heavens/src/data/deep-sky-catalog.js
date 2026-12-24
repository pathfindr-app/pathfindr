/**
 * Map of the Heavens — Verified J2000.0 Deep-Sky Astronomical Catalog
 * ===================================================================
 * Strict Law 1 (Real Data Provenance):
 *   All 22 Messier, NGC, and Magellanic deep-sky objects carry verified J2000.0
 *   equatorial coordinates (SIMBAD / NGC-IC / Messier standard epoch J2000.0),
 *   apparent V magnitudes, object types ("galaxy" | "nebula" | "cluster"), and
 *   host IAU constellation codes.
 *
 * Strict Law 2 (Zero Null-to-Zero Coercion):
 *   Every numeric input and matrix element is validated via `toFiniteNumberOrNull`.
 *
 * Strict Law 3 (Astronomy vs. Astrology Separation):
 *   Deep-sky objects belong strictly to the astronomy domain (`kind: "deep_sky"`,
 *   `eclLonDeg: null`). They NEVER carry tropical zodiac sign placements or
 *   planetary aspect eligibility.
 */

import { ENTITY_SLOTS, SHEET, uvToMeters } from "../contracts.js";
import { toFiniteNumberOrNull } from "../ephemeris/compass-engine.js";

const DEG2RAD = Math.PI / 180.0;
const RAD2DEG = 180.0 / Math.PI;

export const DEEP_SKY_TYPES = Object.freeze({
  GALAXY: "galaxy",
  NEBULA: "nebula",
  CLUSTER: "cluster",
});

export const DEEP_SKY_DEFAULT_MIN_ALT_DEG = 6.0;
export const DEEP_SKY_DEFAULT_MAX_R_UV = 0.94;

function hmsToHours(h, m, s) {
  return h + m / 60.0 + s / 3600.0;
}

function dmsToDeg(sign, d, m, s) {
  return sign * (d + m / 60.0 + s / 3600.0);
}

/**
 * Convert verified J2000.0 equatorial RA (deg) & Dec (deg) to a canonical unit vector
 * `(ex, ey, ez)` matching `heavens/ASTRONOMY_ASTROLOGY_CONTRACT.md` §3.
 */
export function j2000RaDecToUnitVec(raDeg, decDeg) {
  const ra = toFiniteNumberOrNull(raDeg);
  const dec = toFiniteNumberOrNull(decDeg);
  if (ra === null || dec === null) return null;
  const raRad = ra * DEG2RAD;
  const decRad = dec * DEG2RAD;
  const cosDec = Math.cos(decRad);
  const ex = cosDec * Math.cos(raRad);
  const ey = cosDec * Math.sin(raRad);
  const ez = Math.sin(decRad);
  const len = Math.hypot(ex, ey, ez);
  if (!(len > 0)) return null;
  return Object.freeze([ex / len, ey / len, ez / len]);
}

function makeDeepSkyEntry({
  id,
  designation,
  ngc = null,
  name,
  mapLabel,
  compactLabel = null,
  type,
  constellationCode,
  raHms,
  decDms,
  mag,
  angularSizeArcmin,
  distanceLy,
}) {
  const raHours = hmsToHours(raHms[0], raHms[1], raHms[2]);
  const raDeg = raHours * 15.0;
  const decDeg = dmsToDeg(decDms[0], decDms[1], decDms[2], decDms[3]);
  const j2000Vec = j2000RaDecToUnitVec(raDeg, decDeg);
  return Object.freeze({
    id,
    designation,
    ngc,
    name,
    mapLabel,
    compactLabel: compactLabel || designation,
    type,
    kind: "deep_sky",
    constellationCode,
    raHours: Math.round(raHours * 1e6) / 1e6,
    raDeg: Math.round(raDeg * 1e5) / 1e5,
    decDeg: Math.round(decDeg * 1e5) / 1e5,
    j2000Vec,
    mag,
    angularSizeArcmin,
    distanceLy,
    eclLonDeg: null, // Law 3: strict astronomy domain
  });
}

/**
 * 22 verified real J2000.0 Messier, NGC & Magellanic deep-sky objects
 * (galaxies, emission/planetary nebulae, and bright globular/open star clusters).
 */
export const DEEP_SKY_CATALOG = Object.freeze([
  makeDeepSkyEntry({
    id: "m31",
    designation: "M31",
    ngc: "NGC 224",
    name: "Andromeda Galaxy",
    mapLabel: "M31 ANDROMEDA",
    compactLabel: "M31",
    type: DEEP_SKY_TYPES.GALAXY,
    constellationCode: "And",
    raHms: [0, 42, 44.3],
    decDms: [+1, 41, 16, 9],
    mag: 3.44,
    angularSizeArcmin: 178,
    distanceLy: 2540000,
  }),
  makeDeepSkyEntry({
    id: "m33",
    designation: "M33",
    ngc: "NGC 598",
    name: "Triangulum Galaxy",
    mapLabel: "M33 TRIANGULUM",
    compactLabel: "M33",
    type: DEEP_SKY_TYPES.GALAXY,
    constellationCode: "Tri",
    raHms: [1, 33, 50.9],
    decDms: [+1, 30, 39, 36],
    mag: 5.72,
    angularSizeArcmin: 70,
    distanceLy: 2730000,
  }),
  makeDeepSkyEntry({
    id: "m42",
    designation: "M42",
    ngc: "NGC 1976",
    name: "Orion Nebula",
    mapLabel: "M42 ORION NEBULA",
    compactLabel: "M42",
    type: DEEP_SKY_TYPES.NEBULA,
    constellationCode: "Ori",
    raHms: [5, 35, 17.3],
    decDms: [-1, 5, 23, 28],
    mag: 4.0,
    angularSizeArcmin: 65,
    distanceLy: 1344,
  }),
  makeDeepSkyEntry({
    id: "m45",
    designation: "M45",
    ngc: "Mel 22",
    name: "Pleiades",
    mapLabel: "M45 PLEIADES",
    compactLabel: "M45",
    type: DEEP_SKY_TYPES.CLUSTER,
    constellationCode: "Tau",
    raHms: [3, 47, 24.0],
    decDms: [+1, 24, 7, 0],
    mag: 1.6,
    angularSizeArcmin: 110,
    distanceLy: 444,
  }),
  makeDeepSkyEntry({
    id: "m51",
    designation: "M51",
    ngc: "NGC 5194",
    name: "Whirlpool Galaxy",
    mapLabel: "M51 WHIRLPOOL",
    compactLabel: "M51",
    type: DEEP_SKY_TYPES.GALAXY,
    constellationCode: "CVn",
    raHms: [13, 29, 52.7],
    decDms: [+1, 47, 11, 43],
    mag: 8.4,
    angularSizeArcmin: 11,
    distanceLy: 23000000,
  }),
  makeDeepSkyEntry({
    id: "m104",
    designation: "M104",
    ngc: "NGC 4594",
    name: "Sombrero Galaxy",
    mapLabel: "M104 SOMBRERO",
    compactLabel: "M104",
    type: DEEP_SKY_TYPES.GALAXY,
    constellationCode: "Vir",
    raHms: [12, 39, 59.4],
    decDms: [-1, 11, 37, 23],
    mag: 8.0,
    angularSizeArcmin: 9,
    distanceLy: 31000000,
  }),
  makeDeepSkyEntry({
    id: "m81",
    designation: "M81",
    ngc: "NGC 3031",
    name: "Bode's Galaxy",
    mapLabel: "M81 BODE'S GALAXY",
    compactLabel: "M81",
    type: DEEP_SKY_TYPES.GALAXY,
    constellationCode: "UMa",
    raHms: [9, 55, 33.2],
    decDms: [+1, 69, 3, 55],
    mag: 6.94,
    angularSizeArcmin: 27,
    distanceLy: 11800000,
  }),
  makeDeepSkyEntry({
    id: "m82",
    designation: "M82",
    ngc: "NGC 3034",
    name: "Cigar Galaxy",
    mapLabel: "M82 CIGAR GALAXY",
    compactLabel: "M82",
    type: DEEP_SKY_TYPES.GALAXY,
    constellationCode: "UMa",
    raHms: [9, 55, 52.7],
    decDms: [+1, 69, 40, 47],
    mag: 8.41,
    angularSizeArcmin: 11,
    distanceLy: 11500000,
  }),
  makeDeepSkyEntry({
    id: "m8",
    designation: "M8",
    ngc: "NGC 6523",
    name: "Lagoon Nebula",
    mapLabel: "M8 LAGOON NEBULA",
    compactLabel: "M8",
    type: DEEP_SKY_TYPES.NEBULA,
    constellationCode: "Sgr",
    raHms: [18, 3, 37.0],
    decDms: [-1, 24, 23, 12],
    mag: 6.0,
    angularSizeArcmin: 90,
    distanceLy: 4100,
  }),
  makeDeepSkyEntry({
    id: "m44",
    designation: "M44",
    ngc: "NGC 2632",
    name: "Beehive Cluster",
    mapLabel: "M44 BEEHIVE",
    compactLabel: "M44",
    type: DEEP_SKY_TYPES.CLUSTER,
    constellationCode: "Cnc",
    raHms: [8, 40, 24.0],
    decDms: [+1, 19, 40, 0],
    mag: 3.7,
    angularSizeArcmin: 95,
    distanceLy: 577,
  }),
  makeDeepSkyEntry({
    id: "m13",
    designation: "M13",
    ngc: "NGC 6205",
    name: "Great Hercules Cluster",
    mapLabel: "M13 HERCULES CL.",
    compactLabel: "M13",
    type: DEEP_SKY_TYPES.CLUSTER,
    constellationCode: "Her",
    raHms: [16, 41, 41.2],
    decDms: [+1, 36, 27, 36],
    mag: 5.8,
    angularSizeArcmin: 20,
    distanceLy: 22200,
  }),
  makeDeepSkyEntry({
    id: "m57",
    designation: "M57",
    ngc: "NGC 6720",
    name: "Ring Nebula",
    mapLabel: "M57 RING NEBULA",
    compactLabel: "M57",
    type: DEEP_SKY_TYPES.NEBULA,
    constellationCode: "Lyr",
    raHms: [18, 53, 35.1],
    decDms: [+1, 33, 1, 45],
    mag: 8.8,
    angularSizeArcmin: 1.4,
    distanceLy: 2570,
  }),
  makeDeepSkyEntry({
    id: "m27",
    designation: "M27",
    ngc: "NGC 6853",
    name: "Dumbbell Nebula",
    mapLabel: "M27 DUMBBELL",
    compactLabel: "M27",
    type: DEEP_SKY_TYPES.NEBULA,
    constellationCode: "Vul",
    raHms: [19, 59, 36.3],
    decDms: [+1, 22, 43, 16],
    mag: 7.5,
    angularSizeArcmin: 8,
    distanceLy: 1360,
  }),
  makeDeepSkyEntry({
    id: "m20",
    designation: "M20",
    ngc: "NGC 6514",
    name: "Trifid Nebula",
    mapLabel: "M20 TRIFID NEBULA",
    compactLabel: "M20",
    type: DEEP_SKY_TYPES.NEBULA,
    constellationCode: "Sgr",
    raHms: [18, 2, 23.0],
    decDms: [-1, 23, 1, 48],
    mag: 6.3,
    angularSizeArcmin: 28,
    distanceLy: 4100,
  }),
  makeDeepSkyEntry({
    id: "m16",
    designation: "M16",
    ngc: "NGC 6611",
    name: "Eagle Nebula",
    mapLabel: "M16 EAGLE NEBULA",
    compactLabel: "M16",
    type: DEEP_SKY_TYPES.NEBULA,
    constellationCode: "Ser",
    raHms: [18, 18, 48.0],
    decDms: [-1, 13, 47, 0],
    mag: 6.0,
    angularSizeArcmin: 7,
    distanceLy: 5700,
  }),
  makeDeepSkyEntry({
    id: "m1",
    designation: "M1",
    ngc: "NGC 1952",
    name: "Crab Nebula",
    mapLabel: "M1 CRAB NEBULA",
    compactLabel: "M1",
    type: DEEP_SKY_TYPES.NEBULA,
    constellationCode: "Tau",
    raHms: [5, 34, 31.9],
    decDms: [+1, 22, 0, 52],
    mag: 8.4,
    angularSizeArcmin: 6,
    distanceLy: 6500,
  }),
  makeDeepSkyEntry({
    id: "ngc5139",
    designation: "NGC 5139",
    ngc: "NGC 5139",
    name: "Omega Centauri",
    mapLabel: "OMEGA CENTAURI",
    compactLabel: "NGC 5139",
    type: DEEP_SKY_TYPES.CLUSTER,
    constellationCode: "Cen",
    raHms: [13, 26, 47.2],
    decDms: [-1, 47, 28, 46],
    mag: 3.9,
    angularSizeArcmin: 36,
    distanceLy: 17090,
  }),
  makeDeepSkyEntry({
    id: "lmc",
    designation: "LMC",
    ngc: "ESO 56-G 115",
    name: "Large Magellanic Cloud",
    mapLabel: "LMC",
    compactLabel: "LMC",
    type: DEEP_SKY_TYPES.GALAXY,
    constellationCode: "Dor",
    raHms: [5, 23, 34.5],
    decDms: [-1, 69, 45, 22],
    mag: 0.9,
    angularSizeArcmin: 645,
    distanceLy: 163000,
  }),
  makeDeepSkyEntry({
    id: "smc",
    designation: "SMC",
    ngc: "NGC 292",
    name: "Small Magellanic Cloud",
    mapLabel: "SMC",
    compactLabel: "SMC",
    type: DEEP_SKY_TYPES.GALAXY,
    constellationCode: "Tuc",
    raHms: [0, 52, 44.8],
    decDms: [-1, 72, 49, 43],
    mag: 2.7,
    angularSizeArcmin: 319,
    distanceLy: 200000,
  }),
  makeDeepSkyEntry({
    id: "ngc3372",
    designation: "NGC 3372",
    ngc: "NGC 3372",
    name: "Carina Nebula",
    mapLabel: "CARINA NEBULA",
    compactLabel: "NGC 3372",
    type: DEEP_SKY_TYPES.NEBULA,
    constellationCode: "Car",
    raHms: [10, 45, 8.5],
    decDms: [-1, 59, 52, 4],
    mag: 1.0,
    angularSizeArcmin: 120,
    distanceLy: 8500,
  }),
  makeDeepSkyEntry({
    id: "ngc869",
    designation: "NGC 869",
    ngc: "NGC 869",
    name: "Double Cluster",
    mapLabel: "DOUBLE CLUSTER",
    compactLabel: "NGC 869",
    type: DEEP_SKY_TYPES.CLUSTER,
    constellationCode: "Per",
    raHms: [2, 19, 0.0],
    decDms: [+1, 57, 9, 0],
    mag: 3.7,
    angularSizeArcmin: 30,
    distanceLy: 7500,
  }),
  makeDeepSkyEntry({
    id: "m101",
    designation: "M101",
    ngc: "NGC 5457",
    name: "Pinwheel Galaxy",
    mapLabel: "M101 PINWHEEL",
    compactLabel: "M101",
    type: DEEP_SKY_TYPES.GALAXY,
    constellationCode: "UMa",
    raHms: [14, 3, 12.6],
    decDms: [+1, 54, 20, 57],
    mag: 7.86,
    angularSizeArcmin: 29,
    distanceLy: 21000000,
  }),
]);

export const DEEP_SKY_BY_ID = new Map(
  DEEP_SKY_CATALOG.flatMap((obj) => [
    [obj.id, obj],
    [obj.designation.toLowerCase(), obj],
  ])
);

export function getDeepSkyObjectById(idOrDesignation) {
  if (typeof idOrDesignation !== "string") return null;
  const key = idOrDesignation.trim().toLowerCase();
  if (!key) return null;
  return DEEP_SKY_BY_ID.get(key) || null;
}

function resolveSkyMatrixElements(skyStateOrMatrix) {
  if (!skyStateOrMatrix) return null;
  const raw = skyStateOrMatrix.skyMatrix ?? skyStateOrMatrix.elements ?? skyStateOrMatrix;
  if (!raw || typeof raw.length !== "number" || raw.length < 9) return null;
  for (let i = 0; i < 9; i++) {
    if (toFiniteNumberOrNull(raw[i]) === null) return null;
  }
  return raw;
}

/**
 * Project all visible J2000 deep-sky objects above the observer's horizon (`altDeg > minAltDeg`)
 * using the exact column-major `skyMatrix` & zenith-centered stereographic projection shared
 * with stars and planets (`u = -e / (1 + up)`, `v = n / (1 + up)`).
 *
 * @param {object|Float32Array|number[]} skyStateOrMatrix - `skyState` containing `.skyMatrix` OR 9-element column-major matrix
 * @param {object} [options]
 * @param {number} [options.minAltDeg=6.0] - Minimum altitude in degrees above horizon
 * @param {number} [options.maxRUv=0.94] - Maximum stereographic disc radius `r = hypot(u, v)`
 * @param {Array}  [options.catalog=DEEP_SKY_CATALOG] - Catalog entries to project
 * @param {Array|Set|null} [options.types=null] - Optional filter of `"galaxy" | "nebula" | "cluster"`
 * @param {number|null} [options.maxMag=null] - Optional apparent magnitude cutoff
 * @param {object|null} [options.catalogs=null] - Optional Track 1 catalogs to resolve host constellation `entityIndex`
 * @returns {Array<object>} Visible deep-sky objects sorted brightest-first
 */
export function projectVisibleDeepSkyObjects(skyStateOrMatrix, options = {}) {
  const M = resolveSkyMatrixElements(skyStateOrMatrix);
  if (!M) return [];

  const minAltParsed = toFiniteNumberOrNull(options.minAltDeg);
  const minAltDeg = minAltParsed !== null ? minAltParsed : DEEP_SKY_DEFAULT_MIN_ALT_DEG;

  const maxRParsed = toFiniteNumberOrNull(options.maxRUv);
  const maxRUv = maxRParsed !== null ? Math.max(0.1, Math.min(0.995, maxRParsed)) : DEEP_SKY_DEFAULT_MAX_R_UV;

  const maxMag = toFiniteNumberOrNull(options.maxMag);
  const typeSet = options.types
    ? (options.types instanceof Set ? options.types : new Set(options.types))
    : null;

  const catalog = Array.isArray(options.catalog) ? options.catalog : DEEP_SKY_CATALOG;
  const conByCode = options.catalogs?.constellationByCode || null;
  const metaCons = options.catalogs?.meta?.constellations || options.catalogs?.skyMeta?.constellations || null;

  const m0 = M[0], m1 = M[1], m2 = M[2];
  const m3 = M[3], m4 = M[4], m5 = M[5];
  const m6 = M[6], m7 = M[7], m8 = M[8];

  const visible = [];
  for (let i = 0; i < catalog.length; i++) {
    const obj = catalog[i];
    if (!obj || !Array.isArray(obj.j2000Vec) || obj.j2000Vec.length < 3) continue;
    if (typeSet && !typeSet.has(obj.type)) continue;
    const mag = toFiniteNumberOrNull(obj.mag);
    if (maxMag !== null && (mag === null || mag > maxMag)) continue;

    const ex = toFiniteNumberOrNull(obj.j2000Vec[0]);
    const ey = toFiniteNumberOrNull(obj.j2000Vec[1]);
    const ez = toFiniteNumberOrNull(obj.j2000Vec[2]);
    if (ex === null || ey === null || ez === null) continue;

    // Exact column-major ENU transform: enu = M * v_J2000
    const e = m0 * ex + m3 * ey + m6 * ez;
    const n = m1 * ex + m4 * ey + m7 * ez;
    const up = m2 * ex + m5 * ey + m8 * ez;
    const horiz = Math.hypot(e, n);
    const altDeg = Math.atan2(up, horiz) * RAD2DEG;
    if (!(altDeg > minAltDeg)) continue;

    const denom = 1.0 + up;
    if (!(denom > 1e-6)) continue;
    const u = -e / denom;
    const v = n / denom;
    const r = Math.hypot(u, v);
    if (!(r <= maxRUv)) continue;

    let azDeg = Math.atan2(e, n) * RAD2DEG;
    azDeg = ((azDeg % 360.0) + 360.0) % 360.0;
    if (Object.is(azDeg, -0)) azDeg = 0;

    const [xM, yM] = uvToMeters(u, v);

    let entityIndex = ENTITY_SLOTS.BACKGROUND;
    if (obj.constellationCode) {
      const codeLower = obj.constellationCode.toLowerCase();
      if (conByCode instanceof Map && conByCode.has(codeLower)) {
        entityIndex = conByCode.get(codeLower)?.entityIndex ?? ENTITY_SLOTS.BACKGROUND;
      } else if (Array.isArray(metaCons)) {
        const match = metaCons.find((c) => String(c.iauCode || "").toLowerCase() === codeLower);
        if (match && toFiniteNumberOrNull(match.entityIndex) !== null) {
          entityIndex = match.entityIndex;
        }
      }
    }

    visible.push({
      ...obj,
      entityIndex,
      u: Math.round(u * 1e5) / 1e5,
      v: Math.round(v * 1e5) / 1e5,
      r: Math.round(r * 1e5) / 1e5,
      xM: Math.round(xM * 1e6) / 1e6,
      yM: Math.round(yM * 1e6) / 1e6,
      altDeg: Math.round(altDeg * 1e3) / 1e3,
      azDeg: Math.round(azDeg * 1e3) / 1e3,
      up: Math.round(up * 1e6) / 1e6,
      visible: true,
    });
  }

  visible.sort((a, b) => {
    const ma = toFiniteNumberOrNull(a.mag) ?? 99;
    const mb = toFiniteNumberOrNull(b.mag) ?? 99;
    if (Math.abs(ma - mb) > 0.01) return ma - mb;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });

  return visible;
}

/**
 * Compute deterministic marker exclusion radius (in sheet meters) for a deep-sky object.
 */
export function getDeepSkyMarkerRadiusM(dsoType) {
  if (dsoType === DEEP_SKY_TYPES.GALAXY) return 0.0036;
  if (dsoType === DEEP_SKY_TYPES.NEBULA) return 0.0034;
  return 0.0030;
}
