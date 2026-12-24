/**
 * Map of the Heavens — Track 3 Dynamic Stereographic Layout & Typography Renderer
 * ===============================================================================
 * Browser WebGL / Three.js integrator module (imports Three.js from `../../../vendor/three.module.js`).
 *
 * Plugs directly into Track 2's `engine.js` via `createLayoutRenderer(scene, sharedMaterials, zState)`:
 *   - Manages exact 19-layer monotonic Z-stack placement & `renderOrder` for:
 *       graticule, boundaries,
 *       gc_meridian_ko, gc_meridian,
 *       gc_equator_ko, gc_equator,
 *       gc_ecliptic_ko, gc_ecliptic,
 *       neatline (double neatline, double circular rims, 72 horizon ticks, Zenith reticle),
 *       text_knockouts (soft-feathered cotton-rag micro-knockout pills),
 *       typography (mobile-safe 2048x2048 supersampled EB Garamond metallic 22k foil PBR atlas).
 *   - Zero per-frame VBO churn: reuses existing BufferAttribute typed arrays in-place via
 *     `array.set(...)` + `setDrawRange(...)`, growing with 25% headroom only when needed.
 *   - Full OBB `pick(xM, yM)` hit-testing across all placed sky labels (constellations incl.
 *     PUPPIS, Moon, Saturn, Zenith, Pole Star, Milky Way, Ecliptic, Equator).
 *   - Syncs `uFocusActive` + `uFocusTex` cleanly with Track 2 via `sharedMaterials.focusActive`,
 *     `setFocusActive(v)`, and `onPresetChange(s, zStack, renderContext)`.
 */

import * as THREE from "../../../vendor/three.module.js";
import {
  computeLayerZState,
  ENTITY_SLOTS,
  MAUI_BENCHMARK,
  SHEET,
  uvToMeters,
} from "../contracts.js";
import {
  buildArcTextSpec,
  buildSheetFrame,
  buildCompleteFrameGeometryData,
} from "./frame-geometry.js";
import {
  FOCUS_FONT_MAX_BOOST,
  composeLabelRenderScale,
  stepFocusProgress,
} from "./focus-typography.js";
import {
  buildAllGreatCircleBands,
  buildRailroadBandMeshesData,
  buildGraticuleData,
  buildSubGraticuleData,
  buildBoundariesData,
} from "./great-circles.js";
import {
  solveSkyLabels,
  pointToObbDistM,
  getStarLabelZoomTier,
  clampMapTextScale,
  parseMapTextScaleOrNull,
  normalizeSkyDetailMode,
  normalizeVeiledHighlights,
  computeLeaderLineSegment,
  MAP_TEXT_SCALE_DEFAULT,
} from "./label-solver.js";
import {
  DEEP_SKY_TYPES,
  getDeepSkyMarkerRadiusM,
} from "../data/deep-sky-catalog.js";
import {
  buildFocusedOrbitPlan,
  evaluateFocusedOrbitLabels,
} from "./focused-orbit-solver.js";
import {
  loadTypographyFonts,
  createTextAtlas,
  createTypographyMaterial,
  createDynamicTextBatch,
  DYNAMIC_LABEL_IDS,
  getRoleTintPaletteForPreset,
} from "./text-atlas.js";
import { toFiniteNumberOrNull } from "../ephemeris/compass-engine.js";
import {
  createKnockoutLayer,
  createFallbackPaperKnockoutMaterial,
} from "./knockout-layer.js";

/**
 * Pure engraved astronomical marker geometry builder for visible Deep-Sky Objects
 * (Galaxies: tilted Herschel oval + core cross; Nebulae: open-corner SkyAtlas square
 * reticle; Clusters: dashed circular ring + center cross).
 * Pure math, zero DOM/WebGL dependencies so Node tests can verify every segment!
 */
export function buildDeepSkyMarkersData(deepSkyObjects = []) {
  if (!Array.isArray(deepSkyObjects) || deepSkyObjects.length === 0) {
    return {
      positions: new Float32Array(0),
      entityIndices: new Float32Array(0),
      segmentCount: 0,
    };
  }
  const pos = [];
  const ent = [];
  const pushSeg = (x0, y0, x1, y1, eid) => {
    pos.push(x0, y0, 0, x1, y1, 0);
    ent.push(eid, eid);
  };

  for (let i = 0; i < deepSkyObjects.length; i++) {
    const dso = deepSkyObjects[i];
    if (!dso) continue;
    const cx = toFiniteNumberOrNull(dso.xM);
    const cy = toFiniteNumberOrNull(dso.yM);
    if (cx === null || cy === null) continue;
    const r = toFiniteNumberOrNull(dso.markerRadiusM) ?? getDeepSkyMarkerRadiusM(dso.type);
    const eid = toFiniteNumberOrNull(dso.entityIndex) ?? ENTITY_SLOTS.BACKGROUND;

    if (dso.type === DEEP_SKY_TYPES.GALAXY) {
      // Classic engraved tilted elliptical galaxy emblem + tiny core cross
      const a = r * 1.12;
      const b = r * 0.50;
      const tilt = 28 * (Math.PI / 180);
      const ct = Math.cos(tilt);
      const st = Math.sin(tilt);
      const nSeg = 20;
      for (let k = 0; k < nSeg; k++) {
        const t0 = (2 * Math.PI * k) / nSeg;
        const t1 = (2 * Math.PI * ((k + 1) % nSeg)) / nSeg;
        const lx0 = a * Math.cos(t0), ly0 = b * Math.sin(t0);
        const lx1 = a * Math.cos(t1), ly1 = b * Math.sin(t1);
        pushSeg(
          cx + lx0 * ct - ly0 * st, cy + lx0 * st + ly0 * ct,
          cx + lx1 * ct - ly1 * st, cy + lx1 * st + ly1 * ct,
          eid,
        );
      }
      const core = r * 0.24;
      pushSeg(cx - core, cy, cx + core, cy, eid);
      pushSeg(cx, cy - core, cx, cy + core, eid);
    } else if (dso.type === DEEP_SKY_TYPES.NEBULA) {
      // Classic engraved open-corner square nebula reticle + inner diamond
      const s = r * 0.88;
      const leg = s * 0.52;
      // 4 open corner brackets
      pushSeg(cx - s, cy + s, cx - s + leg, cy + s, eid);
      pushSeg(cx - s, cy + s, cx - s, cy + s - leg, eid);
      pushSeg(cx + s, cy + s, cx + s - leg, cy + s, eid);
      pushSeg(cx + s, cy + s, cx + s, cy + s - leg, eid);
      pushSeg(cx - s, cy - s, cx - s + leg, cy - s, eid);
      pushSeg(cx - s, cy - s, cx - s, cy - s + leg, eid);
      pushSeg(cx + s, cy - s, cx + s - leg, cy - s, eid);
      pushSeg(cx + s, cy - s, cx + s, cy - s + leg, eid);
      // Inner diamond
      const d = r * 0.36;
      pushSeg(cx, cy + d, cx + d, cy, eid);
      pushSeg(cx + d, cy, cx, cy - d, eid);
      pushSeg(cx, cy - d, cx - d, cy, eid);
      pushSeg(cx - d, cy, cx, cy + d, eid);
    } else {
      // Star cluster: classic engraved dashed circular ring + center cross
      const cr = r * 0.86;
      const nDashes = 10;
      for (let k = 0; k < nDashes; k++) {
        const a0 = (2 * Math.PI * k) / nDashes;
        const a1 = a0 + (2 * Math.PI * 0.52) / nDashes;
        pushSeg(
          cx + cr * Math.cos(a0), cy + cr * Math.sin(a0),
          cx + cr * Math.cos(a1), cy + cr * Math.sin(a1),
          eid,
        );
      }
      const tick = r * 0.28;
      pushSeg(cx - tick, cy, cx + tick, cy, eid);
      pushSeg(cx, cy - tick, cx, cy + tick, eid);
    }
  }

  return {
    positions: new Float32Array(pos),
    entityIndices: new Float32Array(ent),
    segmentCount: pos.length / 6,
  };
}

/**
 * Pure dynamic aperture-zoom typography legibility scaler.
 * - At zoom <= 1.0: stays 1.0 (never shrinks below legibility at 1.0x).
 * - At zoom > 1.0: scales smoothly inversely/sub-linearly (`1 / zoom^exp`) so
 *   labels stay crisp and readable without ballooning into giant text at 2.4x!
 */
export function computeApertureLabelScale(zoom, { isAstroLabel = true } = {}) {
  const safeZoom = toFiniteNumberOrNull(zoom);
  const z = safeZoom === null ? 1.0 : Math.max(0.5, Math.min(10.0, safeZoom));
  if (z <= 1.0) return 1.0;
  const exp = isAstroLabel ? 0.72 : 0.55;
  const minScale = isAstroLabel ? 0.18 : 0.22;
  return Math.max(minScale, Math.min(1.0, 1.0 / Math.pow(z, exp)));
}

function wrapSigned180(deg) {
  let d = ((deg + 180) % 360 + 360) % 360 - 180;
  if (Object.is(d, -0)) d = 0;
  return d;
}

function angularDeltaDeg(a, b) {
  let d = Math.abs((((a - b) % 360) + 360) % 360);
  if (d > 180) d = 360 - d;
  return d;
}

/**
 * Pure upright rotating in-sky label angle solver.
 *
 * - Strictly obeys Law 2 (`toFiniteNumberOrNull` on `baseAngleDeg` & `bearingDeg`).
 * - When `bearingDeg === null` or `|bearingDeg| < 0.01`, returns `baseAngleDeg ?? 0`.
 * - When `followTangent === false` (horizontal sky labels: constellations, planets,
 *   natal labels, stars, zenith/pole/special labels): rotates quad in world XY by
 *   `+bearingDeg` so when `orthoCam.up = (-sin(bearRad), cos(bearRad), 0)` rotates
 *   the camera, the label renders 100% horizontally upright on screen (`screenAngle = 0°`).
 * - When `followTangent === true` (line-following labels like EQUATOR, ECLIPTIC,
 *   MILKY WAY, meridian_deg, great_circle_deg): stays aligned with its curve tangent
 *   and flips `+180°` whenever `wrapSigned180(base - bearing)` exceeds `±90°` so
 *   text never renders upside-down!
 */
export function computeUprightLabelAngleDeg(baseAngleDeg, bearingDeg, { followTangent = false } = {}) {
  const base = toFiniteNumberOrNull(baseAngleDeg) ?? 0;
  const bearing = toFiniteNumberOrNull(bearingDeg);
  if (bearing === null || Math.abs(bearing) < 0.01) {
    return base;
  }
  if (followTangent) {
    const screenAngle = wrapSigned180(base - bearing);
    if (screenAngle > 90 || screenAngle < -90) {
      return base + 180;
    }
    return base;
  }
  return base + bearing;
}

function shouldLabelFollowTangent(l) {
  if (!l) return false;
  return (
    l.category === "great_circle" ||
    l.category === "great_circle_label" ||
    l.category === "great_circle_deg" ||
    l.category === "meridian_deg"
  );
}

/**
 * Orient curved outer horizon arcs (`NORTH/SOUTH/EAST/WEST HORIZON`) so they
 * remain left-to-right and right-side-up with exact EB Garamond kerning and
 * word spacing under any compass bearing rotation.
 */
export function orientHorizonArcUpright(arc, bearingDeg) {
  if (!arc || !Array.isArray(arc.chars) || arc.chars.length === 0) return arc;
  const bearing = toFiniteNumberOrNull(bearingDeg);
  if (bearing === null || Math.abs(bearing) < 0.01) return arc;
  const chars = arc.chars;
  const mid = chars[Math.floor(chars.length / 2)];
  const midAngle = toFiniteNumberOrNull(mid?.angleDeg) ?? 0;
  const screenAngle = wrapSigned180(midAngle - bearing);
  if (screenAngle >= -90 && screenAngle <= 90) return arc;
  // Rebuild the arc via buildArcTextSpec with inverted `clockwise` so word spaces and glyph
  // advance widths are re-computed authentically along the exact same arc!
  if (typeof arc.text === "string" && arc.text.length > 0 && Number.isFinite(arc.radiusM) && Number.isFinite(arc.midAngleDeg)) {
    return buildArcTextSpec({
      id: arc.id,
      text: arc.text,
      centerXM: arc.centerXM,
      centerYM: arc.centerYM,
      radiusM: arc.radiusM,
      midAngleDeg: arc.midAngleDeg,
      sizeMm: arc.sizeMm,
      tracking: arc.tracking,
      clockwise: !arc.clockwise,
      fontStyle: arc.fontStyle,
      opacity: arc.opacity,
      entityIndex: arc.entityIndex,
    });
  }
  return arc;
}

// ---------------------------------------------------------------------------
// Zero-VBO-Churn In-Place Geometry Updaters (Reuses BufferAttributes in-place!)
// ---------------------------------------------------------------------------
function updateOrGrowFloatAttr(geom, name, incoming, itemSize, dynamic = true) {
  const existing = geom.getAttribute(name);
  if (existing && existing.array.length >= incoming.length) {
    existing.array.set(incoming, 0);
    existing.needsUpdate = true;
    return;
  }
  const cap = dynamic ? Math.max(incoming.length, Math.ceil(incoming.length * 1.25)) : incoming.length;
  // Ensure capacity is a clean multiple of itemSize
  const alignedCap = Math.ceil(cap / itemSize) * itemSize;
  const buf = new Float32Array(alignedCap);
  buf.set(incoming, 0);
  const attr = new THREE.BufferAttribute(buf, itemSize);
  if (dynamic) attr.setUsage(THREE.DynamicDrawUsage);
  geom.setAttribute(name, attr);
}

