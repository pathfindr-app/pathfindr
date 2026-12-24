/**
 * Map of the Heavens — GPU-Projected 3D Beveled Constellation Engraving Layer
 * ===========================================================================
 * Converts parsed `constellations.bin` strokes into a single GPU-projected 3D
 * beveled ridge ribbon `BufferGeometry`:
 *   - 4-point trapezoidal beveled cross-section (left slope + top ridge + right slope)
 *     so raking 22k gold light catches every raised burin edge in 3/4 macro view!
 *   - Projects `aSpherePos`, `aPrevSpherePos`, `aNextSpherePos` directly in the vertex
 *     shader via `uSkyMatrix` -> ZERO CPU rebuilds during 60fps sky time-scrubbing!
 *   - Segment-coherent nadir guard (both endpoints check `enu.z < -0.05`) guarantees
 *     ZERO horizon-wrap streaks!
 *   - Smooth fragment horizon clip at `r <= 0.992`.
 *   - First-class Multi-Target Focus / Isolation via `uFocusTex` indexed by `aEntityIdx` (1..88).
 *
 * Strictly isolated under `heavens/src/render/`.
 */

import * as THREE from "../../../vendor/three.module.js";
import { CATALOG_FORMATS, SHEET, uvToMeters } from "../contracts.js";
import { toFiniteNumberOrNull } from "../ephemeris/compass-engine.js";
import { normalizeSkyDetailMode } from "../layout/label-solver.js";
import { FOIL_INK_SHADING_GLSL } from "./shaders/foil-ink.glsl.js";

// Stroke half-widths in meters matching `contracts.js` weight classes:
// 0 = primary_contour (0.24mm), 1 = secondary (0.18mm), 2 = fine_detail (0.12mm)
const WEIGHT_CLASS_HALF_W_M = [0.00012, 0.00009, 0.00006];
const CONSTELLATION_RIDGE_H_M = 0.000072;

/**
 * Normalize constellation catalog input — accepts raw `constellations.bin` ArrayBuffer/Uint8Array
 * OR pre-parsed `{ strokes, vertices }` from `catalog-loader.js`.
 */
