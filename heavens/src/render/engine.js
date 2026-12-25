/**
 * Map of the Heavens — Unified Three.js r160 3D Relief & HDR Bloom Engine
 * =======================================================================
 * Orchestrates:
 *   - WebGL2 renderer + Pathfindr HalfFloatType 2.75-sigma circular HDR Bloom pipeline
 *   - Archival cotton-rag paper substrate + plate-mark deboss + seamless paper knockouts
 *   - Strict monotonic 19-layer Z-stack (`computeLayerZState(emboss)` — zero Z-fighting!)
 *   - GPU-projected 5-tier faceted 3D star jewelry + Mag 1-4 star knockouts
 *   - GPU-projected 3D beveled constellation engravings (1 draw call, 60fps time scrub!)
 *   - GPU-projected Milky Way micro-stipples with 64 dynamic label-pocket exclusions
 *   - Dynamic 3D sculpted Crescent Moon, ringed Saturn & bright naked-eye planets
 *   - First-class Multi-Target GPU Focus / Isolation (`uFocusTex` 256x1 DataTexture)
 *   - Smooth animated transitions between `ASA_SMITH_1850` <-> `GILDED_OBSIDIAN`
 *     and `zenith` full plate <-> `macro3q` 3/4 Gold-Foil Macro Relief camera!
 *
 * Strictly isolated under `heavens/src/render/`.
 */

import * as THREE from "../../../vendor/three.module.js";
import {
  ENTITY_SLOTS,
  LAYER_STACK_SPEC,
  SHEET,
  computeLayerZState,
  createFocusController,
  metersToUv,
  uvToMeters,
} from "../contracts.js";
import {
  findIauConstellationForJ2000Vec,
  toFiniteNumberOrNull,
} from "../ephemeris/compass-engine.js";
import {
  buildLockedApertureCollarData,
  computeCollarTrackingState,
} from "../layout/frame-geometry.js";
import { normalizeSkyDetailMode } from "../layout/label-solver.js";
import { createHdrBloomPipeline } from "./bloom.js";
import { createConstellationLayer } from "./constellation-layer.js";
import { createMilkyWayLayer } from "./milkyway-layer.js";
import { createPlanetLayer } from "./planet-meshes.js";
import { createSkyDemoLayer } from "./sky-demo-layer.js";
import { createDuneTarotLayer } from "./dune-tarot-layer.js";
import {
  DEFAULT_PRESET_ID,
  lerpPresetState,
  resolvePresetState,
} from "./presets.js";
import {
  createFocusDataTexture,
  createFoilInkMaterial,
  createSharedRenderUniforms,
  uploadFocusWeights,
} from "./shaders/foil-ink.glsl.js";
import {
  buildPaperSubstrateMesh,
  buildStageBackdropMesh,
  createMobileSheetPaperCurtainMaterial,
  createPaperKnockoutMaterial,
  createPaperSubstrateMaterial,
  releaseSharedPaperNoiseTexture,
  retainSharedPaperNoiseTexture,
} from "./shaders/paper.glsl.js";
import { buildFacetedStarGeometry, createStarLayer } from "./star-meshes.js";

function easeInOutCubic(t) {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/**
 * Pure Law-2 guarded GPU-composited canvas opacity attenuation for extended
 * mobile bottom-sheet pull-up toward the timeline (ZERO backdrop-filter!).
 * Maps dissolveT in [0, 1] -> smooth cubic-eased opacity in [1, 0].
 */
export function computeMobileSheetDissolveOpacity(dissolveT) {
  const d = toFiniteNumberOrNull(dissolveT);
  if (d === null) return 1.0;
  const clamped = Math.max(0, Math.min(1, d));
  if (clamped <= 0.001) return 1.0;
  const eased = clamped * clamped * (3.0 - 2.0 * clamped);
  return Math.max(0, Math.min(1, 1.0 - eased));
}

/**
 * Pure Hitchcock / full-bleed immersion zoom frustum solver for mobile bottom-sheet
 * dynamic pull-up.
 *   - When `immersionT === 0` (or omitted): 100% identical to the crisp circular
 *     framed aperture above the sheet (`61.95px <-> 181.86px` exact drag determinism).
 *   - As `immersionT` rises `0 -> 1` (Law-2 guarded, clamped `[0, 1]`): smoothly
 *     zooms the sky aperture outward from the framed circular disc into a full-bleed
 *     left-to-right edge-to-edge starfield spanning the horizontal window between
 *     `topSafePx` (timeline) and `bottomEdgePx` (rising drawer).
 */
export function computeMobileSheetImmersionFrustum({
  viewportW,
  viewportH,
  aspect,
  normalDiscVisualR,
  rest,
  topSafePx,
  bottomEdgePx,
  immersionT = 0,
  pushFromResting = false,
  horizonLabelPadPx = 16,
  discOuterRimRM = SHEET.discOuterRimRM,
}) {
  const rawTop = toFiniteNumberOrNull(topSafePx);
  const rawBot = toFiniteNumberOrNull(bottomEdgePx);
  if (rawTop === null || rawBot === null || !rest) return null;

  const rawImm = toFiniteNumberOrNull(immersionT);
  const immT = rawImm !== null ? Math.max(0, Math.min(1, rawImm)) : 0;

  const topY = Math.max(54, Math.min(viewportH * 0.54, rawTop));
  const botY = Math.max(topY + 116, Math.min(viewportH, rawBot));

  if (pushFromResting) {
    // Exact 0.000px C0 continuity at resting boundary: NEVER shrink below rest.normalOuterR!
    if (botY >= rest.restingClearBottomY && immT <= 0.0001) {
      return null;
    }
    const immEased = immT * immT * (3.0 - 2.0 * immT);
    const actualBotY = Math.max(topY + 16, Math.min(viewportH, rawBot));
    const windowH = Math.max(16, actualBotY - topY);
    const windowCenterY = topY + windowH * 0.5;
    const windowHalfH = Math.min(viewportH * 0.36, windowH * 0.5);
    const cornerRadiusPx = Math.hypot(viewportW * 0.5, windowHalfH);
    const immersedOuterR = Math.max(rest.normalOuterR * 1.32, viewportW * 0.58, cornerRadiusPx * 1.08);
    const finalOuterR = rest.normalOuterR + (immersedOuterR - rest.normalOuterR) * immEased;
    const finalCenterY = rest.normalCenterY + (windowCenterY - rest.normalCenterY) * immEased;
    const finalHalfW = (discOuterRimRM * viewportW) / Math.max(20, 2.0 * finalOuterR);
    const finalHalfH = finalHalfW / aspect;
    const bottomBreathY = finalHalfH * (2.0 * (finalCenterY / Math.max(1, viewportH)) - 1.0);
    return { halfW: finalHalfW, halfH: finalHalfH, bottomBreathY };
  }

  // Exact C0/C1 continuity: no shift or shrink while BOTH bottom edge clears restingClearBottomY
  // AND top edge clears restingClearTopY (unless extended immersion zoom is explicitly active).
  const restingClearTopY = Math.max(0, rest.normalCenterY - rest.normalOuterR - horizonLabelPadPx);
  if (botY >= rest.restingClearBottomY && topY <= restingClearTopY && immT <= 0.0001) {
    return null;
  }

  const availH = Math.max(116, botY - topY);
  // Max radius that fits cleanly inside [topY + PAD, botY - PAD], never exceeding normalOuterR.
  const desiredOuterR = Math.max(46, Math.min(rest.normalOuterR, availH * 0.5 - horizonLabelPadPx));
  // Clamp normalCenterY into [minCenterY, maxCenterY]:
  //   - At botY == restingClearBottomY: maxCenterY === normalCenterY (0.000px jump!)
  //   - As sheet rises: disc glides up 1:1 until top rim meets topY + PAD, then scales down smoothly centered (0.000px jump!)
  const minCenterY = topY + horizonLabelPadPx + desiredOuterR;
  const maxCenterY = botY - horizonLabelPadPx - desiredOuterR;
  const framedCenterY = maxCenterY <= minCenterY
    ? topY + availH * 0.5
    : Math.max(minCenterY, Math.min(maxCenterY, rest.normalCenterY));

  const framedHalfW = Math.max(normalDiscVisualR, (discOuterRimRM * viewportW) / Math.max(20, 2.0 * desiredOuterR));

  if (immT <= 0.0001) {
    const framedHalfH = framedHalfW / aspect;
    const bottomBreathY = framedHalfH * (2.0 * (framedCenterY / Math.max(1, viewportH)) - 1.0);
    return { halfW: framedHalfW, halfH: framedHalfH, bottomBreathY };
  }

  const immEased = immT * immT * (3.0 - 2.0 * immT);
  const actualBotY = Math.max(topY + 16, Math.min(viewportH, rawBot));
  const windowH = Math.max(16, actualBotY - topY);
  const windowCenterY = topY + windowH * 0.5;
  const finalCenterY = framedCenterY + (windowCenterY - framedCenterY) * immEased;

  const windowHalfH = Math.min(viewportH * 0.36, windowH * 0.5);
  const cornerRadiusPx = Math.hypot(viewportW * 0.5, windowHalfH);
  // Expand disc outer rim past all 4 corners of the horizontal timeline-to-drawer window
  // so stars & labels fill left-to-right edge-to-edge with zero dark arc corners peeking in.
  const immersedOuterR = Math.max(viewportW * 0.56, cornerRadiusPx * 1.06);
  const baseFramedOuterR = (discOuterRimRM * viewportW) / Math.max(1e-4, 2.0 * framedHalfW);
  const finalOuterR = baseFramedOuterR + (immersedOuterR - baseFramedOuterR) * immEased;

  const finalHalfW = (discOuterRimRM * viewportW) / Math.max(20, 2.0 * finalOuterR);
  const finalHalfH = finalHalfW / aspect;
  const bottomBreathY = finalHalfH * (2.0 * (finalCenterY / Math.max(1, viewportH)) - 1.0);
  return { halfW: finalHalfW, halfH: finalHalfH, bottomBreathY };
}

/**
 * Compute normalized key & rim light direction vectors from azimuth & elevation degrees.
 * Matches Blender's `apply_preset` / raking gallery rig (`az = 0` along +Y North, clockwise).
 */
function computeGalleryLightDirs(azDeg, elDeg, outKey, outRim) {
  const az = (azDeg * Math.PI) / 180;
  const el = (Math.max(6, Math.min(84, elDeg)) * Math.PI) / 180;
  const ce = Math.cos(el);
  const se = Math.sin(el);
  outKey.set(Math.sin(az) * ce, Math.cos(az) * ce, se).normalize();

  // Opposite low-angle warm rim light
  const rimAz = az + Math.PI;
  const rimEl = (18 * Math.PI) / 180;
  const rce = Math.cos(rimEl);
  const rse = Math.sin(rimEl);
  outRim.set(Math.sin(rimAz) * rce, Math.cos(rimAz) * rce, rse).normalize();
}

/**
 * Build crisp minimal fallback 3D double neatline & double horizon rim when `layoutBuilder`
 * is not provided (allows standalone visual verification of `engine.js`).
 */
function buildFallbackFrameGeometry() {
  const positions = [];
  function pushQuad(a, b, c, d) {
    positions.push(
      a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2],
      a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2]
    );
  }
  function addBeveledRing(pts, halfW, height) {
    const n = pts.length;
    const hwTop = halfW * 0.78;
    const bL = [], bR = [], tL = [], tR = [];
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const prev = pts[(i - 1 + n) % n];
      const next = pts[(i + 1) % n];
      const d1x = p[0] - prev[0], d1y = p[1] - prev[1];
      const l1 = Math.hypot(d1x, d1y) || 1;
      const n1x = -d1y / l1, n1y = d1x / l1;
      const d2x = next[0] - p[0], d2y = next[1] - p[1];
      const l2 = Math.hypot(d2x, d2y) || 1;
      const n2x = -d2y / l2, n2y = d2x / l2;
      const mx = n1x + n2x, my = n1y + n2y;
      const ml = Math.hypot(mx, my) || 1;
      const nx = mx / ml, ny = my / ml;
      const miter = Math.min(2.0, 1.0 / Math.max(0.4, nx * n1x + ny * n1y));
      bL.push([p[0] + nx * halfW * miter, p[1] + ny * halfW * miter, 0]);
      bR.push([p[0] - nx * halfW * miter, p[1] - ny * halfW * miter, 0]);
      tL.push([p[0] + nx * hwTop * miter, p[1] + ny * hwTop * miter, height]);
      tR.push([p[0] - nx * hwTop * miter, p[1] - ny * hwTop * miter, height]);
    }
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      pushQuad(tL[i], tR[i], tR[j], tL[j]);
      pushQuad(bL[i], tL[i], tL[j], bL[j]);
      pushQuad(bR[i], bR[j], tR[j], tR[i]);
    }
  }

  const hwOut = SHEET.widthM * 0.5 - SHEET.neatlineOuterInsetM;
  const hhOut = SHEET.heightM * 0.5 - SHEET.neatlineOuterInsetM;
  addBeveledRing(
    [[-hwOut, -hhOut], [hwOut, -hhOut], [hwOut, hhOut], [-hwOut, hhOut]],
    SHEET.neatlineOuterStrokeMm * 0.0005,
    0.00010
  );

  const hwIn = SHEET.widthM * 0.5 - SHEET.neatlineInnerInsetM;
  const hhIn = SHEET.heightM * 0.5 - SHEET.neatlineInnerInsetM;
  addBeveledRing(
    [[-hwIn, -hhIn], [hwIn, -hhIn], [hwIn, hhIn], [-hwIn, hhIn]],
    SHEET.neatlineInnerStrokeMm * 0.0005,
    0.00008
  );

  // Double horizon rim circles
  const nCircle = 160;
  const innerRim = [];
  const outerRim = [];
  for (let i = 0; i < nCircle; i++) {
    const a = (2 * Math.PI * i) / nCircle;
    const ca = Math.cos(a), sa = Math.sin(a);
    innerRim.push([SHEET.discCxM + SHEET.discRM * ca, SHEET.discCyM + SHEET.discRM * sa]);
    outerRim.push([SHEET.discCxM + SHEET.discOuterRimRM * ca, SHEET.discCyM + SHEET.discOuterRimRM * sa]);
  }
  addBeveledRing(innerRim, SHEET.discInnerRimStrokeMm * 0.0005, 0.00010);
  addBeveledRing(outerRim, SHEET.discOuterRimStrokeMm * 0.0005, 0.00008);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Create the Map of the Heavens Three.js rendering engine.
 */
