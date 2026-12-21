/**
 * Map of the Heavens — Celestial Sightline Target Resolver
 * =======================================================
 * Pure ES module (zero DOM / Three.js dependencies, Node-testable).
 * Resolves any observer sightline `(azDeg, altDeg)` through the live `skyMatrix`
 * to Solar System bodies, named/bright stars, or constellations along their actual
 * engraved strokes & asterism segments.
 */

import { ENTITY_SLOTS } from "../contracts.js";
import { CONSTELLATION_LORE } from "../data/constellation-lore.js";
import { toFiniteNumberOrNull } from "../ephemeris/compass-engine.js";

const DEG2RAD = Math.PI / 180.0;
const RAD2DEG = 180.0 / Math.PI;
const OUTER_PLANET_NAMES = new Set(["Uranus", "Neptune", "Pluto"]);

const COMPASS_16 = Object.freeze([
  "N", "NNE", "NE", "ENE",
  "E", "ESE", "SE", "SSE",
  "S", "SSW", "SW", "WSW",
  "W", "WNW", "NW", "NNW",
]);

const GREEK_BAYER = Object.freeze({
  Alp: "\u03b1", Bet: "\u03b2", Gam: "\u03b3", Del: "\u03b4", Eps: "\u03b5",
  Zet: "\u03b6", Eta: "\u03b7", The: "\u03b8", Iot: "\u03b9", Kap: "\u03ba",
  Lam: "\u03bb", Mu:  "\u03bc", Nu:  "\u03bd", Xi:  "\u03be", Omi: "\u03bf",
  Pi:  "\u03c0", Rho: "\u03c1", Sig: "\u03c3", Tau: "\u03c4", Ups: "\u03c5",
  Phi: "\u03c6", Chi: "\u03c7", Psi: "\u03c8", Ome: "\u03c9",
});

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function mod360(deg) {
  const r = deg % 360.0;
  return r < 0.0 ? r + 360.0 : r;
}

function normalizeVec3(x, y, z) {
  const len = Math.hypot(x, y, z);
  if (len < 1e-12) return [0, 0, 1];
  return [x / len, y / len, z / len];
}

function readVec3(v) {
  if (!v) return null;
  if (Array.isArray(v) || ArrayBuffer.isView(v)) {
    const x = toFiniteNumberOrNull(v[0]);
    const y = toFiniteNumberOrNull(v[1]);
    const z = toFiniteNumberOrNull(v[2]);
    return x !== null && y !== null && z !== null ? [x, y, z] : null;
  }
  const x = toFiniteNumberOrNull(v.x);
  const y = toFiniteNumberOrNull(v.y);
  const z = toFiniteNumberOrNull(v.z);
  return x !== null && y !== null && z !== null ? [x, y, z] : null;
}

function unwrapMat3(skyMatrix) {
  if (!skyMatrix) return null;
  const arr = skyMatrix.elements || skyMatrix;
  if (!arr || arr.length < 9) return null;
  return arr;
}

function mulMat3Vec3(m, vx, vy, vz) {
  // Column-major 3x3: col0=[0..2], col1=[3..5], col2=[6..8]
  return normalizeVec3(
    m[0] * vx + m[3] * vy + m[6] * vz,
    m[1] * vx + m[4] * vy + m[7] * vz,
    m[2] * vx + m[5] * vy + m[8] * vz
  );
}

function enuToAzAlt(enu) {
  const [ex, ey, ez] = normalizeVec3(enu[0], enu[1], enu[2]);
  const altDeg = Math.asin(clamp(ez, -1, 1)) * RAD2DEG;
  const azDeg = Math.hypot(ex, ey) >= 1e-9 ? mod360(Math.atan2(ex, ey) * RAD2DEG) : 0;
  return { azDeg, altDeg };
}

function formatBayer(bayerRaw) {
  if (!bayerRaw) return "";
  const s = String(bayerRaw).trim();
  const m = /^([A-Za-z]+)(.*)$/.exec(s);
  if (!m) return s;
  return GREEK_BAYER[m[1]] ? `${GREEK_BAYER[m[1]]}${m[2]}` : s;
}

/**
 * Convert local horizontal `(azDeg, altDeg)` (az clockwise from North) into
 * unit ENU vector `[east, north, up]`.
 */
