/**
 * Map of the Heavens — Dynamic 3D Sculpted Crescent Moon, Ringed Saturn & Bright Planets
 * =======================================================================================
 * Exact port of `_add_crescent_moon_to_bm` and `_add_saturn_to_bm` from
 * `scripts/build_celestial_heavens_blend.py`:
 *   - Dynamic 3D sculpted Crescent Moon rotated each frame by `moonBrightLimbPaDiscDeg`
 *     and shaped by `phaseFrac`, plus subtle beveled dark-limb full lunar ring.
 *   - Dedicated `Planet_Knockouts` paper disc strictly ABOVE `stars` (`planet_knockouts` Z layer)
 *     guaranteeing ZERO stars pierce the Moon's dark limb or Saturn's ring gap!
 *   - Sculpted 3D ringed Saturn (faceted orb + 23 deg tilted elliptical beveled ring).
 *   - Crisp engraved 3D planet discs for bright naked-eye planets (`Mercury`, `Venus`,
 *     `Mars`, `Jupiter` when `visible && mag < 4.5`; omits Uranus/Neptune per B3 fix).
 *   - Tagged with `ENTITY_SLOTS.PLANET_IDS` for first-class multi-target isolation.
 *
 * Strictly isolated under `heavens/src/render/`.
 */

import * as THREE from "../../../vendor/three.module.js";
import { ENTITY_SLOTS, SHEET, uvToMeters } from "../contracts.js";
import { toFiniteNumberOrNull } from "../ephemeris/compass-engine.js";
import { normalizeSkyDetailMode } from "../layout/label-solver.js";
import { getCanonicalPlanetRgb } from "../data/celestial-tokens.js";
import { createFoilInkMaterial } from "./shaders/foil-ink.glsl.js";
import { createPaperKnockoutMaterial } from "./shaders/paper.glsl.js";

const ALLOWED_PLANETS = new Set([
  "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto",
]);
const OUTER_PLANETS = new Set(["Uranus", "Neptune", "Pluto"]);
const PLANET_CROWN_H = 0.000155;

function resolvePlanetColorRgb(name, presetState) {
  const bg = presetState?.paper?.baseRgb || [0.04, 0.05, 0.07];
  const bgLum = 0.2126 * bg[0] + 0.7152 * bg[1] + 0.0722 * bg[2];
  const isLightPaper = bgLum > 0.22;
  const src = getCanonicalPlanetRgb(name, isLightPaper);
  if (!src) return presetState?.ink?.primaryRgb || [0.9, 0.84, 0.68];
  // Blend 88% authentic canonical mineral planet pigment + 12% theme primary ink
  const ink = presetState?.ink?.primaryRgb || src;
  return [
    src[0] * 0.88 + ink[0] * 0.12,
    src[1] * 0.88 + ink[1] * 0.12,
    src[2] * 0.88 + ink[2] * 0.12,
  ];
}

/**
 * Animated counter-rotating Retrograde Phase-Ripple Aura Ring shader.
 * Renders a luminous ember-crimson / copper-rose pulsing double ring around any
 * planet currently in apparent retrograde motion (`uRetrograde > 0.05`).
 */
function createRetrogradeAuraMaterial(sharedUniforms, entityIdx) {
  return new THREE.ShaderMaterial({
    name: `Mat_Planet_RetrogradeAura_${entityIdx}`,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uHoloMode: sharedUniforms.uHoloMode,
      uFocusTex: sharedUniforms.uFocusTex,
      uFocusActive: sharedUniforms.uFocusActive,
      uDiscCenter: sharedUniforms.uDiscCenter,
      uDiscRadius: sharedUniforms.uDiscRadius,
      uLayerZ: { value: 0.0001 },
      uRetrograde: { value: 0.0 },
      uEntityIdx: { value: entityIdx },
      uClipR: { value: SHEET.starClipR },
    },
    vertexShader: /* glsl */ `
      uniform float uLayerZ;
      uniform vec2 uDiscCenter;
      uniform float uDiscRadius;
      varying vec2 vLocal;
      varying vec2 vDiscUV;
      void main() {
        vLocal = position.xy;
        vec3 localPos = vec3(position.xy, uLayerZ + 0.000015);
        vec4 wp = modelMatrix * vec4(localPos, 1.0);
        vDiscUV = (wp.xy - uDiscCenter) / uDiscRadius;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uTime;
      uniform float uHoloMode;
      uniform sampler2D uFocusTex;
      uniform float uFocusActive;
      uniform float uRetrograde;
      uniform float uEntityIdx;
      uniform float uClipR;
      varying vec2 vLocal;
      varying vec2 vDiscUV;
      void main() {
        if (uRetrograde < 0.02) discard;
        if (length(vDiscUV) > uClipR) discard;

        float r = length(vLocal);
        if (r > 1.0 || r < 0.34) discard;

        float ang = atan(vLocal.y, vLocal.x);
        // Subtle restrained single engraved ember arc for retrograde (no noisy multi-ring pulsing)
        float rotAng = ang + uTime * 0.55;
        float dash = 0.65 + 0.35 * sin(rotAng * 4.0);
        float d1 = (r - 0.62) / 0.075;
        float ring1 = exp(-(d1 * d1)) * dash;
        float d3 = (r - 0.50) / 0.24;
        float halo = exp(-(d3 * d3)) * 0.20;

        float focusW = 1.0;
        if (uFocusActive > 0.001) {
          float uIdx = (clamp(floor(uEntityIdx + 0.5), 0.0, 255.0) + 0.5) / 256.0;
          focusW = mix(1.0, texture2D(uFocusTex, vec2(uIdx, 0.5)).r, uFocusActive);
        }

        float focusScale = clamp(focusW, 0.0, 1.0);
        float focusDim = mix(focusScale * focusScale * 0.45, focusScale, step(0.5, focusScale));
        vec3 coreCol = mix(vec3(0.95, 0.34, 0.18), vec3(1.0, 0.40, 0.24), uHoloMode);
        vec3 col = coreCol * (ring1 * 0.92 + halo) * focusDim;
        float alpha = clamp((ring1 * 0.58 + halo * 0.32) * uRetrograde * focusDim, 0.0, 0.72);
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(max(col * max(1.0, focusW), vec3(0.0)), alpha);
      }
    `,
  });
}

/**
 * Build sculpted 3D Solar emblem (12-ray compass sun, shown in daytime Birth Chart mode).
 */
export function buildSunGeometry(orbRadius = 0.0022, crownH = PLANET_CROWN_H) {
  const positions = [];
  const nRays = 12;
  const outerR = orbRadius * 1.72;
  const innerR = orbRadius * 0.92;
  const apex = [0, 0, crownH * 1.15];
  for (let i = 0; i < nRays * 2; i++) {
    const a0 = (Math.PI * i) / nRays;
    const a1 = (Math.PI * (i + 1)) / nRays;
    const r0 = i % 2 === 0 ? outerR : innerR;
    const r1 = i % 2 === 0 ? innerR : outerR;
    pushTri(positions, [r0 * Math.cos(a0), r0 * Math.sin(a0), 0], [r1 * Math.cos(a1), r1 * Math.sin(a1), 0], apex);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

function pushTri(arr, a, b, c) {
  arr.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
}

function pushQuad(arr, a, b, c, d) {
  pushTri(arr, a, b, c);
  pushTri(arr, a, c, d);
}

/**
 * Add a closed 3D beveled polyline ring centered at (0, 0) into a triangle array.
 */
function addBeveledClosedRing(positions, pts, halfW, height) {
  const n = pts.length;
  if (n < 3) return;
  const hwTop = halfW * 0.78;
  const bL = [];
  const bR = [];
  const tL = [];
  const tR = [];

  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const prev = pts[(i - 1 + n) % n];
    const next = pts[(i + 1) % n];

    const t1x = p[0] - prev[0];
    const t1y = p[1] - prev[1];
    const l1 = Math.hypot(t1x, t1y) || 1;
    const n1x = -t1y / l1;
    const n1y = t1x / l1;

    const t2x = next[0] - p[0];
    const t2y = next[1] - p[1];
    const l2 = Math.hypot(t2x, t2y) || 1;
    const n2x = -t2y / l2;
    const n2y = t2x / l2;

    const mx = n1x + n2x;
    const my = n1y + n2y;
    const ml = Math.hypot(mx, my);
    let nx = n1x;
    let ny = n1y;
    let miter = 1.0;
    if (ml > 1e-5) {
      nx = mx / ml;
      ny = my / ml;
      const dot = Math.max(0.35, nx * n1x + ny * n1y);
      miter = Math.min(2.2, 1.0 / dot);
    }

    bL.push([p[0] + nx * halfW * miter, p[1] + ny * halfW * miter, 0]);
    bR.push([p[0] - nx * halfW * miter, p[1] - ny * halfW * miter, 0]);
    tL.push([p[0] + nx * hwTop * miter, p[1] + ny * hwTop * miter, height]);
    tR.push([p[0] - nx * hwTop * miter, p[1] - ny * hwTop * miter, height]);
  }

  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    // Top face (+Z)
    pushQuad(positions, tL[i], tR[i], tR[j], tL[j]);
    // Outer/inner bevel walls
    pushQuad(positions, bL[i], tL[i], tL[j], bL[j]);
    pushQuad(positions, bR[i], bR[j], tR[j], tR[i]);
  }
}

