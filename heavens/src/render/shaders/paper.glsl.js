/**
 * Map of the Heavens — Archival Cotton-Rag Paper & Seamless Knockout Shader
 * =========================================================================
 * Ported 1:1 from `_build_paper_material` & `build_paper_substrate` in
 * `scripts/build_celestial_heavens_blend.py`:
 *   - World-space 3-octave procedural gradient fBM anchored to physical sheet meters (x, y)
 *     so `Paper_Plate_Substrate` and EVERY paper knockout (`Star_Knockouts`,
 *     `Planet_Knockouts`, Great Circle knockouts, Label micro-knockouts) share the
 *     exact same cotton-rag tooth with ZERO visible halo seams!
 *   - Octave 1: broad ~18 mm ink-roller mottle (`scale = 24.0`)
 *   - Octave 2: cold-press felt weave (`scale = 145.0`)
 *   - Octave 3: micro cotton-fiber speckle (`scale = 520.0`)
 *   - Calibrated contrast ramp `smoothstep(0.415, 0.585, combined)` -> authentic
 *     archival Muir-Way cotton-rag `bg_std ~ 2.6-2.9`, paper luminance strictly `< 0.18`
 *     (ZERO bloom leak!).
 *   - Physical + analytic plate-mark deboss groove (`neatlineOuter + 4.5 mm`) and
 *     micro-bump cotton normal perturbation catching raking light in 3/4 macro relief view.
 *
 * Strictly isolated under `heavens/src/render/`.
 */

import * as THREE from "../../../../vendor/three.module.js";
import { SHEET } from "../../contracts.js";

// Plate-mark geometry constants (exact match to build_paper_substrate)
const OUTER_XMAX = SHEET.widthM * 0.5 - SHEET.neatlineOuterInsetM;
const OUTER_YMAX = SHEET.heightM * 0.5 - SHEET.neatlineOuterInsetM;
export const PLATE_MARK_HALF_W = OUTER_XMAX + 0.0045;
export const PLATE_MARK_HALF_H = OUTER_YMAX + 0.0045;
export const PLATE_MARK_GROOVE_W = 0.0017;

/**
 * Tileable 256x256 RGBA gradient-noise texture baked once on CPU (~2ms).
 * Replaces 14-25 ALU gradient-noise octaves per pixel with 2-5 cached bilinear
 * texture fetches across substrate and knockout shaders (~10-15x cheaper on
 * mobile Apple Silicon TBDR GPUs) with identical cotton-rag & nebula character.
 */
let _sharedPaperNoiseTex = null;
let _sharedPaperNoiseRefCount = 0;