export function azAltToEnu(azDeg, altDeg) {
  const azNum = toFiniteNumberOrNull(azDeg);
  const altNum = toFiniteNumberOrNull(altDeg);
  if (azNum === null || altNum === null) return null;
  const az = azNum * DEG2RAD;
  const alt = clamp(altNum, -90, 90) * DEG2RAD;
  const cosAlt = Math.cos(alt);
  return [
    cosAlt * Math.sin(az),
    cosAlt * Math.cos(az),
    Math.sin(alt),
  ];
}

/**
 * Transform an ENU vector into J2000.0 equatorial unit vector using the inverse
 * (transpose) of the orthogonal column-major 3x3 `skyMatrix` (`Float32Array(9)` or `THREE.Matrix3`).
 */
export function enuToJ2000(enuVec, skyMatrix) {
  const m = unwrapMat3(skyMatrix);
  if (!m) {
    throw new TypeError("enuToJ2000 requires a 3x3 column-major skyMatrix or THREE.Matrix3");
  }
  const vec = readVec3(enuVec);
  if (!vec) return null;
  const [ex, ey, ez] = vec;
  // Inverse of orthogonal matrix = transpose M^T
  const jx = m[0] * ex + m[1] * ey + m[2] * ez;
  const jy = m[3] * ex + m[4] * ey + m[5] * ez;
  const jz = m[6] * ex + m[7] * ey + m[8] * ez;
  return normalizeVec3(jx, jy, jz);
}

/**
 * Format azimuth `[0, 360)` as a 16-point compass cardinal (`"N"`, `"WSW"`, etc.).
 */
export function formatCompassCardinal(azDeg) {
  const azNum = toFiniteNumberOrNull(azDeg);
  if (azNum === null) return "\u2014";
  const az = mod360(azNum);
  const idx = Math.round(az / 22.5) % 16;
  return COMPASS_16[idx];
}

/**
 * Format `(azDeg, altDeg)` into a concise watchmaker sky-sight readout (`"249° WSW · +9.2°"`).
 */
export function formatAzAlt(azDeg, altDeg) {
  const azNum = toFiniteNumberOrNull(azDeg);
  const altNum = toFiniteNumberOrNull(altDeg);
  if (azNum === null || altNum === null) return "\u2014";
  const azNorm = Math.round(mod360(azNum)) % 360;
  const azStr = `${String(azNorm).padStart(3, "0")}\u00b0`;
  const cardinal = formatCompassCardinal(azNum);
  const alt = clamp(altNum, -90, 90);
  const altSign = alt >= 0 ? "+" : "-";
  const altStr = `${altSign}${Math.abs(alt).toFixed(1)}\u00b0`;
  return `${azStr} ${cardinal} \u00b7 ${altStr}`;
}

const SEG_STRIDE = 15;

/**
 * Push one precomputed spherical segment `[A, B]` (15 floats: A, B, N, N×A, B×N)
 * into `out`, skipping degenerate zero-length segments.
 */
function pushPrecomputedSegment(out, ax, ay, az, bx, by, bz) {
  let nx = ay * bz - az * by;
  let ny = az * bx - ax * bz;
  let nz = ax * by - ay * bx;
  const nLen = Math.hypot(nx, ny, nz);
  if (nLen < 1e-6) return;
  nx /= nLen;
  ny /= nLen;
  nz /= nLen;

  // Inward great-circle edge normals on unit sphere
  const tax = ny * az - nz * ay;
  const tay = nz * ax - nx * az;
  const taz = nx * ay - ny * ax;

  const tbx = by * nz - bz * ny;
  const tby = bz * nx - bx * nz;
  const tbz = bx * ny - by * nx;

  out.push(
    ax, ay, az,
    bx, by, bz,
    nx, ny, nz,
    tax, tay, taz,
    tbx, tby, tbz
  );
}

/**
 * Exact cosine of spherical angular distance from unit vector `p` to precomputed
 * great-circle arc segment at offset `k` in `segs` (stride 15), rejecting antipodes.
 */