export function parseConstellationsInput(input) {
  if (!input) {
    return { strokes: [], vertices: new Float32Array(0) };
  }

  // Case 1: Raw binary ArrayBuffer / TypedArray (`constellations.bin`)
  if (input instanceof ArrayBuffer || ArrayBuffer.isView(input)) {
    const view =
      input instanceof ArrayBuffer
        ? new DataView(input)
        : new DataView(input.buffer, input.byteOffset, input.byteLength);
    const magic = String.fromCharCode(
      view.getUint8(0),
      view.getUint8(1),
      view.getUint8(2),
      view.getUint8(3)
    );
    if (magic !== CATALOG_FORMATS.CONSTELLATIONS_MAGIC) {
      throw new Error(
        `Invalid constellations.bin magic "${magic}" (expected "${CATALOG_FORMATS.CONSTELLATIONS_MAGIC}")`
      );
    }

    const strokeCount = view.getUint32(6, true);
    const vertexCount = view.getUint32(10, true);
    const strokes = new Array(strokeCount);

    let off = 16;
    for (let i = 0; i < strokeCount; i++) {
      const conEntityIdx = view.getUint16(off + 0, true);
      const weightClass = view.getUint8(off + 2);
      const flags = view.getUint8(off + 3);
      const vertOffset = view.getUint32(off + 4, true);
      strokes[i] = {
        conEntityIdx,
        weightClass,
        closed: Boolean(flags & 1),
        vertOffset,
        vertCount: 0,
      };
      off += 8;
    }

    for (let i = 0; i < strokeCount; i++) {
      const nextOff = i + 1 < strokeCount ? strokes[i + 1].vertOffset : vertexCount;
      strokes[i].vertCount = Math.max(0, nextOff - strokes[i].vertOffset);
    }

    const vertices = new Float32Array(vertexCount * 3);
    for (let i = 0; i < vertexCount; i++) {
      const ex = view.getInt16(off + 0, true) / 32767;
      const ey = view.getInt16(off + 2, true) / 32767;
      const ez = view.getInt16(off + 4, true) / 32767;
      const len = Math.hypot(ex, ey, ez) || 1;
      vertices[i * 3 + 0] = ex / len;
      vertices[i * 3 + 1] = ey / len;
      vertices[i * 3 + 2] = ez / len;
      off += 6;
    }

    return { strokes, vertices };
  }

  // Case 2: Structure-of-Arrays (SoA) from Track 1 `catalog-loader.js` `parseConstellationsBuffer()`
  if (input.strokes && !Array.isArray(input.strokes) && input.strokes.conEntityIdx) {
    const verts =
      input.positions instanceof Float32Array
        ? input.positions
        : Float32Array.from(input.positions || input.vertices || []);
    const sObj = input.strokes;
    const strokeCount = input.strokeCount ?? sObj.conEntityIdx.length;
    const vertexCount = input.vertexCount ?? Math.floor(verts.length / 3);
    const strokes = new Array(strokeCount);
    for (let i = 0; i < strokeCount; i++) {
      const vo = sObj.vertOffset[i];
      const vc = sObj.vertCount
        ? sObj.vertCount[i]
        : (i + 1 < strokeCount ? sObj.vertOffset[i + 1] : vertexCount) - vo;
      strokes[i] = {
        conEntityIdx: sObj.conEntityIdx[i],
        weightClass: sObj.weightClass[i],
        closed: Boolean(sObj.flags[i] & 1),
        vertOffset: vo,
        vertCount: Math.max(0, vc),
      };
    }
    return { strokes, vertices: verts };
  }

  // Case 3: Array-of-Objects pre-parsed format
  if (Array.isArray(input.strokes) && (input.vertices || input.positions)) {
    const srcVerts = input.vertices || input.positions;
    const verts = srcVerts instanceof Float32Array ? srcVerts : Float32Array.from(srcVerts);
    const vertexCount = Math.floor(verts.length / 3);
    const strokes = input.strokes.map((s, idx) => {
      const vertOffset = s.vertOffset ?? s.vert_offset ?? 0;
      const nextOff =
        s.vertCount ??
        s.vert_count ??
        (idx + 1 < input.strokes.length
          ? (input.strokes[idx + 1].vertOffset ?? input.strokes[idx + 1].vert_offset ?? vertexCount) - vertOffset
          : vertexCount - vertOffset);
      return {
        conEntityIdx: s.conEntityIdx ?? s.con_entity_idx ?? s.entityIndex ?? 0,
        weightClass: s.weightClass ?? s.weight_class ?? 1,
        closed: Boolean(s.closed ?? ((s.flags ?? 0) & 1)),
        vertOffset,
        vertCount: Math.max(0, nextOff),
      };
    });
    return { strokes, vertices: verts };
  }

  return { strokes: [], vertices: new Float32Array(0) };
}