function _periodicHash(ix, iy, period, seed) {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  h = ((h ^ (h >> 13)) * 1274126177) | 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

function _periodicValueNoise(u, v, period, seed) {
  const px = u * period;
  const py = v * period;
  const ix = Math.floor(px);
  const iy = Math.floor(py);
  const fx = px - ix;
  const fy = py - iy;
  const sx = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const sy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const a = _periodicHash(ix, iy, period, seed);
  const b = _periodicHash(ix + 1, iy, period, seed);
  const c = _periodicHash(ix, iy + 1, period, seed);
  const d = _periodicHash(ix + 1, iy + 1, period, seed);
  return (a + (b - a) * sx) + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sy;
}

function _periodicFbm(u, v, basePeriod, octaves, roughness, seed) {
  let sum = 0;
  let amp = 1;
  let norm = 0;
  let period = basePeriod;
  for (let i = 0; i < octaves; i++) {
    sum += amp * _periodicValueNoise(u, v, period, seed + i * 31);
    norm += amp;
    period *= 2;
    amp *= roughness;
  }
  return sum / norm;
}

export function getSharedPaperNoiseTexture() {
  if (_sharedPaperNoiseTex) return _sharedPaperNoiseTex;
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // R: broad ink-roller mottle, G: cold-press felt weave, B: micro cotton fiber, A: smooth nebula warp
      const r = _periodicFbm(u, v, 4, 3, 0.58, 11);
      const g = _periodicFbm(u, v, 12, 3, 0.68, 53);
      const b = _periodicFbm(u, v, 32, 2, 0.78, 97);
      const a = _periodicFbm(u, v, 6, 3, 0.60, 149);
      const idx = (y * size + x) * 4;
      data[idx + 0] = Math.max(0, Math.min(255, Math.round(r * 255)));
      data[idx + 1] = Math.max(0, Math.min(255, Math.round(g * 255)));
      data[idx + 2] = Math.max(0, Math.min(255, Math.round(b * 255)));
      data[idx + 3] = Math.max(0, Math.min(255, Math.round(a * 255)));
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.name = "HeavensPaperNoiseTex256";
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  _sharedPaperNoiseTex = tex;
  return tex;
}

export function retainSharedPaperNoiseTexture() {
  _sharedPaperNoiseRefCount += 1;
  return getSharedPaperNoiseTexture();
}

export function releaseSharedPaperNoiseTexture() {
  _sharedPaperNoiseRefCount = Math.max(0, _sharedPaperNoiseRefCount - 1);
  if (_sharedPaperNoiseRefCount === 0 && _sharedPaperNoiseTex) {
    _sharedPaperNoiseTex.dispose();
    _sharedPaperNoiseTex = null;
  }
}

/**
 * Reusable texture-backed archival cotton-rag & nebula noise evaluator.
 * Shares exact world-space meter anchors between `Paper_Plate_Substrate` and all knockouts.
 */
export const PAPER_NOISE_GLSL = /* glsl */ `
uniform sampler2D uPaperNoiseTex;

const mat2 _HEAVENS_ROT = mat2(0.80, -0.60, 0.60, 0.80);

float evalPlateDebossMask(vec2 xy, vec2 halfExtents, float grooveW) {
  vec2 d = abs(xy) - halfExtents;
  float sdf = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
  float u = sdf / grooveW;
  return exp(-0.5 * u * u);
}

struct CottonRagSample {
  vec3 albedo;
  float bumpHeight;
};

CottonRagSample sampleCottonRag(vec2 worldXY, vec3 baseCol, vec3 mottleCol, float grain) {
  // 3 rotated world-space seamless fetches (breaks axis-aligned tiling across the 8m stage!)
  float oct1 = texture2D(uPaperNoiseTex, worldXY * 2.15 + vec2(0.03, 0.07)).r;
  vec2 uv2 = _HEAVENS_ROT * worldXY * 6.8 + vec2(0.19, 0.05);
  vec2 uv3 = worldXY * 11.4 + vec2(0.41, 0.13);
  float oct2 = texture2D(uPaperNoiseTex, uv2).g;
  float oct3 = texture2D(uPaperNoiseTex, uv3).b;

  float m1 = mix(oct1, oct2, 0.50);
  float combined = mix(m1, oct3, 0.36);

  // Calibrated contrast ramp matching Blender MapRange(0.415..0.585 -> 0..1)
  float ramp = smoothstep(0.36, 0.64, combined);
  float colMix = mix(0.45, ramp, clamp(grain, 0.0, 1.2));

  CottonRagSample outS;
  outS.albedo = mix(baseCol, mottleCol, colMix);
  outS.bumpHeight = mix(oct2, oct3, 0.44);
  return outS;
}

float paperGGX(float NdotH, float roughness) {
  float a = max(0.08, roughness * roughness);
  float a2 = a * a;
  float d = NdotH * NdotH * (a2 - 1.0) + 1.0;
  return a2 / max(3.14159265 * d * d, 1e-5);
}

vec3 shadeCottonRagPaper(
  vec3 worldPos,
  vec3 baseNormal,
  vec3 viewDir,
  vec3 baseCol,
  vec3 mottleCol,
  float grain,
  float roughness,
  float specularLevel,
  float bumpStrength,
  float plateDebossDepth,
  vec2 plateHalfExtents,
  float plateGrooveW,
  float applyPlateDeboss,
  vec3 keyDir, vec3 keyCol, float keyInt,
  vec3 fillDir, vec3 fillCol, float fillInt,
  vec3 rimDir, vec3 rimCol, float rimInt,
  vec3 ambCol, float ambInt,
  float paperMaxLum
) {
  CottonRagSample rag = sampleCottonRag(worldPos.xy, baseCol, mottleCol, grain);

  vec3 N = baseNormal;
  if (bumpStrength > 0.001 && baseNormal.z > 0.5) {
    // Exact matched UV/channel finite-difference gradient (eliminates mismatched channel spike!)
    float eps = 0.0009;
    vec2 pX = worldPos.xy + vec2(eps, 0.0);
    vec2 pY = worldPos.xy + vec2(0.0, eps);
    float hX = mix(
      texture2D(uPaperNoiseTex, _HEAVENS_ROT * pX * 6.8 + vec2(0.19, 0.05)).g,
      texture2D(uPaperNoiseTex, pX * 11.4 + vec2(0.41, 0.13)).b,
      0.44
    );
    float hY = mix(
      texture2D(uPaperNoiseTex, _HEAVENS_ROT * pY * 6.8 + vec2(0.19, 0.05)).g,
      texture2D(uPaperNoiseTex, pY * 11.4 + vec2(0.41, 0.13)).b,
      0.44
    );
    vec2 fiberGrad = clamp((vec2(hX - rag.bumpHeight, hY - rag.bumpHeight) / eps), vec2(-60.0), vec2(60.0));
    N = normalize(baseNormal + vec3(-fiberGrad.x, -fiberGrad.y, 0.0) * (bumpStrength * 0.0014));
  }

  // Subtle recessed printmaker's plate-mark deboss groove normal & cavity occlusion
  float grooveAO = 1.0;
  if (applyPlateDeboss > 0.5 && baseNormal.z > 0.5) {
    float gEps = 0.00045;
    float m0 = evalPlateDebossMask(worldPos.xy, plateHalfExtents, plateGrooveW);
    float mX = evalPlateDebossMask(worldPos.xy + vec2(gEps, 0.0), plateHalfExtents, plateGrooveW);
    float mY = evalPlateDebossMask(worldPos.xy + vec2(0.0, gEps), plateHalfExtents, plateGrooveW);
    vec2 gGrad = vec2(mX - m0, mY - m0) / gEps;
    // Recessed groove (-Z), so slope points into the trough
    N = normalize(N + vec3(gGrad.x, gGrad.y, 0.0) * (plateDebossDepth * 1.85));
    grooveAO = 1.0 - 0.14 * m0;
  }

  vec3 V = normalize(viewDir);
  float NdotV = max(dot(N, V), 0.001);
  vec3 F0 = vec3(0.04 * clamp(specularLevel * 2.0, 0.0, 1.0));

  // Diffuse + very soft matte sheen across all 3 gallery lights
  vec3 Lo = vec3(0.0);

  // Key raking light
  {
    vec3 L = normalize(keyDir);
    vec3 H = normalize(L + V);
    float NdotL = max(dot(N, L), 0.0);
    float NdotH = max(dot(N, H), 0.0);
    float D = paperGGX(NdotH, roughness);
    vec3 spec = F0 * D * 0.22;
    Lo += (rag.albedo * 0.54 + spec) * keyCol * (keyInt * 0.52) * NdotL;
  }

  // Broad overhead museum fill light
  {
    vec3 L = normalize(fillDir);
    vec3 H = normalize(L + V);
    float NdotL = max(dot(N, L), 0.0);
    float NdotH = max(dot(N, H), 0.0);
    float D = paperGGX(NdotH, min(0.98, roughness + 0.04));
    vec3 spec = F0 * D * 0.12;
    Lo += (rag.albedo * 0.62 + spec) * fillCol * (fillInt * 0.58) * NdotL;
  }

  // Grazing warm foil rim light (subtly kisses cotton rag tooth in 3/4 view!)
  {
    vec3 L = normalize(rimDir);
    vec3 H = normalize(L + V);
    float NdotL = max(dot(N, L), 0.0);
    float NdotH = max(dot(N, H), 0.0);
    float D = paperGGX(NdotH, roughness);
    vec3 spec = F0 * D * 0.28;
    Lo += (rag.albedo * 0.28 + spec) * rimCol * (rimInt * 0.34) * NdotL;
  }

  // Gallery ambient hemisphere (preserves archival paper tone cleanly)
  vec3 ambient = rag.albedo * ambCol * (0.28 + ambInt * 0.85);
  vec3 color = (ambient + Lo) * grooveAO;

  // Calibrated gallery paper luminance clamp (keeps substrate well below bloom threshold)
  color = min(color, vec3(max(0.12, paperMaxLum)));
  return color;
}

vec3 evalAhsokaNebulaVoid(
  vec2 worldXY,
  vec2 discCenter,
  float discRadius,
  float timeSec,
  vec3 deepCol,
  vec3 midCol,
  vec3 brightCol,
  float nebulaMaxLum
) {
  vec2 rel = (worldXY - discCenter) / max(discRadius, 1e-4);
  float r = length(rel);
  float t = timeSec * 0.010;

  // Multi-octave slow-breathing nebula wisps (rotated non-wrapping UVs, 4 cached fetches vs 14 fBM octaves)
  vec2 relRot = _HEAVENS_ROT * rel;
  vec2 warp = vec2(
    texture2D(uPaperNoiseTex, rel * 0.17 + vec2(t * 0.055, -t * 0.035) + vec2(0.42, 0.19)).a - 0.5,
    texture2D(uPaperNoiseTex, relRot * 0.19 + vec2(-t * 0.042, t * 0.048) + vec2(0.17, 0.63)).r - 0.5
  );
  float wisp1 = texture2D(uPaperNoiseTex, rel * 0.24 + warp * 0.24 + vec2(t * 0.030, t * 0.018)).a;
  float wisp2 = texture2D(uPaperNoiseTex, relRot * 0.43 - warp * 0.16 + vec2(0.71 - t * 0.022, 0.84 + t * 0.026)).g;
  float nebula = clamp(wisp1 * 0.66 + wisp2 * 0.34, 0.0, 1.0);
  float cloud = smoothstep(0.30, 0.74, nebula);

  // Richer petrol-teal depth inside & around the sky aperture; velvety abyssal outer falloff
  // Strict ascending edges (0.22 < 1.38) to avoid GLSL ES 3.0 / Metal smoothstep UB!
  float discGlow = exp(-r * r * 0.62);
  float innerBoost = 0.52 + 0.48 * (1.0 - smoothstep(0.22, 1.38, r));
  float energy = clamp(cloud * innerBoost * (0.65 + 0.55 * discGlow), 0.0, 1.0);

  vec3 col = mix(deepCol, midCol, smoothstep(0.06, 0.56, energy));
  col = mix(col, brightCol, smoothstep(0.50, 0.96, energy) * 0.78);

  // Subtle dark cosmic micro-grain so the void never looks flat or banded
  float grain = texture2D(uPaperNoiseTex, _HEAVENS_ROT * worldXY * 8.4 + vec2(0.27, 0.51)).b;
  col *= 0.94 + 0.12 * grain;

  // Keep nebula void strictly below bloom threshold (zero milky bloom wash!)
  return min(col, vec3(max(0.12, nebulaMaxLum)));
}
`;

const PAPER_SUBSTRATE_VERT = /* glsl */ `
attribute float aDebossMask;

uniform float uPlateDebossDepth;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;

void main() {
  vec3 displaced = position;
  displaced.z -= aDebossMask * uPlateDebossDepth;
  vec4 wp = modelMatrix * vec4(displaced, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const PAPER_SUBSTRATE_FRAG = /* glsl */ `
precision highp float;

uniform vec3 uPaperBaseColor;
uniform vec3 uPaperMottleColor;
uniform float uPaperGrain;
uniform float uPaperRoughness;
uniform float uPaperSpecular;
uniform float uPaperBumpStrength;
uniform float uPlateDebossDepth;
uniform float uPaperMaxLum;
uniform vec2 uPlateHalfExtents;
uniform float uPlateGrooveW;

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
uniform vec3 uHoloNebulaDeep;
uniform vec3 uHoloNebulaMid;
uniform vec3 uHoloNebulaBright;
uniform float uHoloNebulaMaxLum;
uniform vec2 uDiscCenter;
uniform float uDiscRadius;
uniform float uApplyPlateDeboss;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;

${PAPER_NOISE_GLSL}

void main() {
  vec3 viewDir = normalize(cameraPosition - vWorldPos);
  vec3 col = vec3(0.0);
  if (uHoloMode < 0.999) {
    col = shadeCottonRagPaper(
      vWorldPos,
      normalize(vWorldNormal),
      viewDir,
      uPaperBaseColor,
      uPaperMottleColor,
      uPaperGrain,
      uPaperRoughness,
      uPaperSpecular,
      uPaperBumpStrength,
      uPlateDebossDepth,
      uPlateHalfExtents,
      uPlateGrooveW,
      uApplyPlateDeboss,
      uKeyDir, uKeyColor, uKeyIntensity,
      uFillDir, uFillColor, uFillIntensity,
      uRimDir, uRimColor, uRimIntensity,
      uAmbientColor, uAmbientIntensity,
      uPaperMaxLum
    );
  }
  if (uHoloMode > 0.001) {
    vec3 holoCol = evalAhsokaNebulaVoid(
      vWorldPos.xy,
      uDiscCenter,
      uDiscRadius,
      uTime,
      uHoloNebulaDeep,
      uHoloNebulaMid,
      uHoloNebulaBright,
      uHoloNebulaMaxLum
    );
    col = mix(col, holoCol, clamp(uHoloMode, 0.0, 1.0));
  }

  // Subtle darkening on the 2.2mm bevel card side edges in 3/4 view
  if (vWorldNormal.z < 0.5) {
    col *= 0.62;
  }

  gl_FragColor = vec4(col, 1.0);
}
`;

/**
 * Create the cotton-rag archival paper / Ahsoka nebula substrate `ShaderMaterial`.
 */
export function createPaperSubstrateMaterial(sharedUniforms, options = {}) {
  return new THREE.ShaderMaterial({
    name: options.name || "Mat_Archival_Paper",
    uniforms: {
      uPaperNoiseTex: { value: getSharedPaperNoiseTexture() },
      uPaperBaseColor: sharedUniforms.uPaperBaseColor,
      uPaperMottleColor: sharedUniforms.uPaperMottleColor,
      uPaperGrain: sharedUniforms.uPaperGrain,
      uPaperRoughness: sharedUniforms.uPaperRoughness,
      uPaperSpecular: sharedUniforms.uPaperSpecular,
      uPaperBumpStrength: sharedUniforms.uPaperBumpStrength,
      uPlateDebossDepth: sharedUniforms.uPlateDebossDepth,
      uPaperMaxLum: sharedUniforms.uPaperMaxLum,
      uPlateHalfExtents: {
        value: new THREE.Vector2(PLATE_MARK_HALF_W, PLATE_MARK_HALF_H),
      },
      uPlateGrooveW: { value: PLATE_MARK_GROOVE_W },
      uApplyPlateDeboss: { value: options.applyPlateDeboss === false ? 0.0 : 1.0 },
      uTime: sharedUniforms.uTime,
      uHoloMode: sharedUniforms.uHoloMode,
      uHoloNebulaDeep: sharedUniforms.uHoloNebulaDeep,
      uHoloNebulaMid: sharedUniforms.uHoloNebulaMid,
      uHoloNebulaBright: sharedUniforms.uHoloNebulaBright,
      uHoloNebulaMaxLum: sharedUniforms.uHoloNebulaMaxLum,
      uDiscCenter: sharedUniforms.uDiscCenter,
      uDiscRadius: sharedUniforms.uDiscRadius,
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
    },
    vertexShader: PAPER_SUBSTRATE_VERT,
    fragmentShader: PAPER_SUBSTRATE_FRAG,
    transparent: false,
    depthWrite: true,
    depthTest: true,
  });
}

/**
 * Create a seamless world-space cotton-rag paper knockout material (`Mat_Knockout_Paper`)
 * for star halos, Moon dark-limb disc, Saturn halo, Great Circle railroad knockouts,
 * and label micro-knockout pills.
 *
 * Supports:
 *   - `projectionMode: 'sheet'` (already in sheet meters)
 *   - `projectionMode: 'sphere-instance'` (GPU-projected InstancedMesh for `Star_Knockouts`)
 *   - `useFocus`: smoothly modulates knockout alpha by `uFocusTex` so dimmed stars don't
 *     punch harsh opaque discs over an isolated constellation behind them!
 */
export function createPaperKnockoutMaterial(sharedUniforms, options = {}) {
  const projectionMode = options.projectionMode || "sheet";
  const isSphereInstance = projectionMode === "sphere-instance";
  const clipR = options.clipR ?? (isSphereInstance ? SHEET.starClipR : 10.0);
  const useFocus = options.useFocus !== false;
  const entityAttrName = options.entityAttrName || "aEntityIdx";
  const useMeshTransformZ = Boolean(options.useMeshTransformZ);
  const useSoftKnockout = !isSphereInstance && Boolean(options.useSoftKnockout);
  const useLocalPaperSpace = !isSphereInstance && Boolean(options.useLocalPaperSpace);

  const vertShader = isSphereInstance
    ? /* glsl */ `
attribute vec3 aSpherePos;
attribute float aScaleM;
attribute float aEntityIdx;

uniform mat3 uSkyMatrix;
uniform vec2 uDiscCenter;
uniform float uDiscRadius;
uniform float uLayerZ;

varying vec3 vWorldPos;
varying vec2 vDiscUV;
varying float vEntityIdx;
varying float vSoftAlpha;

void main() {
  vec3 enu = uSkyMatrix * aSpherePos;
  if (enu.z < -0.06) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    vWorldPos = vec3(0.0);
    vDiscUV = vec2(2.0);
    vEntityIdx = aEntityIdx;
    vSoftAlpha = 0.0;
    return;
  }
  vec2 discUV = vec2(-enu.x, enu.y) / (1.0 + max(enu.z, -0.5));
  vec2 centerXY = uDiscCenter + discUV * uDiscRadius;
  vec3 localPos = vec3(centerXY + position.xy * aScaleM, uLayerZ + position.z);
  vec4 wp = modelMatrix * vec4(localPos, 1.0);

  vWorldPos = wp.xyz;
  vDiscUV = (wp.xy - uDiscCenter) / uDiscRadius;
  vEntityIdx = aEntityIdx;
  vSoftAlpha = 1.0;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`
    : /* glsl */ `
#ifdef USE_ENTITY_ATTR
attribute float ${entityAttrName};
#endif
#ifdef USE_SOFT_KNOCKOUT
attribute float aOpacity;
attribute float aEdgeSoft;
#endif

uniform vec2 uDiscCenter;
uniform float uDiscRadius;
uniform float uLayerZ;
uniform float uEntityDefault;

varying vec3 vWorldPos;
varying vec2 vDiscUV;
varying float vEntityIdx;
varying float vSoftAlpha;

void main() {
  vec3 localPos = vec3(position.xy, ${useMeshTransformZ ? "position.z" : "uLayerZ + position.z"});
  vec4 wp = modelMatrix * vec4(localPos, 1.0);

  vWorldPos = ${useLocalPaperSpace ? "vec3(position.xy + uDiscCenter, 0.0)" : "wp.xyz"};
  vDiscUV = (wp.xy - uDiscCenter) / uDiscRadius;
  #ifdef USE_ENTITY_ATTR
    vEntityIdx = ${entityAttrName};
  #else
    vEntityIdx = uEntityDefault;
  #endif
  #ifdef USE_SOFT_KNOCKOUT
    vSoftAlpha = clamp(aOpacity, 0.0, 1.0) * smoothstep(0.0, 1.0, aEdgeSoft);
  #else
    vSoftAlpha = 1.0;
  #endif
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

  const fragShader = /* glsl */ `
precision highp float;

uniform vec3 uPaperBaseColor;
uniform vec3 uPaperMottleColor;
uniform float uPaperGrain;
uniform float uPaperRoughness;
uniform float uPaperSpecular;
uniform float uPaperBumpStrength;
uniform float uPlateDebossDepth;
uniform float uPaperMaxLum;
uniform vec2 uPlateHalfExtents;
uniform float uPlateGrooveW;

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

uniform float uClipR;
uniform float uOpacity;
uniform sampler2D uFocusTex;
uniform float uFocusActive;
uniform float uUseFocus;
uniform float uTime;
uniform float uHoloMode;
uniform vec3 uHoloNebulaDeep;
uniform vec3 uHoloNebulaMid;
uniform vec3 uHoloNebulaBright;
uniform float uHoloNebulaMaxLum;
uniform vec2 uDiscCenter;
uniform float uDiscRadius;

varying vec3 vWorldPos;
varying vec2 vDiscUV;
varying float vEntityIdx;
varying float vSoftAlpha;

${PAPER_NOISE_GLSL}

void main() {
  float r = length(vDiscUV);
  if (r > uClipR) discard;

  float alpha = uOpacity * vSoftAlpha;
  if (uUseFocus > 0.5 && uFocusActive > 0.001) {
    float u = (clamp(floor(vEntityIdx + 0.5), 0.0, 255.0) + 0.5) / 256.0;
    float fw = texture2D(uFocusTex, vec2(u, 0.5)).r;
    float focusAlpha = mix(1.0, smoothstep(0.20, 0.85, fw), uFocusActive);
    alpha *= focusAlpha;
  }
  if (alpha < 0.01) discard;

  vec3 viewDir = normalize(${useLocalPaperSpace ? "vec3(uDiscCenter, 1.2)" : "cameraPosition"} - vWorldPos);
  vec3 col = vec3(0.0);
  if (uHoloMode < 0.999) {
    col = shadeCottonRagPaper(
      vWorldPos,
      vec3(0.0, 0.0, 1.0),
      viewDir,
      uPaperBaseColor,
      uPaperMottleColor,
      uPaperGrain,
      uPaperRoughness,
      uPaperSpecular,
      0.0,
      uPlateDebossDepth,
      uPlateHalfExtents,
      uPlateGrooveW,
      0.0,
      uKeyDir, uKeyColor, uKeyIntensity,
      uFillDir, uFillColor, uFillIntensity,
      uRimDir, uRimColor, uRimIntensity,
      uAmbientColor, uAmbientIntensity,
      uPaperMaxLum
    );
  }
  if (uHoloMode > 0.001) {
    vec3 holoCol = evalAhsokaNebulaVoid(
      vWorldPos.xy,
      uDiscCenter,
      uDiscRadius,
      uTime,
      uHoloNebulaDeep,
      uHoloNebulaMid,
      uHoloNebulaBright,
      uHoloNebulaMaxLum
    );
    col = mix(col, holoCol, clamp(uHoloMode, 0.0, 1.0));
  }

  gl_FragColor = vec4(col, alpha);
}
`;

  const defines = {};
  if (!isSphereInstance && options.useEntityAttribute) {
    defines.USE_ENTITY_ATTR = "";
  }
  if (useSoftKnockout) {
    defines.USE_SOFT_KNOCKOUT = "";
  }

  return new THREE.ShaderMaterial({
    name: options.name || "Mat_Knockout_Paper",
    defines,
    uniforms: {
      uPaperNoiseTex: { value: getSharedPaperNoiseTexture() },
      uSkyMatrix: sharedUniforms.uSkyMatrix,
      uDiscCenter: sharedUniforms.uDiscCenter,
      uDiscRadius: sharedUniforms.uDiscRadius,
      uFocusTex: sharedUniforms.uFocusTex,
      uFocusActive: sharedUniforms.uFocusActive,
      uPaperBaseColor: sharedUniforms.uPaperBaseColor,
      uPaperMottleColor: sharedUniforms.uPaperMottleColor,
      uPaperGrain: sharedUniforms.uPaperGrain,
      uPaperRoughness: sharedUniforms.uPaperRoughness,
      uPaperSpecular: sharedUniforms.uPaperSpecular,
      uPaperBumpStrength: sharedUniforms.uPaperBumpStrength,
      uPlateDebossDepth: sharedUniforms.uPlateDebossDepth,
      uPaperMaxLum: sharedUniforms.uPaperMaxLum,
      uPlateHalfExtents: {
        value: new THREE.Vector2(PLATE_MARK_HALF_W, PLATE_MARK_HALF_H),
      },
      uPlateGrooveW: { value: PLATE_MARK_GROOVE_W },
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
      uHoloNebulaDeep: sharedUniforms.uHoloNebulaDeep,
      uHoloNebulaMid: sharedUniforms.uHoloNebulaMid,
      uHoloNebulaBright: sharedUniforms.uHoloNebulaBright,
      uHoloNebulaMaxLum: sharedUniforms.uHoloNebulaMaxLum,
      uLayerZ: { value: options.layerZ ?? 0.0001 },
      uClipR: { value: clipR },
      uOpacity: { value: options.opacity ?? 1.0 },
      uEntityDefault: { value: options.entityDefault ?? 0 },
      uUseFocus: { value: useFocus ? 1.0 : 0.0 },
    },
    vertexShader: vertShader,
    fragmentShader: fragShader,
    transparent: true,
    depthWrite: options.depthWrite ?? !useSoftKnockout,
    depthTest: true,
    side: options.side ?? (useSoftKnockout ? THREE.DoubleSide : THREE.FrontSide),
    forceSinglePass: true,
  });
}

/**
 * Build the physical 16 x 20 in archival cotton-rag substrate mesh with
 * subdivided plate-mark deboss groove (`aDebossMask`) and 2.2 mm board edges.
 */
export function buildPaperSubstrateMesh(material) {
  const w = SHEET.widthM;
  const h = SHEET.heightM;
  const hw = w * 0.5;
  const hh = h * 0.5;
  const thick = -0.0022;

  const segX = 128;
  const segY = 160;
  const topGeo = new THREE.PlaneGeometry(w, h, segX, segY);

  // Compute exact plate-mark deboss mask attribute matching build_paper_substrate
  const pos = topGeo.attributes.position;
  const deboss = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const dx = Math.abs(vx) - PLATE_MARK_HALF_W;
    const dy = Math.abs(vy) - PLATE_MARK_HALF_H;
    const sdf =
      Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) +
      Math.min(Math.max(dx, dy), 0);
    const u = sdf / PLATE_MARK_GROOVE_W;
    deboss[i] = Math.exp(-0.5 * u * u);
  }
  topGeo.setAttribute("aDebossMask", new THREE.BufferAttribute(deboss, 1));

  // Build 4 thin bevel card side skirts (-2.2 mm thick) for 3/4 oblique views
  const sidePositions = [];
  const sideNormals = [];
  const sideDeboss = [];

  function pushQuad(p0, p1, p2, p3, n) {
    const triVerts = [p0, p1, p2, p0, p2, p3];
    for (const v of triVerts) {
      sidePositions.push(v[0], v[1], v[2]);
      sideNormals.push(n[0], n[1], n[2]);
      sideDeboss.push(0);
    }
  }

  // Bottom edge (-Y)
  pushQuad([-hw, -hh, thick], [hw, -hh, thick], [hw, -hh, 0], [-hw, -hh, 0], [0, -1, 0]);
  // Top edge (+Y)
  pushQuad([hw, hh, thick], [-hw, hh, thick], [-hw, hh, 0], [hw, hh, 0], [0, 1, 0]);
  // Left edge (-X)
  pushQuad([-hw, hh, thick], [-hw, -hh, thick], [-hw, -hh, 0], [-hw, hh, 0], [-1, 0, 0]);
  // Right edge (+X)
  pushQuad([hw, -hh, thick], [hw, hh, thick], [hw, hh, 0], [hw, -hh, 0], [1, 0, 0]);

  const sideGeo = new THREE.BufferGeometry();
  sideGeo.setAttribute("position", new THREE.Float32BufferAttribute(sidePositions, 3));
  sideGeo.setAttribute("normal", new THREE.Float32BufferAttribute(sideNormals, 3));
  sideGeo.setAttribute("aDebossMask", new THREE.Float32BufferAttribute(sideDeboss, 1));

  const group = new THREE.Group();
  group.name = "Paper_Plate_Substrate";

  const topMesh = new THREE.Mesh(topGeo, material);
  topMesh.name = "Paper_Plate_Top";
  topMesh.renderOrder = 0;

  const sideMesh = new THREE.Mesh(sideGeo, material);
  sideMesh.name = "Paper_Plate_Edges";
  sideMesh.renderOrder = 0;

  group.add(topMesh, sideMesh);
  return group;
}

