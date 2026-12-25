/**
 * Three.js r160 3D Natal Wheel-to-Waveform Renderer.
 *
 * Key craft elements:
 *   - Custom GPU billboarded triangle-strip ribbons with camera-relative
 *     dot(radialDir, viewDir) depth cueing (resolving sin(t) = sin(180-t)).
 *   - Continuous retrograde segments tinted toward ember #E86B58 with subtle shimmer.
 *   - Live Wheel ring riding at uAxialScale * focusXBase with zodiac glyphs,
 *     Whole-Sign house spokes (timed charts only), true quadrant MC/IC chord,
 *     natal placement diamonds, and focus beads pinned to exact R_0.
 *   - Horizontal axis guide rails & upright canvas-sprite labels matched to
 *     getVerticalAxisMeta() (honest Noon Chart framing with zero fake angles).
 *   - Exact 3D aspect chords, conjunction halos, natal longitude reference
 *     lines, and clickable return diamonds.
 *   - DPR capped at 2.0, damped idle pause, visibilitychange suspend.
 */

import * as THREE from "three";
import {
  CYLINDER_RADIUS,
  CYLINDER_LENGTH,
  DEG2RAD,
  clamp,
  computeAxialScale,
  computeTrailOpacity,
  computeWheelFlatFactor,
  computeEffectiveStratifyAmp,
  computeCameraPose,
  getAnchorLonDeg,
  getVerticalAxisMeta,
  jdToBaseX,
  projectToCylinder,
  spreadWheelAngles,
  binarySearchSample,
} from "./geometry-math.js";
import {
  PLANET_COLORS_DARK,
  PLANET_GLYPHS,
  ZODIAC_GLYPHS,
} from "../../heavens/src/data/celestial-tokens.js";
import { ZODIAC_SIGNS } from "../../heavens/src/ephemeris/astrology.js";
import { toFiniteNumberOrNull, mod360 } from "../../heavens/src/ephemeris/compass-engine.js";
import {
  loadZodiacConstellationArt,
  buildZodiacCollarGeometry,
  ZODIAC_ART_VERT,
  ZODIAC_ART_FRAG,
} from "./zodiac-art.js";

const FAR_COOL_HEX = "#0b1222";
const PHOTON_FAR_HEX = "#0c1118";
const PHOTON_SILVER_HEX = "#eef3fa";
const PHOTON_RX_HEX = "#f08a72";
const PHOTON_RING_HEX = "#e6ecf5";
const PHOTON_CYAN_HEX = "#c9e4f2";
const TORUS_MAJOR_R = 4.6;
const TORUS_MINOR_R = 1.65;
const TORUS_TUBE_SCALE = TORUS_MINOR_R / CYLINDER_RADIUS;
const TWO_PI = Math.PI * 2;
function smoothstepLocal(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}
function blendHex(hexA, hexB, t) {
  const a = String(hexA || "#eef3fa").replace("#", "");
  const b = String(hexB || "#eef3fa").replace("#", "");
  if (a.length !== 6 || b.length !== 6) return hexA;
  const k = clamp(t, 0, 1);
  const ar = parseInt(a.slice(0, 2), 16);
  const ag = parseInt(a.slice(2, 4), 16);
  const ab = parseInt(a.slice(4, 6), 16);
  const br = parseInt(b.slice(0, 2), 16);
  const bg = parseInt(b.slice(2, 4), 16);
  const bb = parseInt(b.slice(4, 6), 16);
  const rr = Math.round(ar + (br - ar) * k).toString(16).padStart(2, "0");
  const rg = Math.round(ag + (bg - ag) * k).toString(16).padStart(2, "0");
  const rb = Math.round(ab + (bb - ab) * k).toString(16).padStart(2, "0");
  return `#${rr}${rg}${rb}`;
}
const GOLD_HEX = "#e5c578";
const GOLD_BRIGHT_HEX = "#f6d479";
const CYAN_HEX = "#7ceeff";
const GREEN_HEX = "#6ee2a8";
const EMBER_HEX = "#e86b58";
const MC_HEX = "#a896ff";
const DIM_ALPHA_FACTOR = 0.24;

const ASPECT_COLORS = Object.freeze({
  Conjunction: GOLD_BRIGHT_HEX,
  Sextile: CYAN_HEX,
  Trine: GREEN_HEX,
  Square: EMBER_HEX,
  Opposition: EMBER_HEX,
});

const PHOTON_ASPECT_MONO = Object.freeze({
  Conjunction: "#ffffff",
  Sextile: "#c7dce9",
  Trine: "#d9ede4",
  Square: "#f09983",
  Opposition: "#f09983",
});

const STRATIFY_SLOTS = Object.freeze({
  Sun: -0.28,
  Moon: -0.44,
  Mercury: -0.2,
  Venus: -0.12,
  Mars: -0.04,
  Jupiter: 0.06,
  Saturn: 0.16,
  Uranus: 0.25,
  Neptune: 0.33,
  Pluto: 0.41,
  "North Node": -0.36,
});

const RIBBON_VERT = /* glsl */ `
  attribute vec3 aPrev;
  attribute vec3 aNext;
  attribute float aSide;
  attribute float aRx;
  attribute float aArcLen;
  attribute float aRadialMul;

  uniform float uAxialScale;
  uniform float uFlowOffsetBase;
  uniform float uTorusFactor;
  uniform float uTorusAngleOffset;
  uniform float uStratifyScale;
  uniform float uWheelFlatFactor;
  uniform vec3 uCamPos;
  uniform vec2 uResolution;
  uniform float uPixelRatio;
  uniform float uWidthBoost;
  uniform float uWidthScale;
  uniform float uVisualMode;

  varying float vFront;
  varying float vCross;
  varying float vRx;
  varying float vArcLen;
  varying float vHalfWidthPx;
  varying float vWorldX;
  varying float vBaseX;

  vec3 applyDualTopology(vec3 p, out vec3 outRadialDir) {
    vec3 cylW = vec3((p.x - uFlowOffsetBase) * uAxialScale, p.y * uStratifyScale, p.z * uStratifyScale);
    float cylYz = max(length(cylW.yz), 1e-4);
    vec3 cylRad = vec3(0.0, cylW.y / cylYz, cylW.z / cylYz);

    if (uTorusFactor <= 0.0005) {
      outRadialDir = cylRad;
      return cylW;
    }

    // Exact 100-year 2-Torus (S^1_time x S^1_zodiac): R_maj = 4.6, R_min = 1.65.
    float u = p.x / 12.0 + 0.5;
    float theta = u * 6.28318530718 - uTorusAngleOffset;
    float sinT = sin(theta);
    float cosT = cos(theta);
    float tubeScale = 0.825 * uStratifyScale;
    float localR = 4.6 + p.z * tubeScale;
    vec3 torW = vec3(localR * sinT, p.y * tubeScale, localR * cosT);
    vec3 spine = vec3(4.6 * sinT, 0.0, 4.6 * cosT);
    vec3 torRad = normalize(torW - spine + vec3(0.0, 0.0, 1e-5));

    outRadialDir = normalize(mix(cylRad, torRad, uTorusFactor));
    return mix(cylW, torW, uTorusFactor);
  }

  void main() {
    vec3 radialDir;
    vec3 dummyRad;
    vec3 currW = applyDualTopology(position, radialDir);
    vec3 prevW = applyDualTopology(aPrev, dummyRad);
    vec3 nextW = applyDualTopology(aNext, dummyRad);

    vec4 currClip = projectionMatrix * modelViewMatrix * vec4(currW, 1.0);
    vec4 prevClip = projectionMatrix * modelViewMatrix * vec4(prevW, 1.0);
    vec4 nextClip = projectionMatrix * modelViewMatrix * vec4(nextW, 1.0);

    vec2 currNdc = currClip.xy / max(abs(currClip.w), 1e-4);
    vec2 prevNdc = prevClip.xy / max(abs(prevClip.w), 1e-4);
    vec2 nextNdc = nextClip.xy / max(abs(nextClip.w), 1e-4);

    vec2 currPx = currNdc * (uResolution * 0.5);
    vec2 prevPx = prevNdc * (uResolution * 0.5);
    vec2 nextPx = nextNdc * (uResolution * 0.5);

    vec2 dirFwd = nextPx - currPx;
    vec2 dirBack = currPx - prevPx;
    vec2 tangent = dirFwd + dirBack;
    if (length(tangent) < 1e-3) {
      tangent = length(dirFwd) >= length(dirBack) ? dirFwd : dirBack;
    }
    if (length(tangent) < 1e-3) {
      tangent = vec2(1.0, 0.0);
    } else {
      tangent = normalize(tangent);
    }
    vec2 normalPx = vec2(-tangent.y, tangent.x);

    vec3 viewDir = normalize(uCamPos - currW);
    float facing = dot(radialDir, viewDir);
    float depthT = smoothstep(-0.75, 0.75, facing);
    vFront = mix(depthT, 1.0, uWheelFlatFactor * (1.0 - uTorusFactor));

    float archW = (mix(0.75, 2.0, vFront) + uWidthBoost) * uWidthScale;
    float photW = (mix(1.3, 3.6, vFront) + uWidthBoost * 1.45) * uWidthScale;
    float baseWidthPx = mix(archW, photW, uVisualMode);
    float aaSkirtPx = mix(0.90, 1.35, uVisualMode);
    float halfWidthPx = (baseWidthPx * 0.5 + aaSkirtPx) * uPixelRatio;
    vHalfWidthPx = halfWidthPx;

    vec2 offsetNdc = (normalPx * aSide * halfWidthPx) / (uResolution * 0.5);
    gl_Position = currClip + vec4(offsetNdc * currClip.w, 0.0, 0.0);

    vCross = aSide * (halfWidthPx / max(baseWidthPx * 0.5 * uPixelRatio, 0.5));
    vRx = aRx;
    vArcLen = aArcLen;
    vWorldX = currW.x;
    vBaseX = position.x;
  }
`;

const RIBBON_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uFarColor;
  uniform vec3 uRxColor;
  uniform float uTrailOpacity;
  uniform float uShowRx;
  uniform float uDimFactor;
  uniform float uSelectedBoost;
  uniform float uVisualMode;
  uniform float uFlowMode;
  uniform float uTorusFactor;
  uniform float uFlowFadeStart;
  uniform float uFlowFadeEnd;
  uniform float uExtrudeMode;
  uniform float uFocusXBase;
  uniform float uTime;
  uniform float uMotionNoise;

  varying float vFront;
  varying float vCross;
  varying float vRx;
  varying float vArcLen;
  varying float vHalfWidthPx;
  varying float vWorldX;
  varying float vBaseX;

  void main() {
    // Progressive straight/toroidal extrusion: reveal strictly up to uFocusXBase as years advance.
    float tipMask = 1.0;
    float extrudeTipGlow = 0.0;
    if (uExtrudeMode > 0.5) {
      float ahead = vBaseX - uFocusXBase;
      if (ahead > 0.018) discard;
      tipMask = 1.0 - smoothstep(-0.025, 0.018, ahead);
      extrudeTipGlow = exp(-ahead * ahead * 22.0) * 0.44;
    }

    // Camera-space zoom-adaptive fade in Cylinder Flow mode; disabled in Torus so all 100y stays visible!
    float flowEdge = (uFlowMode > 0.5 && uTorusFactor < 0.5)
      ? (1.0 - smoothstep(uFlowFadeStart, uFlowFadeEnd, abs(vWorldX)))
      : 1.0;
    if (flowEdge < 0.008) discard;
    float flowFutureMul = (uFlowMode > 0.5 && uExtrudeMode < 0.5 && uTorusFactor < 0.5)
      ? mix(1.0, 0.78, smoothstep(-0.1, 0.45, vWorldX))
      : 1.0;
    float nowFlare = max((uFlowMode > 0.5 && uTorusFactor < 0.5) ? exp(-vWorldX * vWorldX * 3.4) * 0.28 : 0.0, extrudeTipGlow);

    if (uVisualMode > 0.5) {
      float d = abs(vCross);
      if (d > 1.8) discard;
      float core = exp(-d * d * 11.0);
      float halo = exp(-d * d * 2.15) * 0.36;
      float edgeFade = 1.0 - smoothstep(1.15, 1.8, d);
      float bp = 0.5 + 0.5 * sin(vArcLen * 20.0);
      float bp2 = bp * bp;
      float beadPulse = 0.64 + 0.36 * (bp2 * bp2);
      vec3 nearCol = mix(uColor, vec3(1.0), clamp(core * 0.56 + nowFlare * 0.55, 0.0, 1.0));
      vec3 farCol = mix(uColor, uFarColor, 0.74);
      vec3 col = mix(farCol, nearCol, vFront);
      float baseAlpha = mix(0.11, 0.92, vFront) * flowFutureMul * flowEdge * tipMask;
      if (vRx > 0.5 && uShowRx > 0.5) {
        float rxPulse = uMotionNoise > 0.5 ? (0.86 + 0.14 * sin(vArcLen * 13.0 - uTime * 2.4)) : 0.93;
        col = mix(col, uRxColor, 0.70);
        baseAlpha = max(baseAlpha, mix(0.22, 0.88, vFront) * flowEdge * tipMask) * rxPulse;
      }
      float profile = (core * 0.95 + halo) * beadPulse * edgeFade;
      float alpha = clamp(baseAlpha * profile * uTrailOpacity * uDimFactor * (1.0 + uSelectedBoost * 0.24 + nowFlare), 0.0, 1.0);
      if (alpha < 0.008) discard;
      gl_FragColor = vec4(col * (1.0 + (core * 0.35 + nowFlare * 0.45) * vFront), alpha);
      return;
    }

    float aa = 0.55 / max(vHalfWidthPx * 0.28, 1.0);
    float edgeMask = 1.0 - smoothstep(1.0 - aa, 1.0 + aa * 1.4, abs(vCross));
    if (edgeMask < 0.02) discard;

    vec3 nearCol = mix(uColor, vec3(1.0), nowFlare * 0.38);
    vec3 farCol = mix(uColor, uFarColor, 0.42);
    vec3 col = mix(farCol, nearCol, vFront);

    float dashMask = 1.0;
    float baseAlpha = mix(0.18, 0.94, vFront) * flowFutureMul * flowEdge * tipMask;
    if (vRx > 0.5 && uShowRx > 0.5) {
      col = mix(col, uRxColor, 0.72);
      // Continuous silky curve with subtle micro-shimmer (zero harsh gaps/chopping).
      dashMask = 0.88 + 0.12 * sin(vArcLen * 22.0);
      baseAlpha = max(baseAlpha, mix(0.28, 0.78, vFront) * flowEdge * tipMask);
    }

    float alpha = baseAlpha * uTrailOpacity * edgeMask * dashMask * uDimFactor;
    alpha = clamp(alpha * (1.0 + uSelectedBoost * 0.16 + nowFlare * 0.6), 0.0, 1.0);
    if (alpha < 0.01) discard;

    gl_FragColor = vec4(col, alpha);
  }
`;

// Photon Mode: Looper (A) concentric stipple vortex + Flows calm eye lip + outer flow field.
// Pure decorative ambient halo kept strictly outside r >= 2.02 (zero distortion of R_0 tracks).
const VORTEX_VERT = /* glsl */ `
  attribute float aLayer;
  attribute float aSeed;
  attribute float aSize;
  attribute float aAlpha;

  uniform float uFocusX;
  uniform float uMorph;
  uniform float uTime;
  uniform float uMotionNoise;
  uniform float uPixelRatio;
  uniform float uSizeScale;
  uniform float uPlaneOpacity;

  varying float vAlpha;
  varying float vLayer;

  void main() {
    vec3 p = position;
    float r = length(p.yz);
    float ang = atan(p.y, p.z);

    // Subtle decorative dome curvature along -X in Helix mode (zero impact in flat Wheel).
    float domeFactor = smoothstep(0.05, 0.42, uMorph) * (1.0 - smoothstep(0.65, 0.92, uMorph));
    if (aLayer > 0.5 && aLayer < 1.5) {
      p.x -= 0.075 * pow(max(r - 2.0, 0.0), 1.38) * domeFactor;
    } else if (aLayer >= 1.5 && aLayer < 2.5) {
      // Vortex funnel coils expand gently in Helix mode only.
      p.x *= mix(0.18, 1.0, domeFactor);
    }

    // Light-noise micro-drift strictly <= 0.03 world units on ambient halo dust only.
    float nAmp = uMotionNoise * (aLayer > 2.5 ? 0.028 : aLayer > 1.5 ? 0.016 : 0.008);
    float phase = aSeed * 62.8318 + uTime * (0.45 + aSeed * 0.55);
    float radialDrift = sin(phase + ang * 3.0) * nAmp;
    float axialDrift = cos(phase * 0.8 + r * 2.2) * nAmp * 0.85;
    vec2 dirYZ = r > 0.001 ? p.yz / r : vec2(0.0, 1.0);
    p.yz += dirYZ * radialDrift;
    p.x += axialDrift + uFocusX;

    vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float twinkle = 1.0 + uMotionNoise * 0.22 * sin(uTime * (1.1 + aSeed * 1.9) + aSeed * 91.7);
    float coilMask = aLayer >= 1.5 && aLayer < 2.5 ? mix(0.06, 1.0, domeFactor) : 1.0;

    // Clean dark sanctuary band for zodiac glyphs & 12 engraved constellations (r 2.24..3.52).
    float labelNotch = 1.0;
    if (aLayer > 0.5 && aLayer < 1.5) {
      float inBand = smoothstep(2.20, 2.38, r) * (1.0 - smoothstep(3.40, 3.60, r));
      labelNotch = 1.0 - 0.86 * inBand;
    } else if (aLayer > 2.5) {
      float inArtBand = smoothstep(2.40, 2.58, r) * (1.0 - smoothstep(3.38, 3.56, r));
      labelNotch = 1.0 - 0.78 * inArtBand;
    }

    float radialFalloff = aLayer < 0.5 ? 1.0 : exp(-max(r - 2.35, 0.0) * 0.11);
    float distScale = clamp(16.0 / max(-mvPos.z, 2.0), 0.60, 1.90);
    gl_PointSize = clamp(aSize * uPixelRatio * uSizeScale * distScale, 1.0, 24.0);

    vAlpha = aAlpha * twinkle * coilMask * labelNotch * radialFalloff * uPlaneOpacity;
    vLayer = aLayer;
  }
`;

const VORTEX_FRAG = /* glsl */ `
  uniform vec3 uColor;
  varying float vAlpha;
  varying float vLayer;

  void main() {
    if (vAlpha < 0.008) discard;
    vec2 uv = gl_PointCoord - vec2(0.5);
    float r2 = dot(uv, uv);
    if (r2 > 0.25) discard;
    float core = exp(-r2 * (vLayer < 0.5 ? 20.0 : 13.5));
    float halo = exp(-r2 * 4.2) * 0.38;
    float alpha = clamp((core + halo) * vAlpha, 0.0, 1.0);
    if (alpha < 0.006) discard;
    vec3 col = mix(uColor, vec3(1.0), core * 0.52);
    gl_FragColor = vec4(col, alpha);
  }