function updateOrGrowIndex(geom, incoming, dynamic = true) {
  const existing = geom.getIndex();
  if (existing && existing.array.length >= incoming.length) {
    existing.array.set(incoming, 0);
    existing.needsUpdate = true;
    return;
  }
  const cap = dynamic ? Math.max(incoming.length, Math.ceil(incoming.length * 1.25)) : incoming.length;
  const buf = new Uint32Array(cap);
  buf.set(incoming, 0);
  const attr = new THREE.BufferAttribute(buf, 1);
  if (dynamic) attr.setUsage(THREE.DynamicDrawUsage);
  geom.setIndex(attr);
}

function rawToBufferGeometry(raw, existingGeom = null, dynamic = true) {
  const geom = existingGeom || new THREE.BufferGeometry();
  if (!raw || !raw.positions || raw.positions.length === 0) {
    geom.setDrawRange(0, 0);
    return geom;
  }
  updateOrGrowFloatAttr(geom, "position", raw.positions, 3, dynamic);
  if (raw.normals) updateOrGrowFloatAttr(geom, "normal", raw.normals, 3, dynamic);
  if (raw.uvs) updateOrGrowFloatAttr(geom, "uv", raw.uvs, 2, dynamic);
  if (raw.entityIndices) updateOrGrowFloatAttr(geom, "aEntityIndex", raw.entityIndices, 1, dynamic);
  if (raw.indices) {
    updateOrGrowIndex(geom, raw.indices, dynamic);
    geom.setDrawRange(0, raw.indices.length);
  } else {
    geom.setDrawRange(0, raw.positions.length / 3);
  }
  geom.computeBoundingSphere();
  return geom;
}

function lineDataToBufferGeometry(data, existingGeom = null, dynamic = true) {
  const geom = existingGeom || new THREE.BufferGeometry();
  if (!data || !data.positions || data.positions.length === 0) {
    geom.setDrawRange(0, 0);
    return geom;
  }
  updateOrGrowFloatAttr(geom, "position", data.positions, 3, dynamic);
  updateOrGrowFloatAttr(geom, "aEntityIndex", data.entityIndices, 1, dynamic);
  geom.setDrawRange(0, data.positions.length / 3);
  geom.computeBoundingSphere();
  return geom;
}

// ---------------------------------------------------------------------------
// Focus-Aware Fallback Materials (Beveled Ink/Gold Foil + Quiet Linework)
// ---------------------------------------------------------------------------
function createDefaultFocusTex() {
  const data = new Float32Array(ENTITY_SLOTS.MAX_ENTITIES).fill(1.0);
  const tex = new THREE.DataTexture(data, ENTITY_SLOTS.MAX_ENTITIES, 1, THREE.RedFormat, THREE.FloatType);
  tex.needsUpdate = true;
  return tex;
}

function createFocusBevelMaterial({
  focusTex,
  focusActive = null,
  color = 0xe8dec6,
  specColor = 0xfff3d4,
  metalness = 0.08,
  roughness = 0.52,
  opacity = 1.0,
  minFocus = 0.0,
  lightDir = new THREE.Vector3(-0.45, 0.55, 0.70).normalize(),
} = {}) {
  const focusActiveUniform = (focusActive && typeof focusActive === "object" && "value" in focusActive)
    ? focusActive
    : { value: Number(focusActive) || 0.0 };

  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    depthTest: true,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    uniforms: {
      uFocusTex: { value: focusTex },
      uFocusActive: focusActiveUniform,
      uColor: { value: new THREE.Color(color) },
      uSpecColor: { value: new THREE.Color(specColor) },
      uMetalness: { value: metalness },
      uRoughness: { value: roughness },
      uOpacity: { value: opacity },
      uMinFocus: { value: minFocus },
      uLightDir: { value: lightDir.clone().normalize() },
    },
    vertexShader: /* glsl */ `
      attribute float aEntityIndex;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying float vEntityIndex;

      void main() {
        vEntityIndex = aEntityIndex;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uFocusTex;
      uniform float uFocusActive;
      uniform vec3 uColor;
      uniform vec3 uSpecColor;
      uniform float uMetalness;
      uniform float uRoughness;
      uniform float uOpacity;
      uniform float uMinFocus;
      uniform vec3 uLightDir;

      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying float vEntityIndex;

      void main() {
        float uIdx = (clamp(floor(vEntityIndex + 0.5), 0.0, 255.0) + 0.5) / 256.0;
        float rawFocus = texture2D(uFocusTex, vec2(uIdx, 0.5)).r;
        float focusW = max(uMinFocus, mix(1.0, rawFocus, clamp(uFocusActive, 0.0, 1.0)));

        vec3 N = normalize(vWorldNormal);
        vec3 L = normalize(uLightDir);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 H = normalize(L + V);

        float ndl = max(dot(N, L), 0.0);
        float ndh = max(dot(N, H), 0.0);
        float shininess = mix(16.0, 96.0, 1.0 - clamp(uRoughness, 0.05, 0.95));
        float spec = pow(max(ndh, 1e-4), shininess) * mix(0.20, 1.25, uMetalness);

        float boost = max(1.0, focusW);
        vec3 col = uColor * (1.0 - uMetalness * 0.72) * (0.64 + 0.40 * ndl) * boost + uSpecColor * spec * boost;
        float alpha = clamp(uOpacity * min(1.0, focusW), 0.0, 1.0);
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(max(col, vec3(0.0)), alpha);
      }
    `,
  });
}

function createFocusLineMaterial({
  focusTex,
  focusActive = null,
  color = 0x3b3934,
  opacity = 0.72,
} = {}) {
  const focusActiveUniform = (focusActive && typeof focusActive === "object" && "value" in focusActive)
    ? focusActive
    : { value: Number(focusActive) || 0.0 };

  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    uniforms: {
      uFocusTex: { value: focusTex },
      uFocusActive: focusActiveUniform,
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
    },
    vertexShader: /* glsl */ `
      attribute float aEntityIndex;
      varying float vEntityIndex;
      void main() {
        vEntityIndex = aEntityIndex;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uFocusTex;
      uniform float uFocusActive;
      uniform vec3 uColor;
      uniform float uOpacity;
      varying float vEntityIndex;

      void main() {
        float uIdx = (clamp(floor(vEntityIndex + 0.5), 0.0, 255.0) + 0.5) / 256.0;
        float rawFocus = texture2D(uFocusTex, vec2(uIdx, 0.5)).r;
        float focusAmt = clamp(uFocusActive, 0.0, 1.0);
        float focusW = mix(1.0, rawFocus, focusAmt);
        float dimMult = mix(1.0, mix(0.45, 1.0, clamp(rawFocus, 0.0, 1.0)), focusAmt);
        float alpha = clamp(uOpacity * min(1.0, focusW) * dimMult, 0.0, 1.0);
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(uColor * max(1.0, focusW), alpha);
      }
    `,
  });
}

