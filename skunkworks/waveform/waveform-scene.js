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

const FAR_COOL_HEX = "#0b1222";
function smoothstepLocal(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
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
  uniform float uStratifyScale;
  uniform float uWheelFlatFactor;
  uniform vec3 uCamPos;
  uniform vec2 uResolution;
  uniform float uPixelRatio;
  uniform float uWidthBoost;
  uniform float uWidthScale;

  varying float vFront;
  varying float vCross;
  varying float vRx;
  varying float vArcLen;
  varying float vHalfWidthPx;

  vec3 applyCylinderTransform(vec3 p) {
    return vec3(p.x * uAxialScale, p.y * uStratifyScale, p.z * uStratifyScale);
  }

  void main() {
    vec3 currW = applyCylinderTransform(position);
    vec3 prevW = applyCylinderTransform(aPrev);
    vec3 nextW = applyCylinderTransform(aNext);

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

    float yzLen = max(length(currW.yz), 1e-4);
    vec3 radialDir = vec3(0.0, currW.y / yzLen, currW.z / yzLen);
    vec3 viewDir = normalize(uCamPos - currW);
    float facing = dot(radialDir, viewDir);
    float depthT = smoothstep(-0.75, 0.75, facing);
    vFront = mix(depthT, 1.0, uWheelFlatFactor);

    float baseWidthPx = (mix(0.75, 2.0, vFront) + uWidthBoost) * uWidthScale;
    float aaSkirtPx = 0.90;
    float halfWidthPx = (baseWidthPx * 0.5 + aaSkirtPx) * uPixelRatio;
    vHalfWidthPx = halfWidthPx;

    vec2 offsetNdc = (normalPx * aSide * halfWidthPx) / (uResolution * 0.5);
    gl_Position = currClip + vec4(offsetNdc * currClip.w, 0.0, 0.0);

    vCross = aSide * (halfWidthPx / max(baseWidthPx * 0.5 * uPixelRatio, 0.5));
    vRx = aRx;
    vArcLen = aArcLen;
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

  varying float vFront;
  varying float vCross;
  varying float vRx;
  varying float vArcLen;
  varying float vHalfWidthPx;

  void main() {
    float aa = 0.55 / max(vHalfWidthPx * 0.28, 1.0);
    float edgeMask = 1.0 - smoothstep(1.0 - aa, 1.0 + aa * 1.4, abs(vCross));
    if (edgeMask < 0.02) discard;

    vec3 nearCol = uColor;
    vec3 farCol = mix(uColor, uFarColor, 0.42);
    vec3 col = mix(farCol, nearCol, vFront);

    float dashMask = 1.0;
    float baseAlpha = mix(0.18, 0.94, vFront);
    if (vRx > 0.5 && uShowRx > 0.5) {
      col = mix(col, uRxColor, 0.72);
      // Continuous silky curve with subtle micro-shimmer (zero harsh gaps/chopping).
      dashMask = 0.88 + 0.12 * sin(vArcLen * 22.0);
      baseAlpha = max(baseAlpha, mix(0.28, 0.78, vFront));
    }

    float alpha = baseAlpha * uTrailOpacity * edgeMask * dashMask * uDimFactor;
    alpha = clamp(alpha * (1.0 + uSelectedBoost * 0.16), 0.0, 1.0);
    if (alpha < 0.01) discard;

    gl_FragColor = vec4(col, alpha);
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
    ctx.shadowColor = "rgba(7, 11, 20, 0.95)";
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
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: "high-performance",
  });
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2.0);
  renderer.setPixelRatio(pixelRatio);
  renderer.setClearColor(0x000000, 0);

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

  // Core world groups.
  const ribbonGroup = new THREE.Group();
  const railGroup = new THREE.Group();
  const natalRefGroup = new THREE.Group();
  const returnPinsGroup = new THREE.Group();
  const wheelGroup = new THREE.Group();
  const chordGroup = new THREE.Group();
  const beadGroup = new THREE.Group();
  scene.add(railGroup, natalRefGroup, ribbonGroup, returnPinsGroup, wheelGroup, chordGroup, beadGroup);

  const farColorObj = new THREE.Color(FAR_COOL_HEX);
  const rxColorObj = new THREE.Color(EMBER_HEX);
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
  const sharedGeoSet = new Set([
    sharedBeadGeo,
    sharedHitGeo,
    sharedDiamondGeo,
    sharedPinGeo,
    sharedHitCylinderGeo,
  ]);
  const sharedMatSet = new Set([sharedHitMat]);
  const glowTexCache = new Map();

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
    chordMode: "transit_natal",
    activeAspects: [],
    width: 1,
    height: 1,
    insetTopPx: 72,
    insetBottomPx: 168,
    pixelRatio,
    targetMorph: 0,
    currentMorph: 0,
    targetOrbitAz: 0,
    currentOrbitAz: 0,
    targetOrbitEl: 0,
    currentOrbitEl: 0,
    targetZoom: 1,
    currentZoom: 1,
    targetFocusX: 0,
    currentFocusX: 0,
    isPlaying: false,
    suspended: false,
    lastFrameMs: 0,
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
    frameCount: 0,
    lastPose: null,
  };

  function getBodyStratifyOffset(bodyName) {
    if (!state.showNestedRings) return 0.0;
    const requested = STRATIFY_SLOTS[bodyName] ?? 0.0;
    return computeEffectiveStratifyAmp(requested, state.currentMorph);
  }

  function getBodyStratifyScale(bodyName) {
    const off = getBodyStratifyOffset(bodyName);
    return (CYLINDER_RADIUS + off) / CYLINDER_RADIUS;
  }

  function scheduleRender() {
    state.needsRender = true;
    if (!state.suspended && state.rafId === null) {
      state.rafId = requestAnimationFrame(tick);
    }
  }

  function resize(width, height) {
    const w = Math.max(1, Math.round(width));
    const h = Math.max(1, Math.round(height));
    const wasCompact = state.width < 600;
    state.width = w;
    state.height = h;
    state.pixelRatio = Math.min(window.devicePixelRatio || 1, 2.0);
    renderer.setPixelRatio(state.pixelRatio);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();

    if (wasCompact !== (w < 600) && state.axisMeta) {
      rebuildAxisRails();
    }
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

    // Horizontal cylinder frame rails scaled by uAxialScale during render.
    makeRail(CYLINDER_RADIUS, 0, GOLD_HEX, 0.24); // Top (+Y)
    makeRail(-CYLINDER_RADIUS, 0, GOLD_HEX, 0.2); // Bottom (-Y)
    makeRail(0, CYLINDER_RADIUS, CYAN_HEX, 0.16); // Front midline (+Z)
    makeRail(0, -CYLINDER_RADIUS, "#8aa0be", 0.09); // Back midline (-Z)

    // Subtle time-axis ticks along the bottom rail.
    const tickCount = state.scope === "year" ? 12 : 9;
    const tickPts = [];
    for (let i = 0; i <= tickCount; i++) {
      const x = xMin + (i / tickCount) * CYLINDER_LENGTH;
      tickPts.push(new THREE.Vector3(x, -CYLINDER_RADIUS, 0));
      tickPts.push(new THREE.Vector3(x, -CYLINDER_RADIUS - 0.14, 0));
    }
    const tg = new THREE.BufferGeometry().setFromPoints(tickPts);
    const tm = new THREE.LineBasicMaterial({ color: GOLD_HEX, transparent: true, opacity: 0.34 });
    railGroup.add(new THREE.LineSegments(tg, tm));

    // Axis frame labels right-aligned cleanly outside the left edge of the cylinder.
    const addLabel = (text, x, y, z, color, worldHeight = 0.26, align = "right", baseOffset = -0.22) => {
      const sp = makeTextSprite(text, {
        fontSize: 44,
        color,
        worldHeight,
        shadow: true,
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
      addLabel(meta.topLabel, xMin, CYLINDER_RADIUS + 0.30, 0, GOLD_HEX, 0.25, "right", -0.38);
      addLabel(meta.bottomLabel, xMin, -CYLINDER_RADIUS - 0.38, 0, GOLD_HEX, 0.25, "right", -0.46);
      addLabel(meta.midFrontLabel, xMin, 0.18, CYLINDER_RADIUS, CYAN_HEX, 0.22, "right", -0.34);
      // Place back-midline label at z=0 plane right beneath ASC Front so perspective never shrinks it to ~7px.
      const backLbl = makeTextSprite(meta.midBackLabel, {
        fontSize: 44,
        color: "#9db0c9",
        worldHeight: 0.21,
        shadow: true,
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
          color: "rgba(229, 197, 120, 0.74)",
          worldHeight: 0.21,
          shadow: true,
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
      const col = PLANET_COLORS_DARK[body] || GOLD_HEX;
      const g = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(xMin, p.y, p.z),
        new THREE.Vector3(xMax, p.y, p.z),
      ]);
      const m = new THREE.LineDashedMaterial({
        color: col,
        transparent: true,
        opacity: state.selectedBody === body ? 0.55 : 0.28,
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
        new THREE.LineBasicMaterial({ color: GOLD_HEX, transparent: true, opacity: 0.62 })
      )
    );
    wheelGroup.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(innerPts),
        new THREE.LineBasicMaterial({ color: GOLD_HEX, transparent: true, opacity: 0.28 })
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
        new THREE.LineBasicMaterial({ color: GOLD_HEX, transparent: true, opacity: 0.42 })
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
        color: GOLD_HEX,
        worldHeight: 0.26,
        shadow: true,
        opacity: 0.88,
      });
      sp.position.set(0, gp.y, gp.z);
      addWheelLabel(sp, 0.88);
    }

    // Timed charts ONLY: Whole-Sign house spokes + horizon axis + true quadrant MC/IC chord.
    if (state.natalChart.timeUnknown !== true) {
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
            new THREE.LineBasicMaterial({ color: GOLD_HEX, transparent: true, opacity: 0.14 })
          )
        );
      }

      // ASC <-> DSC horizon chord.
      const ascP = projectToCylinder(state.anchorLonDeg, 0, state.anchorLonDeg, 0, 0.08);
      const dscP = projectToCylinder(state.anchorLonDeg + 180, 0, state.anchorLonDeg, 0, 0.08);
      wheelGroup.add(
        new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(0, ascP.y, ascP.z),
            new THREE.Vector3(0, dscP.y, dscP.z),
          ]),
          new THREE.LineBasicMaterial({ color: GREEN_HEX, transparent: true, opacity: 0.42 })
        )
      );
      const ascLbl = makeTextSprite("ASC", {
        fontSize: 34,
        color: GREEN_HEX,
        worldHeight: 0.18,
        shadow: true,
        opacity: 0.9,
      });
      const ascLp = projectToCylinder(state.anchorLonDeg, 0, state.anchorLonDeg, 0, 0.56);
      ascLbl.position.set(0, ascLp.y, ascLp.z);
      addWheelLabel(ascLbl, 0.9);

      const dscLbl = makeTextSprite("DSC", {
        fontSize: 34,
        color: "#64c8b4",
        worldHeight: 0.18,
        shadow: true,
        opacity: 0.85,
      });
      const dscLp = projectToCylinder(state.anchorLonDeg + 180, 0, state.anchorLonDeg, 0, 0.56);
      dscLbl.position.set(0, dscLp.y, dscLp.z);
      addWheelLabel(dscLbl, 0.85);

      // True astronomical MC <-> IC meridian chord (never forced to 12/6 o'clock!).
      const mcLon = toFiniteNumberOrNull(state.natalChart.mcSign?.eclLonDeg);
      const icLon = toFiniteNumberOrNull(state.natalChart.icSign?.eclLonDeg);
      if (mcLon !== null && icLon !== null) {
        const mcP = projectToCylinder(mcLon, 0, state.anchorLonDeg, 0, 0.08);
        const icP = projectToCylinder(icLon, 0, state.anchorLonDeg, 0, 0.08);
        wheelGroup.add(
          new THREE.Line(
            new THREE.BufferGeometry().setFromPoints([
              new THREE.Vector3(0, mcP.y, mcP.z),
              new THREE.Vector3(0, icP.y, icP.z),
            ]),
            new THREE.LineBasicMaterial({ color: MC_HEX, transparent: true, opacity: 0.44 })
          )
        );
        const mcHouse = state.natalChart.mcSign?.house;
        const mcText = Number.isInteger(mcHouse) && mcHouse !== 10 ? `MC H${mcHouse}` : "MC";
        const mcLbl = makeTextSprite(mcText, {
          fontSize: 34,
          color: MC_HEX,
          worldHeight: 0.18,
          shadow: true,
          opacity: 0.92,
        });
        const mcLp = projectToCylinder(mcLon, 0, state.anchorLonDeg, 0, 0.56);
        mcLbl.position.set(0, mcLp.y, mcLp.z);
        addWheelLabel(mcLbl, 0.92);

        const icLbl = makeTextSprite("IC", {
          fontSize: 34,
          color: "#9b8ce0",
          worldHeight: 0.18,
          shadow: true,
          opacity: 0.85,
        });
        const icLp = projectToCylinder(icLon, 0, state.anchorLonDeg, 0, 0.56);
        icLbl.position.set(0, icLp.y, icLp.z);
        addWheelLabel(icLbl, 0.85);
      }
    } else {
      // Noon chart: explicit ecliptic anchor ticks only (ZERO fake ASC/DSC/MC/IC).
      for (const [lon, label, col] of [
        [0, "0° Ari", GOLD_HEX],
        [90, "0° Can", GOLD_HEX],
        [180, "0° Lib", GOLD_HEX],
        [270, "0° Cap", GOLD_HEX],
      ]) {
        const lp = projectToCylinder(lon, 0, 0, 0, 0.58);
        const sp = makeTextSprite(label, {
          fontSize: 34,
          color: col,
          worldHeight: 0.18,
          shadow: true,
          opacity: 0.82,
        });
        sp.position.set(0, lp.y, lp.z);
        addWheelLabel(sp, 0.82);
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
        color: PLANET_COLORS_DARK[p.name] || GOLD_HEX,
      });
    }
    const nn = state.nodeMode === "mean" ? state.natalChart.meanNorthNodeSign : state.natalChart.northNodeSign;
    if (toFiniteNumberOrNull(nn?.eclLonDeg) !== null) {
      natalEntries.push({
        name: "North Node",
        lonDeg: mod360(nn.eclLonDeg),
        color: PLANET_COLORS_DARK["North Node"] || GOLD_HEX,
      });
    }

    const relaxed = spreadWheelAngles(natalEntries, 11.0, 20);

    for (const entry of relaxed) {
      const exactP = projectToCylinder(entry.lonDeg, 0, state.anchorLonDeg, 0, 0);
      const dm = new THREE.MeshBasicMaterial({
        color: entry.color,
        transparent: true,
        opacity: 0.9,
      });
      const diamond = new THREE.Mesh(sharedDiamondGeo, dm);
      diamond.position.set(0, exactP.y, exactP.z);
      diamond.userData = { pickType: "natal_body", body: entry.name, lonDeg: entry.lonDeg };
      wheelGroup.add(diamond);

      const labelP = projectToCylinder(entry.labelLonDeg, 0, state.anchorLonDeg, 0, -0.34);
      const glyph = PLANET_GLYPHS[entry.name] || entry.name.slice(0, 2);
      const sp = makeTextSprite(glyph, {
        fontSize: 44,
        color: entry.color,
        worldHeight: 0.24,
        shadow: true,
        opacity: 0.94,
      });
      sp.position.set(0, labelP.y, labelP.z);
      addWheelLabel(sp, 0.94);
    }

    state.needsWheelUpdate = false;
  }

  function rebuildRibbons() {
    disposeGroup(ribbonGroup);
    state.ribbonMap.clear();
    if (!state.sampledTracks) return;

    const axialScale = computeAxialScale(state.currentMorph);
    const trailOpacity = computeTrailOpacity(state.currentMorph);
    const flatFactor = computeWheelFlatFactor(state.currentMorph);

    for (const [body, track] of Object.entries(state.sampledTracks)) {
      if (!state.visibleBodies.has(body)) continue;
      const geom = buildRibbonGeometry(track, state.jdStart, state.jdEnd, state.anchorLonDeg);
      if (!geom) continue;
      const colorHex = PLANET_COLORS_DARK[body] || GOLD_HEX;
      const uniforms = {
        uAxialScale: { value: axialScale },
        uStratifyScale: { value: getBodyStratifyScale(body) },
        uWheelFlatFactor: { value: flatFactor },
        uCamPos: { value: camera.position.clone() },
        uResolution: {
          value: new THREE.Vector2(state.width * state.pixelRatio, state.height * state.pixelRatio),
        },
        uPixelRatio: { value: state.pixelRatio },
        uWidthBoost: { value: state.selectedBody === body ? 0.85 : 0.0 },
        uWidthScale: { value: state.width <= 480 ? 0.62 : state.width < 600 ? 0.72 : 1.0 },
        uColor: { value: new THREE.Color(colorHex) },
        uFarColor: { value: farColorObj },
        uRxColor: { value: rxColorObj },
        uTrailOpacity: { value: trailOpacity },
        uShowRx: { value: state.showRx ? 1.0 : 0.0 },
        uDimFactor: {
          value: state.selectedBody && state.selectedBody !== body ? DIM_ALPHA_FACTOR : 1.0,
        },
        uSelectedBoost: { value: state.selectedBody === body ? 1.0 : 0.0 },
      };

      const mat = new THREE.ShaderMaterial({
        vertexShader: RIBBON_VERT,
        fragmentShader: RIBBON_FRAG,
        uniforms,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        side: THREE.DoubleSide,
      });

      const mesh = new THREE.Mesh(geom, mat);
      mesh.frustumCulled = false;
      mesh.renderOrder = state.selectedBody === body ? 5 : 2;
      mesh.userData = { pickType: "ribbon", body };
      ribbonGroup.add(mesh);
      state.ribbonMap.set(body, { mesh, uniforms });
    }
  }

  function rebuildReturnPins() {
    disposeGroup(returnPinsGroup, sharedGeoSet, sharedMatSet);
    if (!state.returns || state.returns.length === 0) return;

    for (const ret of state.returns) {
      if (!state.visibleBodies.has(ret.body)) continue;
      if (ret.jdUtc < state.jdStart || ret.jdUtc > state.jdEnd) continue;
      const xBase = jdToBaseX(ret.jdUtc, state.jdStart, state.jdEnd, CYLINDER_LENGTH);
      const p = projectToCylinder(ret.lonDeg, xBase, state.anchorLonDeg, 1.0, 0);
      const col = ret.isRetrograde ? EMBER_HEX : GOLD_BRIGHT_HEX;
      const isJupiterUnfocused =
        state.scope === "decade" && ret.body === "Jupiter" && state.selectedBody !== "Jupiter";
      const pinOpacity = isJupiterUnfocused ? 0.42 : ret.exact ? 0.86 : 0.35;
      const mat = new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: pinOpacity,
      });
      const pin = new THREE.Mesh(sharedPinGeo, mat);
      pin.position.set(p.x, p.y, p.z);
      pin.userData = {
        pickType: "return_pin",
        ret,
        baseX: xBase,
        baseY: p.y,
        baseZ: p.z,
        body: ret.body,
      };
      returnPinsGroup.add(pin);

      if (ret.exact && !isJupiterUnfocused) {
        const halo = makeCachedGlowSprite(col, 0.17, 0.26);
        halo.position.set(p.x, p.y, p.z);
        halo.userData = { baseX: xBase, baseY: p.y, baseZ: p.z, body: ret.body };
        returnPinsGroup.add(halo);
      }
    }
  }

  function rebuildBeadsAndChords() {
    disposeGroup(beadGroup, sharedGeoSet, sharedMatSet);
    disposeGroup(chordGroup, sharedGeoSet, sharedMatSet);
    state.beadMap.clear();
    state.pickables = [];

    const axialScale = computeAxialScale(state.currentMorph);
    const focusXBase = jdToBaseX(state.focusJdUtc, state.jdStart, state.jdEnd, CYLINDER_LENGTH);
    const focusX = axialScale * focusXBase;

    // Live / focus beads on the Wheel ring.
    const transitMap = new Map();

    for (const body of state.visibleBodies) {
      let lon = null;
      const track = state.sampledTracks?.[body];
      if (track) {
        lon = binarySearchSample(track.jdUtc, track.lonDeg, state.focusJdUtc);
      } else {
        const natal = state.natalChart?.placements?.find((p) => p.name === body);
        lon = toFiniteNumberOrNull(natal?.eclLonDeg);
      }
      if (lon === null) continue;
      transitMap.set(body, lon);

      const rOff = getBodyStratifyOffset(body);
      const p = projectToCylinder(lon, focusXBase, state.anchorLonDeg, state.currentMorph, rOff);
      const col = PLANET_COLORS_DARK[body] || GOLD_HEX;
      const isSelected = state.selectedBody === body;

      const mat = new THREE.MeshBasicMaterial({ color: col });
      const bead = new THREE.Mesh(sharedBeadGeo, mat);
      bead.position.set(focusX, p.y, p.z);
      if (isSelected) bead.scale.setScalar(1.38);
      bead.userData = { pickType: "transit_body", body, lonDeg: lon };
      beadGroup.add(bead);
      state.beadMap.set(body, bead);
      state.pickables.push(bead);

      const glow = makeCachedGlowSprite(col, isSelected ? 0.36 : 0.22, isSelected ? 0.62 : 0.34);
      glow.position.set(focusX, p.y, p.z);
      beadGroup.add(glow);
    }

    // Also include natal diamonds from wheelGroup in pickables so users can tap them.
    for (const child of wheelGroup.children) {
      if (child.userData?.pickType === "natal_body") {
        state.pickables.push(child);
      }
    }
    for (const child of returnPinsGroup.children) {
      if (child.userData?.pickType === "return_pin") {
        state.pickables.push(child);
      }
    }

    // True 3D aspect chords connecting exact positions at focusX.
    if (state.chordMode !== "off" && Array.isArray(state.activeAspects)) {
      const shown = state.activeAspects.slice(0, 14);
      for (const asp of shown) {
        const col = ASPECT_COLORS[asp.aspectName] || GOLD_HEX;
        const rOffA = getBodyStratifyOffset(asp.bodyA);
        const rOffB = asp.isNatalB ? 0.0 : getBodyStratifyOffset(asp.bodyB);
        const pA = projectToCylinder(asp.lonA, focusXBase, state.anchorLonDeg, state.currentMorph, rOffA);
        const pB = projectToCylinder(asp.lonB, focusXBase, state.anchorLonDeg, state.currentMorph, rOffB);

        const tightness = clamp(1.0 - asp.orbDeg / Math.max(asp.maxOrb || 8, 1), 0.25, 1.0);

        if (asp.aspectName === "Conjunction") {
          const midY = (pA.y + pB.y) * 0.5;
          const midZ = (pA.z + pB.z) * 0.5;
          const halo = makeCachedGlowSprite(GOLD_BRIGHT_HEX, 0.25 + tightness * 0.10, 0.22 + tightness * 0.22);
          halo.position.set(focusX, midY, midZ);
          chordGroup.add(halo);

          const hit = new THREE.Mesh(sharedHitGeo, sharedHitMat);
          hit.position.set(focusX, midY, midZ);
          hit.userData = { pickType: "aspect", aspect: asp };
          chordGroup.add(hit);
          state.pickables.push(hit);
        } else {
          const vA = new THREE.Vector3(focusX, pA.y, pA.z);
          const vB = new THREE.Vector3(focusX, pB.y, pB.z);
          const g = new THREE.BufferGeometry().setFromPoints([vA, vB]);
          const m = new THREE.LineBasicMaterial({
            color: col,
            transparent: true,
            opacity: 0.28 + tightness * 0.56,
          });
          const line = new THREE.Line(g, m);
          chordGroup.add(line);

          // Full-length invisible shared cylinder hit mesh scaled per chord (zero GC churn).
          const chordVec = new THREE.Vector3().subVectors(vB, vA);
          const chordLen = chordVec.length();
          if (chordLen > 0.05) {
            const hitCyl = new THREE.Mesh(sharedHitCylinderGeo, sharedHitMat);
            hitCyl.scale.set(1, chordLen, 1);
            hitCyl.position.copy(vA).add(vB).multiplyScalar(0.5);
            hitCyl.quaternion.setFromUnitVectors(
              new THREE.Vector3(0, 1, 0),
              chordVec.normalize()
            );
            hitCyl.userData = { pickType: "aspect", aspect: asp };
            chordGroup.add(hitCyl);
            state.pickables.push(hitCyl);
          }

          const hit = new THREE.Mesh(sharedHitGeo, sharedHitMat);
          hit.position.copy(vA).add(vB).multiplyScalar(0.5);
          hit.userData = { pickType: "aspect", aspect: asp };
          chordGroup.add(hit);
          state.pickables.push(hit);
        }
      }
    }

    state.needsBeadsUpdate = false;
    state.needsChordsUpdate = false;
  }

  function applyMorphTransforms() {
    const morph = state.currentMorph;
    const axialScale = computeAxialScale(morph);
    const trailOpacity = computeTrailOpacity(morph);
    const flatFactor = computeWheelFlatFactor(morph);
    const focusXBase = jdToBaseX(state.focusJdUtc, state.jdStart, state.jdEnd, CYLINDER_LENGTH);
    const focusX = axialScale * focusXBase;

    wheelGroup.position.set(focusX, 0, 0);
    // Fade ALL wheel sprites smoothly: 1.0 in Wheel -> ~0.48 in Helix -> 0.0 by morph 0.84 (zero edge-on pileup in Wave).
    let wheelLabelOpacity = 1.0;
    if (morph <= 0.5) {
      wheelLabelOpacity = 1.0 - (morph / 0.5) * 0.52;
    } else if (morph < 0.84) {
      const t = clamp((morph - 0.5) / 0.34, 0, 1);
      wheelLabelOpacity = 0.48 * (1.0 - t * t * (3.0 - 2.0 * t));
    } else {
      wheelLabelOpacity = 0.0;
    }
    for (const sp of state.wheelLabelSprites) {
      const op = (sp.userData.baseOpacity ?? 0.9) * wheelLabelOpacity;
      sp.material.opacity = op;
      sp.visible = op > 0.015;
    }

    railGroup.scale.set(Math.max(axialScale, 0.0001), 1, 1);
    railGroup.visible = morph > 0.03;
    const railLabelFade = clamp((morph - 0.14) / 0.32, 0, 1);
    for (const sp of state.railLabelSprites) {
      const helixFade = sp.userData.hideInHelix ? smoothstepLocal(0.68, 0.88, morph) : 1.0;
      const nearFocusWheelFade =
        sp.userData.isYearTick && morph >= 0.25 && morph <= 0.72 && Math.abs(sp.userData.baseX - focusXBase) < 1.35
          ? 0.28
          : 1.0;
      const op = (sp.userData.baseOpacity ?? 0.88) * railLabelFade * helixFade * nearFocusWheelFade;
      sp.material.opacity = op;
      sp.visible = op > 0.015;
      // Undo parent X scale so text sprites never squash horizontally!
      sp.scale.x = sp.userData.origScaleX ?? sp.scale.x;
      if (sp.userData.origScaleX === undefined) sp.userData.origScaleX = sp.scale.x;
      sp.scale.x = sp.userData.origScaleX / Math.max(axialScale, 0.05);
      sp.position.x = sp.userData.baseX + (sp.userData.baseOffset || 0) / Math.max(axialScale, 0.1);
    }

    natalRefGroup.scale.set(Math.max(axialScale, 0.0001), 1, 1);
    natalRefGroup.visible = morph > 0.08;

    returnPinsGroup.visible = morph > 0.06;
    for (const child of returnPinsGroup.children) {
      if (child.userData?.baseX !== undefined) {
        const s = getBodyStratifyScale(child.userData.body);
        child.position.set(
          axialScale * child.userData.baseX,
          child.userData.baseY * s,
          child.userData.baseZ * s
        );
      }
    }

    for (const [body, entry] of state.ribbonMap.entries()) {
      entry.uniforms.uAxialScale.value = axialScale;
      entry.uniforms.uStratifyScale.value = getBodyStratifyScale(body);
      entry.uniforms.uWheelFlatFactor.value = flatFactor;
      entry.uniforms.uTrailOpacity.value = trailOpacity;
      entry.uniforms.uShowRx.value = state.showRx ? 1.0 : 0.0;
      entry.uniforms.uCamPos.value.copy(camera.position);
      entry.uniforms.uDimFactor.value =
        state.selectedBody && state.selectedBody !== body
          ? DIM_ALPHA_FACTOR
          : state.scope === "decade" && body === "Jupiter" && !state.selectedBody
            ? 0.56
            : 1.0;
      entry.uniforms.uWidthScale.value = state.width <= 480 ? 0.62 : state.width < 600 ? 0.72 : 1.0;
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

    camera.fov = pose.fovDeg;
    camera.aspect = aspect;
    camera.position.set(tgtX + dirX * finalDist, tgtY + dirY * finalDist, tgtZ + dirZ * finalDist);
    camera.up.set(pose.up.x, pose.up.y, pose.up.z);
    camera.lookAt(tgtX, tgtY, tgtZ);
    camera.updateProjectionMatrix();
    state.lastPose = pose;
  }

  function tick(now) {
    state.rafId = null;
    if (state.suspended) return;

    const t0 = performance.now();

    const damp = 0.16;
    const stepToward = (curr, target, eps = 0.0008) => {
      const diff = target - curr;
      if (Math.abs(diff) <= eps) return { val: target, moved: false };
      return { val: curr + diff * damp, moved: true };
    };

    const mStep = stepToward(state.currentMorph, state.targetMorph, 0.0008);
    const azStep = stepToward(state.currentOrbitAz, state.targetOrbitAz, 0.0008);
    const elStep = stepToward(state.currentOrbitEl, state.targetOrbitEl, 0.0008);
    const zStep = stepToward(state.currentZoom, state.targetZoom, 0.001);
    const fxStep = stepToward(state.currentFocusX, state.targetFocusX, 0.002);

    const anyMoved = mStep.moved || azStep.moved || elStep.moved || zStep.moved || fxStep.moved;
    state.currentMorph = mStep.val;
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
      rebuildBeadsAndChords();
    }

    updateCamera();
    applyMorphTransforms();

    renderer.render(scene, camera);
    state.lastFrameMs = performance.now() - t0;
    state.frameCount += 1;
    state.needsRender = false;

    if (typeof callbacks.onFrame === "function") {
      callbacks.onFrame({
        morph: state.currentMorph,
        width: state.width,
        height: state.height,
        topY: projectWorldPointToCss(state.currentFocusX, CYLINDER_RADIUS, 0).y,
        midY: projectWorldPointToCss(state.currentFocusX, 0, CYLINDER_RADIUS).y,
        botY: projectWorldPointToCss(state.currentFocusX, -CYLINDER_RADIUS, 0).y,
        axisMeta: state.axisMeta,
      });
    }

    if (anyMoved || state.isPlaying || state.needsRender) {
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
    }
    state.needsBeadsUpdate = true;
    state.needsChordsUpdate = true;
    scheduleRender();
  }

  function setDisplayOptions({ showNestedRings, showRx, chordMode, visibleBodies }) {
    if (showNestedRings !== undefined) state.showNestedRings = Boolean(showNestedRings);
    if (showRx !== undefined) state.showRx = Boolean(showRx);
    if (chordMode !== undefined) state.chordMode = chordMode;
    if (visibleBodies !== undefined) {
      state.visibleBodies = new Set(visibleBodies);
      rebuildRibbons();
      rebuildReturnPins();
    }
    state.needsBeadsUpdate = true;
    state.needsChordsUpdate = true;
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
    state.targetOrbitAz = clamp(state.targetOrbitAz + dAz, -Math.PI, Math.PI);
    state.targetOrbitEl = clamp(state.targetOrbitEl + dEl, -1.1, 1.1);
    scheduleRender();
  }

  function setZoom(zoomFactor, immediate = false) {
    state.targetZoom = clamp(zoomFactor, 0.35, 3.2);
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
    scheduleRender();
  }

  function setPlaying(playing) {
    state.isPlaying = Boolean(playing);
    if (state.isPlaying) {
      scheduleRender();
    } else if (!state.needsRender && state.rafId !== null) {
      cancelAnimationFrame(state.rafId);
      state.rafId = null;
    }
  }

  function setSuspended(suspended) {
    state.suspended = Boolean(suspended);
    if (state.suspended && state.rafId !== null) {
      cancelAnimationFrame(state.rafId);
      state.rafId = null;
    } else if (!state.suspended) {
      scheduleRender();
    }
  }

  function pickAtClientPoint(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), camera);
    const hits = raycaster.intersectObjects(state.pickables, false);
    if (hits.length === 0) return null;
    return hits[0].object.userData || null;
  }

  function projectWorldPointToCss(x, y, z) {
    const v = new THREE.Vector3(x, y, z).project(camera);
    return {
      x: (v.x * 0.5 + 0.5) * state.width,
      y: (-v.y * 0.5 + 0.5) * state.height,
      z: v.z,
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
      axialScale: ax,
      zoom: state.currentZoom,
      cameraPos: { x: camera.position.x, y: camera.position.y, z: camera.position.z },
      fovDeg: camera.fov,
      drawCalls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      activeBodies: Array.from(state.ribbonMap.keys()),
      chordCount: state.activeAspects.length,
      returnPinCount: state.returns.length,
      lastFrameMs: state.lastFrameMs,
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
    }
    disposeGroup(dustGroup);
    disposeGroup(railGroup);
    disposeGroup(natalRefGroup);
    disposeGroup(ribbonGroup);
    disposeGroup(returnPinsGroup, sharedGeoSet, sharedMatSet);
    disposeGroup(wheelGroup, sharedGeoSet, sharedMatSet);
    disposeGroup(chordGroup, sharedGeoSet, sharedMatSet);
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
    setMorph,
    nudgeOrbit,
    setZoom,
    setFocusX,
    getZoom: () => state.targetZoom,
    getMorph: () => state.targetMorph,
    panFocusX,
    resetView,
    setPlaying,
    setSuspended,
    pickAtClientPoint,
    getDebugState,
    dispose,
  };
}
