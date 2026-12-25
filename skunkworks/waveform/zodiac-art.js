/**
 * Authentic 12-Zodiac Constellation Vector Art Loader & GPU-Illuminated Collar.
 *
 * Reads Pathfindr's canonical `heavens/data/constellations.bin` (read-only) and
 * extracts ONLY the 12 zodiac constellations (Aries..Pisces — zero 88-figure clutter).
 * Projects each constellation's J2000 unit-sphere strokes into its ecliptic-aligned
 * local tangent frame and renders all 12 engraved artworks in ONE single GPU
 * `THREE.LineSegments` draw call with real-time per-sign planetary illumination
 * and subtle 3D holographic relief in Helix view.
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

// Burin stroke weight hierarchy: 0 = primary contour, 1 = secondary, 2 = fine hatching.
const WEIGHT_BRIGHTNESS = [1.0, 0.56, 0.28];

export const ZODIAC_ART_VERT = /* glsl */ `
  attribute float aWeight;
  attribute float aSignIdx;
  attribute float aPhase;

  uniform float uSignEnergy[12];
  uniform float uTime;
  uniform float uMotionNoise;
  uniform float uHelixFactor;
  uniform float uConstellationMotion;

  varying float vWeight;
  varying float vEnergy;
  varying float vPhase;

  void main() {
    int si = int(clamp(floor(aSignIdx + 0.5), 0.0, 11.0));
    float energy = 0.0;
    // WebGL1/ES2-safe constant-index lookup across 12 signs (iOS WebKit & Android compatible).
    if (si == 0) energy = uSignEnergy[0];
    else if (si == 1) energy = uSignEnergy[1];
    else if (si == 2) energy = uSignEnergy[2];
    else if (si == 3) energy = uSignEnergy[3];
    else if (si == 4) energy = uSignEnergy[4];
    else if (si == 5) energy = uSignEnergy[5];
    else if (si == 6) energy = uSignEnergy[6];
    else if (si == 7) energy = uSignEnergy[7];
    else if (si == 8) energy = uSignEnergy[8];
    else if (si == 9) energy = uSignEnergy[9];
    else if (si == 10) energy = uSignEnergy[10];
    else energy = uSignEnergy[11];

    vec3 p = position;
    // Subtle 3D holographic axial relief for planet-illuminated signs in Helix view.
    float breath = uConstellationMotion * (0.018 * sin(uTime * 0.85 + aSignIdx * 0.5236));
    float radialLift = energy * 0.055 * uConstellationMotion;
    float r = max(length(p.yz), 0.001);
    p.yz += (p.yz / r) * (radialLift + breath * 0.5);
    p.x += (energy * 0.16 * uHelixFactor + breath * (0.4 + 0.6 * uHelixFactor));

    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    vWeight = aWeight;
    vEnergy = energy;
    vPhase = aPhase;
  }
`;

export const ZODIAC_ART_FRAG = /* glsl */ `
  uniform vec3 uBaseColor;
  uniform vec3 uActiveColor;
  uniform float uOpacity;
  uniform float uTime;
  uniform float uMotionNoise;

  varying float vWeight;
  varying float vEnergy;
  varying float vPhase;

  void main() {
    float shimmer = 1.0 + uMotionNoise * (0.06 + 0.10 * vEnergy) * sin(uTime * 1.45 + vPhase * 12.566);
    vec3 col = mix(uBaseColor, uActiveColor, clamp(vEnergy * 0.85, 0.0, 1.0));
    float strength = mix(0.32, 1.0, vEnergy) * vWeight * shimmer;
    float alpha = clamp(uOpacity * strength, 0.0, 1.0);
    if (alpha < 0.008) discard;
    gl_FragColor = vec4(col * (1.0 + vEnergy * 0.26 * vWeight), alpha);
  }
`;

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

    let ex = -cy;
    let ey = cx;
    const eLen = Math.hypot(ex, ey) || 1;
    ex /= eLen;
    ey /= eLen;
    const nx = -cz * ey;
    const ny = cz * ex;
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
        const u = px * ex + py * ey;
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
 * Build ONE single-draw-call GPU `BufferGeometry` placing all 12 zodiac
 * constellation engravings cleanly in their 30-degree tropical sectors inside
 * the dark sanctuary band (`r = 2.98`, cleanly outside `r = 2.34` glyphs &
 * inside `r >= 3.55` outer stipple rings).
 */
export function buildZodiacCollarGeometry(normalizedSigns, anchorLonDeg = 0) {
  if (!Array.isArray(normalizedSigns) || normalizedSigns.length !== 12) return null;

  let segCount = 0;
  for (let si = 0; si < 12; si++) {
    for (const st of normalizedSigns[si] || []) {
      segCount += Math.max(0, st.vc - 1) + (st.closed && st.vc >= 3 ? 1 : 0);
    }
  }
  if (segCount === 0) return null;

  const vertCount = segCount * 2;
  const positions = new Float32Array(vertCount * 3);
  const weights = new Float32Array(vertCount);
  const signIndices = new Float32Array(vertCount);
  const phases = new Float32Array(vertCount);

  const collarR = CYLINDER_RADIUS + 0.98; // 2.98 world units (dark sanctuary band 2.48..3.48)
  const halfArtSize = 0.42;
  let vPtr = 0;

  const emitSeg = (x0, y0, z0, x1, y1, z1, weight, signIdx, ph0, ph1) => {
    const p3 = vPtr * 3;
    positions[p3] = x0;
    positions[p3 + 1] = y0;
    positions[p3 + 2] = z0;
    positions[p3 + 3] = x1;
    positions[p3 + 4] = y1;
    positions[p3 + 5] = z1;
    weights[vPtr] = weight;
    weights[vPtr + 1] = weight;
    signIndices[vPtr] = signIdx;
    signIndices[vPtr + 1] = signIdx;
    phases[vPtr] = ph0;
    phases[vPtr + 1] = ph1;
    vPtr += 2;
  };

  for (let si = 0; si < 12; si++) {
    const strokes = normalizedSigns[si] || [];
    const midLonDeg = si * 30 + 15;
    const phi = (midLonDeg - anchorLonDeg) * DEG2RAD;
    const sinP = Math.sin(phi);
    const cosP = Math.cos(phi);

    const ry = -sinP;
    const rz = cosP;
    const ty = -cosP;
    const tz = -sinP;
    const cy = collarR * ry;
    const cz = collarR * rz;

    for (let stIdx = 0; stIdx < strokes.length; stIdx++) {
      const st = strokes[stIdx];
      const weight = WEIGHT_BRIGHTNESS[st.weightClass] ?? 0.45;
      const uv = st.uv;
      const vc = st.vc;
      const basePh = si * 0.083 + stIdx * 0.017;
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
          weight,
          si,
          basePh + k / vc,
          basePh + (k + 1) / vc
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
          weight,
          si,
          basePh + 1.0,
          basePh
        );
      }
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geom.setAttribute("aWeight", new THREE.BufferAttribute(weights, 1));
  geom.setAttribute("aSignIdx", new THREE.BufferAttribute(signIndices, 1));
  geom.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
  geom.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), collarR + halfArtSize + 0.6);
  return geom;
}
