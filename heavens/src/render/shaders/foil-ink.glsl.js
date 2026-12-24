/**
 * Map of the Heavens — Custom Foil / Archival Burin Ink Shader & Multi-Target Focus
 * ==================================================================================
 * Physically-inspired Cook-Torrance GGX + studio gallery IBL shader powering EVERY
 * celestial & cartographic layer:
 *   - `projectionMode: 'sphere'` (GPU stereographic projection via `uSkyMatrix` on
 *     InstancedMesh stars & stipples with nadir guard + crisp circular horizon clip)
 *   - `projectionMode: 'sheet'` (physical sheet meters for Moon/planets, Great Circles,
 *     Graticule, Boundaries, Neatline, Legend Stars, and Typography)
 *   - Subtle antique hand-pulled ink grain (`±6%` value modulation) + brushed foil
 *     micro-normal grain matching `_build_ink_material` in `build_celestial_heavens_blend.py`
 *   - Interactive 3-point gallery lighting (raking key + overhead softbox fill + warm foil rim)
 *   - Selective HDR bloom boost (`uHdrBoost` / `uBevelHdrBoost`) pushing ONLY hero
 *     highlights (Mag 1-2 star facets, Moon crescent, visible planets, 22k bevel glints)
 *     above UnrealBloomPass threshold while matte archival ink stays `< 0.85` linear!
 *   - First-class **GPU Multi-Target Focus / Isolation** via `uFocusTex` (`256x1` DataTexture
 *     sampled at `(aEntityIdx + 0.5) / 256.0`) smoothly scaling luminance, alpha, specular
 *     sheen, and bloom during continuous 60fps sky motion!
 *
 * Strictly isolated under `heavens/src/render/`.
 */

import * as THREE from "../../../../vendor/three.module.js";
import { ENTITY_SLOTS, SHEET } from "../../contracts.js";

/**
 * Create the 256x1 RedFormat Float32 DataTexture storing per-entity focus weights directly
 * (1.0 neutral, ~0.16 dimmed, ~1.18 highlighted). Core in WebGL2 with NearestFilter and
 * 100% shared with Track 3 (`layout-renderer.js`, `text-atlas.js`, `knockout-layer.js`)!
 */
export function createFocusDataTexture() {
  const data = new Float32Array(ENTITY_SLOTS.MAX_ENTITIES).fill(1.0);
  const tex = new THREE.DataTexture(
    data,
    ENTITY_SLOTS.MAX_ENTITIES,
    1,
    THREE.RedFormat,
    THREE.FloatType
  );
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return { texture: tex, data };
}

/**
 * Upload Float32Array weights from `createFocusController()` into the GPU DataTexture.
 */
export function uploadFocusWeights(focusTexObj, weightsFloat32) {
  const { texture, data } = focusTexObj;
  const count = Math.min(ENTITY_SLOTS.MAX_ENTITIES, weightsFloat32.length);
  for (let i = 0; i < count; i++) {
    data[i] = weightsFloat32[i];
  }
  texture.needsUpdate = true;
}

/**
 * Create the single shared uniform block referenced by Paper, Knockouts, Foil/Ink,
 * Constellations, Stars, Planets, and Milky Way materials.
 */
