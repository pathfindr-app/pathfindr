/**
 * Map of the Heavens — Mode B: True First-Person 3D Sky Dome & Live Camera AR Overlay
 * ===================================================================================
 * Renders the complete J2000 celestial sphere around an observer at (0, 0, 0) in ENU
 * coordinates (+X = East, +Y = North, +Z = Up), supporting both:
 *   - Dark Sky Dome mode (themed across all 6 Pathfindr presets + ground shadow alt < -1 deg)
 *   - Transparent Live Camera AR Overlay over `<video id="sky-sight-ar-video">`
 *
 * Zero-rebuild 60fps time-scrubbing via `uSkyMatrix` / `uEqToEnuMatrix` uniforms,
 * 5-tier faceted star jewelry, engraved sphere-tangent constellation ribbons, Milky Way
 * stipples, sculpted Crescent Moon, ringed Saturn, solar corona, ecliptic/equator arcs,
 * engraved brass horizon compass ring, and multi-target GPU focus/trace isolation.
 *
 * Strictly isolated under `heavens/src/render/sky-sight-dome.js`.
 */

import * as THREE from "../../../vendor/three.module.js";
import {
  ENTITY_SLOTS,
  createFocusController,
} from "../contracts.js";
import {
  buildFacetedStarGeometry,
  parseStarsInput,
  starRadiusM,
} from "./star-meshes.js";
import { parseConstellationsInput } from "./constellation-layer.js";
import { parseMilkyWayInput } from "./milkyway-layer.js";
import {
  buildEngravedPlanetGeometry,
  buildLunarMedalGeometry,
  buildOuterPlanetGeometry,
  buildSaturnGeometry,
  buildSunGeometry,
} from "./planet-meshes.js";
import {
  DEFAULT_PRESET_ID,
  lerpPresetState,
  resolvePresetState,
} from "./presets.js";
import {
  createFocusDataTexture,
  uploadFocusWeights,
} from "./shaders/foil-ink.glsl.js";
import { toFiniteNumberOrNull } from "../ephemeris/compass-engine.js";
import { buildEqToEnuMatrix } from "../ephemeris/ephemeris.js";

const DEG2RAD = Math.PI / 180.0;
const RAD2DEG = 180.0 / Math.PI;

// Concentric spherical shell radii (camera sits at origin (0,0,0), near=0.1, far=300)
const R_DOME = 120.0;
const R_MW = 100.0;
const R_CON = 98.0;
const R_CON_LABEL = 97.2;
const R_ARC = 96.0;
const R_STAR = 95.0;
const R_BODY = 90.0;
const R_HORIZON = 88.0;
const R_GROUND = 87.0;

// Angular scale converting sheet-meter star radii to sphere angular radians
const STAR_ANGULAR_SCALE = 3.35;
const STAR_TIER_CROWN_SCALE = 1.35;

const SKY_VEIL_WEIGHTS = Object.freeze({
  figures: 1.0,
  veiled: 0.24,
  stars: 0.0,
  planets: 0.0,
});

const CON_WEIGHT_RAD = [0.00145, 0.00105, 0.00072];

const PLANET_TINTS_LINEAR = Object.freeze({
  Sun: [1.0, 0.84, 0.42],
  Moon: [0.98, 0.96, 0.90],
  Mercury: [0.82, 0.84, 0.88],
  Venus: [1.0, 0.95, 0.82],
  Mars: [0.98, 0.50, 0.32],
  Jupiter: [0.98, 0.86, 0.68],
  Saturn: [0.96, 0.82, 0.54],
  Uranus: [0.58, 0.88, 0.94],
  Neptune: [0.44, 0.68, 0.98],
  Pluto: [0.82, 0.72, 0.64],
});

const ALLOWED_PLANET_NAMES = new Set([
  "Sun",
  "Moon",
  "Mercury",
  "Venus",
  "Mars",
  "Jupiter",
  "Saturn",
  "Uranus",
  "Neptune",
  "Pluto",
]);

const OUTER_PLANET_NAMES = new Set(["Uranus", "Neptune", "Pluto"]);

const PLANET_PRIORITY = Object.freeze({
  Moon: 100,
  Sun: 95,
  Venus: 85,
  Jupiter: 80,
  Saturn: 75,
  Mars: 70,
  Mercury: 60,
  Uranus: 40,
  Neptune: 35,
  Pluto: 30,
});

// ---------------------------------------------------------------------------
// Shared GLSL Building Blocks (WebGL2 GLSL ES 3.0 compatible via ShaderMaterial)
// ---------------------------------------------------------------------------

const SAFE_MATH_GLSL = /* glsl */ `
vec3 safeNormalize(vec3 v, vec3 fallback) {
  float len = length(v);
  return len > 1e-6 ? v / len : fallback;
}

void buildEnuTangentBasis(vec3 enu, out vec3 tangentEast, out vec3 tangentUp) {
  vec3 refUp = abs(enu.z) < 0.995 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
  tangentEast = safeNormalize(cross(enu, refUp), vec3(1.0, 0.0, 0.0));
  tangentUp = safeNormalize(cross(tangentEast, enu), vec3(0.0, 0.0, 1.0));
}
`;

const FOCUS_SAMPLE_GLSL = /* glsl */ `
float sampleFocusTex(sampler2D tex, float activeMix, float entityIdx) {
  if (activeMix < 0.001) return 1.0;
  float clampedIdx = clamp(floor(entityIdx + 0.5), 0.0, 255.0);
  float u = (clampedIdx + 0.5) / 256.0;
  float w = texture2D(tex, vec2(u, 0.5)).r;
  return mix(1.0, w, clamp(activeMix, 0.0, 1.0));
}

float sampleTraceTex(sampler2D traceTex, float traceActive, float entityIdx) {
  if (traceActive < 0.001) return 0.0;
  float clampedIdx = clamp(floor(entityIdx + 0.5), 0.0, 255.0);
  float u = (clampedIdx + 0.5) / 256.0;
  return texture2D(traceTex, vec2(u, 0.5)).r * clamp(traceActive, 0.0, 1.0);
}
`;

const BV_PHOTOMETRY_GLSL = /* glsl */ `
vec3 bvToSpectralLinear(float bv) {
  float c = clamp(bv, -0.35, 1.95);
  vec3 colOB = vec3(0.46, 0.72, 1.00);
  vec3 colA  = vec3(0.95, 0.97, 1.00);
  vec3 colFG = vec3(1.00, 0.90, 0.66);
  vec3 colK  = vec3(1.00, 0.64, 0.30);
  vec3 colM  = vec3(0.98, 0.36, 0.18);
  if (c < 0.12) {
    return mix(colOB, colA, smoothstep(-0.32, 0.12, c));
  } else if (c < 0.68) {
    return mix(colA, colFG, smoothstep(0.12, 0.68, c));
  } else if (c < 1.32) {
    return mix(colFG, colK, smoothstep(0.68, 1.32, c));
  }
  return mix(colK, colM, smoothstep(1.32, 1.88, c));
}
`;

const NOISE_3D_GLSL = /* glsl */ `
float hash31(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}

float valueNoise3D(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);

  float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
  float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash31(i + vec3(1.0, 1.0, 1.0));

  float nx00 = mix(n000, n100, u.x);
  float nx10 = mix(n010, n110, u.x);
  float nx01 = mix(n001, n101, u.x);
  float nx11 = mix(n011, n111, u.x);

  float nxy0 = mix(nx00, nx10, u.y);
  float nxy1 = mix(nx01, nx11, u.y);
  return mix(nxy0, nxy1, u.z);
}

float fbm3D(vec3 p) {
  float sum = 0.0;
  float amp = 0.55;
  float norm = 0.0;
  for (int i = 0; i < 4; i++) {
    sum += amp * valueNoise3D(p);
    norm += amp;
    p = p * 2.04 + vec3(11.3, 17.7, 23.1);
    amp *= 0.52;
  }
  return sum / max(norm, 1e-4);
}
`;

// ---------------------------------------------------------------------------
// Coordinate & Input Normalization Helpers
// ---------------------------------------------------------------------------

/**
 * Convert Azimuth (deg clockwise from North) & Altitude (deg above horizon)
 * to ENU unit vector (+X = East, +Y = North, +Z = Up).
 */
export function azAltToEnu(azDeg, altDeg, out = null) {
  const azVal = toFiniteNumberOrNull(azDeg);
  const altVal = toFiniteNumberOrNull(altDeg);
  if (azVal === null || altVal === null) return null;
  const az = azVal * DEG2RAD;
  const alt = altVal * DEG2RAD;
  const ca = Math.cos(alt);
  const ex = ca * Math.sin(az);
  const ey = ca * Math.cos(az);
  const ez = Math.sin(alt);
  if (out && typeof out.set === "function") {
    return out.set(ex, ey, ez);
  }
  return [ex, ey, ez];
}

function setColorFromLinearRgb(colorObj, rgb) {
  colorObj.setRGB(
    rgb[0] ?? 0,
    rgb[1] ?? 0,
    rgb[2] ?? 0,
    THREE.LinearSRGBColorSpace
  );
  return colorObj;
}

