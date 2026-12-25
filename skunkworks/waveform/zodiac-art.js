/**
 * Authentic 12-Zodiac Constellation Vector Art Loader & 3D Collar Builder.
 *
 * Reads Pathfindr's canonical `heavens/data/constellations.bin` (read-only) and
 * extracts ONLY the 12 zodiac constellations (Aries..Pisces — zero 88-figure clutter).
 * Projects each constellation's J2000 unit-sphere strokes into its ecliptic-aligned
 * local tangent frame and arranges all 12 engraved artworks into ONE single
 * `THREE.LineSegments` draw call encircling the natal wheel ring.
 */

import * as THREE from "three";
import { CYLINDER_RADIUS, DEG2RAD } from "./geometry-math.js";

const OBLIQUITY_RAD = 23.4392911 * DEG2RAD;
const COS_EPS = Math.cos(OBLIQUITY_RAD);
const SIN_EPS = Math.sin(OBLIQUITY_RAD);

// Canonical entityIndex -> tropical zodiac sign order (0 = Aries .. 11 = Pisces)
// Verified against `heavens/data/sky_meta.json`.
export const ZODIAC_CONSTELLATION_INDEX = Object.freeze([
  { entityIndex: 7, abbr: "Ari", name: "Aries", signIndex: 0 },
  { entityIndex: 78, abbr: "Tau", name: "Taurus", signIndex: 1 },
  { entityIndex: 38, abbr: "Gem", name: "Gemini", signIndex: 2 },
  { entityIndex: 22, abbr: "Cnc", name: "Cancer", signIndex: 3 },
  { entityIndex: 46, abbr: "Leo", name: "Leo", signIndex: 4 },
  { entityIndex: 86, abbr: "Vir", name: "Virgo", signIndex: 5 },
  { entityIndex: 48, abbr: "Lib", name: "Libra", signIndex: 6 },
  { entityIndex: 72, abbr: "Sco", name: "Scorpius", signIndex: 7 },
  { entityIndex: 77, abbr: "Sgr", name: "Sagittarius", signIndex: 8 },
  { entityIndex: 12, abbr: "Cap", name: "Capricornus", signIndex: 9 },
  { entityIndex: 5, abbr: "Aqr", name: "Aquarius", signIndex: 10 },
  { entityIndex: 67, abbr: "Psc", name: "Pisces", signIndex: 11 },
]);

const ENTITY_TO_SIGN = new Map(
  ZODIAC_CONSTELLATION_INDEX.map((item) => [item.entityIndex, item])
);

// Weight-class brightness multipliers matching `constellations.bin` burin hierarchy:
// 0 = primary contour, 1 = secondary linework, 2 = fine detail hatching.
const WEIGHT_BRIGHTNESS = [1.0, 0.58, 0.30];

let cachedZodiacCatalogPromise = null;

/**
 * Parse `constellations.bin` ArrayBuffer and extract normalized 2D tangent-plane
 * polylines `(u, v) in [-1, 1]` for each of the 12 zodiac constellations.
 */