export function createSharedRenderUniforms(presetState, focusTexture) {
  const mkColor = (rgb) => new THREE.Color().setRGB(rgb[0], rgb[1], rgb[2], THREE.LinearSRGBColorSpace);
  return {
    // Unified J2000 -> Horizontal ENU 3x3 rotation matrix & screen-space pixel scale (anti-flicker AA)
    uSkyMatrix: { value: new THREE.Matrix3().identity() },
    uDiscCenter: { value: new THREE.Vector2(SHEET.discCxM, SHEET.discCyM) },
    uDiscRadius: { value: SHEET.discRM },
    uMetersPerPixel: { value: 0.00035 },
    uApertureZoom: { value: 1.0 },

    // Multi-target GPU Focus / Isolation & Constellation / Star / Milky Way / Ecliptic Veils
    uFocusTex: { value: focusTexture },
    uFocusActive: { value: 0.0 },
    uConstellationVeil: { value: 1.0 },
    uStarVeil: { value: 1.0 },
    uMilkyWayVeil: { value: 1.0 },
    uEclipticVeil: { value: 1.0 },
    uGreatCircleVeil: { value: 1.0 },
    uPlanetMaskPos: { value: Array.from({ length: 10 }, () => new THREE.Vector2(99.0, 99.0)) },
    uPlanetMaskCount: { value: 0 },
    uPlanetMaskRadius: { value: 0.015 },
    uPlanetMaskStrength: { value: 0.78 },
    uGuidedSpotlight: { value: 0.0 },
    uZodiacEntityIds: { value: new Float32Array(12).fill(-1.0) },

    // Paper & Plate-mark substrate uniforms
    uPaperBaseColor: { value: mkColor(presetState.paper.baseRgb) },
    uPaperMottleColor: { value: mkColor(presetState.paper.mottleRgb) },
    uPaperGrain: { value: presetState.paper.grain },
    uPaperRoughness: { value: presetState.paper.roughness },
    uPaperSpecular: { value: presetState.paper.specular },
    uPaperBumpStrength: { value: presetState.paper.bumpStrength },
    uPlateDebossDepth: { value: presetState.paper.plateDebossDepth },
    uPaperMaxLum: { value: presetState.paper.maxLum ?? 0.175 },

    // Global Foil / Ink preset uniforms
    uMetallic: { value: presetState.foil.metallic },
    uRoughness: { value: presetState.foil.roughness },
    uInkGrainStrength: { value: presetState.foil.microGrainStrength },
    uMicroBumpStrength: { value: presetState.foil.microBumpStrength },
    uStrokeWeightScale: { value: presetState.strokeWeight },
    uBevelHdrBoost: { value: presetState.bloom.bevelHdrBoost },
    uInkHdrCap: { value: presetState.bloom.inkHdrCap },

    // 3-point gallery lighting uniforms
    uKeyDir: { value: new THREE.Vector3(-0.5, 0.5, 0.7).normalize() },
    uKeyColor: { value: mkColor(presetState.lighting.keyRgb) },
    uKeyIntensity: { value: presetState.lighting.keyIntensity },
    uFillDir: { value: new THREE.Vector3(0.0, 0.0, 1.0) },
    uFillColor: { value: mkColor(presetState.lighting.fillRgb) },
    uFillIntensity: { value: presetState.lighting.fillIntensity },
    uRimDir: { value: new THREE.Vector3(0.6, -0.6, 0.35).normalize() },
    uRimColor: { value: mkColor(presetState.lighting.rimRgb) },
    uRimIntensity: { value: presetState.lighting.rimIntensity },
    uAmbientColor: { value: mkColor(presetState.lighting.ambientRgb) },
    uAmbientIntensity: { value: presetState.lighting.ambientIntensity },

    // Live animation time & Ahsoka Hologram uniforms
    uTime: { value: 0.0 },
    uHoloMode: { value: presetState.holo?.mode ?? 0.0 },
    uHoloNebulaDeep: { value: mkColor(presetState.holo?.nebulaDeepRgb || [0.002, 0.009, 0.015]) },
    uHoloNebulaMid: { value: mkColor(presetState.holo?.nebulaMidRgb || [0.008, 0.025, 0.042]) },
    uHoloNebulaBright: { value: mkColor(presetState.holo?.nebulaBrightRgb || [0.018, 0.095, 0.165]) },
    uHoloCyanColor: { value: mkColor(presetState.holo?.cyanAccentRgb || [0.11, 0.74, 1.0]) },
    uHoloShimmer: { value: presetState.holo?.shimmerStrength ?? 0.0 },
    uHoloNebulaMaxLum: { value: presetState.holo?.nebulaMaxLum ?? 0.145 },
    uDuneOrnament: { value: presetState.duneOrnament ?? 0.0 },
  };
}

/**
 * Reusable GLSL shading, antique grain, Cook-Torrance GGX, studio IBL, selective HDR,
 * and `uFocusTex` isolation library shared by `foil-ink`, `constellation-layer`, and `milkyway-layer`.
 */