function pointToSegmentCos(px, py, pz, segs, k) {
  const ax = segs[k],     ay = segs[k + 1], az = segs[k + 2];
  const bx = segs[k + 3], by = segs[k + 4], bz = segs[k + 5];
  const nx = segs[k + 6], ny = segs[k + 7], nz = segs[k + 8];
  const tax = segs[k + 9],  tay = segs[k + 10], taz = segs[k + 11];
  const tbx = segs[k + 12], tby = segs[k + 13], tbz = segs[k + 14];

  const sideA = px * tax + py * tay + pz * taz;
  const sideB = px * tbx + py * tby + pz * tbz;

  if (sideA >= 0 && sideB >= 0) {
    const planeDist = px * nx + py * ny + pz * nz;
    return Math.sqrt(Math.max(0, 1.0 - planeDist * planeDist));
  }

  const dotA = px * ax + py * ay + pz * az;
  const dotB = px * bx + py * by + pz * bz;
  return dotA > dotB ? dotA : dotB;
}

function appendStrokeFromTypedBuffer(outSegs, pos, off, cnt, closed, minStepDeg = 1.1) {
  if (cnt < 2) return;
  const cosStep = Math.cos(minStepDeg * DEG2RAD);

  let i0 = off * 3;
  let [fx, fy, fz] = normalizeVec3(pos[i0], pos[i0 + 1], pos[i0 + 2]);
  let px = fx, py = fy, pz = fz;

  for (let k = 1; k < cnt - 1; k++) {
    const idx = (off + k) * 3;
    const [cx, cy, cz] = normalizeVec3(pos[idx], pos[idx + 1], pos[idx + 2]);
    if (px * cx + py * cy + pz * cz <= cosStep) {
      pushPrecomputedSegment(outSegs, px, py, pz, cx, cy, cz);
      px = cx;
      py = cy;
      pz = cz;
    }
  }

  const iLast = (off + cnt - 1) * 3;
  const [lx, ly, lz] = normalizeVec3(pos[iLast], pos[iLast + 1], pos[iLast + 2]);
  pushPrecomputedSegment(outSegs, px, py, pz, lx, ly, lz);

  if (closed && cnt >= 3) {
    pushPrecomputedSegment(outSegs, lx, ly, lz, fx, fy, fz);
  }
}