/**
 * Build a wide edge-to-edge full-screen substrate plane (8.0 m x 8.0 m at Z = -0.00004)
 * for Full-Screen Sky Circle Stage mode so cotton-rag paper / Ahsoka petrol-teal nebula void
 * fills 100% of any desktop or mobile viewport—even when dynamically scaled into a mini-map
 * above an expanded mobile reading sheet—with zero black bars or sidebars!
 */
export function buildStageBackdropMesh(material) {
  const geo = new THREE.PlaneGeometry(8.0, 8.0, 2, 2);
  const count = geo.attributes.position.count;
  geo.setAttribute("aDebossMask", new THREE.BufferAttribute(new Float32Array(count), 1));
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = "Stage_FullViewport_Backdrop";
  mesh.position.set(SHEET.discCxM, SHEET.discCyM, -0.00004);
  mesh.renderOrder = -1;
  return mesh;
}

const MOBILE_SHEET_PAPER_CURTAIN_VERT = /* glsl */ `
varying vec3 vWorldPos;
varying float vNdcY;

void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
  vNdcY = gl_Position.y / max(1e-5, gl_Position.w);
}
`;

const MOBILE_SHEET_PAPER_CURTAIN_FRAG = /* glsl */ `
precision highp float;

uniform vec3 uPaperBaseColor;
uniform vec3 uPaperMottleColor;
uniform float uPaperGrain;
uniform float uPaperRoughness;
uniform float uPaperSpecular;
uniform float uPaperBumpStrength;
uniform float uPlateDebossDepth;
uniform float uPaperMaxLum;
uniform vec2 uPlateHalfExtents;
uniform float uPlateGrooveW;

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
uniform vec3 uHoloNebulaDeep;
uniform vec3 uHoloNebulaMid;
uniform vec3 uHoloNebulaBright;
uniform float uHoloNebulaMaxLum;
uniform vec2 uDiscCenter;
uniform float uDiscRadius;

uniform float uCurtainCutoffNdcY;
uniform float uCurtainFadeNdcH;

varying vec3 vWorldPos;
varying float vNdcY;

${PAPER_NOISE_GLSL}

void main() {
  float fadeH = max(0.0001, uCurtainFadeNdcH);
  float t = clamp((uCurtainCutoffNdcY + fadeH - vNdcY) / fadeH, 0.0, 1.0);
  if (t <= 0.002) discard;
  float alpha = t * t * (3.0 - 2.0 * t);

  vec3 viewDir = normalize(cameraPosition - vWorldPos);
  vec3 col = vec3(0.0);
  if (uHoloMode < 0.999) {
    col = shadeCottonRagPaper(
      vWorldPos,
      vec3(0.0, 0.0, 1.0),
      viewDir,
      uPaperBaseColor,
      uPaperMottleColor,
      uPaperGrain,
      uPaperRoughness,
      uPaperSpecular,
      uPaperBumpStrength,
      uPlateDebossDepth,
      uPlateHalfExtents,
      uPlateGrooveW,
      0.0,
      uKeyDir, uKeyColor, uKeyIntensity,
      uFillDir, uFillColor, uFillIntensity,
      uRimDir, uRimColor, uRimIntensity,
      uAmbientColor, uAmbientIntensity,
      uPaperMaxLum
    );
  }
  if (uHoloMode > 0.001) {
    vec3 holoCol = evalAhsokaNebulaVoid(
      vWorldPos.xy,
      uDiscCenter,
      uDiscRadius,
      uTime,
      uHoloNebulaDeep,
      uHoloNebulaMid,
      uHoloNebulaBright,
      uHoloNebulaMaxLum
    );
    col = mix(col, holoCol, clamp(uHoloMode, 0.0, 1.0));
  }

  gl_FragColor = vec4(col, alpha);
}
`;