export const FOIL_INK_SHADING_GLSL = /* glsl */ `
float _inkHash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float _inkValueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = _inkHash(i);
  float b = _inkHash(i + vec2(1.0, 0.0));
  float c = _inkHash(i + vec2(0.0, 1.0));
  float d = _inkHash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float sampleInkGrain(vec2 worldXY) {
  float n1 = _inkValueNoise(worldXY * 260.0);
  float n2 = _inkValueNoise(worldXY * 610.0 + vec2(17.3, 9.1));
  return mix(n1, n2, 0.42);
}

float sampleFocusWeight(sampler2D focusTex, float focusActive, float entityIdx) {
  if (focusActive < 0.001) return 1.0;
  float clampedIdx = clamp(floor(entityIdx + 0.5), 0.0, 255.0);
  float u = (clampedIdx + 0.5) / 256.0;
  float raw = texture2D(focusTex, vec2(u, 0.5)).r;
  return mix(1.0, raw, clamp(focusActive, 0.0, 1.0));
}

// Cook-Torrance GGX PBR primitives
float distGGX(float NdotH, float roughness) {
  float a = max(0.05, roughness * roughness);
  float a2 = a * a;
  float denom = NdotH * NdotH * (a2 - 1.0) + 1.0;
  return a2 / max(3.14159265 * denom * denom, 1e-5);
}

float geomSchlickGGX(float NdotX, float roughness) {
  float r = roughness + 1.0;
  float k = (r * r) * 0.125;
  return NdotX / max(NdotX * (1.0 - k) + k, 1e-5);
}

float geomSmith(float NdotV, float NdotL, float roughness) {
  return geomSchlickGGX(NdotV, roughness) * geomSchlickGGX(NdotL, roughness);
}

vec3 fresnelSchlick(float cosTheta, vec3 F0) {
  float x = clamp(1.0 - cosTheta, 0.0, 1.0);
  float x2 = x * x;
  float f = x2 * x2 * x;
  return F0 + (1.0 - F0) * f;
}

vec3 evalGalleryLight(
  vec3 N, vec3 V, vec3 L, vec3 lightColor, float lightIntensity,
  vec3 albedo, float metallic, float roughness, vec3 F0, float specSoftBoost
) {
  vec3 H = normalize(L + V);
  float NdotL = max(dot(N, L), 0.0);
  if (NdotL <= 0.0) return vec3(0.0);

  float NdotV = max(dot(N, V), 0.001);
  float NdotH = max(dot(N, H), 0.0);
  float HdotV = max(dot(H, V), 0.0);

  float effRough = clamp(roughness + specSoftBoost, 0.06, 0.98);
  float D = distGGX(NdotH, effRough);
  float G = geomSmith(NdotV, NdotL, effRough);
  vec3 F = fresnelSchlick(HdotV, F0);

  vec3 spec = (D * G * F) / max(4.0 * NdotV * NdotL, 0.001);
  vec3 kD = (vec3(1.0) - F) * (1.0 - metallic);
  vec3 diffuse = kD * albedo * 0.88;

  return (diffuse + spec * 0.65) * lightColor * lightIntensity * NdotL;
}

struct FoilInkResult {
  vec3 color;
  float alpha;
};

FoilInkResult shadeFoilOrInk(
  vec3 worldPos,
  vec3 geomNormal,
  vec3 viewDir,
  vec3 baseColor,
  float metallic,
  float roughness,
  float opacity,
  float inkGrainStrength,
  float microBumpStrength,
  float hdrBoost,
  float bevelHdrBoost,
  float inkHdrCap,
  float focusWeight,
  vec3 keyDir, vec3 keyCol, float keyInt,
  vec3 fillDir, vec3 fillCol, float fillInt,
  vec3 rimDir, vec3 rimCol, float rimInt,
  vec3 ambCol, float ambInt
) {
  // Attenuate high-frequency world-space ink grain & micro-bump when zoomed out so rotating
  // stars, constellations, and stipples NEVER crawl across fixed 610-cycle/m bump noise!
  float microFade = 1.0 - smoothstep(0.00012, 0.00036, uMetersPerPixel);
  float effGrainStrength = inkGrainStrength * microFade;
  float effBumpStrength = microBumpStrength * microFade;

  // Subtle antique letterpress value variation (+/- 6% matching _build_ink_material)
  float grain = (effGrainStrength > 0.001 || effBumpStrength > 0.001) ? sampleInkGrain(worldPos.xy) : 0.5;
  float valMod = 1.0 + (grain - 0.5) * 2.0 * effGrainStrength;
  vec3 albedo = baseColor * valMod;

  // Micro-brushed foil / chalk-tooth normal perturbation (auto-skipped when zoomed out)
  vec3 N = normalize(geomNormal);
  if (effBumpStrength > 0.001) {
    float gEps = 0.00045;
    float gX = sampleInkGrain(worldPos.xy + vec2(gEps, 0.0));
    float gY = sampleInkGrain(worldPos.xy + vec2(0.0, gEps));
    vec2 gGrad = vec2(gX - grain, gY - grain) / gEps;
    N = normalize(geomNormal + vec3(-gGrad.x, -gGrad.y, 0.0) * (effBumpStrength * 0.00065));
  }
  vec3 V = normalize(viewDir);
  float NdotV = max(dot(N, V), 0.001);

  vec3 F0 = mix(vec3(0.04), albedo, metallic);

  // 1. Raking gallery key light (dramatic directional specular sweep on faceted stars & bevels)
  vec3 Lo = evalGalleryLight(
    N, V, normalize(keyDir), keyCol, keyInt * mix(0.68, 0.96, metallic),
    albedo, metallic, roughness, F0, 0.0
  );

  // 2. Broad overhead museum softbox fill (keeps flat zenith faces legible without washing out raking contrast)
  Lo += evalGalleryLight(
    N, V, normalize(fillDir), fillCol, fillInt * mix(0.64, 0.48, metallic),
    albedo, metallic, roughness, F0, mix(0.08, 0.34, metallic)
  );

  // 3. Grazing warm foil rim light (sculpts 3D edges in 3/4 macro relief view!)
  Lo += evalGalleryLight(
    N, V, normalize(rimDir), rimCol, rimInt * mix(0.56, 0.78, metallic),
    albedo, metallic, roughness, F0, 0.04
  );

  // 4. Studio gallery environment IBL approximation
  // Restrained uniform IBL (0.40) preserves rich antique-bronze-to-22k-gold raking falloff!
  vec3 R = reflect(-V, N);
  float zenithBand = smoothstep(-0.18, 0.88, R.z);
  float warmStrip = pow(max(1e-4, dot(normalize(R), normalize(keyDir + vec3(0.0, 0.0, 0.35)))), mix(4.0, 18.0, 1.0 - roughness));
  vec3 envTint = mix(vec3(0.08, 0.065, 0.05), vec3(0.76, 0.69, 0.56), zenithBand) + vec3(0.92, 0.74, 0.42) * warmStrip * 0.72;
  vec3 Fenv = fresnelSchlick(NdotV, F0);
  vec3 iblSpec = envTint * Fenv * mix(0.10, 0.40, metallic) * (1.0 - roughness * 0.45);
  vec3 iblDiff = albedo * (1.0 - metallic) * ambCol * (0.28 + ambInt * 0.90);

  vec3 color = iblDiff + iblSpec + Lo;

  // Detect angled 3D bevel/crown facets (normal tilted away from flat +Z) for selective gold glints
  float bevelFactor = smoothstep(0.06, 0.38, length(geomNormal.xy));
  float glintBoost = mix(1.0, bevelHdrBoost, bevelFactor * metallic);

  // Apply Multi-Target Focus / Isolation smoothly
  float fNorm = clamp(focusWeight, 0.0, 1.0);
  float fHighlight = max(1.0, focusWeight);
  // Dimmed entities recede gracefully in both luminance and alpha; selected entities step forward
  float lumScale = mix(0.24, 1.0, fNorm) * mix(1.0, fHighlight, 0.85);
  float effHdrBoost = mix(1.0, hdrBoost * glintBoost, smoothstep(0.55, 1.0, focusWeight));
  if (focusWeight > 1.02) {
    effHdrBoost *= mix(1.0, 1.16, clamp((focusWeight - 1.0) / 0.25, 0.0, 1.0));
  }

  color *= lumScale * effHdrBoost;

  // Keep matte archival fine ink strictly below bloom threshold when hdrBoost <= 1.01
  if (hdrBoost <= 1.01 && metallic < 0.25 && focusWeight <= 1.02) {
    color = min(color, vec3(inkHdrCap));
  }
  // Gentle soft HDR specular knee on zoomed-out thin/metallic geometry so sub-pixel glints
  // never pop randomly above/below the UnrealBloomPass threshold during sky rotation!
  if (uMetersPerPixel > 0.00022 && hdrBoost <= 1.05 && focusWeight <= 1.02) {
    color = min(color, vec3(1.12));
  }
  // Soft zoomed-out star glare knee across ALL tiers so far-zoomed-out star twinkling stays calm & refined
  float zoomOutKnee = smoothstep(0.00022, 0.00050, uMetersPerPixel);
  if (zoomOutKnee > 0.001 && focusWeight <= 1.02) {
    float maxPeak = mix(2.80, 1.28, zoomOutKnee);
    float peak = max(max(color.r, color.g), color.b);
    if (peak > maxPeak) {
      color *= maxPeak / max(peak, 1e-4);
    }
  }

  FoilInkResult res;
  res.color = color;
  res.alpha = clamp(opacity * mix(0.28, 1.0, fNorm), 0.0, 1.0);
  return res;
}

/**
 * Apply Ahsoka Hologram suspended-gold-particle shimmer & Seatos cyan edge scatter
 * AND optional Retrograde ember-crimson shader transformation (for retrograde planets!).
 */
vec3 applyHoloAndRetrograde(
  vec3 color,
  vec3 worldPos,
  vec3 geomNormal,
  vec3 viewDir,
  float focusWeight,
  float holoMode,
  float holoShimmer,
  vec3 holoCyan,
  float timeSec,
  float retrograde
) {
  vec3 outCol = color;

  if (holoMode > 0.001) {
    float fNorm = clamp(focusWeight, 0.0, 1.0);
    // Serene, rock-steady molten gold self-luminance + delicate Seatos cyan rim scatter
    // (zero high-frequency animated noise crawl -> zero line/text flicker!)
    vec3 N = normalize(geomNormal);
    vec3 V = normalize(viewDir);
    float ndv = clamp(dot(N, V), 0.0, 1.0);
    float fres = pow(max(1.0 - ndv, 1e-4), 2.6);
    float staticWarmth = 0.96 + 0.08 * _inkValueNoise(worldPos.xy * 26.0);
    vec3 hotGold = vec3(1.0, 0.88, 0.58) * (0.14 + 0.08 * holoShimmer) * fNorm;
    vec3 cyanEdge = holoCyan * fres * 0.24 * fNorm;
    outCol = outCol * mix(1.0, staticWarmth, holoMode) + (hotGold + cyanEdge) * holoMode;
  }

  if (retrograde > 0.001) {
    // Calm, steady crimson-copper retrograde ember glow — strictly respects focusWeight dimming!
    float fNormRx = clamp(focusWeight, 0.0, 1.0);
    float pulse = 0.5 + 0.5 * sin(timeSec * 0.75);
    vec3 rxCore = mix(vec3(0.92, 0.28, 0.16), vec3(0.98, 0.42, 0.24), pulse * 0.45);
    vec3 rxHalo = mix(vec3(0.82, 0.18, 0.24), vec3(0.95, 0.34, 0.18), holoMode);
    float lum = max(max(outCol.r, outCol.g), outCol.b);
    float dimScale = mix(0.24, 1.0, fNormRx) * max(1.0, focusWeight);
    vec3 rxShaded = (rxCore * max(0.65 * dimScale, lum * 1.10) + rxHalo * (0.18 + 0.06 * pulse) * fNormRx);
    outCol = mix(outCol, rxShaded, clamp(retrograde, 0.0, 1.0));
  }

  return outCol;
}
`;