function linearRgbToCssHex(rgb) {
  const toSrgbByte = (c) => {
    const v = Math.max(0, Math.min(1, c));
    const srgb = v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
    return Math.round(Math.max(0, Math.min(1, srgb)) * 255)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${toSrgbByte(rgb[0])}${toSrgbByte(rgb[1])}${toSrgbByte(rgb[2])}`;
}

function normalizeSkyVeilMode(mode) {
  if (mode === "veiled" || mode === "stars" || mode === "planets" || mode === "figures") {
    return mode;
  }
  return "figures";
}

function buildDefaultLookQuaternion(azDeg = 215.0, altDeg = 28.0) {
  const forward = azAltToEnu(azDeg, altDeg, new THREE.Vector3()).normalize();
  const worldUp = new THREE.Vector3(0, 0, 1);
  const camBack = forward.clone().negate();
  const camRight = new THREE.Vector3().crossVectors(worldUp, camBack).normalize();
  const camUp = new THREE.Vector3().crossVectors(camBack, camRight).normalize();
  const mat = new THREE.Matrix4().makeBasis(camRight, camUp, camBack);
  return new THREE.Quaternion().setFromRotationMatrix(mat).normalize();
}

const _tmpRefUp = new THREE.Vector3();
const _tmpEast = new THREE.Vector3();
const _tmpUp = new THREE.Vector3();
const _tmpNegEnu = new THREE.Vector3();
const _tmpBasisMat = new THREE.Matrix4();

function orientBasisToOrigin(enuVec, outQuat) {
  const refUp =
    Math.abs(enuVec.z) < 0.995
      ? _tmpRefUp.set(0, 0, 1)
      : _tmpRefUp.set(0, 1, 0);
  _tmpEast.crossVectors(enuVec, refUp).normalize();
  _tmpUp.crossVectors(_tmpEast, enuVec).normalize();
  _tmpNegEnu.copy(enuVec).negate();
  _tmpBasisMat.makeBasis(_tmpEast, _tmpUp, _tmpNegEnu);
  outQuat.setFromRotationMatrix(_tmpBasisMat);
  return outQuat;
}

/**
 * Create a high-DPI crisp `EB Garamond` CanvasTexture billboard sprite.
 * White glyph ink with subtle dark halo enables clean preset tinting via `material.color`.
 */
function createBillboardLabelSprite({
  text,
  fontPx = 40,
  italic = false,
  letterSpacingPx = 1.5,
  worldHeight = 2.0,
  fontWeight = "400",
  renderOrder = 45,
}) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const fontSpec = `${italic ? "italic " : ""}${fontWeight} ${fontPx}px "EB Garamond", Georgia, "Times New Roman", serif`;

  let textWidth = 0;
  const charWidths = new Array(text.length);
  if (ctx) {
    ctx.font = fontSpec;
    for (let i = 0; i < text.length; i++) {
      const w = ctx.measureText(text[i]).width;
      charWidths[i] = w;
      textWidth += w + (i < text.length - 1 ? letterSpacingPx : 0);
    }
  } else {
    for (let i = 0; i < text.length; i++) {
      const w = fontPx * 0.58;
      charWidths[i] = w;
      textWidth += w + (i < text.length - 1 ? letterSpacingPx : 0);
    }
  }

  const padX = Math.ceil(fontPx * 0.36);
  const padY = Math.ceil(fontPx * 0.24);
  const width = Math.max(48, Math.ceil(textWidth + padX * 2));
  const height = Math.max(36, Math.ceil(fontPx * 1.25 + padY * 2));
  canvas.width = width;
  canvas.height = height;

  if (ctx) {
    ctx.clearRect(0, 0, width, height);
    ctx.font = fontSpec;
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";

    const drawChars = (strokeMode) => {
      let cursorX = width * 0.5 - textWidth * 0.5;
      const centerY = height * 0.5;
      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        const cw = charWidths[i];
        const xMid = cursorX + cw * 0.5;
        if (strokeMode) {
          ctx.strokeText(ch, xMid, centerY);
        } else {
          ctx.fillText(ch, xMid, centerY);
        }
        cursorX += cw + letterSpacingPx;
      }
    };

    ctx.lineJoin = "round";
    ctx.lineWidth = Math.max(2.8, fontPx * 0.14);
    ctx.strokeStyle = "rgba(3, 5, 10, 0.90)";
    ctx.shadowColor = "rgba(3, 5, 10, 0.92)";
    ctx.shadowBlur = Math.max(5, fontPx * 0.18);
    drawChars(true);

    ctx.shadowBlur = 0;
    ctx.fillStyle = "#ffffff";
    drawChars(false);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;

  const material = new THREE.SpriteMaterial({
    map: texture,
    color: new THREE.Color(0xffffff),
    transparent: true,
    opacity: 1.0,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });

  const sprite = new THREE.Sprite(material);
  const aspect = width / height;
  sprite.scale.set(worldHeight * aspect, worldHeight, 1.0);
  sprite.renderOrder = renderOrder;
  sprite.frustumCulled = false;

  return {
    sprite,
    material,
    texture,
    canvas,
    baseScaleX: worldHeight * aspect,
    baseScaleY: worldHeight,
  };
}

// ---------------------------------------------------------------------------
// 1. Sky Dome Backdrop Sphere & Ground Shadow Hemisphere
// ---------------------------------------------------------------------------

function createDomeBackdropLayer(sharedUniforms, presetState) {
  const domeGeo = new THREE.SphereGeometry(R_DOME, 48, 32);
  const domeMat = new THREE.ShaderMaterial({
    name: "Mat_SkySight_DomeBackdrop",
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    transparent: false,
    uniforms: {
      uPaperBase: { value: setColorFromLinearRgb(new THREE.Color(), presetState.paper.baseRgb) },
      uPaperMottle: { value: setColorFromLinearRgb(new THREE.Color(), presetState.paper.mottleRgb) },
      uPaperBackdrop: { value: setColorFromLinearRgb(new THREE.Color(), presetState.paper.backdropRgb) },
      uHoloMode: sharedUniforms.uHoloMode,
      uHoloDeep: { value: setColorFromLinearRgb(new THREE.Color(), presetState.holo.nebulaDeepRgb) },
      uHoloMid: { value: setColorFromLinearRgb(new THREE.Color(), presetState.holo.nebulaMidRgb) },
      uHoloBright: { value: setColorFromLinearRgb(new THREE.Color(), presetState.holo.nebulaBrightRgb) },
      uHoloMaxLum: { value: presetState.holo.nebulaMaxLum ?? 0.16 },
      uPaperMaxLum: { value: presetState.paper.maxLum ?? 0.18 },
      uTime: sharedUniforms.uTime,
      uSkyMatrix: sharedUniforms.uSkyMatrix,
    },
    vertexShader: /* glsl */ `
      varying vec3 vDirEnu;
      void main() {
        vDirEnu = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform vec3 uPaperBase;
      uniform vec3 uPaperMottle;
      uniform vec3 uPaperBackdrop;
      uniform float uHoloMode;
      uniform vec3 uHoloDeep;
      uniform vec3 uHoloMid;
      uniform vec3 uHoloBright;
      uniform float uHoloMaxLum;
      uniform float uPaperMaxLum;
      uniform float uTime;
      uniform mat3 uSkyMatrix;

      varying vec3 vDirEnu;

      ${NOISE_3D_GLSL}

      void main() {
        vec3 dir = normalize(vDirEnu);
        float alt = clamp(dir.z, -1.0, 1.0);

        // Zenith-to-horizon archival atmospheric gradient
        float zenithT = smoothstep(0.05, 0.88, alt);
        float horizonGlow = exp(-pow(max(alt + 0.02, 0.0) / 0.24, 2.0));
        vec3 skyCol = mix(uPaperBase * 0.82, uPaperBackdrop * 0.85, zenithT);
        skyCol = mix(skyCol, uPaperMottle * 0.72, horizonGlow * 0.42);

        // Subtle 3D atmospheric cotton-rag grain (zero banding, zero polar seam)
        float microGrain = valueNoise3D(dir * 64.0);
        skyCol *= 0.94 + 0.12 * microGrain;

        // Ground darkness beneath horizon
        float underground = 1.0 - smoothstep(-0.14, 0.02, alt);
        skyCol = mix(skyCol, uPaperBackdrop * 0.36, underground * 0.82);

        // Holo / nebula atmospheric wisps for Ahsoka, Rose Amethyst, Dune Tarot, Emerald
        if (uHoloMode > 0.001) {
          vec3 celDir = vec3(
            dot(uSkyMatrix[0], dir),
            dot(uSkyMatrix[1], dir),
            dot(uSkyMatrix[2], dir)
          );
          float t = uTime * 0.015;
          vec3 p1 = celDir * 2.3 + vec3(t * 0.25, -t * 0.15, 0.0);
          float wisp1 = fbm3D(p1);
          float wisp2 = fbm3D(celDir * 4.8 - vec3(wisp1 * 0.7) + vec3(4.2, 8.1, 1.7));
          float energy = clamp(wisp1 * 0.65 + wisp2 * 0.35, 0.0, 1.0);
          float cloud = smoothstep(0.30, 0.80, energy);

          vec3 nebCol = mix(uHoloDeep, uHoloMid, smoothstep(0.05, 0.58, cloud));
          nebCol = mix(nebCol, uHoloBright, smoothstep(0.48, 0.95, cloud) * 0.78);
          nebCol = mix(nebCol, uHoloBright * 0.62, horizonGlow * 0.28);
          nebCol = mix(nebCol, uHoloDeep * 0.38, underground * 0.82);
          nebCol = min(nebCol, vec3(max(0.12, uHoloMaxLum)));

          skyCol = mix(min(skyCol, vec3(max(0.12, uPaperMaxLum))), nebCol, clamp(uHoloMode, 0.0, 1.0));
        } else {
          skyCol = min(skyCol, vec3(max(0.12, uPaperMaxLum)));
        }

        gl_FragColor = vec4(max(skyCol, vec3(0.0)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const domeMesh = new THREE.Mesh(domeGeo, domeMat);
  domeMesh.name = "SkySight_Dome_Backdrop";
  domeMesh.renderOrder = -10;
  domeMesh.frustumCulled = false;

  // Subtle Ground Shadow Hemisphere (alt < -1 deg) in Dark Sky Dome mode
  const groundGeo = new THREE.SphereGeometry(R_GROUND, 48, 24);
  const groundMat = new THREE.ShaderMaterial({
    name: "Mat_SkySight_GroundShadow",
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    uniforms: {
      uGroundColor: { value: setColorFromLinearRgb(new THREE.Color(), presetState.paper.backdropRgb) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDirEnu;
      void main() {
        vDirEnu = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform vec3 uGroundColor;
      varying vec3 vDirEnu;
      void main() {
        // sin(-1 deg) = -0.0174524
        if (vDirEnu.z > -0.01745) discard;
        // Strict ascending edges: -0.14 < -0.01745
        float depthFade = 1.0 - smoothstep(-0.14, -0.01745, vDirEnu.z);
        float alpha = mix(0.28, 0.78, depthFade);
        gl_FragColor = vec4(uGroundColor * 0.34, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.name = "SkySight_Ground_Shadow";
  groundMesh.renderOrder = 32;
  groundMesh.frustumCulled = false;

  function applyPresetState(state) {
    setColorFromLinearRgb(domeMat.uniforms.uPaperBase.value, state.paper.baseRgb);
    setColorFromLinearRgb(domeMat.uniforms.uPaperMottle.value, state.paper.mottleRgb);
    setColorFromLinearRgb(domeMat.uniforms.uPaperBackdrop.value, state.paper.backdropRgb);
    setColorFromLinearRgb(domeMat.uniforms.uHoloDeep.value, state.holo.nebulaDeepRgb);
    setColorFromLinearRgb(domeMat.uniforms.uHoloMid.value, state.holo.nebulaMidRgb);
    setColorFromLinearRgb(domeMat.uniforms.uHoloBright.value, state.holo.nebulaBrightRgb);
    domeMat.uniforms.uHoloMaxLum.value = state.holo.nebulaMaxLum ?? 0.16;
    domeMat.uniforms.uPaperMaxLum.value = state.paper.maxLum ?? 0.18;
    setColorFromLinearRgb(groundMat.uniforms.uGroundColor.value, state.paper.backdropRgb);
  }

  function dispose() {
    domeGeo.dispose();
    domeMat.dispose();
    groundGeo.dispose();
    groundMat.dispose();
  }

  return { domeMesh, groundMesh, applyPresetState, dispose };
}

// ---------------------------------------------------------------------------
// 2. 5-Tier Faceted Gold/Foil Stars on R_STAR = 95
// ---------------------------------------------------------------------------

function createDomeStarLayers(starsCatalog, sharedUniforms, presetState) {
  const parsed = parseStarsInput(starsCatalog);
  const tierBuckets = { 1: [], 2: [], 3: [], 4: [], 5: [] };

  for (let i = 0; i < parsed.count; i++) {
    const tier = parsed.tiers[i];
    if (tier >= 1 && tier <= 5) {
      tierBuckets[tier].push(i);
    }
  }

  const group = new THREE.Group();
  group.name = "SkySight_Stars_5Tier";
  const tierMeshes = {};
  const tierMaterials = {};
  const dummyIdentity = new THREE.Matrix4();

  const vertShader = /* glsl */ `
    attribute vec3 aSpherePos;
    attribute float aScaleRad;
    attribute float aEntityIdx;
    attribute float aMag;
    attribute float aBv;

    uniform mat3 uSkyMatrix;
    uniform float uStarRadius;
    uniform float uRefRadiusM;
    uniform float uFovScale;
    uniform float uMinWorldR;
    uniform float uCrownScale;
    uniform float uIsSmallTier;

    varying vec3 vWorldPos;
    varying vec3 vLocalNormal;
    varying vec3 vLocalTangentPos;
    varying float vEntityIdx;
    varying float vMag;
    varying float vBv;
    varying float vAreaCov;
    varying float vSubPixBlend;
    varying float vLocalUnitR;

    ${SAFE_MATH_GLSL}

    void main() {
      vec3 enu = safeNormalize(uSkyMatrix * aSpherePos, vec3(0.0, 0.0, 1.0));
      vec3 tangentEast;
      vec3 tangentUp;
      buildEnuTangentBasis(enu, tangentEast, tangentUp);

      float rawWorldR = aScaleRad * uStarRadius * uFovScale;
      float effWorldR = max(rawWorldR, uMinWorldR);
      float linRatio = clamp(rawWorldR / max(effWorldR, 1e-6), 0.0, 1.0);
      vAreaCov = clamp(linRatio * linRatio * 1.45, 0.14, 1.0);
      vSubPixBlend = uIsSmallTier * (1.0 - smoothstep(0.45, 0.95, linRatio));

      float scaleFactor = effWorldR / max(uRefRadiusM, 1e-6);
      vec3 localOffset =
        tangentEast * (position.x * scaleFactor) +
        tangentUp * (position.y * scaleFactor) -
        enu * (position.z * scaleFactor * uCrownScale);

      vec3 worldP = enu * uStarRadius + localOffset;
      vec4 wp = modelMatrix * vec4(worldP, 1.0);
      vWorldPos = wp.xyz;

      // Keep faceted normal in star's tangent frame so raking gold facets glint uniformly 360 deg
      vec3 nTan = safeNormalize(vec3(normal.x, normal.y, normal.z / max(uCrownScale, 0.5)), vec3(0.0, 0.0, 1.0));
      float flatten = mix(0.0, 0.78, vSubPixBlend);
      nTan = safeNormalize(mix(nTan, vec3(0.0, 0.0, 1.0), flatten), vec3(0.0, 0.0, 1.0));

      vLocalNormal = nTan;
      vLocalTangentPos = vec3(
        dot(localOffset, tangentEast),
        dot(localOffset, tangentUp),
        dot(localOffset, -enu)
      );
      vEntityIdx = aEntityIdx;
      vMag = aMag;
      vBv = aBv;
      vLocalUnitR = length(position.xy) / max(uRefRadiusM, 1e-6);

      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `;

  const fragShader = /* glsl */ `
    precision highp float;

    uniform vec3 uBaseColor;
    uniform float uMetallic;
    uniform float uRoughness;
    uniform float uStarSpectralMix;
    uniform float uHdrBoost;
    uniform float uHoloMode;
    uniform vec3 uHoloCyanColor;

    uniform sampler2D uFocusTex;
    uniform float uFocusActive;
    uniform sampler2D uTraceTex;
    uniform float uTraceActive;

    varying vec3 vWorldPos;
    varying vec3 vLocalNormal;
    varying vec3 vLocalTangentPos;
    varying float vEntityIdx;
    varying float vMag;
    varying float vBv;
    varying float vAreaCov;
    varying float vSubPixBlend;
    varying float vLocalUnitR;

    ${FOCUS_SAMPLE_GLSL}
    ${BV_PHOTOMETRY_GLSL}

    void main() {
      float mC = clamp(vMag, -1.5, 6.0);
      vec3 specCol = bvToSpectralLinear(vBv);
      vec3 baseAlbedo = mix(uBaseColor, specCol, clamp(uStarSpectralMix, 0.0, 1.0));

      float starLum = clamp(pow(2.511886, -0.25 * (mC - 1.5)), 0.48, 2.05);
      float starAlpha = mix(1.0, 0.72, smoothstep(3.4, 5.5, mC));
      float beaconLift = 1.0 + 0.38 * (1.0 - smoothstep(-1.10, 1.35, mC));

      // Tangent-space raking gallery light for authentic 22k gold faceted jewel relief
      vec3 N = normalize(vLocalNormal);
      vec3 Lkey = normalize(vec3(-0.56, 0.56, 0.61));
      vec3 Lrim = normalize(vec3(0.62, -0.54, 0.56));
      vec3 V = normalize(vec3(0.0, 0.0, 1.0) - vLocalTangentPos * 0.06);

      float ndlKey = max(dot(N, Lkey), 0.0);
      float ndlRim = max(dot(N, Lrim), 0.0);
      vec3 H = normalize(Lkey + V);
      float specPow = mix(14.0, 56.0, 1.0 - uRoughness);
      float spec = pow(max(dot(N, H), 1e-4), specPow) * mix(0.14, 0.95, uMetallic);

      float bevelTilt = smoothstep(0.08, 0.45, length(N.xy));
      vec3 foilColor =
        baseAlbedo * starLum * (0.48 + 0.68 * ndlKey + 0.24 * ndlRim) +
        mix(baseAlbedo, vec3(1.0, 0.95, 0.84), 0.55) * spec * (0.55 + 0.55 * bevelTilt);

      foilColor *= uHdrBoost * beaconLift;

      if (uHoloMode > 0.001) {
        float fres = pow(max(1.0 - max(dot(N, V), 0.0), 1e-4), 2.4);
        foilColor += (baseAlbedo * 0.16 + uHoloCyanColor * fres * 0.22) * uHoloMode;
      }

      // Focus / Trace isolation
      float focusW = sampleFocusTex(uFocusTex, uFocusActive, vEntityIdx);
      float traceW = sampleTraceTex(uTraceTex, uTraceActive, vEntityIdx);
      float fNorm = clamp(focusW, 0.0, 1.0);
      float fHighlight = max(1.0, focusW);

      foilColor *= mix(0.76, 1.0, fNorm) * mix(1.0, fHighlight, 0.72);
      if (traceW > 0.05) {
        vec3 traceAccent = mix(vec3(1.0, 0.88, 0.46), uHoloCyanColor, 0.42);
        foilColor = mix(foilColor, foilColor * 1.15 + traceAccent * 0.28, traceW);
      }

      // Smooth Gaussian falloff ONLY for sub-pixel Tier 5 stars (preserves razor-sharp Mag 1-4 facets!)
      float subPixEdge = mix(
        1.0,
        exp(-2.4 * vLocalUnitR * vLocalUnitR) * (1.0 - smoothstep(0.72, 1.0, vLocalUnitR)),
        vSubPixBlend
      );
      float alpha = clamp(starAlpha * vAreaCov * subPixEdge * mix(0.80, 1.0, fNorm), 0.0, 1.0);
      if (alpha < 0.01) discard;

      gl_FragColor = vec4(max(foilColor, vec3(0.0)), alpha);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `;

  for (let tier = 1; tier <= 5; tier++) {
    const indices = tierBuckets[tier];
    const n = indices.length;
    if (n === 0) continue;

    // Fallback reference radius from contracts/star-meshes
    const rRef =
      tier === 1 ? 0.00325 :
      tier === 2 ? 0.00245 :
      tier === 3 ? 0.00170 :
      tier === 4 ? 0.00105 : 0.00030;
    const geo = buildFacetedStarGeometry(tier, rRef);

    const spherePos = new Float32Array(n * 3);
    const scaleRad = new Float32Array(n);
    const entityIdx = new Float32Array(n);
    const magArr = new Float32Array(n);
    const bvArr = new Float32Array(n);

    for (let k = 0; k < n; k++) {
      const idx = indices[k];
      const i3 = idx * 3;
      const sx = parsed.positions[i3 + 0];
      const sy = parsed.positions[i3 + 1];
      const sz = parsed.positions[i3 + 2];
      const sLen = Math.hypot(sx, sy, sz) || 1.0;
      spherePos[k * 3 + 0] = sx / sLen;
      spherePos[k * 3 + 1] = sy / sLen;
      spherePos[k * 3 + 2] = sz / sLen;

      const mag = parsed.mags[idx];
      scaleRad[k] = starRadiusM(tier, mag) * STAR_ANGULAR_SCALE;
      entityIdx[k] = parsed.conEntityIndices[idx];
      magArr[k] = mag;
      bvArr[k] = parsed.bvs[idx] ?? 0.0;
    }

    geo.setAttribute("aSpherePos", new THREE.InstancedBufferAttribute(spherePos, 3));
    geo.setAttribute("aScaleRad", new THREE.InstancedBufferAttribute(scaleRad, 1));
    geo.setAttribute("aEntityIdx", new THREE.InstancedBufferAttribute(entityIdx, 1));
    geo.setAttribute("aMag", new THREE.InstancedBufferAttribute(magArr, 1));
    geo.setAttribute("aBv", new THREE.InstancedBufferAttribute(bvArr, 1));

    const mat = new THREE.ShaderMaterial({
      name: `Mat_SkySight_Stars_T${tier}`,
      transparent: true,
      depthWrite: tier <= 3,
      depthTest: true,
      side: THREE.FrontSide,
      uniforms: {
        uSkyMatrix: sharedUniforms.uSkyMatrix,
        uStarRadius: { value: R_STAR },
        uRefRadiusM: { value: rRef },
        uFovScale: sharedUniforms.uFovScale,
        uMinWorldR: { value: tier === 5 ? 0.17 : tier === 4 ? 0.24 : 0.28 },
        uCrownScale: { value: STAR_TIER_CROWN_SCALE },
        uIsSmallTier: { value: tier >= 4 ? 1.0 : 0.0 },
        uBaseColor: { value: setColorFromLinearRgb(new THREE.Color(), presetState.ink.primaryRgb) },
        uMetallic: sharedUniforms.uMetallic,
        uRoughness: sharedUniforms.uRoughness,
        uStarSpectralMix: { value: presetState.starSpectralMix ?? 0.35 },
        uHdrBoost: {
          value:
            tier === 1
              ? presetState.bloom.starTier1HdrBoost
              : tier === 2
                ? presetState.bloom.starTier2HdrBoost
                : tier === 3
                  ? presetState.bloom.starTier3HdrBoost
                  : 1.0,
        },
        uHoloMode: sharedUniforms.uHoloMode,
        uHoloCyanColor: sharedUniforms.uHoloCyanColor,
        uFocusTex: sharedUniforms.uFocusTex,
        uFocusActive: sharedUniforms.uFocusActive,
        uTraceTex: sharedUniforms.uTraceTex,
        uTraceActive: sharedUniforms.uTraceActive,
      },
      vertexShader: vertShader,
      fragmentShader: fragShader,
    });

    const mesh = new THREE.InstancedMesh(geo, mat, n);
    mesh.name = `SkySight_Stars_Tier${tier}`;
    mesh.frustumCulled = false;
    mesh.renderOrder = 20 + (5 - tier);
    for (let k = 0; k < n; k++) {
      mesh.setMatrixAt(k, dummyIdentity);
    }
    mesh.instanceMatrix.needsUpdate = true;

    tierMeshes[tier] = mesh;
    tierMaterials[tier] = mat;
    group.add(mesh);
  }

  function applyPresetState(state) {
    for (let tier = 1; tier <= 5; tier++) {
      const mat = tierMaterials[tier];
      if (!mat) continue;
      setColorFromLinearRgb(mat.uniforms.uBaseColor.value, state.ink.primaryRgb);
      mat.uniforms.uStarSpectralMix.value = state.starSpectralMix ?? 0.35;
      mat.uniforms.uHdrBoost.value =
        tier === 1
          ? state.bloom.starTier1HdrBoost
          : tier === 2
            ? state.bloom.starTier2HdrBoost
            : tier === 3
              ? state.bloom.starTier3HdrBoost
              : 1.0;
    }
  }

  function dispose() {
    for (const tier of Object.keys(tierMeshes)) {
      tierMeshes[tier].geometry.dispose();
      tierMaterials[tier].dispose();
    }
  }

  return { group, tierMeshes, tierMaterials, parsed, applyPresetState, dispose };
}

// ---------------------------------------------------------------------------
// 3. Sphere-Tangent Engraved Constellation Figure Linework on R_CON = 98
// ---------------------------------------------------------------------------

function createDomeConstellationLayer(constellationsCatalog, sharedUniforms, presetState) {
  const parsed = parseConstellationsInput(constellationsCatalog);
  const { strokes, vertices } = parsed;

  // Filter out degenerate consecutive duplicates so every emitted segment has valid tangent
  const cleanStrokes = [];
  let totalSegments = 0;

  for (let s = 0; s < strokes.length; s++) {
    const st = strokes[s];
    if (st.vertCount < 2) continue;
    const pts = [];
    for (let k = 0; k < st.vertCount; k++) {
      const vi = (st.vertOffset + k) * 3;
      const x = vertices[vi];
      const y = vertices[vi + 1];
      const z = vertices[vi + 2];
      const len = Math.hypot(x, y, z) || 1.0;
      const nx = x / len;
      const ny = y / len;
      const nz = z / len;
      if (pts.length > 0) {
        const last = pts[pts.length - 1];
        if (nx * last[0] + ny * last[1] + nz * last[2] > 0.9999995) {
          continue;
        }
      }
      pts.push([nx, ny, nz]);
    }
    if (st.closed && pts.length > 2) {
      const first = pts[0];
      const last = pts[pts.length - 1];
      if (first[0] * last[0] + first[1] * last[1] + first[2] * last[2] > 0.9999995) {
        pts.pop();
      }
    }
    if (pts.length < 2) continue;
    const segCount = st.closed ? pts.length : pts.length - 1;
    totalSegments += segCount;
    cleanStrokes.push({
      conEntityIdx: st.conEntityIdx,
      weightClass: st.weightClass,
      closed: st.closed,
      pts,
      segCount,
    });
  }

  if (totalSegments === 0) {
    const emptyGeo = new THREE.BufferGeometry();
    const emptyMat = new THREE.ShaderMaterial({
      name: "Mat_SkySight_Constellations_Empty",
      vertexShader: "void main() { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }",
      fragmentShader: "void main() { discard; }",
    });
    const emptyMesh = new THREE.Mesh(emptyGeo, emptyMat);
    emptyMesh.name = "SkySight_Constellations";
    emptyMesh.visible = false;
    return {
      mesh: emptyMesh,
      material: emptyMat,
      parsed,
      applyPresetState: () => {},
      dispose: () => {
        emptyGeo.dispose();
        emptyMat.dispose();
      },
    };
  }

  const totalVerts = totalSegments * 4;
  const totalIndices = totalSegments * 6;

  const spherePos = new Float32Array(totalVerts * 3);
  const prevSpherePos = new Float32Array(totalVerts * 3);
  const nextSpherePos = new Float32Array(totalVerts * 3);
  const sideAttr = new Float32Array(totalVerts);
  const widthRadAttr = new Float32Array(totalVerts);
  const entityIdxAttr = new Float32Array(totalVerts);

  const IndexArray = totalVerts > 65535 ? Uint32Array : Uint16Array;
  const indices = new IndexArray(totalIndices);

  let vCursor = 0;
  let iCursor = 0;

  function writeEnd(p, prevP, nextP, halfWRad, entityIdx) {
    const baseV = vCursor;
    for (let sIdx = 0; sIdx < 2; sIdx++) {
      const k = baseV + sIdx;
      const k3 = k * 3;
      spherePos[k3 + 0] = p[0];
      spherePos[k3 + 1] = p[1];
      spherePos[k3 + 2] = p[2];

      prevSpherePos[k3 + 0] = prevP[0];
      prevSpherePos[k3 + 1] = prevP[1];
      prevSpherePos[k3 + 2] = prevP[2];

      nextSpherePos[k3 + 0] = nextP[0];
      nextSpherePos[k3 + 1] = nextP[1];
      nextSpherePos[k3 + 2] = nextP[2];

      sideAttr[k] = sIdx === 0 ? 1.0 : -1.0;
      widthRadAttr[k] = halfWRad;
      entityIdxAttr[k] = entityIdx;
    }
    vCursor += 2;
    return baseV;
  }

  for (let s = 0; s < cleanStrokes.length; s++) {
    const st = cleanStrokes[s];
    const pts = st.pts;
    const n = pts.length;
    const halfWRad = CON_WEIGHT_RAD[st.weightClass] ?? CON_WEIGHT_RAD[1];

    for (let j = 0; j < st.segCount; j++) {
      const i0 = j;
      const i1 = (j + 1) % n;

      const prev0 = j === 0 ? (st.closed ? pts[n - 1] : pts[i0]) : pts[j - 1];
      const next0 = pts[i1];
      const prev1 = pts[i0];
      const next1 =
        j + 1 >= n - 1
          ? st.closed
            ? pts[(j + 2) % n]
            : pts[i1]
          : pts[j + 2];

      const a = writeEnd(pts[i0], prev0, next0, halfWRad, st.conEntityIdx);
      const b = writeEnd(pts[i1], prev1, next1, halfWRad, st.conEntityIdx);

      indices[iCursor++] = a + 1;
      indices[iCursor++] = b + 1;
      indices[iCursor++] = b + 0;
      indices[iCursor++] = a + 1;
      indices[iCursor++] = b + 0;
      indices[iCursor++] = a + 0;
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(spherePos, 3));
  geometry.setAttribute("aSpherePos", new THREE.BufferAttribute(spherePos, 3));
  geometry.setAttribute("aPrevSpherePos", new THREE.BufferAttribute(prevSpherePos, 3));
  geometry.setAttribute("aNextSpherePos", new THREE.BufferAttribute(nextSpherePos, 3));
  geometry.setAttribute("aSide", new THREE.BufferAttribute(sideAttr, 1));
  geometry.setAttribute("aWidthRad", new THREE.BufferAttribute(widthRadAttr, 1));
  geometry.setAttribute("aEntityIdx", new THREE.BufferAttribute(entityIdxAttr, 1));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));

  const material = new THREE.ShaderMaterial({
    name: "Mat_SkySight_Constellations",
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    uniforms: {
      uSkyMatrix: sharedUniforms.uSkyMatrix,
      uConRadius: { value: R_CON },
      uStrokeWeightScale: sharedUniforms.uStrokeWeightScale,
      uMinHalfWRad: sharedUniforms.uMinLineHalfWRad,
      uBaseColor: { value: setColorFromLinearRgb(new THREE.Color(), presetState.ink.artRgb) },
      uPrimaryColor: { value: setColorFromLinearRgb(new THREE.Color(), presetState.ink.primaryRgb) },
      uOpacity: { value: presetState.opacity.constellation ?? 0.96 },
      uMetallic: sharedUniforms.uMetallic,
      uHoloMode: sharedUniforms.uHoloMode,
      uHoloCyanColor: sharedUniforms.uHoloCyanColor,
      uTime: sharedUniforms.uTime,
      uConstellationVeil: sharedUniforms.uConstellationVeil,
      uFocusTex: sharedUniforms.uFocusTex,
      uFocusActive: sharedUniforms.uFocusActive,
      uTraceTex: sharedUniforms.uTraceTex,
      uTraceActive: sharedUniforms.uTraceActive,
    },
    vertexShader: /* glsl */ `
      attribute vec3 aSpherePos;
      attribute vec3 aPrevSpherePos;
      attribute vec3 aNextSpherePos;
      attribute float aSide;
      attribute float aWidthRad;
      attribute float aEntityIdx;

      uniform mat3 uSkyMatrix;
      uniform float uConRadius;
      uniform float uStrokeWeightScale;
      uniform float uMinHalfWRad;
      uniform sampler2D uFocusTex;
      uniform float uFocusActive;
      uniform sampler2D uTraceTex;
      uniform float uTraceActive;
      uniform float uConstellationVeil;

      varying float vEntityIdx;
      varying float vEdgeCoord;
      varying float vCoverage;
      varying vec3 vNormalEnu;
      varying float vFocusW;
      varying float vTraceW;

      ${SAFE_MATH_GLSL}
      ${FOCUS_SAMPLE_GLSL}

      void main() {
        vec3 enu = safeNormalize(uSkyMatrix * aSpherePos, vec3(0.0, 0.0, 1.0));
        vec3 enuPrev = safeNormalize(uSkyMatrix * aPrevSpherePos, enu);
        vec3 enuNext = safeNormalize(uSkyMatrix * aNextSpherePos, enu);

        vec3 d1 = enu - enuPrev;
        vec3 t1 = d1 - enu * dot(d1, enu);
        float l1 = length(t1);

        vec3 d2 = enuNext - enu;
        vec3 t2 = d2 - enu * dot(d2, enu);
        float l2 = length(t2);

        vec3 n1 = l1 > 1e-5 ? safeNormalize(cross(enu, t1), vec3(0.0)) : vec3(0.0);
        vec3 n2 = l2 > 1e-5 ? safeNormalize(cross(enu, t2), vec3(0.0)) : vec3(0.0);

        vec3 miterDir;
        float miterScale = 1.0;
        if (l1 <= 1e-5 && l2 <= 1e-5) {
          vec3 tmp = abs(enu.z) < 0.99 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
          miterDir = safeNormalize(cross(enu, tmp), vec3(1.0, 0.0, 0.0));
          miterScale = 0.0;
        } else if (l1 <= 1e-5) {
          miterDir = n2;
        } else if (l2 <= 1e-5) {
          miterDir = n1;
        } else {
          vec3 m = n1 + n2;
          float ml = length(m);
          if (ml < 1e-4) {
            miterDir = n1;
          } else {
            miterDir = m / ml;
            float ndot = max(0.45, dot(miterDir, n1));
            miterScale = min(1.85, 1.0 / ndot);
          }
        }

        float focusW = sampleFocusTex(uFocusTex, uFocusActive, aEntityIdx);
        float traceW = sampleTraceTex(uTraceTex, uTraceActive, aEntityIdx);
        float boostW = (traceW > 0.05) ? 1.18 : ((focusW > 1.02 && uConstellationVeil >= 0.004) ? 1.08 : 1.0);

        float rawHalfRad = aWidthRad * uStrokeWeightScale * boostW;
        float effHalfRad = max(rawHalfRad, uMinHalfWRad);
        vCoverage = clamp(rawHalfRad / max(effHalfRad, 1e-6), 0.30, 1.0);
        vEdgeCoord = aSide;
        vEntityIdx = aEntityIdx;
        vFocusW = focusW;
        vTraceW = traceW;
        vNormalEnu = safeNormalize(-enu + miterDir * (aSide * 0.52), -enu);

        vec3 worldP = enu * uConRadius + miterDir * (aSide * effHalfRad * uConRadius * miterScale);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(worldP, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;

      uniform vec3 uBaseColor;
      uniform vec3 uPrimaryColor;
      uniform float uOpacity;
      uniform float uMetallic;
      uniform float uHoloMode;
      uniform vec3 uHoloCyanColor;
      uniform float uTime;
      uniform float uConstellationVeil;
      uniform float uFocusActive;
      uniform float uTraceActive;

      varying float vEntityIdx;
      varying float vEdgeCoord;
      varying float vCoverage;
      varying vec3 vNormalEnu;
      varying float vFocusW;
      varying float vTraceW;

      void main() {
        bool isTraced = (uTraceActive > 0.1 && vTraceW > 0.05);
        bool isHovered = (uFocusActive > 0.1 && vFocusW > 1.02);
        // Pure Stars veil never pops un-traced constellation figures just on hover
        bool isHighlighted = isTraced || (uConstellationVeil >= 0.004 && isHovered);
        if (uConstellationVeil < 0.004 && !isTraced) discard;

        float edgeAA = 1.0 - smoothstep(0.24, 1.0, abs(vEdgeCoord));
        float fNorm = clamp(vFocusW, 0.0, 1.0);

        float effVeil = isTraced ? max(uConstellationVeil, 0.58) : (isHighlighted ? max(uConstellationVeil, 0.72) : uConstellationVeil);
        float focusDim = mix(0.54, 1.0, fNorm);

        vec3 baseCol = uBaseColor;
        if (isHighlighted) {
          vec3 goldCyan = mix(vec3(0.96, 0.84, 0.52), uHoloCyanColor, 0.28 + 0.26 * uHoloMode);
          vec3 targetTint = mix(uPrimaryColor, goldCyan, 0.34 + 0.28 * clamp(vTraceW, 0.0, 1.0));
          float pulse = 0.94 + 0.06 * sin(uTime * 2.2);
          baseCol = targetTint * pulse;
        } else {
          // Subtle metallic bevel highlight along stroke centerline
          float centerGlint = 1.0 - smoothstep(0.0, 0.65, abs(vEdgeCoord));
          baseCol = baseCol * (0.86 + 0.28 * centerGlint * (0.35 + 0.65 * uMetallic));
        }

        if (uHoloMode > 0.001) {
          baseCol += uHoloCyanColor * 0.07 * uHoloMode * fNorm;
        }

        float alpha = clamp(uOpacity * effVeil * vCoverage * edgeAA * focusDim, 0.0, 1.0);
        if (alpha < 0.008) discard;

        gl_FragColor = vec4(max(baseCol, vec3(0.0)), alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = "SkySight_Constellations";
  mesh.frustumCulled = false;
  mesh.renderOrder = 10;

  function applyPresetState(state) {
    setColorFromLinearRgb(material.uniforms.uBaseColor.value, state.ink.artRgb);
    setColorFromLinearRgb(material.uniforms.uPrimaryColor.value, state.ink.primaryRgb);
    material.uniforms.uOpacity.value = state.opacity.constellation ?? 0.96;
  }

  function dispose() {
    geometry.dispose();
    material.dispose();
  }

  return { mesh, material, parsed, applyPresetState, dispose };
}

// ---------------------------------------------------------------------------
// 4. Milky Way Micro-Stipple Band on R_MW = 100
// ---------------------------------------------------------------------------

function createDomeMilkyWayLayer(milkyWayCatalog, sharedUniforms, presetState) {
  const parsed = parseMilkyWayInput(milkyWayCatalog);
  const n = parsed.count;
  if (n === 0) {
    return {
      mesh: null,
      material: null,
      applyPresetState: () => {},
      dispose: () => {},
    };
  }

  // Single unit quad oriented toward camera in tangent plane
  const quadPositions = new Float32Array([
    -1, -1, 0,
     1, -1, 0,
     1,  1, 0,
    -1,  1, 0,
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(quadPositions, 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);

  const spherePos = new Float32Array(n * 3);
  const radiusRad = new Float32Array(n);
  const alphaWeight = new Float32Array(n);
  const seedAttr = new Float32Array(n);

  for (let i = 0; i < n; i++) {
    const i3 = i * 3;
    const sx = parsed.positions[i3 + 0];
    const sy = parsed.positions[i3 + 1];
    const sz = parsed.positions[i3 + 2];
    const len = Math.hypot(sx, sy, sz) || 1.0;
    spherePos[i3 + 0] = sx / len;
    spherePos[i3 + 1] = sy / len;
    spherePos[i3 + 2] = sz / len;

    radiusRad[i] = (parsed.radiiM[i] || 0.00022) * 3.1;
    alphaWeight[i] = parsed.alphas[i] ?? 0.85;
    seedAttr[i] = ((i * 0.61803398875) % 1.0);
  }

  geo.setAttribute("aSpherePos", new THREE.InstancedBufferAttribute(spherePos, 3));
  geo.setAttribute("aRadiusRad", new THREE.InstancedBufferAttribute(radiusRad, 1));
  geo.setAttribute("aAlphaWeight", new THREE.InstancedBufferAttribute(alphaWeight, 1));
  geo.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seedAttr, 1));

  const material = new THREE.ShaderMaterial({
    name: "Mat_SkySight_MilkyWay",
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.FrontSide,
    uniforms: {
      uSkyMatrix: sharedUniforms.uSkyMatrix,
      uMwRadius: { value: R_MW },
      uDotScale: { value: presetState.opacity.milkyWayScale ?? 1.02 },
      uDensityThreshold: { value: presetState.opacity.milkyWayDensity ?? 0.92 },
      uFovScale: sharedUniforms.uFovScale,
      uMinStippleR: { value: 0.14 },
      uBaseColor: { value: setColorFromLinearRgb(new THREE.Color(), presetState.ink.stippleRgb) },
      uHoloMode: sharedUniforms.uHoloMode,
      uHoloCyanColor: sharedUniforms.uHoloCyanColor,
      uFocusTex: sharedUniforms.uFocusTex,
      uFocusActive: sharedUniforms.uFocusActive,
      uEntityIdx: { value: ENTITY_SLOTS.MILKY_WAY },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aSpherePos;
      attribute float aRadiusRad;
      attribute float aAlphaWeight;
      attribute float aSeed;

      uniform mat3 uSkyMatrix;
      uniform float uMwRadius;
      uniform float uDotScale;
      uniform float uDensityThreshold;
      uniform float uFovScale;
      uniform float uMinStippleR;

      varying vec2 vLocalUv;
      varying float vAlphaWeight;

      ${SAFE_MATH_GLSL}

      void main() {
        if (aSeed > uDensityThreshold) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          vLocalUv = vec2(2.0);
          vAlphaWeight = 0.0;
          return;
        }

        vec3 enu = safeNormalize(uSkyMatrix * aSpherePos, vec3(0.0, 0.0, 1.0));
        vec3 tangentEast;
        vec3 tangentUp;
        buildEnuTangentBasis(enu, tangentEast, tangentUp);

        float rawWorldR = aRadiusRad * uDotScale * uMwRadius * uFovScale;
        float effWorldR = max(rawWorldR, uMinStippleR);
        float areaCov = clamp((rawWorldR * rawWorldR) / max(effWorldR * effWorldR, 1e-6), 0.04, 1.0);

        vec3 worldP =
          enu * uMwRadius +
          tangentEast * (position.x * effWorldR) +
          tangentUp * (position.y * effWorldR);

        vLocalUv = position.xy;
        vAlphaWeight = aAlphaWeight * pow(areaCov, 0.85);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(worldP, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;

      uniform vec3 uBaseColor;
      uniform float uHoloMode;
      uniform vec3 uHoloCyanColor;
      uniform sampler2D uFocusTex;
      uniform float uFocusActive;
      uniform float uEntityIdx;

      varying vec2 vLocalUv;
      varying float vAlphaWeight;

      ${FOCUS_SAMPLE_GLSL}

      void main() {
        float r = length(vLocalUv);
        if (r > 1.0) discard;

        float softDisc = exp(-2.5 * r * r) * (1.0 - smoothstep(0.60, 1.0, r));
        float focusW = sampleFocusTex(uFocusTex, uFocusActive, uEntityIdx);
        float fNorm = clamp(focusW, 0.0, 1.0);

        vec3 col = uBaseColor;
        if (uHoloMode > 0.001) {
          col = mix(col, mix(col, uHoloCyanColor, 0.16), uHoloMode);
        }
        col *= mix(0.24, 1.0, fNorm) * max(1.0, focusW);

        float alpha = clamp(vAlphaWeight * softDisc * 0.78 * mix(0.26, 1.0, fNorm), 0.0, 1.0);
        if (alpha < 0.006) discard;

        gl_FragColor = vec4(max(col, vec3(0.0)), alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const mesh = new THREE.InstancedMesh(geo, material, n);
  mesh.name = "SkySight_MilkyWay";
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  const dummyIdentity = new THREE.Matrix4();
  for (let i = 0; i < n; i++) {
    mesh.setMatrixAt(i, dummyIdentity);
  }
  mesh.instanceMatrix.needsUpdate = true;

  function applyPresetState(state) {
    setColorFromLinearRgb(material.uniforms.uBaseColor.value, state.ink.stippleRgb);
    material.uniforms.uDotScale.value = state.opacity.milkyWayScale ?? 1.02;
    material.uniforms.uDensityThreshold.value = state.opacity.milkyWayDensity ?? 0.92;
  }

  function dispose() {
    geo.dispose();
    material.dispose();
  }

  return { mesh, material, applyPresetState, dispose };
}

// ---------------------------------------------------------------------------
// 5. Ecliptic & Celestial Equator Great Circle Arcs on R_ARC = 96
// ---------------------------------------------------------------------------

function buildGreatCircleRibbonGeometry(segments = 360, halfWRad = 0.00135) {
  const vertCount = segments * 2;
  const idxCount = segments * 6;

  const basePos = new Float32Array(vertCount * 3);
  const tangentAttr = new Float32Array(vertCount * 3);
  const sideAttr = new Float32Array(vertCount);
  const angleAttr = new Float32Array(vertCount);
  const indices = new Uint16Array(idxCount);

  for (let i = 0; i < segments; i++) {
    const a = (2.0 * Math.PI * i) / segments;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    // Tangent along increasing angle
    const tx = -sa;
    const ty = ca;

    for (let s = 0; s < 2; s++) {
      const v = i * 2 + s;
      const v3 = v * 3;
      basePos[v3 + 0] = ca;
      basePos[v3 + 1] = sa;
      basePos[v3 + 2] = 0.0;

      tangentAttr[v3 + 0] = tx;
      tangentAttr[v3 + 1] = ty;
      tangentAttr[v3 + 2] = 0.0;

      sideAttr[v] = s === 0 ? 1.0 : -1.0;
      angleAttr[v] = a;
    }

    const iNext = (i + 1) % segments;
    const a0 = i * 2;
    const a1 = i * 2 + 1;
    const b0 = iNext * 2;
    const b1 = iNext * 2 + 1;

    const k = i * 6;
    indices[k + 0] = a1;
    indices[k + 1] = b1;
    indices[k + 2] = b0;
    indices[k + 3] = a1;
    indices[k + 4] = b0;
    indices[k + 5] = a0;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(basePos, 3));
  geo.setAttribute("aTangent", new THREE.BufferAttribute(tangentAttr, 3));
  geo.setAttribute("aSide", new THREE.BufferAttribute(sideAttr, 1));
  geo.setAttribute("aAngleRad", new THREE.BufferAttribute(angleAttr, 1));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.userData.halfWRad = halfWRad;
  return geo;
}

function createDomeGreatCirclesLayer(sharedUniforms, presetState) {
  const eclGeo = buildGreatCircleRibbonGeometry(360, 0.00145);
  const eqGeo = buildGreatCircleRibbonGeometry(360, 0.00090);

  const vertShader = /* glsl */ `
    attribute vec3 aTangent;
    attribute float aSide;
    attribute float aAngleRad;

    uniform mat3 uEqToEnuMatrix;
    uniform float uObliquityRad;
    uniform float uArcRadius;
    uniform float uHalfWRad;
    uniform float uMinHalfWRad;

    varying float vSide;
    varying float vAngleRad;
    varying float vCoverage;

    ${SAFE_MATH_GLSL}

    vec3 tiltByObliquity(vec3 v, float eps) {
      float ce = cos(eps);
      float se = sin(eps);
      return vec3(v.x, v.y * ce - v.z * se, v.y * se + v.z * ce);
    }

    void main() {
      vec3 pDate = tiltByObliquity(position, uObliquityRad);
      vec3 tDate = tiltByObliquity(aTangent, uObliquityRad);

      vec3 enu = safeNormalize(uEqToEnuMatrix * pDate, vec3(1.0, 0.0, 0.0));
      vec3 enuTan = safeNormalize(uEqToEnuMatrix * tDate, vec3(0.0, 1.0, 0.0));
      vec3 normalDir = safeNormalize(cross(enu, enuTan), vec3(0.0, 0.0, 1.0));

      float effHalfW = max(uHalfWRad, uMinHalfWRad);
      vCoverage = clamp(uHalfWRad / max(effHalfW, 1e-6), 0.30, 1.0);
      vSide = aSide;
      vAngleRad = aAngleRad;

      vec3 worldP = enu * uArcRadius + normalDir * (aSide * effHalfW * uArcRadius);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(worldP, 1.0);
    }
  `;

  const fragShader = /* glsl */ `
    precision highp float;

    uniform vec3 uBaseColor;
    uniform float uOpacity;
    uniform float uIsEcliptic;
    uniform float uGridVeil;
    uniform sampler2D uFocusTex;
    uniform float uFocusActive;
    uniform float uEntityIdx;

    varying float vSide;
    varying float vAngleRad;
    varying float vCoverage;

    ${FOCUS_SAMPLE_GLSL}

    void main() {
      float edgeAA = 1.0 - smoothstep(0.24, 1.0, abs(vSide));
      float focusW = sampleFocusTex(uFocusTex, uFocusActive, uEntityIdx);
      float fNorm = clamp(focusW, 0.0, 1.0);
      float isFocused = (uFocusActive > 0.1 && focusW > 1.02) ? 1.0 : 0.0;

      float dashPattern = 1.0;
      vec3 col = uBaseColor;
      if (uIsEcliptic > 0.5) {
        // Luminous gold solid hairline core + dashed astrological degree ticks
        float tickWave = smoothstep(-0.15, 0.25, cos(vAngleRad * 72.0));
        float coreBand = 1.0 - smoothstep(0.0, 0.42, abs(vSide));
        dashPattern = mix(0.45 + 0.55 * tickWave, 1.0, coreBand * 0.72);
        col = mix(uBaseColor, vec3(1.0, 0.84, 0.40), 0.38);
      }

      float veilScale = mix(uGridVeil, 1.0, isFocused);
      col *= mix(0.26, 1.0, fNorm) * max(1.0, focusW);
      float alpha = clamp(uOpacity * veilScale * dashPattern * vCoverage * edgeAA * mix(0.28, 1.0, fNorm), 0.0, 1.0);
      if (alpha < 0.008) discard;

      gl_FragColor = vec4(max(col, vec3(0.0)), alpha);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `;

  const eclMat = new THREE.ShaderMaterial({
    name: "Mat_SkySight_Ecliptic",
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    uniforms: {
      uEqToEnuMatrix: sharedUniforms.uEqToEnuMatrix,
      uObliquityRad: sharedUniforms.uObliquityRad,
      uArcRadius: { value: R_ARC },
      uHalfWRad: { value: 0.00145 },
      uMinHalfWRad: sharedUniforms.uMinLineHalfWRad,
      uBaseColor: { value: setColorFromLinearRgb(new THREE.Color(), presetState.ink.greatCircleRgb) },
      uOpacity: { value: Math.min(0.88, presetState.opacity.railroad ?? 0.82) },
      uIsEcliptic: { value: 1.0 },
      uGridVeil: sharedUniforms.uGridVeil,
      uFocusTex: sharedUniforms.uFocusTex,
      uFocusActive: sharedUniforms.uFocusActive,
      uEntityIdx: { value: ENTITY_SLOTS.ECLIPTIC },
    },
    vertexShader: vertShader,
    fragmentShader: fragShader,
  });

  const eqMat = new THREE.ShaderMaterial({
    name: "Mat_SkySight_Equator",
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    uniforms: {
      uEqToEnuMatrix: sharedUniforms.uEqToEnuMatrix,
      uObliquityRad: { value: 0.0 },
      uArcRadius: { value: R_ARC },
      uHalfWRad: { value: 0.00090 },
      uMinHalfWRad: sharedUniforms.uMinLineHalfWRad,
      uBaseColor: { value: setColorFromLinearRgb(new THREE.Color(), presetState.ink.graticuleRgb) },
      uOpacity: { value: Math.min(0.55, presetState.opacity.graticule ?? 0.45) },
      uIsEcliptic: { value: 0.0 },
      uGridVeil: sharedUniforms.uGridVeil,
      uFocusTex: sharedUniforms.uFocusTex,
      uFocusActive: sharedUniforms.uFocusActive,
      uEntityIdx: { value: ENTITY_SLOTS.EQUATOR },
    },
    vertexShader: vertShader,
    fragmentShader: fragShader,
  });

  const eclMesh = new THREE.Mesh(eclGeo, eclMat);
  eclMesh.name = "SkySight_Ecliptic_Arc";
  eclMesh.frustumCulled = false;
  eclMesh.renderOrder = 14;

  const eqMesh = new THREE.Mesh(eqGeo, eqMat);
  eqMesh.name = "SkySight_Equator_Arc";
  eqMesh.frustumCulled = false;
  eqMesh.renderOrder = 12;

  const group = new THREE.Group();
  group.name = "SkySight_GreatCircles";
  group.add(eqMesh, eclMesh);

  function applyPresetState(state) {
    setColorFromLinearRgb(eclMat.uniforms.uBaseColor.value, state.ink.greatCircleRgb);
    eclMat.uniforms.uOpacity.value = Math.min(0.88, state.opacity.railroad ?? 0.82);
    setColorFromLinearRgb(eqMat.uniforms.uBaseColor.value, state.ink.graticuleRgb);
    eqMat.uniforms.uOpacity.value = Math.min(0.55, state.opacity.graticule ?? 0.45);
  }

  function dispose() {
    eclGeo.dispose();
    eclMat.dispose();
    eqGeo.dispose();
    eqMat.dispose();
  }

  return { group, eclMesh, eqMesh, applyPresetState, dispose };
}

// ---------------------------------------------------------------------------
// 6. Live Solar System Bodies (Moon, Saturn, Sun, Mercury..Neptune/Pluto)
// ---------------------------------------------------------------------------

function createDomeSolarSystemLayer(sharedUniforms, presetState) {
  const group = new THREE.Group();
  group.name = "SkySight_SolarSystem";
  const labelSpritesGroup = new THREE.Group();
  labelSpritesGroup.name = "SkySight_PlanetLabels";

  const bodies = new Map();
  const labelColorLinear = new THREE.Color();
  setColorFromLinearRgb(labelColorLinear, presetState.ink.primaryRgb);

  let arMode = false;

  // Shared Moon Phase ShaderMaterial
  const moonGeo = buildLunarMedalGeometry(1.48, 0.22);
  const moonMat = new THREE.ShaderMaterial({
    name: "Mat_SkySight_Moon",
    transparent: true,
    depthWrite: true,
    depthTest: true,
    side: THREE.FrontSide,
    uniforms: {
      uBaseColor: { value: setColorFromLinearRgb(new THREE.Color(), presetState.ink.primaryRgb) },
      uDarkRingColor: { value: setColorFromLinearRgb(new THREE.Color(), presetState.ink.artRgb) },
      uPhaseFrac: { value: 0.228 },
      uHdrBoost: { value: presetState.bloom.moonHdrBoost ?? 1.2 },
      uHoloMode: sharedUniforms.uHoloMode,
      uHoloCyanColor: sharedUniforms.uHoloCyanColor,
      uFocusTex: sharedUniforms.uFocusTex,
      uFocusActive: sharedUniforms.uFocusActive,
      uEntityIdx: { value: ENTITY_SLOTS.PLANET_IDS.Moon },
      uBelowHorizonDim: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vLunarUv;
      varying vec3 vNormalLocal;
      void main() {
        vLunarUv = uv;
        vNormalLocal = normalize(normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform vec3 uBaseColor;
      uniform vec3 uDarkRingColor;
      uniform float uPhaseFrac;
      uniform float uHdrBoost;
      uniform float uHoloMode;
      uniform vec3 uHoloCyanColor;
      uniform sampler2D uFocusTex;
      uniform float uFocusActive;
      uniform float uEntityIdx;
      uniform float uBelowHorizonDim;

      varying vec2 vLunarUv;
      varying vec3 vNormalLocal;

      ${FOCUS_SAMPLE_GLSL}

      void main() {
        float r = length(vLunarUv);
        if (r > 1.02) discard;

        // Illuminated hemisphere faces +X (oriented directly toward Sun in 3D!)
        float p = clamp(uPhaseFrac, 0.015, 0.995);
        float k = 1.0 - 2.0 * p;
        float chordX = sqrt(max(0.0, 1.0 - vLunarUv.y * vLunarUv.y));
        float termX = k * chordX;
        float litMask = smoothstep(termX - 0.055, termX + 0.055, vLunarUv.x);
        float edgeMask = 1.0 - smoothstep(0.955, 1.005, r);

        float maria = 0.92 + 0.08 * sin(vLunarUv.x * 5.2 + vLunarUv.y * 3.1) * cos(vLunarUv.y * 4.7 - vLunarUv.x * 2.4);
        float outerRing = smoothstep(0.895, 0.935, r) * (1.0 - smoothstep(0.965, 1.005, r));

        vec3 N = normalize(vNormalLocal);
        vec3 L = normalize(vec3(0.45, 0.35, 0.82));
        float ndl = max(dot(N, L), 0.0);
        vec3 litCol = mix(uBaseColor, vec3(1.0, 0.97, 0.88), 0.38) * maria * (0.68 + 0.42 * ndl) * uHdrBoost;

        vec3 earthshine = mix(uDarkRingColor * 0.14, uHoloCyanColor * 0.18, uHoloMode);
        vec3 darkRingCol = uDarkRingColor * 0.78;

        float litPart = litMask * edgeMask;
        float ringPart = outerRing * (1.0 - litPart) * 0.78;
        float earthPart = (1.0 - litPart) * edgeMask * mix(0.08, 0.22, uHoloMode);

        float focusW = sampleFocusTex(uFocusTex, uFocusActive, uEntityIdx);
        float fNorm = clamp(focusW, 0.0, 1.0);
        float fBoost = max(1.0, focusW);

        vec3 col = litCol * litPart + darkRingCol * ringPart + earthshine * earthPart;
        col *= mix(0.28, 1.0, fNorm) * fBoost;

        float alpha = clamp(max(litPart, max(ringPart, earthPart)) * mix(0.30, 1.0, fNorm) * uBelowHorizonDim, 0.0, 1.0);
        if (alpha < 0.01) discard;

        gl_FragColor = vec4(max(col, vec3(0.0)), alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  // Soft Solar / Planetary Glow Disc Geometry
  const glowQuadGeo = new THREE.PlaneGeometry(1.0, 1.0);

  function createGlowMaterial(entityIdx, tintLinear, isSun = false) {
    return new THREE.ShaderMaterial({
      name: `Mat_SkySight_Glow_${entityIdx}`,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      side: THREE.FrontSide,
      uniforms: {
        uBaseColor: { value: setColorFromLinearRgb(new THREE.Color(), tintLinear) },
        uIsSun: { value: isSun ? 1.0 : 0.0 },
        uFocusTex: sharedUniforms.uFocusTex,
        uFocusActive: sharedUniforms.uFocusActive,
        uEntityIdx: { value: entityIdx },
        uBelowHorizonDim: { value: 1.0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv * 2.0 - 1.0;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform vec3 uBaseColor;
        uniform float uIsSun;
        uniform sampler2D uFocusTex;
        uniform float uFocusActive;
        uniform float uEntityIdx;
        uniform float uBelowHorizonDim;
        varying vec2 vUv;

        ${FOCUS_SAMPLE_GLSL}

        void main() {
          float r = length(vUv);
          if (r > 1.0) discard;
          float falloff = uIsSun > 0.5
            ? exp(-3.4 * r * r) * (1.0 - smoothstep(0.55, 1.0, r))
            : exp(-4.8 * r * r) * (1.0 - smoothstep(0.45, 1.0, r));
          float focusW = sampleFocusTex(uFocusTex, uFocusActive, uEntityIdx);
          float fNorm = clamp(focusW, 0.0, 1.0);
          float peak = uIsSun > 0.5 ? 0.58 : 0.36;
          float alpha = clamp(falloff * peak * mix(0.28, 1.0, fNorm) * uBelowHorizonDim, 0.0, 1.0);
          if (alpha < 0.008) discard;
          gl_FragColor = vec4(uBaseColor * max(1.0, focusW), alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
  }

  function createBodyFoilMaterial(name, entityIdx, preset) {
    const tint = PLANET_TINTS_LINEAR[name] || preset.ink.primaryRgb;
    const blended = [
      preset.ink.primaryRgb[0] * 0.72 + tint[0] * 0.28,
      preset.ink.primaryRgb[1] * 0.72 + tint[1] * 0.28,
      preset.ink.primaryRgb[2] * 0.72 + tint[2] * 0.28,
    ];
    return new THREE.ShaderMaterial({
      name: `Mat_SkySight_Body_${name}`,
      transparent: true,
      depthWrite: true,
      depthTest: true,
      side: THREE.FrontSide,
      uniforms: {
        uBaseColor: { value: setColorFromLinearRgb(new THREE.Color(), blended) },
        uMetallic: sharedUniforms.uMetallic,
        uRoughness: sharedUniforms.uRoughness,
        uHdrBoost: { value: preset.bloom.planetHdrBoost ?? 1.2 },
        uRetrograde: { value: 0.0 },
        uTime: sharedUniforms.uTime,
        uHoloMode: sharedUniforms.uHoloMode,
        uHoloCyanColor: sharedUniforms.uHoloCyanColor,
        uFocusTex: sharedUniforms.uFocusTex,
        uFocusActive: sharedUniforms.uFocusActive,
        uEntityIdx: { value: entityIdx },
        uBelowHorizonDim: { value: 1.0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vNormalLocal;
        varying vec3 vPosLocal;
        void main() {
          vNormalLocal = normalize(normal);
          vPosLocal = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform vec3 uBaseColor;
        uniform float uMetallic;
        uniform float uRoughness;
        uniform float uHdrBoost;
        uniform float uRetrograde;
        uniform float uTime;
        uniform float uHoloMode;
        uniform vec3 uHoloCyanColor;
        uniform sampler2D uFocusTex;
        uniform float uFocusActive;
        uniform float uEntityIdx;
        uniform float uBelowHorizonDim;

        varying vec3 vNormalLocal;
        varying vec3 vPosLocal;

        ${FOCUS_SAMPLE_GLSL}

        void main() {
          vec3 N = normalize(vNormalLocal);
          vec3 L = normalize(vec3(-0.52, 0.56, 0.64));
          vec3 V = vec3(0.0, 0.0, 1.0);
          vec3 H = normalize(L + V);
          float ndl = max(dot(N, L), 0.0);
          float spec = pow(max(dot(N, H), 1e-4), mix(16.0, 60.0, 1.0 - uRoughness)) * mix(0.18, 0.92, uMetallic);

          vec3 col = uBaseColor * (0.58 + 0.58 * ndl) + vec3(1.0, 0.95, 0.84) * spec * 0.55;
          col *= uHdrBoost;

          if (uRetrograde > 0.02) {
            float pulse = 0.5 + 0.5 * sin(uTime * 1.4);
            vec3 rxCol = mix(vec3(0.95, 0.30, 0.16), vec3(1.0, 0.44, 0.24), pulse * 0.45);
            col = mix(col, rxCol * 1.15, clamp(uRetrograde * 0.72, 0.0, 0.72));
          }

          if (uHoloMode > 0.001) {
            float fres = pow(max(1.0 - max(dot(N, V), 0.0), 1e-4), 2.5);
            col += uHoloCyanColor * fres * 0.24 * uHoloMode;
          }

          float focusW = sampleFocusTex(uFocusTex, uFocusActive, uEntityIdx);
          float fNorm = clamp(focusW, 0.0, 1.0);
          col *= mix(0.28, 1.0, fNorm) * max(1.0, focusW);

          float alpha = clamp(mix(0.32, 1.0, fNorm) * uBelowHorizonDim, 0.0, 1.0);
          if (alpha < 0.01) discard;

          gl_FragColor = vec4(max(col, vec3(0.0)), alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
  }

  function makeBody(name) {
    const entityIdx = ENTITY_SLOTS.PLANET_IDS[name] ?? 0;
    const isSun = name === "Sun";
    const isMoon = name === "Moon";
    const isSaturn = name === "Saturn";
    const isOuter = OUTER_PLANET_NAMES.has(name);

    let mesh;
    let mat;
    let ownsGeo = true;
    let baseScale = 1.0;

    if (isMoon) {
      mat = moonMat;
      mesh = new THREE.Mesh(moonGeo, mat);
      ownsGeo = false;
    } else if (isSun) {
      const geo = buildSunGeometry(0.92, 0.14);
      mat = createBodyFoilMaterial(name, entityIdx, presetState);
      mesh = new THREE.Mesh(geo, mat);
    } else if (isSaturn) {
      const geo = buildSaturnGeometry(0.00028);
      mat = createBodyFoilMaterial(name, entityIdx, presetState);
      mesh = new THREE.Mesh(geo, mat);
      baseScale = 420.0;
      mesh.scale.setScalar(baseScale);
    } else if (isOuter) {
      const geo = buildOuterPlanetGeometry(0.00145, 0.00024);
      mat = createBodyFoilMaterial(name, entityIdx, presetState);
      mesh = new THREE.Mesh(geo, mat);
      baseScale = 360.0;
      mesh.scale.setScalar(baseScale);
    } else {
      const geo = buildEngravedPlanetGeometry(0.00165, 0.00024);
      mat = createBodyFoilMaterial(name, entityIdx, presetState);
      mesh = new THREE.Mesh(geo, mat);
      baseScale = name === "Venus" || name === "Jupiter" ? 470.0 : 390.0;
      mesh.scale.setScalar(baseScale);
    }

    mesh.name = `SkySight_Body_${name}`;
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.renderOrder = isMoon || isSun ? 28 : 26;

    let glowMesh = null;
    let glowMat = null;
    if (isSun || isMoon || !isOuter) {
      const tint = PLANET_TINTS_LINEAR[name] || presetState.ink.primaryRgb;
      glowMat = createGlowMaterial(entityIdx, tint, isSun);
      glowMesh = new THREE.Mesh(glowQuadGeo, glowMat);
      glowMesh.name = `SkySight_Glow_${name}`;
      const gSize = isSun ? 6.4 : isMoon ? 4.4 : 2.8;
      glowMesh.scale.set(gSize, gSize, 1.0);
      glowMesh.visible = false;
      glowMesh.frustumCulled = false;
      glowMesh.renderOrder = 25;
      group.add(glowMesh);
    }

    const labelObj = createBillboardLabelSprite({
      text: name,
      fontPx: isSun || isMoon ? 42 : 34,
      italic: false,
      letterSpacingPx: 1.8,
      worldHeight: isSun || isMoon ? 2.45 : 2.05,
      renderOrder: 52,
    });
    labelObj.sprite.name = `SkySight_Label_${name}`;
    labelObj.sprite.visible = false;
    labelObj.material.color.copy(labelColorLinear);

    group.add(mesh);
    labelSpritesGroup.add(labelObj.sprite);

    const entry = {
      name,
      entityIndex: entityIdx,
      mesh,
      material: mat,
      ownsGeo,
      baseScale,
      glowMesh,
      glowMat,
      labelObj,
      enu: new THREE.Vector3(),
      visible: false,
      altDeg: 0,
      priority: PLANET_PRIORITY[name] ?? 50,
    };
    bodies.set(name, entry);
    return entry;
  }

  for (const name of ALLOWED_PLANET_NAMES) {
    makeBody(name);
  }

  const _sunEnu = new THREE.Vector3();
  const _moonEnu = new THREE.Vector3();
  const _localX = new THREE.Vector3();
  const _localY = new THREE.Vector3();
  const _localZ = new THREE.Vector3();
  const _rotMat = new THREE.Matrix4();
  const _skyMat3 = new THREE.Matrix3();
  const _tmpEastL = new THREE.Vector3();
  const _tmpUpL = new THREE.Vector3();
  const _tmpLabelPos = new THREE.Vector3();

  let latestSkyState = null;
  let latestFocusSet = null;

  function resolveBodyAltDeg(pl) {
    const rawAlt = toFiniteNumberOrNull(pl?.altDeg);
    const refrAlt = toFiniteNumberOrNull(pl?.refractedAltDeg);
    if (rawAlt !== null && rawAlt > -2) {
      return refrAlt ?? rawAlt;
    }
    return rawAlt ?? refrAlt;
  }

  function resolveBodyEnu(pl, skyState, outVec) {
    const azVal = toFiniteNumberOrNull(pl.azDeg);
    const altVal = resolveBodyAltDeg(pl);
    if (azVal !== null && altVal !== null) {
      azAltToEnu(azVal, altVal, outVec);
      return outVec.normalize();
    }
    if (Array.isArray(pl.j2000Vec) && skyState?.skyMatrix) {
      _skyMat3.fromArray(skyState.skyMatrix);
      outVec.set(pl.j2000Vec[0], pl.j2000Vec[1], pl.j2000Vec[2]);
      outVec.applyMatrix3(_skyMat3).normalize();
      return outVec;
    }
    return null;
  }

  function update(skyState, activeFocusSet = null) {
    latestSkyState = skyState;
    latestFocusSet = activeFocusSet;
    for (const entry of bodies.values()) {
      entry.visible = false;
      entry.mesh.visible = false;
      if (entry.glowMesh) entry.glowMesh.visible = false;
      entry.labelObj.sprite.visible = false;
    }
    if (!skyState) return;

    const planetsList = Array.isArray(skyState.planets)
      ? skyState.planets
      : skyState.planets && typeof skyState.planets === "object"
        ? Object.values(skyState.planets)
        : [];
    const combined = [...planetsList];
    if (skyState.moon && !combined.some((p) => p?.name === "Moon")) {
      combined.push({ name: "Moon", ...skyState.moon });
    }
    if (skyState.sun && !combined.some((p) => p?.name === "Sun")) {
      combined.push({ name: "Sun", ...skyState.sun });
    }

    const showOuter = Boolean(skyState.showOuterPlanets);
    const hideSun = Boolean(skyState.hideSun) || skyState.showSun === false;

    // Resolve Sun ENU first so Moon bright limb faces the real Sun in 3D space!
    const sunPl = combined.find((p) => p?.name === "Sun");
    const hasSunEnu = Boolean(sunPl && resolveBodyEnu(sunPl, skyState, _sunEnu));

    const visibleEntries = [];

    for (const pl of combined) {
      if (!pl || !ALLOWED_PLANET_NAMES.has(pl.name)) continue;
      if (pl.name === "Sun" && hideSun) continue;
      const entry = bodies.get(pl.name);
      if (!entry) continue;

      const isOuter = OUTER_PLANET_NAMES.has(pl.name);
      if (isOuter && !showOuter && !(activeFocusSet && activeFocusSet.has(entry.entityIndex))) {
        continue;
      }

      if (!resolveBodyEnu(pl, skyState, entry.enu)) continue;

      const plAltVal = resolveBodyAltDeg(pl);
      const altDeg =
        plAltVal !== null
          ? plAltVal
          : Math.asin(Math.max(-1, Math.min(1, entry.enu.z))) * RAD2DEG;
      entry.altDeg = altDeg;
      entry.visible = true;

      const belowDim = !arMode && altDeg < -1.0 ? 0.36 : 1.0;
      if (entry.material.uniforms.uBelowHorizonDim) {
        entry.material.uniforms.uBelowHorizonDim.value = belowDim;
      }
      if (entry.glowMat?.uniforms?.uBelowHorizonDim) {
        entry.glowMat.uniforms.uBelowHorizonDim.value = belowDim;
      }

      // Position at R_BODY = 90
      entry.mesh.position.copy(entry.enu).multiplyScalar(R_BODY);
      if (entry.glowMesh) {
        entry.glowMesh.position.copy(entry.enu).multiplyScalar(R_BODY + 0.15);
        orientBasisToOrigin(entry.enu, entry.glowMesh.quaternion);
        entry.glowMesh.visible = true;
      }

      if (pl.name === "Moon") {
        const phaseFrac = Number(
          pl.phaseFrac ?? pl.phase_frac ?? (pl.phasePct != null ? pl.phasePct / 100 : null) ?? 0.228
        );
        moonMat.uniforms.uPhaseFrac.value = phaseFrac;

        _moonEnu.copy(entry.enu);
        _localZ.copy(_moonEnu).negate();

        let oriented = false;
        if (hasSunEnu) {
          _localX.copy(_sunEnu).addScaledVector(_moonEnu, -_sunEnu.dot(_moonEnu));
          if (_localX.lengthSq() > 1e-6) {
            _localX.normalize();
            _localY.crossVectors(_localZ, _localX).normalize();
            _rotMat.makeBasis(_localX, _localY, _localZ);
            entry.mesh.quaternion.setFromRotationMatrix(_rotMat);
            oriented = true;
          }
        }
        if (!oriented) {
          orientBasisToOrigin(_moonEnu, entry.mesh.quaternion);
          // Fallback Moon limb in horizon-up ENU basis defaults toward lower-right Sunward arc
          entry.mesh.rotateZ(0.25);
        }
      } else {
        orientBasisToOrigin(entry.enu, entry.mesh.quaternion);
        if (entry.material.uniforms.uRetrograde) {
          const isRx = Boolean(pl.isRetrograde);
          const rxF = isRx ? Math.min(1.0, 0.3 + 0.7 * Number(pl.retrogradeFactor ?? 1.0)) : 0.0;
          entry.material.uniforms.uRetrograde.value = rxF;
        }
      }

      const isFocused = Boolean(activeFocusSet && activeFocusSet.has(entry.entityIndex));
      entry.mesh.scale.setScalar(entry.baseScale * (isFocused ? 1.24 : 1.0));
      entry.mesh.visible = true;
      visibleEntries.push(entry);
    }

    // De-collide Solar System labels in 3D angular space (higher priority planets win below-offset)
    visibleEntries.sort((a, b) => b.priority - a.priority);
    const placedDirs = [];

    for (let i = 0; i < visibleEntries.length; i++) {
      const entry = visibleEntries[i];
      const enu = entry.enu;
      const refUp = Math.abs(enu.z) < 0.995 ? _tmpRefUp.set(0, 0, 1) : _tmpRefUp.set(0, 1, 0);
      _tmpEastL.crossVectors(enu, refUp).normalize();
      _tmpUpL.crossVectors(_tmpEastL, enu).normalize();

      // Default offset slightly below body; flip above if colliding with a higher-priority label
      let offsetSign = -1.0;
      const bodyOffsetRad = entry.name === "Moon" || entry.name === "Sun" || entry.name === "Saturn" ? 0.036 : 0.028;

      const candidateBelow = _tmpLabelPos
        .copy(enu)
        .addScaledVector(_tmpUpL, -bodyOffsetRad)
        .normalize();

      let collidesBelow = false;
      for (const prev of placedDirs) {
        if (candidateBelow.distanceTo(prev) < 0.068) {
          collidesBelow = true;
          break;
        }
      }
      if (collidesBelow) {
        offsetSign = +1.0;
      }

      const finalDir = new THREE.Vector3()
        .copy(enu)
        .addScaledVector(_tmpUpL, offsetSign * bodyOffsetRad)
        .normalize();

      // Check second time if both below & above collide closely -> tuck slightly to East
      let collidesBoth = false;
      for (const prev of placedDirs) {
        if (finalDir.distanceTo(prev) < 0.055) {
          collidesBoth = true;
          break;
        }
      }
      if (collidesBoth) {
        finalDir.addScaledVector(_tmpEastL, 0.045).normalize();
      }

      placedDirs.push(finalDir);
      entry.labelObj.sprite.position.copy(finalDir).multiplyScalar(R_BODY - 0.6);
      const isFocused = Boolean(activeFocusSet && activeFocusSet.has(entry.entityIndex));
      const anyFocused = Boolean(activeFocusSet && activeFocusSet.size > 0);
      const dimOp = !arMode && entry.altDeg < -1.0 ? 0.42 : 0.96;
      entry.labelObj.material.opacity = anyFocused
        ? isFocused
          ? 1.0
          : dimOp * 0.34
        : dimOp;
      const lblScale = isFocused ? 1.15 : 1.0;
      entry.labelObj.sprite.scale.set(
        entry.labelObj.baseScaleX * lblScale,
        entry.labelObj.baseScaleY * lblScale,
        1.0
      );
      entry.labelObj.sprite.visible = true;
    }
  }

  function setArEnabled(enabled) {
    arMode = Boolean(enabled);
    if (latestSkyState) update(latestSkyState, latestFocusSet);
  }

  function applyPresetState(state) {
    setColorFromLinearRgb(moonMat.uniforms.uBaseColor.value, state.ink.primaryRgb);
    setColorFromLinearRgb(moonMat.uniforms.uDarkRingColor.value, state.ink.artRgb);
    moonMat.uniforms.uHdrBoost.value = state.bloom.moonHdrBoost ?? 1.2;
    setColorFromLinearRgb(labelColorLinear, state.ink.primaryRgb);

    for (const entry of bodies.values()) {
      entry.labelObj.material.color.copy(labelColorLinear);
      if (entry.name === "Moon") continue;
      const tint = PLANET_TINTS_LINEAR[entry.name] || state.ink.primaryRgb;
      const blended = [
        state.ink.primaryRgb[0] * 0.72 + tint[0] * 0.28,
        state.ink.primaryRgb[1] * 0.72 + tint[1] * 0.28,
        state.ink.primaryRgb[2] * 0.72 + tint[2] * 0.28,
      ];
      setColorFromLinearRgb(entry.material.uniforms.uBaseColor.value, blended);
      entry.material.uniforms.uHdrBoost.value = state.bloom.planetHdrBoost ?? 1.2;
      if (entry.glowMat) {
        const glowTint = [
          state.ink.primaryRgb[0] * 0.55 + tint[0] * 0.45,
          state.ink.primaryRgb[1] * 0.55 + tint[1] * 0.45,
          state.ink.primaryRgb[2] * 0.55 + tint[2] * 0.45,
        ];
        setColorFromLinearRgb(entry.glowMat.uniforms.uBaseColor.value, glowTint);
      }
    }
  }

  function getVisibleBodyDirs() {
    const out = [];
    for (const entry of bodies.values()) {
      if (entry.visible) out.push(entry.enu);
    }
    return out;
  }

  function dispose() {
    moonGeo.dispose();
    moonMat.dispose();
    glowQuadGeo.dispose();
    for (const entry of bodies.values()) {
      if (entry.ownsGeo) entry.mesh.geometry.dispose();
      if (entry.material !== moonMat) entry.material.dispose();
      if (entry.glowMat) entry.glowMat.dispose();
      entry.labelObj.texture.dispose();
      entry.labelObj.material.dispose();
      entry.labelObj.canvas.width = 0;
      entry.labelObj.canvas.height = 0;
    }
    bodies.clear();
  }

  return {
    group,
    labelSpritesGroup,
    bodies,
    update,
    setArEnabled,
    applyPresetState,
    getVisibleBodyDirs,
    dispose,
  };
}

// ---------------------------------------------------------------------------
// 7. Engraved Brass Horizon Compass Ring (alt = 0 deg, R = 88)
// ---------------------------------------------------------------------------

function createDomeHorizonLayer(presetState) {
  const group = new THREE.Group();
  group.name = "SkySight_Horizon_Compass";

  const positions = [];
  function pushQuad(a, b, c, d) {
    positions.push(
      a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2],
      a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2]
    );
  }

  // Primary engraved brass horizon circle belt at R_HORIZON = 88, z = 0
  const nSeg = 288;
  const ringHalfH = 0.13;
  for (let i = 0; i < nSeg; i++) {
    const a0 = (2.0 * Math.PI * i) / nSeg;
    const a1 = (2.0 * Math.PI * ((i + 1) % nSeg)) / nSeg;
    const x0 = R_HORIZON * Math.sin(a0);
    const y0 = R_HORIZON * Math.cos(a0);
    const x1 = R_HORIZON * Math.sin(a1);
    const y1 = R_HORIZON * Math.cos(a1);
    pushQuad(
      [x0, y0, -ringHalfH],
      [x1, y1, -ringHalfH],
      [x1, y1, +ringHalfH],
      [x0, y0, +ringHalfH]
    );
  }

  // Subtle companion double-hairline rim slightly above/below for astrolabe craft
  const outerRimOffset = 0.34;
  const rimHalfH = 0.045;
  for (let i = 0; i < nSeg; i++) {
    const a0 = (2.0 * Math.PI * i) / nSeg;
    const a1 = (2.0 * Math.PI * ((i + 1) % nSeg)) / nSeg;
    const x0 = R_HORIZON * Math.sin(a0);
    const y0 = R_HORIZON * Math.cos(a0);
    const x1 = R_HORIZON * Math.sin(a1);
    const y1 = R_HORIZON * Math.cos(a1);
    pushQuad(
      [x0, y0, outerRimOffset - rimHalfH],
      [x1, y1, outerRimOffset - rimHalfH],
      [x1, y1, outerRimOffset + rimHalfH],
      [x0, y0, outerRimOffset + rimHalfH]
    );
  }

  // 5 deg minor ticks & 15 deg major ticks
  for (let az = 0; az < 360; az += 5) {
    const isCardinal = az % 45 === 0;
    const isMajor = az % 15 === 0;
    const azRad = az * DEG2RAD;
    const sinAz = Math.sin(azRad);
    const cosAz = Math.cos(azRad);
    // Tangent vector in XY plane
    const tx = cosAz;
    const ty = -sinAz;
    const cx = R_HORIZON * sinAz;
    const cy = R_HORIZON * cosAz;

    const halfW = isCardinal ? 0.13 : isMajor ? 0.095 : 0.055;
    const zBot = isCardinal ? -1.15 : isMajor ? -0.82 : -0.45;
    const zTop = isCardinal ? +1.45 : isMajor ? +1.05 : +0.58;

    pushQuad(
      [cx - tx * halfW, cy - ty * halfW, zBot],
      [cx + tx * halfW, cy + ty * halfW, zBot],
      [cx + tx * halfW, cy + ty * halfW, zTop],
      [cx - tx * halfW, cy - ty * halfW, zTop]
    );
  }

  const ringGeo = new THREE.BufferGeometry();
  ringGeo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  ringGeo.computeVertexNormals();

  const ringMat = new THREE.ShaderMaterial({
    name: "Mat_SkySight_HorizonRing",
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    uniforms: {
      uBaseColor: { value: setColorFromLinearRgb(new THREE.Color(), presetState.ink.greatCircleRgb) },
      uOpacity: { value: 0.88 },
    },
    vertexShader: /* glsl */ `
      void main() {
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform vec3 uBaseColor;
      uniform float uOpacity;
      void main() {
        vec3 brassCol = mix(uBaseColor, vec3(0.86, 0.68, 0.34), 0.32);
        gl_FragColor = vec4(brassCol, uOpacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const ringMesh = new THREE.Mesh(ringGeo, ringMat);
  ringMesh.name = "SkySight_Horizon_RingMesh";
  ringMesh.renderOrder = 36;
  ringMesh.frustumCulled = false;
  group.add(ringMesh);

  // Cardinal / Intercardinal Labels (N, NE, E, SE, S, SW, W, NW) & Azimuth Degree Labels
  const labelObjs = [];
  const cardinals = [
    [0, "N"],
    [45, "NE"],
    [90, "E"],
    [135, "SE"],
    [180, "S"],
    [225, "SW"],
    [270, "W"],
    [315, "NW"],
  ];

  const primaryTint = new THREE.Color();
  setColorFromLinearRgb(primaryTint, presetState.ink.primaryRgb);
  const subTint = new THREE.Color();
  setColorFromLinearRgb(subTint, presetState.ink.greatCircleRgb);

  for (const [az, text] of cardinals) {
    const isPrimary = az % 90 === 0;
    const lbl = createBillboardLabelSprite({
      text,
      fontPx: isPrimary ? 46 : 38,
      fontWeight: isPrimary ? "600" : "400",
      letterSpacingPx: 2.2,
      worldHeight: isPrimary ? 3.25 : 2.60,
      renderOrder: 46,
    });
    const rAz = az * DEG2RAD;
    lbl.sprite.position.set(
      (R_HORIZON - 0.5) * Math.sin(rAz),
      (R_HORIZON - 0.5) * Math.cos(rAz),
      isPrimary ? 3.0 : 2.5
    );
    lbl.material.color.copy(primaryTint);
    lbl.material.opacity = isPrimary ? 0.96 : 0.84;
    lbl.isPrimary = true;
    group.add(lbl.sprite);
    labelObjs.push(lbl);
  }

  // Azimuth degree markers every 30 deg (skipping 0/90/180/270 or tucked below ring so zero clutter)
  for (let az = 0; az < 360; az += 30) {
    const lbl = createBillboardLabelSprite({
      text: `${az}°`,
      fontPx: 30,
      letterSpacingPx: 1.0,
      worldHeight: 1.95,
      renderOrder: 45,
    });
    const rAz = az * DEG2RAD;
    lbl.sprite.position.set(
      (R_HORIZON - 0.5) * Math.sin(rAz),
      (R_HORIZON - 0.5) * Math.cos(rAz),
      -2.45
    );
    lbl.material.color.copy(subTint);
    lbl.material.opacity = 0.72;
    lbl.isPrimary = false;
    group.add(lbl.sprite);
    labelObjs.push(lbl);
  }

  function applyPresetState(state) {
    setColorFromLinearRgb(ringMat.uniforms.uBaseColor.value, state.ink.greatCircleRgb);
    setColorFromLinearRgb(primaryTint, state.ink.primaryRgb);
    setColorFromLinearRgb(subTint, state.ink.greatCircleRgb);
    for (const lbl of labelObjs) {
      lbl.material.color.copy(lbl.isPrimary ? primaryTint : subTint);
    }
  }

  function dispose() {
    ringGeo.dispose();
    ringMat.dispose();
    for (const lbl of labelObjs) {
      lbl.texture.dispose();
      lbl.material.dispose();
      lbl.canvas.width = 0;
      lbl.canvas.height = 0;
    }
    labelObjs.length = 0;
  }

  return { group, applyPresetState, dispose };
}

// ---------------------------------------------------------------------------
// 8. Constellation Centroid Labels (Respects Sky Veil, Horizon & Focus/Trace)
// ---------------------------------------------------------------------------

function createConstellationLabelLayer(catalogs, presetState) {
  const group = new THREE.Group();
  group.name = "SkySight_ConstellationLabels";

  const entries = [];
  const rawList =
    catalogs?.meta?.constellations ||
    (catalogs?.constellationByEntity ? Array.from(catalogs.constellationByEntity.values()) : []);

  const artColor = new THREE.Color();
  const focusColor = new THREE.Color();
  setColorFromLinearRgb(artColor, presetState.ink.artRgb);
  setColorFromLinearRgb(focusColor, presetState.ink.primaryRgb);

  for (const c of rawList) {
    if (!c || c.hasArt === false || !c.name || !Array.isArray(c.centroidJ2000)) continue;
    const [cx, cy, cz] = c.centroidJ2000;
    const len = Math.hypot(cx, cy, cz) || 1.0;

    // Prefer top-scored in-body label pocket if available in sky_meta.json
    let lx = cx / len;
    let ly = cy / len;
    let lz = cz / len;
    if (Array.isArray(c.labelPocketsJ2000) && c.labelPocketsJ2000.length > 0) {
      const p0 = c.labelPocketsJ2000[0];
      const plen = Math.hypot(p0.ex, p0.ey, p0.ez) || 1.0;
      lx = p0.ex / plen;
      ly = p0.ey / plen;
      lz = p0.ez / plen;
    }

    const lbl = createBillboardLabelSprite({
      text: c.name.toUpperCase(),
      fontPx: 32,
      italic: false,
      letterSpacingPx: 2.6,
      worldHeight: 2.05,
      renderOrder: 40,
    });
    lbl.material.color.copy(artColor);
    lbl.sprite.position.set(lx * R_CON_LABEL, ly * R_CON_LABEL, lz * R_CON_LABEL);
    lbl.sprite.visible = false;
    group.add(lbl.sprite);

    entries.push({
      entityIndex: Number(c.entityIndex),
      j2000: new THREE.Vector3(lx, ly, lz),
      enu: new THREE.Vector3(),
      lbl,
    });
  }

  const _skyMat = new THREE.Matrix3();
  let arMode = false;

  function update(skyMatrixArr, veilWeight, activeFocusSet, tracedSet, planetDirs = []) {
    if (!skyMatrixArr) return;
    _skyMat.fromArray(skyMatrixArr);

    const anyFocus = Boolean(activeFocusSet && activeFocusSet.size > 0);

    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      e.enu.copy(e.j2000).applyMatrix3(_skyMat).normalize();

      const isFocused = Boolean(activeFocusSet && activeFocusSet.has(e.entityIndex));
      const isTraced = Boolean(tracedSet && tracedSet.has(e.entityIndex));
      const highlighted = isFocused || isTraced;

      if (veilWeight < 0.02 && !highlighted) {
        e.lbl.sprite.visible = false;
        continue;
      }

      // Avoid clashing directly on top of visible planet labels
      let nearPlanet = false;
      if (!highlighted && planetDirs.length > 0) {
        for (let p = 0; p < planetDirs.length; p++) {
          if (e.enu.distanceTo(planetDirs[p]) < 0.065) {
            nearPlanet = true;
            break;
          }
        }
      }
      if (nearPlanet) {
        e.lbl.sprite.visible = false;
        continue;
      }

      // Avoid colliding with the engraved horizon compass band & degree numerals
      if (!highlighted && Math.abs(e.enu.z) < 0.062) {
        e.lbl.sprite.visible = false;
        continue;
      }

      e.lbl.sprite.position.copy(e.enu).multiplyScalar(R_CON_LABEL);
      e.lbl.sprite.visible = true;

      const belowDim = !arMode && e.enu.z < -0.02 ? 0.34 : 1.0;
      const baseOp = highlighted ? 0.98 : 0.68 * Math.min(1.0, veilWeight * 1.15);
      const focusMul = anyFocus ? (highlighted ? 1.0 : 0.22) : 1.0;
      e.lbl.material.opacity = Math.max(0.0, Math.min(1.0, baseOp * focusMul * belowDim));
      e.lbl.material.color.copy(highlighted ? focusColor : artColor);

      const s = highlighted ? 1.16 : 1.0;
      e.lbl.sprite.scale.set(e.lbl.baseScaleX * s, e.lbl.baseScaleY * s, 1.0);
    }
  }

  function setArEnabled(enabled) {
    arMode = Boolean(enabled);
  }

  function applyPresetState(state) {
    setColorFromLinearRgb(artColor, state.ink.artRgb);
    setColorFromLinearRgb(focusColor, state.ink.primaryRgb);
  }

  function dispose() {
    for (const e of entries) {
      e.lbl.texture.dispose();
      e.lbl.material.dispose();
      e.lbl.canvas.width = 0;
      e.lbl.canvas.height = 0;
    }
    entries.length = 0;
  }

  return { group, entries, update, setArEnabled, applyPresetState, dispose };
}

// ---------------------------------------------------------------------------
// 9. Main Public Factory: createSkySightDome
// ---------------------------------------------------------------------------

/**
 * Create Mode B — True First-Person 3D Sky Dome & Live Camera AR Overlay Renderer.
 *
 * @param {object} params
 * @param {HTMLElement} params.containerEl
 * @param {object} params.catalogs
 * @param {object|Function|null} [params.resolver=null]
 * @param {string} [params.initialPreset=DEFAULT_PRESET_ID]
 * @param {'figures'|'veiled'|'stars'} [params.initialSkyVeil='figures']
 */
export function createSkySightDome({
  containerEl,
  catalogs,
  resolver = null,
  initialPreset = DEFAULT_PRESET_ID,
  initialSkyVeil = "figures",
} = {}) {
  if (!containerEl || typeof containerEl.appendChild !== "function") {
    throw new Error("createSkySightDome requires a valid DOM containerEl");
  }
  if (typeof document === "undefined") {
    throw new Error("createSkySightDome requires a browser DOM environment");
  }

  let disposed = false;

  // Ensure container creates a positioning context for video & canvas overlays
  if (typeof window !== "undefined" && typeof window.getComputedStyle === "function") {
    const pos = window.getComputedStyle(containerEl).position;
    if (!pos || pos === "static") {
      containerEl.style.position = "relative";
    }
  }

  // Lazily create <video id="sky-sight-ar-video"> behind <canvas>
  const videoEl = document.createElement("video");
  videoEl.id = "sky-sight-ar-video";
  videoEl.playsInline = true;
  videoEl.muted = true;
  videoEl.autoplay = true;
  videoEl.setAttribute("playsinline", "");
  videoEl.setAttribute("muted", "");
  videoEl.setAttribute("autoplay", "");
  Object.assign(videoEl.style, {
    position: "absolute",
    inset: "0",
    width: "100%",
    height: "100%",
    objectFit: "cover",
    display: "none",
    zIndex: "0",
    pointerEvents: "none",
  });
  containerEl.appendChild(videoEl);

  // Lazily create <canvas id="sky-sight-dome-canvas">
  const canvasEl = document.createElement("canvas");
  canvasEl.id = "sky-sight-dome-canvas";
  Object.assign(canvasEl.style, {
    position: "absolute",
    inset: "0",
    width: "100%",
    height: "100%",
    display: "block",
    zIndex: "1",
    background: "transparent",
  });
  containerEl.appendChild(canvasEl);

  // Initialize WebGLRenderer with alpha transparency & ACESFilmicToneMapping
  const renderer = new THREE.WebGLRenderer({
    canvas: canvasEl,
    alpha: true,
    antialias: true,
    powerPreference: "high-performance",
  });
  const pixelRatio = Math.min(
    typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1,
    2
  );
  renderer.setPixelRatio(pixelRatio);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const initW = Math.max(1, containerEl.clientWidth || (typeof window !== "undefined" ? window.innerWidth : 800));
  const initH = Math.max(1, containerEl.clientHeight || (typeof window !== "undefined" ? window.innerHeight : 600));
  renderer.setSize(initW, initH, false);

  // PerspectiveCamera at origin (0,0,0) inside ENU sphere (zero gimbal lock via quaternion)
  let currentFovDeg = 62.0;
  function computeEffectiveVerticalFov(baseFovDeg, aspectRatio) {
    if (!(aspectRatio > 0 && aspectRatio < 0.95)) return baseFovDeg;
    // Prevent narrow portrait screens (e.g. 390x844) from squishing horizontal FOV to ~31 deg
    const minHalfHRad = 23.0 * DEG2RAD;
    const neededVRad = 2.0 * Math.atan(Math.tan(minHalfHRad) / Math.max(0.42, aspectRatio));
    return Math.max(baseFovDeg, Math.min(92.0, neededVRad * RAD2DEG));
  }
  const initAspect = initW / initH;
  const camera = new THREE.PerspectiveCamera(
    computeEffectiveVerticalFov(currentFovDeg, initAspect),
    initAspect,
    0.1,
    300
  );
  camera.position.set(0, 0, 0);
  camera.quaternion.copy(buildDefaultLookQuaternion(215.0, 28.0));
  camera.updateMatrixWorld();

  const scene = new THREE.Scene();

  // State tracking: Preset, AR, Sky Veil, Focus & Trace
  let arEnabled = false;
  let currentPresetState = resolvePresetState(initialPreset);
  let fromPresetState = currentPresetState;
  let toPresetState = currentPresetState;
  let targetPresetId = currentPresetState.id;
  let presetTransitionT = 1.0;
  const PRESET_TRANSITION_DUR = 0.42;

  let skyVeilMode = normalizeSkyVeilMode(initialSkyVeil);
  let constellationVeilCur = SKY_VEIL_WEIGHTS[skyVeilMode];
  let constellationVeilTarget = constellationVeilCur;
  let gridVeilCur = skyVeilMode === "stars" ? 0.35 : skyVeilMode === "veiled" ? 0.62 : 1.0;
  let gridVeilTarget = gridVeilCur;

  const focusController = createFocusController({
    dimLevel: 0.56,
    highlightBoost: 1.12,
    dampSpeed: 11.5,
  });
  const focusTexObj = createFocusDataTexture();
  uploadFocusWeights(focusTexObj, focusController.weights);
  let focusActiveBlend = 0.0;

  // Separate 256x1 trace mask texture so traced entities get distinct illumination boost
  const traceData = new Uint8Array(ENTITY_SLOTS.MAX_ENTITIES);
  const traceTexture = new THREE.DataTexture(
    traceData,
    ENTITY_SLOTS.MAX_ENTITIES,
    1,
    THREE.RedFormat,
    THREE.UnsignedByteType
  );
  traceTexture.minFilter = THREE.NearestFilter;
  traceTexture.magFilter = THREE.NearestFilter;
  traceTexture.wrapS = THREE.ClampToEdgeWrapping;
  traceTexture.wrapT = THREE.ClampToEdgeWrapping;
  traceTexture.generateMipmaps = false;
  traceTexture.needsUpdate = true;

  const focusedIds = new Set();
  const tracedIds = new Set();
  const combinedHighlightIds = new Set();

  // Shared uniforms referenced across dome layers
  const sharedUniforms = {
    uSkyMatrix: { value: new THREE.Matrix3().identity() },
    uEqToEnuMatrix: { value: new THREE.Matrix3().identity() },
    uObliquityRad: { value: 23.437 * DEG2RAD },
    uTime: { value: 0.0 },
    uFovScale: { value: 1.0 },
    uMinLineHalfWRad: { value: 0.0008 },
    uConstellationVeil: { value: constellationVeilCur },
    uGridVeil: { value: gridVeilCur },
    uMetallic: { value: currentPresetState.foil.metallic },
    uRoughness: { value: currentPresetState.foil.roughness },
    uStrokeWeightScale: { value: currentPresetState.strokeWeight },
    uHoloMode: { value: currentPresetState.holo?.mode ?? 0.0 },
    uHoloCyanColor: {
      value: setColorFromLinearRgb(new THREE.Color(), currentPresetState.holo.cyanAccentRgb),
    },
    uFocusTex: { value: focusTexObj.texture },
    uFocusActive: { value: 0.0 },
    uTraceTex: { value: traceTexture },
    uTraceActive: { value: 0.0 },
  };

  function updateFovDerivedUniforms(w, h) {
    const safeH = Math.max(1, h);
    const fovRad = currentFovDeg * DEG2RAD;
    const radPerPx = fovRad / safeH;
    // Scale angular star/stipple size slightly with FOV so zooming in/out remains balanced
    sharedUniforms.uFovScale.value = Math.max(0.58, Math.min(1.35, Math.sqrt(currentFovDeg / 62.0)));
    sharedUniforms.uMinLineHalfWRad.value = Math.max(0.00045, radPerPx * 0.72);
    // Reference w so unused parameter warning stays clear
    if (w < 0) sharedUniforms.uMinLineHalfWRad.value = 0.0008;
  }
  updateFovDerivedUniforms(initW, initH);

  // Build all 7 astronomical & cartographic layers
  const domeLayer = createDomeBackdropLayer(sharedUniforms, currentPresetState);
  const starLayer = createDomeStarLayers(catalogs?.stars, sharedUniforms, currentPresetState);
  const constellationLayer = createDomeConstellationLayer(
    catalogs?.constellations,
    sharedUniforms,
    currentPresetState
  );
  const milkyWayLayer = createDomeMilkyWayLayer(
    catalogs?.milkyWay ?? catalogs?.milkyway,
    sharedUniforms,
    currentPresetState
  );
  const greatCirclesLayer = createDomeGreatCirclesLayer(sharedUniforms, currentPresetState);
  const solarSystemLayer = createDomeSolarSystemLayer(sharedUniforms, currentPresetState);
  const horizonLayer = createDomeHorizonLayer(currentPresetState);
  const constellationLabelLayer = createConstellationLabelLayer(catalogs, currentPresetState);

  scene.add(domeLayer.domeMesh);
  if (milkyWayLayer.mesh) scene.add(milkyWayLayer.mesh);
  scene.add(constellationLayer.mesh);
  scene.add(greatCirclesLayer.group);
  scene.add(starLayer.group);
  scene.add(solarSystemLayer.group);
  scene.add(solarSystemLayer.labelSpritesGroup);
  scene.add(domeLayer.groundMesh);
  scene.add(horizonLayer.group);
  scene.add(constellationLabelLayer.group);

  // Keep latest sky state so preset/veil/AR updates stay consistent
  let latestSkyState = null;
  let lastViewportW = initW;
  let lastViewportH = initH;

  function applyClearColor() {
    if (arEnabled) {
      renderer.setClearColor(0x000000, 0);
    } else {
      const clearHex = linearRgbToCssHex(currentPresetState.paper.backdropRgb);
      renderer.setClearColor(clearHex, 1);
    }
  }

  function applyVisualState(state) {
    currentPresetState = state;
    renderer.toneMappingExposure = state.lighting?.exposure ?? 1.0;

    sharedUniforms.uMetallic.value = state.foil.metallic;
    sharedUniforms.uRoughness.value = state.foil.roughness;
    sharedUniforms.uStrokeWeightScale.value = state.strokeWeight;
    sharedUniforms.uHoloMode.value = state.holo?.mode ?? 0.0;
    setColorFromLinearRgb(
      sharedUniforms.uHoloCyanColor.value,
      state.holo?.cyanAccentRgb || [0.36, 0.88, 1.0]
    );

    domeLayer.applyPresetState(state);
    starLayer.applyPresetState(state);
    constellationLayer.applyPresetState(state);
    milkyWayLayer.applyPresetState(state);
    greatCirclesLayer.applyPresetState(state);
    solarSystemLayer.applyPresetState(state);
    horizonLayer.applyPresetState(state);
    constellationLabelLayer.applyPresetState(state);
    applyClearColor();
  }
  applyVisualState(currentPresetState);

  // Normalize arbitrary entity IDs (numeric ID, constellation IAU code, planet name, or resolver)
  function normalizeEntityIdsIntoSet(ids, targetSet) {
    targetSet.clear();
    if (ids == null) return;
    const list =
      ids instanceof Set || Array.isArray(ids)
        ? Array.from(ids)
        : typeof ids === "string" || typeof ids === "number"
          ? [ids]
          : [];

    for (const raw of list) {
      if (raw == null) continue;
      if (typeof raw === "number" && Number.isFinite(raw)) {
        const idx = Math.round(raw);
        if (idx >= 0 && idx < ENTITY_SLOTS.MAX_ENTITIES) targetSet.add(idx);
        continue;
      }
      if (typeof raw === "string") {
        const trimmed = raw.trim();
        if (!trimmed) continue;
        if (/^\d+$/.test(trimmed)) {
          const num = Number(trimmed);
          if (num >= 0 && num < ENTITY_SLOTS.MAX_ENTITIES) targetSet.add(num);
          continue;
        }
        if (ENTITY_SLOTS.PLANET_IDS[trimmed] != null) {
          targetSet.add(ENTITY_SLOTS.PLANET_IDS[trimmed]);
          continue;
        }
        const conMatch = catalogs?.constellationByCode?.get(trimmed.toLowerCase());
        if (conMatch && Number.isFinite(conMatch.entityIndex)) {
          targetSet.add(conMatch.entityIndex);
          continue;
        }
        if (typeof resolver === "function") {
          const resolved = resolver(trimmed);
          if (Number.isFinite(resolved)) targetSet.add(Math.round(resolved));
        } else if (resolver && typeof resolver.resolveEntityId === "function") {
          const resolved = resolver.resolveEntityId(trimmed);
          if (Number.isFinite(resolved)) targetSet.add(Math.round(resolved));
        }
      }
    }
  }

  function syncFocusAndTrace(immediate = false) {
    combinedHighlightIds.clear();
    for (const id of focusedIds) combinedHighlightIds.add(id);
    for (const id of tracedIds) combinedHighlightIds.add(id);

    if (combinedHighlightIds.size > 0) {
      focusController.selectMany(combinedHighlightIds);
    } else {
      focusController.clear();
    }

    traceData.fill(0);
    for (const id of tracedIds) {
      if (id >= 0 && id < ENTITY_SLOTS.MAX_ENTITIES) {
        traceData[id] = 255;
      }
    }
    traceTexture.needsUpdate = true;
    sharedUniforms.uTraceActive.value = tracedIds.size > 0 ? 1.0 : 0.0;

    if (immediate) {
      focusController.snap();
      focusActiveBlend = focusController.isActive() ? 1.0 : 0.0;
      sharedUniforms.uFocusActive.value = focusActiveBlend;
      uploadFocusWeights(focusTexObj, focusController.weights);
    }

    if (latestSkyState) {
      solarSystemLayer.update(latestSkyState, combinedHighlightIds);
      constellationLabelLayer.update(
        latestSkyState.skyMatrix,
        constellationVeilCur,
        combinedHighlightIds,
        tracedIds,
        solarSystemLayer.getVisibleBodyDirs()
      );
    }
  }

  // -------------------------------------------------------------------------
  // Public API
  // -------------------------------------------------------------------------

  function setSkyState(skyState) {
    if (disposed || !skyState) return;
    latestSkyState = skyState;

    if (skyState.skyMatrix) {
      if (skyState.skyMatrix.isMatrix3) {
        sharedUniforms.uSkyMatrix.value.copy(skyState.skyMatrix);
      } else {
        sharedUniforms.uSkyMatrix.value.fromArray(skyState.skyMatrix);
      }
    }
    if (skyState.eqToEnuMatrix) {
      if (skyState.eqToEnuMatrix.isMatrix3) {
        sharedUniforms.uEqToEnuMatrix.value.copy(skyState.eqToEnuMatrix);
      } else {
        sharedUniforms.uEqToEnuMatrix.value.fromArray(skyState.eqToEnuMatrix);
      }
    } else {
      // Defensive fallback: compute pure Equatorial-of-Date -> ENU directly so Ecliptic/Equator
      // arcs are never double-precessed by falling back to skyMatrix (E * P).
      const lstDeg = toFiniteNumberOrNull(skyState.timeState?.lstDeg ?? skyState.lstDeg);
      const latDeg = toFiniteNumberOrNull(skyState.latDeg);
      if (lstDeg !== null && latDeg !== null) {
        sharedUniforms.uEqToEnuMatrix.value.fromArray(buildEqToEnuMatrix(lstDeg, latDeg));
      } else if (skyState.skyMatrix) {
        sharedUniforms.uEqToEnuMatrix.value.copy(sharedUniforms.uSkyMatrix.value);
      }
    }

    const oblDeg = toFiniteNumberOrNull(skyState.timeState?.obliquityDeg);
    if (oblDeg !== null) {
      sharedUniforms.uObliquityRad.value = oblDeg * DEG2RAD;
    }

    solarSystemLayer.update(skyState, combinedHighlightIds);
    if (skyState.skyMatrix) {
      constellationLabelLayer.update(
        skyState.skyMatrix,
        constellationVeilCur,
        combinedHighlightIds,
        tracedIds,
        solarSystemLayer.getVisibleBodyDirs()
      );
    }
  }

  function setPreset(presetId, options = {}) {
    if (disposed) return;
    const nextState = resolvePresetState(presetId);
    targetPresetId = nextState.id;
    if (options.immediate) {
      fromPresetState = nextState;
      toPresetState = nextState;
      presetTransitionT = 1.0;
      applyVisualState(nextState);
    } else {
      fromPresetState = currentPresetState;
      toPresetState = nextState;
      presetTransitionT = 0.0;
    }
  }

  function setSkyVeilMode(mode, options = {}) {
    if (disposed) return skyVeilMode;
    skyVeilMode = normalizeSkyVeilMode(mode);
    constellationVeilTarget = SKY_VEIL_WEIGHTS[skyVeilMode];
    gridVeilTarget = skyVeilMode === "planets" ? 0.16 : skyVeilMode === "stars" ? 0.35 : skyVeilMode === "veiled" ? 0.62 : 1.0;

    if (options.immediate) {
      constellationVeilCur = constellationVeilTarget;
      gridVeilCur = gridVeilTarget;
      sharedUniforms.uConstellationVeil.value = constellationVeilCur;
      sharedUniforms.uGridVeil.value = gridVeilCur;
      if (latestSkyState?.skyMatrix) {
        constellationLabelLayer.update(
          latestSkyState.skyMatrix,
          constellationVeilCur,
          combinedHighlightIds,
          tracedIds,
          solarSystemLayer.getVisibleBodyDirs()
        );
      }
    }
    return skyVeilMode;
  }

  function setCameraQuaternion(quatArrayOrThreeQuat) {
    if (disposed || !quatArrayOrThreeQuat) return;
    if (quatArrayOrThreeQuat.isQuaternion) {
      camera.quaternion.copy(quatArrayOrThreeQuat).normalize();
    } else if (Array.isArray(quatArrayOrThreeQuat) || ArrayBuffer.isView(quatArrayOrThreeQuat)) {
      if (quatArrayOrThreeQuat.length >= 4) {
        camera.quaternion
          .set(
            Number(quatArrayOrThreeQuat[0]),
            Number(quatArrayOrThreeQuat[1]),
            Number(quatArrayOrThreeQuat[2]),
            Number(quatArrayOrThreeQuat[3])
          )
          .normalize();
      }
    } else if (
      typeof quatArrayOrThreeQuat === "object" &&
      quatArrayOrThreeQuat.x != null &&
      quatArrayOrThreeQuat.w != null
    ) {
      camera.quaternion
        .set(
          Number(quatArrayOrThreeQuat.x),
          Number(quatArrayOrThreeQuat.y),
          Number(quatArrayOrThreeQuat.z),
          Number(quatArrayOrThreeQuat.w)
        )
        .normalize();
    }
  }

  function setFov(fovDeg) {
    if (disposed) return;
    const clamped = Math.max(18.0, Math.min(110.0, Number(fovDeg) || 62.0));
    currentFovDeg = clamped;
    const aspect = Math.max(0.25, lastViewportW / Math.max(1, lastViewportH));
    camera.fov = computeEffectiveVerticalFov(currentFovDeg, aspect);
    camera.updateProjectionMatrix();
    updateFovDerivedUniforms(lastViewportW, lastViewportH);
  }

  function getFovInfo() {
    const aspect = Math.max(0.25, lastViewportW / Math.max(1, lastViewportH));
    const vFovDeg = camera.fov;
    const hFovDeg = 2.0 * Math.atan(Math.tan((vFovDeg * DEG2RAD) * 0.5) * aspect) * RAD2DEG;
    return { requestedFovDeg: currentFovDeg, effectiveFovDeg: vFovDeg, hFovDeg };
  }

  function setArEnabled(enabled) {
    if (disposed) return;
    arEnabled = Boolean(enabled);
    videoEl.style.display = arEnabled ? "block" : "none";
    domeLayer.domeMesh.visible = !arEnabled;
    domeLayer.groundMesh.visible = !arEnabled;
    solarSystemLayer.setArEnabled(arEnabled);
    constellationLabelLayer.setArEnabled(arEnabled);
    if (latestSkyState?.skyMatrix) {
      constellationLabelLayer.update(
        latestSkyState.skyMatrix,
        constellationVeilCur,
        combinedHighlightIds,
        tracedIds,
        solarSystemLayer.getVisibleBodyDirs()
      );
    }
    applyClearColor();
  }

  function getVideoElement() {
    return videoEl;
  }

  function setFocusedEntities(ids, options = {}) {
    if (disposed) return;
    normalizeEntityIdsIntoSet(ids, focusedIds);
    syncFocusAndTrace(Boolean(options.immediate));
  }

  function setTracedEntities(ids, options = {}) {
    if (disposed) return;
    normalizeEntityIdsIntoSet(ids, tracedIds);
    syncFocusAndTrace(Boolean(options.immediate));
  }

  function resize(w, h) {
    if (disposed) return;
    const safeW = Math.max(1, Math.floor(Number(w) || containerEl.clientWidth || 1));
    const safeH = Math.max(1, Math.floor(Number(h) || containerEl.clientHeight || 1));
    lastViewportW = safeW;
    lastViewportH = safeH;
    const pr = Math.min(
      typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1,
      2
    );
    renderer.setPixelRatio(pr);
    renderer.setSize(safeW, safeH, false);
    const aspect = safeW / safeH;
    camera.aspect = aspect;
    camera.fov = computeEffectiveVerticalFov(currentFovDeg, aspect);
    camera.updateProjectionMatrix();
    updateFovDerivedUniforms(safeW, safeH);
  }

  function renderOnce(dtSec = 1.0 / 60.0) {
    if (disposed) return;
    const dt = Math.max(0.0, Math.min(0.1, Number.isFinite(dtSec) ? dtSec : 1.0 / 60.0));
    sharedUniforms.uTime.value += dt;

    // 1. Smoothly step preset cross-fade
    if (presetTransitionT < 1.0) {
      presetTransitionT = Math.min(1.0, presetTransitionT + Math.max(dt, 0.001) / PRESET_TRANSITION_DUR);
      const ease = presetTransitionT < 0.5
        ? 4 * presetTransitionT * presetTransitionT * presetTransitionT
        : 1 - Math.pow(-2 * presetTransitionT + 2, 3) / 2;
      const blended = lerpPresetState(fromPresetState, toPresetState, ease);
      applyVisualState(blended);
      if (presetTransitionT >= 1.0) {
        currentPresetState = toPresetState;
      }
    }

    // 2. Smoothly step sky veil transition
    const veilAlpha = 1.0 - Math.exp(-10.0 * Math.max(dt, 0.001));
    let veilChanged = false;
    if (Math.abs(constellationVeilTarget - constellationVeilCur) > 1e-3) {
      constellationVeilCur += (constellationVeilTarget - constellationVeilCur) * veilAlpha;
      veilChanged = true;
    } else if (constellationVeilCur !== constellationVeilTarget) {
      constellationVeilCur = constellationVeilTarget;
      veilChanged = true;
    }
    if (Math.abs(gridVeilTarget - gridVeilCur) > 1e-3) {
      gridVeilCur += (gridVeilTarget - gridVeilCur) * veilAlpha;
    } else {
      gridVeilCur = gridVeilTarget;
    }
    sharedUniforms.uConstellationVeil.value = constellationVeilCur;
    sharedUniforms.uGridVeil.value = gridVeilCur;

    if (veilChanged && latestSkyState?.skyMatrix) {
      constellationLabelLayer.update(
        latestSkyState.skyMatrix,
        constellationVeilCur,
        combinedHighlightIds,
        tracedIds,
        solarSystemLayer.getVisibleBodyDirs()
      );
    }

    // 3. Smoothly step Focus / Isolation DataTexture
    const focusChanged = focusController.step(Math.max(dt, 0.001));
    const focusTargetBlend = focusController.isActive() ? 1.0 : 0.0;
    const focusStepAlpha = 1.0 - Math.exp(-11.5 * Math.max(dt, 0.001));
    if (Math.abs(focusTargetBlend - focusActiveBlend) > 1e-3) {
      focusActiveBlend += (focusTargetBlend - focusActiveBlend) * focusStepAlpha;
    } else {
      focusActiveBlend = focusTargetBlend;
    }
    sharedUniforms.uFocusActive.value = focusActiveBlend;
    if (focusChanged) {
      uploadFocusWeights(focusTexObj, focusController.weights);
    }

    camera.updateMatrixWorld();
    renderer.render(scene, camera);
  }

  function getMetrics() {
    return {
      drawCalls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      arEnabled,
      fovDeg: currentFovDeg,
      presetId: targetPresetId,
      skyVeilMode,
    };
  }

  function dispose() {
    if (disposed) return;
    disposed = true;

    // Stop any live camera stream tracks cleanly
    try {
      const stream = videoEl.srcObject;
      if (stream && typeof stream.getTracks === "function") {
        for (const track of stream.getTracks()) {
          track.stop();
        }
      }
      videoEl.pause?.();
      videoEl.srcObject = null;
    } catch {
      // ignore media teardown errors in headless environments
    }

    domeLayer.dispose();
    starLayer.dispose();
    constellationLayer.dispose();
    milkyWayLayer.dispose();
    greatCirclesLayer.dispose();
    solarSystemLayer.dispose();
    horizonLayer.dispose();
    constellationLabelLayer.dispose();

    focusTexObj.texture.dispose();
    traceTexture.dispose();

    // Defense-in-depth sweep across any remaining scene objects
    scene.traverse((obj) => {
      if (obj.geometry && typeof obj.geometry.dispose === "function") {
        obj.geometry.dispose();
      }
      const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
      for (const m of mats) {
        if (m.map && typeof m.map.dispose === "function") m.map.dispose();
        if (typeof m.dispose === "function") m.dispose();
      }
    });
    scene.clear();

    renderer.renderLists?.dispose?.();
    renderer.forceContextLoss?.();
    renderer.dispose();

    if (videoEl.parentNode) videoEl.parentNode.removeChild(videoEl);
    if (canvasEl.parentNode) canvasEl.parentNode.removeChild(canvasEl);
  }

  return {
    setSkyState,
    setPreset,
    setSkyVeilMode,
    setCameraQuaternion,
    setFov,
    getFovInfo,
    setArEnabled,
    getVideoElement,
    setFocusedEntities,
    setTracedEntities,
    resize,
    renderOnce,
    getMetrics,
    dispose,
  };
}