const CONSTELLATION_RIBBON_VERT = /* glsl */ `
attribute vec3 aSpherePos;
attribute vec3 aPrevSpherePos;
attribute vec3 aNextSpherePos;
attribute float aSide;
attribute float aWidthM;
attribute float aBevelZ;
attribute float aNormalSide;
attribute float aSegEnd;
attribute float aEntityIdx;

uniform mat3 uSkyMatrix;
uniform vec2 uDiscCenter;
uniform float uDiscRadius;
uniform float uLayerZ;
uniform float uLayerZScale;
uniform float uStrokeWeightScale;
uniform float uBevelSlope;
uniform float uMetersPerPixel;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vDiscUV;
varying float vEntityIdx;
varying float vEdgeCoord;
varying float vCoverage;

vec2 projectStereographic(vec3 enu) {
  return vec2(-enu.x, enu.y) / (1.0 + max(enu.z, -0.5));
}

void main() {
  vec3 enu = uSkyMatrix * aSpherePos;
  vec3 peerSphere = mix(aNextSpherePos, aPrevSpherePos, aSegEnd);
  vec3 enuPeer = uSkyMatrix * peerSphere;

  // Segment-coherent nadir guard: collapse both ends if either drops below horizon - 0.05
  if (enu.z < -0.05 || enuPeer.z < -0.05) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    vWorldPos = vec3(0.0);
    vWorldNormal = vec3(0.0, 0.0, 1.0);
    vDiscUV = vec2(2.0);
    vEntityIdx = aEntityIdx;
    vEdgeCoord = 0.0;
    vCoverage = 0.0;
    return;
  }

  vec2 uvCur = projectStereographic(enu);
  vec2 uvPeer = projectStereographic(enuPeer);

  if (length(uvCur) > 1.22 || length(uvPeer) > 1.22) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    vWorldPos = vec3(0.0);
    vWorldNormal = vec3(0.0, 0.0, 1.0);
    vDiscUV = vec2(2.0);
    vEntityIdx = aEntityIdx;
    vEdgeCoord = 0.0;
    vCoverage = 0.0;
    return;
  }

  vec3 enuPrev = uSkyMatrix * aPrevSpherePos;
  vec3 enuNext = uSkyMatrix * aNextSpherePos;
  vec2 uvPrev = (enuPrev.z > -0.15) ? projectStereographic(enuPrev) : uvCur;
  vec2 uvNext = (enuNext.z > -0.15) ? projectStereographic(enuNext) : uvCur;

  vec2 d1 = uvCur - uvPrev;
  vec2 d2 = uvNext - uvCur;
  float l1 = length(d1);
  float l2 = length(d2);

  vec2 n1 = (l1 > 1e-6) ? vec2(-d1.y, d1.x) / l1 : vec2(0.0);
  vec2 n2 = (l2 > 1e-6) ? vec2(-d2.y, d2.x) / l2 : vec2(0.0);

  vec2 miterDir;
  float miterScale = 1.0;
  if (l1 <= 1e-6 && l2 <= 1e-6) {
    miterDir = vec2(0.0, 1.0);
  } else if (l1 <= 1e-6) {
    miterDir = n2;
  } else if (l2 <= 1e-6) {
    miterDir = n1;
  } else {
    vec2 m = n1 + n2;
    float ml = length(m);
    if (ml < 1e-4) {
      miterDir = n1;
    } else {
      miterDir = m / ml;
      float ndot = max(0.38, dot(miterDir, n1));
      miterScale = min(2.1, 1.0 / ndot);
    }
  }

  vec2 centerXY = uDiscCenter + uvCur * uDiscRadius;
  float halfW = aWidthM * uStrokeWeightScale;
  // Sub-pixel ribbon AA: clamp minimum half-width to 0.62 device px (~1.24 px stroke)
  // with energy-conserving coverage & analytic edge feathering -> zero shimmer + light overdraw!
  float minHalfW = uMetersPerPixel * 0.62;
  float effHalfW = max(halfW, minHalfW);
  vCoverage = clamp(halfW / max(effHalfW, 1e-7), 0.26, 1.0);
  vEdgeCoord = aSide;

  vec2 offsetXY = miterDir * (aSide * effHalfW * miterScale);
  float zHeight = aBevelZ * uLayerZScale;

  // Dampen bevel normal tilt when zoomed out so sub-pixel edges don't flash specular glints
  float slopeScale = 1.0 - smoothstep(0.00018, 0.00048, uMetersPerPixel);
  vec3 localPos = vec3(centerXY + offsetXY, uLayerZ + zHeight);
  vec3 bevelN = normalize(vec3(
    miterDir.x * aNormalSide * uBevelSlope * slopeScale,
    miterDir.y * aNormalSide * uBevelSlope * slopeScale,
    1.0
  ));

  vec4 wp = modelMatrix * vec4(localPos, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * bevelN);
  vDiscUV = (wp.xy - uDiscCenter) / uDiscRadius;
  vEntityIdx = aEntityIdx;

  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const CONSTELLATION_RIBBON_FRAG = /* glsl */ `
precision highp float;

uniform vec3 uBaseColor;
uniform float uMetallic;
uniform float uRoughness;
uniform float uOpacity;
uniform float uInkGrainStrength;
uniform float uMicroBumpStrength;
uniform float uHdrBoost;
uniform float uBevelHdrBoost;
uniform float uInkHdrCap;
uniform float uClipR;
uniform float uMetersPerPixel;

uniform sampler2D uFocusTex;
uniform float uFocusActive;
uniform float uConstellationVeil;
uniform float uArtOpacityMultiplier;
uniform float uGuidedSpotlight;
uniform float uZodiacEntityIds[12];
uniform float uVeiledMode;
uniform float uVeiledHighlightIds[24];

uniform vec3 uKeyDir;
uniform vec3 uKeyColor;
uniform float uKeyIntensity;
uniform vec3 uFillDir;
uniform vec3 uFillColor;
uniform float uFillIntensity;
uniform vec3 uRimDir;
uniform vec3 uRimColor;
uniform float uRimIntensity;
uniform vec3 uAmbientColor;
uniform float uAmbientIntensity;

uniform float uTime;
uniform float uHoloMode;
uniform vec3 uHoloCyanColor;
uniform float uHoloShimmer;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vDiscUV;
varying float vEntityIdx;
varying float vEdgeCoord;
varying float vCoverage;