const SPHERE_INSTANCE_VERT = /* glsl */ `
attribute vec3 aSpherePos;
attribute float aScaleM;
attribute float aEntityIdx;
#ifdef USE_ALPHA_WEIGHT
attribute float aAlphaWeight;
#endif
#ifdef USE_STAR_PHOTOMETRY
attribute float aMag;
attribute float aBv;
#endif

uniform mat3 uSkyMatrix;
uniform vec2 uDiscCenter;
uniform float uDiscRadius;
uniform float uMetersPerPixel;
uniform float uApertureZoom;
uniform float uRefRadiusM;
uniform float uLayerZ;
uniform float uLayerZScale;
uniform float uSizeMultiplier;
#ifdef USE_STAR_PHOTOMETRY
uniform float uStarTier;
#endif

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vDiscUV;
varying float vEntityIdx;
varying float vAlphaWeight;
varying float vSubPixLocalR;
varying float vSubPixBlend;
#ifdef USE_STAR_PHOTOMETRY
varying float vMag;
varying float vBv;
#endif

void main() {
  vec3 enu = uSkyMatrix * aSpherePos;
  // Nadir guard: collapse geometry below horizon - 0.08 to avoid stereographic blowup
  if (enu.z < -0.08) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    vWorldPos = vec3(0.0);
    vWorldNormal = vec3(0.0, 0.0, 1.0);
    vDiscUV = vec2(2.0);
    vEntityIdx = aEntityIdx;
    vAlphaWeight = 0.0;
    vSubPixLocalR = 1.0;
    vSubPixBlend = 0.0;
    #ifdef USE_STAR_PHOTOMETRY
    vMag = aMag;
    vBv = aBv;
    #endif
    return;
  }

  vec2 discUV = vec2(-enu.x, enu.y) / (1.0 + max(enu.z, -0.5));
  vec2 centerXY = uDiscCenter + discUV * uDiscRadius;

  float rawScale = aScaleM * uSizeMultiplier;
  float rawRadiusM = rawScale * uRefRadiusM;
  float mpp = max(uMetersPerPixel, 1e-6);
  #ifdef USE_STAR_PHOTOMETRY
  float zoomClamped = clamp(uApertureZoom, 1.0, 6.0);
  float starZoomReveal = smoothstep(1.15, 3.20, zoomClamped);
  // Gently tame Tier 1-2 physical scale growth above 1.85x zoom so zoomed-in bright stars
  // stay crisp jewels without bloating (clamped >= 0.78 so ray tips always clear paper knockouts)
  float brightStarMask = 1.0 - smoothstep(1.25, 2.75, aMag);
  float hiZoomTame = max(0.78, pow(max(1.0, zoomClamped / 1.85), -0.34 * brightStarMask));
  // Subtle pinpoint presence lift for faint Tier 4-5 catalog stars as zoom deepens
  float faintStarLift = 1.0 + 0.20 * starZoomReveal * smoothstep(3.45, 4.85, aMag);
  rawRadiusM *= hiZoomTame * faintStarLift;
  #endif
  // Smoothly flatten pyramid crown normals toward +Z when zoomed out so rotating stars never flash GGX fireflies
  float starNormFlat = smoothstep(0.00014, 0.00042, mpp);
  // Sub-pixel star Nyquist anti-shimmer floor (1.48 device px when zoomed out) + Gaussian AA edge
  // so dense Tier-4/5 clusters (Perseus, Cassiopeia, Milky Way) never crawl across pixel centers!
  float minRadiusM = mpp * mix(0.85, 1.48, starNormFlat);
  float effRadiusM = max(rawRadiusM, minRadiusM);
  float sXY = effRadiusM / max(uRefRadiusM, 1e-6);
  float linRatio = clamp(rawRadiusM / max(effRadiusM, 1e-7), 0.0, 1.0);
  float subPixCov = clamp(linRatio * linRatio * 1.65, 0.08, 1.0);
  #ifdef USE_STAR_PHOTOMETRY
  float faintCovW = smoothstep(3.15, 4.75, aMag);
  subPixCov = mix(subPixCov, clamp(pow(linRatio, 1.32) * 1.90, 0.24, 1.0), starZoomReveal * faintCovW);
  #endif
  float sZ = max(uLayerZScale, 0.05);
  vec3 localPos = vec3(
    centerXY + position.xy * sXY,
    uLayerZ + position.z * sZ
  );

  // Inverse-transpose normal transform for non-uniform (sXY, sXY, sZ) facet relief
  vec3 scaledNormal = normalize(vec3(
    normal.x / max(sXY, 1e-5),
    normal.y / max(sXY, 1e-5),
    normal.z / sZ
  ));
  float smallStarBias = 1.0 - smoothstep(mpp * 2.2, mpp * 5.0, rawRadiusM);
  scaledNormal = normalize(mix(scaledNormal, vec3(0.0, 0.0, 1.0), starNormFlat * mix(0.72, 0.99, smallStarBias)));

  vec4 wp = modelMatrix * vec4(localPos, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * scaledNormal);
  vDiscUV = (wp.xy - uDiscCenter) / uDiscRadius;
  vEntityIdx = aEntityIdx;
  vSubPixLocalR = length(position.xy) / max(uRefRadiusM, 1e-6);
  vSubPixBlend = 1.0 - smoothstep(0.45, 0.95, linRatio);
  #ifdef USE_ALPHA_WEIGHT
    vAlphaWeight = aAlphaWeight * subPixCov;
  #else
    vAlphaWeight = subPixCov;
  #endif
  #ifdef USE_STAR_PHOTOMETRY
    vMag = aMag;
    vBv = aBv;
  #endif

  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

function buildSheetVertShader(entityAttrName = "aEntityIdx", useMeshTransformZ = false) {
  return /* glsl */ `