function buildCatalogIndex(catalogs) {
  const meta = catalogs?.meta || {};
  const stars = catalogs?.stars || null;
  const cons = catalogs?.constellations || null;

  const conByEntity = new Map();
  const conList = [];

  for (const raw of meta.constellations || []) {
    if (!raw || raw.entityIndex == null) continue;
    const cen = raw.centroidJ2000
      ? normalizeVec3(raw.centroidJ2000[0], raw.centroidJ2000[1], raw.centroidJ2000[2])
      : [0, 0, 1];
    const lore = CONSTELLATION_LORE[raw.iauCode] || null;
    const rawAngRad = toFiniteNumberOrNull(raw.angularRadiusDeg);
    const angularRadiusDeg = rawAngRad !== null && rawAngRad > 0 ? rawAngRad : 8.0;
    const entityIdx = toFiniteNumberOrNull(raw.entityIndex);
    if (entityIdx === null) continue;
    const entry = {
      entityIndex: Math.trunc(entityIdx),
      iauCode: raw.iauCode || raw.abbr || "",
      abbr: raw.abbr || raw.iauCode || "",
      name: raw.name || raw.iauCode || `Constellation ${raw.entityIndex}`,
      meaning: lore?.meaning || "",
      hasArt: Boolean(raw.hasArt),
      angularRadiusDeg,
      centroidJ2000: cen,
      segmentsList: [],
      segments: null,
      boundRadiusDeg: angularRadiusDeg,
    };
    conByEntity.set(entry.entityIndex, entry);
    conList.push(entry);
  }

  // 1. Engraving strokes from parsed `constellations.bin` (`catalog-loader.js` OR `constellation-layer.js`)
  if (cons && cons.strokes && cons.positions && cons.strokeCount > 0) {
    const { conEntityIdx, flags, vertOffset, vertCount } = cons.strokes;
    const pos = cons.positions;
    for (let s = 0; s < cons.strokeCount; s++) {
      const entry = conByEntity.get(conEntityIdx[s]);
      if (!entry) continue;
      appendStrokeFromTypedBuffer(
        entry.segmentsList,
        pos,
        vertOffset[s],
        vertCount[s],
        Boolean(flags && (flags[s] & 1)),
        1.1
      );
    }
  } else if (cons && Array.isArray(cons.strokes) && (cons.vertices || cons.positions)) {
    const pos = cons.vertices || cons.positions;
    for (const s of cons.strokes) {
      const entry = conByEntity.get(s.conEntityIdx);
      if (!entry) continue;
      appendStrokeFromTypedBuffer(
        entry.segmentsList,
        pos,
        s.vertOffset,
        s.vertCount,
        Boolean(s.closed),
        1.1
      );
    }
  }

  // 2. Asterism figure lines from `sky_meta.json` (covers all 88 constellations including 16 artless ones)
  const asterisms = meta.asterisms ? Object.values(meta.asterisms) : [];
  for (const ast of asterisms) {
    const entry = conByEntity.get(ast?.conEntityIdx);
    if (!entry || !Array.isArray(ast.segments)) continue;
    for (const seg of ast.segments) {
      if (!Array.isArray(seg) || seg.length < 2) continue;
      const a = normalizeVec3(seg[0][0], seg[0][1], seg[0][2]);
      const b = normalizeVec3(seg[1][0], seg[1][1], seg[1][2]);
      pushPrecomputedSegment(entry.segmentsList, a[0], a[1], a[2], b[0], b[1], b[2]);
    }
  }

  // Finalize compact Float32Array segments + true bounding radius per constellation
  for (const entry of conList) {
    const arr = new Float32Array(entry.segmentsList);
    entry.segments = arr;
    entry.segmentsList = null;

    let minEndpointDot = Math.cos(entry.angularRadiusDeg * DEG2RAD);
    const [cx, cy, cz] = entry.centroidJ2000;
    for (let i = 0; i < arr.length; i += SEG_STRIDE) {
      const dA = arr[i] * cx + arr[i + 1] * cy + arr[i + 2] * cz;
      const dB = arr[i + 3] * cx + arr[i + 4] * cy + arr[i + 5] * cz;
      if (dA < minEndpointDot) minEndpointDot = dA;
      if (dB < minEndpointDot) minEndpointDot = dB;
    }
    entry.boundRadiusDeg = Math.acos(clamp(minEndpointDot, -1, 1)) * RAD2DEG;
  }

  // 3. Named stars + bright unnamed fallback stars (mag < 3.5)
  const starEntries = [];
  const indexedStarIndices = new Set();

  if (stars && stars.positions && stars.count > 0) {
    const pos = stars.positions;
    const mags = stars.mags;
    const bvs = stars.bvs;
    const starConIdx = stars.conEntityIdx;
    const tiers = stars.tiers;

    for (const ns of meta.namedStars || []) {
      const idx = toFiniteNumberOrNull(ns.starIndex);
      if (idx === null || !Number.isInteger(idx) || idx < 0 || idx >= stars.count) continue;
      indexedStarIndices.add(idx);
      const i3 = idx * 3;
      const j2000Vec = normalizeVec3(pos[i3], pos[i3 + 1], pos[i3 + 2]);
      const rawConIdx = toFiniteNumberOrNull(ns.entityIndex ?? (starConIdx ? starConIdx[idx] : null));
      const conEntityIdx = rawConIdx !== null ? Math.trunc(rawConIdx) : 0;
      const conMeta = conByEntity.get(conEntityIdx);
      const mag = toFiniteNumberOrNull(ns.mag) ?? toFiniteNumberOrNull(mags ? mags[idx] : null);
      const bvVal = toFiniteNumberOrNull(bvs ? bvs[idx] : null);
      const tierVal = toFiniteNumberOrNull(tiers ? tiers[idx] : null);

      starEntries.push({
        starIndex: idx,
        hip: ns.hip ?? null,
        name: ns.name || formatBayer(ns.bayer) || `Star #${idx}`,
        bayer: ns.bayer || "",
        bayerFormatted: formatBayer(ns.bayer),
        con: ns.con || conMeta?.abbr || "",
        conName: conMeta?.name || "",
        conEntityIdx,
        mag,
        bv: bvVal,
        tier: tierVal !== null ? Math.trunc(tierVal) : null,
        ex: j2000Vec[0],
        ey: j2000Vec[1],
        ez: j2000Vec[2],
        j2000Vec,
      });
    }

    // Fallback for any bright catalog star (< 3.5 mag) lacking a `namedStars` metadata row
    if (mags) {
      for (let idx = 0; idx < stars.count; idx++) {
        if (indexedStarIndices.has(idx)) continue;
        const magVal = toFiniteNumberOrNull(mags[idx]);
        if (magVal === null || magVal >= 3.5) continue;
        const i3 = idx * 3;
        const j2000Vec = normalizeVec3(pos[i3], pos[i3 + 1], pos[i3 + 2]);
        const rawConIdx = toFiniteNumberOrNull(starConIdx ? starConIdx[idx] : null);
        const conEntityIdx = rawConIdx !== null ? Math.trunc(rawConIdx) : 0;
        const conMeta = conByEntity.get(conEntityIdx);
        const bvVal = toFiniteNumberOrNull(bvs ? bvs[idx] : null);
        const tierVal = toFiniteNumberOrNull(tiers ? tiers[idx] : null);
        starEntries.push({
          starIndex: idx,
          hip: null,
          name: conMeta ? `${conMeta.abbr} Star` : `Star #${idx}`,
          bayer: "",
          bayerFormatted: "",
          con: conMeta?.abbr || "",
          conName: conMeta?.name || "",
          conEntityIdx,
          mag: magVal,
          bv: bvVal,
          tier: tierVal !== null ? Math.trunc(tierVal) : null,
          ex: j2000Vec[0],
          ey: j2000Vec[1],
          ez: j2000Vec[2],
          j2000Vec,
        });
      }
    }
  }

  return {
    conByEntity,
    constellations: conList,
    stars: starEntries,
  };
}