`;

// Photon Mode: Towering vertical laser beam marking t_focus (Looper (A) centerpiece).
const BEAM_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const BEAM_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uIntensity;
  uniform float uCenterMask;
  uniform float uTime;
  uniform float uMotionNoise;

  varying vec2 vUv;

  void main() {
    float xDist = abs(vUv.x - 0.5) * 2.0; // 0 center .. 1 quad edge
    float yNorm = (vUv.y - 0.5) * 2.0;    // -1 bottom .. +1 top

    float core = exp(-xDist * xDist * 760.0);
    float midGlow = exp(-xDist * xDist * 48.0) * 0.30;
    float wideAtmos = exp(-xDist * xDist * 6.0) * 0.095;

    float endFade = 1.0 - smoothstep(0.55, 0.96, abs(yNorm));
    // Soften interior circle AND zodiac glyph skirt (r <= 2.48) in Wheel mode so chords and Leo/Aquarius stay razor clean.
    float eyeY = abs(yNorm) * 6.4;
    float eyeClear = mix(1.0, smoothstep(2.48, 2.98, eyeY), uCenterMask);
    // Subtle luminous focal knot at y = 0 in Helix mode.
    float hubFlare = exp(-yNorm * yNorm * 48.0) * exp(-xDist * xDist * 14.0) * (1.0 - uCenterMask) * 0.42;
    float breath = 1.0 + uMotionNoise * 0.08 * sin(uTime * 1.4);

    float alpha = clamp(((core * 0.92 + midGlow + wideAtmos) * endFade * eyeClear + hubFlare) * uIntensity * breath, 0.0, 1.0);
    if (alpha < 0.004) discard;
    vec3 col = mix(uColor, vec3(1.0), core * 0.85);
    gl_FragColor = vec4(col, alpha);
  }
`;

// Photon Mode: Soft additive luminous ring halo around exact R_0 = 2.0 (Silver Cord / Flows lip).
const RING_GLOW_VERT = /* glsl */ `
  varying vec3 vLocal;
  void main() {
    vLocal = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const RING_GLOW_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uRadius;
  uniform float uOpacity;
  varying vec3 vLocal;

  void main() {
    float r = length(vLocal.xy);
    float d = r - uRadius;
    float sharp = exp(-d * d * 1100.0);
    float halo = exp(-d * d * 55.0) * 0.42;
    float alpha = clamp((sharp * 0.88 + halo) * uOpacity, 0.0, 1.0);
    if (alpha < 0.005) discard;
    vec3 col = mix(uColor, vec3(1.0), sharp * 0.72);
    gl_FragColor = vec4(col, alpha);
  }
`;

// Photon Mode: Exact-path Silver Cord beaded photon points pinned strictly to SSOT cylinder coords.
const TRACK_BEADS_VERT = /* glsl */ `
  attribute vec3 aColor;
  attribute float aRx;
  attribute float aSeed;
  attribute float aStratify;
  attribute float aDim;
  attribute float aSelected;

  uniform float uAxialScale;
  uniform float uFlowOffsetBase;
  uniform float uFlowMode;
  uniform float uTorusFactor;
  uniform float uTorusAngleOffset;
  uniform float uFlowFadeStart;
  uniform float uFlowFadeEnd;
  uniform float uExtrudeMode;
  uniform float uFocusXBase;
  uniform float uStratifyAmp;
  uniform float uWheelFlatFactor;
  uniform float uTrailOpacity;
  uniform float uShowRx;
  uniform float uTime;
  uniform float uMotionNoise;
  uniform float uPixelRatio;
  uniform float uSizeScale;
  uniform vec3 uCamPos;
  uniform vec3 uFarColor;
  uniform vec3 uRxColor;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float ahead = position.x - uFocusXBase;
    float tipMask = uExtrudeMode > 0.5 ? (1.0 - smoothstep(-0.025, 0.018, ahead)) : 1.0;
    if (tipMask <= 0.01) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
      vColor = aColor;
      vAlpha = 0.0;
      return;
    }

    float rScale = (2.0 + aStratify * uStratifyAmp) / 2.0;
    vec3 cylW = vec3((position.x - uFlowOffsetBase) * uAxialScale, position.y * rScale, position.z * rScale);
    float cylYz = max(length(cylW.yz), 1e-4);
    vec3 radialDir = vec3(0.0, cylW.y / cylYz, cylW.z / cylYz);
    vec3 currW = cylW;

    if (uTorusFactor > 0.0005) {
      float u = position.x / 12.0 + 0.5;
      float theta = u * 6.28318530718 - uTorusAngleOffset;
      float sinT = sin(theta);
      float cosT = cos(theta);
      float tubeScale = 0.825 * rScale;
      float localR = 4.6 + position.z * tubeScale;
      vec3 torW = vec3(localR * sinT, position.y * tubeScale, localR * cosT);
      vec3 spine = vec3(4.6 * sinT, 0.0, 4.6 * cosT);
      vec3 torRad = normalize(torW - spine + vec3(0.0, 0.0, 1e-5));
      currW = mix(cylW, torW, uTorusFactor);
      radialDir = normalize(mix(radialDir, torRad, uTorusFactor));
    }

    float extrudeTipGlow = uExtrudeMode > 0.5 ? exp(-ahead * ahead * 22.0) * 0.45 : 0.0;
    float flowEdge = (uFlowMode > 0.5 && uTorusFactor < 0.5)
      ? (1.0 - smoothstep(uFlowFadeStart, uFlowFadeEnd, abs(currW.x)))
      : 1.0;
    float flowFutureMul = (uFlowMode > 0.5 && uExtrudeMode < 0.5 && uTorusFactor < 0.5)
      ? mix(1.0, 0.78, smoothstep(-0.1, 0.45, currW.x))
      : 1.0;
    float nowFlare = max((uFlowMode > 0.5 && uTorusFactor < 0.5) ? exp(-currW.x * currW.x * 3.4) * 0.32 : 0.0, extrudeTipGlow);

    vec3 viewDir = normalize(uCamPos - currW);
    float depthT = smoothstep(-0.75, 0.75, dot(radialDir, viewDir));
    float front = mix(depthT, 1.0, uWheelFlatFactor * (1.0 - uTorusFactor));

    vec4 mvPos = modelViewMatrix * vec4(currW, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float twinkle = 1.0 + uMotionNoise * 0.14 * sin(uTime * 1.9 + aSeed * 53.1);
    vec3 col = mix(mix(aColor, uFarColor, 0.72), mix(aColor, vec3(1.0), clamp(0.42 + nowFlare * 0.55, 0.0, 1.0)), front);
    if (aRx > 0.5 && uShowRx > 0.5) {
      col = mix(col, uRxColor, 0.72);
    }

    float basePx = mix(2.2, 8.6, front) * (1.0 + aSelected * 0.34 + nowFlare * 0.45) * uSizeScale;
    float distScale = clamp(16.0 / max(-mvPos.z, 2.5), 0.55, 1.65);
    gl_PointSize = clamp(basePx * uPixelRatio * distScale, 1.0, 28.0);

    vColor = col;
    vAlpha = mix(0.14, 0.96, front) * twinkle * uTrailOpacity * aDim * (1.0 + aSelected * 0.25) * flowFutureMul * flowEdge * tipMask;
  }
`;

const TRACK_BEADS_FRAG = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    if (vAlpha < 0.01) discard;
    vec2 uv = gl_PointCoord - vec2(0.5);
    float r2 = dot(uv, uv);
    if (r2 > 0.25) discard;
    float core = exp(-r2 * 22.0);
    float halo = exp(-r2 * 4.6) * 0.42;
    float alpha = clamp((core + halo) * vAlpha, 0.0, 1.0);
    if (alpha < 0.008) discard;
    vec3 col = mix(vColor, vec3(1.0), core * 0.65);
    gl_FragColor = vec4(col, alpha);
  }
`;

// Photon Mode: Subtle deep-field horizon dust curtain for Wave mode only (zero foreground clutter).
const WAVE_BACKDROP_VERT = /* glsl */ `
  attribute float aSeed;
  uniform float uTime;
  uniform float uMotionNoise;
  uniform float uOpacity;
  uniform float uPixelRatio;
  varying float vAlpha;

  void main() {
    vec3 p = position;
    float amp = uMotionNoise * 0.025;
    p.x += sin(uTime * 0.35 + aSeed * 40.0) * amp;
    p.y += cos(uTime * 0.28 + aSeed * 27.0) * amp;
    vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mvPos;
    gl_PointSize = clamp((1.6 + aSeed * 1.4) * uPixelRatio, 1.0, 12.0);
    float twinkle = 0.72 + 0.28 * sin(uTime * 0.9 + aSeed * 71.0) * uMotionNoise;
    vAlpha = uOpacity * twinkle;
  }
`;

const WAVE_BACKDROP_FRAG = /* glsl */ `
  uniform vec3 uColor;
  varying float vAlpha;
  void main() {
    if (vAlpha < 0.005) discard;
    vec2 uv = gl_PointCoord - vec2(0.5);
    float r2 = dot(uv, uv);
    if (r2 > 0.25) discard;
    float alpha = exp(-r2 * 12.0) * vAlpha;
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeTextSprite(text, opts = {}) {
  const fontSize = opts.fontSize || 48;
  const color = opts.color || "#e5c578";
  const font = `${fontSize}px "EB Garamond", Georgia, serif`;
  const padX = opts.padX || 18;
  const padY = opts.padY || 10;

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  ctx.font = font;
  const metrics = ctx.measureText(text);
  const w = Math.max(32, Math.ceil(metrics.width + padX * 2));
  const h = Math.max(32, Math.ceil(fontSize * 1.35 + padY * 2));
  canvas.width = w;
  canvas.height = h;

  ctx.clearRect(0, 0, w, h);
  ctx.font = font;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (opts.shadow) {
    ctx.shadowColor = opts.shadowColor || "rgba(2, 3, 5, 0.96)";
    ctx.shadowBlur = 10;
  }
  ctx.fillStyle = color;
  ctx.fillText(text, w * 0.5, h * 0.5 + 1);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    opacity: opts.opacity ?? 1.0,
    depthWrite: false,
    depthTest: opts.depthTest ?? true,
  });
  const sprite = new THREE.Sprite(mat);
  const worldHeight = opts.worldHeight || 0.28;
  sprite.scale.set(worldHeight * (w / h), worldHeight, 1);
  if (opts.align === "right") {
    sprite.center.set(1.0, 0.5);
  } else if (opts.align === "left") {
    sprite.center.set(0.0, 0.5);
  }
  sprite.userData.disposeResources = () => {
    tex.dispose();
    mat.dispose();
  };
  return sprite;
}

function disposeGroup(group, sharedGeos = null, sharedMats = null) {
  while (group.children.length > 0) {
    const child = group.children[0];
    group.remove(child);
    if (child.children && child.children.length > 0) {
      disposeGroup(child, sharedGeos, sharedMats);
    }
    if (child.userData?.disposeResources) {
      child.userData.disposeResources();
    }
    if (child.geometry && !(sharedGeos && sharedGeos.has(child.geometry))) {
      child.geometry.dispose();
    }
    if (child.material) {
      if (Array.isArray(child.material)) {
        child.material.forEach((m) => {
          if (!(sharedMats && sharedMats.has(m))) m.dispose();
        });
      } else if (!(sharedMats && sharedMats.has(child.material))) {
        child.material.dispose();
      }
    }
  }
}

function buildRibbonGeometry(track, jdStart, jdEnd, anchorLonDeg) {
  const n = track.count;
  if (n < 2) return null;

  const pts = [];
  let prevLon = null;
  for (let i = 0; i < n; i++) {
    const lon = track.lonDeg[i];
    const jd = track.jdUtc[i];
    if (!Number.isFinite(lon) || !Number.isFinite(jd)) continue;
    const xBase = jdToBaseX(jd, jdStart, jdEnd, CYLINDER_LENGTH);
    const p = projectToCylinder(lon, xBase, anchorLonDeg, 1.0, 0.0);
    // Avoid huge jump glitches only if missing samples existed.
    if (prevLon !== null && !Number.isFinite(prevLon)) continue;
    prevLon = lon;
    pts.push({
      x: p.x,
      y: p.y,
      z: p.z,
      rx: track.isRx[i] === 1 ? 1.0 : 0.0,
    });
  }

  const m = pts.length;
  if (m < 2) return null;

  const vertCount = m * 2;
  const positions = new Float32Array(vertCount * 3);
  const prevArr = new Float32Array(vertCount * 3);
  const nextArr = new Float32Array(vertCount * 3);
  const sides = new Float32Array(vertCount);
  const rxArr = new Float32Array(vertCount);
  const arcArr = new Float32Array(vertCount);

  let arc = 0;
  for (let i = 0; i < m; i++) {
    const curr = pts[i];
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(m - 1, i + 1)];
    if (i > 0) {
      arc += Math.hypot(curr.x - prev.x, curr.y - prev.y, curr.z - prev.z);
    }

    for (let s = 0; s < 2; s++) {
      const vi = i * 2 + s;
      const v3 = vi * 3;
      positions[v3] = curr.x;
      positions[v3 + 1] = curr.y;
      positions[v3 + 2] = curr.z;
      prevArr[v3] = prev.x;
      prevArr[v3 + 1] = prev.y;
      prevArr[v3 + 2] = prev.z;
      nextArr[v3] = next.x;
      nextArr[v3 + 1] = next.y;
      nextArr[v3 + 2] = next.z;
      sides[vi] = s === 0 ? -1.0 : 1.0;
      rxArr[vi] = curr.rx;
      arcArr[vi] = arc;
    }
  }

  const indices = new Uint32Array((m - 1) * 6);
  for (let i = 0; i < m - 1; i++) {
    const base = i * 2;
    const o = i * 6;
    indices[o] = base;
    indices[o + 1] = base + 1;
    indices[o + 2] = base + 2;
    indices[o + 3] = base + 1;
    indices[o + 4] = base + 3;
    indices[o + 5] = base + 2;
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geom.setAttribute("aPrev", new THREE.BufferAttribute(prevArr, 3));
  geom.setAttribute("aNext", new THREE.BufferAttribute(nextArr, 3));
  geom.setAttribute("aSide", new THREE.BufferAttribute(sides, 1));
  geom.setAttribute("aRx", new THREE.BufferAttribute(rxArr, 1));
  geom.setAttribute("aArcLen", new THREE.BufferAttribute(arcArr, 1));
  geom.setIndex(new THREE.BufferAttribute(indices, 1));
  // Expand bounding sphere so axial morph never frustum-culls ribbons prematurely.
  geom.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), CYLINDER_LENGTH + CYLINDER_RADIUS + 2);
  return geom;
}