// ---------------------------------------------------------------------------
// Main Layout Renderer Factory
// ---------------------------------------------------------------------------
export function createLayoutRenderer(scene, sharedMaterials = {}, initialZState = null, options = {}) {
  const root = new THREE.Group();
  root.name = "heavens_layout_root";
  scene.add(root);

  const zState = initialZState || computeLayerZState(options.emboss ?? 1.0);
  const focusTex = sharedMaterials.focusTex || createDefaultFocusTex();
  const focusActiveRef = (sharedMaterials.focusActive && typeof sharedMaterials.focusActive === "object" && "value" in sharedMaterials.focusActive)
    ? sharedMaterials.focusActive
    : { value: Number(sharedMaterials.focusActive) || 0.0 };
  const lightDir = sharedMaterials.lightDir || new THREE.Vector3(-0.45, 0.55, 0.70).normalize();

  const ownedMaterials = [];
  function trackMat(m) { ownedMaterials.push(m); return m; }

  const matFrame = sharedMaterials.frameMetal || trackMat(createFocusBevelMaterial({
    focusTex, focusActive: focusActiveRef, color: 0xe8dec6, specColor: 0xfff3d4, metalness: 0.12, roughness: 0.48, minFocus: 0.62, lightDir,
  }));
  const matZenith = sharedMaterials.heroMetal || trackMat(createFocusBevelMaterial({
    focusTex, focusActive: focusActiveRef, color: 0xe8dec6, specColor: 0xfff3d4, metalness: 0.16, roughness: 0.42, minFocus: 0.0, lightDir,
  }));
  const matGcLight = sharedMaterials.greatCircleLight || trackMat(createFocusBevelMaterial({
    focusTex, focusActive: focusActiveRef, color: 0xe8dec6, specColor: 0xfff3d4, metalness: 0.12, roughness: 0.48, minFocus: 0.0, lightDir,
  }));
  const matGcRails = sharedMaterials.greatCircleRails || trackMat(createFocusBevelMaterial({
    focusTex, focusActive: focusActiveRef, color: 0xc4bba6, specColor: 0xf7ebd2, metalness: 0.10, roughness: 0.55, minFocus: 0.0, lightDir,
  }));
  const matGcDark = sharedMaterials.paperKnockout || trackMat(createFallbackPaperKnockoutMaterial({
    focusTex, focusActive: focusActiveRef, paperColor: 0x181817,
  }));
  const matGcKnockout = sharedMaterials.paperKnockout || matGcDark;

  const matGraticule = sharedMaterials.graticule || trackMat(createFocusLineMaterial({
    focusTex, focusActive: focusActiveRef, color: 0x45433d, opacity: 0.55,
  }));
  const matSubGraticule = sharedMaterials.subGraticule || trackMat(createFocusLineMaterial({
    focusTex, focusActive: focusActiveRef, color: 0x45433d, opacity: 0.24,
  }));
  const matBoundaries = sharedMaterials.boundaries || trackMat(createFocusLineMaterial({
    focusTex, focusActive: focusActiveRef, color: 0x524f47, opacity: 0.62,
  }));

  // Dual-Atlas 60fps Typography Architecture:
  //   1. Main Static Atlas (4096x4096 desktop / 2048x2048 mobile, mipmapped, uploaded ONCE -> 0.00 MB/sec during playback!)
  //      holds all constellations, arched title single-char glyphs, natal lines, planets & colophon.
  //   2. Tiny Dynamic Mini-Atlas (1024x256, 1 MB, generateMipmaps: false -> < 0.3 ms upload!)
  //      holds ONLY per-minute changing clock/LST, Moon phase %, and live star counts!
  const textAtlas = createTextAtlas({
    atlasSize: options.atlasSize,
    transientBandH: 0,
    pxPerMm: options.pxPerMm,
  });
  const dynTextAtlas = createTextAtlas({
    atlasWidth: 2048,
    atlasHeight: 512,
    transientBandH: 0,
    generateMipmaps: false,
    pxPerMm: options.pxPerMm ? Math.min(11.0, options.pxPerMm) : 10.5,
  });
  const metersPerPixelRef = sharedMaterials.metersPerPixel || null;
  const collarMetersPerPixelRef = sharedMaterials.collarMetersPerPixel || metersPerPixelRef;
  const matTypography = sharedMaterials.typography || trackMat(createTypographyMaterial({
    atlas: textAtlas,
    focusTex,
    focusActive: focusActiveRef,
    inkColor: 0xd9cfb8,
    specColor: 0xfff3d4,
    metalness: 0.06,
    roughness: 0.62,
    inkHdrCap: 0.78,
    bevelHdrBoost: 1.0,
    lightDir,
    emboss: options.emboss ?? 1.0,
    metersPerPixel: metersPerPixelRef,
  }));
  const matDynTypography = trackMat(createTypographyMaterial({
    atlas: dynTextAtlas,
    focusTex,
    focusActive: focusActiveRef,
    inkColor: 0xd9cfb8,
    specColor: 0xfff3d4,
    metalness: 0.06,
    roughness: 0.62,
    inkHdrCap: 0.78,
    bevelHdrBoost: 1.0,
    lightDir,
    emboss: options.emboss ?? 1.0,
    metersPerPixel: metersPerPixelRef,
  }));
  // Locked-aperture horizon degree numerals (15°..345°) & curved cardinals (NORTH/EAST/SOUTH/WEST HORIZON):
  // reuses the exact same EB Garamond atlas & PBR shading with useFocus: false (dedicated uFocusActive = 0)
  // and zoom-invariant collarMetersPerPixel so outer rim typography matches 1.0x 1:1 across 1x..10x zoom!
  const lockedHorizonFocusActive = { value: 0.0 };
  const matLockedHorizonTypography = trackMat(createTypographyMaterial({
    atlas: textAtlas,
    focusTex,
    focusActive: lockedHorizonFocusActive,
    inkColor: 0xd9cfb8,
    specColor: 0xfff3d4,
    metalness: 0.06,
    roughness: 0.62,
    inkHdrCap: 0.78,
    bevelHdrBoost: 1.0,
    lightDir,
    emboss: options.emboss ?? 1.0,
    metersPerPixel: collarMetersPerPixelRef,
  }));
  matLockedHorizonTypography.userData.ignoreFocusActive = true;

  const textBatch = createDynamicTextBatch(options.maxTextQuads ?? 1024);
  const textMesh = new THREE.Mesh(textBatch.geometry, matTypography);
  textMesh.name = "heavens_typography";
  textMesh.frustumCulled = false;
  root.add(textMesh);

  const dynTextBatch = createDynamicTextBatch(64);
  const dynTextMesh = new THREE.Mesh(dynTextBatch.geometry, matDynTypography);
  dynTextMesh.name = "heavens_typography_dynamic";
  dynTextMesh.frustumCulled = false;
  root.add(dynTextMesh);

  const lockedHorizonTextBatch = createDynamicTextBatch(128);
  const lockedHorizonTextMesh = new THREE.Mesh(lockedHorizonTextBatch.geometry, matLockedHorizonTypography);
  lockedHorizonTextMesh.name = "Locked_Aperture_Horizon_Typography";
  lockedHorizonTextMesh.frustumCulled = false;
  let lockedHorizonBuiltSpec = null;
  let lockedHorizonAtlasEpoch = -1;
  let lockedHorizonFontsReady = false;

  function syncLockedHorizonTypography(force = false) {
    const curEpoch = textAtlas.getStaticEpoch ? textAtlas.getStaticEpoch() : 0;
    if (
      !force &&
      lockedHorizonBuiltSpec === currentFrameSpec &&
      lockedHorizonAtlasEpoch === curEpoch &&
      lockedHorizonFontsReady === fontsReady
    ) {
      return;
    }
    const cx = SHEET.discCxM;
    const cy = SHEET.discCyM;
    // Offset locked collar typography outward by +0.0004 m (placing numerals & N/E/W cardinals at
    // outerRimRM + 0.0040 m) for crisp clearance beyond vernierHairRim (+0.0016 m) and cardinal ticks (+0.0020 m).
    const LOCKED_HORIZON_RADIAL_PAD_M = 0.0004;
    const shiftOutward = (xM, yM) => {
      const lx = xM - cx;
      const ly = yM - cy;
      const r = Math.hypot(lx, ly);
      if (r <= 1e-6) return { xM: lx, yM: ly };
      const scale = (r + LOCKED_HORIZON_RADIAL_PAD_M) / r;
      return { xM: lx * scale, yM: ly * scale };
    };
    const bearingForHorizon = layoutMode === "stage" ? currentCompassBearingDeg : null;
    const centeredNumerals = (currentFrameSpec.horizonNumerals || []).map((n) => {
      const shifted = shiftOutward(n.xM, n.yM);
      return {
        ...n,
        xM: shifted.xM,
        yM: shifted.yM,
        angleDeg: bearingForHorizon !== null
          ? computeUprightLabelAngleDeg(n.angleDeg, bearingForHorizon, { followTangent: true })
          : n.angleDeg,
        minFocus: 1.0,
      };
    });
    const centeredHorizonArcs = (currentFrameSpec.horizonLabels || []).map((rawArc) => {
      const arc = bearingForHorizon !== null ? orientHorizonArcUpright(rawArc, bearingForHorizon) : rawArc;
      const baseRadius = toFiniteNumberOrNull(arc.radiusM);
      return {
        ...arc,
        centerXM: (arc.centerXM ?? cx) - cx,
        centerYM: (arc.centerYM ?? cy) - cy,
        radiusM: baseRadius !== null ? baseRadius + LOCKED_HORIZON_RADIAL_PAD_M : arc.radiusM,
        chars: (arc.chars || []).map((ch) => {
          const shifted = shiftOutward(ch.xM, ch.yM);
          return {
            ...ch,
            xM: shifted.xM,
            yM: shifted.yM,
          };
        }),
      };
    });
    lockedHorizonTextBatch.update(centeredNumerals, centeredHorizonArcs, textAtlas);
    lockedHorizonBuiltSpec = currentFrameSpec;
    lockedHorizonAtlasEpoch = textAtlas.getStaticEpoch ? textAtlas.getStaticEpoch() : curEpoch;
    lockedHorizonFontsReady = fontsReady;
  }

  // Soft-Feathered Paper Micro-Knockout Pill Layer (prefers Track 2's `sharedMaterials.textKnockout`)
  const knockoutLayer = createKnockoutLayer({
    sharedMaterials,
    focusTex,
    focusActive: focusActiveRef,
    maxPills: options.maxKnockoutPills ?? 256,
  });
  root.add(knockoutLayer.mesh);

  // Static Frame Geometry (Double Neatline + Double Horizon Rim + 72 Ticks + Zenith Reticle)
  let currentFrameSpec = buildSheetFrame({
    locationName: MAUI_BENCHMARK.locationName,
    titleLocation: MAUI_BENCHMARK.titleLocation,
    latDeg: MAUI_BENCHMARK.latDeg,
    lonDeg: MAUI_BENCHMARK.lonDeg,
    dateStr: MAUI_BENCHMARK.dateStr,
    timeStr: MAUI_BENCHMARK.timeStr,
    tzLabel: MAUI_BENCHMARK.tzLabel,
    lstDeg: MAUI_BENCHMARK.expected.lstDeg,
    starCounts: MAUI_BENCHMARK.expected.starCounts,
  });

  const frameData = buildCompleteFrameGeometryData(currentFrameSpec);
  const neatlineGeom = rawToBufferGeometry(frameData.neatlineMerged || frameData.frameMerged, null, false);
  const neatlineMesh = new THREE.Mesh(neatlineGeom, matFrame);
  neatlineMesh.name = "heavens_neatline_rect";
  root.add(neatlineMesh);

  const horizonRimGeom = rawToBufferGeometry(frameData.horizonRimMerged, null, false);
  const horizonRimMesh = new THREE.Mesh(horizonRimGeom, matFrame);
  horizonRimMesh.name = "heavens_horizon_rim";
  root.add(horizonRimMesh);

  const zenithGeom = rawToBufferGeometry(frameData.zenithMerged, null, false);
  const zenithMesh = new THREE.Mesh(zenithGeom, matZenith);
  zenithMesh.name = "heavens_zenith_reticle";
  root.add(zenithMesh);

  const natalRulesGeom = rawToBufferGeometry(frameData.natalRulesMerged, null, false);
  const natalRulesMesh = new THREE.Mesh(natalRulesGeom, matFrame);
  natalRulesMesh.name = "heavens_natal_cartouche_rules";
  root.add(natalRulesMesh);

  let layoutMode = "plate"; // "plate" (16x20 poster sheet, default) | "stage" (full-screen sky circle)
  neatlineMesh.visible = layoutMode === "plate";
  natalRulesMesh.visible = layoutMode === "plate" && (currentFrameSpec.natalLabels?.length || 0) > 0;
  let showSkyLabels = true;
  let showConstellationLabels = true;
  let showStarLabels = true;
  let constellationLabelMode = "all"; // "all" | "focused_only" | "zodiac_and_focused" | "none"
  let zodiacEntityIds = new Set();
  let focusedEntityIds = new Set();
  let focusedPlanKey = "";
  let latestSkyStateRef = null;
  let focusedOrbitPlan = null;
  let focusedOrbitTimeSec = 0.0;
  let enableFocusedOrbit = false; // Rock-steady locked exterior placement (ZERO label jitter/bounce!)

  // Dynamic Layer Meshes: Graticule, 5° Zoom Sub-Graticule, Boundaries, and 3 Staggered Railroad Bands + Knockouts
  const graticuleLines = new THREE.LineSegments(new THREE.BufferGeometry(), matGraticule);
  graticuleLines.name = "heavens_graticule";
  graticuleLines.frustumCulled = false;
  root.add(graticuleLines);

  const subGraticuleLines = new THREE.LineSegments(new THREE.BufferGeometry(), matSubGraticule);
  subGraticuleLines.name = "heavens_sub_graticule";
  subGraticuleLines.frustumCulled = false;
  subGraticuleLines.visible = false;
  root.add(subGraticuleLines);
  let gridLayerVisible = true;

  const boundaryLines = new THREE.LineSegments(new THREE.BufferGeometry(), matBoundaries);
  boundaryLines.name = "heavens_boundaries";
  boundaryLines.frustumCulled = false;
  root.add(boundaryLines);

  // Delicate copperplate leader hairlines connecting displaced planets, stars, deep-sky objects & constellations to their exact targets
  const matPlanetLeaders = trackMat(createFocusLineMaterial({
    focusTex, focusActive: focusActiveRef, color: 0xe6d4a8, opacity: 0.68,
  }));
  const planetLeaderLines = new THREE.LineSegments(new THREE.BufferGeometry(), matPlanetLeaders);
  planetLeaderLines.name = "heavens_planet_leaders";
  planetLeaderLines.frustumCulled = false;
  root.add(planetLeaderLines);

  // Subtle engraved galactic / nebula / cluster reticle markers for Deep Sky mode
  const matDeepSkyMarkers = trackMat(createFocusLineMaterial({
    focusTex, focusActive: focusActiveRef, color: 0xc8d4ff, opacity: 0.78,
  }));
  const deepSkyMarkerLines = new THREE.LineSegments(new THREE.BufferGeometry(), matDeepSkyMarkers);
  deepSkyMarkerLines.name = "heavens_deep_sky_markers";
  deepSkyMarkerLines.frustumCulled = false;
  deepSkyMarkerLines.visible = false;
  root.add(deepSkyMarkerLines);

  let mapTextScale = clampMapTextScale(options.mapTextScale, MAP_TEXT_SCALE_DEFAULT);
  let skyDetailMode = normalizeSkyDetailMode(options.skyDetailMode ?? "full");
  let deepSkyEnabled = options.deepSkyEnabled !== undefined
    ? Boolean(options.deepSkyEnabled)
    : (skyDetailMode === "deep");
  let veiledHighlights = [];
  let veiledHighlightKey = "";
  let latestDeepSkyObjects = [];

  let planetsVeilActive = false;
  let planetsOnlyHideFeatures = false;
  let apertureZoomRef = sharedMaterials.uApertureZoom || sharedMaterials.apertureZoom || null;
  let currentApertureZoom = toFiniteNumberOrNull(apertureZoomRef?.value) ?? 1.0;
  let lastFlushedApertureZoom = currentApertureZoom;
  let currentStarLabelTier = getStarLabelZoomTier(currentApertureZoom);
  let currentCompassBearingDeg = null;
  let lastFlushedCompassBearingDeg = null;
  let lastOverlayMarkerSig = "";

  function getEffectiveApertureZoom() {
    const sharedVal = toFiniteNumberOrNull(apertureZoomRef?.value);
    const z = sharedVal !== null ? sharedVal : currentApertureZoom;
    return Math.max(0.5, Math.min(10.0, z));
  }

  function syncSubGraticuleVisibility() {
    subGraticuleLines.visible = Boolean(gridLayerVisible && getEffectiveApertureZoom() > 1.32);
  }

  function getActiveOverlayMarkers() {
    const demoGroup = scene?.getObjectByName?.("Sky_Educational_Demo_Layer");
    if (!demoGroup || !demoGroup.visible) return [];
    const list = demoGroup.userData?.overlayMarkers;
    return Array.isArray(list) ? list : [];
  }

  function computeOverlayMarkerSignature(markers) {
    if (!markers || markers.length === 0) return "";
    let sig = `${markers.length}`;
    for (let i = 0; i < markers.length; i++) {
      const m = markers[i];
      if (!m || m.type !== "natal_anchor") continue;
      sig += `|${m.bodyName || m.label || ""}:${m.sign || ""}:${m.isFocused ? 1 : 0}:${Math.round((m.xM || 0) * 2000)}:${Math.round((m.yM || 0) * 2000)}`;
    }
    return sig;
  }

  function augmentSkyStateWithOverlayMarkers(skyState) {
    if (!skyState || typeof skyState !== "object") return skyState;
    const markers = getActiveOverlayMarkers();
    if (!markers.length) return skyState;

    const natalFromOverlay = [];
    const highlightedTransitNames = new Set();
    for (let i = 0; i < markers.length; i++) {
      const m = markers[i];
      if (!m) continue;
      if (m.type === "natal_anchor") {
        natalFromOverlay.push(m);
      } else if (m.type === "transit_point" && m.isFocused && m.bodyName) {
        highlightedTransitNames.add(String(m.bodyName).toLowerCase());
      }
    }

    const hasExplicitNatal = Array.isArray(skyState.natalAnchors) && skyState.natalAnchors.length > 0;
    if ((hasExplicitNatal || natalFromOverlay.length === 0) && highlightedTransitNames.size === 0) {
      return skyState;
    }

    const nextPlanets = (highlightedTransitNames.size > 0 && Array.isArray(skyState.planets))
      ? skyState.planets.map((pl) => (
          pl && highlightedTransitNames.has(String(pl.name || "").toLowerCase())
            ? { ...pl, isHighlighted: true }
            : pl
        ))
      : skyState.planets;

    return {
      ...skyState,
      planets: nextPlanets,
      natalAnchors: hasExplicitNatal ? skyState.natalAnchors : natalFromOverlay,
    };
  }

  function createBandGroup(name) {
    const koMesh = new THREE.Mesh(new THREE.BufferGeometry(), matGcKnockout);
    koMesh.name = `heavens_${name}_ko`;
    koMesh.frustumCulled = false;

    const bandGroup = new THREE.Group();
    bandGroup.name = `heavens_${name}`;
    const lightMesh = new THREE.Mesh(new THREE.BufferGeometry(), matGcLight);
    const darkMesh = new THREE.Mesh(new THREE.BufferGeometry(), matGcDark);
    const railsMesh = new THREE.Mesh(new THREE.BufferGeometry(), matGcRails);
    lightMesh.frustumCulled = false;
    darkMesh.frustumCulled = false;
    railsMesh.frustumCulled = false;
    bandGroup.add(darkMesh, lightMesh, railsMesh);

    root.add(koMesh, bandGroup);
    return { koMesh, bandGroup, lightMesh, darkMesh, railsMesh };
  }

  const bandGroups = {
    local_meridian: createBandGroup("gc_meridian"),
    celestial_equator: createBandGroup("gc_equator"),
    ecliptic: createBandGroup("gc_ecliptic"),
  };

  function applyLayerTransform(obj, layerInfo) {
    if (!obj || !layerInfo) return;
    obj.position.z = layerInfo.zLoc;
    obj.scale.z = layerInfo.zScale;
    obj.renderOrder = layerInfo.renderOrder;
    obj.traverse?.((child) => {
      child.renderOrder = layerInfo.renderOrder;
    });
  }

  function applyZState(nextZState) {
    if (!nextZState) return;
    applyLayerTransform(graticuleLines, nextZState.graticule);
    applyLayerTransform(subGraticuleLines, nextZState.graticule);
    applyLayerTransform(boundaryLines, nextZState.boundaries);

    applyLayerTransform(bandGroups.local_meridian.koMesh, nextZState.gc_meridian_ko);
    applyLayerTransform(bandGroups.local_meridian.bandGroup, nextZState.gc_meridian);
    applyLayerTransform(bandGroups.celestial_equator.koMesh, nextZState.gc_equator_ko);
    applyLayerTransform(bandGroups.celestial_equator.bandGroup, nextZState.gc_equator);
    applyLayerTransform(bandGroups.ecliptic.koMesh, nextZState.gc_ecliptic_ko);
    applyLayerTransform(bandGroups.ecliptic.bandGroup, nextZState.gc_ecliptic);

    applyLayerTransform(neatlineMesh, nextZState.neatline);
    applyLayerTransform(horizonRimMesh, nextZState.neatline);
    applyLayerTransform(zenithMesh, nextZState.neatline);
    applyLayerTransform(natalRulesMesh, nextZState.neatline);
    applyLayerTransform(knockoutLayer.mesh, nextZState.text_knockouts);
    applyLayerTransform(planetLeaderLines, nextZState.text_knockouts);
    applyLayerTransform(deepSkyMarkerLines, nextZState.text_knockouts);
    applyLayerTransform(textMesh, nextZState.typography);
    applyLayerTransform(dynTextMesh, nextZState.typography);
  }

  applyZState(zState);

  let prevSolution = null;
  let prevSolveContext = null;
  let latestCatalogs = null;
  let fontsReady = false;
  let lastGeomLst = null;
  let lastGeomJd = null;
  let lastGeomLat = null;
  let lastRailroadBands = null;

  // Smooth subtle visual motion damper for sky labels:
  // Normal sidereal rotation (< 2.2 mm/update) tracks rigidly with 0 lag;
  // rare pocket relocations or rising labels ease smoothly with exponential damping!
  const visualLabelOffsets = new Map(); // id -> { dx, dy, dAng, visOpacity, lastTargetX, lastTargetY, lastTargetAng }
  const focusProgressByLabelId = new Map(); // id -> 0..1 smooth eased focus scale (+15% max!)
  let hasActiveFocusEase = false;
  let activeSmoothedLabels = [];
  let hasActiveLabelOffsets = false;

  function wrapAngleDeltaDeg(diff) {
    let d = ((diff + 180) % 360 + 360) % 360 - 180;
    if (d > 90) d -= 180;
    if (d < -90) d += 180;
    return d;
  }

  function buildRenderedLabels(targetLabels, allowSmooth) {
    const nextIds = new Set();
    const out = new Array(targetLabels.length);
    let anyActive = false;

    for (let i = 0; i < targetLabels.length; i++) {
      const lbl = targetLabels[i];
      nextIds.add(lbl.id);
      const tgtOp = lbl.opacityTarget ?? lbl.opacity ?? 1.0;
      const prev = visualLabelOffsets.get(lbl.id);

      if (!allowSmooth || !prev) {
        const entry = {
          dx: 0,
          dy: 0,
          dAng: 0,
          visOpacity: allowSmooth && prevSolution ? Math.min(tgtOp, 0.15) : tgtOp,
          lastTargetX: lbl.xM,
          lastTargetY: lbl.yM,
          lastTargetAng: lbl.angleDeg || 0,
        };
        visualLabelOffsets.set(lbl.id, entry);
        if (Math.abs(entry.visOpacity - tgtOp) > 0.01) anyActive = true;
        out[i] = entry.visOpacity !== tgtOp ? { ...lbl, opacity: entry.visOpacity } : lbl;
        continue;
      }

      // Compute current visual position before target moved
      const curVisX = prev.lastTargetX + prev.dx;
      const curVisY = prev.lastTargetY + prev.dy;
      const curVisAng = prev.lastTargetAng + prev.dAng;

      const stepDist = Math.hypot(lbl.xM - prev.lastTargetX, lbl.yM - prev.lastTargetY);
      const stepAng = Math.abs(wrapAngleDeltaDeg((lbl.angleDeg || 0) - prev.lastTargetAng));

      // If target jumped (> 2.2 mm or > 4 deg), absorb jump into damped offset so it glides smoothly!
      if (stepDist > 0.0022 || stepAng > 4.0) {
        prev.dx = Math.max(-0.045, Math.min(0.045, curVisX - lbl.xM));
        prev.dy = Math.max(-0.045, Math.min(0.045, curVisY - lbl.yM));
        prev.dAng = wrapAngleDeltaDeg(curVisAng - (lbl.angleDeg || 0));
      }

      prev.lastTargetX = lbl.xM;
      prev.lastTargetY = lbl.yM;
      prev.lastTargetAng = lbl.angleDeg || 0;

      if (Math.abs(prev.dx) > 1e-5 || Math.abs(prev.dy) > 1e-5 || Math.abs(prev.dAng) > 0.05 || Math.abs(prev.visOpacity - tgtOp) > 0.01) {
        anyActive = true;
        out[i] = {
          ...lbl,
          xM: lbl.xM + prev.dx,
          yM: lbl.yM + prev.dy,
          angleDeg: (lbl.angleDeg || 0) + prev.dAng,
          opacity: prev.visOpacity,
        };
      } else {
        out[i] = lbl;
      }
    }

    for (const id of visualLabelOffsets.keys()) {
      if (!nextIds.has(id)) visualLabelOffsets.delete(id);
    }
    hasActiveLabelOffsets = anyActive;
    activeSmoothedLabels = out;
    return out;
  }

  function makeFocusedKey(idSet) {
    if (!idSet || idSet.size === 0) return "";
    return Array.from(idSet).sort((a, b) => a - b).join(",");
  }

  function rebuildFocusedOrbitPlan(baseLabels) {
    const key = makeFocusedKey(focusedEntityIds);
    focusedPlanKey = key;
    if (!focusedEntityIds.size || !latestSkyStateRef?.skyMatrix || !latestCatalogs || !baseLabels) {
      focusedOrbitPlan = null;
      return null;
    }
    focusedOrbitPlan = buildFocusedOrbitPlan({
      labels: baseLabels,
      focusedEntityIds,
      skyMatrix: latestSkyStateRef.skyMatrix,
      catalogs: latestCatalogs,
      scaleBoost: 1.15,
    });
    return focusedOrbitPlan;
  }

  function applyFocusedOutsidePlacement(labels) {
    if (!focusedOrbitPlan) return labels;
    return evaluateFocusedOrbitLabels(
      labels,
      focusedOrbitPlan,
      focusedOrbitTimeSec,
      enableFocusedOrbit,
      latestSkyStateRef?.skyMatrix || null,
    );
  }

  let lastDynFlushMs = -1e9;
  let lastDynQuads = 0;
  let lastDynLayoutMode = null;
  const lastFlushedDynTextById = new Map();
  let hidePlanetLabels = false;
  let hideNatalCartouche = false;
  let printPlanetLabelScale = 1.0;
  let printSkyLabelScale = 1.0;

  function setPrintLayerOptions({
    hidePlanets = false,
    hideNatal = false,
    planetLabelScale = 1.0,
    skyLabelScale = 1.0,
  } = {}) {
    const nextPlanets = Boolean(hidePlanets);
    const nextNatal = Boolean(hideNatal);
    const rawPScale = Number(planetLabelScale);
    const rawSScale = Number(skyLabelScale);
    const nextPScale = Number.isFinite(rawPScale) ? Math.max(0.5, Math.min(2.2, rawPScale)) : 1.0;
    const nextSScale = Number.isFinite(rawSScale) ? Math.max(0.5, Math.min(2.2, rawSScale)) : 1.0;
    const changed =
      nextPlanets !== hidePlanetLabels ||
      nextNatal !== hideNatalCartouche ||
      Math.abs(nextPScale - printPlanetLabelScale) > 0.001 ||
      Math.abs(nextSScale - printSkyLabelScale) > 0.001;
    hidePlanetLabels = nextPlanets;
    hideNatalCartouche = nextNatal;
    printPlanetLabelScale = nextPScale;
    printSkyLabelScale = nextSScale;
    natalRulesMesh.visible = layoutMode === "plate" && !hideNatalCartouche && (currentFrameSpec.natalLabels?.length || 0) > 0;
    if (changed && prevSolution) {
      flushTextAndKnockouts(activeSmoothedLabels.length ? activeSmoothedLabels : prevSolution.labels, false);
    }
  }

  function isConstellationLabelAllowed(lbl) {
    if (!lbl || lbl.category !== "constellation") return true;
    if (!showConstellationLabels) return false;
    if (constellationLabelMode === "all") return true;
    if (constellationLabelMode === "none") return false;
    const eid = Number(lbl.entityIndex ?? lbl.entity_index ?? -1);
    if (focusedEntityIds.has(eid)) return true;
    if (constellationLabelMode === "zodiac_and_focused") return zodiacEntityIds.has(eid);
    return false;
  }

  function flushTextAndKnockouts(skyLabels, isScrubbingPass = false) {
    let visibleSkyLabels = showSkyLabels
      ? skyLabels.filter((l) => isConstellationLabelAllowed(l) && (showStarLabels || l.category !== "named_star"))
      : [];
    if (hidePlanetLabels && visibleSkyLabels.length) {
      visibleSkyLabels = visibleSkyLabels.filter(
        (l) => l.category !== "planet" && !String(l.id || "").startsWith("planet_")
      );
    }
    // In true Planets-only veil, hide non-planetary feature text (MILKY WAY, POLE STAR, ZENITH, EQUATOR)
    if (planetsOnlyHideFeatures && visibleSkyLabels.length) {
      visibleSkyLabels = visibleSkyLabels.filter((l) => (
        l.category === "planet" ||
        l.category === "natal" ||
        l.id === "great_circle_ecliptic" ||
        (l.category === "great_circle_deg" && l.entityIndex === ENTITY_SLOTS.ECLIPTIC)
      ));
    }
    // Dynamic aperture-zoom legibility scaling & upright compass bearing rotation
    // (sub-linear inverse zoom scale + camera-compensated upright label angles, ZERO atlas re-rasterization!)
    const effZoom = getEffectiveApertureZoom();
    lastFlushedApertureZoom = effZoom;
    lastFlushedCompassBearingDeg = currentCompassBearingDeg;
    const astroZoomScale = computeApertureLabelScale(effZoom, { isAstroLabel: true });
    const skyZoomScale = computeApertureLabelScale(effZoom, { isAstroLabel: false });
    const hasCompassRot = currentCompassBearingDeg !== null && Math.abs(currentCompassBearingDeg) > 0.05;
    if (visibleSkyLabels.length) {
      visibleSkyLabels = visibleSkyLabels.map((l) => {
        if (!l) return l;
        const isAstro = l.category === "planet" || l.category === "natal";
        const isNamedStar = l.category === "named_star";
        const rScale = isAstro
          ? astroZoomScale * printPlanetLabelScale
          : (isNamedStar ? astroZoomScale * printSkyLabelScale : skyZoomScale * printSkyLabelScale);
        const eid = toFiniteNumberOrNull(l.entityIndex ?? l.entity_index);
        const isFocusedLbl = Boolean(l.isFocused || (eid !== null && focusedEntityIds.has(eid)));
        const curFocusT = focusProgressByLabelId.has(l.id)
          ? focusProgressByLabelId.get(l.id)
          : (isFocusedLbl ? 1.0 : 0.0);
        const totalScale = composeLabelRenderScale(rScale, curFocusT, FOCUS_FONT_MAX_BOOST);
        const scaleChanged = Math.abs(totalScale - 1.0) >= 0.002;
        const baseAngle = toFiniteNumberOrNull(l.angleDeg) ?? 0;
        const nextAngle = hasCompassRot
          ? computeUprightLabelAngleDeg(baseAngle, currentCompassBearingDeg, {
              followTangent: shouldLabelFollowTangent(l),
            })
          : baseAngle;
        const angleChanged = hasCompassRot && Math.abs(nextAngle - baseAngle) > 0.001;
        if (!scaleChanged && !angleChanged) return l;
        return {
          ...l,
          ...(angleChanged ? { angleDeg: nextAngle } : {}),
          ...(scaleChanged
            ? {
                renderScale: totalScale,
                boxWMm: l.boxWMm ? l.boxWMm * totalScale : l.boxWMm,
                boxHMm: l.boxHMm ? l.boxHMm * totalScale : l.boxHMm,
              }
            : {}),
        };
      });
    }
    // Update delicate copperplate leader hairlines for ALL displaced labels (planets, natal, deep-sky, stars, constellations, special)
    {
      const ldrPos = [];
      const ldrEnt = [];
      for (let i = 0; i < visibleSkyLabels.length; i++) {
        const l = visibleSkyLabels[i];
        if (!l || !l.needsLeader) continue;
        const seg = computeLeaderLineSegment(l);
        if (!seg) continue;
        const eid = l.entityIndex ?? ENTITY_SLOTS.BACKGROUND;
        ldrPos.push(seg.x0M, seg.y0M, 0, seg.x1M, seg.y1M, 0);
        ldrEnt.push(eid, eid);
      }
      if (ldrPos.length > 0) {
        lineDataToBufferGeometry({
          positions: new Float32Array(ldrPos),
          entityIndices: new Float32Array(ldrEnt),
        }, planetLeaderLines.geometry, true);
        planetLeaderLines.visible = true;
      } else {
        planetLeaderLines.visible = false;
      }
    }
    // Update subtle engraved astronomical markers for visible Deep-Sky Objects
    if (deepSkyEnabled && latestDeepSkyObjects.length > 0 && !planetsOnlyHideFeatures) {
      const markerData = buildDeepSkyMarkersData(latestDeepSkyObjects);
      if (markerData.segmentCount > 0) {
        lineDataToBufferGeometry(markerData, deepSkyMarkerLines.geometry, true);
        deepSkyMarkerLines.visible = true;
      } else {
        deepSkyMarkerLines.visible = false;
      }
    } else {
      deepSkyMarkerLines.visible = false;
    }
    // Dune Tarot real-galaxy highlight: Canopus (Alpha Carinae — Arrakis home star)
    const dc = latestSkyStateRef?.duneCanopus;
    if (showSkyLabels && dc && Number.isFinite(dc.xM) && Number.isFinite(dc.yM)) {
      const pullIn = dc.visible ? 0.0095 : 0.0145;
      const radialLen = Math.hypot(dc.xM - SHEET.discCxM, dc.yM - SHEET.discCyM) || 1e-6;
      const nx = (SHEET.discCxM - dc.xM) / radialLen;
      const ny = (SHEET.discCyM - dc.yM) / radialLen;
      const lx = dc.xM + nx * pullIn;
      const ly = dc.yM + ny * pullIn;
      visibleSkyLabels = [
        ...visibleSkyLabels,
        {
          id: "dune_canopus_arrakis",
          category: "special",
          text: dc.visible ? "CANOPUS \u00b7 ARRAKIS" : "ARRAKIS (CANOPUS \u2193)",
          xM: lx,
          yM: ly,
          angleDeg: hasCompassRot
            ? computeUprightLabelAngleDeg(0, currentCompassBearingDeg, { followTangent: false })
            : 0,
          align: "CENTER",
          sizeMm: 2.85,
          tracking: 0.08,
          fontStyle: "regular",
          opacity: dc.visible ? 0.96 : 0.84,
          entityIndex: ENTITY_SLOTS.BACKGROUND,
          isDynamic: true,
        },
      ];
    }
    knockoutLayer.update(visibleSkyLabels);
    const isPlate = layoutMode === "plate";
    const stageHorizonNumerals = !isPlate && hasCompassRot
      ? (currentFrameSpec.horizonNumerals || []).map((n) => ({
          ...n,
          angleDeg: computeUprightLabelAngleDeg(n.angleDeg, currentCompassBearingDeg, { followTangent: true }),
        }))
      : currentFrameSpec.horizonNumerals;
    const stageHorizonArcs = !isPlate && hasCompassRot
      ? (currentFrameSpec.horizonLabels || []).map((arc) => orientHorizonArcUpright(arc, currentCompassBearingDeg))
      : currentFrameSpec.horizonLabels;
    const allStraight = isPlate
      ? [
          ...visibleSkyLabels,
          ...currentFrameSpec.horizonNumerals,
          ...currentFrameSpec.legendLabels,
          ...(hideNatalCartouche ? [] : (currentFrameSpec.natalLabels || [])),
          ...currentFrameSpec.colophon,
        ]
      : [
          ...visibleSkyLabels,
          ...stageHorizonNumerals,
        ];
    const allCurved = isPlate
      ? [
          ...currentFrameSpec.archedTitle,
          ...currentFrameSpec.horizonLabels,
        ]
      : [
          ...stageHorizonArcs,
        ];

    // Route ALL dynamic labels (`colophon_time`, `legend_cnt_1..5`, AND `planet_moon`) into the
    // tiny 1 MB `1024×256` dynamic mini-atlas so the 4096×4096 static atlas stays 100% resident
    // with 0.00 MB/sec GPU bandwidth during playback (even across 7D/30D/1Y Moon phase changes!).
    const staticStraight = [];
    const dynStraight = [];
    for (let i = 0; i < allStraight.length; i++) {
      const lbl = allStraight[i];
      if (lbl && (lbl.isDynamic || DYNAMIC_LABEL_IDS.has(lbl.id))) {
        dynStraight.push(lbl);
      } else {
        staticStraight.push(lbl);
      }
    }
    const staticQuads = textBatch.update(staticStraight, allCurved, textAtlas);
    syncLockedHorizonTypography(false);

    // During active continuous playback, keep `planet_moon` gliding at full 60fps by ALWAYS
    // updating `dynTextBatch` quad positions while throttling string re-rasterization to ~2 Hz
    // (450 ms) via cached `lastFlushedDynTextById` (100% cache hit -> 0 texture uploads between ticks!).
    // On `plate <-> stage` switches (`layoutMode !== lastDynLayoutMode`), flush immediately so zero
    // orphaned clock quads ever linger in `"stage"` mode!
    const nowMs = typeof performance !== "undefined" ? performance.now() : Date.now();
    const layoutModeChanged = layoutMode !== lastDynLayoutMode;
    // Always flush immediately when clock OR bottom Ephemeris/Natal cartouche changes string
    const colophonTimeLbl = dynStraight.find((l) => l.id === "colophon_time");
    const cartoucheChanged = dynStraight.some(
      (l) => l && String(l.id || "").startsWith("natal_plate_") && lastFlushedDynTextById.get(l.id) !== l.text
    );
    const clockStringChanged = Boolean(
      cartoucheChanged ||
      (colophonTimeLbl && lastFlushedDynTextById.get("colophon_time") !== colophonTimeLbl.text)
    );
    const allowDynReRaster =
      !isScrubbingPass ||
      layoutModeChanged ||
      clockStringChanged ||
      lastFlushedDynTextById.size === 0 ||
      (nowMs - lastDynFlushMs) >= 450;

    if (allowDynReRaster) {
      lastFlushedDynTextById.clear();
      for (let i = 0; i < dynStraight.length; i++) {
        lastFlushedDynTextById.set(dynStraight[i].id, dynStraight[i].text);
      }
      lastDynQuads = dynTextBatch.update(dynStraight, [], dynTextAtlas);
      lastDynFlushMs = nowMs;
      lastDynLayoutMode = layoutMode;
    } else {
      const throttledDyn = new Array(dynStraight.length);
      for (let i = 0; i < dynStraight.length; i++) {
        const lbl = dynStraight[i];
        const cachedText = lastFlushedDynTextById.get(lbl.id);
        throttledDyn[i] = (cachedText !== undefined && cachedText !== lbl.text)
          ? { ...lbl, text: cachedText }
          : lbl;
      }
      lastDynQuads = dynTextBatch.update(throttledDyn, [], dynTextAtlas);
    }
    return staticQuads + lastDynQuads;
  }

  function setFocusedEntities(ids = []) {
    const nextSet = new Set(ids || []);
    const nextKey = makeFocusedKey(nextSet);
    focusedEntityIds = nextSet;
    if (nextKey !== focusedPlanKey) {
      focusedPlanKey = nextKey;
      if (prevSolution) {
        rebuildFocusedOrbitPlan(prevSolution.labels);
        const adjusted = applyFocusedOutsidePlacement(prevSolution.labels);
        const rendered = buildRenderedLabels(adjusted, true);
        flushTextAndKnockouts(rendered);
      } else {
        focusedOrbitPlan = null;
      }
    }
  }

  function setConstellationLabelsVisible(on) {
    const next = Boolean(on);
    if (next === showConstellationLabels) return showConstellationLabels;
    showConstellationLabels = next;
    if (prevSolution) {
      flushTextAndKnockouts(activeSmoothedLabels.length ? activeSmoothedLabels : prevSolution.labels);
    }
    return showConstellationLabels;
  }

  function setConstellationNamesVisible(on) {
    return setConstellationLabelsVisible(on);
  }

  function isConstellationNamesVisible() {
    return showConstellationLabels;
  }

  function setStarLabelsVisible(on) {
    const next = Boolean(on);
    if (next === showStarLabels) return showStarLabels;
    showStarLabels = next;
    if (prevSolution) {
      flushTextAndKnockouts(activeSmoothedLabels.length ? activeSmoothedLabels : prevSolution.labels);
    }
    return showStarLabels;
  }

  function isStarLabelsVisible() {
    return showStarLabels;
  }

  function setConstellationLabelMode(mode) {
    const next = ["all", "focused_only", "zodiac_and_focused", "none"].includes(mode) ? mode : "all";
    if (next === constellationLabelMode) return;
    constellationLabelMode = next;
    if (prevSolution) {
      flushTextAndKnockouts(activeSmoothedLabels.length ? activeSmoothedLabels : prevSolution.labels);
    }
  }

  function setZodiacEntityIds(ids) {
    zodiacEntityIds = new Set(Array.isArray(ids) ? ids.map(Number).filter(Number.isFinite) : []);
  }

  function setLayerVisibility({ labels, greatCircles, grid } = {}) {
    if (labels !== undefined) {
      showSkyLabels = Boolean(labels);
      if (prevSolution) {
        flushTextAndKnockouts(activeSmoothedLabels.length ? activeSmoothedLabels : prevSolution.labels);
      }
    }
    if (greatCircles !== undefined) {
      const vis = Boolean(greatCircles);
      for (const grp of Object.values(bandGroups)) {
        grp.koMesh.visible = vis;
        grp.bandGroup.visible = vis;
      }
    }
    if (grid !== undefined) {
      const vis = Boolean(grid);
      gridLayerVisible = vis;
      graticuleLines.visible = vis;
      syncSubGraticuleVisibility();
      boundaryLines.visible = vis;
    }
  }

  function reSolveForZoomTier(nextTier) {
    if (!latestSkyStateRef || !prevSolution) return false;
    const augSky = {
      ...augmentSkyStateWithOverlayMarkers(latestSkyStateRef),
      isPlanetsVeil: planetsVeilActive,
    };
    const solution = solveSkyLabels({
      skyState: augSky,
      catalogs: latestCatalogs,
      railroadBands: lastRailroadBands,
      prevSolution,
      isScrubbing: false,
      rigidMotionLock: false,
      starLabelTier: nextTier,
      mapTextScale,
      skyDetailMode,
      veiledHighlights,
      deepSkyEnabled,
    });
    prevSolution = solution;
    latestDeepSkyObjects = Array.isArray(solution.deepSkyObjects) ? solution.deepSkyObjects : [];
    const targetLabels = applyFocusedOutsidePlacement(solution.labels);
    const renderedLabels = buildRenderedLabels(targetLabels, true);
    flushTextAndKnockouts(renderedLabels, false);
    return true;
  }

  function triggerFullReSolve() {
    prevSolution = null;
    visualLabelOffsets.clear();
    if (latestSkyStateRef) {
      updateLayout(latestSkyStateRef, latestCatalogs, false);
      return true;
    }
    return false;
  }

  function setMapTextScale(scale) {
    const parsed = parseMapTextScaleOrNull(scale);
    if (parsed === null) return mapTextScale;
    if (Math.abs(parsed - mapTextScale) < 0.001) return mapTextScale;
    mapTextScale = parsed;
    triggerFullReSolve();
    return mapTextScale;
  }

  function getMapTextScale() {
    return mapTextScale;
  }

  function setSkyDetailMode(mode) {
    const next = normalizeSkyDetailMode(mode);
    const nextDeep = next === "deep";
    const changed = next !== skyDetailMode || nextDeep !== deepSkyEnabled;
    skyDetailMode = next;
    deepSkyEnabled = nextDeep;
    if (changed) {
      triggerFullReSolve();
    }
    return skyDetailMode;
  }

  function getSkyDetailMode() {
    return skyDetailMode;
  }

  function setVeiledHighlights(ids = []) {
    const rawArr = ids instanceof Set
      ? Array.from(ids)
      : (Array.isArray(ids) ? [...ids] : (ids !== null && ids !== undefined ? [ids] : []));
    const norm = normalizeVeiledHighlights(rawArr, latestCatalogs);
    const changed = norm.key !== veiledHighlightKey;
    veiledHighlights = rawArr;
    veiledHighlightKey = norm.key;
    if (changed && skyDetailMode === "veiled") {
      triggerFullReSolve();
    }
    return [...veiledHighlights];
  }

  function getVeiledHighlights() {
    return [...veiledHighlights];
  }

  function setDeepSkyEnabled(on) {
    const next = Boolean(on);
    if (next === deepSkyEnabled) return deepSkyEnabled;
    deepSkyEnabled = next;
    triggerFullReSolve();
    return deepSkyEnabled;
  }

  function isDeepSkyEnabled() {
    return deepSkyEnabled;
  }

  function stepAnimations(dtSec) {
    // Sync dynamic aperture zoom from sharedUniforms.uApertureZoom if changed externally
    const liveZoom = getEffectiveApertureZoom();
    syncSubGraticuleVisibility();
    const liveStarTier = getStarLabelZoomTier(liveZoom);
    if (liveStarTier !== currentStarLabelTier) {
      currentStarLabelTier = liveStarTier;
      if (reSolveForZoomTier(liveStarTier)) {
        return true;
      }
    }
    const zoomChanged = prevSolution && Math.abs(liveZoom - lastFlushedApertureZoom) > 0.015;

    // Sync Gold Birth Diamond / Cyan Live Ring overlay markers when toggled between updateLayout calls
    const liveMarkers = getActiveOverlayMarkers();
    const nextOverlaySig = computeOverlayMarkerSignature(liveMarkers);
    if (nextOverlaySig !== lastOverlayMarkerSig && latestSkyStateRef && prevSolution) {
      lastOverlayMarkerSig = nextOverlaySig;
      const augSky = { ...augmentSkyStateWithOverlayMarkers(latestSkyStateRef), isPlanetsVeil: planetsVeilActive };
      const solution = solveSkyLabels({
        skyState: augSky,
        catalogs: latestCatalogs,
        railroadBands: lastRailroadBands,
        prevSolution,
        isScrubbing: true,
        rigidMotionLock: true,
        starLabelTier: currentStarLabelTier,
        mapTextScale,
        skyDetailMode,
        veiledHighlights,
        deepSkyEnabled,
      });
      prevSolution = solution;
      latestDeepSkyObjects = Array.isArray(solution.deepSkyObjects) ? solution.deepSkyObjects : [];
      const targetLabels = applyFocusedOutsidePlacement(solution.labels);
      const renderedLabels = buildRenderedLabels(targetLabels, false);
      flushTextAndKnockouts(renderedLabels, false);
      return true;
    }

    const dt = Math.min(0.08, Math.max(0.001, dtSec));
    // Step smooth +15% ease-in / ease-out focus typography progress for every active sky label
    let focusEaseChanged = false;
    if (prevSolution?.labels?.length) {
      for (let i = 0; i < prevSolution.labels.length; i++) {
        const lbl = prevSolution.labels[i];
        if (!lbl?.id) continue;
        const eid = toFiniteNumberOrNull(lbl.entityIndex ?? lbl.entity_index);
        const wantFocused = Boolean(lbl.isFocused || (eid !== null && focusedEntityIds.has(eid)));
        const prevT = focusProgressByLabelId.get(lbl.id) ?? 0;
        if (!wantFocused && prevT <= 0.0001) continue;
        const nextT = stepFocusProgress(prevT, wantFocused, dt);
        if (Math.abs(nextT - prevT) > 0.0005) {
          focusProgressByLabelId.set(lbl.id, nextT);
          focusEaseChanged = true;
        } else if (!wantFocused && nextT <= 0.0001) {
          focusProgressByLabelId.delete(lbl.id);
        }
      }
    }
    hasActiveFocusEase = focusEaseChanged;

    const orbitRunning = Boolean(enableFocusedOrbit && focusedOrbitPlan && focusedOrbitPlan.placementsByEntity.size > 0);
    if (!hasActiveLabelOffsets && !orbitRunning) {
      if (zoomChanged || focusEaseChanged) {
        flushTextAndKnockouts(activeSmoothedLabels.length ? activeSmoothedLabels : prevSolution.labels, true);
        return true;
      }
      return false;
    }
    if (!prevSolution) return false;
    if (orbitRunning) {
      focusedOrbitTimeSec += dt;
    }
    const decay = Math.exp(-8.5 * dt);
    const opAlpha = 1.0 - Math.exp(-9.0 * dt);
    const targetLabels = applyFocusedOutsidePlacement(prevSolution.labels);
    let stillActive = false;
    const out = new Array(targetLabels.length);

    for (let i = 0; i < targetLabels.length; i++) {
      const lbl = targetLabels[i];
      const st = visualLabelOffsets.get(lbl.id);
      const tgtOp = lbl.opacityTarget ?? lbl.opacity ?? 1.0;
      if (!st) {
        out[i] = lbl;
        continue;
      }
      st.dx *= decay;
      st.dy *= decay;
      st.dAng *= decay;
      if (Math.abs(st.dx) < 3e-5) st.dx = 0;
      if (Math.abs(st.dy) < 3e-5) st.dy = 0;
      if (Math.abs(st.dAng) < 0.05) st.dAng = 0;
      st.visOpacity += (tgtOp - st.visOpacity) * opAlpha;
      if (Math.abs(tgtOp - st.visOpacity) < 0.008) st.visOpacity = tgtOp;
      st.lastTargetX = lbl.xM;
      st.lastTargetY = lbl.yM;
      st.lastTargetAng = lbl.angleDeg || 0;

      if (st.dx !== 0 || st.dy !== 0 || st.dAng !== 0 || st.visOpacity !== tgtOp) {
        stillActive = true;
        out[i] = {
          ...lbl,
          xM: lbl.xM + st.dx,
          yM: lbl.yM + st.dy,
          angleDeg: (lbl.angleDeg || 0) + st.dAng,
          opacity: st.visOpacity,
        };
      } else {
        out[i] = lbl;
      }
    }

    hasActiveLabelOffsets = stillActive;
    activeSmoothedLabels = out;
    flushTextAndKnockouts(out, true);
    return true;
  }

  function snapLabelMotion() {
    if (!prevSolution) return;
    for (const st of visualLabelOffsets.values()) {
      st.dx = 0;
      st.dy = 0;
      st.dAng = 0;
    }
    const labels = applyFocusedOutsidePlacement(prevSolution.labels);
    for (let i = 0; i < labels.length; i++) {
      const st = visualLabelOffsets.get(labels[i].id);
      if (st) {
        st.visOpacity = labels[i].opacityTarget ?? labels[i].opacity ?? 1.0;
        st.lastTargetX = labels[i].xM;
        st.lastTargetY = labels[i].yM;
        st.lastTargetAng = labels[i].angleDeg || 0;
      }
    }
    hasActiveLabelOffsets = false;
    activeSmoothedLabels = labels;
    flushTextAndKnockouts(labels);
  }

  function setLayoutMode(mode) {
    const next = mode === "plate" ? "plate" : "stage";
    if (next === layoutMode) return;
    layoutMode = next;
    neatlineMesh.visible = next === "plate";
    natalRulesMesh.visible = next === "plate" && !hideNatalCartouche && (currentFrameSpec.natalLabels?.length || 0) > 0;
    if (prevSolution) {
      flushTextAndKnockouts(activeSmoothedLabels.length ? activeSmoothedLabels : prevSolution.labels);
    }
  }

  async function initFonts(fontBasePath = "./assets/fonts") {
    const info = await loadTypographyFonts(fontBasePath);
    fontsReady = true;
    syncLockedHorizonTypography(true);
    return info;
  }

  function updateLayout(skyState, catalogs = null, isScrubbing = false) {
    latestCatalogs = catalogs;
    latestSkyStateRef = skyState;
    const ts = skyState.timeState || {};
    currentFrameSpec = buildSheetFrame({
      locationName: skyState.locationName ?? skyState.metadata?.location ?? MAUI_BENCHMARK.locationName,
      titleLocation: skyState.titleLocation ?? MAUI_BENCHMARK.titleLocation,
      latDeg: skyState.latDeg ?? skyState.metadata?.lat_deg ?? MAUI_BENCHMARK.latDeg,
      lonDeg: skyState.lonDeg ?? skyState.metadata?.lon_deg ?? MAUI_BENCHMARK.lonDeg,
      dateStr: skyState.dateStr ?? ts.dateStr ?? skyState.metadata?.datetime_local?.slice(0, 10) ?? MAUI_BENCHMARK.dateStr,
      timeStr: skyState.timeStr ?? ts.timeStr ?? skyState.metadata?.datetime_local?.slice(11, 19) ?? MAUI_BENCHMARK.timeStr,
      tzLabel: skyState.tzLabel ?? ts.tzLabel ?? MAUI_BENCHMARK.tzLabel,
      lstDeg: skyState.lstDeg ?? ts.lstDeg ?? skyState.metadata?.lst_deg ?? MAUI_BENCHMARK.expected.lstDeg,
      starCounts: skyState.starCounts ?? skyState.metadata?.stars_visible_counts ?? MAUI_BENCHMARK.expected.starCounts,
      natalSummary: skyState.natalSummary ?? null,
      customLeftTitle: skyState.customLeftTitle ?? null,
      customRightPrefix: skyState.customRightPrefix ?? null,
    });
    natalRulesMesh.visible = layoutMode === "plate" && !hideNatalCartouche && (currentFrameSpec.natalLabels?.length || 0) > 0;

    // 2 & 3. Rebuild Great Circle railroad bands, graticule & boundaries in-place (zero VBO churn!).
    //        Keep threshold ultra-tight (`< 0.05°` LST / `< 0.002d` JD) so Ecliptic, Equator,
    //        and boundaries stay locked `< 0.15 px` to GPU stars & planets with ZERO judder!
    const curLat = toFiniteNumberOrNull(skyState.latDeg) ?? MAUI_BENCHMARK.latDeg;
    const curLon = toFiniteNumberOrNull(skyState.lonDeg) ?? MAUI_BENCHMARK.lonDeg;
    const curJd = toFiniteNumberOrNull(ts.jdUtc ?? skyState.jdUtc) ?? 0;
    const curLst = toFiniteNumberOrNull(skyState.lstDeg ?? ts.lstDeg) ?? 0;
    const lstDeltaDeg = lastGeomLst !== null
      ? Math.abs(((curLst - lastGeomLst + 540) % 360) - 180)
      : Infinity;
    const canReuseGeom = Boolean(
      isScrubbing &&
      lastRailroadBands &&
      lastGeomLat !== null &&
      Math.abs(curLat - lastGeomLat) < 0.01 &&
      lstDeltaDeg < 0.05 &&
      Math.abs(curJd - (lastGeomJd ?? -1e9)) < 0.002
    );

    let railroadBands = lastRailroadBands;
    if (!canReuseGeom) {
      railroadBands = buildAllGreatCircleBands(skyState);
      for (const bKey of ["local_meridian", "celestial_equator", "ecliptic"]) {
        const band = railroadBands[bKey];
        const grp = bandGroups[bKey];
        const meshes = buildRailroadBandMeshesData(band, 0.000068);
        rawToBufferGeometry(meshes.knockoutRibbon, grp.koMesh.geometry, true);
        rawToBufferGeometry(meshes.lightBars, grp.lightMesh.geometry, true);
        rawToBufferGeometry(meshes.darkBars, grp.darkMesh.geometry, true);
        rawToBufferGeometry(meshes.rails, grp.railsMesh.geometry, true);
      }

      const gratData = buildGraticuleData(skyState);
      lineDataToBufferGeometry(gratData, graticuleLines.geometry, true);

      const subGratData = buildSubGraticuleData(skyState);
      lineDataToBufferGeometry(subGratData, subGraticuleLines.geometry, true);
      syncSubGraticuleVisibility();

      const bndData = buildBoundariesData(skyState, catalogs);
      lineDataToBufferGeometry(bndData, boundaryLines.geometry, true);

      lastGeomLst = curLst;
      lastGeomJd = curJd;
      lastGeomLat = curLat;
      lastRailroadBands = railroadBands;
    }

    // 4. Re-seed full zero-collision solver ONLY on observer location change or non-scrubbing epoch/Sun jump;
    //    NEVER wipe `prevSolution` when crossing sunrise/sunset during continuous 24h playback!
    const curShowSun = Boolean(skyState.showSun);
    const curPlanetsVeil = Boolean(planetsVeilActive || skyState.isPlanetsVeil);
    const curTextScale = skyState.mapTextScale !== undefined && skyState.mapTextScale !== null
      ? clampMapTextScale(skyState.mapTextScale, mapTextScale)
      : mapTextScale;
    const curDetailMode = skyState.skyDetailMode !== undefined && skyState.skyDetailMode !== null
      ? normalizeSkyDetailMode(skyState.skyDetailMode)
      : skyDetailMode;
    const curDeepSky = skyState.deepSkyEnabled !== undefined && skyState.deepSkyEnabled !== null
      ? Boolean(skyState.deepSkyEnabled)
      : deepSkyEnabled;

    const contextChanged = !prevSolveContext
      || Math.abs(curLat - prevSolveContext.lat) > 0.05
      || Math.abs(curLon - prevSolveContext.lon) > 0.05
      || curPlanetsVeil !== prevSolveContext.planetsVeil
      || Math.abs(curTextScale - prevSolveContext.mapTextScale) > 0.005
      || curDetailMode !== prevSolveContext.skyDetailMode
      || curDeepSky !== prevSolveContext.deepSkyEnabled
      || veiledHighlightKey !== prevSolveContext.veiledHighlightKey
      || (!isScrubbing && curShowSun !== prevSolveContext.showSun)
      || (!isScrubbing && Math.abs(curJd - prevSolveContext.jd) > 0.5);

    if (contextChanged) {
      prevSolution = null;
      visualLabelOffsets.clear();
    }
    prevSolveContext = {
      lat: curLat,
      lon: curLon,
      jd: curJd,
      showSun: curShowSun,
      planetsVeil: curPlanetsVeil,
      mapTextScale: curTextScale,
      skyDetailMode: curDetailMode,
      deepSkyEnabled: curDeepSky,
      veiledHighlightKey,
    };

    const useRigid = Boolean(prevSolution);
    const augSkyForLabels = {
      ...augmentSkyStateWithOverlayMarkers(skyState),
      isPlanetsVeil: curPlanetsVeil,
    };
    lastOverlayMarkerSig = computeOverlayMarkerSignature(getActiveOverlayMarkers());
    currentStarLabelTier = getStarLabelZoomTier(getEffectiveApertureZoom());
    const solution = solveSkyLabels({
      skyState: augSkyForLabels,
      catalogs,
      railroadBands,
      prevSolution,
      isScrubbing,
      rigidMotionLock: useRigid,
      starLabelTier: currentStarLabelTier,
      mapTextScale: curTextScale,
      skyDetailMode: curDetailMode,
      veiledHighlights,
      deepSkyEnabled: curDeepSky,
    });
    prevSolution = solution;
    latestDeepSkyObjects = Array.isArray(solution.deepSkyObjects) ? solution.deepSkyObjects : [];

    // 5 & 6. Only rebuild focused exterior J2000 anchors on focus-set change or major context
    //    change (city/day jump), NEVER on every scrubbing/animation tick! During continuous sky
    //    motion, `applyFocusedOutsidePlacement()` rigidly projects locked `anchorJ2000` vectors
    //    through `skyState.skyMatrix` -> 0.000 mm erratic jumping!
    const curFocusKey = makeFocusedKey(focusedEntityIds);
    const hasUnanchoredVisibleFocus = Boolean(
      focusedEntityIds.size > 0 &&
      focusedOrbitPlan &&
      solution.labels.some(
        (l) => l.category === "constellation" && focusedEntityIds.has(l.entityIndex) && !focusedOrbitPlan.placementsByEntity.has(l.entityIndex)
      )
    );
    if (
      contextChanged ||
      curFocusKey !== focusedPlanKey ||
      (focusedEntityIds.size > 0 && !focusedOrbitPlan) ||
      hasUnanchoredVisibleFocus
    ) {
      rebuildFocusedOrbitPlan(solution.labels);
    }
    const targetLabels = applyFocusedOutsidePlacement(solution.labels);
    const renderedLabels = buildRenderedLabels(targetLabels, Boolean(isScrubbing));
    const quadCount = flushTextAndKnockouts(renderedLabels, Boolean(isScrubbing));

    return {
      labels: solution.labels,
      degreeLabelsByBand: solution.degreeLabelsByBand,
      deepSkyObjects: latestDeepSkyObjects,
      labelPocketsForMilkyWay: solution.labelPocketsForMilkyWay,
      frameSpec: currentFrameSpec,
      legendStarAnchors: currentFrameSpec.legendStarAnchors,
      railroadBands,
      stats: {
        ...solution.stats,
        textQuadsRendered: quadCount,
        fontsVerified: fontsReady,
      },
    };
  }

  /**
   * Oriented bounding-box hit-test across all placed sky labels (constellations incl. PUPPIS,
   * Moon, Saturn, Zenith, Pole Star, Milky Way, Ecliptic, Equator, Great Circle numerals).
   */
  function pick(xM, yM) {
    const labels = activeSmoothedLabels.length ? activeSmoothedLabels : prevSolution?.labels;
    if (!labels || labels.length === 0) return null;

    const HIT_MARGIN_M = 0.0022; // 2.2 mm comfortable click/touch halo around label box
    let bestPrimary = null;
    let bestSecondary = null;

    const conByEntity = latestCatalogs?.constellationByEntity;
    const metaCons = latestCatalogs?.meta?.constellations || latestCatalogs?.skyMeta?.constellations || null;

    function resolveDisplayName(lbl) {
      if (lbl.category === "constellation" || (lbl.category === "named_star" && lbl.entityIndex >= 1 && lbl.entityIndex <= 88)) {
        const cObj = conByEntity?.get(lbl.entityIndex)
          || metaCons?.find((c) => c.entityIndex === lbl.entityIndex || c.iauCode === lbl.iauCode);
        if (cObj?.name) return cObj.name;
      }
      if (lbl.category === "deep_sky") return lbl.dsoName || lbl.text;
      if (lbl.category === "named_star") return lbl.text;
      if (lbl.id === "special_zenith") return "Zenith";
      if (lbl.id === "special_pole_star") return "Pole Star";
      if (lbl.id === "landmark_milky_way") return "Milky Way";
      if (lbl.id === "great_circle_ecliptic") return "Ecliptic";
      if (lbl.id === "great_circle_celestial_equator") return "Celestial Equator";
      if (lbl.category === "meridian_deg") return "Local Meridian";
      if (lbl.category === "great_circle_deg") {
        return lbl.entityIndex === ENTITY_SLOTS.ECLIPTIC ? "Ecliptic" : "Celestial Equator";
      }
      return lbl.text;
    }

    function resolveType(lbl) {
      if (lbl.category === "constellation") return "constellation";
      if (lbl.category === "deep_sky") return "deep_sky";
      if (lbl.category === "named_star") {
        return (lbl.entityIndex >= 1 && lbl.entityIndex <= 88) ? "constellation" : "special";
      }
      if (lbl.category === "planet") return lbl.entityIndex === ENTITY_SLOTS.PLANET_IDS.Moon ? "moon" : "planet";
      if (lbl.category === "special") return "special";
      if (lbl.category === "great_circle") return lbl.entityIndex === ENTITY_SLOTS.MILKY_WAY ? "milky_way" : "great_circle";
      return "great_circle";
    }

    let bestFocused = null;
    const hasCompassRot = currentCompassBearingDeg !== null && Math.abs(currentCompassBearingDeg) > 0.05;
    for (let i = 0; i < labels.length; i++) {
      const lbl = labels[i];
      if (!lbl || lbl.isFrameLabel) continue;
      if (!showSkyLabels) continue;
      if (!isConstellationLabelAllowed(lbl)) continue;
      if (!showStarLabels && lbl.category === "named_star") continue;
      if (hidePlanetLabels && (lbl.category === "planet" || String(lbl.id || "").startsWith("planet_"))) continue;
      if (planetsOnlyHideFeatures && !(
        lbl.category === "planet" ||
        lbl.category === "natal" ||
        lbl.id === "great_circle_ecliptic" ||
        (lbl.category === "great_circle_deg" && lbl.entityIndex === ENTITY_SLOTS.ECLIPTIC)
      )) continue;
      if ((lbl.opacityTarget ?? lbl.opacity ?? 1.0) <= 0.05) continue;
      const wM = (lbl.boxWMm || 10.0) * 0.001;
      const hM = (lbl.boxHMm || 3.0) * 0.001;
      const hitAngleDeg = hasCompassRot
        ? computeUprightLabelAngleDeg(lbl.angleDeg, currentCompassBearingDeg, {
            followTangent: shouldLabelFollowTangent(lbl),
          })
        : (toFiniteNumberOrNull(lbl.angleDeg) ?? 0.0);
      const dist = pointToObbDistM(xM, yM, lbl.xM, lbl.yM, wM, hM, hitAngleDeg);
      if (dist > HIT_MARGIN_M) continue;

      const isDegree = lbl.category === "meridian_deg" || lbl.category === "great_circle_deg" || lbl.category === "named_star";
      const cand = {
        dist,
        entityIndex: lbl.entityIndex,
        type: resolveType(lbl),
        id: lbl.id,
        name: resolveDisplayName(lbl),
        xM: lbl.xM,
        yM: lbl.yM,
      };
      if (focusedEntityIds.size > 0 && focusedEntityIds.has(lbl.entityIndex)) {
        if (!bestFocused || dist < bestFocused.dist) bestFocused = cand;
      }
      if (isDegree) {
        if (!bestSecondary || dist < bestSecondary.dist) bestSecondary = cand;
      } else {
        if (!bestPrimary || dist < bestPrimary.dist) bestPrimary = cand;
      }
    }

    const winner = bestFocused || bestPrimary || bestSecondary;
    if (winner) {
      return {
        entityIndex: winner.entityIndex,
        type: winner.type,
        id: winner.id,
        name: winner.name,
        xM: winner.xM,
        yM: winner.yM,
      };
    }

    // Fallback: direct tap on a visible engraved deep-sky marker when Deep Sky mode is active
    if (deepSkyEnabled && latestDeepSkyObjects.length > 0 && !planetsOnlyHideFeatures) {
      let bestDso = null;
      let bestDsoDist = 0.0085;
      for (let i = 0; i < latestDeepSkyObjects.length; i++) {
        const dso = latestDeepSkyObjects[i];
        const d = Math.hypot(xM - dso.xM, yM - dso.yM);
        if (d <= bestDsoDist) {
          bestDsoDist = d;
          bestDso = dso;
        }
      }
      if (bestDso) {
        return {
          entityIndex: bestDso.entityIndex ?? ENTITY_SLOTS.BACKGROUND,
          type: "deep_sky",
          id: `dso_${bestDso.id}`,
          dsoId: bestDso.id,
          designation: bestDso.designation,
          dsoType: bestDso.type,
          name: bestDso.name,
          xM: bestDso.xM,
          yM: bestDso.yM,
        };
      }
    }
    return null;
  }

  function applyPreset(preset) {
    if (!preset) return;
    const inkColor = preset.inkColor ?? preset.foilColor;
    const specColor = preset.specColor ?? preset.foilSpecColor;
    const metalness = preset.metalness;
    const roughness = preset.roughness;
    const paperColor = preset.paperColor;

    for (const mat of [matFrame, matZenith, matGcLight, matGcRails]) {
      if (!mat.uniforms) continue;
      if (inkColor !== undefined && mat.uniforms.uColor) mat.uniforms.uColor.value.set(inkColor);
      if (specColor !== undefined && mat.uniforms.uSpecColor) mat.uniforms.uSpecColor.value.set(specColor);
      if (metalness !== undefined && mat.uniforms.uMetalness) mat.uniforms.uMetalness.value = metalness;
      if (roughness !== undefined && mat.uniforms.uRoughness) mat.uniforms.uRoughness.value = roughness;
    }

    for (const tMat of [matTypography, matDynTypography, matLockedHorizonTypography]) {
      if (!tMat.uniforms) continue;
      if (inkColor !== undefined && tMat.uniforms.uInkColor) tMat.uniforms.uInkColor.value.set(inkColor);
      if (specColor !== undefined && tMat.uniforms.uKeyColor) tMat.uniforms.uKeyColor.value.set(specColor);
      if (metalness !== undefined && tMat.uniforms.uMetalness) {
        tMat.uniforms.uMetalness.value = metalness;
        if (preset.inkHdrCap === undefined && tMat.uniforms.uInkHdrCap) {
          tMat.uniforms.uInkHdrCap.value = metalness > 0.5 ? 1.35 : 0.78;
        }
        if (preset.bevelHdrBoost === undefined && tMat.uniforms.uBevelHdrBoost) {
          tMat.uniforms.uBevelHdrBoost.value = metalness > 0.5 ? 1.38 : 1.0;
        }
      }
      if (roughness !== undefined && tMat.uniforms.uRoughness) tMat.uniforms.uRoughness.value = roughness;
      if (preset.inkHdrCap !== undefined && tMat.uniforms.uInkHdrCap) tMat.uniforms.uInkHdrCap.value = preset.inkHdrCap;
      if (preset.bevelHdrBoost !== undefined && tMat.uniforms.uBevelHdrBoost) tMat.uniforms.uBevelHdrBoost.value = preset.bevelHdrBoost;
      if (preset.emboss !== undefined && tMat.uniforms.uEmboss) tMat.uniforms.uEmboss.value = preset.emboss;
      if (preset.id) {
        const rolePal = getRoleTintPaletteForPreset(preset.id);
        if (tMat.uniforms.uNatalTintColor) tMat.uniforms.uNatalTintColor.value.setHex(rolePal.natalHex);
        if (tMat.uniforms.uLiveTintColor) tMat.uniforms.uLiveTintColor.value.setHex(rolePal.liveHex);
        if (tMat.uniforms.uEmberTintColor) tMat.uniforms.uEmberTintColor.value.setHex(rolePal.emberHex);
        if (tMat.uniforms.uDeepSkyTintColor && rolePal.deepSkyHex !== undefined) {
          tMat.uniforms.uDeepSkyTintColor.value.setHex(rolePal.deepSkyHex);
        }
        if (tMat.uniforms.uLightPaper) tMat.uniforms.uLightPaper.value = rolePal.isLightPaper ? 1.0 : 0.0;
      }
    }
    if (preset.id && matDeepSkyMarkers?.uniforms?.uColor) {
      const rolePal = getRoleTintPaletteForPreset(preset.id);
      if (rolePal.deepSkyHex !== undefined) {
        matDeepSkyMarkers.uniforms.uColor.value.setHex(rolePal.deepSkyHex);
      }
    }

    if (paperColor !== undefined && matGcDark.uniforms?.uPaperColor) {
      matGcDark.uniforms.uPaperColor.value.set(paperColor);
    }
    if (preset.graticuleColor !== undefined && matGraticule.uniforms?.uColor) {
      matGraticule.uniforms.uColor.value.set(preset.graticuleColor);
    }
    if (preset.graticuleColor !== undefined && matSubGraticule.uniforms?.uColor) {
      matSubGraticule.uniforms.uColor.value.set(preset.graticuleColor);
    }
    if (preset.boundaryColor !== undefined && matBoundaries.uniforms?.uColor) {
      matBoundaries.uniforms.uColor.value.set(preset.boundaryColor);
    }

    knockoutLayer.applyPreset(preset);
  }

  /**
   * Direct Track 2 hook (`engine.js:878`): binds Track 2's live `uFocusActive` uniform
   * reference and exact 3-point gallery lighting + `inkHdrCap` / `bevelHdrBoost` values!
   */
  function onPresetChange(presetState, nextZStack, renderContext) {
    if (nextZStack) applyZState(nextZStack);
    const sharedU = renderContext?.sharedUniforms;
    if (sharedU?.uApertureZoom) {
      apertureZoomRef = sharedU.uApertureZoom;
    }
    if (sharedU?.uFocusActive) {
      for (const mat of ownedMaterials) {
        if (mat.userData?.ignoreFocusActive) continue;
        if (mat.uniforms && "uFocusActive" in mat.uniforms) {
          mat.uniforms.uFocusActive = sharedU.uFocusActive;
        }
      }
      if (knockoutLayer.material?.uniforms && "uFocusActive" in knockoutLayer.material.uniforms) {
        knockoutLayer.material.uniforms.uFocusActive = sharedU.uFocusActive;
      }
    }
    if (presetState?.ink?.primaryRgb && matPlanetLeaders?.uniforms?.uColor) {
      matPlanetLeaders.uniforms.uColor.value.setRGB(
        presetState.ink.primaryRgb[0],
        presetState.ink.primaryRgb[1],
        presetState.ink.primaryRgb[2],
        THREE.LinearSRGBColorSpace
      );
    }
    if (presetState) {
      for (const tMat of [matTypography, matDynTypography, matLockedHorizonTypography]) {
        if (!tMat.uniforms) continue;
        if (presetState.bloom?.inkHdrCap !== undefined) {
          tMat.uniforms.uInkHdrCap.value = presetState.bloom.inkHdrCap;
        }
        if (presetState.bloom?.bevelHdrBoost !== undefined) {
          tMat.uniforms.uBevelHdrBoost.value = presetState.bloom.bevelHdrBoost;
        }
        if (presetState.lighting?.fillRgb) {
          tMat.uniforms.uFillColor.value.setRGB(
            presetState.lighting.fillRgb[0], presetState.lighting.fillRgb[1], presetState.lighting.fillRgb[2],
            THREE.LinearSRGBColorSpace,
          );
        }
        if (presetState.lighting?.rimRgb) {
          tMat.uniforms.uRimColor.value.setRGB(
            presetState.lighting.rimRgb[0], presetState.lighting.rimRgb[1], presetState.lighting.rimRgb[2],
            THREE.LinearSRGBColorSpace,
          );
        }
        if (presetState.lighting?.ambientRgb) {
          tMat.uniforms.uAmbientColor.value.setRGB(
            presetState.lighting.ambientRgb[0], presetState.lighting.ambientRgb[1], presetState.lighting.ambientRgb[2],
            THREE.LinearSRGBColorSpace,
          );
        }
        if (sharedU?.uTime && tMat.uniforms.uTime) {
          tMat.uniforms.uTime = sharedU.uTime;
        }
        if (sharedU?.uHoloMode && tMat.uniforms.uHoloMode) {
          tMat.uniforms.uHoloMode = sharedU.uHoloMode;
        }
        if (sharedU?.uHoloShimmer && tMat.uniforms.uHoloShimmer) {
          tMat.uniforms.uHoloShimmer = sharedU.uHoloShimmer;
        }
        if (tMat.uniforms.uFocusAccentColor) {
          const pid = presetState.id;
          const accentHex = pid === "AHSOKA_HOLO"
            ? 0x7ceeff
            : (pid === "ROSE_AMETHYST"
              ? 0xf7b8df
              : (pid === "DUNE_TAROT"
                ? 0x49c6ff
                : (pid === "CELESTIAL_EMERALD"
                  ? 0x7ef0c8
                  : (pid === "CELESTIAL_SKY"
                    ? 0xfff2b8
                    : (pid === "ARCHIVAL_SUN"
                      ? 0x0d3b52
                      : (pid === "GILDED_OBSIDIAN" ? 0x78dcff : 0x70d6ff))))));
          tMat.uniforms.uFocusAccentColor.value.setHex(accentHex);
        }
        const rolePal = getRoleTintPaletteForPreset(presetState.id);
        if (tMat.uniforms.uNatalTintColor) tMat.uniforms.uNatalTintColor.value.setHex(rolePal.natalHex);
        if (tMat.uniforms.uLiveTintColor) tMat.uniforms.uLiveTintColor.value.setHex(rolePal.liveHex);
        if (tMat.uniforms.uEmberTintColor) tMat.uniforms.uEmberTintColor.value.setHex(rolePal.emberHex);
        if (tMat.uniforms.uDeepSkyTintColor && rolePal.deepSkyHex !== undefined) {
          tMat.uniforms.uDeepSkyTintColor.value.setHex(rolePal.deepSkyHex);
        }
        if (tMat.uniforms.uLightPaper) tMat.uniforms.uLightPaper.value = rolePal.isLightPaper ? 1.0 : 0.0;
      }
      if (presetState.id && matDeepSkyMarkers?.uniforms?.uColor) {
        const rolePal = getRoleTintPaletteForPreset(presetState.id);
        if (rolePal.deepSkyHex !== undefined) {
          matDeepSkyMarkers.uniforms.uColor.value.setHex(rolePal.deepSkyHex);
        }
      }
    }
  }

  function setApertureZoom(zoom) {
    const safeZoom = toFiniteNumberOrNull(zoom);
    const next = safeZoom === null ? 1.0 : Math.max(0.5, Math.min(10.0, safeZoom));
    currentApertureZoom = next;
    syncSubGraticuleVisibility();
    const nextTier = getStarLabelZoomTier(next);
    if (nextTier !== currentStarLabelTier) {
      currentStarLabelTier = nextTier;
      if (reSolveForZoomTier(nextTier)) {
        return next;
      }
    }
    if (prevSolution && Math.abs(next - lastFlushedApertureZoom) > 0.015) {
      flushTextAndKnockouts(activeSmoothedLabels.length ? activeSmoothedLabels : prevSolution.labels, true);
    }
    return next;
  }

  function setCompassBearing(degOrNull) {
    let next = null;
    if (degOrNull !== null && degOrNull !== undefined && degOrNull !== "") {
      const parsed = toFiniteNumberOrNull(degOrNull);
      if (parsed === null) return currentCompassBearingDeg;
      next = ((parsed % 360) + 360) % 360;
      if (Object.is(next, -0)) next = 0;
    }
    currentCompassBearingDeg = next;

    const toggledNull = (next === null) !== (lastFlushedCompassBearingDeg === null);
    const angleMoved = next !== null && lastFlushedCompassBearingDeg !== null
      ? angularDeltaDeg(next, lastFlushedCompassBearingDeg) > 0.25
      : false;
    if (toggledNull || angleMoved) {
      syncLockedHorizonTypography(true);
      if (prevSolution) {
        flushTextAndKnockouts(activeSmoothedLabels.length ? activeSmoothedLabels : prevSolution.labels, true);
      }
    }
    return currentCompassBearingDeg;
  }

  function getCompassBearing() {
    return currentCompassBearingDeg;
  }

  function setFocusActive(val) {
    const num = toFiniteNumberOrNull(val) ?? 0.0;
    focusActiveRef.value = num;
    for (const mat of ownedMaterials) {
      if (mat.userData?.ignoreFocusActive) continue;
      if (mat.uniforms?.uFocusActive) mat.uniforms.uFocusActive.value = num;
    }
    knockoutLayer.setFocusActive(num);
  }

  function setLightDir(dirVec3) {
    if (!dirVec3) return;
    for (const mat of [matFrame, matZenith, matGcLight, matGcRails, matTypography, matDynTypography, matLockedHorizonTypography]) {
      if (mat.uniforms?.uLightDir) mat.uniforms.uLightDir.value.copy(dirVec3).normalize();
    }
  }

  function dispose() {
    scene.remove(root);
    neatlineGeom.dispose();
    horizonRimGeom.dispose();
    zenithGeom.dispose();
    natalRulesGeom.dispose();
    graticuleLines.geometry.dispose();
    subGraticuleLines.geometry.dispose();
    boundaryLines.geometry.dispose();
    planetLeaderLines.geometry.dispose();
    deepSkyMarkerLines.geometry.dispose();
    for (const grp of Object.values(bandGroups)) {
      grp.koMesh.geometry.dispose();
      grp.lightMesh.geometry.dispose();
      grp.darkMesh.geometry.dispose();
      grp.railsMesh.geometry.dispose();
    }
    textBatch.dispose();
    textAtlas.dispose();
    dynTextBatch.dispose();
    dynTextAtlas.dispose();
    lockedHorizonTextBatch.dispose();
    knockoutLayer.dispose();
    for (const m of ownedMaterials) m.dispose();
  }

  return {
    root,
    textAtlas,
    initFonts,
    updateLayout,
    stepAnimations,
    isAnimating: () => Boolean(
      hasActiveLabelOffsets ||
      hasActiveFocusEase ||
      (enableFocusedOrbit && focusedOrbitPlan && focusedOrbitPlan.placementsByEntity.size > 0) ||
      (prevSolution && Math.abs(getEffectiveApertureZoom() - lastFlushedApertureZoom) > 0.015)
    ),
    snapLabelMotion,
    setLayoutMode,
    flushDynamicLabels() {
      if (prevSolution) {
        flushTextAndKnockouts(activeSmoothedLabels.length ? activeSmoothedLabels : prevSolution.labels, false);
      }
    },
    getLayoutMode: () => layoutMode,
    setFocusedEntities,
    setFocusedOrbitEnabled: (on) => { enableFocusedOrbit = Boolean(on); },
    getFocusedOrbitPlan: () => focusedOrbitPlan,
    setLayerVisibility,
    setConstellationLabelsVisible,
    setConstellationNamesVisible,
    isConstellationNamesVisible,
    setStarLabelsVisible,
    isStarLabelsVisible,
    setConstellationLabelMode,
    setPlanetsVeilActive(on, planetsOnly = false) {
      const next = Boolean(on);
      const nextOnly = Boolean(planetsOnly);
      if (next === planetsVeilActive && nextOnly === planetsOnlyHideFeatures) return;
      const veilChanged = next !== planetsVeilActive;
      planetsVeilActive = next;
      planetsOnlyHideFeatures = nextOnly;
      if (veilChanged && latestSkyStateRef) {
        updateLayout(latestSkyStateRef, latestCatalogs, false);
      } else if (prevSolution) {
        flushTextAndKnockouts(activeSmoothedLabels.length ? activeSmoothedLabels : prevSolution.labels, false);
      }
    },
    setZodiacEntityIds,
    setMapTextScale,
    getMapTextScale,
    setSkyDetailMode,
    getSkyDetailMode,
    setVeiledHighlights,
    getVeiledHighlights,
    setDeepSkyEnabled,
    isDeepSkyEnabled,
    getVisibleDeepSkyObjects: () => latestDeepSkyObjects,
    setPrintLayerOptions,
    pick,
    applyZState,
    applyPreset,
    onPresetChange,
    setFocusActive,
    setApertureZoom,
    getApertureZoom: () => getEffectiveApertureZoom(),
    setCompassBearing,
    getCompassBearing,
    setLightDir,
    getLegendStarAnchors: () => currentFrameSpec.legendStarAnchors,
    getFrameSpec: () => currentFrameSpec,
    getLockedHorizonTypographyMesh: () => lockedHorizonTextMesh,
    syncLockedHorizonTypography,
    dispose,
  };
}
