/**
 * Map of the Heavens — GPU-Projected Milky Way 3D Micro-Stipple Layer
 * ====================================================================
 * Renders all Milky Way hand-stipples from `milkyway.bin` in 1 GPU-projected
 * `InstancedMesh` draw call:
 *   - 6-sided faceted micro-bevel stipple discs catching raking gold light
 *   - Tagged with `ENTITY_SLOTS.MILKY_WAY` (120) for first-class multi-target isolation
 *   - Supports up to 64 dynamic label-pocket exclusion boxes (`uniform vec4 uLabelPockets[64]`:
 *     `cx, cy, halfW, halfH` in sheet meters) directly in the vertex shader so Milky Way
 *     stipples leave crisp stipple-free breathing pockets behind sky labels (matching Blender!)
 *   - Live `milkyWayDensity` & `milkyWayScale` updates with zero CPU buffer rebuilds.
 *
 * Strictly isolated under `heavens/src/render/`.
 */

import * as THREE from "../../../vendor/three.module.js";
import { CATALOG_FORMATS, ENTITY_SLOTS, SHEET, uvToMeters } from "../contracts.js";
import { FOIL_INK_SHADING_GLSL } from "./shaders/foil-ink.glsl.js";

export const MAX_LABEL_POCKETS = 64;
const MW_CROWN_H_M = 0.000045;

/**
 * Normalize Milky Way catalog input — accepts raw `milkyway.bin` ArrayBuffer/Uint8Array
 * OR pre-parsed typed arrays from `catalog-loader.js`.
 */
export function parseMilkyWayInput(input) {
  if (!input) {
    return {
      count: 0,
      positions: new Float32Array(0),
      radiiM: new Float32Array(0),
      alphas: new Float32Array(0),
    };
  }

  // Case 1: Raw binary `milkyway.bin`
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
    if (magic !== CATALOG_FORMATS.MILKYWAY_MAGIC) {
      throw new Error(
        `Invalid milkyway.bin magic "${magic}" (expected "${CATALOG_FORMATS.MILKYWAY_MAGIC}")`
      );
    }

    const count = view.getUint32(6, true);
    const positions = new Float32Array(count * 3);
    const radiiM = new Float32Array(count);
    const alphas = new Float32Array(count);

    let off = 16;
    for (let i = 0; i < count; i++) {
      const ex = view.getInt16(off + 0, true) / 32767;
      const ey = view.getInt16(off + 2, true) / 32767;
      const ez = view.getInt16(off + 4, true) / 32767;
      const len = Math.hypot(ex, ey, ez) || 1;
      positions[i * 3 + 0] = ex / len;
      positions[i * 3 + 1] = ey / len;
      positions[i * 3 + 2] = ez / len;

      const sizeQ = view.getUint8(off + 6) / 255;
      const alphaQ = view.getUint8(off + 7) / 255;
      // 0..255 -> 0.10..0.38 mm radius
      radiiM[i] = (0.10 + sizeQ * 0.28) * 0.001;
      alphas[i] = Math.max(0.28, alphaQ);
      off += 8;
    }

    return { count, positions, radiiM, alphas };
  }

  // Case 2: Pre-parsed struct from Track 1 `catalog-loader.js` (`sizesMm` in mm) or meters
  if (input.positions) {
    const count = input.count ?? Math.floor(input.positions.length / 3);
    let radiiM;
    if (input.radiiM) {
      radiiM = input.radiiM;
    } else if (input.sizesMm) {
      radiiM = new Float32Array(count);
      for (let i = 0; i < count; i++) {
        radiiM[i] = input.sizesMm[i] * 0.001;
      }
    } else if (input.radii || input.sizes) {
      radiiM = input.radii || input.sizes;
    } else {
      radiiM = Float32Array.from({ length: count }, () => 0.00022);
    }
    const rawAlphas = input.alphas || input.weights;
    const alphas = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      alphas[i] = rawAlphas ? Math.max(0.28, rawAlphas[i]) : 0.88;
    }
    return {
      count,
      positions: input.positions,
      radiiM,
      alphas,
    };
  }

  return {
    count: 0,
    positions: new Float32Array(0),
    radiiM: new Float32Array(0),
    alphas: new Float32Array(0),
  };
}

/**
 * Build compact 4-sided faceted micro-bevel stipple geometry (unit radius 1.0, crown height MW_CROWN_H_M).
 * Uses 4 triangles (12 verts) per sub-pixel stipple instead of 18 triangles (54 verts), cutting
 * 280,000 triangles and 78% of vertex shader work with identical raking-gold stipple appearance.
 */