export function parseZodiacConstellationsFromBuffer(buffer) {
  const view = new DataView(buffer);
  const magic = String.fromCharCode(
    view.getUint8(0),
    view.getUint8(1),
    view.getUint8(2),
    view.getUint8(3)
  );
  if (magic !== "HCON") {
    throw new Error(`Unexpected constellations.bin magic: ${magic}`);
  }

  const strokeCount = view.getUint32(6, true);
  const vertexCount = view.getUint32(10, true);

  // Collect strokes belonging strictly to the 12 zodiac constellations.
  const rawStrokesBySign = Array.from({ length: 12 }, () => []);
  let off = 16;
  const strokeHeaders = new Array(strokeCount);
  for (let i = 0; i < strokeCount; i++) {
    const entityIdx = view.getUint16(off, true);
    const weightClass = view.getUint8(off + 2);
    const flags = view.getUint8(off + 3);
    const vertOffset = view.getUint32(off + 4, true);
    strokeHeaders[i] = { entityIdx, weightClass, closed: Boolean(flags & 1), vertOffset };
    off += 8;
  }

  const vertBaseOff = off;
  for (let i = 0; i < strokeCount; i++) {
    const s = strokeHeaders[i];
    const meta = ENTITY_TO_SIGN.get(s.entityIdx);
    if (!meta) continue;
    const nextOff = i + 1 < strokeCount ? strokeHeaders[i + 1].vertOffset : vertexCount;
    const vc = Math.max(0, nextOff - s.vertOffset);
    if (vc < 2) continue;

    // Read J2000 equatorial unit vectors and rotate into J2000 ecliptic coordinates.
    const pts = new Float32Array(vc * 3);
    for (let k = 0; k < vc; k++) {
      const vo = vertBaseOff + (s.vertOffset + k) * 6;
      const ex = view.getInt16(vo, true) / 32767;
      const ey = view.getInt16(vo + 2, true) / 32767;
      const ez = view.getInt16(vo + 4, true) / 32767;
      const len = Math.hypot(ex, ey, ez) || 1;
      const nx = ex / len;
      const ny = ey / len;
      const nz = ez / len;
      // Equatorial -> Ecliptic rotation around +X (0 deg Aries):
      const eclX = nx;
      const eclY = ny * COS_EPS + nz * SIN_EPS;
      const eclZ = -ny * SIN_EPS + nz * COS_EPS;
      pts[k * 3] = eclX;
      pts[k * 3 + 1] = eclY;
      pts[k * 3 + 2] = eclZ;
    }
    rawStrokesBySign[meta.signIndex].push({
      weightClass: Math.min(2, s.weightClass),
      closed: s.closed,
      pts,
      vc,
    });
  }

  // Project each constellation onto its own ecliptic-aligned tangent plane (east, north).
  const normalizedSigns = new Array(12);
  for (let si = 0; si < 12; si++) {
    const strokes = rawStrokesBySign[si];
    let cx = 0;
    let cy = 0;
    let cz = 0;
    let totalPts = 0;
    for (const st of strokes) {
      for (let k = 0; k < st.vc; k++) {
        cx += st.pts[k * 3];
        cy += st.pts[k * 3 + 1];
        cz += st.pts[k * 3 + 2];
        totalPts += 1;
      }
    }
    if (totalPts === 0) {
      normalizedSigns[si] = [];
      continue;
    }
    const cLen = Math.hypot(cx, cy, cz) || 1;
    cx /= cLen;
    cy /= cLen;
    cz /= cLen;

    // Ecliptic tangent basis at centroid C:
    // East (+u) = normalize(cross(NorthPole(0,0,1), C)) = normalize(-cy, cx, 0)
    let ex = -cy;
    let ey = cx;
    let ez = 0;
    const eLen = Math.hypot(ex, ey) || 1;
    ex /= eLen;
    ey /= eLen;
    // North (+v) = cross(C, East)
    const nx = cy * ez - cz * ey;
    const ny = cz * ex - cx * ez;
    const nz = cx * ey - cy * ex;

    let minU = Infinity;
    let maxU = -Infinity;
    let minV = Infinity;
    let maxV = -Infinity;
    const projected = [];

    for (const st of strokes) {
      const uv = new Float32Array(st.vc * 2);
      for (let k = 0; k < st.vc; k++) {
        const px = st.pts[k * 3];
        const py = st.pts[k * 3 + 1];
        const pz = st.pts[k * 3 + 2];
        // Gnomonic/orthographic tangent projection around centroid.
        const u = px * ex + py * ey + pz * ez;
        const v = px * nx + py * ny + pz * nz;
        uv[k * 2] = u;
        uv[k * 2 + 1] = v;
        if (u < minU) minU = u;
        if (u > maxU) maxU = u;
        if (v < minV) minV = v;
        if (v > maxV) maxV = v;
      }
      projected.push({ weightClass: st.weightClass, closed: st.closed, uv, vc: st.vc });
    }

    const midU = (minU + maxU) * 0.5;
    const midV = (minV + maxV) * 0.5;
    const spanU = Math.max(maxU - minU, 1e-4);
    const spanV = Math.max(maxV - minV, 1e-4);
    // Preserve true aspect ratio while fitting inside [-1, 1] box cleanly.
    const invScale = 2.0 / Math.max(spanU, spanV);

    for (const st of projected) {
      for (let k = 0; k < st.vc; k++) {
        st.uv[k * 2] = (st.uv[k * 2] - midU) * invScale;
        st.uv[k * 2 + 1] = (st.uv[k * 2 + 1] - midV) * invScale;
      }
    }
    normalizedSigns[si] = projected;
  }

  return normalizedSigns;
}