export function createHeavensEngine({
  canvas,
  catalogs = {},
  layoutBuilder = null,
  initialPreset = DEFAULT_PRESET_ID,
  quality = "high",
  onFocusChange = null,
  onContextLost = null,
  onContextRestored = null,
}) {
  if (!canvas) {
    throw new Error("createHeavensEngine requires a valid HTMLCanvasElement `canvas`.");
  }

  // 1. WebGL2 Renderer
  const isCoarsePointer = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
  const capBridge = typeof window !== "undefined" ? window.Capacitor : null;
  const isNativeIosShell = Boolean(
    (capBridge && typeof capBridge.isNativePlatform === "function" && capBridge.isNativePlatform() && capBridge.getPlatform?.() === "ios") ||
    (typeof window !== "undefined" && window.location?.protocol === "capacitor:") ||
    (typeof document !== "undefined" && document.body?.classList?.contains("is-ios-native"))
  );
  const isMobileOrNative = isCoarsePointer || isNativeIosShell || (typeof window !== "undefined" && window.innerWidth <= 700);
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
    powerPreference: isMobileOrNative ? "default" : "high-performance",
  });
  renderer.info.autoReset = false;
  retainSharedPaperNoiseTexture();

  const scene = new THREE.Scene();

  // 2. Dual Cameras (exact Orthographic Zenith + Perspective 3/4 Macro Relief)
  const initW = Math.max(1, canvas.clientWidth || canvas.width || 1024);
  const initH = Math.max(1, canvas.clientHeight || canvas.height || 1024);
  const initAspect = initW / initH;

  // Zero-layout-thrash cached canvas DOM rect (updated on init, ResizeObserver, window.resize,
  // orientationchange, visualViewport.resize, and explicit invalidateCanvasRect() calls)
  let cachedCanvasRect = {
    left: 0,
    top: 0,
    right: initW,
    bottom: initH,
    width: initW,
    height: initH,
  };
  let canvasRectDirty = true;
  let cachedPortraitSafeValid = false;
  let cachedPortraitSafeSig = "";
  let cachedLandscapeChromeValid = false;
  let dirty = true;

  function refreshCanvasRect() {
    const r = canvas.getBoundingClientRect?.();
    if (r && r.width > 0 && r.height > 0) {
      cachedCanvasRect = {
        left: r.left,
        top: r.top,
        right: r.right,
        bottom: r.bottom,
        width: r.width,
        height: r.height,
      };
    } else {
      const w = canvas.clientWidth || canvas.width || (typeof window !== "undefined" ? window.innerWidth : 1024) || 1024;
      const h = canvas.clientHeight || canvas.height || (typeof window !== "undefined" ? window.innerHeight : 1024) || 1024;
      cachedCanvasRect = {
        left: 0,
        top: 0,
        right: w,
        bottom: h,
        width: w,
        height: h,
      };
    }
    canvasRectDirty = false;
    return cachedCanvasRect;
  }

  function invalidateCanvasRect() {
    canvasRectDirty = true;
    cachedPortraitSafeValid = false;
    cachedPortraitSafeSig = "";
    cachedLandscapeChromeValid = false;
  }

  function getCachedCanvasRect() {
    if (canvasRectDirty || !cachedCanvasRect || cachedCanvasRect.width <= 0 || cachedCanvasRect.height <= 0) {
      return refreshCanvasRect();
    }
    return cachedCanvasRect;
  }

  refreshCanvasRect();

  const handleViewportRectChange = () => {
    invalidateCanvasRect();
  };
  let canvasRectObserver = null;
  if (typeof ResizeObserver === "function") {
    try {
      canvasRectObserver = new ResizeObserver(() => {
        refreshCanvasRect();
      });
      canvasRectObserver.observe(canvas);
      if (canvas.parentElement) canvasRectObserver.observe(canvas.parentElement);
    } catch {
      canvasRectObserver = null;
    }
  }
  if (typeof window !== "undefined") {
    window.addEventListener("resize", handleViewportRectChange, { passive: true });
    window.addEventListener("orientationchange", handleViewportRectChange, { passive: true });
    window.visualViewport?.addEventListener?.("resize", handleViewportRectChange, { passive: true });
  }

  const orthoCam = new THREE.OrthographicCamera(-0.25, 0.25, 0.28, -0.28, 0.85, 1.55);
  orthoCam.position.set(0, 0, 1.2);
  orthoCam.lookAt(0, 0, 0);

  const perspCam = new THREE.PerspectiveCamera(24.0, initAspect, 0.06, 2.5);
  perspCam.up.set(0, 0, 1);

  let activeCamera = orthoCam;

  // 3. Preset State & Smooth Morph State
  let targetPresetId = initialPreset;
  let currentVisualState = resolvePresetState(initialPreset);
  let fromVisualState = currentVisualState;
  let toVisualState = currentVisualState;
  let presetTransitionT = 1.0;
  const PRESET_TRANSITION_SEC = 0.45;

  // Interactive gallery raking light offset
  let rakingOffsetAzDeg = 0;
  let rakingOffsetElDeg = 0;

  // 4. Multi-Target Focus Controller + GPU 256x1 DataTexture
  const focus = createFocusController({
    dimLevel: 0.16,
    highlightBoost: 1.18,
    dampSpeed: 11.5,
  });
  const focusTexObj = createFocusDataTexture();
  let focusActiveBlend = 0.0;
  let lastOuterFocusSig = "";

  const OUTER_PLANET_ENTITY_IDS = [
    ENTITY_SLOTS.PLANET_IDS.Uranus,
    ENTITY_SLOTS.PLANET_IDS.Neptune,
    ENTITY_SLOTS.PLANET_IDS.Pluto,
  ];

  function augmentSkyStateForFocus(skyState) {
    if (!skyState) return skyState;
    const showOuter = skyState.showOuterPlanets !== false || skyVeilMode === "planets";
    return {
      ...skyState,
      showOuterPlanets: showOuter,
      isPlanetsVeil: skyVeilMode === "planets" || skyVeilMode === "focus",
      focusedEntityIds: focus.selected,
    };
  }

  // Augment focus with deterministic QA snap + GPU upload + optional change callback
  const origToggle = focus.toggle;
  const origSelectMany = focus.selectMany;
  const origClear = focus.clear;
  const notifyFocus = () => {
    const ids = Array.from(focus.selected);
    const outerSig = OUTER_PLANET_ENTITY_IDS.filter((id) => focus.selected.has(id)).join(",");
    if (latestSkyState) {
      const augSky = augmentSkyStateForFocus(latestSkyState);
      planetLayer.update(augSky, focus.selected);
      if (outerSig !== lastOuterFocusSig) {
        lastOuterFocusSig = outerSig;
        if (layoutInstance && typeof layoutInstance.updateLayout === "function") {
          layoutInstance.updateLayout(augSky, catalogs, true);
          layoutInstance.applyZState?.(currentZStack);
        }
      }
    } else {
      lastOuterFocusSig = outerSig;
    }
    layoutInstance?.setFocusedEntities?.(ids);
    if (typeof onFocusChange === "function") {
      onFocusChange(ids);
    }
    selectionRenderPending = true;
    markDirty();
  };
  focus.toggle = (entityIdx, multi = true) => {
    origToggle(entityIdx, multi);
    notifyFocus();
  };
  focus.selectMany = (indices) => {
    origSelectMany(indices);
    notifyFocus();
  };
  focus.clear = () => {
    origClear();
    notifyFocus();
  };
  focus.snapAndUpload = () => {
    focus.snap();
    focusActiveBlend = focus.isActive() ? 1.0 : 0.0;
    sharedUniforms.uFocusActive.value = focusActiveBlend;
    uploadFocusWeights(focusTexObj, focus.weights);
    selectionRenderPending = true;
    markDirty();
  };

  // 5. Shared Render Uniforms
  const sharedUniforms = createSharedRenderUniforms(
    currentVisualState,
    focusTexObj.texture
  );
  sharedUniforms.uApertureZoom = { value: 1.0 };
  // Zoom-invariant base meters-per-pixel uniform for the locked outer aperture collar & rim typography
  const collarMetersPerPixelUniform = { value: sharedUniforms.uMetersPerPixel.value };

  // 6. HDR 2.75-Sigma Circular Bloom Pipeline
  const bloomPipeline = createHdrBloomPipeline({
    renderer,
    scene,
    camera: activeCamera,
    width: initW,
    height: initH,
    bloomConfig: currentVisualState.bloom,
    quality,
  });

  // 7. Paper Plate Substrate (16x20 poster mode) + Edge-to-Edge Stage Backdrop (full-screen sky circle mode)
  const paperMaterial = createPaperSubstrateMaterial(sharedUniforms, { name: "Mat_Archival_Paper", applyPlateDeboss: true });
  const paperPlate = buildPaperSubstrateMesh(paperMaterial);
  scene.add(paperPlate);

  const stageBackdropMaterial = createPaperSubstrateMaterial(sharedUniforms, { name: "Mat_Stage_Backdrop", applyPlateDeboss: false });
  const stageBackdropMesh = buildStageBackdropMesh(stageBackdropMaterial);
  scene.add(stageBackdropMesh);

  const sheetCutoffCurtainMat = createMobileSheetPaperCurtainMaterial(sharedUniforms, {
    name: "Mat_Mobile_Sheet_Paper_Curtain",
  });
  const sheetCutoffCurtainMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(8.0, 8.0, 2, 2),
    sheetCutoffCurtainMat
  );
  sheetCutoffCurtainMesh.name = "Mobile_Sheet_Paper_Curtain";
  sheetCutoffCurtainMesh.position.set(SHEET.discCxM, SHEET.discCyM, 0.012);
  sheetCutoffCurtainMesh.renderOrder = 60;
  sheetCutoffCurtainMesh.frustumCulled = false;
  sheetCutoffCurtainMesh.visible = false;
  const sheetCutoffCurtainGroup = new THREE.Group();
  sheetCutoffCurtainGroup.name = "Layer_Mobile_Sheet_Paper_Curtain";
  sheetCutoffCurtainGroup.renderOrder = 100;
  sheetCutoffCurtainGroup.visible = false;
  sheetCutoffCurtainGroup.add(sheetCutoffCurtainMesh);
  scene.add(sheetCutoffCurtainGroup);

  let layoutMode = "plate"; // "plate" (16x20 poster) | "stage" (full-screen sky circle)
  let fullScreenFraming = false;
  let guidedTourFraming = false;
  let mobileBroadsheet = false;
  let mobileSheetFraming = false;
  let mobileSheetCompact = false;
  let mobileSheetDynamicBounds = null; // null | { topSafePx, bottomEdgePx, cutoffPx, timelineBottomPx, crownBottomPx, immersionT, dissolveT, pushFromResting, curtainOnly, disableCurtain }
  let mobileSheetFocusTargetX = 0.0; // world offset from discCxM in meters
  let mobileSheetFocusTargetY = 0.0; // world offset from discCyM in meters
  let mobileSheetFocusCurX = 0.0;
  let mobileSheetFocusCurY = 0.0;
  let mobileSheetFocusActive = false;
  let mobileSheetFocusSettling = false;
  let lastAppliedFocusWorldX = 0.0;
  let lastAppliedFocusWorldY = 0.0;
  let mobileSheetFocusVec = null; // null | Float64Array(3) J2000 unit vector for live spin re-projection
  const _mobileSheetFocusVecBuf = new Float64Array(3);
  let mobileSheetFocusPairActive = false;
  const _mobileSheetFocusVecABuf = new Float64Array(3);
  const _mobileSheetFocusVecBBuf = new Float64Array(3);
  let wheelViewPaperOnly = false;
  const _topBlurTintScratch = [0.11, 0.10, 0.08];
  const _topBlurOpts = {
    enabled: false,
    timelineBottomPx: 116,
    crownBottomPx: 70,
    strength: 0,
    tintRgb: _topBlurTintScratch,
  };
  let lastAppliedCanvasDissolveOpacity = "";
  paperPlate.visible = true;
  stageBackdropMesh.visible = false;

  function applyMobileSheetDissolveOpacity(dissolveT) {
    if (!canvas?.style) return;
    const op = computeMobileSheetDissolveOpacity(dissolveT);
    if (op >= 0.999) {
      if (lastAppliedCanvasDissolveOpacity !== "") {
        canvas.style.opacity = "";
        lastAppliedCanvasDissolveOpacity = "";
      }
      return;
    }
    const nextStr = op.toFixed(3);
    if (nextStr !== lastAppliedCanvasDissolveOpacity) {
      canvas.style.opacity = nextStr;
      lastAppliedCanvasDissolveOpacity = nextStr;
    }
  }

  // 7a. Quick Constellation Veil / Pure Stars / Deep Sky / Planets-Only / Reading Focus Mode State (smoothly damped at 60fps!)
  const SKY_VEIL_MODES = Object.freeze({
    figures: Object.freeze({ art: 1.0,  bnd: 1.0,  grid: 1.0,  stars: 1.0,  mw: 1.0,  ecliptic: 1.0,  gc: 1.0,  labels: true, labelMode: "all" }),
    veiled:  Object.freeze({ art: 0.22, bnd: 0.30, grid: 0.42, stars: 0.94, mw: 0.72, ecliptic: 0.88, gc: 0.70, labels: true, labelMode: "all" }),
    stars:   Object.freeze({ art: 0.0,  bnd: 0.0,  grid: 0.0,  stars: 1.0,  mw: 0.88, ecliptic: 0.28, gc: 0.22, labels: true, labelMode: "focused_only" }),
    deep:    Object.freeze({ art: 0.44, bnd: 0.34, grid: 0.48, stars: 1.0,  mw: 1.0,  ecliptic: 0.88, gc: 0.78, labels: true, labelMode: "all" }),
    planets: Object.freeze({ art: 0.0,  bnd: 0.0,  grid: 0.0,  stars: 0.0,  mw: 0.0,  ecliptic: 0.40, gc: 0.0,  labels: true, labelMode: "none" }),
    focus:   Object.freeze({ art: 0.14, bnd: 0.10, grid: 0.14, stars: 0.32, mw: 0.16, ecliptic: 0.45, gc: 0.24, labels: true, labelMode: "focused_only" }),
  });
  let skyVeilMode = "figures";
  let artVeilCur = 1.0, artVeilTarget = 1.0;
  let bndVeilCur = 1.0, bndVeilTarget = 1.0;
  let gridVeilCur = 1.0, gridVeilTarget = 1.0;
  let starVeilCur = 1.0, starVeilTarget = 1.0;
  let mwVeilCur = 1.0, mwVeilTarget = 1.0;
  let eclipticVeilCur = 1.0, eclipticVeilTarget = 1.0;
  let gcVeilCur = 1.0, gcVeilTarget = 1.0;
  // Independent Sky Layer Toggles & Constellation Art Opacity state (1:1 synced with View menu via getSkyLayerToggles)
  let constellationNamesVisible = true;
  let constellationArtVisible = true;
  let constellationArtOpacity = 1.0;
  let lastNonZeroArtOpacity = 1.0;
  let starsVisible = true;
  let lastNonZeroStarVeil = 1.0;
  let deepSkyToggleEnabled = false;
  // Gentle background dimming when an interactive 3D Sky Demo is active (restored cleanly on clearSkyDemo!)
  let demoDimCur = 1.0, demoDimTarget = 1.0;
  // Guided Tour Minimal Spotlight Veil: 0 = off, 1 = pure stars (named constellations only), 2 = 12-zodiac belt + ghosted 76
  let guidedSpotlightMode = 0;

  // 7b. Ahsoka Suspended Holographic Gold & Seatos-Cyan Dust Motes (visible ONLY when holo.dustOpacity > 0.01)
  const holoDustCount = 260;
  const dustPos = new Float32Array(holoDustCount * 3);
  const dustSeed = new Float32Array(holoDustCount * 3);
  for (let i = 0; i < holoDustCount; i++) {
    // Deterministic Halton-like scatter across stage (-0.42..+0.42 m)
    const u1 = ((i * 0.61803398875) % 1);
    const u2 = ((i * 0.75487766625) % 1);
    const u3 = ((i * 0.38196601125) % 1);
    dustPos[i * 3 + 0] = SHEET.discCxM + (u1 - 0.5) * 0.72;
    dustPos[i * 3 + 1] = SHEET.discCyM + (u2 - 0.5) * 0.62;
    dustPos[i * 3 + 2] = 0.0022 + u3 * 0.014;
    dustSeed[i * 3 + 0] = u1;
    dustSeed[i * 3 + 1] = u2;
    dustSeed[i * 3 + 2] = u3;
  }
  const holoDustGeo = new THREE.BufferGeometry();
  holoDustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
  holoDustGeo.setAttribute("aSeed", new THREE.BufferAttribute(dustSeed, 3));
  const holoDustMat = new THREE.ShaderMaterial({
    name: "Mat_Ahsoka_HoloDust",
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uDustOpacity: { value: currentVisualState.holo?.dustOpacity ?? 0.0 },
      uPixelRatio: { value: bloomPipeline.getStatus().pixelRatio || 1 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aSeed;
      uniform float uTime;
      uniform float uPixelRatio;
      varying float vPhase;
      varying float vCyan;
      void main() {
        vec3 p = position;
        float t = uTime * (0.14 + 0.16 * aSeed.z);
        p.x += sin(t + aSeed.x * 6.2831) * 0.009;
        p.y += cos(t * 0.85 + aSeed.y * 6.2831) * 0.008;
        vPhase = 0.45 + 0.55 * sin(uTime * (0.9 + 1.4 * aSeed.x) + aSeed.y * 12.0);
        vCyan = step(0.82, aSeed.z);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = (1.6 + 2.4 * aSeed.y) * uPixelRatio;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uDustOpacity;
      varying float vPhase;
      varying float vCyan;
      void main() {
        if (uDustOpacity < 0.01) discard;
        vec2 c = gl_PointCoord - vec2(0.5);
        float d = length(c) * 2.0;
        if (d > 1.0) discard;
        float soft = exp(-d * d * 3.2);
        vec3 gold = vec3(1.0, 0.84, 0.44);
        vec3 cyan = vec3(0.45, 0.88, 1.0);
        vec3 col = mix(gold, cyan, vCyan) * (0.65 + 0.55 * vPhase);
        float alpha = soft * vPhase * uDustOpacity * 0.62;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const holoDustPoints = new THREE.Points(holoDustGeo, holoDustMat);
  holoDustPoints.name = "Ahsoka_Holo_Dust_Motes";
  holoDustPoints.renderOrder = 30;
  holoDustPoints.visible = (currentVisualState.holo?.dustOpacity ?? 0.0) > 0.01;
  scene.add(holoDustPoints);

  // 7b. Esoteric Horizon-Circle Directional Pull Shader (2-slot annular rim glow
  //     pulling softly toward below-horizon or zoomed-offscreen focused targets; 0 draw calls when idle)
  const HORIZON_PULL_PALETTES = {
    ASA_SMITH_1850: {
      primary: [0.791, 0.540, 0.188],
      core:    [0.888, 0.799, 0.624],
      accent:  [0.584, 0.451, 0.246],
      cyan:    [0.320, 0.860, 1.000],
      ember:   [0.694, 0.122, 0.065],
      hdrGain: 1.02,
    },
    AHSOKA_HOLO: {
      primary: [0.905, 0.624, 0.156],
      core:    [0.716, 0.807, 0.913],
      accent:  [0.150, 0.761, 1.000],
      cyan:    [0.240, 0.880, 1.000],
      ember:   [0.913, 0.109, 0.048],
      hdrGain: 1.22,
    },
    GILDED_OBSIDIAN: {
      primary: [0.939, 0.591, 0.102],
      core:    [1.000, 0.871, 0.552],
      accent:  [0.624, 0.275, 0.042],
      cyan:    [0.340, 0.880, 1.000],
      ember:   [1.000, 0.122, 0.047],
      hdrGain: 1.32,
    },
    ROSE_AMETHYST: {
      primary: [0.960, 0.720, 0.860],
      core:    [1.000, 0.960, 0.985],
      accent:  [0.880, 0.580, 0.840],
      cyan:    [0.920, 0.720, 0.880],
      ember:   [0.950, 0.320, 0.480],
      hdrGain: 1.14,
    },
    DUNE_TAROT: {
      primary: [0.930, 0.620, 0.160],
      core:    [0.990, 0.860, 0.540],
      accent:  [0.140, 0.680, 1.000],
      cyan:    [0.220, 0.780, 1.000],
      ember:   [0.960, 0.260, 0.060],
      hdrGain: 1.24,
    },
    CELESTIAL_EMERALD: {
      primary: [0.890, 0.830, 0.620],
      core:    [0.980, 0.950, 0.860],
      accent:  [0.540, 0.880, 0.740],
      cyan:    [0.460, 0.920, 0.780],
      ember:   [0.920, 0.280, 0.160],
      hdrGain: 1.10,
    },
    COSMIC_ROSE: {
      primary: [0.960, 0.720, 0.860],
      core:    [1.000, 0.960, 0.985],
      accent:  [0.880, 0.580, 0.840],
      cyan:    [0.920, 0.720, 0.880],
      ember:   [0.950, 0.320, 0.480],
      hdrGain: 1.14,
    },
    COSMIC_EMERALD: {
      primary: [0.890, 0.780, 0.440],
      core:    [0.980, 0.950, 0.820],
      accent:  [0.320, 0.880, 0.680],
      cyan:    [0.460, 0.920, 0.780],
      ember:   [0.920, 0.280, 0.160],
      hdrGain: 1.16,
    },
    CELESTIAL_SKY: {
      primary: [0.960, 0.985, 1.000],
      core:    [1.000, 0.992, 0.920],
      accent:  [1.000, 0.910, 0.620],
      cyan:    [0.560, 0.920, 1.000],
      ember:   [0.960, 0.420, 0.340],
      hdrGain: 1.08,
    },
    ARCHIVAL_SUN: {
      primary: [0.220, 0.155, 0.075],
      core:    [0.140, 0.095, 0.045],
      accent:  [0.090, 0.365, 0.480],
      cyan:    [0.090, 0.365, 0.480],
      ember:   [0.680, 0.180, 0.105],
      hdrGain: 0.92,
    },
  };

  function resolveHorizonPullRgb(pullPal, tone) {
    const t = String(tone || "gold").toLowerCase();
    if (t === "retrograde" || t === "tension" || t === "ember" || t === "opposition" || t === "square") {
      return pullPal.ember;
    }
    if (t === "cyan" || t === "live") {
      return pullPal.cyan || pullPal.accent;
    }
    if (t === "flow" || t === "sextile" || t === "trine" || t === "open") {
      return pullPal.cyan || pullPal.accent;
    }
    return pullPal.primary;
  }

  const horizonPullGeo = new THREE.RingGeometry(SHEET.discRM - 0.0052, SHEET.discOuterRimRM + 0.0086, 192, 1);
  function createHorizonPullMaterial(matName) {
    return new THREE.ShaderMaterial({
      name: matName,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.NormalBlending,
      uniforms: {
        uTime: sharedUniforms.uTime,
        uDiscCenter: sharedUniforms.uDiscCenter,
        uDiscRadius: sharedUniforms.uDiscRadius,
        uMetersPerPixel: sharedUniforms.uMetersPerPixel,
        uPullAngle: { value: 0.0 },
        uPullStrength: { value: 0.0 },
        uPullColor: { value: new THREE.Color().setRGB(0.791, 0.540, 0.188, THREE.LinearSRGBColorSpace) },
        uPullCoreColor: { value: new THREE.Color().setRGB(0.888, 0.799, 0.624, THREE.LinearSRGBColorSpace) },
        uPullHdrGain: { value: 1.02 },
        uPullSpanRad: { value: 0.46 },
        uPullCollarZoom: { value: 1.0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vLocalXY;
        void main() {
          vLocalXY = position.xy;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform float uTime;
        uniform vec2  uDiscCenter;
        uniform float uDiscRadius;
        uniform float uMetersPerPixel;
        uniform float uPullAngle;
        uniform float uPullStrength;
        uniform vec3  uPullColor;
        uniform vec3  uPullCoreColor;
        uniform float uPullHdrGain;
        uniform float uPullSpanRad;
        uniform float uPullCollarZoom;

        varying vec2 vLocalXY;

        const float PI     = 3.14159265359;
        const float TWO_PI = 6.28318530718;

        void main() {
          if (uPullStrength < 0.002) discard;

          vec2 rel = vLocalXY;
          float r = length(rel);
          float ang = atan(rel.y, rel.x);

          // Exact branchless shortest angular distance in [-PI, PI)
          float dAng = mod(ang - uPullAngle + PI, TWO_PI) - PI;
          float absDA = abs(dAng);

          float breath = 0.88 + 0.12 * sin(uTime * 1.85);
          float coreArc = exp(-0.5 * pow(absDA / max(0.09, uPullSpanRad * 0.44), 2.0));
          float wideArc = exp(-0.5 * pow(absDA / max(0.18, uPullSpanRad), 2.0));
          float convergeWave = 0.80 + 0.20 * cos(absDA * 14.0 + uTime * 2.4);

          float pxW = max(0.00030, uMetersPerPixel * max(1.0, uPullCollarZoom) * 1.40);
          float rInner = uDiscRadius;
          float rHair  = rInner - 0.0026;
          float rOuter = rInner + 0.0028;

          float ringInner = exp(-0.5 * pow((r - rInner) / max(0.00060, pxW), 2.0));
          float ringOuter = exp(-0.5 * pow((r - rOuter) / max(0.00052, pxW), 2.0));
          float ringHair  = exp(-0.5 * pow((r - rHair)  / max(0.00036, pxW), 2.0)) * 0.62;
          float channelGlow = exp(-0.5 * pow((r - (rInner + 0.0014)) / 0.0038, 2.0)) * 0.44;

          float azRad = ang - 0.5 * PI;
          float tick5  = pow(max(0.0, cos(azRad * 72.0)), 18.0);
          float tick15 = pow(max(0.0, cos(azRad * 24.0)), 28.0);
          float inMinorBand = smoothstep(rInner - 0.0004, rInner + 0.0002, r)
                            * (1.0 - smoothstep(rInner + 0.0015, rInner + 0.0022, r));
          float inMajorBand = smoothstep(rInner - 0.0005, rInner + 0.0002, r)
                            * (1.0 - smoothstep(rOuter - 0.0002, rOuter + 0.0007, r));
          float tickShimmer = (tick5 * inMinorBand * 0.72 + tick15 * inMajorBand * 1.20)
                            * wideArc * (0.76 + 0.24 * sin(uTime * 2.8 - absDA * 10.0));

          float arcTan = dAng * rOuter;
          float drTip  = r - (rOuter + 0.0046);
          float chevHalfW = max(0.0, -drTip * 0.86);
          float insideV = smoothstep(-0.0042, -0.0034, drTip) * (1.0 - smoothstep(-0.0002, 0.0003, drTip));
          float chevEdge = exp(-0.5 * pow((abs(arcTan) - chevHalfW) / max(0.00028, pxW * 0.82), 2.0)) * insideV;
          float chevFill = (1.0 - smoothstep(chevHalfW - 0.0003, chevHalfW + 0.0003, abs(arcTan))) * insideV * 0.56;
          float radialStem = exp(-0.5 * pow(abs(arcTan) / max(0.00028, pxW * 0.75), 2.0))
                           * smoothstep(rInner - 0.0022, rInner - 0.0010, r)
                           * (1.0 - smoothstep(rOuter + 0.0032, rOuter + 0.0042, r));
          float pointer = clamp(chevEdge * 1.25 + chevFill + radialStem * 0.85, 0.0, 1.25) * breath;

          float trackEnergy = (ringInner * 1.08 + ringOuter * 0.94 + ringHair) * (0.40 * wideArc + 0.90 * coreArc) * convergeWave;
          float glowEnergy  = channelGlow * wideArc * breath;
          float totalMask   = clamp(trackEnergy + glowEnergy + tickShimmer + pointer, 0.0, 1.45);

          float coreMix = clamp(coreArc * 0.60 * (ringInner + ringOuter * 0.7) + pointer * 0.68, 0.0, 1.0);
          vec3 col = mix(uPullColor, uPullCoreColor, coreMix) * uPullHdrGain;
          float alpha = clamp(totalMask * uPullStrength * breath * 0.96, 0.0, 0.98);

          if (alpha < 0.005) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
  }

  const horizonPullMat = createHorizonPullMaterial("Mat_Horizon_Directional_Pull");
  const horizonPullMesh = new THREE.Mesh(horizonPullGeo, horizonPullMat);
  horizonPullMesh.name = "Horizon_Directional_Pull_Ring";
  horizonPullMesh.position.set(SHEET.discCxM, SHEET.discCyM, 0.00022);
  horizonPullMesh.frustumCulled = false;
  horizonPullMesh.visible = false;
  scene.add(horizonPullMesh);

  const horizonPullMatSecondary = createHorizonPullMaterial("Mat_Horizon_Directional_Pull_Secondary");
  const horizonPullMeshSecondary = new THREE.Mesh(horizonPullGeo, horizonPullMatSecondary);
  horizonPullMeshSecondary.name = "Horizon_Directional_Pull_Ring_Secondary";
  horizonPullMeshSecondary.position.set(SHEET.discCxM, SHEET.discCyM, 0.000223);
  horizonPullMeshSecondary.frustumCulled = false;
  horizonPullMeshSecondary.visible = false;
  scene.add(horizonPullMeshSecondary);

  const horizonPullSlots = [
    {
      mesh: horizonPullMesh,
      mat: horizonPullMat,
      angleCur: 0.0,
      strengthCur: 0.0,
      tone: "gold",
      label: "",
      isBelow: false,
    },
    {
      mesh: horizonPullMeshSecondary,
      mat: horizonPullMatSecondary,
      angleCur: 0.0,
      strengthCur: 0.0,
      tone: "cyan",
      label: "",
      isBelow: false,
    },
  ];

  // 7c. Locked Outer Instrument Collar & Exterior Aperture Mask (Stage Zoom Mode ONLY;
  //     stays strictly hidden in 16x20 "plate" mode and during cleanPrintMode!)
  function rawToCollarBufferGeo(raw) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(raw.positions, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(raw.normals, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(raw.uvs, 2));
    geo.setAttribute("aEntityIndex", new THREE.BufferAttribute(raw.entityIndices, 1));
    geo.setIndex(new THREE.BufferAttribute(raw.indices, 1));
    return geo;
  }

  const lockedCollarData = buildLockedApertureCollarData({
    innerRimRM: SHEET.discRM,
    outerRimRM: SHEET.discOuterRimRM,
    innerRimStrokeMm: SHEET.discInnerRimStrokeMm,
    outerRimStrokeMm: SHEET.discOuterRimStrokeMm,
    maskOuterRM: 4.5,
  });

  const lockedApertureMaskMat = createPaperKnockoutMaterial(sharedUniforms, {
    name: "Mat_Locked_Aperture_Mask",
    projectionMode: "sheet",
    clipR: 100.0,
    useMeshTransformZ: true,
    useLocalPaperSpace: true,
    useFocus: false,
    depthWrite: true,
    side: THREE.DoubleSide,
  });
  const lockedApertureCollarMat = createFoilInkMaterial(sharedUniforms, {
    name: "Mat_Locked_Aperture_Collar",
    projectionMode: "sheet",
    baseRgb: currentVisualState.ink.primaryRgb,
    opacity: 1.0,
    clipR: 100.0,
    useEntityAttribute: true,
    entityAttrName: "aEntityIndex",
    useMeshTransformZ: true,
    useFocus: false,
    metersPerPixelUniform: collarMetersPerPixelUniform,
    side: THREE.DoubleSide,
  });

  const lockedApertureCollarGroup = new THREE.Group();
  lockedApertureCollarGroup.name = "Locked_Aperture_Collar_Group";
  lockedApertureCollarGroup.position.set(SHEET.discCxM, SHEET.discCyM, 0.004);
  lockedApertureCollarGroup.visible = false;

  const lockedApertureMaskMesh = new THREE.Mesh(
    rawToCollarBufferGeo(lockedCollarData.apertureMaskData),
    lockedApertureMaskMat
  );
  lockedApertureMaskMesh.name = "Locked_Aperture_Mask_Ring";
  lockedApertureMaskMesh.position.z = 0.0;
  lockedApertureMaskMesh.frustumCulled = false;

  const lockedCollarRimMesh = new THREE.Mesh(
    rawToCollarBufferGeo(lockedCollarData.rimMerged),
    lockedApertureCollarMat
  );
  lockedCollarRimMesh.name = "Locked_Aperture_Double_Rim";
  lockedCollarRimMesh.position.z = 0.000018;
  lockedCollarRimMesh.frustumCulled = false;

  const lockedCollarTicksMesh = new THREE.Mesh(
    rawToCollarBufferGeo(lockedCollarData.ticksMerged),
    lockedApertureCollarMat
  );
  lockedCollarTicksMesh.name = "Locked_Aperture_Azimuth_Ticks";
  lockedCollarTicksMesh.position.z = 0.000022;
  lockedCollarTicksMesh.frustumCulled = false;

  const lockedCollarIndexMesh = new THREE.Mesh(
    rawToCollarBufferGeo(lockedCollarData.indexStrokeMerged),
    lockedApertureCollarMat
  );
  lockedCollarIndexMesh.name = "Locked_Aperture_Bearing_Index";
  lockedCollarIndexMesh.position.z = 0.000026;
  lockedCollarIndexMesh.frustumCulled = false;
  lockedCollarIndexMesh.visible = false;

  lockedApertureCollarGroup.add(
    lockedApertureMaskMesh,
    lockedCollarRimMesh,
    lockedCollarTicksMesh,
    lockedCollarIndexMesh
  );
  scene.add(lockedApertureCollarGroup);

  let explicitHorizonPull = null;
  let currentHorizonPullState = { active: false, strength: 0.0, angleRad: 0.0, tone: "gold" };

  // 8. Monotonic 19-Layer Group Registry & Pre-Configured Layer Materials
  const layerGroups = {};
  for (const [key] of LAYER_STACK_SPEC) {
    const grp = new THREE.Group();
    grp.name = `Layer_${key}`;
    layerGroups[key] = grp;
    scene.add(grp);
  }

  // Reusable Foil/Ink & Knockout materials for layoutBuilder & sheet layers
  const materials = {
    paper: paperMaterial,
    graticule: createFoilInkMaterial(sharedUniforms, {
      name: "Mat_Ink_Graticule",
      projectionMode: "sheet",
      baseRgb: currentVisualState.ink.graticuleRgb,
      opacity: currentVisualState.opacity.graticule,
      clipR: 0.996,
      entityDefault: ENTITY_SLOTS.GRATICULE,
      useFocus: true,
    }),
    boundaries: createFoilInkMaterial(sharedUniforms, {
      name: "Mat_Ink_Boundaries",
      projectionMode: "sheet",
      baseRgb: currentVisualState.ink.boundariesRgb,
      opacity: currentVisualState.opacity.boundaries,
      clipR: 0.994,
      entityDefault: ENTITY_SLOTS.BOUNDARIES,
      useFocus: true,
    }),
    asterism: createFoilInkMaterial(sharedUniforms, {
      name: "Mat_Ink_Asterism",
      projectionMode: "sheet",
      baseRgb: currentVisualState.ink.asterismRgb,
      opacity: currentVisualState.opacity.asterism,
      clipR: 0.994,
      useEntityAttribute: true,
      useFocus: true,
    }),
    gc_meridian_ko: createPaperKnockoutMaterial(sharedUniforms, {
      name: "Mat_GC_Meridian_KO",
      projectionMode: "sheet",
      clipR: 0.998,
      entityDefault: ENTITY_SLOTS.MERIDIAN,
      useFocus: true,
    }),
    gc_meridian: createFoilInkMaterial(sharedUniforms, {
      name: "Mat_GC_Meridian",
      projectionMode: "sheet",
      baseRgb: currentVisualState.ink.greatCircleRgb,
      opacity: currentVisualState.opacity.railroad,
      clipR: 0.998,
      entityDefault: ENTITY_SLOTS.MERIDIAN,
      useFocus: true,
    }),
    gc_equator_ko: createPaperKnockoutMaterial(sharedUniforms, {
      name: "Mat_GC_Equator_KO",
      projectionMode: "sheet",
      clipR: 0.998,
      entityDefault: ENTITY_SLOTS.EQUATOR,
      useFocus: true,
    }),
    gc_equator: createFoilInkMaterial(sharedUniforms, {
      name: "Mat_GC_Equator",
      projectionMode: "sheet",
      baseRgb: currentVisualState.ink.greatCircleRgb,
      opacity: currentVisualState.opacity.railroad,
      clipR: 0.998,
      entityDefault: ENTITY_SLOTS.EQUATOR,
      useFocus: true,
    }),
    gc_ecliptic_ko: createPaperKnockoutMaterial(sharedUniforms, {
      name: "Mat_GC_Ecliptic_KO",
      projectionMode: "sheet",
      clipR: 0.998,
      entityDefault: ENTITY_SLOTS.ECLIPTIC,
      useFocus: true,
    }),
    gc_ecliptic: createFoilInkMaterial(sharedUniforms, {
      name: "Mat_GC_Ecliptic",
      projectionMode: "sheet",
      baseRgb: currentVisualState.ink.greatCircleRgb,
      opacity: currentVisualState.opacity.railroad,
      clipR: 0.998,
      entityDefault: ENTITY_SLOTS.ECLIPTIC,
      useFocus: true,
    }),
    neatline: createFoilInkMaterial(sharedUniforms, {
      name: "Mat_Ink_Neatline",
      projectionMode: "sheet",
      baseRgb: currentVisualState.ink.primaryRgb,
      opacity: 1.0,
      clipR: 10.0,
      useFocus: true,
      focusFloor: 0.62, // Frame stays legible during multi-target isolation!
    }),
    legend_stars: createFoilInkMaterial(sharedUniforms, {
      name: "Mat_Ink_LegendStars",
      projectionMode: "sheet",
      baseRgb: currentVisualState.ink.primaryRgb,
      opacity: 1.0,
      clipR: 10.0,
      useFocus: true,
      focusFloor: 0.62,
    }),
    text_knockouts: createPaperKnockoutMaterial(sharedUniforms, {
      name: "Mat_Text_Knockouts",
      projectionMode: "sheet",
      clipR: 10.0,
      useEntityAttribute: true,
      useFocus: true,
    }),
    typography: createFoilInkMaterial(sharedUniforms, {
      name: "Mat_Ink_Typography",
      projectionMode: "sheet",
      baseRgb: currentVisualState.ink.primaryRgb,
      opacity: 1.0,
      clipR: 10.0,
      useEntityAttribute: true,
      useFocus: true,
      focusFloor: 0.20,
    }),
  };

  // Tag layer key metadata for automatic Z-stack synchronization
  for (const [k, mat] of Object.entries(materials)) {
    mat.userData.heavensLayerKey = k;
  }

  // 9. Build Core Celestial GPU Layers
  const milkyWayLayer = createMilkyWayLayer({
    milkyWayCatalog: catalogs.milkyWay || catalogs.milkyway || null,
    sharedUniforms,
    presetState: currentVisualState,
  });
  layerGroups.milky_way.add(milkyWayLayer.mesh);

  const constellationLayer = createConstellationLayer({
    constellationsCatalog: catalogs.constellations || null,
    sharedUniforms,
    presetState: currentVisualState,
  });
  layerGroups.constellation_art.add(constellationLayer.mesh);

  const starLayer = createStarLayer({
    starsCatalog: catalogs.stars || null,
    sharedUniforms,
    presetState: currentVisualState,
  });
  if (starLayer.knockoutMesh) {
    layerGroups.star_knockouts.add(starLayer.knockoutMesh);
  }
  layerGroups.stars.add(starLayer.starGroup);

  const planetLayer = createPlanetLayer({
    sharedUniforms,
    presetState: currentVisualState,
  });
  layerGroups.planet_knockouts.add(planetLayer.knockoutGroup);
  layerGroups.planets.add(planetLayer.planetGroup);

  const skyDemoLayer = createSkyDemoLayer({ sharedUniforms });
  scene.add(skyDemoLayer.group);

  const duneTarotLayer = createDuneTarotLayer(sharedUniforms, (opts) => createFoilInkMaterial(sharedUniforms, opts));
  duneTarotLayer.setLayoutMode(layoutMode);
  scene.add(duneTarotLayer.group);

  // Build metadata lookup table from catalogs.meta (constellation entityIndex -> info)
  const meta = catalogs.meta || catalogs.skyMeta || {};
  const constellationByEntity = new Map();
  if (catalogs.constellationByEntity instanceof Map) {
    for (const [k, v] of catalogs.constellationByEntity.entries()) {
      constellationByEntity.set(Number(k), v);
    }
  } else if (Array.isArray(meta.constellations)) {
    for (const c of meta.constellations) {
      const idx = c.entityIndex ?? c.entity_index ?? c.index;
      if (idx != null) constellationByEntity.set(Number(idx), c);
    }
  } else if (meta.constellations && typeof meta.constellations === "object") {
    for (const [id, c] of Object.entries(meta.constellations)) {
      const idx = c.entityIndex ?? c.entity_index ?? c.index;
      if (idx != null) constellationByEntity.set(Number(idx), { id, ...c });
    }
  }
  const constellationEntityByCode = new Map();
  for (const [idx, c] of constellationByEntity.entries()) {
    if (!Number.isInteger(idx) || idx < 1 || idx > 88 || !c) continue;
    const keys = [c.iauCode, c.iau, c.code, c.id, c.name];
    for (const k of keys) {
      const norm = String(k || "").trim().toLowerCase();
      if (norm) constellationEntityByCode.set(norm, idx);
    }
  }

  // 10. Attach Track 3 Layout Renderer (`createLayoutRenderer` factory OR instance) OR fallback neatline/rim
  let currentZStack = computeLayerZState(currentVisualState.emboss);
  let fallbackFrameMesh = null;
  let layoutInstance = null;
  let latestRailroadBands = null;

  // Shared materials using `useMeshTransformZ: true` & `aEntityIndex` for Track 3 `createLayoutRenderer`
  const layoutSharedMaterials = {
    focusTex: focusTexObj.texture,
    focusActive: sharedUniforms.uFocusActive,
    metersPerPixel: sharedUniforms.uMetersPerPixel,
    collarMetersPerPixel: collarMetersPerPixelUniform,
    apertureZoom: sharedUniforms.uApertureZoom,
    lightDir: sharedUniforms.uKeyDir.value,
    frameMetal: createFoilInkMaterial(sharedUniforms, {
      name: "Mat_Layout_FrameMetal",
      projectionMode: "sheet",
      baseRgb: currentVisualState.ink.primaryRgb,
      opacity: 1.0,
      clipR: 10.0,
      useEntityAttribute: true,
      entityAttrName: "aEntityIndex",
      useMeshTransformZ: true,
      useFocus: true,
      focusFloor: 0.62,
      side: THREE.DoubleSide,
    }),
    heroMetal: createFoilInkMaterial(sharedUniforms, {
      name: "Mat_Layout_HeroMetal",
      projectionMode: "sheet",
      baseRgb: currentVisualState.ink.primaryRgb,
      opacity: 1.0,
      clipR: 10.0,
      useEntityAttribute: true,
      entityAttrName: "aEntityIndex",
      useMeshTransformZ: true,
      useFocus: true,
      side: THREE.DoubleSide,
    }),
    greatCircleLight: createFoilInkMaterial(sharedUniforms, {
      name: "Mat_Layout_GCLight",
      projectionMode: "sheet",
      baseRgb: currentVisualState.ink.greatCircleRgb,
      opacity: currentVisualState.opacity.railroad,
      clipR: 1.001,
      useEntityAttribute: true,
      entityAttrName: "aEntityIndex",
      useMeshTransformZ: true,
      useFocus: true,
      usePlanetMask: true,
      side: THREE.DoubleSide,
    }),
    greatCircleRails: createFoilInkMaterial(sharedUniforms, {
      name: "Mat_Layout_GCRails",
      projectionMode: "sheet",
      baseRgb: currentVisualState.ink.greatCircleRgb,
      opacity: currentVisualState.opacity.railroad,
      clipR: 1.001,
      useEntityAttribute: true,
      entityAttrName: "aEntityIndex",
      useMeshTransformZ: true,
      useFocus: true,
      usePlanetMask: true,
      side: THREE.DoubleSide,
    }),
    paperKnockout: createPaperKnockoutMaterial(sharedUniforms, {
      name: "Mat_Layout_PaperKnockout",
      projectionMode: "sheet",
      clipR: 10.0,
      useEntityAttribute: true,
      entityAttrName: "aEntityIndex",
      useMeshTransformZ: true,
      useFocus: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    textKnockout: createPaperKnockoutMaterial(sharedUniforms, {
      name: "Mat_Layout_TextKnockout",
      projectionMode: "sheet",
      clipR: 10.0,
      useEntityAttribute: true,
      entityAttrName: "aEntityIndex",
      useMeshTransformZ: true,
      useSoftKnockout: true,
      useFocus: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    graticule: new THREE.ShaderMaterial({
      name: "Mat_Layout_Graticule",
      transparent: true,
      depthWrite: false,
      depthTest: true,
      uniforms: {
        uFocusTex: sharedUniforms.uFocusTex,
        uFocusActive: sharedUniforms.uFocusActive,
        uColor: {
          value: new THREE.Color().setRGB(
            currentVisualState.ink.graticuleRgb[0],
            currentVisualState.ink.graticuleRgb[1],
            currentVisualState.ink.graticuleRgb[2],
            THREE.LinearSRGBColorSpace
          ),
        },
        uOpacity: { value: initW <= 720 ? 0.38 : 0.55 },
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
        precision highp float;
        uniform sampler2D uFocusTex;
        uniform float uFocusActive;
        uniform vec3 uColor;
        uniform float uOpacity;
        varying float vEntityIndex;
        void main() {
          float focusW = 1.0;
          if (uFocusActive > 0.001) {
            float uIdx = (clamp(floor(vEntityIndex + 0.5), 0.0, 255.0) + 0.5) / 256.0;
            focusW = mix(1.0, texture2D(uFocusTex, vec2(uIdx, 0.5)).r, uFocusActive);
          }
          float alpha = clamp(uOpacity * min(1.0, focusW), 0.0, 1.0);
          if (alpha < 0.01) discard;
          gl_FragColor = vec4(uColor * max(1.0, focusW), alpha);
        }
      `,
    }),
    subGraticule: new THREE.ShaderMaterial({
      name: "Mat_Layout_SubGraticule",
      transparent: true,
      depthWrite: false,
      depthTest: true,
      uniforms: {
        uFocusTex: sharedUniforms.uFocusTex,
        uFocusActive: sharedUniforms.uFocusActive,
        uApertureZoom: sharedUniforms.uApertureZoom,
        uColor: {
          value: new THREE.Color().setRGB(
            currentVisualState.ink.graticuleRgb[0],
            currentVisualState.ink.graticuleRgb[1],
            currentVisualState.ink.graticuleRgb[2],
            THREE.LinearSRGBColorSpace
          ),
        },
        uOpacity: { value: initW <= 720 ? 0.34 : 0.36 },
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
        precision highp float;
        uniform sampler2D uFocusTex;
        uniform float uFocusActive;
        uniform float uApertureZoom;
        uniform vec3 uColor;
        uniform float uOpacity;
        varying float vEntityIndex;
        void main() {
          float zoomFade = smoothstep(1.22, 2.25, uApertureZoom);
          if (zoomFade < 0.004) discard;
          float focusW = 1.0;
          if (uFocusActive > 0.001) {
            float uIdx = (clamp(floor(vEntityIndex + 0.5), 0.0, 255.0) + 0.5) / 256.0;
            focusW = mix(1.0, texture2D(uFocusTex, vec2(uIdx, 0.5)).r, uFocusActive);
          }
          float alpha = clamp(uOpacity * zoomFade * min(1.0, focusW), 0.0, 1.0);
          if (alpha < 0.006) discard;
          gl_FragColor = vec4(uColor * max(1.0, focusW), alpha);
        }
      `,
    }),
    boundaries: new THREE.ShaderMaterial({
      name: "Mat_Layout_Boundaries",
      transparent: true,
      depthWrite: false,
      depthTest: true,
      uniforms: {
        uFocusTex: sharedUniforms.uFocusTex,
        uFocusActive: sharedUniforms.uFocusActive,
        uColor: {
          value: new THREE.Color().setRGB(
            currentVisualState.ink.boundariesRgb[0],
            currentVisualState.ink.boundariesRgb[1],
            currentVisualState.ink.boundariesRgb[2],
            THREE.LinearSRGBColorSpace
          ),
        },
        uOpacity: { value: initW <= 720 ? 0.44 : 0.60 },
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
        precision highp float;
        uniform sampler2D uFocusTex;
        uniform float uFocusActive;
        uniform vec3 uColor;
        uniform float uOpacity;
        varying float vEntityIndex;
        void main() {
          float focusW = 1.0;
          if (uFocusActive > 0.001) {
            float uIdx = (clamp(floor(vEntityIndex + 0.5), 0.0, 255.0) + 0.5) / 256.0;
            focusW = mix(1.0, texture2D(uFocusTex, vec2(uIdx, 0.5)).r, uFocusActive);
          }
          float alpha = clamp(uOpacity * min(1.0, focusW), 0.0, 1.0);
          if (alpha < 0.01) discard;
          gl_FragColor = vec4(uColor * max(1.0, focusW), alpha);
        }
      `,
    }),
  };

  // Sculpted 3D Legend Stars (bottom-left STARS VISIBLE table, synced to `legendStarAnchors`)
  const legendStarsGroup = new THREE.Group();
  legendStarsGroup.name = "Legend_Stars_3D";
  legendStarsGroup.visible = layoutMode === "plate";
  layerGroups.legend_stars.add(legendStarsGroup);
  let legendStarsBuilt = false;

  function ensureLegendStars(anchors) {
    if (legendStarsBuilt || !Array.isArray(anchors) || anchors.length === 0) return;
    legendStarsBuilt = true;
    for (const a of anchors) {
      const tier = Number(a.tier ?? 5);
      const rOuter = (a.outerRadiusMm ?? a.spec?.outerRadiusMm ?? 1.5) * 0.001;
      const geo = buildFacetedStarGeometry(tier, rOuter);
      const mesh = new THREE.Mesh(geo, materials.legend_stars);
      mesh.name = `Legend_Star_Tier${tier}`;
      mesh.position.set(a.xM ?? a.x ?? 0, a.yM ?? a.y ?? 0, 0);
      legendStarsGroup.add(mesh);
    }
  }

  const renderContext = {
    THREE,
    scene,
    layerGroups,
    materials,
    layoutSharedMaterials,
    sharedUniforms,
    createFoilInkMaterial: (opts) => createFoilInkMaterial(sharedUniforms, opts),
    createPaperKnockoutMaterial: (opts) => createPaperKnockoutMaterial(sharedUniforms, opts),
    buildFacetedStarGeometry,
    updateLabelPockets: (pockets) => milkyWayLayer.setLabelPockets(pockets),
    getZStack: () => currentZStack,
    getPresetState: () => currentVisualState,
    focus,
  };

  let lockedHorizonTextMesh = null;
  if (typeof layoutBuilder === "function") {
    // Track 3 `createLayoutRenderer(scene, sharedMaterials, zState)` factory passed directly!
    layoutInstance = layoutBuilder(scene, layoutSharedMaterials, currentZStack);
    if (typeof layoutInstance?.getLegendStarAnchors === "function") {
      ensureLegendStars(layoutInstance.getLegendStarAnchors());
    }
  } else if (layoutBuilder && typeof layoutBuilder === "object") {
    layoutInstance = layoutBuilder;
    if (typeof layoutBuilder.attach === "function") {
      layoutBuilder.attach(renderContext);
    } else if (typeof layoutBuilder.init === "function") {
      layoutBuilder.init(renderContext);
    }
    if (typeof layoutBuilder.getLegendStarAnchors === "function") {
      ensureLegendStars(layoutBuilder.getLegendStarAnchors());
    }
  } else {
    const frameGeo = buildFallbackFrameGeometry();
    fallbackFrameMesh = new THREE.Mesh(frameGeo, materials.neatline);
    fallbackFrameMesh.name = "Fallback_Neatline_and_Rim";
    layerGroups.neatline.add(fallbackFrameMesh);
  }
  lockedHorizonTextMesh = layoutInstance?.getLockedHorizonTypographyMesh?.() || null;
  if (lockedHorizonTextMesh) {
    lockedHorizonTextMesh.position.set(0, 0, 0.000024);
    lockedApertureCollarGroup.add(lockedHorizonTextMesh);
  }

  // 11. Camera Rig State (Zenith Ortho <-> 3/4 Gold-Foil Macro Perspective)
  let cameraMode = "zenith"; // 'zenith' | 'macro3q'
  let cameraBlend = 0.0; // 0 = zenith, 1 = macro3q
  let cameraBlendTarget = 0.0;
  const CAMERA_TRANSITION_SEC = 0.85;

  // Zenith pan/zoom state + compass bearing (Mode A Sky Sight) + smooth vertical stage framing shift
  let zenithZoom = 1.0;
  let zenithPanX = 0.0;
  let zenithPanY = 0.0;
  let compassBearingDeg = null;
  let stageShiftY = 0.0;
  let stageShiftYTarget = 0.0;
  let lastApertureWorldX = SHEET.discCxM;
  let lastApertureWorldY = SHEET.discCyM;
  let lastStageZoomLocked = false;

  function clampPanForCurrentMode() {
    if (layoutMode === "stage") {
      const immT = (mobileSheetDynamicBounds && !mobileSheetDynamicBounds.curtainOnly)
        ? Math.max(0, Math.min(1, mobileSheetDynamicBounds.immersionT ?? 0))
        : 0;
      const immPanRadius = immT > 0.02 ? SHEET.discRM * 0.88 * Math.min(1, immT * 1.15) : 0;
      const zoomPanRadius = zenithZoom > 1.002 ? SHEET.discRM * (1.0 - 1.0 / zenithZoom) * 0.96 : 0;
      const maxPan = Math.max(zoomPanRadius, immPanRadius);
      if (maxPan <= 1e-4) {
        zenithPanX = 0.0;
        zenithPanY = 0.0;
      } else {
        const dist = Math.hypot(zenithPanX, zenithPanY);
        if (dist > maxPan && dist > 1e-9) {
          const s = maxPan / dist;
          zenithPanX *= s;
          zenithPanY *= s;
        }
      }
      return;
    }
    const limX = SHEET.widthM * 0.45;
    const limY = SHEET.heightM * 0.45;
    zenithPanX = Math.max(-limX, Math.min(limX, zenithPanX));
    zenithPanY = Math.max(-limY, Math.min(limY, zenithPanY));
  }

  function syncLockedApertureCollar(ax = lastApertureWorldX, ay = lastApertureWorldY) {
    lastApertureWorldX = ax;
    lastApertureWorldY = ay;
    const tracking = computeCollarTrackingState({
      zoom: zenithZoom,
      panX: zenithPanX,
      panY: zenithPanY,
      compassBearingDeg,
      discRM: SHEET.discRM,
    });

    const stageCollarFrame = Boolean(
      layoutMode === "stage" && !cleanPrintActive && cameraBlend <= 0.05
    );
    const isPushedInFullBleed = Boolean(
      mobileSheetDynamicBounds &&
      !mobileSheetDynamicBounds.curtainOnly &&
      (mobileSheetDynamicBounds.immersionT ?? 0) > 0.15
    );
    const stageZoomLocked = Boolean(stageCollarFrame && tracking.isApertureLocked && !isPushedInFullBleed);
    lastStageZoomLocked = stageZoomLocked;

    const collarZ = (currentZStack?.typography?.zTop ?? 0.004) + 0.000030;
    const baseOrder = (currentZStack?.typography?.renderOrder ?? 19) + 2;
    const rimZScale = (currentZStack?.neatline?.zScale ?? 1.0) * tracking.collarScale;

    lockedApertureCollarGroup.visible = stageZoomLocked;
    lockedApertureCollarGroup.position.set(ax, ay, collarZ);
    lockedApertureCollarGroup.scale.set(tracking.collarScale, tracking.collarScale, rimZScale);
    // Counter-rotate exterior chalkboard mask so ONLY the sky inside the circular instrument rotates
    // while the surrounding chalkboard stays 100% stationary on screen at any zoom or twist angle!
    lockedApertureMaskMesh.rotation.z = tracking.maskCounterRotationRad;
    lockedApertureMaskMesh.renderOrder = baseOrder;
    lockedCollarRimMesh.renderOrder = baseOrder + 1;
    lockedCollarTicksMesh.renderOrder = baseOrder + 1;
    if (lockedHorizonTextMesh) {
      lockedHorizonTextMesh.renderOrder = baseOrder + 2;
    }
    lockedCollarIndexMesh.renderOrder = baseOrder + 2;
    lockedCollarIndexMesh.rotation.z = tracking.indexStrokeWorldAngleRad;
    lockedCollarIndexMesh.visible = stageZoomLocked && (tracking.hasPanBearing || tracking.compassBearingDeg !== null);

    // Hide world-space heavens_horizon_rim whenever the locked collar replaces it (zoom > 1.002 or rotated)
    const worldRim = layoutInstance?.root?.getObjectByName?.("heavens_horizon_rim") || null;
    if (worldRim) {
      worldRim.visible = !stageZoomLocked;
    }

    // Bind glowing horizonPullMeshes strictly to the locked circular viewport border ONLY when stageZoomLocked === true;
    // whenever stageZoomLocked === false (resting 1.0x, zoomed out < 1.0, or pushed-in full-bleed), weld strictly to the
    // real world horizon disc at (SHEET.discCxM, SHEET.discCyM) with scale 1.0 and uPullCollarZoom = 1.0!
    for (let sIdx = 0; sIdx < horizonPullSlots.length; sIdx++) {
      const slot = horizonPullSlots[sIdx];
      if (stageZoomLocked) {
        slot.mesh.position.set(ax, ay, collarZ + 0.000032 + sIdx * 0.000003);
        slot.mesh.scale.set(tracking.collarScale, tracking.collarScale, 1.0);
        slot.mesh.renderOrder = baseOrder + 3 + sIdx;
        slot.mat.uniforms.uPullCollarZoom.value = tracking.zoom;
      } else if (stageCollarFrame) {
        slot.mesh.position.set(SHEET.discCxM, SHEET.discCyM, collarZ + 0.000032 + sIdx * 0.000003);
        slot.mesh.scale.set(1.0, 1.0, 1.0);
        slot.mesh.renderOrder = baseOrder + 3 + sIdx;
        slot.mat.uniforms.uPullCollarZoom.value = 1.0;
      } else {
        const platePullZ = currentZStack?.neatline ? (currentZStack.neatline.zTop + 0.000008) : 0.00022;
        slot.mesh.position.set(SHEET.discCxM, SHEET.discCyM, platePullZ + sIdx * 0.000003);
        slot.mesh.scale.set(1.0, 1.0, 1.0);
        if (currentZStack?.neatline) {
          slot.mesh.renderOrder = currentZStack.neatline.renderOrder + 1 + sIdx;
        }
        slot.mat.uniforms.uPullCollarZoom.value = 1.0;
      }
    }

    return tracking;
  }

  // Macro 3/4 focus target (defaults to Orion-Taurus-Auriga matching render_drip_gold_macro.png)
  let macroFocusX = SHEET.discCxM - 0.048;
  let macroFocusY = SHEET.discCyM - 0.010;
  let macroCustomTarget = null;
  let macroOrbitAzDeg = 0.0;
  let macroOrbitElDeg = 0.0;
  let macroOrbitDistScale = 1.0;

  // Reference Orion-Taurus J2000 center (~RA 5h 20m = 80 deg, Dec +12 deg)
  const ORION_TAURUS_J2000 = new THREE.Vector3(
    Math.cos((12 * Math.PI) / 180) * Math.cos((80 * Math.PI) / 180),
    Math.cos((12 * Math.PI) / 180) * Math.sin((80 * Math.PI) / 180),
    Math.sin((12 * Math.PI) / 180)
  ).normalize();

  function getEntityWorldXY(entityIdx) {
    const bodies = planetLayer.getVisibleBodies();
    const b = bodies.find((item) => item.entityIndex === entityIdx);
    if (b) return [b.xM, b.yM];
    const cen = constellationLayer.getEntityCentroid(entityIdx, sharedUniforms.uSkyMatrix.value);
    if (cen) return [cen[0], cen[1]];
    return null;
  }

  function updateMacroFocusFromSky() {
    if (macroCustomTarget) {
      macroFocusX = macroCustomTarget[0];
      macroFocusY = macroCustomTarget[1];
      return;
    }

    // If user isolated specific entities, center 3/4 macro on their average visible position!
    if (focus.selected.size > 0) {
      let sx = 0, sy = 0, cnt = 0;
      const bodies = planetLayer.getVisibleBodies();
      for (const idx of focus.selected) {
        const b = bodies.find((item) => item.entityIndex === idx);
        if (b) {
          sx += b.xM;
          sy += b.yM;
          cnt++;
          continue;
        }
        const cen = constellationLayer.getEntityCentroid(idx, sharedUniforms.uSkyMatrix.value);
        if (cen) {
          sx += cen[0];
          sy += cen[1];
          cnt++;
        }
      }
      if (cnt > 0) {
        macroFocusX = Math.max(-0.14, Math.min(0.14, sx / cnt));
        macroFocusY = Math.max(-0.14, Math.min(0.16, sy / cnt));
        return;
      }
    }

    // Default: Orion-Taurus-Auriga jewel region if visible above horizon
    const enu = ORION_TAURUS_J2000.clone().applyMatrix3(sharedUniforms.uSkyMatrix.value);
    if (enu.z > 0.08) {
      const inv = 1.0 / (1.0 + enu.z);
      const u = -enu.x * inv;
      const v = enu.y * inv;
      if (u * u + v * v < 0.85) {
        const [fx, fy] = uvToMeters(u, v);
        macroFocusX = fx;
        macroFocusY = fy;
        return;
      }
    }
    macroFocusX = SHEET.discCxM - 0.048;
    macroFocusY = SHEET.discCyM - 0.010;
  }

  const MOBILE_HORIZON_LABEL_PAD_PX = 16;

  function computeNormalStageFraming(aspect, isPortraitMobile) {
    const discScale = SHEET.discRM / 0.1710;
    const normalDiscVisualR = (fullScreenFraming
      ? (aspect >= 1.0 ? 0.218 : 0.189)
      : (isPortraitMobile ? 0.1835 : 0.224)) * discScale;
    const normalBottomBreathY = (fullScreenFraming
      ? (aspect >= 1.0 ? -0.008 : 0.0)
      : (isPortraitMobile ? 0.004 : -0.004)) * discScale;
    return { normalDiscVisualR, normalBottomBreathY };
  }

  let cachedPortraitTopSafeY = 0;
  let cachedPortraitDockTopY = 0;

  function invalidatePortraitSafeCache() {
    cachedPortraitSafeValid = false;
    cachedPortraitSafeSig = "";
  }

  function computePortraitRestingSafeBounds(viewportW, viewportH) {
    if (typeof document === "undefined" || !(viewportW < viewportH && viewportW <= 1039)) {
      return null;
    }
    const bodyCl = document.body?.classList;
    const tlMounted = Boolean(document.getElementById("mobile-edge-timeline")?.childElementCount);
    const rdMounted = Boolean(document.getElementById("mobile-chalk-top-readout")?.childElementCount);
    const sbMounted = Boolean(document.getElementById("mobile-chalk-stage-bar")?.childElementCount);
    const whisperNode = document.getElementById("mobile-focus-whisper");
    const whisperVisible = Boolean(whisperNode && !whisperNode.hidden && (whisperNode.childElementCount > 0 || bodyCl?.contains("has-mobile-focus-whisper")));
    const geoNode = document.getElementById("mobile-geo-prompt");
    const geoVisible = Boolean(geoNode && !geoNode.hidden && geoNode.childElementCount > 0);
    const curSig = `${viewportW}x${viewportH}|${bodyCl?.contains("is-birth-mode") ? 1 : 0}|${bodyCl?.contains("is-tarot-intro") ? 1 : 0}|${bodyCl?.contains("is-fullscreen") ? 1 : 0}|${bodyCl?.contains("is-mobile-orb-open") ? 1 : 0}|${bodyCl?.contains("is-mobile-top-condensed") ? 1 : 0}|${whisperVisible ? 1 : 0}|${geoVisible ? 1 : 0}|${bodyCl?.contains("is-onboarding-tour-open") ? 1 : 0}|${bodyCl?.contains("is-onboarding-tour-rail-top") ? 1 : 0}|${rdMounted ? 1 : 0}${sbMounted ? 1 : 0}${tlMounted ? 1 : 0}`;
    if (!cachedPortraitSafeValid || cachedPortraitSafeSig !== curSig) {
      let topBound = 0;
      let dockTop = viewportH - 64;
      try {
        for (const id of ["mobile-crown", "mobile-chalk-top-readout", "mobile-chalk-stage-bar", "mobile-edge-timeline", "mobile-focus-whisper"]) {
          const el = document.getElementById(id);
          if (!el || el.hidden) continue;
          const r = el.getBoundingClientRect();
          if (r && r.height > 4 && r.bottom > topBound && r.bottom < viewportH * 0.56) {
            topBound = Math.ceil(r.bottom) + 6;
          }
        }
        const dk = document.getElementById("mobile-glyph-dock");
        if (dk && !dk.hidden) {
          const dr = dk.getBoundingClientRect();
          if (dr && dr.height > 20 && dr.top > viewportH * 0.5) {
            dockTop = Math.floor(dr.top) - 6;
          }
        }
        if (geoVisible && geoNode) {
          const gr = geoNode.getBoundingClientRect();
          if (gr && gr.height > 24 && gr.top > topBound + 140 && gr.top < dockTop) {
            dockTop = Math.floor(gr.top) - 6;
          }
        }
      } catch {
        // Fallback safely
      }
      // Only lock cache once visible top chrome has real layout height (never lock stale 0px during Tarot Intro!)
      cachedPortraitSafeValid = topBound > 0;
      cachedPortraitSafeSig = topBound > 0 ? curSig : "";
      cachedPortraitTopSafeY = topBound;
      cachedPortraitDockTopY = dockTop;
    }
    return { topBound: cachedPortraitTopSafeY, botBound: cachedPortraitDockTopY };
  }

  function computePortraitSafeRestingFrustum(viewportW, viewportH, aspect, normalDiscVisualR, normalBottomBreathY) {
    if (layoutMode !== "stage" || isPosterCapture || !(viewportW < viewportH && viewportW <= 1039)) {
      return null;
    }
    const safe = computePortraitRestingSafeBounds(viewportW, viewportH);
    if (!safe || safe.topBound <= 0) return null;
    const normalHalfW = normalDiscVisualR;
    const normalHalfH = normalHalfW / aspect;
    const normalCenterY = ((normalHalfH + normalBottomBreathY) / (2.0 * normalHalfH)) * viewportH;
    const normalOuterR = (SHEET.discOuterRimRM / (2.0 * normalHalfW)) * viewportW;
    const normalTopClearY = normalCenterY - normalOuterR - MOBILE_HORIZON_LABEL_PAD_PX;
    const normalBotClearY = normalCenterY + normalOuterR + MOBILE_HORIZON_LABEL_PAD_PX;
    if (normalTopClearY >= safe.topBound && normalBotClearY <= safe.botBound) {
      return null;
    }
    const availH = Math.max(160, safe.botBound - safe.topBound);
    const desiredOuterR = Math.max(64, Math.min(normalOuterR, availH * 0.5 - MOBILE_HORIZON_LABEL_PAD_PX));
    const minCenterY = safe.topBound + MOBILE_HORIZON_LABEL_PAD_PX + desiredOuterR;
    const maxCenterY = safe.botBound - MOBILE_HORIZON_LABEL_PAD_PX - desiredOuterR;
    const desiredCenterY = maxCenterY <= minCenterY
      ? safe.topBound + availH * 0.5
      : Math.max(minCenterY, Math.min(maxCenterY, normalCenterY));
    const halfW = Math.max(normalDiscVisualR, (SHEET.discOuterRimRM * viewportW) / Math.max(20, 2.0 * desiredOuterR));
    const halfH = halfW / aspect;
    const bottomBreathY = halfH * (2.0 * (desiredCenterY / Math.max(1, viewportH)) - 1.0);
    return { halfW, halfH, bottomBreathY, centerY: desiredCenterY, outerR: desiredOuterR };
  }

  function computeRestingMobileStageMetrics(viewportW, viewportH, aspect, normalDiscVisualR, normalBottomBreathY) {
    const safeAdj = computePortraitSafeRestingFrustum(viewportW, viewportH, aspect, normalDiscVisualR, normalBottomBreathY);
    if (safeAdj) {
      const normalBottomY = safeAdj.centerY + safeAdj.outerR;
      return {
        normalHalfW: safeAdj.halfW,
        normalHalfH: safeAdj.halfH,
        normalCenterY: safeAdj.centerY,
        normalOuterR: safeAdj.outerR,
        normalBottomY,
        restingClearBottomY: normalBottomY + MOBILE_HORIZON_LABEL_PAD_PX,
      };
    }
    const normalHalfW = aspect >= 1.0 ? normalDiscVisualR * aspect : normalDiscVisualR;
    const normalHalfH = aspect >= 1.0 ? normalDiscVisualR : normalHalfW / aspect;
    const normalCenterY = ((normalHalfH + normalBottomBreathY) / (2.0 * normalHalfH)) * viewportH;
    const normalOuterR = (SHEET.discOuterRimRM / (2.0 * normalHalfW)) * viewportW;
    const normalBottomY = normalCenterY + normalOuterR;
    const restingClearBottomY = normalBottomY + MOBILE_HORIZON_LABEL_PAD_PX;
    return {
      normalHalfW,
      normalHalfH,
      normalCenterY,
      normalOuterR,
      normalBottomY,
      restingClearBottomY,
    };
  }

  function computeDynamicMobileStageFrustum(viewportW, viewportH, aspect, normalDiscVisualR, normalBottomBreathY) {
    if (!mobileSheetDynamicBounds || layoutMode !== "stage" || !(viewportW < viewportH && viewportW <= 1039)) {
      return null;
    }
    if (mobileSheetDynamicBounds.curtainOnly) {
      return null;
    }
    const rest = computeRestingMobileStageMetrics(viewportW, viewportH, aspect, normalDiscVisualR, normalBottomBreathY);
    return computeMobileSheetImmersionFrustum({
      viewportW,
      viewportH,
      aspect,
      normalDiscVisualR,
      rest,
      topSafePx: mobileSheetDynamicBounds.topSafePx,
      bottomEdgePx: mobileSheetDynamicBounds.bottomEdgePx,
      immersionT: mobileSheetDynamicBounds.immersionT ?? 0,
      pushFromResting: Boolean(mobileSheetDynamicBounds.pushFromResting),
      horizonLabelPadPx: MOBILE_HORIZON_LABEL_PAD_PX,
      discOuterRimRM: SHEET.discOuterRimRM,
    });
  }

  let cachedLandscapeCrownH = 0;
  let cachedLandscapeDockH = 0;
  let cachedLandscapeLeftConsoleR = 0;
  let cachedLandscapeSheetLeft = 0;
  let cachedLandscapeSheetOpen = false;

  function invalidateLandscapeChromeCache() {
    cachedLandscapeChromeValid = false;
    invalidatePortraitSafeCache();
  }

  function refreshLandscapeChromeCache(viewportW, viewportH) {
    cachedLandscapeChromeValid = true;
    cachedLandscapeCrownH = 38;
    cachedLandscapeDockH = 68;
    cachedLandscapeLeftConsoleR = 0;
    cachedLandscapeSheetLeft = 0;
    cachedLandscapeSheetOpen = false;
    if (typeof document === "undefined") return;
    try {
      const cr = document.getElementById("mobile-crown")?.getBoundingClientRect?.();
      if (cr && cr.height > 12) cachedLandscapeCrownH = Math.ceil(cr.height);
      const dk = document.getElementById("mobile-glyph-dock")?.getBoundingClientRect?.();
      if (dk && dk.height > 20) cachedLandscapeDockH = Math.ceil(dk.height);
      const rd = document.getElementById("mobile-chalk-top-readout")?.getBoundingClientRect?.();
      if (rd && rd.width > 40 && rd.right < viewportW * 0.48) cachedLandscapeLeftConsoleR = Math.ceil(rd.right);
      const sheetOpen = Boolean(document.body?.classList?.contains("has-mobile-sheet"));
      const sh = sheetOpen ? document.getElementById("mobile-sheet") : null;
      if (sh && !sh.hidden) {
        const sr = sh.getBoundingClientRect?.();
        if (sr && sr.width > 80 && sr.left > viewportW * 0.35 && sr.left < viewportW && sr.bottom > viewportH * 0.25) {
          cachedLandscapeSheetOpen = true;
          cachedLandscapeSheetLeft = Math.floor(sr.left);
        }
      }
    } catch {
      // Fallback defaults
    }
  }

  function computeMobileLandscapeStageFrustum(viewportW, viewportH, aspect, forceDesktopSheet = false) {
    if (layoutMode !== "stage" || isPosterCapture || forceDesktopSheet || !(viewportH <= 500 && viewportW > viewportH)) {
      return null;
    }
    const sheetOpenNow = typeof document !== "undefined" && Boolean(document.body?.classList?.contains("has-mobile-sheet"));
    if (!cachedLandscapeChromeValid || sheetOpenNow !== cachedLandscapeSheetOpen) {
      refreshLandscapeChromeCache(viewportW, viewportH);
    }
    const crownH = cachedLandscapeCrownH || 38;
    const dockH = cachedLandscapeDockH || 68;
    const padV = 6;
    const availH = Math.max(160, viewportH - crownH - dockH - padV * 2);
    const hasRightSheet = cachedLandscapeSheetOpen && cachedLandscapeSheetLeft > viewportW * 0.35;
    const bandLeft = (hasRightSheet && cachedLandscapeLeftConsoleR > 0) ? (cachedLandscapeLeftConsoleR + 8) : 12;
    const bandRight = hasRightSheet ? (cachedLandscapeSheetLeft - 8) : (viewportW - 12);
    const bandW = Math.max(120, bandRight - bandLeft);
    const desiredOuterR = Math.max(
      52,
      Math.min(availH * 0.46, hasRightSheet ? bandW * 0.45 : viewportW * 0.22)
    );
    const halfH = (SHEET.discOuterRimRM * viewportH) / Math.max(20, 2.0 * desiredOuterR);
    const halfW = halfH * aspect;
    const desiredCenterY = crownH + padV + availH * 0.5;
    const bottomBreathY = halfH * (2.0 * (desiredCenterY / Math.max(1, viewportH)) - 1.0);
    const desiredCenterX = hasRightSheet ? (bandLeft + bandW * 0.5) : (viewportW * 0.5);
    const baseCenterXShift = hasRightSheet
      ? -halfW * (2.0 * (desiredCenterX / Math.max(1, viewportW)) - 1.0)
      : 0.0;
    return { halfW, halfH, bottomBreathY, baseCenterXShift };
  }

  let isPosterCapture = false;

  function updateCameras(viewportW, viewportH, { forceDesktopSheet = false } = {}) {
    const aspect = Math.max(0.2, viewportW / Math.max(1, viewportH));
    const isPortraitMobile = !isPosterCapture && !forceDesktopSheet && viewportW < viewportH && viewportW <= 1039;

    let halfH;
    let halfW;
    let baseCenterX;
    let baseCenterY;
    let stageBottomBreathY = 0.0;
    let isDynImmersedMobile = false;

    if (layoutMode === "stage") {
      // Full-Screen / Explorer Open Sky Circle Stage: generous circular hemisphere filling viewport
      // cleanly with crisp clearance for top bar, target banner, bottom timeline, or Mobile Sheet!
      const discScale = SHEET.discRM / 0.1710;
      const normalStage = computeNormalStageFraming(aspect, isPortraitMobile);
      const discVisualR = guidedTourFraming
        ? (aspect >= 1.0 ? 0.236 : Math.max(0.218, 0.308 * aspect)) * discScale
        : (mobileSheetFraming && isPortraitMobile
            ? (mobileSheetCompact ? 0.206 : Math.max(0.232, 0.505 * aspect)) * discScale
            : normalStage.normalDiscVisualR);
      baseCenterX = SHEET.discCxM;
      // Mobile Sheet smoothly frames 100% of the sky disc in the upper unobstructed viewport above the sheet!
      // Desktop Guided Mode uses side wings, freeing the full vertical center for an enlarged unclipped instrument!
      let bottomBreathY = guidedTourFraming
        ? (aspect >= 1.0 ? 0.011 : (aspect < 0.62 ? -0.106 : -0.072)) * discScale
        : (mobileSheetFraming && isPortraitMobile
            ? (mobileSheetCompact ? -0.118 : Math.min(-0.150, -0.206 + Math.max(0, aspect - 0.47) * 0.38)) * discScale
            : normalStage.normalBottomBreathY);

      const dynMobile = computeDynamicMobileStageFrustum(
        viewportW,
        viewportH,
        aspect,
        normalStage.normalDiscVisualR,
        normalStage.normalBottomBreathY
      );
      isDynImmersedMobile = Boolean(
        dynMobile &&
        mobileSheetDynamicBounds &&
        !mobileSheetDynamicBounds.curtainOnly &&
        (mobileSheetDynamicBounds.immersionT ?? 0) > 0.01
      );
      const landMobile = !dynMobile ? computeMobileLandscapeStageFrustum(viewportW, viewportH, aspect, forceDesktopSheet) : null;
      const safePortMobile = (!dynMobile && !landMobile && !mobileSheetFraming && !forceDesktopSheet)
        ? computePortraitSafeRestingFrustum(viewportW, viewportH, aspect, discVisualR, bottomBreathY)
        : null;
      let baseCenterXShift = 0.0;
      if (dynMobile) {
        halfW = dynMobile.halfW;
        halfH = dynMobile.halfH;
        bottomBreathY = dynMobile.bottomBreathY;
      } else if (landMobile) {
        halfW = landMobile.halfW;
        halfH = landMobile.halfH;
        bottomBreathY = landMobile.bottomBreathY;
        baseCenterXShift = landMobile.baseCenterXShift || 0.0;
      } else if (safePortMobile) {
        halfW = safePortMobile.halfW;
        halfH = safePortMobile.halfH;
        bottomBreathY = safePortMobile.bottomBreathY;
      } else if (aspect >= 1.0) {
        halfH = discVisualR;
        halfW = halfH * aspect;
      } else {
        halfW = discVisualR;
        halfH = halfW / aspect;
      }

      stageBottomBreathY = bottomBreathY;
      // Scale bottomBreathY by invZ across BOTH Guided Tour & Explorer Stage mode so zooming pivots cleanly around the locked sky disc center (0px horizon bleed)!
      const invZEarly = 1.0 / Math.max(0.5, zenithZoom);
      baseCenterX = SHEET.discCxM + baseCenterXShift * invZEarly;
      baseCenterY = SHEET.discCyM + bottomBreathY * invZEarly;
    } else {
      // 16x20 Museum Tarot Poster Plate mode (Intro Card, Shareable Tarot View & Print Studio)
      const margin = fullScreenFraming
        ? (isPortraitMobile ? 1.075 : 1.115)
        : (mobileBroadsheet ? 1.012 : (isPortraitMobile ? 1.085 : 1.245));
      const desktopYOffset = fullScreenFraming
        ? (isPortraitMobile ? -0.042 : -0.010)
        : (mobileBroadsheet ? 0.0 : (isPortraitMobile ? -0.042 : -0.024));
      const sheetHalfH = SHEET.heightM * 0.5 * margin;
      const sheetHalfW = SHEET.widthM * 0.5 * margin;
      halfH = sheetHalfH;
      halfW = halfH * aspect;
      if (halfW < sheetHalfW) {
        halfW = sheetHalfW;
        halfH = halfW / aspect;
      }
      baseCenterX = 0.0;
      baseCenterY = desktopYOffset;
    }

    const invZ = 1.0 / Math.max(0.5, zenithZoom);
    const hasCompass = layoutMode === "stage" && compassBearingDeg !== null && Number.isFinite(compassBearingDeg);
    const bearRad = hasCompass ? (compassBearingDeg * Math.PI) / 180.0 : 0.0;
    const upX = hasCompass ? -Math.sin(bearRad) : 0.0;
    const upY = hasCompass ? Math.cos(bearRad) : 1.0;
    const rightX = upY;
    const rightY = -upX;

    let camCenterX;
    let camCenterY;
    if (hasCompass) {
      const pivotX = SHEET.discCxM;
      const pivotY = SHEET.discCyM;
      const screenOffX = (baseCenterX - pivotX) + zenithPanX;
      const screenOffY = (baseCenterY - pivotY) + zenithPanY + stageShiftY;
      camCenterX = pivotX + rightX * screenOffX + upX * screenOffY;
      camCenterY = pivotY + rightY * screenOffX + upY * screenOffY;
    } else {
      camCenterX = baseCenterX + zenithPanX;
      camCenterY = baseCenterY + zenithPanY + stageShiftY;
    }

    // Smooth target-framing pan when mobile sheet is pushed in (immersionT > 0.01):
    // strictly clamped to zero-void centering bounds inside the visible strip [topSafePx..cutoffPx]
    // while keeping 0.000px C0 continuity at immersionT === 0!
    if (isDynImmersedMobile) {
      const rawImm = toFiniteNumberOrNull(mobileSheetDynamicBounds?.immersionT);
      const immT = Math.max(0, Math.min(1, rawImm ?? 0));
      const immEased = immT * immT * (3.0 - 2.0 * immT);
      const visHalfW = halfW * invZ;
      const rawTopY = toFiniteNumberOrNull(mobileSheetDynamicBounds?.topSafePx) ?? 0;
      const rawBotY =
        toFiniteNumberOrNull(mobileSheetDynamicBounds?.cutoffPx) ??
        toFiniteNumberOrNull(mobileSheetDynamicBounds?.bottomEdgePx) ??
        (viewportH * 0.45);
      const visStripH = Math.max(60, Math.min(viewportH, rawBotY - rawTopY));
      const visStripHalfH = (visStripH / Math.max(1, viewportH)) * (halfH * invZ);

      // Project focus vector into the camera's orthonormal screen basis (right, up) BEFORE clamping
      // so compassBearingDeg twist NEVER leaks vertical strip pan into screen-X!
      const rawFocusX = toFiniteNumberOrNull(mobileSheetFocusCurX) ?? 0.0;
      const rawFocusY = toFiniteNumberOrNull(mobileSheetFocusCurY) ?? 0.0;
      let screenShiftX = rawFocusX * rightX + rawFocusY * rightY;
      let screenShiftY = rawFocusX * upX + rawFocusY * upY;

      const maxFocusShiftY = Math.max(0.0, SHEET.discRM - visStripHalfH * 0.94);
      if (screenShiftY > maxFocusShiftY) screenShiftY = maxFocusShiftY;
      else if (screenShiftY < -maxFocusShiftY) screenShiftY = -maxFocusShiftY;

      // Circular rim horizontal chord half-width at upper/lower edge of the visible strip:
      // prevents exposing empty black corner wedges when vertically panned near the rim!
      const yEdge = Math.min(SHEET.discRM * 0.95, Math.abs(screenShiftY) + visStripHalfH * 0.72);
      const chordHalfW = Math.sqrt(Math.max(0.0, SHEET.discRM * SHEET.discRM - yEdge * yEdge));
      const maxFocusShiftX = Math.min(SHEET.discRM * 0.08, Math.max(0.0, chordHalfW - visHalfW * 0.98));

      if (screenShiftX > maxFocusShiftX) screenShiftX = maxFocusShiftX;
      else if (screenShiftX < -maxFocusShiftX) screenShiftX = -maxFocusShiftX;

      const maxFocusR = SHEET.discRM * 0.62;
      const focusDist = Math.hypot(screenShiftX, screenShiftY);
      if (focusDist > maxFocusR && focusDist > 1e-6) {
        const s = maxFocusR / focusDist;
        screenShiftX *= s;
        screenShiftY *= s;
      }
      lastAppliedFocusWorldX = (rightX * screenShiftX + upX * screenShiftY) * immEased;
      lastAppliedFocusWorldY = (rightY * screenShiftX + upY * screenShiftY) * immEased;
      camCenterX += lastAppliedFocusWorldX;
      camCenterY += lastAppliedFocusWorldY;
    } else {
      lastAppliedFocusWorldX = 0.0;
      lastAppliedFocusWorldY = 0.0;
    }

    orthoCam.left = -halfW * invZ;
    orthoCam.right = halfW * invZ;
    orthoCam.top = halfH * invZ;
    orthoCam.bottom = -halfH * invZ;
    orthoCam.up.set(upX, upY, 0);
    orthoCam.position.set(camCenterX, camCenterY, 1.2);
    orthoCam.lookAt(camCenterX, camCenterY, 0);
    orthoCam.updateProjectionMatrix();
    orthoCam.updateMatrixWorld(true);

    // Physical sheet meters per device pixel (drives sub-pixel anti-shimmer AA across all shaders!)
    const devPixelRatio = bloomPipeline.getStatus().pixelRatio || 1;
    const baseOrthoMpp = (2.0 * halfH) / Math.max(1, viewportH * devPixelRatio);
    const orthoMpp = baseOrthoMpp * invZ;
    collarMetersPerPixelUniform.value = baseOrthoMpp;

    // Compute exact Macro 3/4 camera pose matching Cam_Drip_Macro_3Q (render_drip_gold_macro.png)
    // Base offset relative to target: (+0.095, -0.175, +0.140)
    const baseOffset = new THREE.Vector3(0.095, -0.175, 0.140);
    const baseDist = baseOffset.length() * macroOrbitDistScale;
    const baseAz = Math.atan2(baseOffset.x, baseOffset.y) + (macroOrbitAzDeg * Math.PI) / 180;
    const baseEl = Math.max(
      (14 * Math.PI) / 180,
      Math.min((72 * Math.PI) / 180, Math.asin(baseOffset.z / baseOffset.length()) + (macroOrbitElDeg * Math.PI) / 180)
    );

    const macroTarget = new THREE.Vector3(macroFocusX - 0.004, macroFocusY + 0.004, 0.0005);
    const macroPos = new THREE.Vector3(
      macroTarget.x + Math.sin(baseAz) * Math.cos(baseEl) * baseDist,
      macroTarget.y + Math.cos(baseAz) * Math.cos(baseEl) * baseDist,
      macroTarget.z + Math.sin(baseEl) * baseDist
    );

    if (cameraBlend <= 0.0005) {
      activeCamera = orthoCam;
      sharedUniforms.uMetersPerPixel.value = orthoMpp;
    } else {
      const k = easeInOutCubic(cameraBlend);
      // Telephoto Zenith bridge pose (FOV 12 deg -> virtually orthographic, smooth transition to 24 deg macro!)
      const startFov = 12.0;
      const endFov = 24.0;
      const startDist = (halfH * invZ) / Math.tan((startFov * 0.5 * Math.PI) / 180);
      const zenithPos = new THREE.Vector3(camCenterX, camCenterY - 0.0001, startDist);
      const zenithTarget = new THREE.Vector3(camCenterX, camCenterY, 0.0);

      perspCam.aspect = aspect;
      perspCam.fov = startFov + (endFov - startFov) * k;
      perspCam.position.lerpVectors(zenithPos, macroPos, k);
      const lookPt = new THREE.Vector3().lerpVectors(zenithTarget, macroTarget, k);
      const camDist = Math.max(0.12, perspCam.position.distanceTo(lookPt));
      // Tight dynamic near/far maximizes 24-bit depth precision and eliminates 3D layer Z-fighting flicker
      perspCam.near = Math.max(0.05, camDist * 0.24);
      perspCam.far = Math.max(1.8, camDist * 2.4);
      // Smoothly blend camera Up from +Y (zenith sheet north) to +Z (oblique relief horizon)
      perspCam.up.set(0, 1 - k * 0.85, k).normalize();
      perspCam.lookAt(lookPt);
      perspCam.updateProjectionMatrix();
      activeCamera = perspCam;

      const perspMpp = (2.0 * camDist * Math.tan((perspCam.fov * 0.5 * Math.PI) / 180)) / Math.max(1, viewportH * devPixelRatio);
      sharedUniforms.uMetersPerPixel.value = orthoMpp + (perspMpp - orthoMpp) * k;
    }

    // Update aperture zoom uniform, dynamic label zoom hook, and locked outer instrument collar
    sharedUniforms.uApertureZoom.value = zenithZoom;
    layoutInstance?.setApertureZoom?.(zenithZoom);
    const apertureWorldX = layoutMode === "stage"
      ? camCenterX + upX * (-stageBottomBreathY * invZ)
      : SHEET.discCxM;
    const apertureWorldY = layoutMode === "stage"
      ? camCenterY + upY * (-stageBottomBreathY * invZ)
      : SHEET.discCyM;
    syncLockedApertureCollar(apertureWorldX, apertureWorldY);

    // 12px soft theme-matched paper fade cutoff curtain directly above mobile sheet hairline
    const rawCutoffPx = toFiniteNumberOrNull(mobileSheetDynamicBounds?.cutoffPx);
    const showSheetCurtain = Boolean(
      layoutMode === "stage" &&
      !cleanPrintActive &&
      !isPosterCapture &&
      !forceDesktopSheet &&
      cameraBlend <= 0.05 &&
      mobileSheetDynamicBounds &&
      !mobileSheetDynamicBounds.disableCurtain &&
      rawCutoffPx !== null
    );
    sheetCutoffCurtainGroup.visible = showSheetCurtain;
    sheetCutoffCurtainMesh.visible = showSheetCurtain;
    if (showSheetCurtain) {
      const safeH = Math.max(1, viewportH);
      const cutoffPx = Math.max(0, Math.min(viewportH, rawCutoffPx));
      const topY = toFiniteNumberOrNull(mobileSheetDynamicBounds.topSafePx) ?? 0;
      const fadePx = Math.min(12.0, Math.max(4.0, (cutoffPx - topY) * 0.45));
      sheetCutoffCurtainMat.uniforms.uCurtainCutoffNdcY.value = 1.0 - 2.0 * (cutoffPx / safeH);
      sheetCutoffCurtainMat.uniforms.uCurtainFadeNdcH.value = 2.0 * (fadePx / safeH);
    }

    // Pure WebGL 2-Zone Progressive Top-Edge Atmospheric Blur (zero GPU cost when inactive)
    const canShowTopBlur = Boolean(
      layoutMode === "stage" &&
      isPortraitMobile &&
      !cleanPrintActive &&
      !isPosterCapture &&
      !forceDesktopSheet &&
      !wheelViewPaperOnly &&
      cameraBlend <= 0.05 &&
      (mobileSheetDynamicBounds?.dissolveT ?? 0) < 0.985 &&
      !mobileSheetDynamicBounds?.disableCurtain
    );
    if (canShowTopBlur) {
      const immT = (mobileSheetDynamicBounds && !mobileSheetDynamicBounds.curtainOnly)
        ? Math.max(0, Math.min(1, mobileSheetDynamicBounds.immersionT ?? 0))
        : 0;
      const zoomBlurT = zenithZoom > 1.02 ? Math.min(1, (zenithZoom - 1.02) / 0.35) : 0;
      const blurStrength = Math.max(immT > 0.01 ? Math.min(1, immT * 1.45) : 0, zoomBlurT);
      const timelineBottomPx =
        toFiniteNumberOrNull(mobileSheetDynamicBounds?.timelineBottomPx) ??
        toFiniteNumberOrNull(mobileSheetDynamicBounds?.topSafePx) ??
        116;
      const crownBottomPx =
        toFiniteNumberOrNull(mobileSheetDynamicBounds?.crownBottomPx) ??
        Math.max(54, timelineBottomPx - 46);
      _topBlurOpts.enabled = blurStrength > 0.002;
      _topBlurOpts.timelineBottomPx = timelineBottomPx;
      _topBlurOpts.crownBottomPx = crownBottomPx;
      _topBlurOpts.strength = blurStrength;
      computeTopBlurTintRgb(_topBlurTintScratch);
      bloomPipeline.setTopChromeBlur?.(_topBlurOpts);
    } else {
      _topBlurOpts.enabled = false;
      _topBlurOpts.strength = 0;
      bloomPipeline.setTopChromeBlur?.(_topBlurOpts);
    }

    // Update mobile-aware & zoom-aware graticule/boundary opacity restraint (preserving active Sky Veil!)
    applyVeilMultipliers(isPortraitMobile);

    bloomPipeline.setCamera(activeCamera);
  }

  function computeTopBlurTintRgb(out) {
    const holo = currentVisualState?.holo;
    if (holo && (holo.enabled ?? 0) > 0.5) {
      out[0] = 0.015;
      out[1] = 0.035;
      out[2] = 0.065;
      return out;
    }
    const baseRgb = currentVisualState?.paper?.baseRgb;
    if (baseRgb && baseRgb.length >= 3) {
      out[0] = Math.pow(Math.max(0, Math.min(1, baseRgb[0])), 1 / 2.2);
      out[1] = Math.pow(Math.max(0, Math.min(1, baseRgb[1])), 1 / 2.2);
      out[2] = Math.pow(Math.max(0, Math.min(1, baseRgb[2])), 1 / 2.2);
      return out;
    }
    out[0] = 0.11;
    out[1] = 0.10;
    out[2] = 0.08;
    return out;
  }

  // Clean Print Mode state (strips all cyan overlays, tracking rings, focus dim, and optional layers)
  let cleanPrintActive = false;
  let cleanPrintShowPlanets = true;
  let cleanPrintShowNatal = true;
  let storePreviewCleanOverlays = false;

  // Reusable scratch Color objects (zero per-frame allocations!)
  const _backdropCol = new THREE.Color();
  const _inkCol = new THREE.Color();
  const _specCol = new THREE.Color();
  const _paperCol = new THREE.Color();
  const _gratCol = new THREE.Color();
  const _bndCol = new THREE.Color();
  scene.background = _backdropCol;

  function applyVeilMultipliers(isNarrowOverride = null) {
    const effArt = artVeilCur * demoDimCur;
    const effSoft = 0.55 + 0.45 * demoDimCur;
    const effStars = starVeilCur * (0.72 + 0.28 * demoDimCur);
    const effMw = mwVeilCur * (0.62 + 0.38 * demoDimCur);
    sharedUniforms.uConstellationVeil.value = effArt;
    sharedUniforms.uStarVeil.value = effStars;
    sharedUniforms.uMilkyWayVeil.value = effMw;
    sharedUniforms.uEclipticVeil.value = eclipticVeilCur * effSoft;
    sharedUniforms.uGreatCircleVeil.value = gcVeilCur * effSoft;
    sharedUniforms.uGuidedSpotlight.value = guidedSpotlightMode;
    constellationLayer.mesh.visible = (effArt > 0.004) || (guidedSpotlightMode > 0);
    starLayer.starGroup.visible = effStars > 0.004;
    if (starLayer.knockoutMesh) {
      starLayer.knockoutMesh.visible = effStars > 0.04;
    }
    milkyWayLayer.mesh.visible = effMw > 0.004;
    // Stronger planet-zone clearance when isolating planets or focusing
    sharedUniforms.uPlanetMaskRadius.value = skyVeilMode === "planets" ? 0.0175 : (skyVeilMode === "focus" ? 0.0165 : 0.0145);
    sharedUniforms.uPlanetMaskStrength.value = cleanPrintActive ? 0.42 : (skyVeilMode === "planets" ? 0.92 : 0.80);

    const viewSt = bloomPipeline.getStatus();
    const isNarrow = isNarrowOverride !== null ? Boolean(isNarrowOverride) : viewSt.width <= 720;
    const zoomLineDamp = 1.0 - 0.32 * Math.min(1, Math.max(0, (sharedUniforms.uMetersPerPixel.value - 0.00026) / 0.00032));
    const baseGratOp = Math.min(
      isNarrow ? 0.38 : 0.55,
      currentVisualState.opacity.graticule * (isNarrow ? 0.70 : 1.0)
    );
    const baseBndOp = currentVisualState.opacity.boundaries * (isNarrow ? 0.75 : 1.0);
    const spotGridMult = guidedSpotlightMode > 0 ? 0.28 : 1.0;
    const spotBndMult = guidedSpotlightMode > 0 ? 0.0 : 1.0;

    if (layoutSharedMaterials.graticule?.uniforms?.uOpacity) {
      layoutSharedMaterials.graticule.uniforms.uOpacity.value = baseGratOp * gridVeilCur * effSoft * zoomLineDamp * spotGridMult;
    }
    if (layoutSharedMaterials.subGraticule?.uniforms?.uOpacity) {
      const pRgb = currentVisualState.paper?.baseRgb || [0.02, 0.02, 0.02];
      const paperLum = 0.2126 * pRgb[0] + 0.7152 * pRgb[1] + 0.0722 * pRgb[2];
      const isLightPaper = paperLum > 0.40;
      const baseSubGratOp = isLightPaper ? 0.38 : (isNarrow ? 0.34 : 0.36);
      layoutSharedMaterials.subGraticule.uniforms.uOpacity.value = baseSubGratOp * gridVeilCur * effSoft * spotGridMult;
    }
    if (layoutSharedMaterials.boundaries?.uniforms?.uOpacity) {
      layoutSharedMaterials.boundaries.uniforms.uOpacity.value = baseBndOp * bndVeilCur * effSoft * zoomLineDamp * spotBndMult;
    }
    if (materials.graticule?.uniforms?.uOpacity) {
      materials.graticule.uniforms.uOpacity.value = currentVisualState.opacity.graticule * gridVeilCur * effSoft * zoomLineDamp * spotGridMult;
    }
    if (materials.boundaries?.uniforms?.uOpacity) {
      materials.boundaries.uniforms.uOpacity.value = currentVisualState.opacity.boundaries * bndVeilCur * effSoft * zoomLineDamp * spotBndMult;
    }
  }

  // 12. Apply Full Visual State (Preset + Monotonic 19-Layer Z-Stack + Lighting + Bloom)
  function applyCurrentVisualState() {
    const s = currentVisualState;
    currentZStack = computeLayerZState(s.emboss);

    // Scene backdrop (reuses _backdropCol without allocation)
    _backdropCol.setRGB(
      s.paper.backdropRgb[0],
      s.paper.backdropRgb[1],
      s.paper.backdropRgb[2],
      THREE.LinearSRGBColorSpace
    );

    // Shared Paper uniforms
    sharedUniforms.uPaperBaseColor.value.setRGB(
      s.paper.baseRgb[0], s.paper.baseRgb[1], s.paper.baseRgb[2], THREE.LinearSRGBColorSpace
    );
    sharedUniforms.uPaperMottleColor.value.setRGB(
      s.paper.mottleRgb[0], s.paper.mottleRgb[1], s.paper.mottleRgb[2], THREE.LinearSRGBColorSpace
    );
    sharedUniforms.uPaperGrain.value = s.paper.grain;
    sharedUniforms.uPaperRoughness.value = s.paper.roughness;
    sharedUniforms.uPaperSpecular.value = s.paper.specular;
    sharedUniforms.uPaperBumpStrength.value = s.paper.bumpStrength;
    sharedUniforms.uPlateDebossDepth.value = s.paper.plateDebossDepth;
    if (sharedUniforms.uPaperMaxLum) {
      sharedUniforms.uPaperMaxLum.value = s.paper.maxLum ?? 0.175;
    }

    // Shared Foil/Ink & Ahsoka Hologram uniforms
    sharedUniforms.uMetallic.value = s.foil.metallic;
    sharedUniforms.uRoughness.value = s.foil.roughness;
    sharedUniforms.uInkGrainStrength.value = s.foil.microGrainStrength;
    sharedUniforms.uMicroBumpStrength.value = s.foil.microBumpStrength;
    sharedUniforms.uStrokeWeightScale.value = s.strokeWeight;
    sharedUniforms.uBevelHdrBoost.value = s.bloom.bevelHdrBoost;
    sharedUniforms.uInkHdrCap.value = s.bloom.inkHdrCap;

    const holo = s.holo || {};
    sharedUniforms.uHoloMode.value = holo.mode ?? 0.0;
    sharedUniforms.uHoloShimmer.value = holo.shimmerStrength ?? 0.0;
    if (sharedUniforms.uHoloNebulaMaxLum) {
      sharedUniforms.uHoloNebulaMaxLum.value = holo.nebulaMaxLum ?? 0.145;
    }
    if (sharedUniforms.uDuneOrnament) {
      sharedUniforms.uDuneOrnament.value = s.duneOrnament ?? 0.0;
    }
    if (holo.nebulaDeepRgb) {
      sharedUniforms.uHoloNebulaDeep.value.setRGB(holo.nebulaDeepRgb[0], holo.nebulaDeepRgb[1], holo.nebulaDeepRgb[2], THREE.LinearSRGBColorSpace);
    }
    if (holo.nebulaMidRgb) {
      sharedUniforms.uHoloNebulaMid.value.setRGB(holo.nebulaMidRgb[0], holo.nebulaMidRgb[1], holo.nebulaMidRgb[2], THREE.LinearSRGBColorSpace);
    }
    if (holo.nebulaBrightRgb) {
      sharedUniforms.uHoloNebulaBright.value.setRGB(holo.nebulaBrightRgb[0], holo.nebulaBrightRgb[1], holo.nebulaBrightRgb[2], THREE.LinearSRGBColorSpace);
    }
    if (holo.cyanAccentRgb) {
      if (cleanPrintActive) {
        // Pure burnished antique gold rim in Clean Print Mode — zero neon cyan!
        sharedUniforms.uHoloCyanColor.value.setRGB(0.86, 0.72, 0.44, THREE.LinearSRGBColorSpace);
      } else {
        sharedUniforms.uHoloCyanColor.value.setRGB(holo.cyanAccentRgb[0], holo.cyanAccentRgb[1], holo.cyanAccentRgb[2], THREE.LinearSRGBColorSpace);
      }
    }
    const dustOp = cleanPrintActive ? 0.0 : (holo.dustOpacity ?? 0.0);
    holoDustMat.uniforms.uDustOpacity.value = dustOp;
    holoDustPoints.visible = dustOp > 0.01;

    // Gallery 3-point lighting
    computeGalleryLightDirs(
      s.lighting.keyAzimuthDeg + rakingOffsetAzDeg,
      s.lighting.keyElevationDeg + rakingOffsetElDeg,
      sharedUniforms.uKeyDir.value,
      sharedUniforms.uRimDir.value
    );
    sharedUniforms.uKeyColor.value.setRGB(
      s.lighting.keyRgb[0], s.lighting.keyRgb[1], s.lighting.keyRgb[2], THREE.LinearSRGBColorSpace
    );
    sharedUniforms.uKeyIntensity.value = s.lighting.keyIntensity;
    sharedUniforms.uFillColor.value.setRGB(
      s.lighting.fillRgb[0], s.lighting.fillRgb[1], s.lighting.fillRgb[2], THREE.LinearSRGBColorSpace
    );
    sharedUniforms.uFillIntensity.value = s.lighting.fillIntensity;
    sharedUniforms.uRimColor.value.setRGB(
      s.lighting.rimRgb[0], s.lighting.rimRgb[1], s.lighting.rimRgb[2], THREE.LinearSRGBColorSpace
    );
    sharedUniforms.uRimIntensity.value = s.lighting.rimIntensity;
    sharedUniforms.uAmbientColor.value.setRGB(
      s.lighting.ambientRgb[0], s.lighting.ambientRgb[1], s.lighting.ambientRgb[2], THREE.LinearSRGBColorSpace
    );
    sharedUniforms.uAmbientIntensity.value = s.lighting.ambientIntensity;
    renderer.toneMappingExposure = s.lighting.exposure;

    // Bloom optics
    bloomPipeline.applyBloomConfig(s.bloom);

    // Sync shared sheet/layout materials with preset colors, opacities & strict monotonic Z-stack
    const matColorMap = {
      graticule: [s.ink.graticuleRgb, s.opacity.graticule],
      boundaries: [s.ink.boundariesRgb, s.opacity.boundaries],
      asterism: [s.ink.asterismRgb, s.opacity.asterism],
      gc_meridian: [s.ink.greatCircleRgb, s.opacity.railroad],
      gc_equator: [s.ink.greatCircleRgb, s.opacity.railroad],
      gc_ecliptic: [s.ink.greatCircleRgb, s.opacity.railroad],
      neatline: [s.ink.primaryRgb, 1.0],
      legend_stars: [s.ink.primaryRgb, 1.0],
      typography: [s.ink.primaryRgb, 1.0],
    };

    for (const [key] of LAYER_STACK_SPEC) {
      const z = currentZStack[key];
      const grp = layerGroups[key];
      grp.renderOrder = z.renderOrder;

      const mat = materials[key];
      if (mat?.uniforms) {
        if (mat.uniforms.uLayerZ) mat.uniforms.uLayerZ.value = z.zBot;
        if (mat.uniforms.uLayerZScale) mat.uniforms.uLayerZScale.value = z.zScale;
        const colorSpec = matColorMap[key];
        if (colorSpec && mat.uniforms.uBaseColor) {
          mat.uniforms.uBaseColor.value.setRGB(
            colorSpec[0][0], colorSpec[0][1], colorSpec[0][2], THREE.LinearSRGBColorSpace
          );
          if (mat.uniforms.uOpacity) mat.uniforms.uOpacity.value = colorSpec[1];
        }
      }

      // Propagate renderOrder (and Z for non-custom-shader layout meshes like CanvasTexture typography)
      grp.traverse((obj) => {
        if (!obj.isMesh && !obj.isLine && !obj.isPoints) return;
        obj.renderOrder = z.renderOrder;
        const m = obj.material;
        if (m && m.uniforms && m.uniforms.uLayerZ) {
          m.uniforms.uLayerZ.value = z.zBot;
          if (m.uniforms.uLayerZScale) m.uniforms.uLayerZScale.value = z.zScale;
        } else if (m && !obj.userData.manualZ) {
          obj.position.z = z.zBot;
        }
      });
    }

    // Sync layoutSharedMaterials colors & opacities (used by Track 3 `createLayoutRenderer`)
    const setMatRgb = (mat, rgb, op) => {
      if (!mat?.uniforms) return;
      if (mat.uniforms.uBaseColor) {
        mat.uniforms.uBaseColor.value.setRGB(rgb[0], rgb[1], rgb[2], THREE.LinearSRGBColorSpace);
      }
      if (op !== undefined && mat.uniforms.uOpacity) {
        mat.uniforms.uOpacity.value = op;
      }
    };
    setMatRgb(layoutSharedMaterials.frameMetal, s.ink.primaryRgb, 1.0);
    setMatRgb(layoutSharedMaterials.heroMetal, s.ink.primaryRgb, 1.0);
    setMatRgb(layoutSharedMaterials.greatCircleLight, s.ink.greatCircleRgb, s.opacity.railroad);
    setMatRgb(layoutSharedMaterials.greatCircleRails, s.ink.greatCircleRgb, s.opacity.railroad);
    setMatRgb(lockedApertureCollarMat, s.ink.primaryRgb, 1.0);

    const viewSt = bloomPipeline.getStatus();
    const isNarrow = viewSt.width <= 720;
    layoutSharedMaterials.graticule.uniforms.uColor.value.setRGB(
      s.ink.graticuleRgb[0], s.ink.graticuleRgb[1], s.ink.graticuleRgb[2], THREE.LinearSRGBColorSpace
    );
    if (layoutSharedMaterials.subGraticule?.uniforms?.uColor) {
      layoutSharedMaterials.subGraticule.uniforms.uColor.value.setRGB(
        s.ink.graticuleRgb[0], s.ink.graticuleRgb[1], s.ink.graticuleRgb[2], THREE.LinearSRGBColorSpace
      );
    }
    layoutSharedMaterials.boundaries.uniforms.uColor.value.setRGB(
      s.ink.boundariesRgb[0], s.ink.boundariesRgb[1], s.ink.boundariesRgb[2], THREE.LinearSRGBColorSpace
    );
    applyVeilMultipliers(isNarrow);

    // Core GPU layers
    milkyWayLayer.applyPresetState(s, currentZStack);
    constellationLayer.applyPresetState(s, currentZStack);
    starLayer.applyPresetState(s, currentZStack);
    planetLayer.applyPresetState(s, currentZStack);
    skyDemoLayer.setPresetPalette?.(targetPresetId);
    skyDemoLayer.applyZState(currentZStack);
    duneTarotLayer.applyPresetState(s, currentZStack);

    // Sync Horizon-Circle Directional Pull Shader Z-stack & preset palette (both primary & secondary slots)
    const pullPal = HORIZON_PULL_PALETTES[targetPresetId] || HORIZON_PULL_PALETTES.ASA_SMITH_1850;
    for (let sIdx = 0; sIdx < horizonPullSlots.length; sIdx++) {
      const slot = horizonPullSlots[sIdx];
      const toneRgb = resolveHorizonPullRgb(pullPal, slot.tone);
      slot.mat.uniforms.uPullColor.value.setRGB(toneRgb[0], toneRgb[1], toneRgb[2], THREE.LinearSRGBColorSpace);
      slot.mat.uniforms.uPullCoreColor.value.setRGB(pullPal.core[0], pullPal.core[1], pullPal.core[2], THREE.LinearSRGBColorSpace);
      slot.mat.uniforms.uPullHdrGain.value = pullPal.hdrGain;
    }
    syncLockedApertureCollar();

    // Sync Track 3 `createLayoutRenderer` (applyZState, applyPreset, setLightDir)
    if (layoutInstance) {
      layoutInstance.applyZState?.(currentZStack);
      layoutInstance.setLightDir?.(sharedUniforms.uKeyDir.value);
      if (typeof layoutInstance.applyPreset === "function") {
        _inkCol.setRGB(s.ink.primaryRgb[0], s.ink.primaryRgb[1], s.ink.primaryRgb[2], THREE.LinearSRGBColorSpace);
        _specCol.setRGB(s.lighting.keyRgb[0], s.lighting.keyRgb[1], s.lighting.keyRgb[2], THREE.LinearSRGBColorSpace);
        _paperCol.setRGB(s.paper.baseRgb[0], s.paper.baseRgb[1], s.paper.baseRgb[2], THREE.LinearSRGBColorSpace);
        _gratCol.setRGB(s.ink.graticuleRgb[0], s.ink.graticuleRgb[1], s.ink.graticuleRgb[2], THREE.LinearSRGBColorSpace);
        _bndCol.setRGB(s.ink.boundariesRgb[0], s.ink.boundariesRgb[1], s.ink.boundariesRgb[2], THREE.LinearSRGBColorSpace);
        layoutInstance.applyPreset({
          inkColor: _inkCol,
          foilColor: _inkCol,
          specColor: _specCol,
          paperColor: _paperCol,
          graticuleColor: _gratCol,
          boundaryColor: _bndCol,
          metalness: s.foil.metallic,
          roughness: s.foil.roughness,
          emboss: s.emboss,
        });
      }
      layoutInstance.onPresetChange?.(s, currentZStack, renderContext);
    }

    // Keep top-edge atmospheric blur wash tint synchronized with live theme preset
    if (_topBlurOpts.enabled) {
      computeTopBlurTintRgb(_topBlurTintScratch);
      bloomPipeline.setTopChromeBlur?.(_topBlurOpts);
    }
  }

  // Initial state sync
  applyCurrentVisualState();
  updateCameras(initW, initH);

  // 13. Sky State Sync (`setSkyState`)
  let latestSkyState = null;
  let latestDemoPlanets = null;

  function applySkyMatrix(skyState) {
    if (!skyState) return;
    if (skyState.skyMatrixRowMajor && skyState.skyMatrixRowMajor.length === 9) {
      const m = skyState.skyMatrixRowMajor;
      sharedUniforms.uSkyMatrix.value.set(
        m[0], m[1], m[2],
        m[3], m[4], m[5],
        m[6], m[7], m[8]
      );
      return;
    }
    const m = skyState.skyMatrix ?? skyState.skyMatrixColMajor ?? skyState.sky_matrix ?? null;
    if (!m) return;
    if (m.isMatrix3) {
      sharedUniforms.uSkyMatrix.value.copy(m);
    } else if ((Array.isArray(m) || ArrayBuffer.isView(m)) && m.length === 9) {
      // Track 1 `buildSkyMatrix()` returns Three.js/GLSL COLUMN-MAJOR Float32Array(9)!
      sharedUniforms.uSkyMatrix.value.fromArray(m);
    } else if (Array.isArray(m) && m.length === 3 && Array.isArray(m[0])) {
      sharedUniforms.uSkyMatrix.value.set(
        m[0][0], m[0][1], m[0][2],
        m[1][0], m[1][1], m[1][2],
        m[2][0], m[2][1], m[2][2]
      );
    }
  }

  const _getConstellationVecStable = (idx) => {
    const metaCentroid = catalogs?.constellationByEntity?.get?.(idx)?.centroidJ2000;
    if (Array.isArray(metaCentroid) && metaCentroid.length >= 3) return metaCentroid;
    return constellationLayer.getEntityJ2000Centroid?.(idx) || null;
  };
  let _cachedResolverCtx = { planets: null, getConstellationVec: _getConstellationVecStable, starsCatalog: catalogs?.stars || null };
  function getSkyDemoResolverCtx() {
    const planets = latestDemoPlanets || latestSkyState?.planets || null;
    const starsCatalog = catalogs?.stars || null;
    if (_cachedResolverCtx.planets !== planets || _cachedResolverCtx.starsCatalog !== starsCatalog) {
      _cachedResolverCtx = {
        planets,
        getConstellationVec: _getConstellationVecStable,
        starsCatalog,
      };
    }
    return _cachedResolverCtx;
  }

  function projectJ2000ToStereoUv(ex, ey, ez, e) {
    const enuX = e[0] * ex + e[3] * ey + e[6] * ez;
    const enuY = e[1] * ex + e[4] * ey + e[7] * ez;
    const enuZ = e[2] * ex + e[5] * ey + e[8] * ez;
    if (!Number.isFinite(enuX) || !Number.isFinite(enuY) || !Number.isFinite(enuZ)) {
      return { above: false, enuZ: -1.0, u: 0.0, v: 0.0 };
    }
    if (enuZ <= -0.02) {
      return { above: false, enuZ, u: 0.0, v: 0.0 };
    }
    const denom = 1.0 + Math.max(0.0, enuZ);
    let u = -enuX / denom;
    let v = enuY / denom;
    const r = Math.hypot(u, v);
    if (r > 0.94 && r > 1e-9) {
      u = (u / r) * 0.94;
      v = (v / r) * 0.94;
    }
    return { above: true, enuZ, u, v };
  }

  function reprojectMobileSheetFocusVec() {
    if (!mobileSheetFocusActive) return;
    const e = sharedUniforms.uSkyMatrix.value.elements;
    if (mobileSheetFocusPairActive) {
      const pA = projectJ2000ToStereoUv(
        _mobileSheetFocusVecABuf[0],
        _mobileSheetFocusVecABuf[1],
        _mobileSheetFocusVecABuf[2],
        e
      );
      const pB = projectJ2000ToStereoUv(
        _mobileSheetFocusVecBBuf[0],
        _mobileSheetFocusVecBBuf[1],
        _mobileSheetFocusVecBBuf[2],
        e
      );
      let u = 0.0;
      let v = 0.0;
      if (pA.above && pB.above) {
        u = 0.5 * (pA.u + pB.u);
        v = 0.5 * (pA.v + pB.v);
      } else if (pA.above) {
        u = pA.u;
        v = pA.v;
      } else if (pB.above) {
        u = pB.u;
        v = pB.v;
      }
      // If neither body is above the horizon, target (0, 0) to keep the map DEAD CENTER
      mobileSheetFocusTargetX = u * SHEET.discRM;
      mobileSheetFocusTargetY = v * SHEET.discRM;
      return;
    }
    if (!mobileSheetFocusVec) return;
    const p = projectJ2000ToStereoUv(
      mobileSheetFocusVec[0],
      mobileSheetFocusVec[1],
      mobileSheetFocusVec[2],
      e
    );
    // Below-horizon single target (enuZ <= -0.02) targets (0, 0) so the map stays DEAD CENTER
    mobileSheetFocusTargetX = p.above ? p.u * SHEET.discRM : 0.0;
    mobileSheetFocusTargetY = p.above ? p.v * SHEET.discRM : 0.0;
  }

  function setSkyState(skyState, options = {}) {
    latestSkyState = skyState;
    latestDemoPlanets = Array.isArray(skyState?.planets) ? skyState.planets : null;
    applySkyMatrix(skyState);
    reprojectMobileSheetFocusVec();
    const canopusProj = duneTarotLayer.updateSky(sharedUniforms.uSkyMatrix.value.elements);
    const augSky = augmentSkyStateForFocus(skyState);
    augSky.duneCanopus = (currentVisualState?.duneOrnament ?? 0) > 0.05 || (sharedUniforms.uDuneOrnament?.value ?? 0) > 0.05 || Boolean(skyState?.isDunePreset)
      ? canopusProj
      : null;
    planetLayer.update(augSky, focus.selected);
    // Feed visible planet sheet-XY positions to shared shaders so Ecliptic, Milky Way & bright
    // neighboring stars softly dim in a clean cushion directly behind every visible planet!
    {
      const visBodies = planetLayer.getVisibleBodies();
      const maskArr = sharedUniforms.uPlanetMaskPos.value;
      const nMask = Math.min(maskArr.length, visBodies.length);
      for (let mi = 0; mi < nMask; mi++) {
        maskArr[mi].set(visBodies[mi].xM, visBodies[mi].yM);
      }
      for (let mi = nMask; mi < maskArr.length; mi++) {
        maskArr[mi].set(99.0, 99.0);
      }
      sharedUniforms.uPlanetMaskCount.value = nMask;
    }
    skyDemoLayer.setSkyTimeState(skyState?.timeState);
    if (!options.skipDemoUpdate) {
      skyDemoLayer.update(sharedUniforms.uSkyMatrix.value, 0.0, getSkyDemoResolverCtx());
    }

    if (layoutInstance) {
      let result = null;
      if (typeof layoutInstance.updateLayout === "function") {
        result = layoutInstance.updateLayout(augSky, catalogs, Boolean(options.isScrubbing));
      } else if (typeof layoutInstance.update === "function") {
        result = layoutInstance.update(augSky, renderContext);
      }
      if (result) {
        const pockets = result.labelPocketsForMilkyWay || result.labelPockets;
        if (Array.isArray(pockets)) {
          milkyWayLayer.setLabelPockets(pockets);
        }
        if (!legendStarsBuilt && result.legendStarAnchors) {
          ensureLegendStars(result.legendStarAnchors);
          // Sync newly added legend stars renderOrder/Z once (no per-scrub full visual rebuild!)
          const lz = currentZStack.legend_stars;
          legendStarsGroup.traverse((obj) => {
            if (obj.isMesh) obj.renderOrder = lz.renderOrder;
          });
        }
        if (result.railroadBands) {
          latestRailroadBands = result.railroadBands;
        }
      }
      // Lightweight Z-state sync only (avoids per-frame full applyCurrentVisualState rebuild during scrubbing!)
      layoutInstance.applyZState?.(currentZStack);
    }

    updateMacroFocusFromSky();
    markDirty();
  }

  // 14. Public Interactive Controls
  function setPreset(presetName, options = {}) {
    const nextResolved = resolvePresetState(presetName);
    targetPresetId = nextResolved.id;
    const snapImmediately = Boolean(options.immediate) || (isMobileOrNative && isSkyOccludedForIdle());
    if (snapImmediately) {
      currentVisualState = nextResolved;
      fromVisualState = nextResolved;
      toVisualState = nextResolved;
      presetTransitionT = 1.0;
      applyCurrentVisualState();
      presetRenderPending = true;
      occludedDirtyReleaseAt = 0;
      dirty = true;
    } else {
      fromVisualState = currentVisualState;
      toVisualState = nextResolved;
      presetTransitionT = 0.0;
      markDirty();
    }
  }

  function setCameraMode(mode, options = {}) {
    const next = mode === "macro3q" ? "macro3q" : "zenith";
    cameraMode = next;
    cameraBlendTarget = next === "macro3q" ? 1.0 : 0.0;
    if (options.targetXY && Array.isArray(options.targetXY)) {
      macroCustomTarget = [Number(options.targetXY[0]), Number(options.targetXY[1])];
    } else if (options.resetTarget) {
      macroCustomTarget = null;
    }
    updateMacroFocusFromSky();
    if (options.immediate) {
      cameraBlend = cameraBlendTarget;
      const st = bloomPipeline.getStatus();
      updateCameras(st.width, st.height);
    }
    markDirty();
  }

  function setLayoutMode(mode) {
    const next = mode === "plate" ? "plate" : "stage";
    layoutMode = next;
    invalidateCanvasRect();
    paperPlate.visible = next === "plate";
    stageBackdropMesh.visible = next === "stage";
    legendStarsGroup.visible = next === "plate";
    duneTarotLayer.setLayoutMode(next);
    layoutInstance?.setLayoutMode?.(next);
    layoutInstance?.setCompassBearing?.(next === "stage" ? compassBearingDeg : null);
    clampPanForCurrentMode();
    const st = bloomPipeline.getStatus();
    updateCameras(st.width, st.height);
    markDirty();
  }

  function setSkyDetailMode(mode) {
    const detailMode = normalizeSkyDetailMode(mode);
    deepSkyToggleEnabled = detailMode === "deep";
    layoutInstance?.setSkyDetailMode?.(detailMode);
    constellationLayer?.setSkyDetailMode?.(detailMode);
    starLayer?.setSkyDetailMode?.(detailMode);
    planetLayer?.setSkyDetailMode?.(detailMode);
    selectionRenderPending = true;
    markDirty();
    return detailMode;
  }

  function setSkyVeilMode(mode, { immediate = false } = {}) {
    const prevVeilMode = skyVeilMode;
    const normalizedMode = mode === "full" ? "figures" : mode;
    const key = Object.prototype.hasOwnProperty.call(SKY_VEIL_MODES, normalizedMode) ? normalizedMode : "figures";
    const cfg = SKY_VEIL_MODES[key];
    skyVeilMode = key;
    artVeilTarget = cfg.art;
    bndVeilTarget = cfg.bnd;
    gridVeilTarget = cfg.grid;
    starVeilTarget = cfg.stars ?? 1.0;
    mwVeilTarget = cfg.mw ?? 1.0;
    eclipticVeilTarget = cfg.ecliptic ?? 1.0;
    gcVeilTarget = cfg.gc ?? 1.0;

    // Keep independent layer toggle mirrors synchronized with the selected veil preset
    constellationArtOpacity = cfg.art;
    constellationArtVisible = cfg.art > 0.004;
    if (cfg.art > 0.004) lastNonZeroArtOpacity = cfg.art;
    starsVisible = starVeilTarget > 0.004;
    if (starsVisible) lastNonZeroStarVeil = starVeilTarget;
    if (key === "deep") {
      deepSkyToggleEnabled = true;
    } else if (prevVeilMode === "deep") {
      deepSkyToggleEnabled = false;
    }

    const mappedDetail =
      key === "deep" ? "deep"
      : key === "veiled" ? "veiled"
      : key === "stars" ? "stars"
      : "full";
    layoutInstance?.setSkyDetailMode?.(mappedDetail);
    // Preserve an explicitly toggled Deep Sky overlay across non-deep base changes (never turning on by default!)
    if (deepSkyToggleEnabled && key !== "deep" && key !== "planets" && key !== "focus") {
      layoutInstance?.setDeepSkyEnabled?.(true);
    }
    constellationLayer?.setSkyDetailMode?.(mappedDetail);
    starLayer?.setSkyDetailMode?.(mappedDetail);
    planetLayer?.setSkyDetailMode?.(mappedDetail);
    planetLayer.setPlanetsBoost?.(key === "planets" || key === "focus");
    skyDemoLayer.setPlanetsOnlyVeil?.(key === "planets");
    layoutInstance?.setPlanetsVeilActive?.(key === "planets" || key === "focus", key === "planets");
    layoutInstance?.setStarLabelsVisible?.(starsVisible);
    if (guidedSpotlightMode === 0) {
      layoutInstance?.setConstellationLabelMode?.(cfg.labelMode || "all");
      layoutInstance?.setConstellationLabelsVisible?.(Boolean(cfg.labels) && constellationNamesVisible);
    }
    if (latestSkyState) {
      const aug = augmentSkyStateForFocus(latestSkyState);
      planetLayer.update(aug, focus.selected);
      if (layoutInstance?.updateLayout) {
        layoutInstance.updateLayout(aug, catalogs, false);
      }
      skyDemoLayer.update(sharedUniforms.uSkyMatrix.value, 0.0, getSkyDemoResolverCtx());
      const visBodies = planetLayer.getVisibleBodies();
      const maskArr = sharedUniforms.uPlanetMaskPos.value;
      const nMask = Math.min(maskArr.length, visBodies.length);
      for (let mi = 0; mi < nMask; mi++) maskArr[mi].set(visBodies[mi].xM, visBodies[mi].yM);
      for (let mi = nMask; mi < maskArr.length; mi++) maskArr[mi].set(99.0, 99.0);
      sharedUniforms.uPlanetMaskCount.value = nMask;
    }
    if (immediate) {
      artVeilCur = artVeilTarget;
      bndVeilCur = bndVeilTarget;
      gridVeilCur = gridVeilTarget;
      starVeilCur = starVeilTarget;
      mwVeilCur = mwVeilTarget;
      eclipticVeilCur = eclipticVeilTarget;
      gcVeilCur = gcVeilTarget;
      applyVeilMultipliers();
    }
    selectionRenderPending = true;
    markDirty();
    return skyVeilMode;
  }

  function getSkyVeilMode() {
    return skyVeilMode;
  }

  function setConstellationNamesVisible(on) {
    const next = Boolean(on);
    constellationNamesVisible = next;
    if (typeof layoutInstance?.setConstellationNamesVisible === "function") {
      layoutInstance.setConstellationNamesVisible(next);
    } else {
      layoutInstance?.setConstellationLabelsVisible?.(next);
    }
    selectionRenderPending = true;
    markDirty();
    return constellationNamesVisible;
  }

  function setConstellationArtVisible(on, { immediate = false } = {}) {
    const next = Boolean(on);
    constellationArtVisible = next;
    if (next) {
      if (constellationArtOpacity <= 0.004) {
        constellationArtOpacity = lastNonZeroArtOpacity > 0.004 ? lastNonZeroArtOpacity : 0.72;
      }
      artVeilTarget = constellationArtOpacity;
    } else {
      if (constellationArtOpacity > 0.004) {
        lastNonZeroArtOpacity = constellationArtOpacity;
      }
      artVeilTarget = 0.0;
    }
    if (immediate) {
      artVeilCur = artVeilTarget;
      applyVeilMultipliers();
    }
    selectionRenderPending = true;
    markDirty();
    return constellationArtVisible;
  }

  function setConstellationArtOpacity(alpha01, { immediate = false } = {}) {
    const parsed = toFiniteNumberOrNull(alpha01);
    if (parsed === null) {
      return constellationArtVisible ? constellationArtOpacity : 0;
    }
    const clamped = Math.max(0.0, Math.min(1.0, parsed));
    constellationArtOpacity = clamped;
    constellationArtVisible = clamped > 0.004;
    if (clamped > 0.004) {
      lastNonZeroArtOpacity = clamped;
    }
    artVeilTarget = clamped;
    if (immediate) {
      artVeilCur = artVeilTarget;
      applyVeilMultipliers();
    }
    selectionRenderPending = true;
    markDirty();
    return constellationArtOpacity;
  }

  function setStarsVisible(on, { immediate = false } = {}) {
    const next = Boolean(on);
    starsVisible = next;
    const modeStarBase = SKY_VEIL_MODES[skyVeilMode]?.stars ?? 1.0;
    if (next) {
      starVeilTarget = modeStarBase > 0.004
        ? modeStarBase
        : (lastNonZeroStarVeil > 0.004 ? lastNonZeroStarVeil : 1.0);
    } else {
      if (starVeilTarget > 0.004) {
        lastNonZeroStarVeil = starVeilTarget;
      }
      starVeilTarget = 0.0;
    }
    layoutInstance?.setStarLabelsVisible?.(next);
    if (immediate) {
      starVeilCur = starVeilTarget;
      applyVeilMultipliers();
    }
    selectionRenderPending = true;
    markDirty();
    return starsVisible;
  }

  function getSkyLayerToggles() {
    const effDeepSky = typeof layoutInstance?.isDeepSkyEnabled === "function"
      ? Boolean(layoutInstance.isDeepSkyEnabled())
      : Boolean(deepSkyToggleEnabled);
    const effConstellationNames = typeof layoutInstance?.isConstellationNamesVisible === "function"
      ? Boolean(layoutInstance.isConstellationNamesVisible())
      : Boolean(constellationNamesVisible);
    const effArtOpacity = constellationArtVisible
      ? Math.round(Math.max(0, Math.min(1, constellationArtOpacity)) * 1000) / 1000
      : 0;
    return {
      constellationNames: effConstellationNames,
      constellationArt: Boolean(constellationArtVisible && effArtOpacity > 0.004),
      constellationArtOpacity: effArtOpacity,
      stars: Boolean(starsVisible),
      deepSky: effDeepSky,
    };
  }

  function setGuidedConstellationVeil(mode = "off") {
    const m = mode === "zodiac_belt" ? 2 : (mode === "spotlight" ? 1 : 0);
    guidedSpotlightMode = m;
    sharedUniforms.uGuidedSpotlight.value = m;
    if (m === 1) {
      layoutInstance?.setConstellationLabelsVisible?.(true);
      layoutInstance?.setConstellationLabelMode?.("focused_only");
    } else if (m === 2) {
      layoutInstance?.setConstellationLabelsVisible?.(true);
      layoutInstance?.setConstellationLabelMode?.("zodiac_and_focused");
    } else {
      const cfg = SKY_VEIL_MODES[skyVeilMode] || SKY_VEIL_MODES.figures;
      layoutInstance?.setConstellationLabelMode?.(cfg.labelMode || "all");
      layoutInstance?.setConstellationLabelsVisible?.(Boolean(cfg.labels ?? true) && constellationNamesVisible);
    }
    applyVeilMultipliers();
    markDirty();
  }

  function setZodiacEntityIds(ids) {
    const arr = sharedUniforms.uZodiacEntityIds.value;
    arr.fill(-1.0);
    const clean = Array.isArray(ids) ? ids.map(Number).filter(Number.isFinite) : [];
    for (let i = 0; i < Math.min(12, clean.length); i++) arr[i] = clean[i];
    layoutInstance?.setZodiacEntityIds?.(clean);
    markDirty();
  }

  function setCleanPrintMode({ active = false, showPlanets = false, showNatal = false } = {}) {
    cleanPrintActive = Boolean(active);
    cleanPrintShowPlanets = Boolean(showPlanets);
    cleanPrintShowNatal = Boolean(showNatal);

    if (cleanPrintActive) {
      skyDemoLayer.group.visible = false;
      horizonPullMesh.visible = false;
      horizonPullMeshSecondary.visible = false;
      lockedApertureCollarGroup.visible = false;
      sheetCutoffCurtainGroup.visible = false;
      sheetCutoffCurtainMesh.visible = false;
      _topBlurOpts.enabled = false;
      _topBlurOpts.strength = 0;
      bloomPipeline.setTopChromeBlur?.(_topBlurOpts);
      demoDimCur = 1.0;
      demoDimTarget = 1.0;
      sharedUniforms.uFocusActive.value = 0.0;
      planetLayer.setCleanPrintMode?.(true, { showPlanets: cleanPrintShowPlanets });
      layoutInstance?.setPrintLayerOptions?.({
        hidePlanets: !cleanPrintShowPlanets,
        hideNatal: !cleanPrintShowNatal,
      });
    } else {
      skyDemoLayer.group.visible = true;
      sharedUniforms.uFocusActive.value = focusActiveBlend;
      const showPlanets = !planetsSuppressed;
      planetLayer.setCleanPrintMode?.(false, { showPlanets });
      if (planetLayer?.planetGroup) planetLayer.planetGroup.visible = showPlanets;
      if (planetLayer?.knockoutGroup) planetLayer.knockoutGroup.visible = showPlanets;
      layoutInstance?.setPrintLayerOptions?.({
        hidePlanets: planetsSuppressed,
        hideNatal: false,
      });
      const st = bloomPipeline.getStatus();
      updateCameras(st.width, st.height);
    }
    applyCurrentVisualState();
    applyVeilMultipliers();
    markDirty();
    return getCleanPrintState();
  }

  function setStorePreviewCleanOverlays(enabled) {
    storePreviewCleanOverlays = Boolean(enabled);
    if (storePreviewCleanOverlays) {
      horizonPullMesh.visible = false;
      horizonPullMeshSecondary.visible = false;
      lockedApertureCollarGroup.visible = false;
      if (holoDustPoints) holoDustPoints.visible = false;
      planetLayer.setCleanPrintMode?.(true, { showPlanets: !planetsSuppressed });
    } else if (!cleanPrintActive) {
      if (holoDustPoints) holoDustPoints.visible = true;
      planetLayer.setCleanPrintMode?.(false, { showPlanets: !planetsSuppressed });
    }
    markDirty();
    return storePreviewCleanOverlays;
  }

  function getCleanPrintState() {
    return {
      active: cleanPrintActive,
      showPlanets: cleanPrintShowPlanets,
      showNatal: cleanPrintShowNatal,
    };
  }

  let planetsSuppressed = false;
  function setPlanetsSuppressed(suppressed) {
    planetsSuppressed = Boolean(suppressed);
    const showPlanets = !planetsSuppressed && (!cleanPrintActive || cleanPrintShowPlanets);
    if (planetLayer?.planetGroup) {
      planetLayer.planetGroup.visible = showPlanets;
    }
    if (planetLayer?.knockoutGroup) {
      planetLayer.knockoutGroup.visible = showPlanets;
    }
    layoutInstance?.setPrintLayerOptions?.({
      hidePlanets: !showPlanets,
      hideNatal: cleanPrintActive && !cleanPrintShowNatal,
    });
    renderOnce(0);
  }

  function setSkyDemoElapsed(sec) {
    skyDemoLayer.setElapsed?.(sec);
    skyDemoLayer.update(sharedUniforms.uSkyMatrix.value, 0.0, getSkyDemoResolverCtx());
    selectionRenderPending = true;
    markDirty();
  }

  function setSkyDemoPaused(paused) {
    skyDemoLayer.setPaused?.(paused);
    markDirty();
  }

  function setCompassTraversalProgress(t, label = "") {
    skyDemoLayer.setCompassTraversalProgress?.(t, label);
    selectionRenderPending = true;
    markDirty();
  }

  function setSkyDemoDim(dimmed) {
    demoDimTarget = (!cleanPrintActive && dimmed) ? 0.42 : 1.0;
    selectionRenderPending = true;
    markDirty();
  }

  function isMobileSheetOpen() {
    return Boolean(isMobileOrNative && typeof document !== "undefined" && document.body?.classList?.contains("has-mobile-sheet"));
  }

  function setSkyDemo(spec) {
    skyDemoLayer.setDemo(spec);
    if (latestSkyState?.timeState) {
      skyDemoLayer.setSkyTimeState(latestSkyState.timeState);
    }
    const isActive = Boolean(spec && typeof spec === "object" && spec.mode);
    demoDimTarget = (!cleanPrintActive && isActive && spec.dimBackground !== false) ? 0.42 : 1.0;
    if (spec?.immediate || cleanPrintActive) {
      demoDimCur = demoDimTarget;
      applyVeilMultipliers();
    }
    skyDemoLayer.group.visible = !cleanPrintActive;
    skyDemoLayer.applyZState(currentZStack);
    skyDemoLayer.update(sharedUniforms.uSkyMatrix.value, 0.0, getSkyDemoResolverCtx());
    selectionRenderPending = true;
    markDirty();
    if (!inTickLoop && spec?.renderNow !== false && !isSkyOccludedForIdle() && !isMobileSheetOpen()) {
      renderOnce(0);
    }
    return skyDemoLayer.getState();
  }

  function setSelectionReticle(target) {
    skyDemoLayer.setSelectionReticle?.(target);
    if (latestSkyState?.timeState) {
      skyDemoLayer.setSkyTimeState(latestSkyState.timeState);
    }
    if (!cleanPrintActive && (target || skyDemoLayer.getState().active)) {
      skyDemoLayer.group.visible = true;
      skyDemoLayer.applyZState(currentZStack);
      skyDemoLayer.update(sharedUniforms.uSkyMatrix.value, 0.0, getSkyDemoResolverCtx());
    }
    selectionRenderPending = true;
    markDirty();
  }

  function setHorizonPull(specOrNull) {
    if (!specOrNull || typeof specOrNull !== "object") {
      explicitHorizonPull = null;
      selectionRenderPending = true;
      markDirty();
      return;
    }
    explicitHorizonPull = { ...specOrNull };
    selectionRenderPending = true;
    markDirty();
  }

  function clearSkyDemo() {
    skyDemoLayer.clearDemo();
    demoDimTarget = 1.0;
    selectionRenderPending = true;
    markDirty();
    if (!inTickLoop && !isSkyOccludedForIdle() && !isMobileSheetOpen()) {
      renderOnce(0);
    }
  }

  function getSkyDemoState() {
    return skyDemoLayer.getState();
  }

  /**
   * Render a crisp synchronous 4:5 Zenith Poster Plate PNG Data URL (`canvas.toDataURL("image/png")`)
   * for standalone `@media print` reliability (works even when WebGL `preserveDrawingBuffer` is false!).
   */
  function capturePosterDataUrl({
    width = 2000,
    height = 2500,
    showPlanets = null,
    showNatal = null,
    preserveFocus = false,
    planetLabelScale = 1.0,
    skyLabelScale = 1.0,
  } = {}) {
    if (disposed) return null;
    const prevSt = bloomPipeline.getStatus();
    const prevLayoutMode = layoutMode;
    const prevCameraMode = cameraMode;
    const prevCameraBlend = cameraBlend;
    const prevCameraBlendTarget = cameraBlendTarget;
    const prevFullScreen = fullScreenFraming;
    const prevZoom = zenithZoom;
    const prevPanX = zenithPanX;
    const prevPanY = zenithPanY;
    const prevCompassBearing = compassBearingDeg;
    const prevShiftY = stageShiftY;
    const prevDemoVisible = skyDemoLayer.group.visible;
    const prevDemoDimCur = demoDimCur;
    const prevFocusActiveVal = sharedUniforms.uFocusActive.value;
    const prevCleanActive = cleanPrintActive;
    const prevCleanPlanets = cleanPrintShowPlanets;
    const prevCleanNatal = cleanPrintShowNatal;

    const effPlanets = showPlanets !== null ? Boolean(showPlanets) : (prevCleanActive ? prevCleanPlanets : true);
    const effNatal = showNatal !== null ? Boolean(showNatal) : (prevCleanActive ? prevCleanNatal : true);

    let dataUrl = null;
    try {
      const pr = Math.max(1, prevSt.pixelRatio || 1);
      const glMaxSize = renderer.capabilities?.maxTextureSize || 4096;
      const maxDim = Math.min(3000, glMaxSize);
      let reqW = Math.max(400, Number(width) || 2000);
      let reqH = Math.max(500, Number(height) || 2500);
      if (Math.max(reqW, reqH) > maxDim) {
        const s = maxDim / Math.max(reqW, reqH);
        reqW = Math.round(reqW * s);
        reqH = Math.round(reqH * s);
      }
      const targetCssW = Math.max(400, Math.round(reqW / pr));
      const targetCssH = Math.max(500, Math.round(reqH / pr));

      // Keep archival print plate 100% pure: zero cyan overlays, zero tracking rings, zero focus dim
      isPosterCapture = true;
      cleanPrintActive = true;
      cleanPrintShowPlanets = effPlanets;
      cleanPrintShowNatal = effNatal;
      skyDemoLayer.group.visible = false;
      horizonPullMesh.visible = false;
      horizonPullMeshSecondary.visible = false;
      lockedApertureCollarGroup.visible = false;
      sheetCutoffCurtainGroup.visible = false;
      sheetCutoffCurtainMesh.visible = false;
      demoDimCur = 1.0;
      sharedUniforms.uFocusActive.value = preserveFocus && focus.isActive() ? 1.0 : 0.0;
      planetLayer.setCleanPrintMode?.(true, { showPlanets: effPlanets });
      layoutInstance?.setPrintLayerOptions?.({
        hidePlanets: !effPlanets,
        hideNatal: !effNatal,
        planetLabelScale,
        skyLabelScale,
      });

      layoutMode = "plate";
      paperPlate.visible = true;
      stageBackdropMesh.visible = false;
      legendStarsGroup.visible = true;
      duneTarotLayer.setLayoutMode("plate");
      layoutInstance?.setLayoutMode?.("plate");
      layoutInstance?.setCompassBearing?.(null);
      layoutInstance?.flushDynamicLabels?.();

      cameraMode = "zenith";
      cameraBlend = 0.0;
      cameraBlendTarget = 0.0;
      fullScreenFraming = true;
      zenithZoom = 1.0;
      zenithPanX = 0.0;
      zenithPanY = 0.0;
      compassBearingDeg = null;
      stageShiftY = 0.0;

      applyCurrentVisualState();
      bloomPipeline.resize(targetCssW, targetCssH, quality);
      const capSt = bloomPipeline.getStatus();
      updateCameras(capSt.width, capSt.height, { forceDesktopSheet: true });
      applyVeilMultipliers(false);
      bloomPipeline.render();
      dataUrl = canvas.toDataURL("image/png");
    } finally {
      isPosterCapture = false;
      cleanPrintActive = prevCleanActive;
      cleanPrintShowPlanets = prevCleanPlanets;
      cleanPrintShowNatal = prevCleanNatal;
      const restShowPlanets = prevCleanActive ? prevCleanPlanets : !planetsSuppressed;
      planetLayer.setCleanPrintMode?.(prevCleanActive || storePreviewCleanOverlays, { showPlanets: restShowPlanets });
      if (planetLayer?.planetGroup) planetLayer.planetGroup.visible = restShowPlanets;
      if (planetLayer?.knockoutGroup) planetLayer.knockoutGroup.visible = restShowPlanets;
      if (storePreviewCleanOverlays && holoDustPoints) holoDustPoints.visible = false;
      layoutInstance?.setPrintLayerOptions?.({
        hidePlanets: prevCleanActive ? !prevCleanPlanets : planetsSuppressed,
        hideNatal: prevCleanActive ? !prevCleanNatal : false,
        planetLabelScale: 1.0,
        skyLabelScale: 1.0,
      });
      skyDemoLayer.group.visible = prevCleanActive ? false : prevDemoVisible;
      demoDimCur = prevDemoDimCur;
      sharedUniforms.uFocusActive.value = prevCleanActive ? 0.0 : prevFocusActiveVal;

      layoutMode = prevLayoutMode;
      paperPlate.visible = prevLayoutMode === "plate";
      stageBackdropMesh.visible = prevLayoutMode === "stage";
      legendStarsGroup.visible = prevLayoutMode === "plate";
      duneTarotLayer.setLayoutMode(prevLayoutMode);
      layoutInstance?.setLayoutMode?.(prevLayoutMode);
      layoutInstance?.setCompassBearing?.(prevLayoutMode === "stage" ? prevCompassBearing : null);

      cameraMode = prevCameraMode;
      cameraBlend = prevCameraBlend;
      cameraBlendTarget = prevCameraBlendTarget;
      fullScreenFraming = prevFullScreen;
      zenithZoom = prevZoom;
      zenithPanX = prevPanX;
      zenithPanY = prevPanY;
      compassBearingDeg = prevCompassBearing;
      stageShiftY = prevShiftY;

      applyCurrentVisualState();
      bloomPipeline.resize(prevSt.width, prevSt.height, quality);
      const restSt = bloomPipeline.getStatus();
      updateCameras(restSt.width, restSt.height);
      applyVeilMultipliers();
      bloomPipeline.render();
    }
    return dataUrl;
  }

  function setFullScreenFraming(enabled) {
    fullScreenFraming = Boolean(enabled);
    invalidateCanvasRect();
    const st = bloomPipeline.getStatus();
    updateCameras(st.width, st.height);
    markDirty();
  }

  function setGuidedTourFraming(enabled) {
    guidedTourFraming = Boolean(enabled);
    invalidateCanvasRect();
    const st = bloomPipeline.getStatus();
    updateCameras(st.width, st.height);
    markDirty();
  }

  function setMobileBroadsheet(enabled) {
    const next = Boolean(enabled);
    if (mobileBroadsheet === next) return;
    mobileBroadsheet = next;
    invalidateCanvasRect();
    const st = bloomPipeline.getStatus();
    updateCameras(st.width, st.height);
    markDirty();
  }

  function setMobileSheetFraming(enabled, { compact = false, detent = null } = {}) {
    // When mobile sheet is tucked at `peek`, restore full portrait zoomable sky disc without touching user zoom/pan!
    const effEnabled = Boolean(enabled) && detent !== "peek";
    const nextCompact = Boolean(compact);
    if (mobileSheetFraming === effEnabled && mobileSheetCompact === nextCompact) return;
    mobileSheetFraming = effEnabled;
    mobileSheetCompact = nextCompact;
    invalidateCanvasRect();
    invalidateLandscapeChromeCache();
    const st = bloomPipeline.getStatus();
    updateCameras(st.width, st.height);
    markDirty();
  }

  function setMobileSheetDynamicFrame(boundsOrNull) {
    if (!boundsOrNull) {
      applyMobileSheetDissolveOpacity(0);
      if (mobileSheetDynamicBounds === null) return;
      mobileSheetDynamicBounds = null;
    } else {
      const rawTop = toFiniteNumberOrNull(boundsOrNull.topSafePx);
      const rawBot = toFiniteNumberOrNull(boundsOrNull.bottomEdgePx);
      const rawCutoff = toFiniteNumberOrNull(boundsOrNull.cutoffPx);
      const timelineBottomPx = toFiniteNumberOrNull(boundsOrNull.timelineBottomPx);
      const crownBottomPx = toFiniteNumberOrNull(boundsOrNull.crownBottomPx);
      const curtainOnly = Boolean(boundsOrNull.curtainOnly);
      const pushFromResting = Boolean(boundsOrNull.pushFromResting);
      const disableCurtain = Boolean(boundsOrNull.disableCurtain);
      const topSafePx = rawTop !== null ? rawTop : (curtainOnly ? 0 : null);
      const bottomEdgePx = rawBot !== null ? rawBot : (curtainOnly ? rawCutoff : null);
      if (topSafePx === null || bottomEdgePx === null) {
        applyMobileSheetDissolveOpacity(0);
        if (mobileSheetDynamicBounds === null) return;
        mobileSheetDynamicBounds = null;
      } else {
        const cutoffPx = rawCutoff !== null ? rawCutoff : bottomEdgePx;
        const rawImm = toFiniteNumberOrNull(boundsOrNull.immersionT);
        const immersionT = rawImm !== null ? Math.max(0, Math.min(1, rawImm)) : 0;
        const rawDis = toFiniteNumberOrNull(boundsOrNull.dissolveT);
        const dissolveT = rawDis !== null ? Math.max(0, Math.min(1, rawDis)) : 0;
        const prevTl = mobileSheetDynamicBounds?.timelineBottomPx ?? null;
        const prevCr = mobileSheetDynamicBounds?.crownBottomPx ?? null;
        const tlSame = (prevTl === null && timelineBottomPx === null) ||
          (prevTl !== null && timelineBottomPx !== null && Math.abs(prevTl - timelineBottomPx) < 0.5);
        const crSame = (prevCr === null && crownBottomPx === null) ||
          (prevCr !== null && crownBottomPx !== null && Math.abs(prevCr - crownBottomPx) < 0.5);
        if (
          mobileSheetDynamicBounds &&
          Math.abs(mobileSheetDynamicBounds.topSafePx - topSafePx) < 0.5 &&
          Math.abs(mobileSheetDynamicBounds.bottomEdgePx - bottomEdgePx) < 0.5 &&
          Math.abs((mobileSheetDynamicBounds.cutoffPx ?? mobileSheetDynamicBounds.bottomEdgePx) - cutoffPx) < 0.5 &&
          tlSame &&
          crSame &&
          Math.abs((mobileSheetDynamicBounds.immersionT ?? 0) - immersionT) < 0.004 &&
          Math.abs((mobileSheetDynamicBounds.dissolveT ?? 0) - dissolveT) < 0.004 &&
          Boolean(mobileSheetDynamicBounds.pushFromResting) === pushFromResting &&
          Boolean(mobileSheetDynamicBounds.curtainOnly) === curtainOnly &&
          Boolean(mobileSheetDynamicBounds.disableCurtain) === disableCurtain
        ) {
          return;
        }
        mobileSheetDynamicBounds = {
          topSafePx,
          bottomEdgePx,
          cutoffPx,
          timelineBottomPx,
          crownBottomPx,
          immersionT,
          dissolveT,
          pushFromResting,
          curtainOnly,
          disableCurtain,
        };
        applyMobileSheetDissolveOpacity(dissolveT);
      }
    }
    clampPanForCurrentMode();
    const st = bloomPipeline.getStatus();
    updateCameras(st.width, st.height);
    occludedDirtyReleaseAt = 0;
    if (!isSkyOccludedForIdle()) {
      dynamicFrameRenderPending = true;
    }
    dirty = true;
  }

  function writeNormalizedFocusVec(rawVec, outBuf) {
    if (!rawVec || rawVec.length < 3) return false;
    const vx = toFiniteNumberOrNull(rawVec[0]);
    const vy = toFiniteNumberOrNull(rawVec[1]);
    const vz = toFiniteNumberOrNull(rawVec[2]);
    if (vx === null || vy === null || vz === null) return false;
    const len = Math.hypot(vx, vy, vz);
    if (!Number.isFinite(len) || len <= 1e-6) return false;
    outBuf[0] = vx / len;
    outBuf[1] = vy / len;
    outBuf[2] = vz / len;
    return true;
  }

  function setMobileSheetFocusTarget(targetOrNull) {
    if (!targetOrNull || typeof targetOrNull !== "object") {
      mobileSheetFocusActive = false;
      mobileSheetFocusPairActive = false;
      mobileSheetFocusVec = null;
      mobileSheetFocusTargetX = 0.0;
      mobileSheetFocusTargetY = 0.0;
      selectionRenderPending = true;
      markDirty();
      return;
    }
    const hasPairA = writeNormalizedFocusVec(targetOrNull.vecA, _mobileSheetFocusVecABuf);
    const hasPairB = writeNormalizedFocusVec(targetOrNull.vecB, _mobileSheetFocusVecBBuf);
    if (hasPairA && hasPairB) {
      mobileSheetFocusPairActive = true;
      mobileSheetFocusVec = null;
      mobileSheetFocusActive = true;
      reprojectMobileSheetFocusVec();
      if (targetOrNull.immediate) {
        mobileSheetFocusCurX = mobileSheetFocusTargetX;
        mobileSheetFocusCurY = mobileSheetFocusTargetY;
        mobileSheetFocusSettling = false;
        const st = bloomPipeline.getStatus();
        updateCameras(st.width, st.height);
      }
      selectionRenderPending = true;
      markDirty();
      return;
    }
    if (hasPairA || hasPairB) {
      const src = hasPairA ? _mobileSheetFocusVecABuf : _mobileSheetFocusVecBBuf;
      _mobileSheetFocusVecBuf[0] = src[0];
      _mobileSheetFocusVecBuf[1] = src[1];
      _mobileSheetFocusVecBuf[2] = src[2];
      mobileSheetFocusPairActive = false;
      mobileSheetFocusVec = _mobileSheetFocusVecBuf;
      mobileSheetFocusActive = true;
      reprojectMobileSheetFocusVec();
      if (targetOrNull.immediate) {
        mobileSheetFocusCurX = mobileSheetFocusTargetX;
        mobileSheetFocusCurY = mobileSheetFocusTargetY;
        mobileSheetFocusSettling = false;
        const st = bloomPipeline.getStatus();
        updateCameras(st.width, st.height);
      }
      selectionRenderPending = true;
      markDirty();
      return;
    }
    if (writeNormalizedFocusVec(targetOrNull.vec, _mobileSheetFocusVecBuf)) {
      mobileSheetFocusPairActive = false;
      mobileSheetFocusVec = _mobileSheetFocusVecBuf;
      mobileSheetFocusActive = true;
      reprojectMobileSheetFocusVec();
      if (targetOrNull.immediate) {
        mobileSheetFocusCurX = mobileSheetFocusTargetX;
        mobileSheetFocusCurY = mobileSheetFocusTargetY;
        mobileSheetFocusSettling = false;
        const st = bloomPipeline.getStatus();
        updateCameras(st.width, st.height);
      }
      selectionRenderPending = true;
      markDirty();
      return;
    }
    const rawU = toFiniteNumberOrNull(targetOrNull.u);
    const rawV = toFiniteNumberOrNull(targetOrNull.v);
    if (rawU !== null && rawV !== null) {
      let u = rawU;
      let v = rawV;
      const r = Math.hypot(u, v);
      if (r > 0.98) {
        u = (u / r) * 0.98;
        v = (v / r) * 0.98;
      }
      mobileSheetFocusPairActive = false;
      mobileSheetFocusVec = null;
      mobileSheetFocusTargetX = u * SHEET.discRM;
      mobileSheetFocusTargetY = v * SHEET.discRM;
      mobileSheetFocusActive = true;
      if (targetOrNull.immediate) {
        mobileSheetFocusCurX = mobileSheetFocusTargetX;
        mobileSheetFocusCurY = mobileSheetFocusTargetY;
        mobileSheetFocusSettling = false;
        const st = bloomPipeline.getStatus();
        updateCameras(st.width, st.height);
      }
      selectionRenderPending = true;
      markDirty();
      return;
    }
    mobileSheetFocusActive = false;
    mobileSheetFocusPairActive = false;
    mobileSheetFocusVec = null;
    mobileSheetFocusTargetX = 0.0;
    mobileSheetFocusTargetY = 0.0;
    selectionRenderPending = true;
    markDirty();
  }

  function bakeMobileSheetFocusIntoPan() {
    if (
      !mobileSheetFocusActive &&
      Math.hypot(mobileSheetFocusCurX, mobileSheetFocusCurY) <= 1e-4 &&
      Math.hypot(lastAppliedFocusWorldX, lastAppliedFocusWorldY) <= 1e-4
    ) {
      return { x: zenithPanX, y: zenithPanY };
    }
    const wx = lastAppliedFocusWorldX;
    const wy = lastAppliedFocusWorldY;
    const hasCompass = layoutMode === "stage" && compassBearingDeg !== null && Number.isFinite(compassBearingDeg);
    if (hasCompass) {
      const bearRad = (compassBearingDeg * Math.PI) / 180.0;
      const upX = -Math.sin(bearRad);
      const upY = Math.cos(bearRad);
      const rightX = upY;
      const rightY = -upX;
      zenithPanX += rightX * wx + rightY * wy;
      zenithPanY += upX * wx + upY * wy;
    } else {
      zenithPanX += wx;
      zenithPanY += wy;
    }
    mobileSheetFocusActive = false;
    mobileSheetFocusPairActive = false;
    mobileSheetFocusVec = null;
    mobileSheetFocusTargetX = 0.0;
    mobileSheetFocusTargetY = 0.0;
    mobileSheetFocusCurX = 0.0;
    mobileSheetFocusCurY = 0.0;
    mobileSheetFocusSettling = false;
    lastAppliedFocusWorldX = 0.0;
    lastAppliedFocusWorldY = 0.0;
    clampPanForCurrentMode();
    const st = bloomPipeline.getStatus();
    updateCameras(st.width, st.height);
    selectionRenderPending = true;
    markDirty();
    return { x: zenithPanX, y: zenithPanY };
  }

  function setStageShiftY(yM, { immediate = false } = {}) {
    const nextTarget = Math.max(-0.14, Math.min(0.14, Number(yM) || 0));
    const targetChanged = Math.abs(nextTarget - stageShiftYTarget) > 1e-5;
    stageShiftYTarget = nextTarget;
    const sheetOpenNow = typeof document !== "undefined" && Boolean(document.body?.classList?.contains("has-mobile-sheet"));
    const landscapeSheetChanged = sheetOpenNow !== cachedLandscapeSheetOpen && cachedEngineWinH <= 500 && cachedEngineWinW > cachedEngineWinH;
    if (!targetChanged && !immediate && !landscapeSheetChanged) {
      return;
    }
    if (immediate || landscapeSheetChanged) {
      if (immediate) stageShiftY = stageShiftYTarget;
      if (landscapeSheetChanged) invalidateLandscapeChromeCache();
      const st = bloomPipeline.getStatus();
      updateCameras(st.width, st.height);
    }
    markDirty();
  }

  function getOrthoFrustumHeight() {
    return Math.abs(orthoCam.top - orthoCam.bottom);
  }

  function getPosterScreenBounds() {
    const rect = getCachedCanvasRect();
    const w = rect.width || window.innerWidth || 1280;
    const h = rect.height || window.innerHeight || 800;
    const aspect = Math.max(0.2, w / Math.max(1, h));
    const isPortraitMobile = w < h && w <= 1039;

    // Always compute bounds at BASE unzoomed/unpanned framing so zooming never shrinks/corrupts sidebars!
    let baseHalfH;
    let baseHalfW;
    let baseCxM = 0.0;
    let baseCyM = 0.0;
    if (layoutMode === "stage") {
      const discScale = SHEET.discRM / 0.1710;
      const normalStage = computeNormalStageFraming(aspect, isPortraitMobile);
      const discVisualR = (guidedTourFraming
        ? (aspect >= 1.0 ? 0.236 : Math.max(0.218, 0.308 * aspect))
        : (mobileSheetFraming && isPortraitMobile
            ? (mobileSheetCompact ? 0.206 : Math.max(0.232, 0.505 * aspect))
            : (fullScreenFraming
                ? (aspect >= 1.0 ? 0.218 : 0.189)
                : (isPortraitMobile ? 0.1835 : 0.224)))) * discScale;
      let bottomBreathY = (guidedTourFraming
        ? (aspect >= 1.0 ? 0.011 : (aspect < 0.62 ? -0.106 : -0.072))
        : (mobileSheetFraming && isPortraitMobile
            ? (mobileSheetCompact ? -0.118 : Math.min(-0.150, -0.206 + Math.max(0, aspect - 0.47) * 0.38))
            : (fullScreenFraming
                ? (aspect >= 1.0 ? -0.008 : 0.0)
                : (isPortraitMobile ? 0.004 : -0.004)))) * discScale;
      const dynMobile = computeDynamicMobileStageFrustum(
        w,
        h,
        aspect,
        normalStage.normalDiscVisualR,
        normalStage.normalBottomBreathY
      );
      const landMobile = !dynMobile ? computeMobileLandscapeStageFrustum(w, h, aspect, false) : null;
      const safePortMobile = (!dynMobile && !landMobile && !mobileSheetFraming)
        ? computePortraitSafeRestingFrustum(w, h, aspect, discVisualR, bottomBreathY)
        : null;
      baseCxM = SHEET.discCxM;
      if (dynMobile) {
        baseHalfW = dynMobile.halfW;
        baseHalfH = dynMobile.halfH;
        baseCyM = SHEET.discCyM + dynMobile.bottomBreathY;
      } else if (landMobile) {
        baseHalfW = landMobile.halfW;
        baseHalfH = landMobile.halfH;
        baseCxM = SHEET.discCxM + (landMobile.baseCenterXShift || 0.0);
        baseCyM = SHEET.discCyM + landMobile.bottomBreathY;
      } else if (safePortMobile) {
        baseHalfW = safePortMobile.halfW;
        baseHalfH = safePortMobile.halfH;
        baseCyM = SHEET.discCyM + safePortMobile.bottomBreathY;
      } else {
        baseCyM = SHEET.discCyM + bottomBreathY;
        if (aspect >= 1.0) {
          baseHalfH = discVisualR;
          baseHalfW = baseHalfH * aspect;
        } else {
          baseHalfW = discVisualR;
          baseHalfH = baseHalfW / aspect;
        }
      }
    } else {
      const margin = fullScreenFraming
        ? (isPortraitMobile ? 1.075 : 1.115)
        : (mobileBroadsheet ? 1.012 : (isPortraitMobile ? 1.085 : 1.245));
      baseCyM = fullScreenFraming
        ? (isPortraitMobile ? -0.042 : -0.010)
        : (mobileBroadsheet ? 0.0 : (isPortraitMobile ? -0.042 : -0.024));
      const sheetHalfH = SHEET.heightM * 0.5 * margin;
      const sheetHalfW = SHEET.widthM * 0.5 * margin;
      baseHalfH = sheetHalfH;
      baseHalfW = baseHalfH * aspect;
      if (baseHalfW < sheetHalfW) {
        baseHalfW = sheetHalfW;
        baseHalfH = baseHalfW / aspect;
      }
    }

    const frustumW = Math.max(1e-4, baseHalfW * 2.0);
    const frustumH = Math.max(1e-4, baseHalfH * 2.0);
    const halfSheetW = layoutMode === "plate" ? SHEET.widthM * 0.5 : SHEET.discOuterRimRM + 0.014;
    const halfSheetH = layoutMode === "plate" ? SHEET.heightM * 0.5 : SHEET.discOuterRimRM + 0.014;
    const targetCyM = layoutMode === "plate" ? 0.0 : SHEET.discCyM;

    const toPxX = (xM) => rect.left + ((xM - (baseCxM - baseHalfW)) / frustumW) * w;
    const toPxY = (yM) => rect.top + (((baseCyM + baseHalfH) - yM) / frustumH) * h;

    const discCenterX = toPxX(SHEET.discCxM);
    const discCenterY = toPxY(SHEET.discCyM);
    const discRadiusPx = Math.abs(toPxX(SHEET.discCxM + SHEET.discRM) - discCenterX);
    const discOuterRadiusPx = Math.abs(toPxX(SHEET.discCxM + SHEET.discOuterRimRM) - discCenterX);

    return {
      left: toPxX(-halfSheetW),
      right: toPxX(+halfSheetW),
      top: toPxY(targetCyM + halfSheetH),
      bottom: toPxY(targetCyM - halfSheetH),
      discCenterX,
      discCenterY,
      discRadiusPx,
      discOuterRadiusPx,
      viewportW: w,
      viewportH: h,
      layoutMode,
    };
  }

  function setZoom(zoom) {
    const parsedZoom = toFiniteNumberOrNull(zoom);
    zenithZoom = Math.max(0.72, Math.min(10.0, parsedZoom !== null ? parsedZoom : 1.0));
    clampPanForCurrentMode();
    sharedUniforms.uApertureZoom.value = zenithZoom;
    layoutInstance?.setApertureZoom?.(zenithZoom);
    const st = bloomPipeline.getStatus();
    updateCameras(st.width, st.height);
    selectionRenderPending = true;
    markDirty();
  }

  function setPan(xM, yM) {
    const parsedX = toFiniteNumberOrNull(xM);
    const parsedY = toFiniteNumberOrNull(yM);
    zenithPanX = parsedX !== null ? parsedX : 0.0;
    zenithPanY = parsedY !== null ? parsedY : 0.0;
    clampPanForCurrentMode();
    const st = bloomPipeline.getStatus();
    updateCameras(st.width, st.height);
    selectionRenderPending = true;
    markDirty();
  }

  function setCompassBearing(degOrNull) {
    if (degOrNull === null || degOrNull === undefined || degOrNull === "") {
      if (compassBearingDeg === null) return null;
      compassBearingDeg = null;
    } else {
      const n = toFiniteNumberOrNull(degOrNull);
      if (n === null) return compassBearingDeg;
      const norm = ((n % 360) + 360) % 360;
      if (compassBearingDeg !== null && norm === compassBearingDeg) return compassBearingDeg;
      compassBearingDeg = norm;
    }
    layoutInstance?.setCompassBearing?.(layoutMode === "stage" ? compassBearingDeg : null);
    const st = bloomPipeline.getStatus();
    updateCameras(st.width, st.height);
    selectionRenderPending = true;
    markDirty();
    return compassBearingDeg;
  }

  function getCompassBearing() {
    return compassBearingDeg;
  }

  function getRestingApertureState() {
    const rect = getCachedCanvasRect();
    const w = rect.width || window.innerWidth || 390;
    const h = rect.height || window.innerHeight || 844;
    const aspect = Math.max(0.2, w / Math.max(1, h));
    const isPortraitMobile = w < h && w <= 1039;
    const { normalDiscVisualR, normalBottomBreathY } = computeNormalStageFraming(aspect, isPortraitMobile);
    const rest = computeRestingMobileStageMetrics(w, h, aspect, normalDiscVisualR, normalBottomBreathY);
    return {
      viewportW: w,
      viewportH: h,
      discCenterX: rect.left + w * 0.5,
      discCenterY: rect.top + rest.normalCenterY,
      discOuterRadiusPx: rest.normalOuterR,
      normalBottomY: rect.top + rest.normalBottomY,
      restingClearBottomY: rect.top + rest.restingClearBottomY,
      horizonLabelPadPx: MOBILE_HORIZON_LABEL_PAD_PX,
    };
  }

  const _orthoProjVec = new THREE.Vector3();
  function projectWorldToOrthoScreenPx(xM, yM, zM = 0) {
    const sx = toFiniteNumberOrNull(xM);
    const sy = toFiniteNumberOrNull(yM);
    const sz = toFiniteNumberOrNull(zM) ?? 0;
    if (sx === null || sy === null) {
      return { x: NaN, y: NaN, ndcX: NaN, ndcY: NaN, visible: false };
    }
    orthoCam.updateMatrixWorld();
    _orthoProjVec.set(sx, sy, sz).project(orthoCam);
    const rect = getCachedCanvasRect();
    const w = rect.width || canvas.clientWidth || canvas.width || 1;
    const h = rect.height || canvas.clientHeight || canvas.height || 1;
    const ndcX = _orthoProjVec.x;
    const ndcY = _orthoProjVec.y;
    const x = rect.left + (ndcX * 0.5 + 0.5) * w;
    const y = rect.top + (-ndcY * 0.5 + 0.5) * h;
    const visible =
      Number.isFinite(ndcX) &&
      Number.isFinite(ndcY) &&
      ndcX >= -1.0 &&
      ndcX <= 1.0 &&
      ndcY >= -1.0 &&
      ndcY <= 1.0 &&
      _orthoProjVec.z >= -1.0 &&
      _orthoProjVec.z <= 1.0;
    return { x, y, ndcX, ndcY, visible };
  }

  function projectJ2000ToScreenPx(vec3) {
    if (!vec3) {
      return { visible: false, enuZ: null, xPx: null, yPx: null, u: null, v: null };
    }
    const isSeq = Array.isArray(vec3) || ArrayBuffer.isView(vec3);
    const vx = toFiniteNumberOrNull(isSeq ? vec3[0] : vec3.x);
    const vy = toFiniteNumberOrNull(isSeq ? vec3[1] : vec3.y);
    const vz = toFiniteNumberOrNull(isSeq ? vec3[2] : vec3.z);
    if (vx === null || vy === null || vz === null) {
      return { visible: false, enuZ: null, xPx: null, yPx: null, u: null, v: null };
    }
    const len = Math.hypot(vx, vy, vz);
    if (!Number.isFinite(len) || len <= 1e-6) {
      return { visible: false, enuZ: null, xPx: null, yPx: null, u: null, v: null };
    }
    const ex = vx / len;
    const ey = vy / len;
    const ez = vz / len;
    const e = sharedUniforms.uSkyMatrix.value.elements;
    const enuX = e[0] * ex + e[3] * ey + e[6] * ez;
    const enuY = e[1] * ex + e[4] * ey + e[7] * ez;
    const enuZ = e[2] * ex + e[5] * ey + e[8] * ez;
    if (!Number.isFinite(enuX) || !Number.isFinite(enuY) || !Number.isFinite(enuZ)) {
      return { visible: false, enuZ: null, xPx: null, yPx: null, u: null, v: null };
    }
    if (enuZ < 0.0) {
      const hLen = Math.hypot(enuX, enuY);
      const u = hLen > 1e-6 ? -enuX / hLen : 0.0;
      const v = hLen > 1e-6 ? enuY / hLen : 0.0;
      return { visible: false, enuZ, xPx: null, yPx: null, u, v };
    }
    const denom = 1.0 + enuZ;
    const u = -enuX / denom;
    const v = enuY / denom;
    const [txM, tyM] = uvToMeters(u, v);
    const proj = projectWorldToOrthoScreenPx(txM, tyM, 0);
    const finiteProj = Number.isFinite(proj.x) && Number.isFinite(proj.y);
    return {
      visible: Boolean(finiteProj && proj.visible),
      enuZ,
      xPx: finiteProj ? proj.x : null,
      yPx: finiteProj ? proj.y : null,
      u,
      v,
    };
  }

  function getApertureState() {
    const b = getPosterScreenBounds();
    const tracking = computeCollarTrackingState({
      zoom: zenithZoom,
      panX: zenithPanX,
      panY: zenithPanY,
      compassBearingDeg,
      discRM: SHEET.discRM,
    });
    const isPushedInFullBleed = Boolean(
      mobileSheetDynamicBounds &&
      !mobileSheetDynamicBounds.curtainOnly &&
      (mobileSheetDynamicBounds.immersionT ?? 0) > 0.15
    );
    const apertureLocked = Boolean(
      layoutMode === "stage" && !cleanPrintActive && cameraBlend <= 0.05 && tracking.isApertureLocked && !isPushedInFullBleed
    );
    const worldRim = layoutInstance?.root?.getObjectByName?.("heavens_horizon_rim") || null;

    const worldDiscCenterProj = projectWorldToOrthoScreenPx(SHEET.discCxM, SHEET.discCyM, 0);
    const worldDiscEdgeProj = projectWorldToOrthoScreenPx(SHEET.discCxM + SHEET.discRM, SHEET.discCyM, 0);
    const worldDiscOuterEdgeProj = projectWorldToOrthoScreenPx(SHEET.discCxM + SHEET.discOuterRimRM, SHEET.discCyM, 0);
    const worldDiscCenterScreenX = Number.isFinite(worldDiscCenterProj.x) ? worldDiscCenterProj.x : null;
    const worldDiscCenterScreenY = Number.isFinite(worldDiscCenterProj.y) ? worldDiscCenterProj.y : null;
    const worldDiscRadiusPx = (
      worldDiscCenterScreenX !== null &&
      worldDiscCenterScreenY !== null &&
      Number.isFinite(worldDiscEdgeProj.x) &&
      Number.isFinite(worldDiscEdgeProj.y)
    )
      ? Math.hypot(worldDiscEdgeProj.x - worldDiscCenterScreenX, worldDiscEdgeProj.y - worldDiscCenterScreenY)
      : null;
    const worldDiscOuterRadiusPx = (
      worldDiscCenterScreenX !== null &&
      worldDiscCenterScreenY !== null &&
      Number.isFinite(worldDiscOuterEdgeProj.x) &&
      Number.isFinite(worldDiscOuterEdgeProj.y)
    )
      ? Math.hypot(worldDiscOuterEdgeProj.x - worldDiscCenterScreenX, worldDiscOuterEdgeProj.y - worldDiscCenterScreenY)
      : null;

    const primaryPullMesh = horizonPullSlots[0]?.mesh || null;
    const horizonPullAnchorWorldX = toFiniteNumberOrNull(primaryPullMesh?.position?.x) ?? SHEET.discCxM;
    const horizonPullAnchorWorldY = toFiniteNumberOrNull(primaryPullMesh?.position?.y) ?? SHEET.discCyM;
    const horizonPullAnchorWorldZ = toFiniteNumberOrNull(primaryPullMesh?.position?.z) ?? 0;
    const horizonPullScale = toFiniteNumberOrNull(primaryPullMesh?.scale?.x) ?? 1.0;
    const pullCenterProj = projectWorldToOrthoScreenPx(
      horizonPullAnchorWorldX,
      horizonPullAnchorWorldY,
      horizonPullAnchorWorldZ
    );
    const pullEdgeProj = projectWorldToOrthoScreenPx(
      horizonPullAnchorWorldX + SHEET.discRM * horizonPullScale,
      horizonPullAnchorWorldY,
      horizonPullAnchorWorldZ
    );
    const horizonPullRingCenterScreenX = Number.isFinite(pullCenterProj.x) ? pullCenterProj.x : null;
    const horizonPullRingCenterScreenY = Number.isFinite(pullCenterProj.y) ? pullCenterProj.y : null;
    const horizonPullRingRadiusPx = (
      horizonPullRingCenterScreenX !== null &&
      horizonPullRingCenterScreenY !== null &&
      Number.isFinite(pullEdgeProj.x) &&
      Number.isFinite(pullEdgeProj.y)
    )
      ? Math.hypot(pullEdgeProj.x - horizonPullRingCenterScreenX, pullEdgeProj.y - horizonPullRingCenterScreenY)
      : null;

    return {
      zoom: zenithZoom,
      panX: zenithPanX,
      panY: zenithPanY,
      compassBearingDeg,
      apertureLocked,
      stageZoomLocked: lastStageZoomLocked,
      collarVisible: lockedApertureCollarGroup.visible,
      collarScale: tracking.collarScale,
      collarWorldX: lockedApertureCollarGroup.position.x,
      collarWorldY: lockedApertureCollarGroup.position.y,
      maskCounterRotationRad: lockedApertureMaskMesh.rotation.z,
      worldHorizonRimHidden: Boolean(worldRim && worldRim.visible === false),
      worldDiscCenterScreenX,
      worldDiscCenterScreenY,
      worldDiscRadiusPx,
      worldDiscOuterRadiusPx,
      horizonPullUsesLockedCollar: lastStageZoomLocked,
      horizonPullAnchorWorldX,
      horizonPullAnchorWorldY,
      horizonPullScale,
      horizonPullRingCenterScreenX,
      horizonPullRingCenterScreenY,
      horizonPullRingRadiusPx,
      mobileSheetFocusAppliedX: lastAppliedFocusWorldX,
      mobileSheetFocusAppliedY: lastAppliedFocusWorldY,
      tracking,
      discCenterX: b.discCenterX,
      discCenterY: b.discCenterY,
      discRadiusPx: b.discRadiusPx,
      discOuterRadiusPx: b.discOuterRadiusPx,
      cutoffPx: mobileSheetDynamicBounds?.cutoffPx ?? null,
      immersionT: mobileSheetDynamicBounds?.immersionT ?? 0,
      dissolveT: mobileSheetDynamicBounds?.dissolveT ?? 0,
      layoutMode,
    };
  }

  const _worldProjVec = new THREE.Vector3();
  function projectWorldToClient(xM, yM, zM = 0) {
    const cam = activeCamera || orthoCam;
    cam.updateMatrixWorld();
    _worldProjVec.set(Number(xM) || 0, Number(yM) || 0, Number(zM) || 0).project(cam);
    const rect = getCachedCanvasRect();
    const w = rect.width || canvas.clientWidth || canvas.width || 1;
    const h = rect.height || canvas.clientHeight || canvas.height || 1;
    const ndcX = _worldProjVec.x;
    const ndcY = _worldProjVec.y;
    const x = rect.left + (ndcX * 0.5 + 0.5) * w;
    const y = rect.top + (-ndcY * 0.5 + 0.5) * h;
    const visible =
      Number.isFinite(ndcX) &&
      Number.isFinite(ndcY) &&
      ndcX >= -1.0 &&
      ndcX <= 1.0 &&
      ndcY >= -1.0 &&
      ndcY <= 1.0 &&
      _worldProjVec.z >= -1.0 &&
      _worldProjVec.z <= 1.0;
    return {
      x,
      y,
      clientX: x,
      clientY: y,
      ndcX,
      ndcY,
      visible,
    };
  }

  function setMacroOrbit(dAzDeg = 0, dElDeg = 0, dDistScale = 1.0) {
    macroOrbitAzDeg = Math.max(-65, Math.min(65, Number(dAzDeg) || 0));
    macroOrbitElDeg = Math.max(-14, Math.min(36, Number(dElDeg) || 0));
    macroOrbitDistScale = Math.max(0.55, Math.min(2.2, Number(dDistScale) || 1.0));
    const st = bloomPipeline.getStatus();
    updateCameras(st.width, st.height);
    markDirty();
  }

  function setRakingLightOffset(dAzDeg = 0, dElDeg = 0) {
    rakingOffsetAzDeg = Number(dAzDeg) || 0;
    rakingOffsetElDeg = Math.max(-22, Math.min(35, Number(dElDeg) || 0));
    computeGalleryLightDirs(
      currentVisualState.lighting.keyAzimuthDeg + rakingOffsetAzDeg,
      currentVisualState.lighting.keyElevationDeg + rakingOffsetElDeg,
      sharedUniforms.uKeyDir.value,
      sharedUniforms.uRimDir.value
    );
    layoutInstance?.setLightDir?.(sharedUniforms.uKeyDir.value);
    markDirty();
  }

  function resize(w = null, h = null) {
    const canvasRect = refreshCanvasRect();
    const hostRect = (!canvasRect.width || !canvasRect.height) ? canvas.parentElement?.getBoundingClientRect?.() : null;
    const measuredW = Math.round(canvasRect?.width || hostRect?.width || canvas.clientWidth || canvas.width);
    const measuredH = Math.round(canvasRect?.height || hostRect?.height || canvas.clientHeight || canvas.height);
    const nextW = w ?? measuredW;
    const nextH = h ?? measuredH;
    if (!nextW || !nextH) return;
    if (w !== null || h !== null) {
      cachedCanvasRect = {
        left: canvasRect.left,
        top: canvasRect.top,
        right: canvasRect.left + nextW,
        bottom: canvasRect.top + nextH,
        width: nextW,
        height: nextH,
      };
    }
    invalidateLandscapeChromeCache();
    const didResize = bloomPipeline.resize(nextW, nextH, quality);
    const st = bloomPipeline.getStatus();
    if (holoDustMat?.uniforms?.uPixelRatio) {
      holoDustMat.uniforms.uPixelRatio.value = st.pixelRatio || 1;
    }
    updateCameras(st.width, st.height);
    markDirty();
    // Immediately repaint after canvas buffer resize so WebGL never flashes a black frame
    if (didResize && !disposed && !contextLost) {
      bloomPipeline.render();
      dirty = false;
    }
  }

  // 15. Accurate Pointer Picking (`pickAtClientPoint`)
  const raycaster = new THREE.Raycaster();
  const sheetPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const hitPt = new THREE.Vector3();

  function clientToSheetPoint(clientX, clientY) {
    const rect = getCachedCanvasRect();
    if (!rect.width || !rect.height) return null;
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;
    activeCamera.updateMatrixWorld();
    raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), activeCamera);
    if (!raycaster.ray.intersectPlane(sheetPlane, hitPt)) return null;
    const [u, v] = metersToUv(hitPt.x, hitPt.y);
    return { xM: hitPt.x, yM: hitPt.y, u, v };
  }

  /**
   * Squared distance from point (px, py) to segment (ax, ay)-(bx, by), plus closest point.
   */
  function pointToSegmentDistSq(px, py, ax, ay, bx, by) {
    const abx = bx - ax;
    const aby = by - ay;
    const lenSq = abx * abx + aby * aby;
    let t = 0;
    if (lenSq > 1e-12) {
      t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / lenSq));
    }
    const cx = ax + abx * t;
    const cy = ay + aby * t;
    const dx = px - cx;
    const dy = py - cy;
    return { distSq: dx * dx + dy * dy, cx, cy };
  }

  function pickAtClientPoint(clientX, clientY) {
    // In stage aperture zoom mode, reject pointers outside the locked circular aperture border
    if (layoutMode === "stage" && cameraBlend <= 0.05 && zenithZoom > 1.002) {
      const bounds = getPosterScreenBounds();
      if (
        bounds &&
        bounds.discRadiusPx > 0 &&
        Math.hypot(clientX - bounds.discCenterX, clientY - bounds.discCenterY) > bounds.discRadiusPx + 2
      ) {
        return null;
      }
    }

    const pt = clientToSheetPoint(clientX, clientY);
    if (!pt) return null;
    const { xM, yM, u, v } = pt;

    // Outside sky disc -> nothing selectable
    if (u * u + v * v > 1.04) return null;

    // Priority 1: Visible Moon, bright planets, Gold Birth Medallions & Cyan Transit Rings (closest wins!)
    const planetHit = planetsSuppressed ? null : planetLayer.pick(xM, yM);
    const demoHit = skyDemoLayer.pick?.(xM, yM) || null;
    if (planetHit && demoHit) {
      const pDist = Math.hypot(xM - planetHit.xM, yM - planetHit.yM);
      const dDist = Number.isFinite(demoHit.distM) ? demoHit.distM : Math.hypot(xM - demoHit.xM, yM - demoHit.yM);
      // Prefer direct gold birth diamond hit when closer or within 2.5mm of click center
      if (demoHit.type === "natal_anchor" && dDist <= pDist + 0.0025) return demoHit;
      return pDist <= dDist ? planetHit : demoHit;
    }
    if (planetHit) return planetHit;
    if (demoHit) {
      if (demoHit.type === "transit_point") {
        const entId = ENTITY_SLOTS.PLANET_IDS[demoHit.bodyName];
        if (entId != null) {
          return {
            entityIndex: entId,
            type: demoHit.bodyName === "Moon" ? "moon" : "planet",
            id: demoHit.bodyName,
            name: demoHit.bodyName,
            xM: demoHit.xM,
            yM: demoHit.yM,
          };
        }
      }
      return demoHit;
    }

    // Priority 2: Placed sky labels via Track 3 `layoutInstance.pick` (ORION, TAURUS,
    // PUPPIS, ZENITH, POLE STAR, MILKY WAY, ECLIPTIC, EQUATOR, non-art constellations)
    if (layoutInstance && typeof layoutInstance.pick === "function") {
      const layoutHit = layoutInstance.pick(xM, yM, latestSkyState);
      if (layoutHit) return layoutHit;
    }

    // Priority 3: Constellation Engravings (ABOVE Great Circle bands so constellations near
    // Ecliptic/Meridian like Taurus, Aries, Pisces, Cetus NEVER get stolen by railroad strokes!
    // Focused targets take precedence within their engraving footprint so re-clicking collapses cleanly.)
    const conHit = artVeilCur > 0.02
      ? constellationLayer.pick(
          xM,
          yM,
          sharedUniforms.uSkyMatrix.value,
          0.018,
          focus.isActive() ? focus.selected : null
        )
      : null;
    if (conHit) {
      const info = constellationByEntity.get(conHit.entityIndex) || null;
      return {
        entityIndex: conHit.entityIndex,
        type: "constellation",
        id: info?.iauCode || info?.abbr || info?.id || `con_${conHit.entityIndex}`,
        name: info?.name || info?.label || `Constellation #${conHit.entityIndex}`,
        detail: info,
        xM: conHit.xM,
        yM: conHit.yM,
        u: conHit.u,
        v: conHit.v,
      };
    }

    // Priority 3b: Bright visible star -> owning constellation fallback (14 mm; skipped when stars are veiled off!)
    if (starVeilCur > 0.05 && catalogs?.stars && catalogs.stars.count > 0) {
      const st = catalogs.stars;
      const e = sharedUniforms.uSkyMatrix.value.elements;
      let bestCon = -1;
      let bestD2 = 0.014 * 0.014;
      let bestXY = null;
      for (let i = 0; i < st.count; i++) {
        const cIdx = st.conEntityIdx?.[i];
        if (!cIdx || st.mags[i] > 5.0) continue;
        const i3 = i * 3;
        const sx = st.positions[i3], sy = st.positions[i3 + 1], sz = st.positions[i3 + 2];
        const ez = e[2] * sx + e[5] * sy + e[8] * sz;
        if (ez <= 0.0) continue;
        const ex = e[0] * sx + e[3] * sy + e[6] * sz;
        const ey = e[1] * sx + e[4] * sy + e[7] * sz;
        const inv = 1.0 / (1.0 + ez);
        const su = -ex * inv;
        const sv = ey * inv;
        if (su * su + sv * sv > SHEET.starClipR * SHEET.starClipR) continue;
        const [px, py] = uvToMeters(su, sv);
        const d2 = (xM - px) * (xM - px) + (yM - py) * (yM - py);
        if (d2 < bestD2) {
          bestD2 = d2;
          bestCon = cIdx;
          bestXY = [px, py, su, sv];
        }
      }
      if (bestCon > 0) {
        const info = constellationByEntity.get(bestCon) || null;
        return {
          entityIndex: bestCon,
          type: "constellation",
          id: info?.iauCode || info?.abbr || `con_${bestCon}`,
          name: info?.name || info?.label || `Constellation #${bestCon}`,
          detail: info,
          xM: bestXY[0],
          yM: bestXY[1],
          u: bestXY[2],
          v: bestXY[3],
        };
      }
    }

    // Priority 4: Great Circle railroad bands (`centerlinesM`) via true point-to-segment distance
    if (latestRailroadBands) {
      const bandChecks = [
        ["ecliptic", ENTITY_SLOTS.ECLIPTIC, "Ecliptic"],
        ["celestial_equator", ENTITY_SLOTS.EQUATOR, "Celestial Equator"],
        ["local_meridian", ENTITY_SLOTS.MERIDIAN, "Local Meridian"],
      ];
      let bestBand = null;
      let bestBandDistSq = 0.0042 * 0.0042;
      for (const [key, entIdx, label] of bandChecks) {
        if (key === "ecliptic" ? eclipticVeilCur <= 0.05 : gcVeilCur <= 0.05) continue;
        const band = latestRailroadBands[key];
        const rawPolys =
          band?.centerlinesM ||
          band?.segments ||
          band?.polylines ||
          (band?.points ? [band.points] : []);
        const polys =
          Array.isArray(rawPolys) &&
          rawPolys.length > 0 &&
          Array.isArray(rawPolys[0]) &&
          typeof rawPolys[0][0] === "number"
            ? [rawPolys]
            : rawPolys;

        for (const poly of polys) {
          if (!Array.isArray(poly) || poly.length < 2) continue;
          for (let i = 0; i < poly.length - 1; i++) {
            const p0 = poly[i];
            const p1 = poly[i + 1];
            const ax = p0.xM ?? p0.x ?? (Array.isArray(p0) ? p0[0] : null);
            const ay = p0.yM ?? p0.y ?? (Array.isArray(p0) ? p0[1] : null);
            const bx = p1.xM ?? p1.x ?? (Array.isArray(p1) ? p1[0] : null);
            const by = p1.yM ?? p1.y ?? (Array.isArray(p1) ? p1[1] : null);
            if (ax == null || ay == null || bx == null || by == null) continue;
            const seg = pointToSegmentDistSq(xM, yM, ax, ay, bx, by);
            if (seg.distSq < bestBandDistSq) {
              bestBandDistSq = seg.distSq;
              bestBand = {
                entityIndex: entIdx,
                type: "great_circle",
                id: key,
                name: label,
                detail: { band: key, distanceM: Math.sqrt(seg.distSq) },
                xM: seg.cx,
                yM: seg.cy,
                u,
                v,
              };
            }
          }
        }
      }
      if (bestBand) return bestBand;
    }

    // Priority 5: Milky Way stipple band (skipped when Milky Way is veiled off!)
    if (mwVeilCur > 0.05) {
      const mwHit = milkyWayLayer.pick(xM, yM, sharedUniforms.uSkyMatrix.value);
      if (mwHit) return mwHit;
    }

    // Priority 6: Exact IAU Spherical Boundary containment fallback (Law 1 & Law 3)
    // Tapping anywhere inside any constellation region (even between strokes or in Stars
    // veil mode, whether idle or switching from another focused constellation) inverts
    // stereographic (u, v) -> local ENU -> J2000 unit vector via M^T and resolves the true
    // IAU constellation polygon.
    const r2 = u * u + v * v;
    if (r2 <= 0.99 && catalogs?.meta?.boundaries?.length) {
      const denom = 1.0 + r2;
      const enuX = (-2.0 * u) / denom;
      const enuY = (2.0 * v) / denom;
      const enuZ = (1.0 - r2) / denom;
      const e = sharedUniforms.uSkyMatrix.value.elements;
      // uSkyMatrix is column-major orthogonal: v_J2000 = M^T · enu
      const jx = e[0] * enuX + e[1] * enuY + e[2] * enuZ;
      const jy = e[3] * enuX + e[4] * enuY + e[5] * enuZ;
      const jz = e[6] * enuX + e[7] * enuY + e[8] * enuZ;
      const iauHit = findIauConstellationForJ2000Vec([jx, jy, jz], catalogs);
      if (iauHit && Number.isInteger(iauHit.entityIndex)) {
        const info = constellationByEntity.get(iauHit.entityIndex) || iauHit;
        return {
          entityIndex: iauHit.entityIndex,
          type: "constellation",
          id: info?.iauCode || info?.abbr || `con_${iauHit.entityIndex}`,
          name: info?.name || info?.label || `Constellation #${iauHit.entityIndex}`,
          detail: info,
          xM,
          yM,
          u,
          v,
        };
      }
    }

    return null;
  }

  // 16. Render Loop & Metrics
  let rafId = null;
  let inTickLoop = false;
  let lastFrameAt = 0;
  let lastRenderAtMs = 0;
  let lastCbAtMs = 0;
  let lastTickMode = "active";
  let smoothFrameMs = 16.67;
  let drawCalls = 0;
  let triangles = 0;
  let disposed = false;
  let renderedFrames = 0;
  let skippedFrames = 0;
  let maxFps = 60;
  let idleFps = 15;
  let focusWasSettling = false;
  let horizonPullWasSettling = false;
  let dynamicFrameRenderPending = false;
  let presetRenderPending = false;
  let selectionRenderPending = false;

  let occludedDirtyReleaseAt = 0;
  let lastOccludedPointerAt = 0;
  const handleOccludedMobilePointer = () => {
    lastOccludedPointerAt = typeof performance !== "undefined" ? performance.now() : Date.now();
  };
  if (typeof document !== "undefined") {
    document.addEventListener("pointerdown", handleOccludedMobilePointer, { passive: true, capture: true });
  }

  function markDirty() {
    dirty = true;
    // Debounce deferred occluded mini-map repaints so rapid sheet taps never collide with a mid-tap WebGL draw
    occludedDirtyReleaseAt = 0;
  }

  function setFramePacing(opts = {}) {
    if (Number.isFinite(opts.maxFps) && opts.maxFps >= 10 && opts.maxFps <= 120) {
      maxFps = Math.round(opts.maxFps);
    }
    if (Number.isFinite(opts.idleFps) && opts.idleFps >= 0 && opts.idleFps <= 60) {
      idleFps = Math.round(opts.idleFps);
    }
  }

  function isSceneTransitioning({ includeAmbientDemos = true } = {}) {
    if (presetTransitionT < 1.0) return true;
    if (Math.abs(cameraBlend - cameraBlendTarget) > 0.0005) return true;
    if (Math.abs(stageShiftY - stageShiftYTarget) > 0.0001) return true;
    if (
      Math.abs(artVeilCur - artVeilTarget) > 1e-3 ||
      Math.abs(bndVeilCur - bndVeilTarget) > 1e-3 ||
      Math.abs(gridVeilCur - gridVeilTarget) > 1e-3 ||
      Math.abs(starVeilCur - starVeilTarget) > 1e-3 ||
      Math.abs(mwVeilCur - mwVeilTarget) > 1e-3 ||
      Math.abs(eclipticVeilCur - eclipticVeilTarget) > 1e-3 ||
      Math.abs(gcVeilCur - gcVeilTarget) > 1e-3 ||
      Math.abs(demoDimCur - demoDimTarget) > 1e-3
    ) return true;
    const targetActive = focus.isActive() ? 1.0 : 0.0;
    if (Math.abs(targetActive - focusActiveBlend) > 1e-4) return true;
    if (focusWasSettling || horizonPullWasSettling || mobileSheetFocusSettling) return true;
    if (includeAmbientDemos && skyDemoLayer.isAnimating?.()) return true;
    if (planetLayer.isAnimating?.()) return true;
    if (layoutInstance?.isAnimating?.()) return true;
    return false;
  }

  let cachedAccountDrawerEl = null;
  let cachedEsotericVeilEls = null;
  let cachedEngineWinW = typeof window !== "undefined" ? window.innerWidth : 1024;
  let cachedEngineWinH = typeof window !== "undefined" ? window.innerHeight : 768;
  if (typeof window !== "undefined") {
    const syncEngineWinSize = () => {
      cachedEngineWinW = window.innerWidth;
      cachedEngineWinH = window.innerHeight;
    };
    window.addEventListener("resize", syncEngineWinSize, { passive: true });
    window.addEventListener("orientationchange", syncEngineWinSize, { passive: true });
  }
  function isSkyOccludedForIdle() {
    if (typeof document === "undefined") return false;
    const bodyCl = document.body?.classList;
    const isLandscapeCompact = cachedEngineWinH <= 500 && cachedEngineWinW > cachedEngineWinH;
    const isSheetInMotion = Boolean(
      bodyCl?.contains("is-mobile-sheet-dragging") ||
      bodyCl?.contains("is-mobile-sheet-animating")
    );
    if (
      bodyCl?.contains("is-wheel-view") ||
      (bodyCl?.contains("is-mobile-sheet-full") && !isLandscapeCompact && !isSheetInMotion) ||
      bodyCl?.contains("is-print-studio") ||
      bodyCl?.contains("is-sky-sight") ||
      bodyCl?.contains("is-onboarding-modal-open")
    ) {
      return true;
    }
    if (!cachedAccountDrawerEl || !cachedAccountDrawerEl.isConnected) {
      cachedAccountDrawerEl = document.getElementById("heavens-account-drawer");
    }
    if (cachedAccountDrawerEl && !cachedAccountDrawerEl.hidden) {
      return true;
    }
    if (!cachedEsotericVeilEls || (cachedEsotericVeilEls.length > 0 && !cachedEsotericVeilEls[0].isConnected)) {
      cachedEsotericVeilEls = Array.from(document.querySelectorAll(".heavens-esoteric-veil"));
    }
    for (let i = 0; i < cachedEsotericVeilEls.length; i += 1) {
      if (!cachedEsotericVeilEls[i].hidden) return true;
    }
    return false;
  }

  function isSkyVisibleAboveMobileSheet() {
    if (layoutMode !== "stage" || wheelViewPaperOnly || cleanPrintActive) return false;
    if ((mobileSheetDynamicBounds?.dissolveT ?? 0) >= 0.985) return false;
    if (typeof document === "undefined") return true;
    const bodyCl = document.body?.classList;
    if (
      bodyCl?.contains("is-wheel-view") ||
      bodyCl?.contains("is-print-studio") ||
      bodyCl?.contains("is-sky-sight") ||
      bodyCl?.contains("is-onboarding-modal-open")
    ) {
      return false;
    }
    if (!cachedAccountDrawerEl || !cachedAccountDrawerEl.isConnected) {
      cachedAccountDrawerEl = document.getElementById("heavens-account-drawer");
    }
    if (cachedAccountDrawerEl && !cachedAccountDrawerEl.hidden) {
      return false;
    }
    if (!cachedEsotericVeilEls || (cachedEsotericVeilEls.length > 0 && !cachedEsotericVeilEls[0].isConnected)) {
      cachedEsotericVeilEls = Array.from(document.querySelectorAll(".heavens-esoteric-veil"));
    }
    for (let i = 0; i < cachedEsotericVeilEls.length; i += 1) {
      if (!cachedEsotericVeilEls[i].hidden) return false;
    }
    return true;
  }

  function isVeilOrDimSettling() {
    const targetActive = focus.isActive() ? 1.0 : 0.0;
    return (
      Math.abs(artVeilCur - artVeilTarget) > 1e-3 ||
      Math.abs(bndVeilCur - bndVeilTarget) > 1e-3 ||
      Math.abs(gridVeilCur - gridVeilTarget) > 1e-3 ||
      Math.abs(starVeilCur - starVeilTarget) > 1e-3 ||
      Math.abs(mwVeilCur - mwVeilTarget) > 1e-3 ||
      Math.abs(eclipticVeilCur - eclipticVeilTarget) > 1e-3 ||
      Math.abs(gcVeilCur - gcVeilTarget) > 1e-3 ||
      Math.abs(demoDimCur - demoDimTarget) > 1e-3 ||
      Math.abs(targetActive - focusActiveBlend) > 1e-4
    );
  }

  function hasAmbientVisualMotion() {
    if (wheelViewPaperOnly) return false;
    // On mobile/iOS, stop rendering entirely when paused and idle (0% GPU burn, zero thermal drift).
    if (isMobileOrNative) return false;
    if ((sharedUniforms.uHoloMode?.value ?? 0) > 0.01) return true;
    if (holoDustPoints?.visible && (currentVisualState?.holo?.dustOpacity ?? 0) > 0.01) return true;
    if (skyDemoLayer.hasAmbientPulse?.()) return true;
    return false;
  }

  function stepAnimations(dtSec) {
    const dt = Math.min(0.1, Math.max(0.0, dtSec));
    sharedUniforms.uTime.value += dt;

    // Smooth preset transition
    if (presetTransitionT < 1.0) {
      presetTransitionT = Math.min(1.0, presetTransitionT + dt / PRESET_TRANSITION_SEC);
      const k = easeInOutCubic(presetTransitionT);
      currentVisualState = lerpPresetState(fromVisualState, toVisualState, k);
      applyCurrentVisualState();
    }

    // Smooth camera transition (Zenith <-> 3/4 Macro)
    if (Math.abs(cameraBlend - cameraBlendTarget) > 0.0005) {
      const dir = cameraBlendTarget > cameraBlend ? 1 : -1;
      cameraBlend = Math.max(0, Math.min(1, cameraBlend + (dir * dt) / CAMERA_TRANSITION_SEC));
      const st = bloomPipeline.getStatus();
      updateCameras(st.width, st.height);
    }

    // Smooth vertical stage framing glide (e.g., mobile bottom target cue / dossier camera breath)
    if (Math.abs(stageShiftY - stageShiftYTarget) > 0.0001) {
      const shiftAlpha = 1.0 - Math.exp(-8.5 * Math.max(0.001, dt));
      stageShiftY += (stageShiftYTarget - stageShiftY) * shiftAlpha;
      if (Math.abs(stageShiftY - stageShiftYTarget) <= 0.0001) {
        stageShiftY = stageShiftYTarget;
      }
      const st = bloomPipeline.getStatus();
      updateCameras(st.width, st.height);
    }

    // Smooth pushed-in mobile sheet target-framing pan damping
    {
      const wantTarget = mobileSheetFocusActive && (mobileSheetDynamicBounds?.immersionT ?? 0) > 0.02;
      const goalX = wantTarget ? mobileSheetFocusTargetX : 0.0;
      const goalY = wantTarget ? mobileSheetFocusTargetY : 0.0;
      const remBefore = Math.hypot(goalX - mobileSheetFocusCurX, goalY - mobileSheetFocusCurY);
      if (remBefore > 0.0004) {
        const focusPanAlpha = 1.0 - Math.exp(-9.5 * Math.max(0.001, dt));
        mobileSheetFocusCurX += (goalX - mobileSheetFocusCurX) * focusPanAlpha;
        mobileSheetFocusCurY += (goalY - mobileSheetFocusCurY) * focusPanAlpha;
        const remAfter = Math.hypot(goalX - mobileSheetFocusCurX, goalY - mobileSheetFocusCurY);
        if (remAfter <= 0.0004) {
          mobileSheetFocusCurX = goalX;
          mobileSheetFocusCurY = goalY;
          mobileSheetFocusSettling = false;
        } else {
          mobileSheetFocusSettling = true;
        }
        const st = bloomPipeline.getStatus();
        updateCameras(st.width, st.height);
      } else {
        if (mobileSheetFocusCurX !== goalX || mobileSheetFocusCurY !== goalY) {
          mobileSheetFocusCurX = goalX;
          mobileSheetFocusCurY = goalY;
          const st = bloomPipeline.getStatus();
          updateCameras(st.width, st.height);
        }
        mobileSheetFocusSettling = false;
      }
    }

    // Smooth Sky Veil & Interactive Sky Demo Background Dim damping
    if (
      Math.abs(artVeilCur - artVeilTarget) > 1e-3 ||
      Math.abs(bndVeilCur - bndVeilTarget) > 1e-3 ||
      Math.abs(gridVeilCur - gridVeilTarget) > 1e-3 ||
      Math.abs(starVeilCur - starVeilTarget) > 1e-3 ||
      Math.abs(mwVeilCur - mwVeilTarget) > 1e-3 ||
      Math.abs(eclipticVeilCur - eclipticVeilTarget) > 1e-3 ||
      Math.abs(gcVeilCur - gcVeilTarget) > 1e-3 ||
      Math.abs(demoDimCur - demoDimTarget) > 1e-3
    ) {
      const veilAlpha = 1.0 - Math.exp(-9.0 * Math.max(0.001, dt));
      artVeilCur += (artVeilTarget - artVeilCur) * veilAlpha;
      bndVeilCur += (bndVeilTarget - bndVeilCur) * veilAlpha;
      gridVeilCur += (gridVeilTarget - gridVeilCur) * veilAlpha;
      starVeilCur += (starVeilTarget - starVeilCur) * veilAlpha;
      mwVeilCur += (mwVeilTarget - mwVeilCur) * veilAlpha;
      eclipticVeilCur += (eclipticVeilTarget - eclipticVeilCur) * veilAlpha;
      gcVeilCur += (gcVeilTarget - gcVeilCur) * veilAlpha;
      demoDimCur += (demoDimTarget - demoDimCur) * veilAlpha;
      if (Math.abs(artVeilCur - artVeilTarget) <= 1e-3) artVeilCur = artVeilTarget;
      if (Math.abs(bndVeilCur - bndVeilTarget) <= 1e-3) bndVeilCur = bndVeilTarget;
      if (Math.abs(gridVeilCur - gridVeilTarget) <= 1e-3) gridVeilCur = gridVeilTarget;
      if (Math.abs(starVeilCur - starVeilTarget) <= 1e-3) starVeilCur = starVeilTarget;
      if (Math.abs(mwVeilCur - mwVeilTarget) <= 1e-3) mwVeilCur = mwVeilTarget;
      if (Math.abs(eclipticVeilCur - eclipticVeilTarget) <= 1e-3) eclipticVeilCur = eclipticVeilTarget;
      if (Math.abs(gcVeilCur - gcVeilTarget) <= 1e-3) gcVeilCur = gcVeilTarget;
      if (Math.abs(demoDimCur - demoDimTarget) <= 1e-3) demoDimCur = demoDimTarget;
      applyVeilMultipliers();
    }

    // Smooth planet retrograde shader transitions, 3D sky demo overlays & subtle damped label motion
    planetLayer.stepAnimations?.(dt);
    skyDemoLayer.update(sharedUniforms.uSkyMatrix.value, dt, getSkyDemoResolverCtx());
    layoutInstance?.stepAnimations?.(dt);

    // Horizon-Circle Directional Pull Shader (2 simultaneous slots for below-horizon OR locked-collar offscreen targets,
    // works accurately under any compassBearingDeg rotation!)
    {
      const candidates = [];
      const pushUniquePullCandidate = (cand) => {
        if (!cand || candidates.length >= 2) return;
        const rv = cand.vec;
        if (!rv || rv.length < 3) return;
        const vx = toFiniteNumberOrNull(rv[0]);
        const vy = toFiniteNumberOrNull(rv[1]);
        const vz = toFiniteNumberOrNull(rv[2]);
        if (vx === null || vy === null || vz === null) return;
        const len = Math.hypot(vx, vy, vz);
        if (!Number.isFinite(len) || len <= 1e-6) return;
        const ux = vx / len;
        const uy = vy / len;
        const uz = vz / len;
        const normLabel = typeof cand.label === "string" ? cand.label.trim().toLowerCase() : "";
        for (let j = 0; j < candidates.length; j++) {
          const prev = candidates[j];
          if (normLabel && prev._normLabel && normLabel === prev._normLabel) {
            return;
          }
          const dot = prev._ux * ux + prev._uy * uy + prev._uz * uz;
          if (dot > 0.996) {
            return;
          }
        }
        candidates.push({
          ...cand,
          vec: [ux, uy, uz],
          _ux: ux,
          _uy: uy,
          _uz: uz,
          _normLabel: normLabel,
        });
      };

      if (!cleanPrintActive) {
        if (explicitHorizonPull?.vec) {
          pushUniquePullCandidate(explicitHorizonPull);
        }
        const demoTargets = skyDemoLayer.getHorizonPullTargets?.();
        if (Array.isArray(demoTargets) && demoTargets.length > 0) {
          for (let i = 0; i < demoTargets.length && candidates.length < 2; i++) {
            const dtItem = demoTargets[i];
            if (dtItem?.active && Array.isArray(dtItem.vec) && dtItem.vec.length >= 3) {
              pushUniquePullCandidate(dtItem);
            }
          }
        } else if (candidates.length === 0) {
          const demoPull = skyDemoLayer.getHorizonPullTarget?.();
          if (demoPull?.active && Array.isArray(demoPull.vec)) {
            pushUniquePullCandidate(demoPull);
          }
        }
        if (candidates.length === 0 && focus.isActive()) {
          // Check up to 2 focused entities (planets 100..109 prioritized over constellations 1..88)
          const focusIds = Array.from(focus.selected).sort((a, b) => {
            const aP = a >= 100 && a <= 109 ? 0 : 1;
            const bP = b >= 100 && b <= 109 ? 0 : 1;
            return aP - bP;
          });
          const planetsList = latestDemoPlanets || latestSkyState?.planets || [];
          for (let i = 0; i < focusIds.length && candidates.length < 2; i++) {
            const idx = focusIds[i];
            if (idx >= 100 && idx <= 109 && Array.isArray(planetsList)) {
              const pl = planetsList.find((p) => Number(p.entityIndex) === idx);
              if (pl && Array.isArray(pl.j2000Vec)) {
                pushUniquePullCandidate({
                  vec: pl.j2000Vec,
                  tone: pl.isRetrograde ? "retrograde" : (candidates.length === 0 ? "gold" : "cyan"),
                  label: pl.name,
                });
              }
            } else if (idx >= 1 && idx <= 88) {
              const cv = catalogs?.constellationByEntity?.get?.(idx)?.centroidJ2000
                || constellationLayer.getEntityJ2000Centroid?.(idx);
              if (cv) {
                const cMeta = catalogs?.constellationByEntity?.get?.(idx);
                pushUniquePullCandidate({ vec: cv, tone: "gold", label: cMeta?.name || "" });
              }
            }
          }
        }
      }

      const pullPal = HORIZON_PULL_PALETTES[targetPresetId] || HORIZON_PULL_PALETTES.ASA_SMITH_1850;
      const e = sharedUniforms.uSkyMatrix.value.elements;
      const activePullBearing = layoutMode === "stage" ? compassBearingDeg : null;
      const bearRadPull = activePullBearing !== null ? (activePullBearing * Math.PI) / 180.0 : 0.0;
      const uPx = activePullBearing !== null ? -Math.sin(bearRadPull) : 0.0;
      const uPy = activePullBearing !== null ? Math.cos(bearRadPull) : 1.0;
      const rPx = uPy;
      const rPy = -uPx;
      const allowOffscreenPull = lastStageZoomLocked || layoutMode !== "stage";

      let anyPullSettling = false;
      for (let sIdx = 0; sIdx < horizonPullSlots.length; sIdx++) {
        const slot = horizonPullSlots[sIdx];
        const candidate = candidates[sIdx] || null;
        let targetStrength = 0.0;
        let targetAngle = slot.angleCur;
        let targetSpan = 0.46;
        let nextTone = slot.tone;
        let nextIsBelow = false;

        if (candidate?.vec && candidate.vec.length >= 3) {
          const ex = candidate.vec[0], ey = candidate.vec[1], ez = candidate.vec[2];
          const enuX = e[0] * ex + e[3] * ey + e[6] * ez;
          const enuY = e[1] * ex + e[4] * ey + e[7] * ez;
          const enuZ = e[2] * ex + e[5] * ey + e[8] * ez;

          const belowT = Math.max(0.0, Math.min(1.0, (0.012 - enuZ) / (0.012 - -0.040)));
          const belowStrength = belowT * belowT * (3.0 - 2.0 * belowT);
          const horizLen = Math.hypot(enuX, enuY);
          const belowAngle = horizLen > 1e-4 ? Math.atan2(enuY, -enuX) : slot.angleCur;

          let offscreenStrength = 0.0;
          let offscreenAngle = slot.angleCur;
          if (allowOffscreenPull && enuZ >= -0.01 && cameraMode === "zenith" && zenithZoom > 1.02) {
            const inv = 1.0 / (1.0 + Math.max(0.0, enuZ));
            const [txM, tyM] = uvToMeters(-enuX * inv, enuY * inv);
            const camCx = orthoCam.position.x;
            const camCy = orthoCam.position.y;
            const visHalfW = Math.max(1e-5, Math.abs(orthoCam.right));
            const visHalfH = Math.max(1e-5, Math.abs(orthoCam.top));
            const dxCam = txM - camCx;
            const dyCam = tyM - camCy;
            const nx = (dxCam * rPx + dyCam * rPy) / visHalfW;
            const ny = (dxCam * uPx + dyCam * uPy) / visHalfH;
            let edgeMetric = Math.max(Math.abs(nx), Math.abs(ny));
            if (layoutMode === "stage") {
              const dxAp = txM - lastApertureWorldX;
              const dyAp = tyM - lastApertureWorldY;
              const apertureR = SHEET.discRM / Math.max(0.5, zenithZoom);
              edgeMetric = Math.max(edgeMetric, Math.hypot(dxAp, dyAp) / Math.max(1e-5, apertureR));
              offscreenAngle = Math.atan2(dyAp, dxAp);
            } else {
              const dx = txM - camCx;
              const dy = tyM - camCy;
              const len = Math.hypot(dx, dy) || 1e-6;
              const ux = dx / len, uy = dy / len;
              const ocx = camCx - SHEET.discCxM;
              const ocy = camCy - SHEET.discCyM;
              const R = SHEET.discRM;
              const oc2 = ocx * ocx + ocy * ocy;
              offscreenAngle = Math.atan2(dy, dx);
              if (oc2 < R * R * 0.96) {
                const b = ocx * ux + ocy * uy;
                const disc = b * b - (oc2 - R * R);
                if (disc > 0) {
                  const tHit = -b + Math.sqrt(disc);
                  offscreenAngle = Math.atan2(ocy + tHit * uy, ocx + tHit * ux);
                }
              }
            }
            const ot = Math.max(0.0, Math.min(1.0, (edgeMetric - 0.92) / (1.08 - 0.92)));
            offscreenStrength = ot * ot * (3.0 - 2.0 * ot);
            targetSpan = 0.36;
          }

          const useBelow = belowStrength >= offscreenStrength;
          targetStrength = Math.max(belowStrength, offscreenStrength);
          targetAngle = useBelow ? belowAngle : offscreenAngle;
          nextTone = candidate.tone || (sIdx === 0 ? "gold" : "cyan");
          nextIsBelow = useBelow && belowStrength > 0.01;
          slot.label = candidate.label || "";
          slot.isBelow = nextIsBelow;
        }

        let pullAngDelta = 0.0;
        if (slot.strengthCur < 0.01 && targetStrength > 0.01) {
          slot.angleCur = targetAngle;
        } else if (targetStrength > 0.005) {
          let dAng = targetAngle - slot.angleCur;
          while (dAng > Math.PI) dAng -= Math.PI * 2;
          while (dAng <= -Math.PI) dAng += Math.PI * 2;
          pullAngDelta = Math.abs(dAng);
          slot.angleCur += dAng * (1.0 - Math.exp(-10.0 * Math.max(0.001, dt)));
        }
        slot.strengthCur += (targetStrength - slot.strengthCur) * (1.0 - Math.exp(-8.5 * Math.max(0.001, dt)));
        if (slot.strengthCur < 0.002 && targetStrength === 0) {
          slot.strengthCur = 0.0;
          slot.label = "";
          slot.isBelow = false;
        }
        if (Math.abs(targetStrength - slot.strengthCur) > 0.0025 || pullAngDelta > 0.003) {
          anyPullSettling = true;
        }

        if (nextTone !== slot.tone) {
          slot.tone = nextTone;
          const toneRgb = resolveHorizonPullRgb(pullPal, slot.tone);
          slot.mat.uniforms.uPullColor.value.setRGB(toneRgb[0], toneRgb[1], toneRgb[2], THREE.LinearSRGBColorSpace);
        }

        slot.mat.uniforms.uPullAngle.value = slot.angleCur;
        slot.mat.uniforms.uPullStrength.value = slot.strengthCur;
        slot.mat.uniforms.uPullSpanRad.value = targetSpan;
        slot.mesh.visible = !cleanPrintActive && !storePreviewCleanOverlays && slot.strengthCur > 0.002;
      }

      const primarySlot = horizonPullSlots[0];
      horizonPullWasSettling = anyPullSettling;
      currentHorizonPullState = {
        active: primarySlot.mesh.visible,
        strength: Number(primarySlot.strengthCur.toFixed(3)),
        angleRad: Number(primarySlot.angleCur.toFixed(4)),
        tone: primarySlot.tone,
      };
    }

    // Smooth multi-target GPU focus damping & upload
    const targetActive = focus.isActive() ? 1.0 : 0.0;
    const focusAlpha = 1.0 - Math.exp(-11.5 * Math.max(0.001, dt));
    if (Math.abs(targetActive - focusActiveBlend) > 1e-4) {
      focusActiveBlend += (targetActive - focusActiveBlend) * focusAlpha;
      if (Math.abs(targetActive - focusActiveBlend) < 1e-4) {
        focusActiveBlend = targetActive;
      }
      sharedUniforms.uFocusActive.value = cleanPrintActive ? 0.0 : focusActiveBlend;
    }

    focusWasSettling = Boolean(focus.step(dt > 0 ? dt : 1 / 60));
    if (focusWasSettling) {
      uploadFocusWeights(focusTexObj, focus.weights);
    }
  }

  let contextLost = false;
  let wasRunningBeforeContextLoss = false;
  let wasRunningBeforeHidden = false;

  function setWheelViewPaperOnly(active) {
    const next = Boolean(active);
    if (next === wheelViewPaperOnly) return;
    wheelViewPaperOnly = next;
    const st = bloomPipeline.getStatus();
    updateCameras(st.width, st.height);
    renderOnce(0);
  }

  function renderOnce(dtSec = 0, nowOverrideMs = null) {
    if (disposed || contextLost) return;
    dirty = false;
    dynamicFrameRenderPending = false;
    presetRenderPending = false;
    selectionRenderPending = false;
    const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
    lastRenderAtMs = typeof nowOverrideMs === "number" ? nowOverrideMs : t0;
    stepAnimations(dtSec);

    // Standalone Wheel View renders pure textured cotton-rag paper substrate (hiding ALL sky/horizon/layout children atomically!)
    let savedSkyVis = null;
    if (wheelViewPaperOnly) {
      savedSkyVis = [];
      for (const child of scene.children) {
        if (child === paperPlate || child === stageBackdropMesh || child === holoDustPoints) continue;
        savedSkyVis.push([child, child.visible]);
        child.visible = false;
      }
    }

    renderer.info.reset();
    bloomPipeline.render();

    if (savedSkyVis) {
      for (const [obj, vis] of savedSkyVis) obj.visible = vis;
    }

    drawCalls = renderer.info.render.calls;
    triangles = renderer.info.render.triangles;
    renderedFrames += 1;
    const frameMs = (typeof performance !== "undefined" ? performance.now() : Date.now()) - t0;
    smoothFrameMs = smoothFrameMs * 0.9 + Math.max(0.1, frameMs) * 0.1;
  }

  let savedOnTick = null;
  function wakeForPlayback() {
    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    lastTickMode = "active";
    lastCbAtMs = 0;
    lastFrameAt = now;
    occludedDirtyReleaseAt = 0;
    lastOccludedPointerAt = 0;
    dirty = true;
    if (rafId === null && !disposed && !contextLost) {
      start();
    }
  }

  function start(onTick = undefined) {
    if (typeof onTick === "function") {
      savedOnTick = onTick;
    } else if (onTick === null) {
      savedOnTick = null;
    }
    if (rafId !== null || disposed || contextLost) return;
    lastFrameAt = typeof performance !== "undefined" ? performance.now() : Date.now();
    lastRenderAtMs = 0;
    lastCbAtMs = 0;
    lastTickMode = "active";
    occludedDirtyReleaseAt = 0;
    const tick = (now) => {
      if (disposed || contextLost) {
        rafId = null;
        return;
      }
      rafId = requestAnimationFrame(tick);
      // Cap ProMotion 120Hz / high-refresh displays cleanly before calling cb()
      // so neither ephemeris CPU work nor WebGL renders waste thermal budget!
      // Interactive gestures/transitions run at maxFps (60fps); ambient playback & focus-demo pulses
      // cap at 30fps on mobile/iOS and stop completely (0 GPU frames/sec) when a full sheet occludes the sky!
      const occludedPre = isSkyOccludedForIdle();
      const skyVisAbovePre = isSkyVisibleAboveMobileSheet();
      const coreTransPre = isSceneTransitioning({ includeAmbientDemos: false });
      const demoAnimPre = (!occludedPre || skyVisAbovePre) && Boolean(skyDemoLayer.isAnimating?.());
      const immediatePendingPre = dirty || dynamicFrameRenderPending || presetRenderPending || selectionRenderPending;
      const idleCbCadenceMs = (lastTickMode === "idle" && !immediatePendingPre && !coreTransPre && !demoAnimPre) ? 150 : 0;
      const paceFps = (isMobileOrNative && !immediatePendingPre && !coreTransPre && (lastTickMode === "ambient" || demoAnimPre))
        ? Math.min(maxFps, 30)
        : maxFps;
      const minActiveMs = Math.max(idleCbCadenceMs, Math.max(14.8, (1000 / paceFps) - 1.8));
      if (!immediatePendingPre && lastCbAtMs > 0 && (now - lastCbAtMs) < minActiveMs) {
        skippedFrames += 1;
        return;
      }
      const dtSec = lastCbAtMs > 0
        ? Math.min(0.1, Math.max(0.001, (now - lastCbAtMs) * 0.001))
        : Math.min(0.1, Math.max(0.001, (now - lastFrameAt) * 0.001));
      lastFrameAt = now;
      lastCbAtMs = now;
      const cb = savedOnTick;
      let tickRes = false;
      inTickLoop = true;
      try {
        tickRes = typeof cb === "function" ? cb(dtSec, now) : false;
      } finally {
        inTickLoop = false;
      }
      lastTickMode = tickRes === "ambient" ? "ambient" : (tickRes ? "active" : "idle");
      const tickWantsActive = Boolean(tickRes);

      const occluded = isSkyOccludedForIdle();
      if (occluded && isMobileOrNative) {
        const skyVisibleAboveSheet = isSkyVisibleAboveMobileSheet();
        const hasInteractiveSkyUpdate =
          dynamicFrameRenderPending ||
          presetRenderPending ||
          selectionRenderPending ||
          (skyVisibleAboveSheet && (
            Boolean(skyDemoLayer.isAnimating?.()) ||
            Boolean(tickRes === true) ||
            focusWasSettling ||
            horizonPullWasSettling ||
            mobileSheetFocusSettling ||
            isVeilOrDimSettling()
          ));
        // Immediate frame-1 render & smooth interactive animations when sky strip above mobile sheet is visible,
        // while keeping settled idle full sheets at 0 GPU frames/sec!
        if (hasInteractiveSkyUpdate) {
          occludedDirtyReleaseAt = 0;
          if (presetTransitionT < 1.0) {
            presetTransitionT = 1.0;
            currentVisualState = toVisualState;
            fromVisualState = toVisualState;
            applyCurrentVisualState();
          }
          const sinceRenderMs = lastRenderAtMs > 0 ? (now - lastRenderAtMs) : 16.67;
          const renderDt = lastRenderAtMs > 0
            ? Math.min(0.1, Math.max(0.001, sinceRenderMs * 0.001))
            : dtSec;
          renderOnce(renderDt, now);
          return;
        }
        // Settled full mobile sheet covers the sky: keep WebGL completely halted (0 frames / 0 GL draws)!
        // Snap slow lerp targets and keep `dirty` armed so frame 1 paints immediately once un-occluded or dragged.
        occludedDirtyReleaseAt = 0;
        if (dirty) {
          if (presetTransitionT < 1.0) {
            presetTransitionT = 1.0;
            currentVisualState = toVisualState;
            fromVisualState = toVisualState;
            applyCurrentVisualState();
          }
          demoDimCur = demoDimTarget;
          focusActiveBlend = focus.isActive() ? 1.0 : 0.0;
          stageShiftY = stageShiftYTarget;
          mobileSheetFocusCurX = (mobileSheetFocusActive && (mobileSheetDynamicBounds?.immersionT ?? 0) > 0.02) ? mobileSheetFocusTargetX : 0.0;
          mobileSheetFocusCurY = (mobileSheetFocusActive && (mobileSheetDynamicBounds?.immersionT ?? 0) > 0.02) ? mobileSheetFocusTargetY : 0.0;
          mobileSheetFocusSettling = false;
          focusWasSettling = false;
          horizonPullWasSettling = false;
        }
        skippedFrames += 1;
        return;
      }
      occludedDirtyReleaseAt = 0;
      const coreTransNow = isSceneTransitioning({ includeAmbientDemos: false });
      const demoAnimNow = !occluded && Boolean(skyDemoLayer.isAnimating?.());
      const active = dirty || coreTransNow || demoAnimNow || (tickWantsActive && !(tickRes === "ambient" && occluded));
      const sinceRenderMs = lastRenderAtMs > 0 ? (now - lastRenderAtMs) : Infinity;

      if (active) {
        renderOnce(lastRenderAtMs > 0 ? Math.min(0.1, Math.max(0.001, sinceRenderMs * 0.001)) : dtSec, now);
        return;
      }

      if (idleFps > 0 && !occluded && hasAmbientVisualMotion()) {
        const minIdleMs = Math.max(30.0, (1000 / idleFps) - 2.0);
        if (sinceRenderMs < minIdleMs) {
          skippedFrames += 1;
          return;
        }
        renderOnce(lastRenderAtMs > 0 ? Math.min(0.1, Math.max(0.001, sinceRenderMs * 0.001)) : dtSec, now);
        return;
      }

      skippedFrames += 1;
    };
    rafId = requestAnimationFrame(tick);
  }

  function stop() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function handleWebGLContextLost(event) {
    if (event && typeof event.preventDefault === "function") {
      event.preventDefault();
    }
    if (disposed) return;
    contextLost = true;
    wasRunningBeforeContextLoss = rafId !== null || wasRunningBeforeHidden;
    stop();
    try {
      onContextLost?.(event);
    } catch (err) {
      console.warn("[Map of the Heavens] onContextLost callback error:", err);
    }
  }

  function handleWebGLContextRestored(event) {
    if (disposed) return;
    contextLost = false;
    try {
      // Mark dynamic textures and scene materials for clean re-upload on the restored context
      focusTexObj.texture.needsUpdate = true;
      uploadFocusWeights(focusTexObj, focus.weights);
      scene.traverse((obj) => {
        const mats = Array.isArray(obj.material) ? obj.material : (obj.material ? [obj.material] : []);
        for (const mat of mats) {
          if (!mat) continue;
          if (mat.map) mat.map.needsUpdate = true;
          if (mat.uniforms) {
            for (const u of Object.values(mat.uniforms)) {
              if (u?.value && u.value.isTexture) {
                u.value.needsUpdate = true;
              }
            }
          }
          mat.needsUpdate = true;
        }
      });

      const st = bloomPipeline.getStatus();
      renderer.setPixelRatio(st.pixelRatio);
      renderer.setSize(st.width, st.height, false);
      bloomPipeline.composer.setPixelRatio(st.pixelRatio);
      bloomPipeline.composer.setSize(st.width, st.height);
      bloomPipeline.bloomPass.setSize(
        Math.max(1, Math.round(st.width * st.pixelRatio * st.bloomScale)),
        Math.max(1, Math.round(st.height * st.pixelRatio * st.bloomScale))
      );

      resize();
      if (latestSkyState) {
        setSkyState(latestSkyState);
      }
      renderOnce(0);
    } catch (err) {
      console.warn("[Map of the Heavens] WebGL context restore recovery warning:", err);
    }

    if (wasRunningBeforeContextLoss && !disposed && (typeof document === "undefined" || !document.hidden)) {
      wasRunningBeforeContextLoss = false;
      start();
    }

    try {
      onContextRestored?.(event);
    } catch (err) {
      console.warn("[Map of the Heavens] onContextRestored callback error:", err);
    }
  }

  function handleVisibilityChange() {
    if (disposed || typeof document === "undefined") return;
    if (document.hidden) {
      if (rafId !== null) {
        wasRunningBeforeHidden = true;
        stop();
      }
    } else if (wasRunningBeforeHidden) {
      wasRunningBeforeHidden = false;
      if (!contextLost) {
        start();
      }
    }
  }

  canvas.addEventListener("webglcontextlost", handleWebGLContextLost, false);
  canvas.addEventListener("webglcontextrestored", handleWebGLContextRestored, false);
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", handleVisibilityChange);
  }

  async function warmShaders() {
    return bloomPipeline.warmShaders(scene, activeCamera);
  }

  function getMetrics() {
    const bs = bloomPipeline.getStatus();
    return {
      fps: smoothFrameMs > 0 ? Math.min(120, Math.round(1000 / Math.max(smoothFrameMs, 8.33))) : 60,
      frameMs: Number(smoothFrameMs.toFixed(2)),
      drawCalls,
      triangles,
      renderedFrames,
      skippedFrames,
      maxFps,
      idleFps,
      pixelRatio: bs.pixelRatio,
      bloomScale: bs.bloomScale,
      hdrEnabled: bs.hdrEnabled,
      msaaSamples: bs.msaaSamples,
      fxaaEnabled: bs.fxaaEnabled,
      shaderWarmMs: bs.shaderWarmMs,
      preset: targetPresetId,
      cameraMode,
      cameraBlend: Number(cameraBlend.toFixed(3)),
      emboss: Number(currentVisualState.emboss.toFixed(2)),
      activeFocusIds: Array.from(focus.selected),
      focusActive: focus.isActive(),
    };
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    applyMobileSheetDissolveOpacity(0);
    stop();
    if (canvasRectObserver) {
      canvasRectObserver.disconnect();
      canvasRectObserver = null;
    }
    if (typeof window !== "undefined") {
      window.removeEventListener("resize", handleViewportRectChange);
      window.removeEventListener("orientationchange", handleViewportRectChange);
      window.visualViewport?.removeEventListener?.("resize", handleViewportRectChange);
    }
    if (typeof document !== "undefined") {
      document.removeEventListener("pointerdown", handleOccludedMobilePointer, { capture: true });
    }
    canvas.removeEventListener("webglcontextlost", handleWebGLContextLost, false);
    canvas.removeEventListener("webglcontextrestored", handleWebGLContextRestored, false);
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    }

    layoutInstance?.dispose?.();
    duneTarotLayer.dispose();
    skyDemoLayer.dispose();
    starLayer.dispose();
    planetLayer.dispose();
    constellationLayer.dispose();
    milkyWayLayer.dispose();

    legendStarsGroup.traverse((obj) => {
      obj.geometry?.dispose();
    });
    if (fallbackFrameMesh) {
      fallbackFrameMesh.geometry.dispose();
    }
    paperPlate.traverse((obj) => {
      obj.geometry?.dispose();
    });
    paperMaterial.dispose();
    stageBackdropMesh.geometry.dispose();
    stageBackdropMaterial.dispose();
    sheetCutoffCurtainMesh.geometry.dispose();
    sheetCutoffCurtainMat.dispose();
    releaseSharedPaperNoiseTexture();
    holoDustGeo.dispose();
    holoDustMat.dispose();
    horizonPullGeo.dispose();
    horizonPullMat.dispose();
    horizonPullMatSecondary.dispose();
    lockedApertureMaskMesh.geometry.dispose();
    lockedCollarRimMesh.geometry.dispose();
    lockedCollarTicksMesh.geometry.dispose();
    lockedCollarIndexMesh.geometry.dispose();
    lockedApertureMaskMat.dispose();
    lockedApertureCollarMat.dispose();

    for (const mat of Object.values(materials)) {
      if (mat !== paperMaterial) mat.dispose();
    }
    for (const mat of Object.values(layoutSharedMaterials)) {
      if (mat?.isMaterial) mat.dispose();
    }
    focusTexObj.texture.dispose();
    bloomPipeline.dispose();
    renderer.dispose();
  }

  function getActiveHorizonPullMarkers() {
    if (cleanPrintActive) return [];
    const safeZoom = Math.max(0.5, Math.min(10.0, toFiniteNumberOrNull(zenithZoom) ?? 1.0));
    const anchorX = lastStageZoomLocked ? lastApertureWorldX : SHEET.discCxM;
    const anchorY = lastStageZoomLocked ? lastApertureWorldY : SHEET.discCyM;
    const anchorScale = lastStageZoomLocked ? (1.0 / safeZoom) : 1.0;
    const out = [];
    for (let i = 0; i < horizonPullSlots.length; i++) {
      const slot = horizonPullSlots[i];
      if (!slot.mesh.visible || slot.strengthCur <= 0.01) continue;
      const worldX = anchorX + Math.cos(slot.angleCur) * SHEET.discOuterRimRM * anchorScale;
      const worldY = anchorY + Math.sin(slot.angleCur) * SHEET.discOuterRimRM * anchorScale;
      const proj = projectWorldToOrthoScreenPx(worldX, worldY, slot.mesh.position.z);
      if (!Number.isFinite(proj.x) || !Number.isFinite(proj.y)) continue;
      out.push({
        angleRad: Number(slot.angleCur.toFixed(4)),
        screenX: Number(proj.x.toFixed(1)),
        screenY: Number(proj.y.toFixed(1)),
        label: slot.label || "",
        tone: slot.tone || "gold",
        isBelow: Boolean(slot.isBelow),
        strength: Number(slot.strengthCur.toFixed(3)),
      });
    }
    return out;
  }

  function snapFocus() {
    focus.snap();
    focusActiveBlend = focus.isActive() ? 1.0 : 0.0;
    sharedUniforms.uFocusActive.value = focusActiveBlend;
    uploadFocusWeights(focusTexObj, focus.weights);
    selectionRenderPending = true;
    markDirty();
  }

  return {
    // Primary API
    setSkyState,
    setPreset,
    setCameraMode,
    getCameraMode: () => cameraMode,
    getEntityWorldXY,
    setLayoutMode,
    setWheelViewPaperOnly,
    getLayoutMode: () => layoutMode,
    setSkyVeilMode,
    getSkyVeilMode,
    setSkyDetailMode,
    setConstellationNamesVisible,
    setConstellationArtVisible,
    setConstellationArtOpacity,
    setStarsVisible,
    getSkyLayerToggles,
    setGuidedConstellationVeil,
    setZodiacEntityIds,
    setSkyDemo,
    setSelectionReticle,
    setHorizonPull,
    getHorizonPullState: () => currentHorizonPullState,
    getActiveHorizonPullMarkers,
    setSkyDemoElapsed,
    setSkyDemoPaused,
    setCompassTraversalProgress,
    setSkyDemoDim,
    setPlanetsSuppressed,
    clearSkyDemo,
    getSkyDemoState,
    setCleanPrintMode,
    setStorePreviewCleanOverlays,
    getCleanPrintState,
    capturePosterDataUrl,
    setFullScreenFraming,
    setGuidedTourFraming,
    setMobileBroadsheet,
    setMobileSheetFraming,
    setMobileSheetDynamicFrame,
    setMobileSheetFocusTarget,
    bakeMobileSheetFocusIntoPan,
    getTopChromeBlurState: () => bloomPipeline.getTopChromeBlurState?.(),
    setStageShiftY,
    getOrthoFrustumHeight,
    getPosterScreenBounds,
    getCachedCanvasRect,
    invalidateCanvasRect,
    invalidatePortraitSafeCache: () => {
      invalidatePortraitSafeCache();
      const st = bloomPipeline.getStatus();
      updateCameras(st.width, st.height);
      markDirty();
    },
    setTransitTrails: (trails) => {
      planetLayer.setTransitTrails?.(trails);
      markDirty();
    },
    snapLabelMotion: () => {
      layoutInstance?.snapLabelMotion?.();
      markDirty();
    },
    setFocusedOrbitEnabled: (on) => {
      layoutInstance?.setFocusedOrbitEnabled?.(on);
      markDirty();
    },
    setMapTextScale: (scale) => {
      const parsed = toFiniteNumberOrNull(scale);
      if (parsed === null) return;
      layoutInstance?.setMapTextScale?.(parsed);
      selectionRenderPending = true;
      markDirty();
    },
    setVeiledHighlights: (ids) => {
      const rawArr = ids instanceof Set
        ? Array.from(ids)
        : (Array.isArray(ids) ? [...ids] : (ids !== null && ids !== undefined ? [ids] : []));
      const numericIds = [];
      const seenNum = new Set();
      for (let i = 0; i < rawArr.length; i++) {
        const item = rawArr[i];
        const parsedNum = toFiniteNumberOrNull(item);
        let idx = null;
        if (parsedNum !== null) {
          const intId = Math.trunc(parsedNum);
          if (intId >= 1 && intId <= 88) idx = intId;
        } else if (typeof item === "string") {
          idx = constellationEntityByCode.get(item.trim().toLowerCase()) ?? null;
        }
        if (idx !== null && !seenNum.has(idx)) {
          seenNum.add(idx);
          numericIds.push(idx);
        }
      }
      layoutInstance?.setVeiledHighlights?.(rawArr);
      constellationLayer?.setVeiledHighlights?.(numericIds);
      selectionRenderPending = true;
      markDirty();
    },
    setDeepSkyVisible: (flag) => {
      deepSkyToggleEnabled = Boolean(flag);
      layoutInstance?.setDeepSkyEnabled?.(Boolean(flag));
      selectionRenderPending = true;
      markDirty();
      return deepSkyToggleEnabled;
    },
    setDeepSkyEnabled: (flag) => {
      deepSkyToggleEnabled = Boolean(flag);
      layoutInstance?.setDeepSkyEnabled?.(Boolean(flag));
      selectionRenderPending = true;
      markDirty();
      return deepSkyToggleEnabled;
    },
    getFocusedOrbitPlan: () => layoutInstance?.getFocusedOrbitPlan?.(),
    setZoom,
    getZoom: () => zenithZoom,
    getApertureState,
    getRestingApertureState,
    setPan,
    getPan: () => ({ x: zenithPanX, y: zenithPanY }),
    setCompassBearing,
    getCompassBearing,
    projectWorldToClient,
    projectJ2000ToScreenPx,
    setMacroOrbit,
    setRakingLightOffset,
    focus,
    snapFocus,
    pickAtClientPoint,
    clientToSheetPoint,
    getMetrics,
    resize,
    warmShaders,
    initFonts: (fontBasePath) => layoutInstance?.initFonts?.(fontBasePath),
    start,
    stop,
    wakeForPlayback,
    renderOnce,
    markDirty,
    setFramePacing,
    isContextLost: () => contextLost,
    dispose,

    // Advanced inspection hooks (for QA & Layout Track)
    renderContext,
    layoutRenderer: layoutInstance,
    scene,
    renderer,
    bloomPipeline,
    layers: {
      stars: starLayer,
      planets: planetLayer,
      constellations: constellationLayer,
      milkyWay: milkyWayLayer,
      skyDemo: skyDemoLayer,
    },
  };
}