#ifdef USE_ENTITY_ATTR
attribute float ${entityAttrName};
#endif

uniform vec2 uDiscCenter;
uniform float uDiscRadius;
uniform float uLayerZ;
uniform float uLayerZScale;
uniform float uEntityDefault;
uniform float uMetersPerPixel;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vDiscUV;
varying float vEntityIdx;
varying float vAlphaWeight;
varying float vSubPixLocalR;
varying float vSubPixBlend;

void main() {
  float zoomOutFade = smoothstep(0.00018, 0.00046, uMetersPerPixel);
  ${useMeshTransformZ
    ? `
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  // Exact inverse-transpose for non-uniform Z emboss scaling on Track 3 meshes
  vec3 colScale = vec3(
    length(modelMatrix[0].xyz),
    length(modelMatrix[1].xyz),
    length(modelMatrix[2].xyz)
  );
  vec3 invScaleN = normal / max(colScale * colScale, vec3(1e-5));
  vec3 rawN = normalize(mat3(modelMatrix) * invScaleN);
  vWorldNormal = normalize(mix(rawN, vec3(0.0, 0.0, 1.0), zoomOutFade * 0.72));
  `
    : `
  float sZ = max(uLayerZScale, 0.05);
  vec3 localPos = vec3(position.xy, uLayerZ + position.z * sZ);
  vec3 scaledNormal = normalize(vec3(normal.x, normal.y, normal.z / sZ));
  vec4 wp = modelMatrix * vec4(localPos, 1.0);
  vWorldPos = wp.xyz;
  vec3 rawN = normalize(mat3(modelMatrix) * scaledNormal);
  vWorldNormal = normalize(mix(rawN, vec3(0.0, 0.0, 1.0), zoomOutFade * 0.72));
  `}
  vDiscUV = (wp.xy - uDiscCenter) / uDiscRadius;
  #ifdef USE_ENTITY_ATTR
    vEntityIdx = ${entityAttrName};
  #else
    vEntityIdx = uEntityDefault;
  #endif
  vAlphaWeight = 1.0;
  vSubPixLocalR = 0.0;
  vSubPixBlend = 0.0;

  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;
}