function buildPlanetSubtitle(body) {
  if (!body) return "Solar System";
  if (body.name === "Moon") {
    const pct = body.phasePct != null ? `${Math.round(body.phasePct)}% illuminated` : null;
    return [body.phaseName || "Lunar Disc", pct].filter(Boolean).join(" \u00b7 ");
  }
  if (body.name === "Sun") {
    return "Solar Disc \u00b7 Mag -26.7";
  }
  const parts = ["Planet"];
  const bodyMag = toFiniteNumberOrNull(body.mag);
  if (bodyMag !== null) {
    parts.push(`Mag ${bodyMag >= 0 ? "+" : ""}${bodyMag.toFixed(1)}`);
  }
  if (body.isRetrograde) {
    parts.push("Retrograde");
  }
  return parts.join(" \u00b7 ");
}

function buildStarSubtitle(star) {
  const designation = star.bayerFormatted
    ? (star.con ? `${star.bayerFormatted} ${star.con}` : star.bayerFormatted)
    : star.con;
  const parts = [];
  if (designation) parts.push(designation);
  if (star.conName) parts.push(star.conName);
  if (star.mag != null && Number.isFinite(star.mag)) {
    parts.push(`Mag ${star.mag.toFixed(2)}`);
  }
  return parts.join(" \u00b7 ") || "Fixed Star";
}

function buildConstellationSubtitle(con) {
  const parts = [];
  if (con.iauCode) parts.push(con.iauCode);
  parts.push(con.meaning || "Constellation");
  return parts.join(" \u00b7 ");
}

/**
 * Create a fast J2000 celestial target resolver over parsed `catalogs`.
 */