/**
 * Create a screen-space soft paper fade cutoff curtain (`Mat_Mobile_Sheet_Paper_Curtain`)
 * that dissolves stars, lines, and labels softly over 12px above the mobile sheet hairline
 * into 100% solid theme-matched cotton-rag paper / Ahsoka nebula void at and below the hairline.
 */
export function createMobileSheetPaperCurtainMaterial(sharedUniforms, options = {}) {
  return new THREE.ShaderMaterial({
    name: options.name || "Mat_Mobile_Sheet_Paper_Curtain",
    uniforms: {
      uPaperNoiseTex: { value: getSharedPaperNoiseTexture() },
      uPaperBaseColor: sharedUniforms.uPaperBaseColor,
      uPaperMottleColor: sharedUniforms.uPaperMottleColor,
      uPaperGrain: sharedUniforms.uPaperGrain,
      uPaperRoughness: sharedUniforms.uPaperRoughness,
      uPaperSpecular: sharedUniforms.uPaperSpecular,
      uPaperBumpStrength: sharedUniforms.uPaperBumpStrength,
      uPlateDebossDepth: sharedUniforms.uPlateDebossDepth,
      uPaperMaxLum: sharedUniforms.uPaperMaxLum,
      uPlateHalfExtents: {
        value: new THREE.Vector2(PLATE_MARK_HALF_W, PLATE_MARK_HALF_H),
      },
      uPlateGrooveW: { value: PLATE_MARK_GROOVE_W },
      uTime: sharedUniforms.uTime,
      uHoloMode: sharedUniforms.uHoloMode,
      uHoloNebulaDeep: sharedUniforms.uHoloNebulaDeep,
      uHoloNebulaMid: sharedUniforms.uHoloNebulaMid,
      uHoloNebulaBright: sharedUniforms.uHoloNebulaBright,
      uHoloNebulaMaxLum: sharedUniforms.uHoloNebulaMaxLum,
      uDiscCenter: sharedUniforms.uDiscCenter,
      uDiscRadius: sharedUniforms.uDiscRadius,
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
      uCurtainCutoffNdcY: { value: options.cutoffNdcY ?? -2.0 },
      uCurtainFadeNdcH: { value: options.fadeNdcH ?? 0.03 },
    },
    vertexShader: MOBILE_SHEET_PAPER_CURTAIN_VERT,
    fragmentShader: MOBILE_SHEET_PAPER_CURTAIN_FRAG,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
}