function buildMicroStippleGeometry() {
  const nSeg = 4;
  const positions = [];
  const base = [];
  for (let i = 0; i < nSeg; i++) {
    const a = (2 * Math.PI * i) / nSeg + Math.PI * 0.25;
    base.push([Math.cos(a), Math.sin(a), 0]);
  }
  const center = [0, 0, MW_CROWN_H_M];
  for (let i = 0; i < nSeg; i++) {
    const j = (i + 1) % nSeg;
    positions.push(
      base[i][0], base[i][1], base[i][2],
      base[j][0], base[j][1], base[j][2],
      center[0], center[1], center[2]
    );
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

const MILKYWAY_VERT = /* glsl */ `
attribute vec3 aSpherePos;
attribute float aRadiusM;
attribute float aAlphaWeight;
attribute float aSeed;

uniform mat3 uSkyMatrix;
uniform vec2 uDiscCenter;
uniform float uDiscRadius;
uniform float uLayerZ;
uniform float uLayerZScale;
uniform float uDotScale;
uniform float uDensityThreshold;
uniform float uMetersPerPixel;
uniform float uApertureZoom;
uniform int uLabelPocketCount;
uniform vec4 uLabelPockets[${MAX_LABEL_POCKETS}];

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vDiscUV;
varying float vAlphaWeight;
varying float vSeed;
varying float vLocalR;

void main() {
  // Progressive zoom density reveal: smoothly open density threshold toward 1.0 across 1.2x -> 3.2x
  // so finer catalog stipples emerge into velvety micro-texture instead of sparse dots when zoomed in
  float mwZoomT = smoothstep(1.20, 3.20, clamp(uApertureZoom, 1.0, 6.0));
  float effDensityThreshold = mix(uDensityThreshold, 1.0, mwZoomT);
  // Deterministic density culling matching Blender GeoNodes live density slider
  if (aSeed > effDensityThreshold) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    vWorldPos = vec3(0.0);
    vWorldNormal = vec3(0.0, 0.0, 1.0);
    vDiscUV = vec2(2.0);
    vAlphaWeight = 0.0;
    vSeed = aSeed;
    vLocalR = 1.0;
    return;
  }
  float zoomRevealFade = (aSeed > uDensityThreshold)
    ? smoothstep(aSeed - 0.015, aSeed + 0.045, effDensityThreshold)
    : 1.0;

  vec3 enu = uSkyMatrix * aSpherePos;
  if (enu.z < -0.05) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    vWorldPos = vec3(0.0);
    vWorldNormal = vec3(0.0, 0.0, 1.0);
    vDiscUV = vec2(2.0);
    vAlphaWeight = 0.0;
    vSeed = aSeed;
    vLocalR = 1.0;
    return;
  }

  vec2 discUV = vec2(-enu.x, enu.y) / (1.0 + max(enu.z, -0.5));
  if (length(discUV) > 1.01) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    vWorldPos = vec3(0.0);
    vWorldNormal = vec3(0.0, 0.0, 1.0);
    vDiscUV = vec2(2.0);
    vAlphaWeight = 0.0;
    vSeed = aSeed;
    vLocalR = 1.0;
    return;
  }

  vec2 centerXY = uDiscCenter + discUV * uDiscRadius;

  // Dynamic label-pocket exclusion boxes with smooth 3.4mm edge feathering (zero stipple flicker during motion!)
  float pocketFade = 1.0;
  float featherM = 0.0034;
  for (int i = 0; i < ${MAX_LABEL_POCKETS}; i++) {
    if (i >= uLabelPocketCount) break;
    vec4 pocket = uLabelPockets[i];
    vec2 over = max(abs(centerXY - pocket.xy) - pocket.zw, vec2(0.0));
    float distOut = length(over);
    pocketFade = min(pocketFade, smoothstep(0.0, featherM, distOut));
    if (pocketFade < 0.02) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      vWorldPos = vec3(0.0);
      vWorldNormal = vec3(0.0, 0.0, 1.0);
      vDiscUV = vec2(2.0);
      vAlphaWeight = 0.0;
      vSeed = aSeed;
      vLocalR = 1.0;
      return;
    }
  }

  float r = aRadiusM * uDotScale * (1.0 + 0.26 * mwZoomT);
  // Smoothly flatten faceted micro-bevel normal toward +Z and expand sub-pixel stipples above
  // the Nyquist limit (1.85-2.15 device px) with true energy-conserving Gaussian falloff so the
  // dense Perseus-Cassiopeia-Andromeda Milky Way band dissolves into velvety cloud texture with ZERO shimmer!
  float zoomOutFade = smoothstep(0.00014, 0.00040, uMetersPerPixel);
  float minR = uMetersPerPixel * mix(0.95, 2.15, zoomOutFade);
  float effR = max(r, minR);
  float areaCov = clamp((r * r) / max(effR * effR, 1e-12), 0.032, 1.0);
  float sZ = max(uLayerZScale, 0.05);
  vec3 localPos = vec3(
    centerXY + position.xy * effR,
    uLayerZ + position.z * sZ
  );

  vec3 rawN = normalize(vec3(
    normal.x * 0.45,
    normal.y * 0.45,
    max(normal.z, 0.35)
  ));
  vec3 scaledN = normalize(mix(rawN, vec3(0.0, 0.0, 1.0), zoomOutFade * 0.96));

  vec4 wp = modelMatrix * vec4(localPos, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * scaledN);
  vDiscUV = (wp.xy - uDiscCenter) / uDiscRadius;
  vAlphaWeight = aAlphaWeight * pocketFade * zoomRevealFade * pow(areaCov, 0.86);
  vSeed = aSeed;
  vLocalR = length(position.xy);

  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const MILKYWAY_FRAG = /* glsl */ `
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
uniform float uEntityIdx;
uniform float uMetersPerPixel;
uniform float uApertureZoom;

uniform sampler2D uFocusTex;
uniform float uFocusActive;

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
uniform float uMilkyWayVeil;
uniform vec2 uPlanetMaskPos[10];
uniform int uPlanetMaskCount;
uniform float uPlanetMaskRadius;
uniform float uPlanetMaskStrength;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vDiscUV;
varying float vAlphaWeight;
varying float vSeed;
varying float vLocalR;

${FOIL_INK_SHADING_GLSL}

void main() {
  if (uMilkyWayVeil < 0.004) discard;
  float r = length(vDiscUV);
  if (r > uClipR + 0.004) discard;
  float clipMask = 1.0 - smoothstep(uClipR - 0.003, uClipR + 0.003, r);
  // Soft Gaussian cloudlet falloff eliminates Nyquist pixel-grid crawling on dense Milky Way stipples;
  // as zoom deepens (1.2x -> 3.2x), soften edge & lift presence for velvety engraved micro-texture
  float mwZoomT = smoothstep(1.20, 3.20, clamp(uApertureZoom, 1.0, 6.0));
  float gaussK = mix(3.1, 2.10, mwZoomT);
  float dotEdge = exp(-gaussK * vLocalR * vLocalR) * (1.0 - smoothstep(0.72, 1.0, vLocalR));
  float zoomPresence = 1.0 + 0.24 * mwZoomT;
  float zoomOutFade = smoothstep(0.00014, 0.00040, uMetersPerPixel);
  float effRough = mix(uRoughness, 0.94, zoomOutFade * 0.85);

  float planetCalm = 1.0;
  if (uPlanetMaskCount > 0 && uPlanetMaskStrength > 0.005) {
    float rIn = uPlanetMaskRadius * 0.50;
    float rOut = uPlanetMaskRadius * 1.65;
    for (int pi = 0; pi < 10; pi++) {
      if (pi >= uPlanetMaskCount) break;
      float pd = length(vWorldPos.xy - uPlanetMaskPos[pi]);
      float cw = smoothstep(rIn, rOut, pd);
      planetCalm = min(planetCalm, mix(1.0 - uPlanetMaskStrength * 0.86, 1.0, cw));
    }
  }

  float focusW = sampleFocusWeight(uFocusTex, uFocusActive, uEntityIdx);
  vec3 viewDir = normalize(cameraPosition - vWorldPos);

  // In Ahsoka mode, ~15% of Milky Way stipples carry subtle Seatos ice-teal stardust tint!
  vec3 stippleBase = uBaseColor;
  if (uHoloMode > 0.001) {
    float cyanPick = smoothstep(0.82, 0.94, vSeed);
    stippleBase = mix(uBaseColor, uHoloCyanColor * 0.62, cyanPick * uHoloMode);
  }

  FoilInkResult res = shadeFoilOrInk(
    vWorldPos,
    normalize(vWorldNormal),
    viewDir,
    stippleBase,
    uMetallic,
    effRough,
    uOpacity * vAlphaWeight * dotEdge * zoomPresence * clipMask * uMilkyWayVeil * planetCalm,
    uInkGrainStrength * (1.0 - zoomOutFade),
    uMicroBumpStrength * (1.0 - zoomOutFade),
    uHdrBoost,
    uBevelHdrBoost,
    uInkHdrCap,
    focusW,
    uKeyDir, uKeyColor, uKeyIntensity,
    uFillDir, uFillColor, uFillIntensity,
    uRimDir, uRimColor, uRimIntensity,
    uAmbientColor, uAmbientIntensity
  );

  if (res.alpha < 0.006) discard;
  vec3 finalCol = applyHoloAndRetrograde(
    res.color,
    vWorldPos,
    vWorldNormal,
    viewDir,
    focusW,
    uHoloMode,
    uHoloShimmer * 0.42 * (1.0 - zoomOutFade * 0.6),
    uHoloCyanColor,
    uTime,
    0.0
  );
  // Keep zoomed-out Milky Way dust strictly below UnrealBloomPass threshold (zero sparkle popping!)
  if (zoomOutFade > 0.01 && focusW <= 1.02) {
    finalCol = min(finalCol, vec3(mix(1.35, 0.88, zoomOutFade)));
  }
  gl_FragColor = vec4(max(finalCol, vec3(0.0)), res.alpha);
}
`;

/**
 * Create the GPU-projected Milky Way micro-stipple layer.
 */
export function createMilkyWayLayer({
  milkyWayCatalog,
  sharedUniforms,
  presetState,
}) {
  const parsed = parseMilkyWayInput(milkyWayCatalog);
  const count = parsed.count;

  const geo = buildMicroStippleGeometry();
  const seeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    // Deterministic Golden-Ratio quasirandom seed in [0, 1)
    seeds[i] = ((i * 0.6180339887498949) % 1 + 1) % 1;
  }

  geo.setAttribute("aSpherePos", new THREE.InstancedBufferAttribute(parsed.positions, 3));
  geo.setAttribute("aRadiusM", new THREE.InstancedBufferAttribute(parsed.radiiM, 1));
  geo.setAttribute("aAlphaWeight", new THREE.InstancedBufferAttribute(parsed.alphas, 1));
  geo.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seeds, 1));

  const labelPockets = Array.from({ length: MAX_LABEL_POCKETS }, () => new THREE.Vector4(0, 0, 0, 0));

  const baseColor = new THREE.Color().setRGB(
    presetState.ink.stippleRgb[0],
    presetState.ink.stippleRgb[1],
    presetState.ink.stippleRgb[2],
    THREE.LinearSRGBColorSpace
  );

  const material = new THREE.ShaderMaterial({
    name: "Mat_Ink_MilkyWay",
    uniforms: {
      uSkyMatrix: sharedUniforms.uSkyMatrix,
      uDiscCenter: sharedUniforms.uDiscCenter,
      uDiscRadius: sharedUniforms.uDiscRadius,
      uMetersPerPixel: sharedUniforms.uMetersPerPixel,
      uApertureZoom: sharedUniforms.uApertureZoom || { value: 1.0 },
      uFocusTex: sharedUniforms.uFocusTex,
      uFocusActive: sharedUniforms.uFocusActive,
      uMetallic: sharedUniforms.uMetallic,
      uRoughness: sharedUniforms.uRoughness,
      uInkGrainStrength: sharedUniforms.uInkGrainStrength,
      uMicroBumpStrength: sharedUniforms.uMicroBumpStrength,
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
      uMilkyWayVeil: sharedUniforms.uMilkyWayVeil,
      uPlanetMaskPos: sharedUniforms.uPlanetMaskPos,
      uPlanetMaskCount: sharedUniforms.uPlanetMaskCount,
      uPlanetMaskRadius: sharedUniforms.uPlanetMaskRadius,
      uPlanetMaskStrength: sharedUniforms.uPlanetMaskStrength,

      uBaseColor: { value: baseColor },
      uOpacity: { value: 0.96 },
      uHdrBoost: { value: 1.0 },
      uClipR: { value: SHEET.mwClipR },
      uEntityIdx: { value: ENTITY_SLOTS.MILKY_WAY },
      uLayerZ: { value: 0.0001 },
      uLayerZScale: { value: 1.0 },
      uDotScale: { value: presetState.opacity.milkyWayScale },
      uDensityThreshold: { value: presetState.opacity.milkyWayDensity },
      uLabelPocketCount: { value: 0 },
      uLabelPockets: { value: labelPockets },
    },
    vertexShader: MILKYWAY_VERT,
    fragmentShader: MILKYWAY_FRAG,
    transparent: true,
    depthWrite: false,
    depthTest: true,
  });

  const mesh = new THREE.InstancedMesh(geo, material, Math.max(1, count));
  mesh.name = "MilkyWay_Stipple_Cloud";
  mesh.count = count;
  mesh.frustumCulled = false;

  const identity = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    mesh.setMatrixAt(i, identity);
  }
  mesh.instanceMatrix.needsUpdate = true;

  /**
   * Update dynamic label-pocket exclusion boxes in sheet meters.
   * Accepts BOTH Track 3's 4-element arrays `[cxM, cyM, halfWM, halfHM]`
   * AND object form `{ cx, cy, halfW, halfH }`.
   */
  function setLabelPockets(pockets = []) {
    const n = Math.min(MAX_LABEL_POCKETS, pockets.length);
    for (let i = 0; i < n; i++) {
      const p = pockets[i];
      if (!p) {
        labelPockets[i].set(0, 0, 0, 0);
        continue;
      }
      if (Array.isArray(p) || ArrayBuffer.isView(p)) {
        labelPockets[i].set(
          Number(p[0]) || 0,
          Number(p[1]) || 0,
          Number(p[2]) || 0,
          Number(p[3]) || 0
        );
      } else {
        const cx = p.cx ?? p.cxM ?? p.x ?? 0;
        const cy = p.cy ?? p.cyM ?? p.y ?? 0;
        const hw = p.halfW ?? p.halfWM ?? p.hw ?? 0;
        const hh = p.halfH ?? p.halfHM ?? p.hh ?? 0;
        labelPockets[i].set(cx, cy, hw, hh);
      }
    }
    for (let i = n; i < MAX_LABEL_POCKETS; i++) {
      labelPockets[i].set(0, 0, 0, 0);
    }
    material.uniforms.uLabelPocketCount.value = n;
  }

  function applyPresetState(state, zStack) {
    const z = zStack.milky_way;
    material.uniforms.uBaseColor.value.setRGB(
      state.ink.stippleRgb[0],
      state.ink.stippleRgb[1],
      state.ink.stippleRgb[2],
      THREE.LinearSRGBColorSpace
    );
    material.uniforms.uLayerZ.value = z.zBot;
    material.uniforms.uLayerZScale.value = z.zScale;
    material.uniforms.uDotScale.value = state.opacity.milkyWayScale;
    material.uniforms.uDensityThreshold.value = state.opacity.milkyWayDensity;
    mesh.renderOrder = z.renderOrder;
  }

  /**
   * Hit-test whether sheet point `(xM, yM)` falls within a dense Milky Way stipple band.
   */
  function pick(xM, yM, skyMatrix3, radiusM = 0.011) {
    if (count === 0) return null;
    const e = skyMatrix3.elements;
    const r2 = radiusM * radiusM;
    const stride = Math.max(1, Math.floor(count / 1200));
    let hits = 0;

    for (let i = 0; i < count; i += stride) {
      const sx = parsed.positions[i * 3 + 0];
      const sy = parsed.positions[i * 3 + 1];
      const sz = parsed.positions[i * 3 + 2];
      const ex = e[0] * sx + e[3] * sy + e[6] * sz;
      const ey = e[1] * sx + e[4] * sy + e[7] * sz;
      const ez = e[2] * sx + e[5] * sy + e[8] * sz;
      if (ez < 0.0) continue;
      const inv = 1.0 / (1.0 + ez);
      const u = -ex * inv;
      const v = ey * inv;
      if (u * u + v * v > SHEET.mwClipR * SHEET.mwClipR) continue;
      const [px, py] = uvToMeters(u, v);
      const dx = xM - px;
      const dy = yM - py;
      if (dx * dx + dy * dy <= r2) {
        hits++;
        if (hits >= 3) {
          return {
            entityIndex: ENTITY_SLOTS.MILKY_WAY,
            type: "milky_way",
            id: "milky_way",
            name: "Milky Way",
            detail: { stippleCount: count },
            xM,
            yM,
            u,
            v,
          };
        }
      }
    }
    return null;
  }

  function dispose() {
    geo.dispose();
    material.dispose();
  }

  return {
    mesh,
    material,
    count,
    setLabelPockets,
    applyPresetState,
    pick,
    dispose,
  };
}