export function loadZodiacConstellationArt(url = "../../heavens/data/constellations.bin") {
  if (!cachedZodiacCatalogPromise) {
    cachedZodiacCatalogPromise = fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status} loading zodiac art`);
        return res.arrayBuffer();
      })
      .then((buf) => parseZodiacConstellationsFromBuffer(buf))
      .catch((err) => {
        cachedZodiacCatalogPromise = null;
        console.warn("Zodiac constellation vector art unavailable:", err);
        return null;
      });
  }
  return cachedZodiacCatalogPromise;
}

/**
 * Build ONE single-draw-call `THREE.BufferGeometry` placing all 12 zodiac
 * constellation engravings cleanly in their 30-degree tropical sectors around
 * the outer collar of the natal wheel (`r = 3.04`, zero overlap with R_0=2.0
 * tracks or r=2.34 glyphs).
 */
export function buildZodiacCollarGeometry(normalizedSigns, anchorLonDeg = 0, baseColorHex = "#dce6f5") {
  if (!Array.isArray(normalizedSigns) || normalizedSigns.length !== 12) return null;

  let segCount = 0;
  for (let si = 0; si < 12; si++) {
    for (const st of normalizedSigns[si] || []) {
      segCount += Math.max(0, st.vc - 1) + (st.closed && st.vc >= 3 ? 1 : 0);
    }
  }
  if (segCount === 0) return null;

  const positions = new Float32Array(segCount * 2 * 3);
  const colors = new Float32Array(segCount * 2 * 3);
  const baseCol = new THREE.Color(baseColorHex);

  const collarR = CYLINDER_RADIUS + 1.04; // 3.04 world units, cleanly outside r=2.34 glyphs & r=2.56 angles
  const halfArtSize = 0.44;               // Fits comfortably inside each 30-deg wedge (arc ~ 1.59 units)
  let ptr = 0;

  const emitSeg = (x0, y0, z0, x1, y1, z1, bright) => {
    const r = baseCol.r * bright;
    const g = baseCol.g * bright;
    const b = baseCol.b * bright;
    positions[ptr] = x0;
    positions[ptr + 1] = y0;
    positions[ptr + 2] = z0;
    colors[ptr] = r;
    colors[ptr + 1] = g;
    colors[ptr + 2] = b;
    positions[ptr + 3] = x1;
    positions[ptr + 4] = y1;
    positions[ptr + 5] = z1;
    colors[ptr + 3] = r;
    colors[ptr + 4] = g;
    colors[ptr + 5] = b;
    ptr += 6;
  };

  for (let si = 0; si < 12; si++) {
    const strokes = normalizedSigns[si] || [];
    const midLonDeg = si * 30 + 15;
    const phi = (midLonDeg - anchorLonDeg) * DEG2RAD;
    const sinP = Math.sin(phi);
    const cosP = Math.cos(phi);

    // Cylinder Wheel plane (x = 0):
    // Radial outward unit vector: R = (0, -sinP, cosP)
    // Counter-clockwise tangent unit vector (increasing longitude): T = (0, -cosP, -sinP)
    const ry = -sinP;
    const rz = cosP;
    const ty = -cosP;
    const tz = -sinP;
    const cy = collarR * ry;
    const cz = collarR * rz;

    for (const st of strokes) {
      const bright = WEIGHT_BRIGHTNESS[st.weightClass] ?? 0.45;
      const uv = st.uv;
      const vc = st.vc;
      for (let k = 0; k < vc - 1; k++) {
        const u0 = uv[k * 2] * halfArtSize;
        const v0 = uv[k * 2 + 1] * halfArtSize;
        const u1 = uv[(k + 1) * 2] * halfArtSize;
        const v1 = uv[(k + 1) * 2 + 1] * halfArtSize;
        emitSeg(
          0,
          cy + ty * u0 + ry * v0,
          cz + tz * u0 + rz * v0,
          0,
          cy + ty * u1 + ry * v1,
          cz + tz * u1 + rz * v1,
          bright
        );
      }
      if (st.closed && vc >= 3) {
        const u0 = uv[(vc - 1) * 2] * halfArtSize;
        const v0 = uv[(vc - 1) * 2 + 1] * halfArtSize;
        const u1 = uv[0] * halfArtSize;
        const v1 = uv[1] * halfArtSize;
        emitSeg(
          0,
          cy + ty * u0 + ry * v0,
          cz + tz * u0 + rz * v0,
          0,
          cy + ty * u1 + ry * v1,
          cz + tz * u1 + rz * v1,
          bright
        );
      }
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geom.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geom.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), collarR + halfArtSize + 0.5);
  return geom;
}