/**
 * Push a 3D beveled open stroke polyline with rounded end-caps into `positions`.
 * Gives copperplate astronomical glyphs genuine raking specular edges in 2D & 3D relief.
 */
function addBeveledOpenPolyline(positions, pts, halfW, height, bevelFrac = 0.42) {
  const n = pts.length;
  if (n < 2) return;
  const hwTop = halfW * (1.0 - bevelFrac);
  const bL = [];
  const bR = [];
  const tL = [];
  const tR = [];

  for (let i = 0; i < n; i++) {
    const p = pts[i];
    let nx = 0;
    let ny = 1;
    let miter = 1.0;

    if (i === 0) {
      const dx = pts[1][0] - p[0];
      const dy = pts[1][1] - p[1];
      const l = Math.hypot(dx, dy) || 1;
      nx = -dy / l;
      ny = dx / l;
    } else if (i === n - 1) {
      const dx = p[0] - pts[n - 2][0];
      const dy = p[1] - pts[n - 2][1];
      const l = Math.hypot(dx, dy) || 1;
      nx = -dy / l;
      ny = dx / l;
    } else {
      const prev = pts[i - 1];
      const next = pts[i + 1];
      const t1x = p[0] - prev[0];
      const t1y = p[1] - prev[1];
      const l1 = Math.hypot(t1x, t1y) || 1;
      const n1x = -t1y / l1;
      const n1y = t1x / l1;

      const t2x = next[0] - p[0];
      const t2y = next[1] - p[1];
      const l2 = Math.hypot(t2x, t2y) || 1;
      const n2x = -t2y / l2;
      const n2y = t2x / l2;

      const mx = n1x + n2x;
      const my = n1y + n2y;
      const ml = Math.hypot(mx, my);
      if (ml > 1e-5) {
        nx = mx / ml;
        ny = my / ml;
        const dot = Math.max(0.42, nx * n1x + ny * n1y);
        miter = Math.min(2.0, 1.0 / dot);
      } else {
        nx = n1x;
        ny = n1y;
      }
    }

    bL.push([p[0] + nx * halfW * miter, p[1] + ny * halfW * miter, 0]);
    bR.push([p[0] - nx * halfW * miter, p[1] - ny * halfW * miter, 0]);
    tL.push([p[0] + nx * hwTop * miter, p[1] + ny * hwTop * miter, height]);
    tR.push([p[0] - nx * hwTop * miter, p[1] - ny * hwTop * miter, height]);
  }

  for (let i = 0; i < n - 1; i++) {
    const j = i + 1;
    pushQuad(positions, tL[i], tR[i], tR[j], tL[j]);
    pushQuad(positions, bL[i], tL[i], tL[j], bL[j]);
    pushQuad(positions, bR[i], bR[j], tR[j], tR[i]);
  }

  // Rounded beveled end-caps so stroke terminals look like clean burin engravings
  const addCap = (p, dirX, dirY) => {
    const segs = 6;
    const baseAng = Math.atan2(dirY, dirX);
    for (let k = 0; k < segs; k++) {
      const a0 = baseAng - Math.PI * 0.5 + (Math.PI * k) / segs;
      const a1 = baseAng - Math.PI * 0.5 + (Math.PI * (k + 1)) / segs;
      const c0 = Math.cos(a0), s0 = Math.sin(a0);
      const c1 = Math.cos(a1), s1 = Math.sin(a1);
      const b0 = [p[0] + c0 * halfW, p[1] + s0 * halfW, 0];
      const b1 = [p[0] + c1 * halfW, p[1] + s1 * halfW, 0];
      const t0 = [p[0] + c0 * hwTop, p[1] + s0 * hwTop, height];
      const t1 = [p[0] + c1 * hwTop, p[1] + s1 * hwTop, height];
      const center = [p[0], p[1], height];
      pushTri(positions, center, t0, t1);
      pushQuad(positions, b0, b1, t1, t0);
    }
  };

  const sDx = pts[0][0] - pts[1][0];
  const sDy = pts[0][1] - pts[1][1];
  const sLen = Math.hypot(sDx, sDy) || 1;
  addCap(pts[0], sDx / sLen, sDy / sLen);

  const eDx = pts[n - 1][0] - pts[n - 2][0];
  const eDy = pts[n - 1][1] - pts[n - 2][1];
  const eLen = Math.hypot(eDx, eDy) || 1;
  addCap(pts[n - 1], eDx / eLen, eDy / eLen);
}

/**
 * Push a tiny raised beveled engraving dot centered at (cx, cy).
 */
function addBeveledDot(positions, cx, cy, radius, height, nSeg = 12) {
  const apex = [cx, cy, height];
  const topR = radius * 0.68;
  for (let i = 0; i < nSeg; i++) {
    const a0 = (2 * Math.PI * i) / nSeg;
    const a1 = (2 * Math.PI * ((i + 1) % nSeg)) / nSeg;
    const b0 = [cx + radius * Math.cos(a0), cy + radius * Math.sin(a0), 0];
    const b1 = [cx + radius * Math.cos(a1), cy + radius * Math.sin(a1), 0];
    const t0 = [cx + topR * Math.cos(a0), cy + topR * Math.sin(a0), height * 0.88];
    const t1 = [cx + topR * Math.cos(a1), cy + topR * Math.sin(a1), height * 0.88];
    pushQuad(positions, b0, b1, t1, t0);
    pushTri(positions, t0, t1, apex);
  }
}

function sampleCubicBezier(p0, p1, p2, p3, steps = 14) {
  const out = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    const x = mt * mt * mt * p0[0] + 3 * mt * mt * t * p1[0] + 3 * mt * t * t * p2[0] + t * t * t * p3[0];
    const y = mt * mt * mt * p0[1] + 3 * mt * mt * t * p1[1] + 3 * mt * t * t * p2[1] + t * t * t * p3[1];
    out.push([x, y]);
  }
  return out;
}

/**
 * Build crisp 3D engraved astronomical planet glyph geometry (`Mercury`..`Pluto`)
 * using the exact 24x24 geometric proportions of `esoteric-glyphs.js` (`BODY_PATHS_24`)
 * so every planet on the 3D sky map matches the Planets & Symbols, Sky Ephemeris,
 * and Natal Chart legends 1:1!
 */