export function createWaveformScene(canvas, callbacks = {}) {
  const isMobileDevice =
    typeof navigator !== "undefined" &&
    (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "") ||
      (navigator.maxTouchPoints > 1 &&
        typeof screen !== "undefined" &&
        Math.min(screen.width || 9999, screen.height || 9999) <= 1024));

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !isMobileDevice,
    alpha: true,
    stencil: false,
    preserveDrawingBuffer: false,
    powerPreference: "high-performance",
  });
  const maxDprForTier = (tier) => {
    const raw = (typeof window !== "undefined" && window.devicePixelRatio) || 1;
    if (isMobileDevice) {
      return Math.min(raw, tier <= 0 ? 1.25 : 1.5);
    }
    return Math.min(raw, tier <= 0 ? 1.25 : tier === 1 ? 1.5 : 2.0);
  };
  let qualityTier = isMobileDevice ? 1 : 2;
  const pixelRatio = maxDprForTier(qualityTier);
  renderer.setPixelRatio(pixelRatio);
  renderer.setClearColor(0x000000, 0);

  // Clean WebGL context loss/restore recovery for iOS WebKit & Android backgrounding.
  const onContextLost = (e) => {
    e.preventDefault();
    state.contextLost = true;
    state.lastRafNow = 0;
    if (state.rafId !== null) {
      cancelAnimationFrame(state.rafId);
      state.rafId = null;
      state.activeRafCount = Math.max(0, state.activeRafCount - 1);
    }
  };
  const onContextRestored = () => {
    state.contextLost = false;
    state.needsWheelUpdate = true;
    state.needsBeadsUpdate = true;
    state.needsChordsUpdate = true;
    scheduleRender();
  };
  canvas.addEventListener("webglcontextlost", onContextLost, false);
  canvas.addEventListener("webglcontextrestored", onContextRestored, false);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 16 / 9, 0.2, 240);

  // Quiet neutral deep-space star dust (decorative depth only, zero named stars).
  const dustGroup = new THREE.Group();
  {
    const rng = seededRand(20261225);
    const count = 280;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = 42 + rng() * 34;
      const theta = rng() * Math.PI * 2;
      const u = rng() * 2 - 1;
      const s = Math.sqrt(1 - u * u);
      pos[i * 3] = r * s * Math.cos(theta);
      pos[i * 3 + 1] = r * u;
      pos[i * 3 + 2] = r * s * Math.sin(theta);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const m = new THREE.PointsMaterial({
      color: 0xdce6f7,
      size: 0.22,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      sizeAttenuation: true,
    });
    dustGroup.add(new THREE.Points(g, m));
  }
  scene.add(dustGroup);

  // Core world groups. `celestialRollGroup` welds zodiac constellations, planets,
  // chords, return pins, and waveforms together so armillary sky motion keeps
  // 100% exact planetary-to-constellation alignment at every roll angle.
  const celestialRollGroup = new THREE.Group();
  const ribbonGroup = new THREE.Group();
  const railGroup = new THREE.Group();
  const torusGuideGroup = new THREE.Group();
  const natalRefGroup = new THREE.Group();
  const returnPinsGroup = new THREE.Group();
  const wheelGroup = new THREE.Group();
  const chordGroup = new THREE.Group();
  const beadGroup = new THREE.Group();
  const photonGroup = new THREE.Group();
  celestialRollGroup.add(natalRefGroup, ribbonGroup, returnPinsGroup, wheelGroup, chordGroup, beadGroup);
  scene.add(photonGroup, railGroup, torusGuideGroup, celestialRollGroup);

  // 100-year Lifetime Torus architectural equator ring, silhouette guides, and decade markers.
  torusGuideGroup.visible = false;
  const torusGuideMats = [];
  const torusDecadeSprites = [];
  {
    const makeRingXZ = (radius, opacity) => {
      const segs = 128;
      const pts = [];
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * TWO_PI;
        pts.push(new THREE.Vector3(radius * Math.sin(a), 0, radius * Math.cos(a)));
      }
      const m = new THREE.LineBasicMaterial({ color: PHOTON_RING_HEX, transparent: true, opacity });
      m.userData.baseOpacity = opacity;
      torusGuideMats.push(m);
      torusGuideGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), m));
    };
    makeRingXZ(TORUS_MAJOR_R, 0.14);
    makeRingXZ(TORUS_MAJOR_R + TORUS_MINOR_R, 0.10);
    makeRingXZ(TORUS_MAJOR_R - TORUS_MINOR_R, 0.08);

    const tickPts = [];
    for (let d = 0; d < 10; d++) {
      const a = (d / 10) * TWO_PI;
      const r0 = TORUS_MAJOR_R + TORUS_MINOR_R;
      const r1 = r0 + (d === 0 ? 0.42 : 0.22);
      tickPts.push(
        new THREE.Vector3(r0 * Math.sin(a), 0, r0 * Math.cos(a)),
        new THREE.Vector3(r1 * Math.sin(a), 0, r1 * Math.cos(a))
      );
      const lbl = d === 0 ? "BIRTH" : `${d * 10}y`;
      const sp = makeTextSprite(lbl, {
        fontSize: d === 0 ? 34 : 30,
        color: d === 0 ? "#ffffff" : "rgba(230, 236, 245, 0.72)",
        worldHeight: d === 0 ? 0.26 : 0.21,
        shadow: true,
        shadowColor: "rgba(2, 3, 5, 0.96)",
        opacity: d === 0 ? 0.92 : 0.68,
      });
      const rLbl = r1 + 0.36;
      sp.position.set(rLbl * Math.sin(a), 0, rLbl * Math.cos(a));
      sp.userData.baseOpacity = d === 0 ? 0.92 : 0.68;
      torusGuideGroup.add(sp);
      torusDecadeSprites.push(sp);
    }
    const tm = new THREE.LineBasicMaterial({ color: PHOTON_RING_HEX, transparent: true, opacity: 0.34 });
    tm.userData.baseOpacity = 0.34;
    torusGuideMats.push(tm);
    torusGuideGroup.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(tickPts), tm));
  }

  // Photon Mode GPU assets (1 draw call each, hidden in Archival mode).
  const MAX_VORTEX_POINTS = 9600;
  const photonVortexUniforms = {
    uFocusX: { value: 0 },
    uMorph: { value: 0 },
    uTime: { value: 0 },
    uMotionNoise: { value: 1.0 },
    uPixelRatio: { value: pixelRatio },
    uSizeScale: { value: 1.0 },
    uPlaneOpacity: { value: 1.0 },
    uColor: { value: new THREE.Color(PHOTON_SILVER_HEX) },
  };
  const photonVortexGeo = (() => {
    const rng = seededRand(940715);
    const items = [];
    // Layer 0: Flows luminous rim lip (r 2.04..2.22, calm dark interior r < 2.0).
    for (let i = 0; i < 1100; i++) {
      const a = (i / 1100) * Math.PI * 2 + (rng() - 0.5) * 0.015;
      const r = 2.04 + Math.pow(rng(), 1.6) * 0.18;
      items.push({
        x: (rng() - 0.5) * 0.06,
        y: -r * Math.sin(a),
        z: r * Math.cos(a),
        layer: 0,
        seed: rng(),
        size: 2.0 + rng() * 1.6,
        alpha: 0.42 + rng() * 0.34,
      });
    }
    // Layer 1: Looper (A) 8 bold concentric stippled rings cleanly outside glyph skirt (r >= 2.88).
    const ringRadii = [2.88, 3.30, 3.76, 4.26, 4.80, 5.38, 6.02, 6.72];
    const perRing = 660;
    for (let ri = 0; ri < ringRadii.length; ri++) {
      const baseR = ringRadii[ri];
      const jitter = 0.032 + ri * 0.0055;
      const ringStrength = ri % 2 === 0 ? 1.0 : 0.72;
      for (let i = 0; i < perRing; i++) {
        const a = (i / perRing) * Math.PI * 2 + (rng() - 0.5) * 0.018;
        const r = baseR + (rng() - 0.5) * 2.0 * jitter;
        items.push({
          x: (rng() - 0.5) * 0.05,
          y: -r * Math.sin(a),
          z: r * Math.cos(a),
          layer: 1,
          seed: rng(),
          size: 2.2 + rng() * 1.7,
          alpha: (0.44 + rng() * 0.34) * ringStrength,
        });
      }
    }
    // Layer 2: Looper (A) vortex funnel coils flaring cleanly around r >= 2.60 in Helix mode.
    const coilSpecs = [
      { x: -1.05, r: 2.66, n: 500 },
      { x: 1.05, r: 2.66, n: 500 },
      { x: -2.18, r: 3.16, n: 500 },
      { x: 2.18, r: 3.16, n: 500 },
    ];
    for (const c of coilSpecs) {
      for (let i = 0; i < c.n; i++) {
        const frac = i / c.n;
        const a = frac * Math.PI * 2 + (rng() - 0.5) * 0.016;
        const r = c.r + (rng() - 0.5) * 0.14;
        const xOff = c.x + (rng() - 0.5) * 0.22;
        items.push({
          x: xOff,
          y: -r * Math.sin(a),
          z: r * Math.cos(a),
          layer: 2,
          seed: rng(),
          size: 2.2 + rng() * 1.9,
          alpha: 0.36 + rng() * 0.30,
        });
      }
    }
    // Layer 3: Flows subtle radial outer ambient dust field (fill remaining up to 9600).
    while (items.length < MAX_VORTEX_POINTS) {
      const a = rng() * Math.PI * 2;
      const r = 2.86 + Math.pow(rng(), 0.78) * 5.4;
      items.push({
        x: (rng() - 0.5) * 0.85,
        y: -r * Math.sin(a),
        z: r * Math.cos(a),
        layer: 3,
        seed: rng(),
        size: 1.6 + rng() * 1.5,
        alpha: 0.18 + rng() * 0.22,
      });
    }
    // Deterministic Fisher-Yates shuffle so compact mobile drawRange keeps every ring & layer balanced.
    const shuf = seededRand(13371994);
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(shuf() * (i + 1));
      const tmp = items[i];
      items[i] = items[j];
      items[j] = tmp;
    }

    const pos = new Float32Array(MAX_VORTEX_POINTS * 3);
    const layer = new Float32Array(MAX_VORTEX_POINTS);
    const seed = new Float32Array(MAX_VORTEX_POINTS);
    const size = new Float32Array(MAX_VORTEX_POINTS);
    const alpha = new Float32Array(MAX_VORTEX_POINTS);
    for (let i = 0; i < MAX_VORTEX_POINTS; i++) {
      const it = items[i];
      pos[i * 3] = it.x;
      pos[i * 3 + 1] = it.y;
      pos[i * 3 + 2] = it.z;
      layer[i] = it.layer;
      seed[i] = it.seed;
      size[i] = it.size;
      alpha[i] = it.alpha;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aLayer", new THREE.BufferAttribute(layer, 1));
    g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
    g.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
    g.setAttribute("aAlpha", new THREE.BufferAttribute(alpha, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 16);
    return g;
  })();
  const photonVortexMat = new THREE.ShaderMaterial({
    vertexShader: VORTEX_VERT,
    fragmentShader: VORTEX_FRAG,
    uniforms: photonVortexUniforms,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
  });
  const photonVortexPoints = new THREE.Points(photonVortexGeo, photonVortexMat);
  photonVortexPoints.frustumCulled = false;
  photonVortexPoints.renderOrder = 0;
  photonGroup.add(photonVortexPoints);

  // Photon Mode: Towering vertical laser beam marking t_focus.
  const photonBeamUniforms = {
    uColor: { value: new THREE.Color(PHOTON_SILVER_HEX) },
    uIntensity: { value: 0.72 },
    uCenterMask: { value: 1.0 },
    uTime: { value: 0 },
    uMotionNoise: { value: 1.0 },
  };
  const photonBeamGeo = new THREE.PlaneGeometry(1.15, 12.8);
  const photonBeamMat = new THREE.ShaderMaterial({
    vertexShader: BEAM_VERT,
    fragmentShader: BEAM_FRAG,
    uniforms: photonBeamUniforms,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const photonBeamMesh = new THREE.Mesh(photonBeamGeo, photonBeamMat);
  photonBeamMesh.frustumCulled = false;
  photonBeamMesh.renderOrder = 1;
  photonGroup.add(photonBeamMesh);

  // Photon Mode: Soft additive luminous rim ring centered on exact R_0 = 2.0 (Silver Cord / Flows lip).
  const photonRingUniforms = {
    uColor: { value: new THREE.Color(PHOTON_SILVER_HEX) },
    uRadius: { value: CYLINDER_RADIUS },
    uOpacity: { value: 0.78 },
  };
  const photonRingGeo = new THREE.RingGeometry(1.78, 2.24, 128, 1);
  const photonRingMat = new THREE.ShaderMaterial({
    vertexShader: RING_GLOW_VERT,
    fragmentShader: RING_GLOW_FRAG,
    uniforms: photonRingUniforms,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const photonRingGlowMesh = new THREE.Mesh(photonRingGeo, photonRingMat);
  photonRingGlowMesh.rotation.y = Math.PI * 0.5;
  photonRingGlowMesh.frustumCulled = false;
  photonRingGlowMesh.renderOrder = 1;
  photonGroup.add(photonRingGlowMesh);

  // Photon Mode: Exact-path Silver Cord beaded photon points along every SSOT track.
  const photonBeadUniforms = {
    uAxialScale: { value: 0 },
    uFlowOffsetBase: { value: 0 },
    uFlowMode: { value: 1 },
    uTorusFactor: { value: 0 },
    uTorusAngleOffset: { value: 0 },
    uFlowFadeStart: { value: 5.4 },
    uFlowFadeEnd: { value: 7.4 },
    uExtrudeMode: { value: 1 },
    uFocusXBase: { value: 0 },
    uStratifyAmp: { value: 0 },
    uWheelFlatFactor: { value: 1 },
    uTrailOpacity: { value: 0 },
    uShowRx: { value: 1 },
    uTime: { value: 0 },
    uMotionNoise: { value: 1 },
    uPixelRatio: { value: pixelRatio },
    uSizeScale: { value: 1 },
    uCamPos: { value: camera.position.clone() },
    uFarColor: { value: new THREE.Color(PHOTON_FAR_HEX) },
    uRxColor: { value: new THREE.Color(PHOTON_RX_HEX) },
  };
  const photonBeadMat = new THREE.ShaderMaterial({
    vertexShader: TRACK_BEADS_VERT,
    fragmentShader: TRACK_BEADS_FRAG,
    uniforms: photonBeadUniforms,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
  });
  const photonTrackBeads = new THREE.Points(new THREE.BufferGeometry(), photonBeadMat);
  photonTrackBeads.frustumCulled = false;
  photonTrackBeads.renderOrder = 3;
  celestialRollGroup.add(photonTrackBeads);

  // Photon Mode: Whisper-subtle deep-field horizontal dust curtain visible in Wave mode only.
  const photonWaveUniforms = {
    uTime: { value: 0 },
    uMotionNoise: { value: 1 },
    uOpacity: { value: 0 },
    uPixelRatio: { value: pixelRatio },
    uColor: { value: new THREE.Color(PHOTON_SILVER_HEX) },
  };
  const photonWaveGeo = (() => {
    const rng = seededRand(515024);
    const cols = 40;
    const rows = 15;
    const n = cols * rows;
    const pos = new Float32Array(n * 3);
    const seed = new Float32Array(n);
    let idx = 0;
    for (let r = 0; r < rows; r++) {
      const y = -3.6 + (r / (rows - 1)) * 7.2;
      for (let c = 0; c < cols; c++) {
        const x = -8.6 + (c / (cols - 1)) * 17.2 + (rng() - 0.5) * 0.16;
        pos[idx * 3] = x;
        pos[idx * 3 + 1] = y + (rng() - 0.5) * 0.08;
        pos[idx * 3 + 2] = -4.2 + (rng() - 0.5) * 0.4;
        seed[idx] = rng();
        idx += 1;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, -4.2), 14);
    return g;
  })();
  const photonWaveMat = new THREE.ShaderMaterial({
    vertexShader: WAVE_BACKDROP_VERT,
    fragmentShader: WAVE_BACKDROP_FRAG,
    uniforms: photonWaveUniforms,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
  });
  const photonWaveBackdrop = new THREE.Points(photonWaveGeo, photonWaveMat);
  photonWaveBackdrop.frustumCulled = false;
  photonWaveBackdrop.renderOrder = 0;
  photonGroup.add(photonWaveBackdrop);

  const farColorArchivalObj = new THREE.Color(FAR_COOL_HEX);
  const farColorPhotonObj = new THREE.Color(PHOTON_FAR_HEX);
  const rxColorArchivalObj = new THREE.Color(EMBER_HEX);
  const rxColorPhotonObj = new THREE.Color(PHOTON_RX_HEX);
  const raycaster = new THREE.Raycaster();
  raycaster.params.Line.threshold = 0.24;

  // Reusable shared geometries and glow textures (zero GPU thrash while scrubbing).
  const sharedBeadGeo = new THREE.SphereGeometry(0.085, 16, 12);
  const sharedHitGeo = new THREE.SphereGeometry(0.11, 10, 8);
  const sharedHitMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });
  const sharedDiamondGeo = new THREE.OctahedronGeometry(0.068, 0);
  const sharedPinGeo = new THREE.OctahedronGeometry(0.052, 0);
  const sharedHitCylinderGeo = new THREE.CylinderGeometry(0.065, 0.065, 1.0, 6, 1, true);
  const sharedPinInstMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.9,
  });
  const sharedDiamondInstMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.94,
  });
  const sharedGeoSet = new Set([
    sharedBeadGeo,
    sharedHitGeo,
    sharedDiamondGeo,
    sharedPinGeo,
    sharedHitCylinderGeo,
  ]);
  const sharedMatSet = new Set([sharedHitMat, sharedPinInstMat, sharedDiamondInstMat]);
  const glowTexCache = new Map();

  // Scratch math objects reused across frames (zero GC allocations in tick).
  const _tmpVecA = new THREE.Vector3();
  const _tmpVecB = new THREE.Vector3();
  const _tmpVecDir = new THREE.Vector3();
  const _tmpUpY = new THREE.Vector3(0, 1, 0);
  const _tmpQuat = new THREE.Quaternion();
  const _tmpScale = new THREE.Vector3(1, 1, 1);
  const _tmpMat4 = new THREE.Matrix4();
  const _tmpCol = new THREE.Color();
  const _tmpProj = new THREE.Vector3();
  const _tmpRayNdc = new THREE.Vector2();
  const _signTargetScratch = new Float32Array(12);
  const _localCamPos = new THREE.Vector3();

  // Pre-allocated zero-allocation pool for live transit beads + glow sprites (0 allocs/frame).
  const MAX_BEAD_POOL = 12;
  const beadPool = [];
  for (let i = 0; i < MAX_BEAD_POOL; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const mesh = new THREE.Mesh(sharedBeadGeo, mat);
    mesh.visible = false;
    mesh.frustumCulled = false;
    const glowMat = new THREE.SpriteMaterial({
      map: null,
      transparent: true,
      opacity: 0.44,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const glow = new THREE.Sprite(glowMat);
    glow.visible = false;
    glow.frustumCulled = false;
    beadGroup.add(mesh, glow);
    beadPool.push({ mesh, mat, glow, glowMat, active: false, body: null, colorHex: "" });
  }

  // Pre-allocated single-draw-call aspect chords + conjunction halo pool + lazy hit-test pool.
  const MAX_CHORDS = 14;
  const chordPosArr = new Float32Array(MAX_CHORDS * 2 * 3);
  const chordColArr = new Float32Array(MAX_CHORDS * 2 * 3);
  const chordLineGeo = new THREE.BufferGeometry();
  const chordPosAttr = new THREE.BufferAttribute(chordPosArr, 3);
  chordPosAttr.setUsage(THREE.DynamicDrawUsage);
  const chordColAttr = new THREE.BufferAttribute(chordColArr, 3);
  chordColAttr.setUsage(THREE.DynamicDrawUsage);
  chordLineGeo.setAttribute("position", chordPosAttr);
  chordLineGeo.setAttribute("color", chordColAttr);
  chordLineGeo.setDrawRange(0, 0);
  chordLineGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), CYLINDER_LENGTH + CYLINDER_RADIUS + 2);
  const chordLineMat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const chordLineSegments = new THREE.LineSegments(chordLineGeo, chordLineMat);
  chordLineSegments.frustumCulled = false;
  chordLineSegments.renderOrder = 4;
  chordGroup.add(chordLineSegments);

  const conjHaloPool = [];
  for (let i = 0; i < MAX_CHORDS; i++) {
    const hMat = new THREE.SpriteMaterial({
      map: null,
      transparent: true,
      opacity: 0.4,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const hSprite = new THREE.Sprite(hMat);
    hSprite.visible = false;
    hSprite.frustumCulled = false;
    chordGroup.add(hSprite);
    conjHaloPool.push({ sprite: hSprite, mat: hMat, colorHex: "" });
  }

  // Pre-allocated scratch pool for camera-projected planet labels (0 allocs/frame).
  const labelSnapshotPool = Array.from({ length: MAX_BEAD_POOL }, () => ({
    body: "",
    x: 0,
    y: 0,
    ndcZ: 0,
    perspScale: 1,
    depthFactor: 1,
    color: "#eef3fa",
    isSelected: false,
    isDimmed: false,
    isRx: false,
  }));
  const activeLabelSnapshots = [];
  const directionSnapshotPool = Array.from({ length: 4 }, () => ({
    label: "",
    x: 0,
    y: 0,
    ndcZ: 0,
    anchorX: 0,
    anchorY: 0,
    color: "#e6ecf5",
    opacity: 0.9,
  }));
  const activeDirectionSnapshots = [];

  // Load canonical 12-zodiac constellation vector art asynchronously once (zero first-paint block).
  loadZodiacConstellationArt().then((parsedSigns) => {
    if (!parsedSigns) return;
    state.zodiacArtData = parsedSigns;
    if (state.natalChart) {
      rebuildWheel();
      scheduleRender();
    }
  });
  // Invisible hit-test meshes kept unrendered during frame draw and synced lazily on tap!
  const chordHitGroup = new THREE.Group();
  chordHitGroup.visible = false;
  celestialRollGroup.add(chordHitGroup);
  const chordHitPool = [];
  for (let i = 0; i < MAX_CHORDS; i++) {
    const hitCyl = new THREE.Mesh(sharedHitCylinderGeo, sharedHitMat);
    hitCyl.visible = false;
    const hitSphere = new THREE.Mesh(sharedHitGeo, sharedHitMat);
    hitSphere.visible = false;
    chordHitGroup.add(hitCyl, hitSphere);
    chordHitPool.push({ hitCyl, hitSphere });
  }

  function setsEqual(a, b) {
    if (a === b) return true;
    if (!a || !b || a.size !== b.size) return false;
    for (const v of a) {
      if (!b.has(v)) return false;
    }
    return true;
  }

  function getGlowTexture(hexColor) {
    let tex = glowTexCache.get(hexColor);
    if (tex) return tex;
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");
    const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
    grad.addColorStop(0.0, "#ffffff");
    grad.addColorStop(0.22, hexColor);
    grad.addColorStop(0.55, hexColor + "55");
    grad.addColorStop(1.0, hexColor + "00");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    glowTexCache.set(hexColor, tex);
    return tex;
  }

  function makeCachedGlowSprite(hexColor, size = 0.36, opacity = 0.85) {
    const tex = getGlowTexture(hexColor);
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(size, size, 1);
    return sprite;
  }

  // Shared state mirrored for smooth damping and debug telemetry.
  const state = {
    natalChart: null,
    axisMeta: null,
    anchorLonDeg: 0,
    jdStart: 0,
    jdEnd: 1,
    focusJdUtc: 0,
    scope: "decade",
    nodeMode: "true",
    sampledTracks: null,
    returns: [],
    visibleBodies: new Set(),
    selectedBody: null,
    showNestedRings: false,
    showRx: true,
    extrudeTrail: true,
    timeFrame: "flow",
    playDirection: 1,
    playSpeed: 1,
    showZodiacArt: true,
    skySpin: true,
    skyRollRad: 0,
    showPlanetLabels: true,
    showDirections: true,
    zodiacArtData: null,
    zodiacArtMesh: null,
    zodiacArtMat: null,
    zodiacArtUniforms: null,
    cardinalAxesGroup: null,
    cardinalAnchors: [],
    signEnergies: new Float32Array(12),
    visualMode: "photon",
    signalTint: "tinted",
    motionNoise: true,
    chordMode: "transit_natal",
    activeAspects: [],
    animTimeSec: 0,
    lastRafNow: 0,
    photonBeadCount: 0,
    width: 1,
    height: 1,
    insetTopPx: 72,
    insetBottomPx: 168,
    pixelRatio,
    targetMorph: 0,
    currentMorph: 0,
    targetTorus: 0,
    currentTorus: 0,
    flowFadeStart: 5.4,
    flowFadeEnd: 7.4,
    targetOrbitAz: 0,
    currentOrbitAz: 0,
    targetOrbitEl: 0,
    currentOrbitEl: 0,
    targetZoom: 1,
    currentZoom: 1,
    targetFocusX: 0,
    currentFocusX: 0,
    isPlaying: false,
    audioActive: false,
    suspended: false,
    contextLost: false,
    inTick: false,
    activeRafCount: 0,
    rafScheduledCount: 0,
    lastFrameMs: 0,
    emaFrameMs: 16.6,
    slowFrameStreak: 0,
    qualityTier,
    isMobile: isMobileDevice,
    rafId: null,
    needsRender: true,
    needsWheelUpdate: true,
    needsChordsUpdate: true,
    needsBeadsUpdate: true,
    ribbonMap: new Map(),
    pickables: [],
    beadMap: new Map(),
    wheelLabelSprites: [],
    railLabelSprites: [],
    natalDiamondMesh: null,
    natalDiamondEntries: [],
    returnPinMesh: null,
    returnPinEntries: [],
    returnHaloPoints: null,
    returnHaloPosAttr: null,
    returnHaloEntries: [],
    lastPinAxialScale: -1,
    lastPinStratifyKey: "",
    lastAppliedMorph: -1,
    lastAppliedFocusXBase: Number.NaN,
    lastCamFov: -1,
    lastCamAspect: -1,
    activeChordCount: 0,
    frameCount: 0,
    lastPose: null,
  };

  function getActiveFarColor() {
    return state.visualMode === "photon" ? farColorPhotonObj : farColorArchivalObj;
  }

  function getActiveRxColor() {
    return state.visualMode === "photon" ? rxColorPhotonObj : rxColorArchivalObj;
  }

  function getBodyDisplayColor(bodyName, isSelected = false) {
    const raw = PLANET_COLORS_DARK[bodyName] || GOLD_HEX;
    if (state.visualMode !== "photon") return raw;
    if (state.signalTint === "mono") {
      return isSelected ? "#ffffff" : PHOTON_SILVER_HEX;
    }
    return blendHex(PHOTON_SILVER_HEX, raw, isSelected ? 0.64 : 0.36);
  }

  function getAspectDisplayColor(aspectName) {
    const raw = ASPECT_COLORS[aspectName] || GOLD_HEX;
    if (state.visualMode !== "photon") return raw;
    if (state.signalTint === "mono") return PHOTON_ASPECT_MONO[aspectName] || PHOTON_SILVER_HEX;
    return blendHex(PHOTON_SILVER_HEX, raw, 0.48);
  }

  function getChromeColor(kind) {
    if (state.visualMode !== "photon") {
      if (kind === "gold") return GOLD_HEX;
      if (kind === "goldBright") return GOLD_BRIGHT_HEX;
      if (kind === "cyan") return CYAN_HEX;
      if (kind === "green") return GREEN_HEX;
      if (kind === "dsc") return "#64c8b4";
      if (kind === "mc") return MC_HEX;
      if (kind === "ic") return "#9b8ce0";
      if (kind === "muted") return "#9db0c9";
      if (kind === "tickLabel") return "rgba(229, 197, 120, 0.74)";
      return GOLD_HEX;
    }
    if (kind === "gold" || kind === "ring") return PHOTON_RING_HEX;
    if (kind === "goldBright") return "#ffffff";
    if (kind === "cyan") return PHOTON_CYAN_HEX;
    if (kind === "green") return state.signalTint === "mono" ? "#eef4fa" : blendHex("#eaf2f6", GREEN_HEX, 0.36);
    if (kind === "dsc") return state.signalTint === "mono" ? "#cfd8e3" : blendHex("#d8e4ec", "#64c8b4", 0.30);
    if (kind === "mc") return state.signalTint === "mono" ? "#d5dfec" : blendHex("#e4e9f5", MC_HEX, 0.38);
    if (kind === "ic") return state.signalTint === "mono" ? "#b7c2d0" : blendHex("#d5dced", "#9b8ce0", 0.32);
    if (kind === "muted") return "#9aa6b8";
    if (kind === "tickLabel") return "rgba(230, 236, 245, 0.72)";
    return PHOTON_SILVER_HEX;
  }

  function getBodyStratifyOffset(bodyName) {
    if (!state.showNestedRings) return 0.0;
    const requested = STRATIFY_SLOTS[bodyName] ?? 0.0;
    return computeEffectiveStratifyAmp(requested, state.currentMorph);
  }

  function getBodyStratifyScale(bodyName) {
    const off = getBodyStratifyOffset(bodyName);
    return (CYLINDER_RADIUS + off) / CYLINDER_RADIUS;
  }

  function isAmbientAnimating() {
    return state.visualMode === "photon" && state.motionNoise;
  }

  function scheduleRender() {
    state.needsRender = true;
    if (!state.suspended && !state.inTick && state.rafId === null) {
      state.activeRafCount += 1;
      state.rafScheduledCount += 1;
      state.rafId = requestAnimationFrame(tick);
    }
  }

  function applyQualityBudget() {
    const isCompact = state.width <= 600;
    const isShortLand = state.height <= 500;
    const nextDpr = maxDprForTier(state.qualityTier);
    if (Math.abs(nextDpr - state.pixelRatio) > 0.01) {
      state.pixelRatio = nextDpr;
      renderer.setPixelRatio(state.pixelRatio);
      if (state.width > 0 && state.height > 0) {
        renderer.setSize(state.width, state.height, false);
      }
      for (const entry of state.ribbonMap.values()) {
        entry.uniforms.uResolution.value.set(state.width * state.pixelRatio, state.height * state.pixelRatio);
        entry.uniforms.uPixelRatio.value = state.pixelRatio;
      }
    }

    let vortexCount;
    if (isMobileDevice || isCompact || isShortLand) {
      vortexCount = state.qualityTier <= 0 ? 1800 : 3200;
    } else {
      vortexCount = state.qualityTier <= 0 ? 2800 : state.qualityTier === 1 ? 4400 : 6400;
    }
    photonVortexGeo.setDrawRange(0, Math.min(vortexCount, MAX_VORTEX_POINTS));
    photonVortexUniforms.uPixelRatio.value = state.pixelRatio;
    photonVortexUniforms.uSizeScale.value = state.width <= 480 || isShortLand ? 0.74 : isCompact ? 0.88 : 1.0;
    photonBeadUniforms.uPixelRatio.value = state.pixelRatio;
    photonBeadUniforms.uSizeScale.value = state.width <= 480 || isShortLand ? 0.64 : isCompact ? 0.84 : 1.0;
    photonWaveUniforms.uPixelRatio.value = state.pixelRatio;
  }

  function resize(width, height) {
    const w = Math.max(1, Math.round(width));
    const h = Math.max(1, Math.round(height));
    const wasCompact = state.width < 600;
    state.width = w;
    state.height = h;
    state.pixelRatio = maxDprForTier(state.qualityTier);
    renderer.setPixelRatio(state.pixelRatio);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    state.lastCamAspect = camera.aspect;
    state.lastCamFov = camera.fov;

    if (wasCompact !== (w < 600) && state.axisMeta) {
      rebuildAxisRails();
      rebuildPhotonTrackBeads();
    }
    applyQualityBudget();

    for (const entry of state.ribbonMap.values()) {
      entry.uniforms.uResolution.value.set(w * state.pixelRatio, h * state.pixelRatio);
      entry.uniforms.uPixelRatio.value = state.pixelRatio;
    }
    scheduleRender();
  }

  function rebuildAxisRails() {
    disposeGroup(railGroup);
    state.railLabelSprites = [];
    if (!state.axisMeta) return;

    const meta = state.axisMeta;
    const xMin = -CYLINDER_LENGTH * 0.5;
    const xMax = CYLINDER_LENGTH * 0.5;

    const makeRail = (y, z, color, opacity) => {
      const g = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(xMin, y, z),
        new THREE.Vector3(xMax, y, z),
      ]);
      const m = new THREE.LineBasicMaterial({ color, transparent: true, opacity });
      const line = new THREE.Line(g, m);
      railGroup.add(line);
      return line;
    };

    const goldCol = getChromeColor("gold");
    const cyanCol = getChromeColor("cyan");
    const backCol = getChromeColor("muted");
    const tickLabelCol = getChromeColor("tickLabel");
    const isPhoton = state.visualMode === "photon";

    // Horizontal cylinder frame rails scaled by uAxialScale during render.
    makeRail(CYLINDER_RADIUS, 0, goldCol, isPhoton ? 0.22 : 0.24); // Top (+Y)
    makeRail(-CYLINDER_RADIUS, 0, goldCol, isPhoton ? 0.18 : 0.2); // Bottom (-Y)
    makeRail(0, CYLINDER_RADIUS, cyanCol, isPhoton ? 0.18 : 0.16); // Front midline (+Z)
    makeRail(0, -CYLINDER_RADIUS, "#8aa0be", 0.08); // Back midline (-Z)

    // Subtle time-axis ticks along the bottom rail.
    const tickCount = state.scope === "year" ? 12 : 9;
    const tickPts = [];
    for (let i = 0; i <= tickCount; i++) {
      const x = xMin + (i / tickCount) * CYLINDER_LENGTH;
      tickPts.push(new THREE.Vector3(x, -CYLINDER_RADIUS, 0));
      tickPts.push(new THREE.Vector3(x, -CYLINDER_RADIUS - 0.14, 0));
    }
    const tg = new THREE.BufferGeometry().setFromPoints(tickPts);
    const tm = new THREE.LineBasicMaterial({ color: goldCol, transparent: true, opacity: isPhoton ? 0.30 : 0.34 });
    railGroup.add(new THREE.LineSegments(tg, tm));

    // Axis frame labels right-aligned cleanly outside the left edge of the cylinder.
    const addLabel = (text, x, y, z, color, worldHeight = 0.26, align = "right", baseOffset = -0.22) => {
      const sp = makeTextSprite(text, {
        fontSize: 44,
        color,
        worldHeight,
        shadow: true,
        shadowColor: isPhoton ? "rgba(2, 3, 5, 0.96)" : "rgba(7, 11, 20, 0.95)",
        opacity: 0.9,
        align,
      });
      sp.position.set(x, y, z);
      sp.userData.baseX = x;
      sp.userData.baseOffset = baseOffset;
      sp.userData.baseOpacity = 0.9;
      railGroup.add(sp);
      state.railLabelSprites.push(sp);
    };

    const isCompact = state.width < 600;
    if (!isCompact) {
      addLabel(meta.topLabel, xMin, CYLINDER_RADIUS + 0.30, 0, goldCol, 0.25, "right", -0.38);
      addLabel(meta.bottomLabel, xMin, -CYLINDER_RADIUS - 0.38, 0, goldCol, 0.25, "right", -0.46);
      addLabel(meta.midFrontLabel, xMin, 0.18, CYLINDER_RADIUS, cyanCol, 0.22, "right", -0.34);
      // Place back-midline label at z=0 plane right beneath ASC Front so perspective never shrinks it to ~7px.
      const backLbl = makeTextSprite(meta.midBackLabel, {
        fontSize: 44,
        color: backCol,
        worldHeight: 0.21,
        shadow: true,
        shadowColor: isPhoton ? "rgba(2, 3, 5, 0.96)" : "rgba(7, 11, 20, 0.95)",
        opacity: 0.88,
        align: "right",
      });
      backLbl.position.set(xMin, -0.22, CYLINDER_RADIUS);
      backLbl.userData.baseX = xMin;
      backLbl.userData.baseOffset = -0.34;
      backLbl.userData.baseOpacity = 0.88;
      backLbl.userData.hideInHelix = true;
      railGroup.add(backLbl);
      state.railLabelSprites.push(backLbl);
    }

    // Subtle year/month timeline labels along the bottom rail.
    const span = state.jdEnd - state.jdStart;
    if (span > 0) {
      const labelMarks = state.scope === "year" ? [0, 0.25, 0.5, 0.75, 1.0] : [0, 1 / 3, 2 / 3, 1.0];
      for (const f of labelMarks) {
        const jd = state.jdStart + f * span;
        const d = new Date((jd - 2440587.5) * 86400000).toISOString();
        const txt = state.scope === "year" ? d.slice(0, 7) : d.slice(0, 4);
        const lx = xMin + f * CYLINDER_LENGTH;
        const sp = makeTextSprite(txt, {
          fontSize: 36,
          color: tickLabelCol,
          worldHeight: 0.21,
          shadow: true,
          shadowColor: isPhoton ? "rgba(2, 3, 5, 0.96)" : "rgba(7, 11, 20, 0.95)",
          opacity: 0.8,
        });
        sp.position.set(lx, -CYLINDER_RADIUS - 0.52, 0);
        sp.userData.baseX = lx;
        sp.userData.baseOffset = 0.0;
        sp.userData.baseOpacity = 0.8;
        sp.userData.isYearTick = true;
        railGroup.add(sp);
        state.railLabelSprites.push(sp);
      }
    }
    state.lastAppliedMorph = -1;
  }

  function rebuildNatalReferences() {
    disposeGroup(natalRefGroup);
    if (!state.natalChart) return;
    const xMin = -CYLINDER_LENGTH * 0.5;
    const xMax = CYLINDER_LENGTH * 0.5;

    const candidates = new Set();
    if (state.selectedBody) {
      candidates.add(state.selectedBody);
    } else if (state.visibleBodies.has("Saturn")) {
      candidates.add("Saturn");
    }

    const targets = new Map();
    for (const p of state.natalChart.placements || []) {
      const lon = toFiniteNumberOrNull(p?.eclLonDeg);
      if (lon !== null) targets.set(p.name, lon);
    }
    const nn = state.nodeMode === "mean" ? state.natalChart.meanNorthNodeSign : state.natalChart.northNodeSign;
    if (toFiniteNumberOrNull(nn?.eclLonDeg) !== null) {
      targets.set("North Node", nn.eclLonDeg);
    }

    for (const body of candidates) {
      const lon = toFiniteNumberOrNull(targets.get(body));
      if (lon === null) continue;
      const p = projectToCylinder(lon, 0, state.anchorLonDeg, 0, 0);
      const col = getBodyDisplayColor(body, state.selectedBody === body);
      const g = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(xMin, p.y, p.z),
        new THREE.Vector3(xMax, p.y, p.z),
      ]);
      const m = new THREE.LineDashedMaterial({
        color: col,
        transparent: true,
        opacity: state.selectedBody === body ? 0.52 : state.visualMode === "photon" ? 0.22 : 0.28,
        dashSize: 0.22,
        gapSize: 0.18,
      });
      const line = new THREE.Line(g, m);
      line.computeLineDistances();
      natalRefGroup.add(line);
    }
  }

  function rebuildWheel() {
    disposeGroup(wheelGroup, sharedGeoSet, sharedMatSet);
    state.wheelLabelSprites = [];
    if (!state.natalChart) return;

    const r = CYLINDER_RADIUS;
    const segs = 128;
    const isPhoton = state.visualMode === "photon";
    const ringCol = getChromeColor("ring");
    const shadowCol = isPhoton ? "rgba(2, 3, 5, 0.96)" : "rgba(7, 11, 20, 0.95)";

    // Outer hairline ring at exact R_0.
    const outerPts = [];
    const innerPts = [];
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      outerPts.push(new THREE.Vector3(0, -r * Math.sin(a), r * Math.cos(a)));
      innerPts.push(new THREE.Vector3(0, -(r - 0.22) * Math.sin(a), (r - 0.22) * Math.cos(a)));
    }
    wheelGroup.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(outerPts),
        new THREE.LineBasicMaterial({ color: ringCol, transparent: true, opacity: isPhoton ? 0.78 : 0.62 })
      )
    );
    wheelGroup.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(innerPts),
        new THREE.LineBasicMaterial({ color: ringCol, transparent: true, opacity: isPhoton ? 0.24 : 0.28 })
      )
    );

    // Degree ticks (5 deg minor, 10 deg mid, 30 deg sign cusp).
    const tickPts = [];
    for (let deg = 0; deg < 360; deg += 5) {
      const p0 = projectToCylinder(deg, 0, state.anchorLonDeg, 0, 0);
      const len = deg % 30 === 0 ? 0.22 : deg % 10 === 0 ? 0.12 : 0.06;
      const p1 = projectToCylinder(deg, 0, state.anchorLonDeg, 0, -len);
      tickPts.push(new THREE.Vector3(0, p0.y, p0.z), new THREE.Vector3(0, p1.y, p1.z));
    }
    wheelGroup.add(
      new THREE.LineSegments(
        new THREE.BufferGeometry().setFromPoints(tickPts),
        new THREE.LineBasicMaterial({ color: ringCol, transparent: true, opacity: isPhoton ? 0.48 : 0.42 })
      )
    );

    const addWheelLabel = (sprite, baseOpacity) => {
      sprite.userData.baseOpacity = baseOpacity;
      wheelGroup.add(sprite);
      state.wheelLabelSprites.push(sprite);
    };

    // Zodiac sign glyphs positioned in the center of each tropical 30 deg wedge.
    for (const sign of ZODIAC_SIGNS) {
      const midLon = sign.startDeg + 15;
      const gp = projectToCylinder(midLon, 0, state.anchorLonDeg, 0, 0.34);
      const glyph = ZODIAC_GLYPHS[sign.name] || sign.glyph;
      const sp = makeTextSprite(glyph, {
        fontSize: 48,
        color: ringCol,
        worldHeight: 0.26,
        shadow: true,
        shadowColor: shadowCol,
        opacity: isPhoton ? 0.90 : 0.88,
      });
      sp.position.set(0, gp.y, gp.z);
      addWheelLabel(sp, isPhoton ? 0.90 : 0.88);
    }

    // Timed charts ONLY: Whole-Sign house spokes + dedicated Main Directions (`ASC`, `DSC`, `MC`, `IC`).
    state.cardinalAnchors = [];
    const cardinalAxesGroup = new THREE.Group();
    cardinalAxesGroup.visible = state.showDirections;
    wheelGroup.add(cardinalAxesGroup);
    state.cardinalAxesGroup = cardinalAxesGroup;

    if (state.natalChart.timeUnknown !== true) {
      const ascCol = getChromeColor("green");
      const dscCol = getChromeColor("dsc");
      const mcCol = getChromeColor("mc");
      const icCol = getChromeColor("ic");
      const housePts = [];
      for (const h of state.natalChart.houses || []) {
        const cusp = toFiniteNumberOrNull(h?.cuspLonDeg);
        if (cusp === null) continue;
        const pOut = projectToCylinder(cusp, 0, state.anchorLonDeg, 0, 0);
        const pIn = projectToCylinder(cusp, 0, state.anchorLonDeg, 0, -1.52);
        housePts.push(new THREE.Vector3(0, pOut.y, pOut.z), new THREE.Vector3(0, pIn.y, pIn.z));
      }
      if (housePts.length > 0) {
        wheelGroup.add(
          new THREE.LineSegments(
            new THREE.BufferGeometry().setFromPoints(housePts),
            new THREE.LineBasicMaterial({ color: ringCol, transparent: true, opacity: isPhoton ? 0.11 : 0.14 })
          )
        );
      }

      // ASC <-> DSC horizon chord + crisp outer cardinal tick spears.
      const ascP = projectToCylinder(state.anchorLonDeg, 0, state.anchorLonDeg, 0, 0.24);
      const dscP = projectToCylinder(state.anchorLonDeg + 180, 0, state.anchorLonDeg, 0, 0.24);
      cardinalAxesGroup.add(
        new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(0, ascP.y, ascP.z),
            new THREE.Vector3(0, dscP.y, dscP.z),
          ]),
          new THREE.LineBasicMaterial({ color: ascCol, transparent: true, opacity: isPhoton ? 0.36 : 0.44 })
        )
      );
      state.cardinalAnchors.push(
        { label: "ASC", lonDeg: state.anchorLonDeg, color: ascCol, opacity: 0.94 },
        { label: "DSC", lonDeg: mod360(state.anchorLonDeg + 180), color: dscCol, opacity: 0.86 }
      );

      // True astronomical MC <-> IC meridian chord (never forced to 12/6 o'clock!).
      const mcLon = toFiniteNumberOrNull(state.natalChart.mcSign?.eclLonDeg);
      const icLon = toFiniteNumberOrNull(state.natalChart.icSign?.eclLonDeg);
      if (mcLon !== null && icLon !== null) {
        const mcP = projectToCylinder(mcLon, 0, state.anchorLonDeg, 0, 0.24);
        const icP = projectToCylinder(icLon, 0, state.anchorLonDeg, 0, 0.24);
        cardinalAxesGroup.add(
          new THREE.Line(
            new THREE.BufferGeometry().setFromPoints([
              new THREE.Vector3(0, mcP.y, mcP.z),
              new THREE.Vector3(0, icP.y, icP.z),
            ]),
            new THREE.LineBasicMaterial({ color: mcCol, transparent: true, opacity: isPhoton ? 0.36 : 0.46 })
          )
        );
        const mcHouse = state.natalChart.mcSign?.house;
        const mcText = Number.isInteger(mcHouse) && mcHouse !== 10 ? `MC · H${mcHouse}` : "MC";
        state.cardinalAnchors.push(
          { label: mcText, lonDeg: mcLon, color: mcCol, opacity: 0.94 },
          { label: "IC", lonDeg: icLon, color: icCol, opacity: 0.86 }
        );
      }
    } else {
      // Noon chart: explicit ecliptic cardinal anchors only (ZERO fake ASC/DSC/MC/IC).
      for (const [lon, label] of [
        [0, "0° ARI"],
        [90, "0° CAN"],
        [180, "0° LIB"],
        [270, "0° CAP"],
      ]) {
        const p0 = projectToCylinder(lon, 0, 0, 0, 0);
        const p1 = projectToCylinder(lon, 0, 0, 0, 0.24);
        cardinalAxesGroup.add(
          new THREE.Line(
            new THREE.BufferGeometry().setFromPoints([
              new THREE.Vector3(0, p0.y, p0.z),
              new THREE.Vector3(0, p1.y, p1.z),
            ]),
            new THREE.LineBasicMaterial({ color: ringCol, transparent: true, opacity: 0.42 })
          )
        );
        state.cardinalAnchors.push({ label, lonDeg: lon, color: ringCol, opacity: 0.86 });
      }
    }

    // Natal placement diamonds pinned to exact R_0.
    const natalEntries = [];
    for (const p of state.natalChart.placements || []) {
      const lon = toFiniteNumberOrNull(p?.eclLonDeg);
      if (lon === null) continue;
      natalEntries.push({
        name: p.name,
        lonDeg: mod360(lon),
        color: getBodyDisplayColor(p.name, state.selectedBody === p.name),
      });
    }
    const nn = state.nodeMode === "mean" ? state.natalChart.meanNorthNodeSign : state.natalChart.northNodeSign;
    if (toFiniteNumberOrNull(nn?.eclLonDeg) !== null) {
      natalEntries.push({
        name: "North Node",
        lonDeg: mod360(nn.eclLonDeg),
        color: getBodyDisplayColor("North Node", state.selectedBody === "North Node"),
      });
    }

    const relaxed = spreadWheelAngles(natalEntries, 11.0, 20);
    state.natalDiamondMesh = null;
    state.natalDiamondEntries = [];

    if (relaxed.length > 0) {
      sharedDiamondInstMat.opacity = isPhoton ? 0.94 : 0.9;
      const diamondInst = new THREE.InstancedMesh(sharedDiamondGeo, sharedDiamondInstMat, relaxed.length);
      diamondInst.frustumCulled = false;
      diamondInst.userData = { pickType: "natal_instanced" };
      for (let i = 0; i < relaxed.length; i++) {
        const entry = relaxed[i];
        const exactP = projectToCylinder(entry.lonDeg, 0, state.anchorLonDeg, 0, 0);
        _tmpMat4.makeTranslation(0, exactP.y, exactP.z);
        diamondInst.setMatrixAt(i, _tmpMat4);
        _tmpCol.set(entry.color);
        diamondInst.setColorAt(i, _tmpCol);
        state.natalDiamondEntries.push({
          pickType: "natal_body",
          body: entry.name,
          lonDeg: entry.lonDeg,
        });

        const labelP = projectToCylinder(entry.labelLonDeg, 0, state.anchorLonDeg, 0, -0.34);
        const glyph = PLANET_GLYPHS[entry.name] || entry.name.slice(0, 2);
        const sp = makeTextSprite(glyph, {
          fontSize: 44,
          color: entry.color,
          worldHeight: 0.24,
          shadow: true,
          shadowColor: shadowCol,
          opacity: 0.94,
        });
        sp.position.set(0, labelP.y, labelP.z);
        addWheelLabel(sp, 0.94);
      }
      diamondInst.instanceMatrix.needsUpdate = true;
      if (diamondInst.instanceColor) diamondInst.instanceColor.needsUpdate = true;
      diamondInst.computeBoundingSphere();
      wheelGroup.add(diamondInst);
      state.natalDiamondMesh = diamondInst;
    }

    // Authentic 12-zodiac constellation vector art collar with GPU per-sign illumination.
    state.zodiacArtMesh = null;
    state.zodiacArtMat = null;
    state.zodiacArtUniforms = null;
    if (state.zodiacArtData) {
      const artGeo = buildZodiacCollarGeometry(state.zodiacArtData, state.anchorLonDeg);
      if (artGeo) {
        const baseHex = isPhoton
          ? state.signalTint === "mono"
            ? "#8ea0b8"
            : "#8cb0cc"
          : "#a88f54";
        const activeHex = isPhoton ? "#f5f9ff" : GOLD_BRIGHT_HEX;
        const uniforms = {
          uSignEnergy: { value: Array.from(state.signEnergies) },
          uTime: { value: state.animTimeSec },
          uMotionNoise: { value: state.motionNoise ? 1.0 : 0.0 },
          uHelixFactor: { value: Math.sin(clamp(state.currentMorph, 0, 1) * Math.PI) },
          uConstellationMotion: { value: state.skySpin ? 1.0 : 0.25 },
          uBaseColor: { value: new THREE.Color(baseHex) },
          uActiveColor: { value: new THREE.Color(activeHex) },
          uOpacity: { value: isPhoton ? 0.78 : 0.82 },
        };
        const artMat = new THREE.ShaderMaterial({
          vertexShader: ZODIAC_ART_VERT,
          fragmentShader: ZODIAC_ART_FRAG,
          uniforms,
          transparent: true,
          depthWrite: false,
          blending: isPhoton ? THREE.AdditiveBlending : THREE.NormalBlending,
        });
        const artLines = new THREE.LineSegments(artGeo, artMat);
        artLines.frustumCulled = false;
        artLines.renderOrder = 1;
        artLines.visible = state.showZodiacArt;
        wheelGroup.add(artLines);
        state.zodiacArtMesh = artLines;
        state.zodiacArtMat = artMat;
        state.zodiacArtUniforms = uniforms;
      }
    }

    state.needsWheelUpdate = false;
    state.lastAppliedMorph = -1;
  }

  function rebuildPhotonTrackBeads() {
    const oldGeo = photonTrackBeads.geometry;
    if (!state.sampledTracks) {
      photonTrackBeads.geometry = new THREE.BufferGeometry();
      if (oldGeo) oldGeo.dispose();
      state.photonBeadCount = 0;
      return;
    }

    const maxBeadsPerBody = state.width <= 600 ? 190 : 320;
    const rng = seededRand(802411);
    const positions = [];
    const colors = [];
    const rxs = [];
    const seeds = [];
    const stratSlots = [];
    const dims = [];
    const sels = [];
    const tmpCol = new THREE.Color();

    for (const [body, track] of Object.entries(state.sampledTracks)) {
      if (!state.visibleBodies.has(body)) continue;
      const n = track.count;
      if (n < 2) continue;
      const rawPts = [];
      const cumArc = [0];
      for (let i = 0; i < n; i++) {
        const lon = track.lonDeg[i];
        const jd = track.jdUtc[i];
        if (!Number.isFinite(lon) || !Number.isFinite(jd)) continue;
        const xBase = jdToBaseX(jd, state.jdStart, state.jdEnd, CYLINDER_LENGTH);
        const p = projectToCylinder(lon, xBase, state.anchorLonDeg, 1.0, 0.0);
        if (rawPts.length > 0) {
          const prev = rawPts[rawPts.length - 1];
          cumArc.push(cumArc[cumArc.length - 1] + Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z));
        }
        rawPts.push({ x: p.x, y: p.y, z: p.z, rx: track.isRx[i] === 1 ? 1.0 : 0.0 });
      }
      if (rawPts.length < 2) continue;
      const totalArc = cumArc[cumArc.length - 1];
      const stepArc = Math.max(0.16, totalArc / maxBeadsPerBody);
      const isSelected = state.selectedBody === body;
      const dim =
        state.selectedBody && !isSelected
          ? DIM_ALPHA_FACTOR
          : state.scope === "decade" && body === "Jupiter" && !state.selectedBody
            ? 0.52
            : 1.0;
      tmpCol.set(getBodyDisplayColor(body, isSelected));
      const slot = STRATIFY_SLOTS[body] ?? 0.0;

      let nextDist = 0;
      for (let i = 0; i < rawPts.length - 1; i++) {
        const d0 = cumArc[i];
        const d1 = cumArc[i + 1];
        if (d1 < nextDist || d1 <= d0) continue;
        while (nextDist <= d1) {
          const t = (nextDist - d0) / Math.max(d1 - d0, 1e-6);
          const a = rawPts[i];
          const b = rawPts[i + 1];
          // Pin beads strictly onto the exact mathematical curve segment (zero noise offset).
          const bx = a.x + (b.x - a.x) * t;
          const by = a.y + (b.y - a.y) * t;
          const bz = a.z + (b.z - a.z) * t;
          // Re-normalize YZ to exact R_0 = 2.0 so chord interpolation never sags inside cylinder.
          const rLen = Math.hypot(by, bz) || 1.0;
          positions.push(bx, (by / rLen) * CYLINDER_RADIUS, (bz / rLen) * CYLINDER_RADIUS);
          colors.push(tmpCol.r, tmpCol.g, tmpCol.b);
          rxs.push(t < 0.5 ? a.rx : b.rx);
          seeds.push(rng());
          stratSlots.push(slot);
          dims.push(dim);
          sels.push(isSelected ? 1.0 : 0.0);
          nextDist += stepArc;
        }
      }
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute("aColor", new THREE.Float32BufferAttribute(colors, 3));
    g.setAttribute("aRx", new THREE.Float32BufferAttribute(rxs, 1));
    g.setAttribute("aSeed", new THREE.Float32BufferAttribute(seeds, 1));
    g.setAttribute("aStratify", new THREE.Float32BufferAttribute(stratSlots, 1));
    g.setAttribute("aDim", new THREE.Float32BufferAttribute(dims, 1));
    g.setAttribute("aSelected", new THREE.Float32BufferAttribute(sels, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), CYLINDER_LENGTH + CYLINDER_RADIUS + 2);
    photonTrackBeads.geometry = g;
    state.photonBeadCount = positions.length / 3;
    if (oldGeo) oldGeo.dispose();
  }

  function rebuildRibbons() {
    disposeGroup(ribbonGroup);
    state.ribbonMap.clear();
    if (!state.sampledTracks) {
      rebuildPhotonTrackBeads();
      return;
    }

    const axialScale = computeAxialScale(state.currentMorph);
    const trailOpacity = computeTrailOpacity(state.currentMorph);
    const flatFactor = computeWheelFlatFactor(state.currentMorph);
    const isPhoton = state.visualMode === "photon";

    for (const [body, track] of Object.entries(state.sampledTracks)) {
      if (!state.visibleBodies.has(body)) continue;
      const geom = buildRibbonGeometry(track, state.jdStart, state.jdEnd, state.anchorLonDeg);
      if (!geom) continue;
      const isSelected = state.selectedBody === body;
      const colorHex = getBodyDisplayColor(body, isSelected);
      const uniforms = {
        uAxialScale: { value: axialScale },
        uFlowOffsetBase: { value: 0 },
        uFlowMode: { value: state.timeFrame === "flow" ? 1.0 : 0.0 },
        uTorusFactor: { value: state.currentTorus },
        uTorusAngleOffset: { value: 0 },
        uFlowFadeStart: { value: state.flowFadeStart },
        uFlowFadeEnd: { value: state.flowFadeEnd },
        uExtrudeMode: { value: state.extrudeTrail ? 1.0 : 0.0 },
        uFocusXBase: { value: 0 },
        uStratifyScale: { value: getBodyStratifyScale(body) },
        uWheelFlatFactor: { value: flatFactor },
        uCamPos: { value: camera.position.clone() },
        uResolution: {
          value: new THREE.Vector2(state.width * state.pixelRatio, state.height * state.pixelRatio),
        },
        uPixelRatio: { value: state.pixelRatio },
        uWidthBoost: { value: isSelected ? 0.85 : 0.0 },
        uWidthScale: { value: state.width <= 480 || state.height <= 500 ? 0.62 : state.width < 600 ? 0.72 : 1.0 },
        uColor: { value: new THREE.Color(colorHex) },
        uFarColor: { value: getActiveFarColor() },
        uRxColor: { value: getActiveRxColor() },
        uTrailOpacity: { value: trailOpacity },
        uShowRx: { value: state.showRx ? 1.0 : 0.0 },
        uDimFactor: {
          value: state.selectedBody && !isSelected ? DIM_ALPHA_FACTOR : 1.0,
        },
        uSelectedBoost: { value: isSelected ? 1.0 : 0.0 },
        uVisualMode: { value: isPhoton ? 1.0 : 0.0 },
        uTime: { value: state.animTimeSec },
        uMotionNoise: { value: state.motionNoise ? 1.0 : 0.0 },
      };

      const mat = new THREE.ShaderMaterial({
        vertexShader: RIBBON_VERT,
        fragmentShader: RIBBON_FRAG,
        uniforms,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        side: THREE.DoubleSide,
        blending: isPhoton ? THREE.AdditiveBlending : THREE.NormalBlending,
      });

      const mesh = new THREE.Mesh(geom, mat);
      mesh.frustumCulled = false;
      mesh.renderOrder = isSelected ? 5 : 2;
      mesh.userData = { pickType: "ribbon", body };
      ribbonGroup.add(mesh);
      state.ribbonMap.set(body, { mesh, uniforms, mat });
    }
    rebuildPhotonTrackBeads();
  }

  function rebuildReturnPins() {
    disposeGroup(returnPinsGroup, sharedGeoSet, sharedMatSet);
    state.returnPinMesh = null;
    state.returnPinEntries = [];
    state.returnHaloPoints = null;
    state.returnHaloPosAttr = null;
    state.returnHaloEntries = [];
    state.lastPinAxialScale = -1;
    state.lastPinStratifyKey = "";

    if (!state.returns || state.returns.length === 0) return;
    const isPhoton = state.visualMode === "photon";

    const pinEntries = [];
    const haloEntries = [];

    for (const ret of state.returns) {
      if (!state.visibleBodies.has(ret.body)) continue;
      if (ret.jdUtc < state.jdStart || ret.jdUtc > state.jdEnd) continue;
      const xBase = jdToBaseX(ret.jdUtc, state.jdStart, state.jdEnd, CYLINDER_LENGTH);
      const p = projectToCylinder(ret.lonDeg, xBase, state.anchorLonDeg, 1.0, 0);
      const col = ret.isRetrograde ? (isPhoton ? PHOTON_RX_HEX : EMBER_HEX) : (isPhoton ? "#ffffff" : GOLD_BRIGHT_HEX);
      const isJupiterUnfocused =
        state.scope === "decade" && ret.body === "Jupiter" && state.selectedBody !== "Jupiter";
      const dimScale = isJupiterUnfocused ? 0.52 : ret.exact ? 1.0 : 0.45;
      pinEntries.push({
        ret,
        baseX: xBase,
        baseY: p.y,
        baseZ: p.z,
        body: ret.body,
        col,
        dimScale,
      });
      if (ret.exact && !isJupiterUnfocused) {
        haloEntries.push({
          baseX: xBase,
          baseY: p.y,
          baseZ: p.z,
          body: ret.body,
          col,
        });
      }
    }

    if (pinEntries.length > 0) {
      const inst = new THREE.InstancedMesh(sharedPinGeo, sharedPinInstMat, pinEntries.length);
      inst.frustumCulled = false;
      inst.userData = { pickType: "return_pin_instanced" };
      for (let i = 0; i < pinEntries.length; i++) {
        const e = pinEntries[i];
        _tmpMat4.makeTranslation(e.baseX, e.baseY, e.baseZ);
        inst.setMatrixAt(i, _tmpMat4);
        _tmpCol.set(e.col).multiplyScalar(e.dimScale);
        inst.setColorAt(i, _tmpCol);
      }
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      returnPinsGroup.add(inst);
      state.returnPinMesh = inst;
      state.returnPinEntries = pinEntries;
    }

    if (haloEntries.length > 0) {
      const hPos = new Float32Array(haloEntries.length * 3);
      const hCol = new Float32Array(haloEntries.length * 3);
      for (let i = 0; i < haloEntries.length; i++) {
        const e = haloEntries[i];
        hPos[i * 3] = e.baseX;
        hPos[i * 3 + 1] = e.baseY;
        hPos[i * 3 + 2] = e.baseZ;
        _tmpCol.set(e.col);
        hCol[i * 3] = _tmpCol.r;
        hCol[i * 3 + 1] = _tmpCol.g;
        hCol[i * 3 + 2] = _tmpCol.b;
      }
      const hg = new THREE.BufferGeometry();
      const hPosAttr = new THREE.BufferAttribute(hPos, 3);
      hPosAttr.setUsage(THREE.DynamicDrawUsage);
      hg.setAttribute("position", hPosAttr);
      hg.setAttribute("color", new THREE.BufferAttribute(hCol, 3));
      hg.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), CYLINDER_LENGTH + CYLINDER_RADIUS + 2);
      const hm = new THREE.PointsMaterial({
        map: getGlowTexture("#ffffff"),
        size: isPhoton ? 0.24 : 0.19,
        vertexColors: true,
        transparent: true,
        opacity: isPhoton ? 0.42 : 0.30,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true,
      });
      const pts = new THREE.Points(hg, hm);
      pts.frustumCulled = false;
      returnPinsGroup.add(pts);
      state.returnHaloPoints = pts;
      state.returnHaloPosAttr = hPosAttr;
      state.returnHaloEntries = haloEntries;
    }
  }

  function mapBasePointToDualWorld(xBase, yCyl, zCyl, axialScale, flowOffsetBase, torusFactor, torusAngleOffset, stratifyScale, outVec) {
    const cx = (xBase - flowOffsetBase) * axialScale;
    const cy = yCyl * stratifyScale;
    const cz = zCyl * stratifyScale;
    if (torusFactor <= 0.0005) {
      outVec.set(cx, cy, cz);
      return outVec;
    }
    const u = xBase / CYLINDER_LENGTH + 0.5;
    const theta = u * TWO_PI - torusAngleOffset;
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    const tubeScale = TORUS_TUBE_SCALE * stratifyScale;
    const localR = TORUS_MAJOR_R + zCyl * tubeScale;
    const tx = localR * sinT;
    const ty = yCyl * tubeScale;
    const tz = localR * cosT;
    outVec.set(
      cx + (tx - cx) * torusFactor,
      cy + (ty - cy) * torusFactor,
      cz + (tz - cz) * torusFactor
    );
    return outVec;
  }

  function updateReturnPinTransforms(axialScale, flowOffsetBase = 0, focusXBase = 0) {
    const isFlow = state.timeFrame === "flow";
    const isExtrude = state.extrudeTrail;
    const tF = state.currentTorus;
    const torusAngleOffset = isFlow ? (focusXBase / CYLINDER_LENGTH + 0.5) * TWO_PI : 0.0;
    const stratKey = `${state.showNestedRings ? `1:${state.currentMorph.toFixed(3)}` : "0"}|${isFlow ? flowOffsetBase.toFixed(3) : "s"}|${isExtrude ? focusXBase.toFixed(3) : "f"}|${tF.toFixed(3)}|${state.flowFadeEnd.toFixed(1)}`;
    if (
      Math.abs(axialScale - state.lastPinAxialScale) < 1e-5 &&
      stratKey === state.lastPinStratifyKey
    ) {
      return;
    }
    state.lastPinAxialScale = axialScale;
    state.lastPinStratifyKey = stratKey;

    if (state.returnPinMesh && state.returnPinEntries.length > 0) {
      const entries = state.returnPinEntries;
      for (let i = 0; i < entries.length; i++) {
        const e = entries[i];
        const s = getBodyStratifyScale(e.body);
        mapBasePointToDualWorld(e.baseX, e.baseY, e.baseZ, axialScale, flowOffsetBase, tF, torusAngleOffset, s, _tmpVecA);
        const aheadHidden = isExtrude && e.baseX > focusXBase + 0.02;
        const edgeFade = aheadHidden
          ? 0.0
          : isFlow && tF < 0.5
            ? 1.0 - smoothstepLocal(state.flowFadeStart, state.flowFadeEnd, Math.abs(_tmpVecA.x))
            : 1.0;
        if (edgeFade <= 0.02) {
          _tmpMat4.makeScale(0, 0, 0);
        } else {
          _tmpMat4.makeTranslation(_tmpVecA.x, _tmpVecA.y, _tmpVecA.z);
          if (edgeFade < 0.99) {
            _tmpScale.setScalar(edgeFade);
            _tmpMat4.scale(_tmpScale);
          }
        }
        state.returnPinMesh.setMatrixAt(i, _tmpMat4);
      }
      state.returnPinMesh.instanceMatrix.needsUpdate = true;
    }
    if (state.returnHaloPosAttr && state.returnHaloEntries.length > 0) {
      const arr = state.returnHaloPosAttr.array;
      const entries = state.returnHaloEntries;
      for (let i = 0; i < entries.length; i++) {
        const e = entries[i];
        const s = getBodyStratifyScale(e.body);
        mapBasePointToDualWorld(e.baseX, e.baseY, e.baseZ, axialScale, flowOffsetBase, tF, torusAngleOffset, s, _tmpVecA);
        const aheadHidden = isExtrude && e.baseX > focusXBase + 0.02;
        if (aheadHidden || (isFlow && tF < 0.5 && Math.abs(_tmpVecA.x) > state.flowFadeEnd)) {
          arr[i * 3] = 0;
          arr[i * 3 + 1] = 1e5;
          arr[i * 3 + 2] = 0;
        } else {
          arr[i * 3] = _tmpVecA.x;
          arr[i * 3 + 1] = _tmpVecA.y;
          arr[i * 3 + 2] = _tmpVecA.z;
        }
      }
      state.returnHaloPosAttr.needsUpdate = true;
    }
  }

  function updateBeadsAndChordsInPlace() {
    state.beadMap.clear();
    const isPhoton = state.visualMode === "photon";

    // Beads, glows, and chords live in local NOW-plane coordinates (x = 0) so `beadGroup`
    // and `chordGroup` share the exact `wheelGroup` transform in both Cylinder and Torus modes!
    let poolIdx = 0;
    for (const body of state.visibleBodies) {
      if (poolIdx >= MAX_BEAD_POOL) break;
      let lon = null;
      let isRx = false;
      const track = state.sampledTracks?.[body];
      if (track) {
        lon = binarySearchSample(track.jdUtc, track.lonDeg, state.focusJdUtc);
        if (track.isRx && track.jdUtc && track.jdUtc.length > 0) {
          const spanT = track.jdUtc[track.jdUtc.length - 1] - track.jdUtc[0];
          if (spanT > 0) {
            const idx = Math.round(clamp((state.focusJdUtc - track.jdUtc[0]) / spanT, 0, 1) * (track.jdUtc.length - 1));
            isRx = track.isRx[idx] === 1;
          }
        }
      } else {
        const natal = state.natalChart?.placements?.find((p) => p.name === body);
        lon = toFiniteNumberOrNull(natal?.eclLonDeg);
      }
      if (lon === null) continue;

      const rOff = getBodyStratifyOffset(body);
      const p = projectToCylinder(lon, 0, state.anchorLonDeg, state.currentMorph, rOff);
      const isSelected = state.selectedBody === body;
      const col = getBodyDisplayColor(body, isSelected);
      const coreCol = isPhoton ? blendHex(col, "#ffffff", isSelected ? 0.55 : 0.35) : col;

      const slot = beadPool[poolIdx++];
      slot.active = true;
      slot.body = body;
      slot.isRx = isRx;
      slot.labelColor = col;
      slot.mesh.visible = true;
      slot.mesh.position.set(0, p.y, p.z);
      slot.mesh.scale.setScalar(isSelected ? 1.38 : 1.0);
      slot.mesh.userData = { pickType: "transit_body", body, lonDeg: lon };
      if (slot.colorHex !== coreCol + "|" + col + "|" + (isSelected ? "1" : "0") + "|" + (isPhoton ? "p" : "a")) {
        slot.mat.color.set(coreCol);
        slot.glowMat.map = getGlowTexture(col);
        slot.glowMat.opacity = isSelected ? (isPhoton ? 0.70 : 0.62) : (isPhoton ? 0.44 : 0.34);
        slot.glowMat.needsUpdate = true;
        const gSize = isSelected ? (isPhoton ? 0.44 : 0.36) : (isPhoton ? 0.27 : 0.22);
        slot.glow.scale.set(gSize, gSize, 1);
        slot.colorHex = coreCol + "|" + col + "|" + (isSelected ? "1" : "0") + "|" + (isPhoton ? "p" : "a");
      }
      slot.glow.visible = true;
      slot.glow.position.set(0, p.y, p.z);
      state.beadMap.set(body, slot.mesh);
    }
    for (let i = poolIdx; i < MAX_BEAD_POOL; i++) {
      beadPool[i].active = false;
      beadPool[i].mesh.visible = false;
      beadPool[i].glow.visible = false;
    }

    // Update single-draw-call aspect chords & conjunction halos IN-PLACE (local x = 0).
    chordLineMat.blending = isPhoton ? THREE.AdditiveBlending : THREE.NormalBlending;
    let lineVertCount = 0;
    let haloIdx = 0;
    const shownCount =
      state.chordMode !== "off" && Array.isArray(state.activeAspects)
        ? Math.min(state.activeAspects.length, MAX_CHORDS)
        : 0;
    state.activeChordCount = shownCount;

    for (let i = 0; i < shownCount; i++) {
      const asp = state.activeAspects[i];
      const rOffA = getBodyStratifyOffset(asp.bodyA);
      const rOffB = asp.isNatalB ? 0.0 : getBodyStratifyOffset(asp.bodyB);
      const pA = projectToCylinder(asp.lonA, 0, state.anchorLonDeg, state.currentMorph, rOffA);
      const pB = projectToCylinder(asp.lonB, 0, state.anchorLonDeg, state.currentMorph, rOffB);
      const tightness = clamp(1.0 - asp.orbDeg / Math.max(asp.maxOrb || 8, 1), 0.25, 1.0);

      if (asp.aspectName === "Conjunction") {
        const midY = (pA.y + pB.y) * 0.5;
        const midZ = (pA.z + pB.z) * 0.5;
        const haloCol = isPhoton ? "#ffffff" : GOLD_BRIGHT_HEX;
        const hSlot = conjHaloPool[haloIdx++];
        if (hSlot.colorHex !== haloCol) {
          hSlot.mat.map = getGlowTexture(haloCol);
          hSlot.mat.needsUpdate = true;
          hSlot.colorHex = haloCol;
        }
        const hSize = 0.25 + tightness * 0.14;
        hSlot.sprite.scale.set(hSize, hSize, 1);
        hSlot.mat.opacity = 0.26 + tightness * 0.28;
        hSlot.sprite.position.set(0, midY, midZ);
        hSlot.sprite.visible = true;
      } else {
        const colHex = getAspectDisplayColor(asp.aspectName);
        const alphaMul = (isPhoton ? 0.28 : 0.34) + tightness * (isPhoton ? 0.72 : 0.66);
        _tmpCol.set(colHex).multiplyScalar(alphaMul);
        const o = lineVertCount * 3;
        chordPosArr[o] = 0;
        chordPosArr[o + 1] = pA.y;
        chordPosArr[o + 2] = pA.z;
        chordPosArr[o + 3] = 0;
        chordPosArr[o + 4] = pB.y;
        chordPosArr[o + 5] = pB.z;
        chordColArr[o] = _tmpCol.r;
        chordColArr[o + 1] = _tmpCol.g;
        chordColArr[o + 2] = _tmpCol.b;
        chordColArr[o + 3] = _tmpCol.r;
        chordColArr[o + 4] = _tmpCol.g;
        chordColArr[o + 5] = _tmpCol.b;
        lineVertCount += 2;
      }
    }

    for (let i = haloIdx; i < MAX_CHORDS; i++) {
      conjHaloPool[i].sprite.visible = false;
    }
    chordLineGeo.setDrawRange(0, lineVertCount);
    chordLineSegments.visible = lineVertCount > 0;
    if (lineVertCount > 0) {
      chordPosAttr.needsUpdate = true;
      chordColAttr.needsUpdate = true;
    }

    state.needsBeadsUpdate = false;
    state.needsChordsUpdate = false;
  }

  function syncLazyChordHitMeshes() {
    const shownCount =
      state.chordMode !== "off" && Array.isArray(state.activeAspects)
        ? Math.min(state.activeAspects.length, MAX_CHORDS)
        : 0;
    const activeHits = [];
    for (let i = 0; i < MAX_CHORDS; i++) {
      const slot = chordHitPool[i];
      if (i >= shownCount) {
        slot.hitCyl.visible = false;
        slot.hitSphere.visible = false;
        continue;
      }
      const asp = state.activeAspects[i];
      const rOffA = getBodyStratifyOffset(asp.bodyA);
      const rOffB = asp.isNatalB ? 0.0 : getBodyStratifyOffset(asp.bodyB);
      const pA = projectToCylinder(asp.lonA, 0, state.anchorLonDeg, state.currentMorph, rOffA);
      const pB = projectToCylinder(asp.lonB, 0, state.anchorLonDeg, state.currentMorph, rOffB);
      _tmpVecA.set(0, pA.y, pA.z);
      _tmpVecB.set(0, pB.y, pB.z);
      const midY = (pA.y + pB.y) * 0.5;
      const midZ = (pA.z + pB.z) * 0.5;

      slot.hitSphere.position.set(0, midY, midZ);
      slot.hitSphere.userData = { pickType: "aspect", aspect: asp };
      slot.hitSphere.visible = true;
      activeHits.push(slot.hitSphere);

      if (asp.aspectName !== "Conjunction") {
        _tmpVecDir.subVectors(_tmpVecB, _tmpVecA);
        const len = _tmpVecDir.length();
        if (len > 0.05) {
          slot.hitCyl.scale.set(1, len, 1);
          slot.hitCyl.position.set(0, midY, midZ);
          _tmpQuat.setFromUnitVectors(_tmpUpY, _tmpVecDir.divideScalar(len));
          slot.hitCyl.quaternion.copy(_tmpQuat);
          slot.hitCyl.userData = { pickType: "aspect", aspect: asp };
          slot.hitCyl.visible = true;
          activeHits.push(slot.hitCyl);
        } else {
          slot.hitCyl.visible = false;
        }
      } else {
        slot.hitCyl.visible = false;
      }
    }
    return activeHits;
  }

  function applyMorphTransforms() {
    const morph = state.currentMorph;
    const tF = state.currentTorus;
    const axialScale = computeAxialScale(morph);
    const trailOpacity = Math.max(computeTrailOpacity(morph), tF);
    const flatFactor = computeWheelFlatFactor(morph);
    const focusXBase = jdToBaseX(state.focusJdUtc, state.jdStart, state.jdEnd, CYLINDER_LENGTH);
    const isFlow = state.timeFrame === "flow";
    const flowOffsetBase = isFlow ? focusXBase : 0.0;
    const focusX = axialScale * (focusXBase - flowOffsetBase);

    // Exact Torus cross-section pose for NOW plane (wheelGroup + beadGroup + chordGroup + chordHitGroup).
    const uFocus = focusXBase / CYLINDER_LENGTH + 0.5;
    const torusAngleOffset = isFlow ? uFocus * TWO_PI : 0.0;
    const thetaNow = isFlow ? 0.0 : uFocus * TWO_PI;
    const torWheelX = TORUS_MAJOR_R * Math.sin(thetaNow);
    const torWheelZ = TORUS_MAJOR_R * Math.cos(thetaNow);

    const nowX = focusX + (torWheelX - focusX) * tF;
    const nowZ = torWheelZ * tF;
    const nowRotY = thetaNow * tF;
    const nowScale = 1.0 + (TORUS_TUBE_SCALE - 1.0) * tF;

    wheelGroup.position.set(nowX, 0, nowZ);
    wheelGroup.rotation.y = nowRotY;
    wheelGroup.scale.setScalar(nowScale);
    beadGroup.position.set(nowX, 0, nowZ);
    beadGroup.rotation.y = nowRotY;
    beadGroup.scale.setScalar(nowScale);
    chordGroup.position.set(nowX, 0, nowZ);
    chordGroup.rotation.y = nowRotY;
    chordGroup.scale.setScalar(nowScale);
    chordHitGroup.position.set(nowX, 0, nowZ);
    chordHitGroup.rotation.y = nowRotY;
    chordHitGroup.scale.setScalar(nowScale);

    // Torus 100-year decade guide ring rotates with the torus in Flow mode.
    torusGuideGroup.visible = tF > 0.03;
    if (torusGuideGroup.visible) {
      torusGuideGroup.rotation.y = -torusAngleOffset;
      const gFade = smoothstepLocal(0.05, 0.72, tF);
      for (const m of torusGuideMats) {
        m.opacity = (m.userData.baseOpacity ?? 0.14) * gFade;
      }
      for (const sp of torusDecadeSprites) {
        sp.material.opacity = (sp.userData.baseOpacity ?? 0.7) * gFade;
      }
    }

    const morphChanged = Math.abs(morph - state.lastAppliedMorph) > 1e-5 || tF > 0.001;
    const focusChanged = Math.abs(focusXBase - state.lastAppliedFocusXBase) > 1e-5;

    if (morphChanged) {
      let wheelLabelOpacity = 1.0;
      if (morph <= 0.5) {
        wheelLabelOpacity = 1.0 - (morph / 0.5) * 0.48;
      } else if (morph < 0.84) {
        const t = clamp((morph - 0.5) / 0.34, 0, 1);
        wheelLabelOpacity = 0.52 * (1.0 - t * t * (3.0 - 2.0 * t));
      } else {
        wheelLabelOpacity = 0.0;
      }
      wheelLabelOpacity = wheelLabelOpacity * (1.0 - tF) + 0.56 * tF;
      for (const sp of state.wheelLabelSprites) {
        const op = (sp.userData.baseOpacity ?? 0.9) * wheelLabelOpacity;
        sp.material.opacity = op;
        sp.visible = op > 0.015;
      }
      if (state.zodiacArtMesh && state.zodiacArtUniforms) {
        const artBase = state.visualMode === "photon" ? 0.78 : 0.82;
        const artOp = artBase * wheelLabelOpacity;
        state.zodiacArtUniforms.uOpacity.value = artOp;
        state.zodiacArtMesh.visible = state.showZodiacArt && artOp > 0.015;
      }
      if (state.cardinalAxesGroup) {
        state.cardinalAxesGroup.visible = state.showDirections && wheelLabelOpacity > 0.04;
      }

      railGroup.scale.set(Math.max(axialScale, 0.0001), 1, 1);
      railGroup.visible = morph > 0.03 && tF < 0.35;
      natalRefGroup.scale.set(Math.max(axialScale, 0.0001), 1, 1);
      natalRefGroup.visible = morph > 0.08 && tF < 0.35;
      returnPinsGroup.visible = morph > 0.06 || tF > 0.05;
    }

    if (railGroup.visible && (morphChanged || (focusChanged && (isFlow || (morph >= 0.25 && morph <= 0.72))))) {
      const railLabelFade = clamp((morph - 0.14) / 0.32, 0, 1) * (1.0 - smoothstepLocal(0.05, 0.35, tF));
      for (const sp of state.railLabelSprites) {
        const helixFade = sp.userData.hideInHelix ? smoothstepLocal(0.68, 0.88, morph) : 1.0;
        const shiftedX = sp.userData.isYearTick ? sp.userData.baseX - flowOffsetBase : sp.userData.baseX;
        const flowTickEdge =
          isFlow && sp.userData.isYearTick
            ? 1.0 - smoothstepLocal(state.flowFadeStart, state.flowFadeEnd, Math.abs(shiftedX))
            : 1.0;
        const nearFocusWheelFade =
          sp.userData.isYearTick && morph >= 0.25 && morph <= 0.72 && Math.abs(sp.userData.baseX - focusXBase) < 1.35
            ? 0.28
            : 1.0;
        const op = (sp.userData.baseOpacity ?? 0.88) * railLabelFade * helixFade * nearFocusWheelFade * flowTickEdge;
        sp.material.opacity = op;
        sp.visible = op > 0.015;
        if (morphChanged) {
          sp.scale.x = sp.userData.origScaleX ?? sp.scale.x;
          if (sp.userData.origScaleX === undefined) sp.userData.origScaleX = sp.scale.x;
          sp.scale.x = sp.userData.origScaleX / Math.max(axialScale, 0.05);
        }
        if (morphChanged || (isFlow && sp.userData.isYearTick)) {
          sp.position.x = shiftedX + (sp.userData.baseOffset || 0) / Math.max(axialScale, 0.1);
        }
      }
    }

    // Return pins are already transformed directly into world space by updateReturnPinTransforms!
    returnPinsGroup.position.set(0, 0, 0);
    if (returnPinsGroup.visible) {
      updateReturnPinTransforms(axialScale, flowOffsetBase, focusXBase);
    }

    state.lastAppliedMorph = morph;
    state.lastAppliedFocusXBase = focusXBase;

    const isPhoton = state.visualMode === "photon";
    const noiseVal = state.motionNoise ? 1.0 : 0.0;
    const farColObj = getActiveFarColor();
    const rxColObj = getActiveRxColor();

    // Update GPU-illuminated zodiac constellation uniforms + smooth armillary sky roll (cylinder only).
    const helixPeakAll = Math.sin(clamp(morph, 0, 1) * Math.PI);
    const rollMask = (1.0 - smoothstepLocal(0.68, 0.92, morph)) * (1.0 - smoothstepLocal(0.05, 0.45, tF));
    const effRoll = state.skyRollRad * rollMask;
    celestialRollGroup.rotation.x = effRoll;
    if (Math.abs(effRoll) > 1e-5) {
      const cr = Math.cos(-effRoll);
      const sr = Math.sin(-effRoll);
      _localCamPos.set(
        camera.position.x,
        camera.position.y * cr - camera.position.z * sr,
        camera.position.y * sr + camera.position.z * cr
      );
    } else {
      _localCamPos.copy(camera.position);
    }

    if (state.zodiacArtMesh && state.zodiacArtUniforms) {
      state.zodiacArtUniforms.uTime.value = state.animTimeSec;
      state.zodiacArtUniforms.uMotionNoise.value = noiseVal;
      state.zodiacArtUniforms.uHelixFactor.value = helixPeakAll * (1.0 - tF);
      state.zodiacArtUniforms.uConstellationMotion.value = state.skySpin ? 1.0 : 0.22;
      const uArr = state.zodiacArtUniforms.uSignEnergy.value;
      for (let si = 0; si < 12; si++) {
        uArr[si] = state.signEnergies[si];
      }
    }

    photonGroup.visible = isPhoton;
    photonTrackBeads.visible = isPhoton && trailOpacity > 0.01 && state.photonBeadCount > 0;
    dustGroup.visible = !isPhoton;

    if (isPhoton) {
      const planeFade = (1.0 - smoothstepLocal(0.58, 0.90, morph)) * (1.0 - smoothstepLocal(0.15, 0.72, tF));
      const waveFade = smoothstepLocal(0.62, 0.92, morph) * (1.0 - smoothstepLocal(0.05, 0.35, tF));
      const helixPeak = Math.sin(clamp(morph, 0, 1) * Math.PI);

      photonVortexPoints.visible = planeFade > 0.01;
      photonVortexUniforms.uFocusX.value = nowX;
      photonVortexUniforms.uMorph.value = morph;
      photonVortexUniforms.uTime.value = state.animTimeSec;
      photonVortexUniforms.uMotionNoise.value = noiseVal;
      photonVortexUniforms.uPlaneOpacity.value = planeFade * (0.86 + helixPeak * 0.14);

      const ringFade = Math.max(planeFade, tF * 0.85);
      photonRingGlowMesh.position.set(nowX, 0, nowZ);
      photonRingGlowMesh.rotation.y = Math.PI * 0.5 + nowRotY;
      photonRingGlowMesh.scale.setScalar(nowScale);
      photonRingGlowMesh.visible = ringFade > 0.01;
      photonRingUniforms.uOpacity.value = ringFade * (0.76 + helixPeak * 0.16);

      photonBeamMesh.position.set(nowX, 0, nowZ);
      photonBeamMesh.rotation.y = Math.atan2(camera.position.x - nowX, camera.position.z - nowZ);
      photonBeamUniforms.uTime.value = state.animTimeSec;
      photonBeamUniforms.uMotionNoise.value = noiseVal;
      const centerClearMask = 1.0 - smoothstepLocal(0.06, 0.36, morph) + smoothstepLocal(0.72, 0.96, morph) * 0.62;
      photonBeamUniforms.uCenterMask.value = clamp(centerClearMask * (1.0 - tF * 0.55), 0.0, 1.0);
      photonBeamUniforms.uIntensity.value = (0.44 + helixPeak * 0.50 + waveFade * 0.06) * (1.0 - tF * 0.25);

      photonTrackBeads.visible = trailOpacity > 0.01 && state.photonBeadCount > 0;
      photonBeadUniforms.uAxialScale.value = axialScale;
      photonBeadUniforms.uFlowOffsetBase.value = flowOffsetBase;
      photonBeadUniforms.uFlowMode.value = isFlow ? 1.0 : 0.0;
      photonBeadUniforms.uTorusFactor.value = tF;
      photonBeadUniforms.uTorusAngleOffset.value = torusAngleOffset;
      photonBeadUniforms.uFlowFadeStart.value = state.flowFadeStart;
      photonBeadUniforms.uFlowFadeEnd.value = state.flowFadeEnd;
      photonBeadUniforms.uExtrudeMode.value = state.extrudeTrail ? 1.0 : 0.0;
      photonBeadUniforms.uFocusXBase.value = focusXBase;
      photonBeadUniforms.uStratifyAmp.value = state.showNestedRings ? computeEffectiveStratifyAmp(1.0, morph) : 0.0;
      photonBeadUniforms.uWheelFlatFactor.value = flatFactor;
      photonBeadUniforms.uTrailOpacity.value = trailOpacity;
      photonBeadUniforms.uShowRx.value = state.showRx ? 1.0 : 0.0;
      photonBeadUniforms.uTime.value = state.animTimeSec;
      photonBeadUniforms.uMotionNoise.value = noiseVal;
      photonBeadUniforms.uCamPos.value.copy(_localCamPos);
      photonBeadUniforms.uFarColor.value.copy(farColObj);
      photonBeadUniforms.uRxColor.value.copy(rxColObj);

      photonWaveBackdrop.visible = waveFade > 0.01;
      photonWaveUniforms.uTime.value = state.animTimeSec;
      photonWaveUniforms.uMotionNoise.value = noiseVal;
      photonWaveUniforms.uOpacity.value = waveFade * 0.22;
    }

    for (const [body, entry] of state.ribbonMap.entries()) {
      entry.uniforms.uAxialScale.value = axialScale;
      entry.uniforms.uFlowOffsetBase.value = flowOffsetBase;
      entry.uniforms.uFlowMode.value = isFlow ? 1.0 : 0.0;
      entry.uniforms.uTorusFactor.value = tF;
      entry.uniforms.uTorusAngleOffset.value = torusAngleOffset;
      entry.uniforms.uFlowFadeStart.value = state.flowFadeStart;
      entry.uniforms.uFlowFadeEnd.value = state.flowFadeEnd;
      entry.uniforms.uExtrudeMode.value = state.extrudeTrail ? 1.0 : 0.0;
      entry.uniforms.uFocusXBase.value = focusXBase;
      entry.uniforms.uStratifyScale.value = getBodyStratifyScale(body);
      entry.uniforms.uWheelFlatFactor.value = flatFactor;
      entry.uniforms.uTrailOpacity.value = trailOpacity;
      entry.uniforms.uShowRx.value = state.showRx ? 1.0 : 0.0;
      entry.uniforms.uCamPos.value.copy(_localCamPos);
      entry.uniforms.uFarColor.value.copy(farColObj);
      entry.uniforms.uRxColor.value.copy(rxColObj);
      entry.uniforms.uVisualMode.value = isPhoton ? 1.0 : 0.0;
      entry.uniforms.uTime.value = state.animTimeSec;
      entry.uniforms.uMotionNoise.value = noiseVal;
      entry.uniforms.uDimFactor.value =
        state.selectedBody && state.selectedBody !== body
          ? DIM_ALPHA_FACTOR
          : state.scope === "decade" && body === "Jupiter" && !state.selectedBody
            ? 0.56
            : 1.0;
      entry.uniforms.uWidthScale.value = state.width <= 480 || state.height <= 500 ? 0.62 : state.width < 600 ? 0.72 : 1.0;
      entry.uniforms.uWidthBoost.value = state.selectedBody === body ? 0.85 : 0.0;
      entry.uniforms.uSelectedBoost.value = state.selectedBody === body ? 1.0 : 0.0;
    }
  }

  function updateCamera() {
    const aspect = state.width / Math.max(1, state.height);
    const pose = computeCameraPose(
      state.currentMorph,
      state.currentOrbitAz,
      state.currentOrbitEl,
      state.currentZoom,
      state.currentFocusX,
      aspect
    );

    // Unified vertical inset compensation for desktop, portrait mobile, and landscape mobile.
    const topPx = clamp(state.insetTopPx, 0, state.height * 0.42);
    const botPx = clamp(state.insetBottomPx, 0, state.height * 0.45);
    const availH = Math.max(110, state.height - topPx - botPx);
    const isShortLandscape = state.height <= 500;
    const targetFrac = isShortLandscape ? 0.72 : 0.78;
    const insetDistMul = Math.max(1.0, (state.height * targetFrac) / availH);
    const finalDist = pose.distance * insetDistMul;

    const dirX = pose.direction.x;
    const dirY = pose.direction.y;
    const dirZ = pose.direction.z;
    const centerCssY = topPx + availH * 0.5;
    const normShiftY = (centerCssY - state.height * 0.5) / Math.max(state.height * 0.5, 1);
    const shiftWorldY = normShiftY * finalDist * Math.tan((pose.fovDeg * DEG2RAD) * 0.5);

    const tgtX = pose.target.x;
    const tgtY = pose.target.y + shiftWorldY;
    const tgtZ = pose.target.z;

    let camX = tgtX + dirX * finalDist;
    let camY = tgtY + dirY * finalDist;
    let camZ = tgtZ + dirZ * finalDist;
    let lookX = tgtX;
    let lookY = tgtY;
    let lookZ = tgtZ;
    let effFov = pose.fovDeg;

    // Smooth camera blend into elevated 100-year Lifetime Torus overview (zoomable & 360-orbitable).
    const tF = smoothstepLocal(0.0, 1.0, state.currentTorus);
    if (tF > 0.0005) {
      const torFov = 30.0;
      const torAz = 0.26 + state.currentOrbitAz;
      const torEl = clamp(0.56 + state.currentOrbitEl, -1.42, 1.42);
      const tanV = Math.tan((torFov * DEG2RAD) * 0.5);
      const tanH = tanV * aspect;
      const torBoundR = TORUS_MAJOR_R + TORUS_MINOR_R + 0.95;
      const torDistV = (torBoundR * (aspect < 0.75 ? 1.38 : 1.18)) / Math.max(tanV, 1e-4);
      const torDistH = (torBoundR * (aspect < 0.75 ? 1.12 : 1.16)) / Math.max(tanH, 1e-4);
      const torFitDist = Math.max(torDistV, torDistH) * insetDistMul;
      const torDist = torFitDist / clamp(state.currentZoom, 0.26, 3.4);
      const torShiftY = normShiftY * torDist * tanV;
      const cosE = Math.cos(torEl);
      const tx = cosE * Math.sin(torAz) * torDist;
      const ty = Math.sin(torEl) * torDist + torShiftY;
      const tz = cosE * Math.cos(torAz) * torDist;
      camX = camX + (tx - camX) * tF;
      camY = camY + (ty - camY) * tF;
      camZ = camZ + (tz - camZ) * tF;
      lookX = lookX * (1.0 - tF);
      lookY = lookY + (torShiftY - lookY) * tF;
      lookZ = lookZ * (1.0 - tF);
      effFov = effFov + (torFov - effFov) * tF;
    }

    // Camera-space adaptive Flow fade: zooming out automatically reveals the ENTIRE 100y straight Helix!
    const effDist = Math.hypot(camX - lookX, camY - lookY, camZ - lookZ);
    const visHalfW = effDist * Math.tan((effFov * DEG2RAD) * 0.5) * aspect;
    if (state.currentZoom < 0.88) {
      const zoomOutBoost = 1.0 + (0.88 - state.currentZoom) * 3.8;
      state.flowFadeStart = Math.max(6.0, visHalfW * 0.88 * zoomOutBoost);
      state.flowFadeEnd = state.flowFadeStart + Math.max(2.2, visHalfW * 0.26);
    } else {
      state.flowFadeStart = Math.max(5.4, visHalfW * 0.78);
      state.flowFadeEnd = Math.max(7.4, visHalfW * 1.06);
    }

    camera.position.set(camX, camY, camZ);
    camera.up.set(pose.up.x, pose.up.y, pose.up.z);
    camera.lookAt(lookX, lookY, lookZ);
    if (Math.abs(effFov - state.lastCamFov) > 1e-4 || Math.abs(aspect - state.lastCamAspect) > 1e-4) {
      camera.fov = effFov;
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      state.lastCamFov = effFov;
      state.lastCamAspect = aspect;
    }
    state.lastPose = pose;
  }

  function tick(now) {
    state.rafId = null;
    state.activeRafCount = Math.max(0, state.activeRafCount - 1);
    if (state.suspended || state.contextLost) return;

    state.inTick = true;
    let anyMoved = false;
    let ambientAnimating = false;
    try {
      const t0 = performance.now();
      const rawGapMs = state.lastRafNow > 0 ? now - state.lastRafNow : 16.6;
      const dtSec = state.lastRafNow > 0 ? Math.min(rawGapMs / 1000, 0.1) : 0;
      state.lastRafNow = now;

      // Adaptive thermal / mobile GPU frame-time governor (keeps iOS & Android silky).
      if (rawGapMs > 4 && rawGapMs < 250 && (state.isPlaying || isAmbientAnimating())) {
        state.emaFrameMs = state.emaFrameMs * 0.9 + rawGapMs * 0.1;
        if (state.emaFrameMs > 24 && state.qualityTier > 0) {
          state.slowFrameStreak += 1;
          if (state.slowFrameStreak >= 20) {
            state.qualityTier -= 1;
            state.slowFrameStreak = 0;
            applyQualityBudget();
          }
        } else {
          state.slowFrameStreak = 0;
        }
      }

      ambientAnimating = isAmbientAnimating();
      if (ambientAnimating || state.isPlaying) {
        state.animTimeSec += dtSec;
      }
      // Subtle living armillary roll of the celestial cylinder + constellations while playing (0 distortion).
      if (state.skySpin && state.isPlaying) {
        const rollSpeed = 0.045 * state.playDirection * Math.min(state.playSpeed, 2.5);
        state.skyRollRad += dtSec * rollSpeed;
      } else if (!state.skySpin && Math.abs(state.skyRollRad) > 0.0005) {
        // Gently ease back to upright horizon when Constellation Motion is toggled off.
        const wrapped = ((state.skyRollRad + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
        state.skyRollRad = wrapped * Math.exp(-dtSec * 4.0);
        if (Math.abs(state.skyRollRad) < 0.001) state.skyRollRad = 0;
      }

      // Smoothly illuminate the 12 zodiac constellations occupied by active planets!
      const energyAlpha = 1.0 - Math.exp(-Math.max(dtSec, 0.016) * 4.5);
      const signTarget = _signTargetScratch;
      signTarget.fill(0);
      for (let i = 0; i < MAX_BEAD_POOL; i++) {
        const slot = beadPool[i];
        if (!slot.active) continue;
        const lon = slot.mesh.userData?.lonDeg;
        if (typeof lon === "number" && Number.isFinite(lon)) {
          const norm = mod360(lon);
          const si = Math.floor(norm / 30) % 12;
          const boost = state.selectedBody === slot.body ? 1.0 : 0.88;
          if (boost > signTarget[si]) signTarget[si] = boost;
          // Soft cusp anticipation within 3.5 deg of sign border.
          const inSignDeg = norm - si * 30;
          if (inSignDeg < 3.5) {
            const prevSi = (si + 11) % 12;
            const cuspGlow = 0.35 * (1.0 - inSignDeg / 3.5);
            if (cuspGlow > signTarget[prevSi]) signTarget[prevSi] = cuspGlow;
          } else if (inSignDeg > 26.5) {
            const nextSi = (si + 1) % 12;
            const cuspGlow = 0.35 * (1.0 - (30 - inSignDeg) / 3.5);
            if (cuspGlow > signTarget[nextSi]) signTarget[nextSi] = cuspGlow;
          }
        }
      }
      for (let si = 0; si < 12; si++) {
        state.signEnergies[si] += (signTarget[si] - state.signEnergies[si]) * energyAlpha;
      }

      const damp = 0.16;
      const stepToward = (curr, target, eps = 0.0008) => {
        const diff = target - curr;
        if (Math.abs(diff) <= eps) return { val: target, moved: false };
        return { val: curr + diff * damp, moved: true };
      };

      const mStep = stepToward(state.currentMorph, state.targetMorph, 0.0008);
      const tStep = stepToward(state.currentTorus, state.targetTorus, 0.0008);
      const azStep = stepToward(state.currentOrbitAz, state.targetOrbitAz, 0.0008);
      const elStep = stepToward(state.currentOrbitEl, state.targetOrbitEl, 0.0008);
      const zStep = stepToward(state.currentZoom, state.targetZoom, 0.001);
      const fxStep = stepToward(state.currentFocusX, state.targetFocusX, 0.002);

      anyMoved = mStep.moved || tStep.moved || azStep.moved || elStep.moved || zStep.moved || fxStep.moved;
      state.currentMorph = mStep.val;
      state.currentTorus = tStep.val;
      state.currentOrbitAz = azStep.val;
      state.currentOrbitEl = elStep.val;
      state.currentZoom = zStep.val;
      state.currentFocusX = fxStep.val;

      if (state.isPlaying && typeof callbacks.onPlayTick === "function") {
        callbacks.onPlayTick(now);
      }

      if (state.needsWheelUpdate) {
        rebuildWheel();
      }
      if (anyMoved || state.needsBeadsUpdate || state.needsChordsUpdate) {
        updateBeadsAndChordsInPlace();
      }

      updateCamera();
      applyMorphTransforms();

      renderer.render(scene, camera);
      state.lastFrameMs = performance.now() - t0;
      state.frameCount += 1;
      state.needsRender = false;

      if (typeof callbacks.onFrame === "function") {
        celestialRollGroup.updateMatrixWorld(true);
        const needMobAxes = state.width < 600 && state.currentMorph >= 0.72;
        wheelGroup.getWorldPosition(_tmpVecA);
        const centerProj = projectWorldPointToCss(_tmpVecA.x, _tmpVecA.y, _tmpVecA.z);
        const topRimProj = projectWorldPointToCss(_tmpVecA.x, _tmpVecA.y + CYLINDER_RADIUS, _tmpVecA.z);
        const wheelScreenR = Math.hypot(topRimProj.x - centerProj.x, topRimProj.y - centerProj.y);
        const refDist = Math.max(camera.position.distanceTo(_tmpVecA), 2.5);

        activeLabelSnapshots.length = 0;
        if (state.showPlanetLabels) {
          for (let i = 0; i < MAX_BEAD_POOL; i++) {
            const slot = beadPool[i];
            if (!slot.active) continue;
            slot.mesh.getWorldPosition(_tmpVecB);
            const proj = projectWorldPointToCss(_tmpVecB.x, _tmpVecB.y, _tmpVecB.z);
            const camDist = camera.position.distanceTo(_tmpVecB);
            const yzLen = Math.hypot(_tmpVecB.y, _tmpVecB.z) || 1;
            const radY = _tmpVecB.y / yzLen;
            const radZ = _tmpVecB.z / yzLen;
            const vx = camera.position.x - _tmpVecB.x;
            const vy = camera.position.y - _tmpVecB.y;
            const vz = camera.position.z - _tmpVecB.z;
            const vLen = Math.hypot(vx, vy, vz) || 1;
            const facing = (radY * vy + radZ * vz) / vLen;
            const depthT = smoothstepLocal(-0.75, 0.75, facing);
            const flatFactor = computeWheelFlatFactor(state.currentMorph);
            const snap = labelSnapshotPool[activeLabelSnapshots.length];
            snap.body = slot.body;
            snap.x = proj.x;
            snap.y = proj.y;
            snap.ndcZ = proj.z;
            snap.perspScale = refDist / Math.max(camDist, 1.5);
            snap.depthFactor = depthT * (1.0 - flatFactor) + flatFactor;
            snap.color = slot.labelColor || "#eef3fa";
            snap.isSelected = state.selectedBody === slot.body;
            snap.isDimmed = Boolean(state.selectedBody && state.selectedBody !== slot.body);
            snap.isRx = Boolean(slot.isRx && state.showRx);
            activeLabelSnapshots.push(snap);
          }
        }

        activeDirectionSnapshots.length = 0;
        if (state.showDirections && state.cardinalAnchors.length > 0 && state.currentMorph < 0.84) {
          for (let i = 0; i < state.cardinalAnchors.length && i < directionSnapshotPool.length; i++) {
            const ca = state.cardinalAnchors[i];
            const anchorLocal = projectToCylinder(ca.lonDeg, 0, state.anchorLonDeg, 0, 0.16);
            const labelLocal = projectToCylinder(ca.lonDeg, 0, state.anchorLonDeg, 0, 0.54);
            _tmpVecB.set(0, anchorLocal.y, anchorLocal.z).applyMatrix4(wheelGroup.matrixWorld);
            const aProj = projectWorldPointToCss(_tmpVecB.x, _tmpVecB.y, _tmpVecB.z);
            _tmpVecB.set(0, labelLocal.y, labelLocal.z).applyMatrix4(wheelGroup.matrixWorld);
            const lProj = projectWorldPointToCss(_tmpVecB.x, _tmpVecB.y, _tmpVecB.z);
            const dSnap = directionSnapshotPool[activeDirectionSnapshots.length];
            dSnap.label = ca.label;
            dSnap.x = lProj.x;
            dSnap.y = lProj.y;
            dSnap.ndcZ = lProj.z;
            dSnap.anchorX = aProj.x;
            dSnap.anchorY = aProj.y;
            dSnap.color = ca.color;
            dSnap.opacity = ca.opacity;
            activeDirectionSnapshots.push(dSnap);
          }
        }

        callbacks.onFrame({
          now,
          morph: state.currentMorph,
          width: state.width,
          height: state.height,
          topY: needMobAxes ? projectWorldPointToCss(state.currentFocusX, CYLINDER_RADIUS, 0).y : 0,
          midY: needMobAxes ? projectWorldPointToCss(state.currentFocusX, 0, CYLINDER_RADIUS).y : 0,
          botY: needMobAxes ? projectWorldPointToCss(state.currentFocusX, -CYLINDER_RADIUS, 0).y : 0,
          axisMeta: state.axisMeta,
          labelItems: activeLabelSnapshots,
          directions: activeDirectionSnapshots,
          centerX: centerProj.x,
          centerY: centerProj.y,
          wheelScreenR,
          insetTopPx: state.insetTopPx,
          insetBottomPx: state.insetBottomPx,
        });
      }
    } finally {
      state.inTick = false;
    }

    if (
      !state.suspended &&
      !state.contextLost &&
      state.rafId === null &&
      (anyMoved || state.isPlaying || ambientAnimating || state.audioActive || state.needsRender)
    ) {
      state.activeRafCount += 1;
      state.rafScheduledCount += 1;
      state.rafId = requestAnimationFrame(tick);
    }
  }

  function setChartData({
    natalChart,
    jdStart,
    jdEnd,
    focusJdUtc,
    scope,
    nodeMode,
    sampledTracks,
    returns,
    visibleBodies,
    selectedBody,
    activeAspects,
  }) {
    const chartChanged = natalChart !== state.natalChart || nodeMode !== state.nodeMode;
    const nextVisible = new Set(visibleBodies || []);
    const tracksChanged = sampledTracks !== state.sampledTracks || !setsEqual(nextVisible, state.visibleBodies);
    const returnsChanged = returns !== state.returns || scope !== state.scope;

    state.natalChart = natalChart;
    state.axisMeta = getVerticalAxisMeta(natalChart);
    state.anchorLonDeg = getAnchorLonDeg(natalChart);
    state.jdStart = jdStart;
    state.jdEnd = jdEnd;
    state.focusJdUtc = focusJdUtc;
    state.scope = scope;
    state.nodeMode = nodeMode;
    state.sampledTracks = sampledTracks;
    state.returns = returns || [];
    state.visibleBodies = nextVisible;
    state.selectedBody = selectedBody || null;
    state.activeAspects = activeAspects || [];

    if (chartChanged || returnsChanged) {
      rebuildAxisRails();
      rebuildWheel();
      rebuildNatalReferences();
    }
    if (tracksChanged || chartChanged) {
      rebuildRibbons();
      rebuildReturnPins();
    }
    state.needsBeadsUpdate = true;
    state.needsChordsUpdate = true;
    scheduleRender();
  }

  function setFocusState({ focusJdUtc, activeAspects, selectedBody }) {
    if (focusJdUtc !== undefined) state.focusJdUtc = focusJdUtc;
    if (activeAspects !== undefined) state.activeAspects = activeAspects;
    if (selectedBody !== undefined && selectedBody !== state.selectedBody) {
      state.selectedBody = selectedBody;
      rebuildNatalReferences();
      rebuildReturnPins();
      rebuildRibbons();
    }
    state.needsBeadsUpdate = true;
    state.needsChordsUpdate = true;
    scheduleRender();
  }

  function setDisplayOptions({
    showNestedRings,
    showRx,
    chordMode,
    visibleBodies,
    extrudeTrail,
    timeFrame,
    playDirection,
    playSpeed,
    showZodiacArt,
    skySpin,
    showPlanetLabels,
    showDirections,
  }) {
    if (showNestedRings !== undefined) state.showNestedRings = Boolean(showNestedRings);
    if (showRx !== undefined) state.showRx = Boolean(showRx);
    if (chordMode !== undefined) state.chordMode = chordMode;
    if (extrudeTrail !== undefined) {
      state.extrudeTrail = Boolean(extrudeTrail);
      state.lastAppliedMorph = -1;
      state.lastPinAxialScale = -1;
    }
    if (timeFrame === "flow" || timeFrame === "static") {
      state.timeFrame = timeFrame;
      state.lastAppliedMorph = -1;
    }
    if (playDirection !== undefined) {
      state.playDirection = playDirection < 0 ? -1 : 1;
    }
    if (playSpeed !== undefined && Number.isFinite(playSpeed) && playSpeed > 0) {
      state.playSpeed = clamp(playSpeed, 0.1, 8);
    }
    if (showZodiacArt !== undefined) {
      state.showZodiacArt = Boolean(showZodiacArt);
      state.lastAppliedMorph = -1;
    }
    if (skySpin !== undefined) {
      state.skySpin = Boolean(skySpin);
    }
    if (showPlanetLabels !== undefined) {
      state.showPlanetLabels = Boolean(showPlanetLabels);
    }
    if (showDirections !== undefined) {
      state.showDirections = Boolean(showDirections);
      state.lastAppliedMorph = -1;
    }
    if (visibleBodies !== undefined) {
      state.visibleBodies = new Set(visibleBodies);
      rebuildRibbons();
      rebuildReturnPins();
    }
    state.needsBeadsUpdate = true;
    state.needsChordsUpdate = true;
    scheduleRender();
  }

  function setVisualOptions({ visualMode, signalTint, motionNoise }) {
    let themeChanged = false;
    if (visualMode === "photon" || visualMode === "archival") {
      if (visualMode !== state.visualMode) {
        state.visualMode = visualMode;
        themeChanged = true;
      }
    }
    if (signalTint === "tinted" || signalTint === "mono") {
      if (signalTint !== state.signalTint) {
        state.signalTint = signalTint;
        themeChanged = true;
      }
    }
    if (motionNoise !== undefined) {
      state.motionNoise = Boolean(motionNoise);
    }
    if (themeChanged) {
      rebuildAxisRails();
      rebuildWheel();
      rebuildNatalReferences();
      rebuildRibbons();
      rebuildReturnPins();
      state.needsBeadsUpdate = true;
      state.needsChordsUpdate = true;
    }
    if (!state.motionNoise) {
      state.lastRafNow = 0;
    }
    scheduleRender();
  }

  function setMorph(morph, immediate = false) {
    const next = clamp(morph, 0, 1);
    state.targetMorph = next;
    // Smoothly re-center orbit when user hits a preset anchor.
    if (next === 0 || next === 1) {
      state.targetOrbitAz = 0;
      state.targetOrbitEl = 0;
    }
    if (immediate) {
      state.currentMorph = next;
      state.currentOrbitAz = state.targetOrbitAz;
      state.currentOrbitEl = state.targetOrbitEl;
      state.needsBeadsUpdate = true;
      state.needsChordsUpdate = true;
    }
    scheduleRender();
  }

  function nudgeOrbit(dAz, dEl) {
    // Dragging straight from Wheel immediately eases slightly into 3D helix.
    if (state.targetMorph < 0.08 && Math.hypot(dAz, dEl) > 0.002) {
      state.targetMorph = Math.min(1, state.targetMorph + Math.min(0.45, Math.hypot(dAz, dEl) * 0.65));
    }
    // Allow full seamless 360-degree azimuth orbiting + steep polar elevation so labels stay aligned at any angle.
    state.targetOrbitAz += dAz;
    state.targetOrbitEl = clamp(state.targetOrbitEl + dEl, -1.48, 1.48);
    scheduleRender();
  }

  function setTorus(enabled, immediate = false) {
    const next = enabled ? 1.0 : 0.0;
    state.targetTorus = next;
    if (next > 0.5) {
      state.targetOrbitAz = 0;
      state.targetOrbitEl = 0;
    }
    if (immediate) {
      state.currentTorus = next;
      state.needsBeadsUpdate = true;
      state.needsChordsUpdate = true;
    }
    state.lastAppliedMorph = -1;
    state.lastPinAxialScale = -1;
    scheduleRender();
  }

  function setZoom(zoomFactor, immediate = false) {
    state.targetZoom = clamp(zoomFactor, 0.26, 3.4);
    if (immediate) state.currentZoom = state.targetZoom;
    scheduleRender();
  }

  function setFocusX(xWorld, immediate = false) {
    const half = CYLINDER_LENGTH * 0.5;
    state.targetFocusX = clamp(xWorld, -half, half);
    if (immediate) state.currentFocusX = state.targetFocusX;
    scheduleRender();
  }

  function panFocusX(dxWorld) {
    const half = CYLINDER_LENGTH * 0.5;
    state.targetFocusX = clamp(state.targetFocusX + dxWorld, -half, half);
    scheduleRender();
  }

  function resetView() {
    state.targetOrbitAz = 0;
    state.targetOrbitEl = 0;
    state.targetZoom = 1;
    state.targetFocusX = 0;
    state.skyRollRad = 0;
    scheduleRender();
  }

  function setPlaying(playing) {
    state.isPlaying = Boolean(playing);
    if (state.isPlaying) {
      scheduleRender();
    } else if (!state.needsRender && !isAmbientAnimating() && !state.audioActive && state.rafId !== null) {
      cancelAnimationFrame(state.rafId);
      state.rafId = null;
      state.activeRafCount = Math.max(0, state.activeRafCount - 1);
    } else if (!state.suspended && (isAmbientAnimating() || state.audioActive)) {
      scheduleRender();
    }
  }

  function setAudioActive(active) {
    state.audioActive = Boolean(active);
    if (state.audioActive) {
      scheduleRender();
    } else if (!state.needsRender && !state.isPlaying && !isAmbientAnimating() && state.rafId !== null) {
      cancelAnimationFrame(state.rafId);
      state.rafId = null;
      state.activeRafCount = Math.max(0, state.activeRafCount - 1);
    }
  }

  function setSuspended(suspended) {
    state.suspended = Boolean(suspended);
    if (state.suspended) {
      state.lastRafNow = 0;
      if (state.rafId !== null) {
        cancelAnimationFrame(state.rafId);
        state.rafId = null;
        state.activeRafCount = Math.max(0, state.activeRafCount - 1);
      }
    } else {
      scheduleRender();
    }
  }

  function pickAtClientPoint(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;
    _tmpRayNdc.set(ndcX, ndcY);
    raycaster.setFromCamera(_tmpRayNdc, camera);

    const targets = [];
    for (let i = 0; i < MAX_BEAD_POOL; i++) {
      if (beadPool[i].active) targets.push(beadPool[i].mesh);
    }
    if (state.natalDiamondMesh) targets.push(state.natalDiamondMesh);
    if (state.returnPinMesh && returnPinsGroup.visible) targets.push(state.returnPinMesh);

    const chordHits = syncLazyChordHitMeshes();
    chordHitGroup.visible = true;
    chordHitGroup.updateMatrixWorld(true);
    for (let i = 0; i < chordHits.length; i++) targets.push(chordHits[i]);

    const hits = raycaster.intersectObjects(targets, false);
    chordHitGroup.visible = false;
    if (hits.length === 0) return null;

    const hit = hits[0];
    const ud = hit.object.userData || null;
    if (ud?.pickType === "natal_instanced" && Number.isInteger(hit.instanceId)) {
      return state.natalDiamondEntries[hit.instanceId] || null;
    }
    if (ud?.pickType === "return_pin_instanced" && Number.isInteger(hit.instanceId)) {
      const entry = state.returnPinEntries[hit.instanceId];
      return entry ? { pickType: "return_pin", ret: entry.ret } : null;
    }
    return ud;
  }

  function projectWorldPointToCss(x, y, z) {
    _tmpProj.set(x, y, z).project(camera);
    return {
      x: (_tmpProj.x * 0.5 + 0.5) * state.width,
      y: (-_tmpProj.y * 0.5 + 0.5) * state.height,
      z: _tmpProj.z,
    };
  }

  function getDebugState() {
    const ax = computeAxialScale(state.currentMorph);
    const samples = [
      projectWorldPointToCss(-CYLINDER_LENGTH * 0.5 * ax, CYLINDER_RADIUS, 0),
      projectWorldPointToCss(CYLINDER_LENGTH * 0.5 * ax, CYLINDER_RADIUS, 0),
      projectWorldPointToCss(-CYLINDER_LENGTH * 0.5 * ax, -CYLINDER_RADIUS, 0),
      projectWorldPointToCss(CYLINDER_LENGTH * 0.5 * ax, -CYLINDER_RADIUS, 0),
      projectWorldPointToCss(0, 0, CYLINDER_RADIUS),
      projectWorldPointToCss(0, 0, -CYLINDER_RADIUS),
    ];
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const s of samples) {
      if (s.x < minX) minX = s.x;
      if (s.x > maxX) maxX = s.x;
      if (s.y < minY) minY = s.y;
      if (s.y > maxY) maxY = s.y;
    }

    return {
      morph: state.currentMorph,
      targetMorph: state.targetMorph,
      torusFactor: state.currentTorus,
      axialScale: ax,
      zoom: state.currentZoom,
      cameraPos: { x: camera.position.x, y: camera.position.y, z: camera.position.z },
      fovDeg: camera.fov,
      drawCalls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      activeBodies: Array.from(state.ribbonMap.keys()),
      visualMode: state.visualMode,
      signalTint: state.signalTint,
      motionNoise: state.motionNoise,
      timeFrame: state.timeFrame,
      extrudeTrail: state.extrudeTrail,
      showZodiacArt: state.showZodiacArt,
      zodiacArtLoaded: Boolean(state.zodiacArtData),
      showPlanetLabels: state.showPlanetLabels,
      photonParticleCount: state.visualMode === "photon" ? photonVortexGeo.drawRange.count : 0,
      photonBeadCount: state.visualMode === "photon" ? state.photonBeadCount : 0,
      chordCount: state.activeAspects.length,
      returnPinCount: state.returns.length,
      isPlaying: state.isPlaying,
      audioActive: state.audioActive,
      activeRafCount: state.activeRafCount,
      rafScheduledCount: state.rafScheduledCount,
      animTimeSec: state.animTimeSec,
      lastFrameMs: state.lastFrameMs,
      emaFrameMs: state.emaFrameMs,
      avgFps: state.emaFrameMs > 0 ? +(1000 / state.emaFrameMs).toFixed(1) : 60,
      qualityTier: state.qualityTier,
      isMobile: state.isMobile,
      frameCount: state.frameCount,
      projectedBoundsCss: { minX, maxX, minY, maxY },
      axisMeta: state.axisMeta,
      viewportCss: { width: state.width, height: state.height },
      pixelRatio: state.pixelRatio,
    };
  }

  function dispose() {
    if (state.rafId !== null) {
      cancelAnimationFrame(state.rafId);
      state.rafId = null;
      state.activeRafCount = Math.max(0, state.activeRafCount - 1);
    }
    canvas.removeEventListener("webglcontextlost", onContextLost, false);
    canvas.removeEventListener("webglcontextrestored", onContextRestored, false);
    disposeGroup(dustGroup);
    disposeGroup(photonGroup);
    disposeGroup(railGroup);
    disposeGroup(torusGuideGroup);
    disposeGroup(natalRefGroup);
    disposeGroup(ribbonGroup);
    disposeGroup(returnPinsGroup, sharedGeoSet, sharedMatSet);
    disposeGroup(wheelGroup, sharedGeoSet, sharedMatSet);
    disposeGroup(chordGroup, sharedGeoSet, sharedMatSet);
    disposeGroup(chordHitGroup, sharedGeoSet, sharedMatSet);
    disposeGroup(beadGroup, sharedGeoSet, sharedMatSet);
    for (const g of sharedGeoSet) g.dispose();
    for (const m of sharedMatSet) m.dispose();
    for (const t of glowTexCache.values()) t.dispose();
    glowTexCache.clear();
    renderer.dispose();
  }

  function setViewportInsets({ topPx, bottomPx }) {
    if (Number.isFinite(topPx)) state.insetTopPx = topPx;
    if (Number.isFinite(bottomPx)) state.insetBottomPx = bottomPx;
    scheduleRender();
  }

  return {
    resize,
    setViewportInsets,
    setChartData,
    setFocusState,
    setDisplayOptions,
    setVisualOptions,
    setMorph,
    setTorus,
    nudgeOrbit,
    setZoom,
    setFocusX,
    getZoom: () => state.targetZoom,
    getMorph: () => state.targetMorph,
    panFocusX,
    resetView,
    setPlaying,
    setAudioActive,
    setSuspended,
    pickAtClientPoint,
    getDebugState,
    dispose,
  };
}