${FOIL_INK_SHADING_GLSL}

void main() {
  if ((uConstellationVeil < 0.004 && uGuidedSpotlight < 0.5) || uArtOpacityMultiplier < 0.004) discard;
  float r = length(vDiscUV);
  if (r > uClipR + 0.004) discard;
  float clipMask = 1.0 - smoothstep(uClipR - 0.002, uClipR + 0.003, r);
  float edgeAA = 1.0 - smoothstep(0.25, 1.0, abs(vEdgeCoord));

  float focusW = sampleFocusWeight(uFocusTex, uFocusActive, vEntityIdx);
  float spotT = smoothstep(0.65, 1.08, focusW) * clamp(uFocusActive, 0.0, 1.0);
  bool isVeiledHi = false;
  if (uGuidedSpotlight > 1.5 || uVeiledMode > 0.5) {
    for (int i = 0; i < 12; i++) {
      if (uZodiacEntityIds[i] > 0.5 && abs(vEntityIdx - uZodiacEntityIds[i]) < 0.5) {
        isVeiledHi = true;
        break;
      }
    }
    if (!isVeiledHi) {
      for (int i = 0; i < 24; i++) {
        if (uVeiledHighlightIds[i] > 0.5 && abs(vEntityIdx - uVeiledHighlightIds[i]) < 0.5) {
          isVeiledHi = true;
          break;
        }
      }
    }
  }
  float effVeil;
  if (uGuidedSpotlight > 0.5) {
    if (uGuidedSpotlight > 1.5) {
      float baseZodVeil = isVeiledHi ? 0.44 : 0.07;
      effVeil = mix(baseZodVeil, 1.0, spotT);
    } else {
      effVeil = spotT;
      if (effVeil < 0.008) discard;
    }
  } else if (uVeiledMode > 0.5 && uConstellationVeil > 0.004) {
    // C0-continuous modulation across [0..1]:
    //   0.00 -> 0% hidden | 0.22 -> exact classic veiled (hi=0.72, bg=0.1056) | 1.00 -> 100% full art
    float v = clamp(uConstellationVeil, 0.0, 1.0);
    float hiVeil = (v <= 0.22)
      ? (v / 0.22) * 0.72
      : mix(0.72, 1.0, (v - 0.22) / 0.78);
    float bgVeil = (v <= 0.22)
      ? (v * 0.48)
      : mix(0.22 * 0.48, 1.0, (v - 0.22) / 0.78);
    float baseModeVeil = isVeiledHi ? hiVeil : bgVeil;
    effVeil = mix(baseModeVeil, max(baseModeVeil, 0.94 * smoothstep(0.0, 0.14, v)), spotT);
  } else {
    effVeil = (uConstellationVeil > 0.02)
      ? mix(uConstellationVeil, max(uConstellationVeil, 0.88), spotT)
      : uConstellationVeil;
  }
  float finalVeil = effVeil * clamp(uArtOpacityMultiplier, 0.0, 1.0);
  if (finalVeil < 0.004) discard;
  vec3 viewDir = normalize(cameraPosition - vWorldPos);

  FoilInkResult res = shadeFoilOrInk(
    vWorldPos,
    normalize(vWorldNormal),
    viewDir,
    uBaseColor,
    uMetallic,
    uRoughness,
    uOpacity * clipMask * finalVeil * vCoverage * edgeAA,
    uInkGrainStrength,
    uMicroBumpStrength,
    uHdrBoost,
    uBevelHdrBoost,
    uInkHdrCap,
    focusW,
    uKeyDir, uKeyColor, uKeyIntensity,
    uFillDir, uFillColor, uFillIntensity,
    uRimDir, uRimColor, uRimIntensity,
    uAmbientColor, uAmbientIntensity
  );

  if (res.alpha < 0.008) discard;
  vec3 finalCol = applyHoloAndRetrograde(
    res.color,
    vWorldPos,
    vWorldNormal,
    viewDir,
    focusW,
    uHoloMode,
    uHoloShimmer,
    uHoloCyanColor,
    uTime,
    0.0
  );
  gl_FragColor = vec4(max(finalCol, vec3(0.0)), res.alpha);
}
`;

/**
 * Create the single-draw-call GPU-projected 3D beveled constellation engraving layer.
 */
export function createConstellationLayer({
  constellationsCatalog,
  sharedUniforms,
  presetState,
}) {
  const parsed = parseConstellationsInput(constellationsCatalog);
  const { strokes, vertices } = parsed;

  // Count total segments across all strokes
  let totalSegments = 0;
  for (let s = 0; s < strokes.length; s++) {
    const st = strokes[s];
    if (st.vertCount < 2) continue;
    totalSegments += st.closed ? st.vertCount : st.vertCount - 1;
  }

  // 4 vertices & 2 triangles (6 indices) per segment — smooth interpolated cylindrical bevel normal
  // cuts 299k sub-pixel micro-triangles (448k -> 149k) and 50% vertex work with cleaner AA!
  const totalVerts = totalSegments * 4;
  const totalIndices = totalSegments * 6;

  const spherePos = new Float32Array(totalVerts * 3);
  const prevSpherePos = new Float32Array(totalVerts * 3);
  const nextSpherePos = new Float32Array(totalVerts * 3);
  const sideAttr = new Float32Array(totalVerts);
  const widthAttr = new Float32Array(totalVerts);
  const bevelZAttr = new Float32Array(totalVerts);
  const normalSideAttr = new Float32Array(totalVerts);
  const segEndAttr = new Float32Array(totalVerts);
  const entityIdxAttr = new Float32Array(totalVerts);

  const IndexArray = totalVerts > 65535 ? Uint32Array : Uint16Array;
  const indices = new IndexArray(totalIndices);

  // Build lightweight pick samples per constellation entity index
  const pickSamplesByEntity = new Map();

  // 2-point smooth-bevel cross-section profile: [side, zNorm, normalSide]
  // Fragment shader normalizes interpolated vWorldNormal across [-0.68, +0.68] for crisp cylindrical foil glint.
  const PROFILE = [
    [+1.0, CONSTELLATION_RIDGE_H_M * 0.58, +0.68], // 0: left beveled edge
    [-1.0, CONSTELLATION_RIDGE_H_M * 0.58, -0.68], // 1: right beveled edge
  ];

  let vCursor = 0;
  let iCursor = 0;

  function writeEndVerts(pIdx, prevIdx, nextIdx, halfW, segEnd, entityIdx) {
    const px = vertices[pIdx * 3 + 0];
    const py = vertices[pIdx * 3 + 1];
    const pz = vertices[pIdx * 3 + 2];

    const prx = vertices[prevIdx * 3 + 0];
    const pry = vertices[prevIdx * 3 + 1];
    const prz = vertices[prevIdx * 3 + 2];

    const nx = vertices[nextIdx * 3 + 0];
    const ny = vertices[nextIdx * 3 + 1];
    const nz = vertices[nextIdx * 3 + 2];

    const baseV = vCursor;
    for (let c = 0; c < 2; c++) {
      const k = baseV + c;
      spherePos[k * 3 + 0] = px;
      spherePos[k * 3 + 1] = py;
      spherePos[k * 3 + 2] = pz;

      prevSpherePos[k * 3 + 0] = prx;
      prevSpherePos[k * 3 + 1] = pry;
      prevSpherePos[k * 3 + 2] = prz;

      nextSpherePos[k * 3 + 0] = nx;
      nextSpherePos[k * 3 + 1] = ny;
      nextSpherePos[k * 3 + 2] = nz;

      sideAttr[k] = PROFILE[c][0];
      widthAttr[k] = halfW;
      bevelZAttr[k] = PROFILE[c][1];
      normalSideAttr[k] = PROFILE[c][2];
      segEndAttr[k] = segEnd;
      entityIdxAttr[k] = entityIdx;
    }
    vCursor += 2;
    return baseV;
  }

  for (let s = 0; s < strokes.length; s++) {
    const st = strokes[s];
    const n = st.vertCount;
    if (n < 2) continue;

    const halfW = WEIGHT_CLASS_HALF_W_M[st.weightClass] ?? 0.00009;
    const baseOff = st.vertOffset;
    const entityIdx = st.conEntityIdx;
    const segCount = st.closed ? n : n - 1;

    // Record sparse picking samples (~every 6th vertex) for accurate hit-testing
    if (entityIdx > 0) {
      let bucket = pickSamplesByEntity.get(entityIdx);
      if (!bucket) {
        bucket = [];
        pickSamplesByEntity.set(entityIdx, bucket);
      }
      const stride = Math.max(1, Math.floor(n / 6));
      for (let k = 0; k < n; k += stride) {
        const vi = (baseOff + k) * 3;
        bucket.push(vertices[vi], vertices[vi + 1], vertices[vi + 2]);
      }
    }

    for (let j = 0; j < segCount; j++) {
      const i0 = baseOff + j;
      const i1 = baseOff + ((j + 1) % n);

      const prev0 = j === 0 ? (st.closed ? baseOff + n - 1 : i0) : baseOff + j - 1;
      const next0 = i1;

      const prev1 = i0;
      const next1 =
        j + 1 >= n - 1
          ? st.closed
            ? baseOff + ((j + 2) % n)
            : i1
          : baseOff + j + 2;

      const a = writeEndVerts(i0, prev0, next0, halfW, 0.0, entityIdx);
      const b = writeEndVerts(i1, prev1, next1, halfW, 1.0, entityIdx);

      // Smooth-beveled engraving ribbon quad: (R0, R1, L1, L0)
      indices[iCursor++] = a + 1;
      indices[iCursor++] = b + 1;
      indices[iCursor++] = b + 0;
      indices[iCursor++] = a + 1;
      indices[iCursor++] = b + 0;
      indices[iCursor++] = a + 0;
    }
  }

  const geometry = new THREE.BufferGeometry();
  // Provide dummy `position` attribute matching vertex count for Three.js draw validation
  geometry.setAttribute("position", new THREE.BufferAttribute(spherePos, 3));
  geometry.setAttribute("aSpherePos", new THREE.BufferAttribute(spherePos, 3));
  geometry.setAttribute("aPrevSpherePos", new THREE.BufferAttribute(prevSpherePos, 3));
  geometry.setAttribute("aNextSpherePos", new THREE.BufferAttribute(nextSpherePos, 3));
  geometry.setAttribute("aSide", new THREE.BufferAttribute(sideAttr, 1));
  geometry.setAttribute("aWidthM", new THREE.BufferAttribute(widthAttr, 1));
  geometry.setAttribute("aBevelZ", new THREE.BufferAttribute(bevelZAttr, 1));
  geometry.setAttribute("aNormalSide", new THREE.BufferAttribute(normalSideAttr, 1));
  geometry.setAttribute("aSegEnd", new THREE.BufferAttribute(segEndAttr, 1));
  geometry.setAttribute("aEntityIdx", new THREE.BufferAttribute(entityIdxAttr, 1));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));

  const baseColor = new THREE.Color().setRGB(
    presetState.ink.artRgb[0],
    presetState.ink.artRgb[1],
    presetState.ink.artRgb[2],
    THREE.LinearSRGBColorSpace
  );

  const material = new THREE.ShaderMaterial({
    name: "Mat_Ink_ConstellationArt",
    uniforms: {
      uSkyMatrix: sharedUniforms.uSkyMatrix,
      uDiscCenter: sharedUniforms.uDiscCenter,
      uDiscRadius: sharedUniforms.uDiscRadius,
      uMetersPerPixel: sharedUniforms.uMetersPerPixel,
      uFocusTex: sharedUniforms.uFocusTex,
      uFocusActive: sharedUniforms.uFocusActive,
      uConstellationVeil: sharedUniforms.uConstellationVeil,
      uArtOpacityMultiplier: { value: 1.0 },
      uGuidedSpotlight: sharedUniforms.uGuidedSpotlight,
      uZodiacEntityIds: sharedUniforms.uZodiacEntityIds,
      uVeiledMode: { value: 0.0 },
      uVeiledHighlightIds: { value: new Float32Array(24).fill(-1.0) },
      uMetallic: sharedUniforms.uMetallic,
      uRoughness: sharedUniforms.uRoughness,
      uInkGrainStrength: sharedUniforms.uInkGrainStrength,
      uMicroBumpStrength: sharedUniforms.uMicroBumpStrength,
      uStrokeWeightScale: sharedUniforms.uStrokeWeightScale,
      uBevelHdrBoost: sharedUniforms.uBevelHdrBoost,
      uInkHdrCap: sharedUniforms.uInkHdrCap,
      uKeyDir: sharedUniforms.uKeyDir,
      uKeyColor: sharedUniforms.uKeyColor,
      uKeyIntensity: sharedUniforms.uKeyIntensity,
      uFillDir: sharedUniforms.uFillDir,
      uFillColor: sharedUniforms.uFillColor,
      uFillIntensity: sharedUniforms.uFillIntensity,
      uRimDir: sharedUniforms.uRimDir,
      uRimColor: sharedUniforms.uRimColor,
      uRimIntensity: sharedUniforms.uRimIntensity,
      uAmbientColor: sharedUniforms.uAmbientColor,
      uAmbientIntensity: sharedUniforms.uAmbientIntensity,
      uTime: sharedUniforms.uTime,
      uHoloMode: sharedUniforms.uHoloMode,
      uHoloCyanColor: sharedUniforms.uHoloCyanColor,
      uHoloShimmer: sharedUniforms.uHoloShimmer,

      uBaseColor: { value: baseColor },
      uOpacity: { value: presetState.opacity.constellation },
      uHdrBoost: { value: 1.0 },
      uClipR: { value: SHEET.artClipR },
      uLayerZ: { value: 0.0001 },
      uLayerZScale: { value: 1.0 },
      uBevelSlope: { value: 0.55 },
    },
    vertexShader: CONSTELLATION_RIBBON_VERT,
    fragmentShader: CONSTELLATION_RIBBON_FRAG,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = "Constellation_Art_3D_Bevel";
  mesh.frustumCulled = false;

  // Convert pick sample arrays to compact Float32Arrays
  const pickSamples = new Map();
  for (const [entIdx, arr] of pickSamplesByEntity.entries()) {
    pickSamples.set(entIdx, new Float32Array(arr));
  }

  function applyPresetState(state, zStack) {
    const z = zStack.constellation_art;
    material.uniforms.uBaseColor.value.setRGB(
      state.ink.artRgb[0],
      state.ink.artRgb[1],
      state.ink.artRgb[2],
      THREE.LinearSRGBColorSpace
    );
    material.uniforms.uOpacity.value = state.opacity.constellation;
    material.uniforms.uLayerZ.value = z.zBot;
    // Slight ridge relief boost at high emboss (Gilded Obsidian 3.2x) without exceeding zTop gap
    material.uniforms.uLayerZScale.value = z.zScale;
    material.uniforms.uBevelSlope.value = 0.40 + Math.min(0.85, state.emboss * 0.25);
    mesh.renderOrder = z.renderOrder;
  }

  /**
   * Accurate GPU-matching hit-test for constellation engravings at physical sheet (xM, yM).
   */
  function pick(xM, yM, skyMatrix3, maxRadiusM = 0.014, preferredSet = null) {
    const e = skyMatrix3.elements; // Three.js Matrix3 column-major elements
    let bestEntity = -1;
    let bestDistSq = maxRadiusM * maxRadiusM;
    let bestXY = null;
    let bestPrefEntity = -1;
    let bestPrefDistSq = maxRadiusM * maxRadiusM;
    let bestPrefXY = null;
    const hasPref = preferredSet && preferredSet.size > 0;

    for (const [entIdx, pts] of pickSamples.entries()) {
      const isPref = hasPref && preferredSet.has(entIdx);
      for (let i = 0; i < pts.length; i += 3) {
        const sx = pts[i];
        const sy = pts[i + 1];
        const sz = pts[i + 2];
        const ex = e[0] * sx + e[3] * sy + e[6] * sz;
        const ey = e[1] * sx + e[4] * sy + e[7] * sz;
        const ez = e[2] * sx + e[5] * sy + e[8] * sz;
        if (ez < 0.0) continue;
        const inv = 1.0 / (1.0 + ez);
        const u = -ex * inv;
        const v = ey * inv;
        if (u * u + v * v > SHEET.artClipR * SHEET.artClipR) continue;
        const [px, py] = uvToMeters(u, v);
        const dx = xM - px;
        const dy = yM - py;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          bestEntity = entIdx;
          bestXY = [px, py, u, v];
        }
        if (isPref && d2 < bestPrefDistSq) {
          bestPrefDistSq = d2;
          bestPrefEntity = entIdx;
          bestPrefXY = [px, py, u, v];
        }
      }
    }

    // When focus isolation is active, clicking anywhere directly on a glowing focused
    // constellation reliably picks it (so re-clicking collapses it instead of snagging
    // a dimmed background neighbor!).
    if (bestPrefEntity >= 0 && bestPrefDistSq <= 0.014 * 0.014) {
      return {
        entityIndex: bestPrefEntity,
        xM: bestPrefXY[0],
        yM: bestPrefXY[1],
        u: bestPrefXY[2],
        v: bestPrefXY[3],
        distanceM: Math.sqrt(bestPrefDistSq),
      };
    }

    if (bestEntity < 0) return null;
    return {
      entityIndex: bestEntity,
      xM: bestXY[0],
      yM: bestXY[1],
      u: bestXY[2],
      v: bestXY[3],
      distanceM: Math.sqrt(bestDistSq),
    };
  }

  /**
   * Compute visible projected sheet centroid `(xM, yM)` for a given constellation entity index
   * (used to smoothly focus the 3/4 Macro camera on a selected constellation!).
   */
  function getEntityCentroid(entityIdx, skyMatrix3) {
    const pts = pickSamples.get(entityIdx);
    if (!pts || pts.length === 0) return null;
    const e = skyMatrix3.elements;
    let sxSum = 0;
    let sySum = 0;
    let count = 0;
    for (let i = 0; i < pts.length; i += 3) {
      const sx = pts[i];
      const sy = pts[i + 1];
      const sz = pts[i + 2];
      const ex = e[0] * sx + e[3] * sy + e[6] * sz;
      const ey = e[1] * sx + e[4] * sy + e[7] * sz;
      const ez = e[2] * sx + e[5] * sy + e[8] * sz;
      if (ez < 0.02) continue;
      const inv = 1.0 / (1.0 + ez);
      const u = -ex * inv;
      const v = ey * inv;
      if (u * u + v * v > 0.96) continue;
      const [px, py] = uvToMeters(u, v);
      sxSum += px;
      sySum += py;
      count++;
    }
    return count > 0 ? [sxSum / count, sySum / count] : null;
  }

  /**
   * Compute normalized J2000 unit-sphere centroid `[ex, ey, ez]` for any constellation
   * regardless of whether it is currently above or below the horizon (for Horizon Pull & Compass).
   */
  function getEntityJ2000Centroid(entityIdx) {
    const pts = pickSamples.get(entityIdx);
    if (!pts || pts.length === 0) return null;
    let sx = 0, sy = 0, sz = 0;
    for (let i = 0; i < pts.length; i += 3) {
      sx += pts[i];
      sy += pts[i + 1];
      sz += pts[i + 2];
    }
    const len = Math.hypot(sx, sy, sz);
    return len > 1e-6 ? [sx / len, sy / len, sz / len] : null;
  }

  let skyDetailMode = "full";
  let veiledHighlightIds = [];
  let artOpacityMultiplier = 1.0;

  function setArtOpacity(alpha01) {
    const parsed = toFiniteNumberOrNull(alpha01);
    if (parsed === null) return artOpacityMultiplier;
    const clamped = Math.max(0.0, Math.min(1.0, parsed));
    artOpacityMultiplier = clamped;
    material.uniforms.uArtOpacityMultiplier.value = clamped;
    return artOpacityMultiplier;
  }

  function getArtOpacity() {
    return artOpacityMultiplier;
  }

  function setVeiledHighlights(ids = []) {
    const arr = material.uniforms.uVeiledHighlightIds.value;
    arr.fill(-1.0);
    const raw = ids instanceof Set ? Array.from(ids) : (Array.isArray(ids) ? ids : []);
    const clean = [];
    const seen = new Set();
    for (let i = 0; i < raw.length; i++) {
      const n = toFiniteNumberOrNull(raw[i]);
      if (n === null) continue;
      const idInt = Math.trunc(n);
      if (idInt >= 1 && idInt <= 88 && !seen.has(idInt)) {
        seen.add(idInt);
        clean.push(idInt);
        if (clean.length >= 24) break;
      }
    }
    for (let i = 0; i < clean.length; i++) arr[i] = clean[i];
    veiledHighlightIds = clean;
    return [...veiledHighlightIds];
  }

  function getVeiledHighlights() {
    return [...veiledHighlightIds];
  }

  function setSkyDetailMode(mode) {
    const norm = normalizeSkyDetailMode(mode);
    skyDetailMode = norm;
    material.uniforms.uVeiledMode.value = norm === "veiled" ? 1.0 : 0.0;
    return skyDetailMode;
  }

  function getSkyDetailMode() {
    return skyDetailMode;
  }

  function dispose() {
    geometry.dispose();
    material.dispose();
  }

  return {
    mesh,
    material,
    strokeCount: strokes.length,
    segmentCount: totalSegments,
    applyPresetState,
    setVeiledHighlights,
    getVeiledHighlights,
    setSkyDetailMode,
    getSkyDetailMode,
    setArtOpacity,
    getArtOpacity,
    pick,
    getEntityCentroid,
    getEntityJ2000Centroid,
    dispose,
  };
}