export function buildPlanetGlyphGeometry(name, radiusM = 0.0033, crownH = PLANET_CROWN_H) {
  const positions = [];
  const s = radiusM / 8.2; // maps SVG 24x24 (center 12,12, ~±8.2 span) cleanly to ±radiusM
  const mapPt = (sx, sy) => [(sx - 12.0) * s, (12.0 - sy) * s];
  const mapPts = (arr) => arr.map(([x, y]) => mapPt(x, y));
  const halfW = Math.max(0.00021, radiusM * 0.082);

  const addCircle = (cx, cy, rSvg, segs = 32, hw = halfW) => {
    const ring = [];
    for (let i = 0; i < segs; i++) {
      const a = (2 * Math.PI * i) / segs;
      ring.push(mapPt(cx + rSvg * Math.cos(a), cy + rSvg * Math.sin(a)));
    }
    addBeveledClosedRing(positions, ring, hw, crownH);
  };

  const addLine = (x0, y0, x1, y1, hw = halfW) => {
    addBeveledOpenPolyline(positions, [mapPt(x0, y0), mapPt(x1, y1)], hw, crownH);
  };

  const addPoly = (svgPts, hw = halfW) => {
    addBeveledOpenPolyline(positions, mapPts(svgPts), hw, crownH);
  };

  const addDot = (cx, cy, rSvg = 0.85) => {
    const [x, y] = mapPt(cx, cy);
    addBeveledDot(positions, x, y, rSvg * s, crownH);
  };

  if (name === "Mercury") {
    const horns = [
      ...sampleCubicBezier([8.3, 4.2], [8.5, 6.8], [10.1, 7.6], [12.0, 7.6], 10),
      ...sampleCubicBezier([12.0, 7.6], [13.9, 7.6], [15.5, 6.8], [15.7, 4.2], 10).slice(1),
    ];
    addPoly(horns);
    addCircle(12.0, 11.4, 3.75, 32);
    addLine(12.0, 15.15, 12.0, 20.6);
    addLine(8.6, 18.0, 15.4, 18.0);
    addDot(12.0, 11.4, 0.8);
  } else if (name === "Venus") {
    addCircle(12.0, 9.2, 4.4, 32);
    addLine(12.0, 13.6, 12.0, 20.6);
    addLine(8.3, 17.3, 15.7, 17.3);
    addDot(12.0, 9.2, 0.8);
  } else if (name === "Mars") {
    addCircle(9.8, 14.2, 4.5, 32);
    addLine(13.0, 11.0, 19.1, 4.9);
    addPoly([[14.4, 4.9], [19.1, 4.9], [19.1, 9.6]]);
    addDot(9.8, 14.2, 0.8);
  } else if (name === "Jupiter") {
    const hook = [
      ...sampleCubicBezier([6.4, 7.6], [7.4, 5.2], [10.7, 4.8], [11.7, 7.1], 10),
      ...sampleCubicBezier([11.7, 7.1], [12.5, 9.0], [11.0, 11.6], [7.0, 14.3], 10).slice(1),
    ];
    addPoly(hook);
    addLine(7.0, 14.3, 18.4, 14.3);
    addLine(14.9, 5.0, 14.9, 20.0);
    addLine(13.5, 20.0, 16.3, 20.0, halfW * 0.86);
  } else if (name === "Saturn") {
    addLine(8.4, 4.4, 8.4, 17.8);
    addLine(5.6, 7.2, 11.6, 7.2);
    const sickle = [
      ...sampleCubicBezier([8.4, 12.2], [10.4, 9.5], [14.6, 9.3], [15.5, 12.0], 10),
      ...sampleCubicBezier([15.5, 12.0], [16.3, 14.3], [13.7, 16.7], [14.6, 18.6], 10).slice(1),
      ...sampleCubicBezier([14.6, 18.6], [15.2, 19.8], [17.2, 20.0], [18.5, 18.6], 8).slice(1),
    ];
    addPoly(sickle);
    addDot(18.6, 18.4, 0.85);
  } else if (name === "Uranus") {
    addLine(12.0, 5.2, 12.0, 14.4);
    addLine(6.4, 9.8, 17.6, 9.8);
    addLine(6.4, 5.4, 6.4, 14.2);
    addLine(17.6, 5.4, 17.6, 14.2);
    addCircle(12.0, 17.4, 3.0, 28);
    addDot(12.0, 17.4, 0.85);
  } else if (name === "Neptune") {
    addLine(12.0, 4.4, 12.0, 20.4);
    addPoly([[10.2, 6.3], [12.0, 4.2], [13.8, 6.3]], halfW * 0.92);
    const bowl = [
      ...sampleCubicBezier([6.2, 6.6], [6.2, 11.6], [8.4, 13.8], [12.0, 13.8], 10),
      ...sampleCubicBezier([12.0, 13.8], [15.6, 13.8], [17.8, 11.6], [17.8, 6.6], 10).slice(1),
    ];
    addPoly(bowl);
    addPoly([[4.8, 8.1], [6.2, 6.2], [7.7, 8.1]], halfW * 0.88);
    addPoly([[16.3, 8.1], [17.8, 6.2], [19.2, 8.1]], halfW * 0.88);
    addLine(8.4, 17.4, 15.6, 17.4);
  } else if (name === "Pluto") {
    addCircle(12.0, 6.7, 2.55, 24);
    addDot(12.0, 6.7, 0.75);
    const cup = [];
    for (let i = 0; i <= 18; i++) {
      const a = Math.PI - (Math.PI * i) / 18; // left (6.8,8.2) -> bottom (12,13.4) -> right (17.2,8.2)
      cup.push([12.0 + 5.2 * Math.cos(a), 8.2 + 5.2 * Math.sin(a)]);
    }
    addPoly(cup);
    addLine(12.0, 13.4, 12.0, 20.6);
    addLine(8.5, 17.2, 15.5, 17.2);
  } else {
    return buildEngravedPlanetGeometry(radiusM * 0.5, crownH);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Build flat circular knockout disc centered at (0, 0, 0).
 */
function buildDiscGeometry(radius, nSeg = 32) {
  const positions = [];
  for (let i = 0; i < nSeg; i++) {
    const a0 = (2 * Math.PI * i) / nSeg;
    const a1 = (2 * Math.PI * ((i + 1) % nSeg)) / nSeg;
    pushTri(
      positions,
      [0, 0, 0],
      [radius * Math.cos(a0), radius * Math.sin(a0), 0],
      [radius * Math.cos(a1), radius * Math.sin(a1), 0]
    );
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Build 3D sculpted Crescent Moon centered at (0, 0) with illuminated limb along local +X.
 * Rotated dynamically in world space by `moonBrightLimbPaDiscDeg`.
 */
export function buildCrescentMoonGeometry(
  phaseFrac = 0.5,
  radius = 0.0039,
  crownH = PLANET_CROWN_H
) {
  const nSeg = 40;
  const safePhase = toFiniteNumberOrNull(phaseFrac);
  const clampedPhase = Math.max(0.05, Math.min(0.95, safePhase !== null ? safePhase : 0.5));
  const k = 1.0 - 2.0 * clampedPhase;

  const outerPts = [];
  const innerPts = [];
  for (let i = 0; i <= nSeg; i++) {
    const a = -Math.PI * 0.5 + (Math.PI * i) / nSeg;
    outerPts.push([radius * Math.cos(a), radius * Math.sin(a)]);
    innerPts.push([radius * k * Math.cos(a), radius * Math.sin(a)]);
  }

  const positions = [];
  for (let i = 0; i < nSeg; i++) {
    const o0 = outerPts[i];
    const o1 = outerPts[i + 1];
    const in0 = innerPts[i];
    const in1 = innerPts[i + 1];

    if (i === 0) {
      const b0 = [o0[0], o0[1], 0];
      const b1 = [o1[0], o1[1], 0];
      const b2 = [in1[0], in1[1], 0];
      const t0 = [o0[0], o0[1], crownH * 0.5];
      const t1 = [o1[0], o1[1], crownH];
      const t2 = [in1[0], in1[1], crownH];
      pushTri(positions, t0, t1, t2);
      pushQuad(positions, b0, b1, t1, t0);
      pushQuad(positions, b2, b0, t0, t2);
    } else if (i === nSeg - 1) {
      const b0 = [o0[0], o0[1], 0];
      const b1 = [o1[0], o1[1], 0];
      const b2 = [in0[0], in0[1], 0];
      const t0 = [o0[0], o0[1], crownH];
      const t1 = [o1[0], o1[1], crownH * 0.5];
      const t2 = [in0[0], in0[1], crownH];
      pushTri(positions, t0, t1, t2);
      pushQuad(positions, b0, b1, t1, t0);
      pushQuad(positions, b1, b2, t2, t1);
    } else {
      const b0 = [o0[0], o0[1], 0];
      const b1 = [o1[0], o1[1], 0];
      const b2 = [in1[0], in1[1], 0];
      const b3 = [in0[0], in0[1], 0];
      const t0 = [o0[0], o0[1], crownH];
      const t1 = [o1[0], o1[1], crownH];
      const t2 = [in1[0], in1[1], crownH];
      const t3 = [in0[0], in0[1], crownH];
      pushQuad(positions, t0, t1, t2, t3);
      pushQuad(positions, b0, b1, t1, t0);
      pushQuad(positions, b2, b3, t3, t2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Build the subtle engraved dark-limb full lunar outline ring as its own separate
 * geometry so it renders cleanly at lower opacity without HDR bloom blow-out.
 */
export function buildMoonDarkLimbRingGeometry(radius = 0.0039, crownH = PLANET_CROWN_H) {
  const positions = [];
  const darkRing = [];
  for (let i = 0; i < 48; i++) {
    const a = (2 * Math.PI * i) / 48;
    darkRing.push([radius * Math.cos(a), radius * Math.sin(a)]);
  }
  addBeveledClosedRing(positions, darkRing, 0.000072, crownH * 0.45);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Build 3D sculpted ringed Saturn centered at (0, 0).
 */
export function buildSaturnGeometry(crownH = PLANET_CROWN_H) {
  const positions = [];
  const rOrb = 0.00180;
  const nSeg = 16;
  const bRing = [];
  const mRing = [];
  for (let i = 0; i < nSeg; i++) {
    const a = (2 * Math.PI * i) / nSeg;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    bRing.push([rOrb * ca, rOrb * sa, 0]);
    mRing.push([rOrb * 0.72 * ca, rOrb * 0.72 * sa, crownH * 0.75]);
  }
  const apex = [0, 0, crownH];
  for (let i = 0; i < nSeg; i++) {
    const j = (i + 1) % nSeg;
    pushQuad(positions, bRing[i], bRing[j], mRing[j], mRing[i]);
    pushTri(positions, mRing[i], mRing[j], apex);
  }

  const aRad = 0.0040;
  const bRad = 0.00120;
  const tilt = (23.0 * Math.PI) / 180;
  const ct = Math.cos(tilt);
  const st = Math.sin(tilt);
  const ringPts = [];
  for (let i = 0; i < 48; i++) {
    const t = (2 * Math.PI * i) / 48;
    const ex = aRad * Math.cos(t);
    const ey = bRad * Math.sin(t);
    ringPts.push([ex * ct - ey * st, ex * st + ey * ct]);
  }
  addBeveledClosedRing(positions, ringPts, 0.00021, crownH * 0.82);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Build sculpted 3D engraved planet disc + concentric halo ring for Mercury/Venus/Mars/Jupiter.
 */
export function buildEngravedPlanetGeometry(orbRadius = 0.00165, crownH = PLANET_CROWN_H) {
  const positions = [];
  const nSeg = 20;
  const bRing = [];
  const mRing = [];
  for (let i = 0; i < nSeg; i++) {
    const a = (2 * Math.PI * i) / nSeg;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    bRing.push([orbRadius * ca, orbRadius * sa, 0]);
    mRing.push([orbRadius * 0.72 * ca, orbRadius * 0.72 * sa, crownH * 0.78]);
  }
  const apex = [0, 0, crownH];
  for (let i = 0; i < nSeg; i++) {
    const j = (i + 1) % nSeg;
    pushQuad(positions, bRing[i], bRing[j], mRing[j], mRing[i]);
    pushTri(positions, mRing[i], mRing[j], apex);
  }

  // Fine engraved circular planetary ring halo (distinguishes planets from stars)
  const haloR = orbRadius * 1.48;
  const haloPts = [];
  for (let i = 0; i < 36; i++) {
    const a = (2 * Math.PI * i) / 36;
    haloPts.push([haloR * Math.cos(a), haloR * Math.sin(a)]);
  }
  addBeveledClosedRing(positions, haloPts, 0.00010, crownH * 0.55);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Build refined engraved telescopic reticle marker for outer planets (Uranus, Neptune, Pluto):
 * faceted 4-point diamond core + fine concentric ring + 4 cardinal crosshair arms so focused
 * outer planets are unmistakable on the sky disc!
 */
export function buildOuterPlanetGeometry(orbRadius = 0.00145, crownH = PLANET_CROWN_H) {
  const positions = [];
  // Faceted 4-point diamond core
  const diamondPts = [
    [0, orbRadius * 1.15, 0],
    [-orbRadius * 1.15, 0, 0],
    [0, -orbRadius * 1.15, 0],
    [orbRadius * 1.15, 0, 0],
  ];
  const apex = [0, 0, crownH];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    pushTri(positions, diamondPts[i], diamondPts[j], apex);
  }

  // Concentric engraved telescopic circle ring
  const ringR = orbRadius * 1.75;
  const ringPts = [];
  for (let i = 0; i < 36; i++) {
    const a = (2 * Math.PI * i) / 36;
    ringPts.push([ringR * Math.cos(a), ringR * Math.sin(a)]);
  }
  addBeveledClosedRing(positions, ringPts, 0.00012, crownH * 0.65);

  // 4 cardinal crosshair arms extending from ring to outer reticle
  const rIn = ringR * 0.92;
  const rOut = orbRadius * 2.55;
  const hw = 0.00011;
  const hArm = crownH * 0.62;
  const arms = [
    [rIn, 0, rOut, 0],
    [-rOut, 0, -rIn, 0],
    [0, rIn, 0, rOut],
    [0, -rOut, 0, -rIn],
  ];
  for (const [x0, y0, x1, y1] of arms) {
    const dx = x1 - x0, dy = y1 - y0;
    const len = Math.hypot(dx, dy) || 1;
    const nx = (-dy / len) * hw;
    const ny = (dx / len) * hw;
    pushQuad(
      positions,
      [x0 + nx, y0 + ny, hArm],
      [x0 - nx, y0 - ny, hArm],
      [x1 - nx, y1 - ny, hArm],
      [x1 + nx, y1 + ny, hArm]
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Zero-flicker 3D beveled circular lunar medal geometry with UV in [-1, 1]x[-1, 1]
 * for analytical GPU phase shading (Crescent -> Quarter -> Gibbous -> Full Moon)
 * without EVER disposing or rebuilding BufferGeometries during animation!
 */
export function buildLunarMedalGeometry(radius = 0.0039, crownH = PLANET_CROWN_H) {
  const nSeg = 48;
  const positions = [];
  const uvs = [];
  const innerR = radius * 0.80;

  function pushVert(x, y, z) {
    positions.push(x, y, z);
    uvs.push(x / radius, y / radius);
  }

  for (let i = 0; i < nSeg; i++) {
    const a0 = (2 * Math.PI * i) / nSeg;
    const a1 = (2 * Math.PI * ((i + 1) % nSeg)) / nSeg;
    const c0 = Math.cos(a0), s0 = Math.sin(a0);
    const c1 = Math.cos(a1), s1 = Math.sin(a1);

    // Flat/domed top cap
    pushVert(0, 0, crownH);
    pushVert(innerR * c0, innerR * s0, crownH * 0.90);
    pushVert(innerR * c1, innerR * s1, crownH * 0.90);

    // Beveled rim slope (catches raking 22k gold light in 3/4 view!)
    pushVert(innerR * c0, innerR * s0, crownH * 0.90);
    pushVert(radius * c0, radius * s0, 0);
    pushVert(radius * c1, radius * s1, 0);

    pushVert(innerR * c0, innerR * s0, crownH * 0.90);
    pushVert(radius * c1, radius * s1, 0);
    pushVert(innerR * c1, innerR * s1, crownH * 0.90);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Analytical GPU Lunar Phase Shader:
 *   - Smoothly renders New Moon -> Waxing Crescent -> Quarter -> Gibbous -> Full Moon -> Waning
 *     at 60/120fps with ZERO geometry swaps and ZERO Z-fighting!
 *   - Crisp illuminated limb (+X in local rotated disc space) + delicate engraved dark-limb ring.
 */
function createLunarPhaseMaterial(sharedUniforms, presetState, entityIdx) {
  const baseRgb = presetState.ink.primaryRgb;
  const artRgb = presetState.ink.artRgb;
  return new THREE.ShaderMaterial({
    name: "Mat_Planet_Moon_Phase",
    transparent: true,
    depthWrite: true,
    depthTest: true,
    uniforms: {
      uDiscCenter: sharedUniforms.uDiscCenter,
      uDiscRadius: sharedUniforms.uDiscRadius,
      uFocusTex: sharedUniforms.uFocusTex,
      uFocusActive: sharedUniforms.uFocusActive,
      uMetallic: sharedUniforms.uMetallic,
      uRoughness: sharedUniforms.uRoughness,
      uKeyDir: sharedUniforms.uKeyDir,
      uKeyColor: sharedUniforms.uKeyColor,
      uKeyIntensity: sharedUniforms.uKeyIntensity,
      uRimDir: sharedUniforms.uRimDir,
      uRimColor: sharedUniforms.uRimColor,
      uRimIntensity: sharedUniforms.uRimIntensity,
      uHoloMode: sharedUniforms.uHoloMode,
      uHoloCyanColor: sharedUniforms.uHoloCyanColor,
      uBaseColor: { value: new THREE.Color().setRGB(baseRgb[0], baseRgb[1], baseRgb[2], THREE.LinearSRGBColorSpace) },
      uDarkRingColor: { value: new THREE.Color().setRGB(artRgb[0], artRgb[1], artRgb[2], THREE.LinearSRGBColorSpace) },
      uHdrBoost: { value: presetState.bloom.moonHdrBoost },
      uLayerZ: { value: 0.0001 },
      uLayerZScale: { value: 1.0 },
      uPhaseFrac: { value: 0.5 },
      uClipR: { value: SHEET.starClipR },
      uEntityIdx: { value: entityIdx },
    },
    vertexShader: /* glsl */ `
      uniform vec2 uDiscCenter;
      uniform float uDiscRadius;
      uniform float uLayerZ;
      uniform float uLayerZScale;
      varying vec2 vLunarUv;
      varying vec2 vDiscUV;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        vLunarUv = uv;
        float sZ = max(uLayerZScale, 0.05);
        vec3 localPos = vec3(position.xy, uLayerZ + position.z * sZ);
        vec3 scaledN = normalize(vec3(normal.x, normal.y, normal.z / sZ));
        vec4 wp = modelMatrix * vec4(localPos, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * scaledN);
        vDiscUV = (wp.xy - uDiscCenter) / uDiscRadius;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform sampler2D uFocusTex;
      uniform float uFocusActive;
      uniform float uMetallic;
      uniform float uRoughness;
      uniform vec3 uKeyDir;
      uniform vec3 uKeyColor;
      uniform float uKeyIntensity;
      uniform vec3 uRimDir;
      uniform vec3 uRimColor;
      uniform float uRimIntensity;
      uniform float uHoloMode;
      uniform vec3 uHoloCyanColor;
      uniform vec3 uBaseColor;
      uniform vec3 uDarkRingColor;
      uniform float uHdrBoost;
      uniform float uPhaseFrac;
      uniform float uClipR;
      uniform float uEntityIdx;

      varying vec2 vLunarUv;
      varying vec2 vDiscUV;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      void main() {
        float discR = length(vDiscUV);
        if (discR > uClipR + 0.004) discard;
        float discClip = 1.0 - smoothstep(uClipR - 0.002, uClipR + 0.003, discR);

        float r = length(vLunarUv);
        if (r > 1.02) discard;

        // Exact orthographic lunar sphere terminator:
        // Illuminated hemisphere faces +X (rotated by moonBrightLimbPaDiscDeg on mesh.rotation.z).
        // k = 1 - 2*phaseFrac: +1 = New, 0 = Quarter, -1 = Full.
        float p = clamp(uPhaseFrac, 0.015, 0.995);
        float k = 1.0 - 2.0 * p;
        float chordX = sqrt(max(0.0, 1.0 - vLunarUv.y * vLunarUv.y));
        float termX = k * chordX;
        // Smooth anti-aliased terminator width
        float litMask = smoothstep(termX - 0.055, termX + 0.055, vLunarUv.x);
        float edgeMask = 1.0 - smoothstep(0.955, 1.005, r);

        // Subtle lunar maria surface shading inside the lit crescent/disc
        float maria = 0.92 + 0.08 * sin(vLunarUv.x * 5.2 + vLunarUv.y * 3.1) * cos(vLunarUv.y * 4.7 - vLunarUv.x * 2.4);

        // Delicate engraved dark-limb ring outline (never z-fights!)
        float outerRing = smoothstep(0.895, 0.935, r) * (1.0 - smoothstep(0.965, 1.005, r));

        // Focus weight
        float focusW = 1.0;
        if (uFocusActive > 0.001) {
          float uIdx = (clamp(floor(uEntityIdx + 0.5), 0.0, 255.0) + 0.5) / 256.0;
          focusW = mix(1.0, texture2D(uFocusTex, vec2(uIdx, 0.5)).r, uFocusActive);
        }
        float fNorm = clamp(focusW, 0.0, 1.0);
        float fBoost = max(1.0, focusW);

        // 3D beveled lighting + subtle metallic sheen
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uKeyDir);
        vec3 H = normalize(L + V);
        float ndl = max(dot(N, L), 0.0);
        float spec = pow(max(dot(N, H), 1e-4), mix(18.0, 64.0, 1.0 - uRoughness)) * mix(0.18, 0.85, uMetallic);
        vec3 litCol = uBaseColor * maria * (0.68 + 0.42 * ndl) * uHdrBoost + uKeyColor * spec * uKeyIntensity * 0.35;

        // Subtle holographic sapphire-teal earthshine on unlit side in Ahsoka mode
        vec3 earthshine = mix(uDarkRingColor * 0.10, uHoloCyanColor * 0.14, uHoloMode);
        vec3 darkRingCol = uDarkRingColor * 0.72;

        float litPart = litMask * edgeMask;
        float ringPart = outerRing * (1.0 - litPart) * 0.72;
        float earthPart = (1.0 - litPart) * edgeMask * mix(0.06, 0.20, uHoloMode);

        vec3 col = litCol * litPart + darkRingCol * ringPart + earthshine * earthPart;
        col *= mix(0.14, 1.0, fNorm) * fBoost;

        float alpha = clamp(max(litPart, max(ringPart, earthPart)) * discClip * mix(0.16, 1.0, fNorm), 0.0, 1.0);
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(max(col, vec3(0.0)), alpha);
      }
    `,
  });
}

/**
 * Create the dynamic Planets & Moon layer + dedicated `Planet_Knockouts` layer.
 */
export function createPlanetLayer({ sharedUniforms, presetState }) {
  const planetGroup = new THREE.Group();
  planetGroup.name = "Planets_and_Moon";

  const knockoutGroup = new THREE.Group();
  knockoutGroup.name = "Planet_Knockout_Halos";

  const bodies = new Map();
  let lastMoonPhase = null;

  let cleanPrintMode = false;
  let cleanPrintShowPlanets = true;
  let planetsBoostActive = false;
  let skyDetailMode = "full";
  let hasTransitTrails = false;

  function setPlanetsBoost(on) {
    planetsBoostActive = Boolean(on);
  }

  function setSkyDetailMode(mode) {
    skyDetailMode = normalizeSkyDetailMode(mode);
    return skyDetailMode;
  }

  function getSkyDetailMode() {
    return skyDetailMode;
  }

  function applyCleanPrintToBodies() {
    planetGroup.visible = cleanPrintMode ? cleanPrintShowPlanets : true;
    knockoutGroup.visible = cleanPrintMode ? cleanPrintShowPlanets : true;
    trailLines.visible = cleanPrintMode ? false : hasTransitTrails;
    for (const entry of bodies.values()) {
      const effRx = cleanPrintMode ? 0.0 : entry.retrogradeCurrent;
      if (entry.material?.uniforms?.uRetrograde) {
        entry.material.uniforms.uRetrograde.value = effRx;
      }
      if (entry.rxAuraMesh && entry.rxAuraMat) {
        entry.rxAuraMat.uniforms.uRetrograde.value = effRx;
        entry.rxAuraMesh.visible = !cleanPrintMode && entry.visible && effRx > 0.02;
      }
    }
  }

  function setCleanPrintMode(enabled, { showPlanets = true } = {}) {
    cleanPrintMode = Boolean(enabled);
    cleanPrintShowPlanets = Boolean(showPlanets);
    applyCleanPrintToBodies();
  }

  // Optional planetary orbital/retrograde trail segments (rendered in Long-Term Outlook mode)
  const trailGeo = new THREE.BufferGeometry();
  const trailMat = new THREE.ShaderMaterial({
    name: "Mat_Planet_TransitTrails",
    transparent: true,
    depthWrite: false,
    depthTest: true,
    uniforms: {
      uLayerZ: { value: 0.0001 },
      uOpacity: { value: 0.85 },
      uDirectColor: { value: new THREE.Color(0xf0be52) },
      uRxColor: { value: new THREE.Color(0xff4c33) },
    },
    vertexShader: /* glsl */ `
      attribute float aIsRx;
      attribute float aFade;
      uniform float uLayerZ;
      varying float vIsRx;
      varying float vFade;
      void main() {
        vIsRx = aIsRx;
        vFade = aFade;
        vec3 p = vec3(position.xy, uLayerZ);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uOpacity;
      uniform vec3 uDirectColor;
      uniform vec3 uRxColor;
      varying float vIsRx;
      varying float vFade;
      void main() {
        vec3 col = mix(uDirectColor, uRxColor, clamp(vIsRx, 0.0, 1.0));
        float alpha = clamp(uOpacity * vFade * mix(0.55, 0.96, vIsRx), 0.0, 1.0);
        if (alpha < 0.02) discard;
        gl_FragColor = vec4(max(col, vec3(0.0)), alpha);
      }
    `,
  });
  const trailLines = new THREE.LineSegments(trailGeo, trailMat);
  trailLines.name = "Planet_Transit_Trails";
  trailLines.visible = false;
  trailLines.frustumCulled = false;
  planetGroup.add(trailLines);

  // Reusable unit quad geometry for Retrograde Aura rings
  const rxQuadGeo = new THREE.PlaneGeometry(2.0, 2.0);

  // Balanced copperplate glyph radii (in sheet meters) so Mars, Jupiter, Saturn,
  // Venus, Mercury & outer planets are unmistakable & proportional right beside Sun & Moon.
  const glyphRadii = {
    Sun: 0.00380,
    Venus: 0.00335,
    Jupiter: 0.00335,
    Saturn: 0.00335,
    Mars: 0.00325,
    Mercury: 0.00305,
    Uranus: 0.00315,
    Neptune: 0.00315,
    Pluto: 0.00310,
  };

  function makeBodyEntry(name) {
    const entityIdx = ENTITY_SLOTS.PLANET_IDS[name] ?? 0;
    const isSun = name === "Sun";
    const isMoon = name === "Moon";
    const isSaturn = name === "Saturn";
    const isOuter = OUTER_PLANETS.has(name);
    const glyphR = glyphRadii[name] || 0.0032;

    const geo = isSun
      ? buildSunGeometry()
      : isMoon
        ? buildLunarMedalGeometry()
        : isSaturn
          ? buildSaturnGeometry()
          : buildPlanetGlyphGeometry(name, glyphR);

    const bodyRgb = resolvePlanetColorRgb(name, presetState);
    const mat = isMoon
      ? createLunarPhaseMaterial(sharedUniforms, presetState, entityIdx)
      : createFoilInkMaterial(sharedUniforms, {
          name: `Mat_Planet_${name}`,
          projectionMode: "sheet",
          baseRgb: bodyRgb,
          opacity: 1.0,
          hdrBoost: presetState.bloom.planetHdrBoost,
          clipR: SHEET.starClipR, // 0.996 — setting Moon/planets NEVER bleed over horizon rim/ticks!
          entityDefault: entityIdx,
          useFocus: true,
          depthWrite: true,
        });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = `Body_${name}`;
    mesh.visible = false;

    // Retrograde animated phase-ripple aura ring (for Mercury..Pluto), strictly <= 6.4 mm
    let rxAuraMesh = null;
    let rxAuraMat = null;
    if (!isSun && !isMoon) {
      rxAuraMat = createRetrogradeAuraMaterial(sharedUniforms, entityIdx);
      rxAuraMesh = new THREE.Mesh(rxQuadGeo, rxAuraMat);
      rxAuraMesh.name = `Body_RxAura_${name}`;
      const auraR = Math.min(0.0064, glyphR * 1.90);
      rxAuraMesh.scale.set(auraR, auraR, 1.0);
      rxAuraMesh.visible = false;
      planetGroup.add(rxAuraMesh);
    }

    const darkLimbMesh = null;
    const darkLimbMaterial = null;

    const koRadius = isSun ? 0.0044 : isMoon ? 0.0044 : glyphR * 1.18;
    const koGeo = buildDiscGeometry(koRadius, isMoon ? 32 : 28);
    const koMat = createPaperKnockoutMaterial(sharedUniforms, {
      name: `Mat_Planet_KO_${name}`,
      projectionMode: "sheet",
      clipR: SHEET.starClipR,
      entityDefault: entityIdx,
      useFocus: true,
      depthWrite: false,
    });
    const koMesh = new THREE.Mesh(koGeo, koMat);
    koMesh.name = `Body_KO_${name}`;
    koMesh.visible = false;

    planetGroup.add(mesh);
    knockoutGroup.add(koMesh);

    let currentPresetState = presetState;
    const entry = {
      name,
      entityIndex: entityIdx,
      mesh,
      material: mat,
      rxAuraMesh,
      rxAuraMat,
      darkLimbMesh,
      darkLimbMaterial,
      koMesh,
      koMaterial: koMat,
      visible: false,
      xM: 0,
      yM: 0,
      u: 0,
      v: 0,
      retrogradeTarget: 0,
      retrogradeCurrent: 0,
      scaleTarget: 1.0,
      scaleCurrent: 1.0,
      baseRgb: [...bodyRgb],
      isFocusedAccent: false,
      baseHdrBoost: isMoon ? presetState.bloom.moonHdrBoost : presetState.bloom.planetHdrBoost,
      hdrBoostTarget: isMoon ? presetState.bloom.moonHdrBoost : presetState.bloom.planetHdrBoost,
      hdrBoostCurrent: isMoon ? presetState.bloom.moonHdrBoost : presetState.bloom.planetHdrBoost,
      hitRadiusM: isMoon || isSaturn || isSun ? 0.0115 : 0.0105,
      info: null,
    };
    void currentPresetState;
    bodies.set(name, entry);
    return entry;
  }

  for (const name of ALLOWED_PLANETS) {
    makeBodyEntry(name);
  }

  /**
   * Resolve Moon bright-limb PA in disc degrees from skyState or planet record.
   */
  function resolveMoonPaDeg(skyState, moonPl, planetsList) {
    // Prefer exact conformal spherical great-circle tangent (immune to nadir chord whips near midnight!)
    const tangentDeg = toFiniteNumberOrNull(moonPl.moonBrightLimbTangentDiscDeg);
    if (tangentDeg !== null) return tangentDeg;
    const pa1 = toFiniteNumberOrNull(moonPl.brightLimbPaDiscDeg);
    if (pa1 !== null) return pa1;
    const pa2 = toFiniteNumberOrNull(moonPl.moonBrightLimbPaDiscDeg);
    if (pa2 !== null) return pa2;
    const pa3 = toFiniteNumberOrNull(moonPl.moon_bright_limb_pa_disc_deg);
    if (pa3 !== null) return pa3;
    const pa4 = toFiniteNumberOrNull(skyState?.moonBrightLimbPaDiscDeg);
    if (pa4 !== null) return pa4;
    const pa5 = toFiniteNumberOrNull(skyState?.moon?.brightLimbPaDiscDeg);
    if (pa5 !== null) return pa5;
    const sun = planetsList.find((p) => p.name === "Sun");
    const sunU = toFiniteNumberOrNull(sun?.u);
    const sunV = toFiniteNumberOrNull(sun?.v);
    const moonU = toFiniteNumberOrNull(moonPl?.u);
    const moonV = toFiniteNumberOrNull(moonPl?.v);
    if (sunU !== null && sunV !== null && moonU !== null && moonV !== null) {
      return (Math.atan2(sunV - moonV, sunU - moonU) * 180) / Math.PI;
    }
    return -7.9525;
  }

  function update(skyState, focusedEntityIds = null) {
    for (const entry of bodies.values()) {
      entry.visible = false;
      entry.mesh.visible = false;
      if (entry.rxAuraMesh) entry.rxAuraMesh.visible = false;
      if (entry.darkLimbMesh) entry.darkLimbMesh.visible = false;
      entry.koMesh.visible = false;
      entry.info = null;
      entry.retrogradeTarget = 0;
      entry.scaleTarget = 1.0;
    }

    if (!skyState) return;
    const showSun = Boolean(skyState.showSun);
    const showOuter = skyState.showOuterPlanets !== false || planetsBoostActive;
    const rawFocused = focusedEntityIds ?? skyState.focusedEntityIds ?? null;
    const focusedSet = rawFocused instanceof Set
      ? rawFocused
      : Array.isArray(rawFocused)
        ? new Set(rawFocused)
        : null;
    const planetsList = Array.isArray(skyState.planets)
      ? skyState.planets
      : skyState.planets && typeof skyState.planets === "object"
        ? Object.values(skyState.planets)
        : [];

    // Also accept standalone `skyState.moon` if caller doesn't include Moon in `planets`
    const combined = [...planetsList];
    if (skyState.moon && !combined.some((p) => p?.name === "Moon")) {
      combined.push({ name: "Moon", ...skyState.moon });
    }

    for (const pl of combined) {
      if (!pl || !ALLOWED_PLANETS.has(pl.name)) continue;
      if (pl.name === "Sun" && !showSun) continue;
      const visible = pl.visible !== undefined ? Boolean(pl.visible) : (pl.altDeg ?? -1) > 0;
      if (!visible) continue;

      const isOuter = OUTER_PLANETS.has(pl.name);
      const entIdx = ENTITY_SLOTS.PLANET_IDS[pl.name];
      if (isOuter) {
        // Show all 10 planets (including Uranus, Neptune, Pluto) with their engraved symbols by default
        const outerAllowed = showOuter || Boolean(focusedSet && focusedSet.has(entIdx));
        if (!outerAllowed) continue;
      } else {
        const safeMag = toFiniteNumberOrNull(pl.mag);
        if (pl.name !== "Sun" && pl.name !== "Moon" && pl.name !== "Saturn" && safeMag !== null && safeMag >= 4.5) {
          // Omit dim non-naked-eye bodies (mag >= 4.5) except Sun, Moon, Saturn & allowed outer planets
          continue;
        }
      }

      const u = toFiniteNumberOrNull(pl.u);
      const v = toFiniteNumberOrNull(pl.v);
      if (u === null || v === null || u * u + v * v > 1.0004) continue;

      const entry = bodies.get(pl.name);
      if (!entry) continue;

      const [xM, yM] = uvToMeters(u, v);
      entry.visible = true;
      entry.xM = xM;
      entry.yM = yM;
      entry.u = u;
      entry.v = v;
      entry.info = pl;

      entry.mesh.position.set(xM, yM, 0);
      if (entry.rxAuraMesh) entry.rxAuraMesh.position.set(xM, yM, 0);
      if (entry.darkLimbMesh) entry.darkLimbMesh.position.set(xM, yM, 0);
      entry.koMesh.position.set(xM, yM, 0);

      // Update retrograde shader intensity — damp smoothly during playback, snap only on first visibility or big epoch jumps!
      if (pl.name !== "Moon" && entry.material.uniforms.uRetrograde) {
        const rawRx = pl.isRetrograde ? Math.max(0.0, Math.min(1.0, Number(pl.retrogradeFactor ?? 1.0))) : 0.0;
        const rxFactor = pl.isRetrograde ? Math.min(1.0, 0.25 + 0.75 * rawRx) : 0.0;
        entry.retrogradeTarget = rxFactor;
        if (entry.retrogradeCurrent == null || !Number.isFinite(entry.retrogradeCurrent)) {
          entry.retrogradeCurrent = rxFactor;
        }
        const effRx = cleanPrintMode ? 0.0 : entry.retrogradeCurrent;
        entry.material.uniforms.uRetrograde.value = effRx;
        if (entry.rxAuraMesh && entry.rxAuraMat) {
          entry.rxAuraMat.uniforms.uRetrograde.value = effRx;
          entry.rxAuraMesh.visible = !cleanPrintMode && effRx > 0.02;
        }
      }

      if (pl.name === "Moon") {
        const rawPhaseFrac = toFiniteNumberOrNull(pl.phaseFrac) ?? toFiniteNumberOrNull(pl.phase_frac);
        const rawPhasePct = toFiniteNumberOrNull(pl.phasePct);
        const phaseFrac = rawPhaseFrac !== null
          ? Math.max(0, Math.min(1, rawPhaseFrac))
          : (rawPhasePct !== null ? Math.max(0, Math.min(1, rawPhasePct / 100)) : null);
        lastMoonPhase = phaseFrac;
        entry.material.uniforms.uPhaseFrac.value = phaseFrac !== null ? phaseFrac : 0.5;
        const paDeg = resolveMoonPaDeg(skyState, pl, combined);
        entry.mesh.rotation.z = (paDeg * Math.PI) / 180;
      }

      entry.mesh.visible = true;
      entry.koMesh.visible = true;
      const hasAnyFocus = Boolean(focusedSet && focusedSet.size > 0);
      const isFocusedNow = Boolean(hasAnyFocus && focusedSet.has(entIdx));
      // Refined editorial scale (never cartoonishly bloated) + crisp dimming of uninvolved bodies during focus
      const modeScale = skyDetailMode === "stars" ? 1.08 : (skyDetailMode === "veiled" ? 1.06 : 1.02);
      const baseScale = !cleanPrintMode && planetsBoostActive ? 1.18 : modeScale;
      entry.scaleTarget = !cleanPrintMode && isFocusedNow ? 1.28 : (hasAnyFocus && !cleanPrintMode ? 0.94 : baseScale);
      const bloomMult = !cleanPrintMode && isFocusedNow
        ? 1.42
        : (hasAnyFocus && !cleanPrintMode ? 0.56 : (!cleanPrintMode && planetsBoostActive ? 1.18 : 1.0));
      entry.hdrBoostTarget = (entry.baseHdrBoost ?? 1.0) * bloomMult;
      // Crisp per-body accent tinting when focused (reverts cleanly to baseRgb when unfocused)
      if (entry.isFocusedAccent !== isFocusedNow && entry.material?.uniforms?.uBaseColor && Array.isArray(entry.baseRgb)) {
        entry.isFocusedAccent = isFocusedNow;
        const [br, bg, bb] = entry.baseRgb;
        if (isFocusedNow && !cleanPrintMode) {
          const isLight = (0.2126 * br + 0.7152 * bg + 0.0722 * bb) < 0.30;
          const ar = isLight ? br * 0.88 : Math.min(1.0, br * 1.10 + 0.05);
          const ag = isLight ? bg * 0.90 : Math.min(1.0, bg * 1.12 + 0.06);
          const ab = isLight ? bb * 0.96 : Math.min(1.0, bb * 1.16 + 0.08);
          entry.material.uniforms.uBaseColor.value.setRGB(ar, ag, ab, THREE.LinearSRGBColorSpace);
        } else {
          entry.material.uniforms.uBaseColor.value.setRGB(br, bg, bb, THREE.LinearSRGBColorSpace);
        }
      }
    }
  }

  function applyPresetState(state, zStack) {
    const pZ = zStack.planets;
    const koZ = zStack.planet_knockouts;

    for (const entry of bodies.values()) {
      const isMoon = entry.name === "Moon";
      const bodyRgb = isMoon ? state.ink.primaryRgb : resolvePlanetColorRgb(entry.name, state);
      entry.baseRgb = [...bodyRgb];
      entry.isFocusedAccent = false;
      entry.material.uniforms.uBaseColor.value.setRGB(
        bodyRgb[0],
        bodyRgb[1],
        bodyRgb[2],
        THREE.LinearSRGBColorSpace
      );
      entry.material.uniforms.uLayerZ.value = pZ.zBot;
      entry.material.uniforms.uLayerZScale.value = pZ.zScale;
      entry.baseHdrBoost = isMoon ? state.bloom.moonHdrBoost : state.bloom.planetHdrBoost;
      entry.hdrBoostTarget = entry.baseHdrBoost;
      entry.hdrBoostCurrent = entry.baseHdrBoost;
      entry.material.uniforms.uHdrBoost.value = entry.baseHdrBoost;
      if (isMoon && entry.material.uniforms.uDarkRingColor) {
        entry.material.uniforms.uDarkRingColor.value.setRGB(
          state.ink.artRgb[0],
          state.ink.artRgb[1],
          state.ink.artRgb[2],
          THREE.LinearSRGBColorSpace
        );
      }
      entry.mesh.renderOrder = pZ.renderOrder;
      if (entry.rxAuraMesh && entry.rxAuraMat) {
        entry.rxAuraMat.uniforms.uLayerZ.value = pZ.zBot;
        entry.rxAuraMesh.renderOrder = pZ.renderOrder + 1;
      }

      if (entry.darkLimbMesh && entry.darkLimbMaterial) {
        entry.darkLimbMaterial.uniforms.uBaseColor.value.setRGB(
          state.ink.artRgb[0],
          state.ink.artRgb[1],
          state.ink.artRgb[2],
          THREE.LinearSRGBColorSpace
        );
        entry.darkLimbMaterial.uniforms.uLayerZ.value = pZ.zBot;
        entry.darkLimbMaterial.uniforms.uLayerZScale.value = pZ.zScale;
        entry.darkLimbMaterial.uniforms.uHdrBoost.value = 0.90;
        entry.darkLimbMesh.renderOrder = pZ.renderOrder;
      }

      entry.koMaterial.uniforms.uLayerZ.value = koZ.zBot;
      entry.koMesh.renderOrder = koZ.renderOrder;
    }

    trailMat.uniforms.uLayerZ.value = pZ.zBot - 0.000008;
    trailMat.uniforms.uDirectColor.value.setRGB(
      state.ink.greatCircleRgb[0],
      state.ink.greatCircleRgb[1],
      state.ink.greatCircleRgb[2],
      THREE.LinearSRGBColorSpace
    );
    trailLines.renderOrder = pZ.renderOrder - 1;
  }

  function stepAnimations(dtSec) {
    const alpha = 1.0 - Math.exp(-5.5 * Math.min(0.1, Math.max(0.001, dtSec)));
    const scaleAlpha = 1.0 - Math.exp(-10.0 * Math.min(0.1, Math.max(0.001, dtSec)));
    for (const entry of bodies.values()) {
      const sDiff = (entry.scaleTarget ?? 1.0) - (entry.scaleCurrent ?? 1.0);
      if (Math.abs(sDiff) > 1e-3) {
        entry.scaleCurrent = (entry.scaleCurrent ?? 1.0) + sDiff * scaleAlpha;
        if (Math.abs((entry.scaleTarget ?? 1.0) - entry.scaleCurrent) < 1e-3) {
          entry.scaleCurrent = entry.scaleTarget ?? 1.0;
        }
        entry.mesh.scale.set(entry.scaleCurrent, entry.scaleCurrent, 1.0);
        entry.koMesh.scale.set(entry.scaleCurrent, entry.scaleCurrent, 1.0);
      }
      const hDiff = (entry.hdrBoostTarget ?? entry.baseHdrBoost ?? 1.0) - (entry.hdrBoostCurrent ?? entry.baseHdrBoost ?? 1.0);
      if (Math.abs(hDiff) > 1e-3 && entry.material?.uniforms?.uHdrBoost) {
        entry.hdrBoostCurrent = (entry.hdrBoostCurrent ?? 1.0) + hDiff * scaleAlpha;
        if (Math.abs((entry.hdrBoostTarget ?? 1.0) - entry.hdrBoostCurrent) < 1e-3) {
          entry.hdrBoostCurrent = entry.hdrBoostTarget ?? 1.0;
        }
        entry.material.uniforms.uHdrBoost.value = entry.hdrBoostCurrent;
      }
      const diff = entry.retrogradeTarget - entry.retrogradeCurrent;
      if (Math.abs(diff) > 1e-3) {
        entry.retrogradeCurrent = entry.visible ? (entry.retrogradeCurrent + diff * alpha) : entry.retrogradeTarget;
        if (Math.abs(entry.retrogradeTarget - entry.retrogradeCurrent) < 1e-3) {
          entry.retrogradeCurrent = entry.retrogradeTarget;
        }
        const effRx = cleanPrintMode ? 0.0 : entry.retrogradeCurrent;
        if (entry.material.uniforms.uRetrograde) {
          entry.material.uniforms.uRetrograde.value = effRx;
        }
        if (entry.rxAuraMesh && entry.rxAuraMat) {
          entry.rxAuraMat.uniforms.uRetrograde.value = effRx;
          entry.rxAuraMesh.visible = !cleanPrintMode && entry.visible && effRx > 0.02;
        }
      }
    }
  }

  /**
   * Render planetary orbital & retrograde motion trails (array of polylines of `{u, v, isRetrograde}`).
   * Pass empty array or null to hide.
   */
  function setTransitTrails(trails = []) {
    if (!Array.isArray(trails) || trails.length === 0) {
      hasTransitTrails = false;
      trailLines.visible = false;
      trailGeo.setDrawRange(0, 0);
      return;
    }
    const pos = [];
    const rxArr = [];
    const fadeArr = [];
    for (const pts of trails) {
      if (!Array.isArray(pts) || pts.length < 2) continue;
      const n = pts.length;
      for (let i = 0; i < n - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        if (!a || !b) continue;
        const [ax, ay] = uvToMeters(a.u, a.v);
        const [bx, by] = uvToMeters(b.u, b.v);
        if (Math.hypot(bx - ax, by - ay) > 0.08) continue;
        pos.push(ax, ay, 0, bx, by, 0);
        const rxA = a.isRetrograde ? 1.0 : 0.0;
        const rxB = b.isRetrograde ? 1.0 : 0.0;
        rxArr.push(rxA, rxB);
        // Taper gracefully toward the ends of the time window
        const fA = Math.sin((i / (n - 1)) * Math.PI);
        const fB = Math.sin(((i + 1) / (n - 1)) * Math.PI);
        fadeArr.push(0.22 + 0.78 * fA, 0.22 + 0.78 * fB);
      }
    }
    if (pos.length === 0) {
      hasTransitTrails = false;
      trailLines.visible = false;
      trailGeo.setDrawRange(0, 0);
      return;
    }
    trailGeo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    trailGeo.setAttribute("aIsRx", new THREE.Float32BufferAttribute(rxArr, 1));
    trailGeo.setAttribute("aFade", new THREE.Float32BufferAttribute(fadeArr, 1));
    trailGeo.setDrawRange(0, pos.length / 3);
    trailGeo.computeBoundingSphere();
    hasTransitTrails = true;
    trailLines.visible = !cleanPrintMode;
  }

  function pick(xM, yM) {
    if (!planetGroup.visible) return null;
    let best = null;
    let bestDist = Infinity;
    for (const entry of bodies.values()) {
      if (!entry.visible) continue;
      const d = Math.hypot(xM - entry.xM, yM - entry.yM);
      if (d <= entry.hitRadiusM && d < bestDist) {
        bestDist = d;
        best = {
          entityIndex: entry.entityIndex,
          type: entry.name === "Moon" ? "moon" : "planet",
          id: entry.name.toLowerCase(),
          name: entry.name,
          detail: entry.info,
          xM: entry.xM,
          yM: entry.yM,
          u: entry.u,
          v: entry.v,
        };
      }
    }
    return best;
  }

  function getVisibleBodies() {
    const out = [];
    for (const entry of bodies.values()) {
      if (entry.visible) {
        out.push({
          name: entry.name,
          entityIndex: entry.entityIndex,
          xM: entry.xM,
          yM: entry.yM,
          u: entry.u,
          v: entry.v,
          info: entry.info,
        });
      }
    }
    return out;
  }

  function dispose() {
    for (const entry of bodies.values()) {
      entry.mesh.geometry.dispose();
      entry.material.dispose();
      if (entry.rxAuraMat) entry.rxAuraMat.dispose();
      if (entry.darkLimbMesh) {
        entry.darkLimbMesh.geometry.dispose();
        entry.darkLimbMaterial.dispose();
      }
      entry.koMesh.geometry.dispose();
      entry.koMaterial.dispose();
    }
    rxQuadGeo.dispose();
    trailGeo.dispose();
    trailMat.dispose();
    bodies.clear();
  }

  return {
    planetGroup,
    knockoutGroup,
    update,
    stepAnimations,
    setTransitTrails,
    setCleanPrintMode,
    setPlanetsBoost,
    setSkyDetailMode,
    getSkyDetailMode,
    applyPresetState,
    pick,
    getVisibleBodies,
    dispose,
  };
}