const FOIL_INK_FRAG = /* glsl */ `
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
uniform float uUseFocus;
uniform float uFocusFloor;
uniform float uMetersPerPixel;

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
uniform float uRetrograde;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vDiscUV;
varying float vEntityIdx;
varying float vAlphaWeight;
varying float vSubPixLocalR;
varying float vSubPixBlend;
#ifdef USE_STAR_PHOTOMETRY
uniform float uStarSpectralMix;
uniform float uStarVeil;
uniform float uApertureZoom;
uniform vec3 uPaperBaseColor;
uniform vec2 uPlanetMaskPos[10];
uniform int uPlanetMaskCount;
uniform float uPlanetMaskRadius;
uniform float uPlanetMaskStrength;
varying float vMag;
varying float vBv;

vec3 bvToSpectralLinear(float bv) {
  float c = clamp(bv, -0.35, 1.95);
  vec3 colOB = vec3(0.46, 0.72, 1.00); // Sapphire blue O/B
  vec3 colA  = vec3(0.95, 0.97, 1.00); // Diamond white A
  vec3 colFG = vec3(1.00, 0.90, 0.66); // Warm gold F/G
  vec3 colK  = vec3(1.00, 0.64, 0.30); // Amber-orange K
  vec3 colM  = vec3(0.98, 0.36, 0.18); // Ruby M
  if (c < 0.12) {
    return mix(colOB, colA, smoothstep(-0.32, 0.12, c));
  } else if (c < 0.68) {
    return mix(colA, colFG, smoothstep(0.12, 0.68, c));
  } else if (c < 1.32) {
    return mix(colFG, colK, smoothstep(0.68, 1.32, c));
  }
  return mix(colK, colM, smoothstep(1.32, 1.88, c));
}
#endif
#ifdef USE_PLANET_MASK
uniform float uEclipticVeil;
uniform float uGreatCircleVeil;
uniform vec2 uPlanetMaskPos[10];
uniform int uPlanetMaskCount;
uniform float uPlanetMaskRadius;
uniform float uPlanetMaskStrength;
#endif

${FOIL_INK_SHADING_GLSL}

void main() {
  // Smooth circular disc clip for sky layers (uClipR > 5.0 disables clip for frame/title furniture)
  float clipMask = 1.0;
  if (uClipR < 5.0) {
    float r = length(vDiscUV);
    if (r > uClipR + 0.004) discard;
    clipMask = 1.0 - smoothstep(uClipR - 0.002, uClipR + 0.003, r);
  }

  float focusW = 1.0;
  if (uUseFocus > 0.5) {
    focusW = sampleFocusWeight(uFocusTex, uFocusActive, vEntityIdx);
    focusW = max(focusW, uFocusFloor);
  }

  vec3 effBaseColor = uBaseColor;
  // Smooth Gaussian AA edge exclusively on sub-pixel expanded pinpoint stars (preserves razor-sharp Mag 1-3 sunbursts!)
  float subPixEdge = mix(1.0, exp(-2.8 * vSubPixLocalR * vSubPixLocalR) * (1.0 - smoothstep(0.75, 1.0, vSubPixLocalR)), vSubPixBlend);
  float effOpacity = uOpacity * vAlphaWeight * subPixEdge * clipMask;
  float effHdrBoost = uHdrBoost;
  #ifdef USE_STAR_PHOTOMETRY
  {
    if (uStarVeil < 0.004) discard;
    float mC = clamp(vMag, -1.5, 6.0);
    float zoomReveal = smoothstep(1.15, 3.20, clamp(uApertureZoom, 1.0, 6.0));
    float faintMask = smoothstep(3.25, 5.25, mC);
    // Light archival paper detection (e.g. ARCHIVAL_SUN parchment where dark ink sits on bright paper)
    float paperLum = dot(uPaperBaseColor, vec3(0.2126, 0.7152, 0.0722));
    float isLightPaper = smoothstep(0.32, 0.52, paperLum);
    vec3 specCol = bvToSpectralLinear(vBv);
    effBaseColor = mix(uBaseColor, specCol, clamp(uStarSpectralMix, 0.0, 1.0));
    float starLum = clamp(pow(2.511886, -0.26 * (mC - 1.5)), 0.30, 1.85);
    // Dark themes: progressively lift faint Tier 4-5 pinpoint luminance as user zooms in
    // Light Archival Sun theme: deepen/sharpen espresso ink cleanly rather than washing it out
    float darkFaintLift = mix(1.0, 1.0 + 0.56 * faintMask, zoomReveal * (1.0 - isLightPaper));
    float lightInkSharpen = mix(1.0, 0.68, zoomReveal * faintMask);
    starLum = mix(starLum * darkFaintLift, min(starLum, lightInkSharpen), isLightPaper);
    float faintAlphaFloor = mix(0.50, mix(0.94, 0.96, isLightPaper), zoomReveal);
    float starAlpha = mix(1.0, faintAlphaFloor, smoothstep(3.5, 5.5, mC));
    // Strict ascending edges (-1.10 < 1.25): GLSL ES 3.0 / Metal UB when edge0 >= edge1!
    // Also calm beaconLift smoothly when zoomed far out so distant star glare never strobes.
    float zoomDamp = 1.0 - 0.62 * smoothstep(0.00022, 0.00052, uMetersPerPixel);
    float beaconLift = 1.0 + 0.42 * zoomDamp * (1.0 - smoothstep(-1.10, 1.25, mC))
      + 0.14 * zoomReveal * faintMask * (1.0 - isLightPaper);
    // Softly dim bright background stars immediately surrounding visible planets (e.g. Mercury/Sun)
    float planetCalm = 1.0;
    if (uPlanetMaskCount > 0 && uPlanetMaskStrength > 0.005) {
      float rInner = uPlanetMaskRadius * 0.42;
      float rOuter = uPlanetMaskRadius * 1.35;
      for (int pi = 0; pi < 10; pi++) {
        if (pi >= uPlanetMaskCount) break;
        float pd = length(vWorldPos.xy - uPlanetMaskPos[pi]);
        float clearW = smoothstep(rInner, rOuter, pd);
        planetCalm = min(planetCalm, mix(1.0 - uPlanetMaskStrength * 0.78, 1.0, clearW));
      }
    }
    effBaseColor *= starLum * mix(0.65, 1.0, planetCalm);
    effOpacity *= starAlpha * uStarVeil * planetCalm;
    effHdrBoost *= beaconLift * mix(0.55, 1.0, planetCalm);
  }
  #endif
  #ifdef USE_PLANET_MASK
  {
    // Respect veil dimming on Ecliptic (121) vs Equator/Meridian (122/123)
    bool isEcl = abs(vEntityIdx - 121.0) < 0.5;
    float gcVeil = isEcl ? uEclipticVeil : uGreatCircleVeil;
    effOpacity *= gcVeil;
    // Gently feather/dim the Ecliptic & great circles directly underneath visible planets
    if (uPlanetMaskCount > 0 && uPlanetMaskStrength > 0.005) {
      float rIn = uPlanetMaskRadius * 0.38;
      float rOut = uPlanetMaskRadius * 1.28;
      float gcCalm = 1.0;
      for (int pi = 0; pi < 10; pi++) {
        if (pi >= uPlanetMaskCount) break;
        float pd = length(vWorldPos.xy - uPlanetMaskPos[pi]);
        float cw = smoothstep(rIn, rOut, pd);
        gcCalm = min(gcCalm, mix(1.0 - uPlanetMaskStrength * 0.88, 1.0, cw));
      }
      effOpacity *= gcCalm;
    }
    if (effOpacity < 0.008) discard;
  }
  #endif

  vec3 viewDir = normalize(cameraPosition - vWorldPos);
  float effRoughness = clamp(uRoughness + 0.22 * smoothstep(0.00022, 0.00050, uMetersPerPixel), 0.08, 0.96);
  FoilInkResult res = shadeFoilOrInk(
    vWorldPos,
    normalize(vWorldNormal),
    viewDir,
    effBaseColor,
    uMetallic,
    effRoughness,
    effOpacity,
    uInkGrainStrength,
    uMicroBumpStrength,
    effHdrBoost,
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
    uRetrograde
  );
  // Post-holo zoomed-out HDR cap so holo additive lift never pushes far-zoomed stars into harsh glare
  float postZoomT = smoothstep(0.00022, 0.00052, uMetersPerPixel);
  if (postZoomT > 0.001 && focusW <= 1.02) {
    float postPeakCap = mix(2.90, 1.32, postZoomT);
    float p = max(max(finalCol.r, finalCol.g), finalCol.b);
    if (p > postPeakCap) {
      finalCol *= postPeakCap / max(p, 1e-4);
    }
  }
  gl_FragColor = vec4(max(finalCol, vec3(0.0)), res.alpha);
}
`;