export function createSkyTargetResolver({ catalogs = null } = {}) {
  let activeCatalogs = catalogs;
  let index = catalogs ? buildCatalogIndex(catalogs) : null;

  function ensureIndex(overrideCatalogs = null) {
    if (overrideCatalogs && overrideCatalogs !== activeCatalogs) {
      activeCatalogs = overrideCatalogs;
      index = buildCatalogIndex(overrideCatalogs);
    } else if (!index && activeCatalogs) {
      index = buildCatalogIndex(activeCatalogs);
    }
    return index;
  }

  function resolveWithContext({
    azDeg = null,
    altDeg = null,
    skyState = null,
    skyMatrix = null,
    catalogs: overrideCatalogs = null,
    includePlanets = true,
    includeOuterPlanets = false,
    includeStars = true,
    includeConstellations = true,
    planetRadiusDeg = 4.8,
    moonRadiusDeg = 5.5,
    starRadiusDeg = 3.0,
    constellationRadiusDeg = 7.5,
    aboveHorizonOnly = false,
    hideSun = false,
  } = {}) {
    const azNum = toFiniteNumberOrNull(azDeg);
    const altNum = toFiniteNumberOrNull(altDeg);
    if (azNum === null || altNum === null) {
      return { azDeg: null, altDeg: null, enuVec: null, j2000Vec: null, target: null };
    }
    const az = mod360(azNum);
    const alt = clamp(altNum, -90, 90);
    const enuVec = azAltToEnu(az, alt);
    const mat = unwrapMat3(skyMatrix ?? skyState?.skyMatrix ?? null);
    const j2000Vec = mat ? enuToJ2000(enuVec, mat) : null;
    const idx = ensureIndex(overrideCatalogs);

    const context = { azDeg: az, altDeg: alt, enuVec, j2000Vec };

    // Do not lock onto invisible subterranean targets when looking well below the horizon
    if (aboveHorizonOnly && alt < -0.5) {
      return { ...context, target: null };
    }

    const skipHiddenSun = Boolean(hideSun || skyState?.hideSun || skyState?.showSun === false);
    const skipOuterPlanets = !skyState?.showOuterPlanets && !includeOuterPlanets;

    // 1. Solar System bodies (highest priority: Sun, Moon, Mercury..Neptune, Pluto)
    if (includePlanets && skyState) {
      const bodies = Array.isArray(skyState.planets) ? skyState.planets.slice() : [];
      if (skyState.pluto && !bodies.some((b) => b?.name === "Pluto")) {
        bodies.push(skyState.pluto);
      }

      let bestBody = null;
      let bestScore = Infinity;
      let bestSepDeg = Infinity;
      let bestEnu = null;
      let bestAz = 0;
      let bestAlt = 0;

      for (let i = 0; i < bodies.length; i++) {
        const body = bodies[i];
        if (!body || !body.name) continue;
        if (body.name === "Sun" && skipHiddenSun) continue;
        if (OUTER_PLANET_NAMES.has(body.name) && skipOuterPlanets) continue;

        let bodyEnu = null;
        let bAz = toFiniteNumberOrNull(body.azDeg);
        const rawAlt = toFiniteNumberOrNull(body.altDeg);
        const refrAlt = toFiniteNumberOrNull(body.refractedAltDeg);
        let bAlt = refrAlt ?? rawAlt;

        if (bAz !== null && bAlt !== null) {
          bodyEnu = azAltToEnu(bAz, bAlt);
        } else if (body.j2000Vec && mat) {
          bodyEnu = mulMat3Vec3(mat, body.j2000Vec[0], body.j2000Vec[1], body.j2000Vec[2]);
          const hz = enuToAzAlt(bodyEnu);
          bAz = hz.azDeg;
          bAlt = hz.altDeg;
        } else {
          continue;
        }

        if (aboveHorizonOnly && bAlt < 0) continue;

        const dot = clamp(enuVec[0] * bodyEnu[0] + enuVec[1] * bodyEnu[1] + enuVec[2] * bodyEnu[2], -1, 1);
        const sepDeg = Math.acos(dot) * RAD2DEG;
        const maxRad = body.name === "Moon" ? moonRadiusDeg : planetRadiusDeg;
        if (sepDeg > maxRad) continue;

        const bodyMagVal = toFiniteNumberOrNull(body.mag);
        const magBias = body.name === "Sun" || body.name === "Moon"
          ? -0.35
          : (bodyMagVal !== null ? clamp(bodyMagVal * 0.03, -0.15, 0.25) : 0);
        const score = sepDeg + magBias;
        if (score < bestScore) {
          bestScore = score;
          bestBody = body;
          bestSepDeg = sepDeg;
          bestEnu = bodyEnu;
          bestAz = mod360(bAz);
          bestAlt = bAlt;
        }
      }

      if (bestBody) {
        const bodyJ2000 = bestBody.j2000Vec
          ? normalizeVec3(bestBody.j2000Vec[0], bestBody.j2000Vec[1], bestBody.j2000Vec[2])
          : (mat ? enuToJ2000(bestEnu, mat) : null);
        const entityIndex =
          bestBody.entityIndex ?? ENTITY_SLOTS.PLANET_IDS[bestBody.name] ?? ENTITY_SLOTS.BACKGROUND;

        return {
          ...context,
          target: {
            kind: "planet",
            entityIndex,
            constellationEntityIdx: null,
            id: `planet:${bestBody.name.toLowerCase()}`,
            name: bestBody.name,
            subtitle: buildPlanetSubtitle(bestBody),
            mag: toFiniteNumberOrNull(bestBody.mag),
            azDeg: bestAz,
            altDeg: bestAlt,
            separationDeg: bestSepDeg,
            j2000Vec: bodyJ2000,
            enuVec: bestEnu,
            bodyData: bestBody,
          },
        };
      }
    }

    if (!idx || !j2000Vec) {
      return { ...context, target: null };
    }

    const [jx, jy, jz] = j2000Vec;

    // 2. Named & bright stars within `starRadiusDeg` (default 3.0°)
    if (includeStars && idx.stars.length > 0) {
      const cosMax = Math.cos(clamp(starRadiusDeg, 0.1, 45) * DEG2RAD);
      let bestStar = null;
      let bestScore = Infinity;
      let bestSepDeg = Infinity;
      let bestEnu = null;
      let bestHz = null;

      for (let i = 0; i < idx.stars.length; i++) {
        const s = idx.stars[i];
        const dot = jx * s.ex + jy * s.ey + jz * s.ez;
        if (dot < cosMax) continue;

        const sepDeg = Math.acos(clamp(dot, -1, 1)) * RAD2DEG;
        const starEnu = mulMat3Vec3(mat, s.ex, s.ey, s.ez);
        const hz = enuToAzAlt(starEnu);
        if (aboveHorizonOnly && hz.altDeg < 0) continue;

        const starMagVal = toFiniteNumberOrNull(s.mag);
        const magBias = starMagVal !== null ? clamp((starMagVal + 1.5) * 0.06, 0, 0.42) : 0.24;
        const score = sepDeg + magBias;
        if (score < bestScore) {
          bestScore = score;
          bestStar = s;
          bestSepDeg = sepDeg;
          bestEnu = starEnu;
          bestHz = hz;
        }
      }

      if (bestStar) {
        return {
          ...context,
          target: {
            kind: "star",
            entityIndex: bestStar.conEntityIdx,
            constellationEntityIdx: bestStar.conEntityIdx,
            id: bestStar.hip != null ? `star:hip${bestStar.hip}` : `star:idx${bestStar.starIndex}`,
            name: bestStar.name,
            subtitle: buildStarSubtitle(bestStar),
            mag: bestStar.mag,
            azDeg: bestHz.azDeg,
            altDeg: bestHz.altDeg,
            separationDeg: bestSepDeg,
            j2000Vec: bestStar.j2000Vec,
            enuVec: bestEnu,
            bodyData: {
              starIndex: bestStar.starIndex,
              hip: bestStar.hip,
              name: bestStar.name,
              bayer: bestStar.bayer,
              con: bestStar.con,
              bv: bestStar.bv,
              tier: bestStar.tier,
              conEntityIdx: bestStar.conEntityIdx,
            },
          },
        };
      }
    }

    // 3. Constellations within `constellationRadiusDeg` (default 7.5°) via engraved strokes + asterism + angularRadius fallback
    if (includeConstellations !== false && idx.constellations.length > 0) {
      const cosStrokeMax = Math.cos(clamp(constellationRadiusDeg, 0.1, 45) * DEG2RAD);
      let bestCon = null;
      let bestMatchCos = -2;
      let bestEnu = null;
      let bestHz = null;

      for (let i = 0; i < idx.constellations.length; i++) {
        const c = idx.constellations[i];
        const [cx, cy, cz] = c.centroidJ2000;
        const cenDot = clamp(jx * cx + jy * cy + jz * cz, -1, 1);

        const maxCheckDeg = c.boundRadiusDeg + constellationRadiusDeg;
        if (maxCheckDeg < 179 && cenDot < Math.cos(maxCheckDeg * DEG2RAD)) {
          continue;
        }

        let candidateCos = -2;
        let hitVisibleStrokeAboveHorizon = false;
        const segs = c.segments;
        if (segs && segs.length >= SEG_STRIDE) {
          let strokeMaxCos = -2;
          let bestSegOffset = -1;
          for (let k = 0; k < segs.length; k += SEG_STRIDE) {
            const segCos = pointToSegmentCos(jx, jy, jz, segs, k);
            if (segCos > strokeMaxCos) {
              strokeMaxCos = segCos;
              bestSegOffset = k;
              if (strokeMaxCos > 0.999998) break;
            }
          }
          const cenThreshDeg = Math.min(constellationRadiusDeg, c.angularRadiusDeg || constellationRadiusDeg);
          const cosCenThresh = Math.cos(cenThreshDeg * DEG2RAD);
          if (strokeMaxCos >= cosStrokeMax || cenDot >= cosCenThresh) {
            candidateCos = strokeMaxCos > cenDot ? strokeMaxCos : cenDot;
            if (strokeMaxCos >= cosStrokeMax && bestSegOffset >= 0) {
              const ax = segs[bestSegOffset];
              const ay = segs[bestSegOffset + 1];
              const segAz = segs[bestSegOffset + 2];
              const bx = segs[bestSegOffset + 3];
              const by = segs[bestSegOffset + 4];
              const segBz = segs[bestSegOffset + 5];
              const enuA = mulMat3Vec3(mat, ax, ay, segAz);
              const enuB = mulMat3Vec3(mat, bx, by, segBz);
              const mx = ax + bx;
              const my = ay + by;
              const mz = segAz + segBz;
              const enuM = Math.hypot(mx, my, mz) > 1e-9 ? mulMat3Vec3(mat, mx, my, mz) : null;
              if (
                enuToAzAlt(enuA).altDeg >= 0 ||
                enuToAzAlt(enuB).altDeg >= 0 ||
                (enuM !== null && enuToAzAlt(enuM).altDeg >= 0)
              ) {
                hitVisibleStrokeAboveHorizon = true;
              }
            }
          }
        } else {
          // Synthetic / stroke-less catalog fallback via angularRadiusDeg
          const fallbackMax = Math.max(constellationRadiusDeg, Math.min(12.0, c.angularRadiusDeg || 0));
          if (cenDot >= Math.cos(fallbackMax * DEG2RAD)) {
            candidateCos = cenDot;
          }
        }

        if (candidateCos <= bestMatchCos) continue;

        const conEnu = mulMat3Vec3(mat, cx, cy, cz);
        const hz = enuToAzAlt(conEnu);
        if (aboveHorizonOnly && hz.altDeg < 0 && !hitVisibleStrokeAboveHorizon) continue;

        bestMatchCos = candidateCos;
        bestCon = c;
        bestEnu = conEnu;
        bestHz = hz;
      }

      if (bestCon) {
        return {
          ...context,
          target: {
            kind: "constellation",
            entityIndex: bestCon.entityIndex,
            constellationEntityIdx: bestCon.entityIndex,
            id: `con:${bestCon.iauCode.toLowerCase()}`,
            name: bestCon.name,
            subtitle: buildConstellationSubtitle(bestCon),
            mag: null,
            azDeg: bestHz.azDeg,
            altDeg: bestHz.altDeg,
            separationDeg: Math.acos(clamp(bestMatchCos, -1, 1)) * RAD2DEG,
            j2000Vec: bestCon.centroidJ2000,
            enuVec: bestEnu,
            bodyData: {
              iauCode: bestCon.iauCode,
              abbr: bestCon.abbr,
              meaning: bestCon.meaning,
              angularRadiusDeg: bestCon.angularRadiusDeg,
              hasArt: bestCon.hasArt,
            },
          },
        };
      }
    }

    return { ...context, target: null };
  }

  function resolve(params = {}) {
    return resolveWithContext(params).target;
  }

  return {
    resolve,
    resolveWithContext,
    setCatalogs(nextCatalogs) {
      activeCatalogs = nextCatalogs;
      index = nextCatalogs ? buildCatalogIndex(nextCatalogs) : null;
    },
    getStats() {
      return index
        ? { constellations: index.constellations.length, stars: index.stars.length }
        : { constellations: 0, stars: 0 };
    },
  };
}

const catalogResolverCache = new WeakMap();

/**
 * Convenience stateless target resolver with lazy WeakMap index caching per `catalogs` object.
 */
export function resolveSkyTarget(params = {}) {
  const catalogs = params.catalogs;
  if (!catalogs) {
    return createSkyTargetResolver().resolve(params);
  }
  let resolver = catalogResolverCache.get(catalogs);
  if (!resolver) {
    resolver = createSkyTargetResolver({ catalogs });
    catalogResolverCache.set(catalogs, resolver);
  }
  return resolver.resolve(params);
}