/**
 * Factory for custom foil/ink `ShaderMaterial`.
 *
 * @param {object} sharedUniforms - Shared block from `createSharedRenderUniforms`
 * @param {object} options
 * @param {'sphere'|'sheet'} [options.projectionMode='sheet']
 * @param {string} [options.name]
 * @param {number[]} [options.baseRgb] - Initial linear RGB triplet
 * @param {number} [options.opacity=1.0]
 * @param {number} [options.hdrBoost=1.0]
 * @param {number} [options.clipR=10.0]
 * @param {number} [options.layerZ=0.0001]
 * @param {number} [options.layerZScale=1.0]
 * @param {number} [options.entityDefault=0]
 * @param {boolean} [options.useEntityAttribute=false]
 * @param {boolean} [options.useAlphaWeight=false]
 * @param {boolean} [options.useFocus=true]
 * @param {number} [options.focusFloor=0.0] - Minimum focus weight (e.g. 0.58 for frame/neatline!)
 * @param {boolean} [options.useGlobalMetallic=true]
 * @param {number} [options.metallicOverride]
 * @param {number} [options.roughnessOverride]
 */
export function createFoilInkMaterial(sharedUniforms, options = {}) {
  const isSphere = options.projectionMode === "sphere";
  const baseRgb = options.baseRgb || [0.75, 0.70, 0.58];
  const baseColor = new THREE.Color().setRGB(
    baseRgb[0],
    baseRgb[1],
    baseRgb[2],
    THREE.LinearSRGBColorSpace
  );

  const defines = {};
  if (!isSphere && options.useEntityAttribute) {
    defines.USE_ENTITY_ATTR = "";
  }
  if (isSphere && options.useAlphaWeight) {
    defines.USE_ALPHA_WEIGHT = "";
  }
  if (isSphere && options.useStarPhotometry) {
    defines.USE_STAR_PHOTOMETRY = "";
  }
  if (!isSphere && options.usePlanetMask) {
    defines.USE_PLANET_MASK = "";
  }

  const useGlobalMetallic = options.useGlobalMetallic !== false;
  const entityAttrName = options.entityAttrName || "aEntityIdx";
  const useMeshTransformZ = Boolean(options.useMeshTransformZ);

  const material = new THREE.ShaderMaterial({
    name: options.name || (isSphere ? "Mat_FoilInk_Sphere" : "Mat_FoilInk_Sheet"),
    defines,
    uniforms: {
      // Shared global uniforms
      uSkyMatrix: sharedUniforms.uSkyMatrix,
      uDiscCenter: sharedUniforms.uDiscCenter,
      uDiscRadius: sharedUniforms.uDiscRadius,
      uMetersPerPixel: options.metersPerPixelUniform || sharedUniforms.uMetersPerPixel,
      uApertureZoom: sharedUniforms.uApertureZoom || { value: 1.0 },
      uFocusTex: sharedUniforms.uFocusTex,
      uFocusActive: sharedUniforms.uFocusActive,
      uMetallic: useGlobalMetallic
        ? sharedUniforms.uMetallic
        : { value: options.metallicOverride ?? 0.0 },
      uRoughness: useGlobalMetallic
        ? sharedUniforms.uRoughness
        : { value: options.roughnessOverride ?? 0.88 },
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

      // Per-material uniforms
      uRetrograde: { value: options.retrograde ?? 0.0 },
      uBaseColor: { value: baseColor },
      uOpacity: { value: options.opacity ?? 1.0 },
      uHdrBoost: { value: options.hdrBoost ?? 1.0 },
      uClipR: { value: options.clipR ?? (isSphere ? SHEET.starClipR : 10.0) },
      uLayerZ: { value: options.layerZ ?? 0.0001 },
      uLayerZScale: { value: options.layerZScale ?? 1.0 },
      uSizeMultiplier: { value: options.sizeMultiplier ?? 1.0 },
      uRefRadiusM: { value: options.refRadiusM ?? 1.0 },
      uEntityDefault: { value: options.entityDefault ?? 0 },
      uUseFocus: { value: options.useFocus !== false ? 1.0 : 0.0 },
      uFocusFloor: { value: options.focusFloor ?? 0.0 },
      ...(isSphere && options.useStarPhotometry
        ? {
            uStarTier: { value: options.starTier ?? 5 },
            uStarSpectralMix: { value: options.spectralMix ?? 0.45 },
            uStarVeil: sharedUniforms.uStarVeil,
            uPaperBaseColor: sharedUniforms.uPaperBaseColor,
            uPlanetMaskPos: sharedUniforms.uPlanetMaskPos,
            uPlanetMaskCount: sharedUniforms.uPlanetMaskCount,
            uPlanetMaskRadius: sharedUniforms.uPlanetMaskRadius,
            uPlanetMaskStrength: sharedUniforms.uPlanetMaskStrength,
          }
        : {}),
      ...(!isSphere && options.usePlanetMask
        ? {
            uEclipticVeil: sharedUniforms.uEclipticVeil,
            uGreatCircleVeil: sharedUniforms.uGreatCircleVeil,
            uPlanetMaskPos: sharedUniforms.uPlanetMaskPos,
            uPlanetMaskCount: sharedUniforms.uPlanetMaskCount,
            uPlanetMaskRadius: sharedUniforms.uPlanetMaskRadius,
            uPlanetMaskStrength: sharedUniforms.uPlanetMaskStrength,
          }
        : {}),
    },
    vertexShader: isSphere
      ? SPHERE_INSTANCE_VERT
      : buildSheetVertShader(entityAttrName, useMeshTransformZ),
    fragmentShader: FOIL_INK_FRAG,
    transparent: true,
    depthWrite: options.depthWrite ?? true,
    depthTest: true,
    side: options.side ?? THREE.FrontSide,
    forceSinglePass: true,
  });

  return material;
}
