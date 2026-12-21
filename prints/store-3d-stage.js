/**
 * Pathfindr Celestial Storefront — Real-Time 3D & Studio Presentation Engine
 * ==========================================================================
 * Unified product stage (`prints/store-3d-stage.js`) powering all 3 flagship
 * Pathfindr Celestial Store mediums in real time:
 *
 *   1. Heavyweight Tee (`tee`):
 *      - Live Three.js 0.160.1 WebGL 3D Comfort Colors 1717 garment (`heavyweight-tee.glb`)
 *        with sculpted procedural fallback so the canvas is NEVER blank.
 *      - Organic multi-harmonic blowing-cloth breeze simulation pinned smoothly at
 *        the collar & upper shoulders, applied identically to `TeeBody`,
 *        `FrontPrintPatch`, and `BackPrintPatch` so ink stays 100% locked to fabric.
 *      - Live `CanvasTexture` updates for `FrontPrintPatch` (4×4 Arcane Magic Square)
 *        and `BackPrintPatch` (big shoulder-blade sky globe + borderless Ephemeris).
 *      - Smooth pointer drag orbit + gentle tilt + `Back`/`Front` easing + toggleable
 *        `Real Material` studio proof view (real photographed cotton garment flatlay +
 *        optional Blender macro weave proof).
 *
 *   2. 5×7 Gold-Foil Tarot Card (`tarot`):
 *      - Blender 4.2 Cycles Esoteric Altar stage (`tarot-altar-scene-v3.jpg` +
 *        `tarot-altar-calibration.json`, with automatic v2 fallback).
 *      - Exact 5×7" card compositing into the brushed-brass slot with 3mm corners,
 *        22k gilded bevel rim, brass front-lip occlusion, `front` / `back` / `duo` /
 *        `folio-3` / `video` modes, and interactive pointer-reactive 22k foil glint.
 *
 *   3. Archival & Framed Wall Prints (`poster`):
 *      - True-scale physical compositing above an 84" walnut credenza via
 *        `renderWallPrintMockup`, scaling live across `8x10`..`24x36` & wood frames.
 */

import * as THREE from "three";
import { GLTFLoader } from "/vendor/three-addons/loaders/GLTFLoader.js";
import {
  renderBedsideTarotMockup,
  renderWallPrintMockup,
  renderHeavyweightTeeMockup,
} from "/prints/celestial-mockup-compositor.js";
import {
  renderEsotericMagicSquareCanvas,
  renderTeeBackArtworkCanvas,
} from "/prints/merch-engine.js";
import { TEE_COLOR_SWATCHES } from "/prints/catalog-ssot.mjs";

const TEE_GLB_URL = "/prints/assets/models/heavyweight-tee.glb";
const TAROT_ALTAR_SCENE_V3 = "/prints/assets/mockups/tarot-altar-scene-v3.jpg";
const TAROT_ALTAR_CALIB_V3 = "/prints/assets/mockups/tarot-altar-calibration.json";
const TAROT_FOIL_VIDEO_URL = "/prints/assets/mockups/tarot-foil-turntable-v2.mp4";
const TAROT_FOIL_POSTER_URL = "/prints/assets/mockups/tarot-altar-hero-v3.jpg";

// Exact 1600x1200 calibration fallback matching `tarot-altar-calibration.json`
const VERIFIED_ALTAR_V3 = Object.freeze({
  width: 1600,
  height: 1200,
  cardRect: { x: 519, y: 160, w: 562, h: 786 },
  standLipY: 933,
  standSlotMinX: 490,
  standSlotMaxX: 1110,
});

// Neutral garment-dyed RGB color table for Three.js 3D cotton tinting
const GARMENT_COLOR_HEX = Object.freeze({
  pepper: 0x424347,
  black: 0x18191d,
  charcoal: 0x33363d,
  navy: 0x1d2d44,
  midnight: 0x1c2a42,
  moss: 0x45513d,
  espresso: 0x4b352d,
  blossom: 0xe3b9c5,
  ivory: 0xf2ead9,
  "off-white": 0xf3ece0,
  "blue-spruce": 0x2e4a47,
});

const imageCache = new Map();

function loadImage(src) {
  if (!src || typeof Image === "undefined") return Promise.resolve(null);
  if (imageCache.has(src)) return imageCache.get(src);
  const promise = new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
  imageCache.set(src, promise);
  return promise;
}

let altarCalibPromise = null;
function loadAltarCalibration() {
  if (altarCalibPromise) return altarCalibPromise;
  altarCalibPromise = fetch(TAROT_ALTAR_CALIB_V3)
    .then((r) => (r.ok ? r.json() : null))
    .then((raw) => {
      if (!raw || !raw.cardRect) return VERIFIED_ALTAR_V3;
      const w = Number(raw.cardRect.w) || VERIFIED_ALTAR_V3.cardRect.w;
      const h = Number(raw.cardRect.h) || VERIFIED_ALTAR_V3.cardRect.h;
      const y = Number(raw.cardRect.y);
      const ratio = w / Math.max(1, h);
      // Guard against 16:9->4:3 Y-projection scale mismatch in Blender metadata
      if (y < 0 || Math.abs(ratio - 5 / 7) > 0.06) {
        return {
          width: Number(raw.width) || VERIFIED_ALTAR_V3.width,
          height: Number(raw.height) || VERIFIED_ALTAR_V3.height,
          cardRect: { ...VERIFIED_ALTAR_V3.cardRect },
          standLipY: VERIFIED_ALTAR_V3.standLipY,
          standSlotMinX: Number(raw.standSlotMinX) || VERIFIED_ALTAR_V3.standSlotMinX,
          standSlotMaxX: Number(raw.standSlotMaxX) || VERIFIED_ALTAR_V3.standSlotMaxX,
        };
      }
      return {
        width: Number(raw.width) || 1600,
        height: Number(raw.height) || 1200,
        cardRect: {
          x: Number(raw.cardRect.x),
          y,
          w,
          h,
        },
        standLipY: Number(raw.standLipY) || VERIFIED_ALTAR_V3.standLipY,
        standSlotMinX: Number(raw.standSlotMinX) || VERIFIED_ALTAR_V3.standSlotMinX,
        standSlotMaxX: Number(raw.standSlotMaxX) || VERIFIED_ALTAR_V3.standSlotMaxX,
      };
    })
    .catch(() => VERIFIED_ALTAR_V3);
  return altarCalibPromise;
}

function createCottonBumpTexture() {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  const img = ctx.createImageData(size, size);
  const d = img.data;
  // Deterministic ring-spun jersey knit micro-grain (subtle horizontal + vertical slub)
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let y = 0; y < size; y++) {
    const rowWave = Math.sin((y / size) * Math.PI * 64) * 14;
    for (let x = 0; x < size; x++) {
      const colWave = Math.sin((x / size) * Math.PI * 48 + (y % 2) * 1.5) * 10;
      const slub = (rand() - 0.5) * 28;
      const v = Math.max(0, Math.min(255, Math.round(128 + rowWave + colWave + slub)));
      const off = (y * size + x) * 4;
      d[off] = v;
      d[off + 1] = v;
      d[off + 2] = v;
      d[off + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 9);
  tex.needsUpdate = true;
  return tex;
}

function createGroundShadowTexture() {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
  grad.addColorStop(0.0, "rgba(0, 0, 0, 0.36)");
  grad.addColorStop(0.5, "rgba(0, 0, 0, 0.14)");
  grad.addColorStop(1.0, "rgba(0, 0, 0, 0.00)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Spatial organic breeze offset shared by TeeBody, FrontPrintPatch, and BackPrintPatch
 * so printed artwork moves in 100% lockstep with the garment surface.
 */
function evalBreezeOffset(bx, by, bz, t, out) {
  // Smoothly pinned at collar & upper shoulders (y >= 0.275), flowing organically downward
  const topPinY = 0.275;
  const bottomY = -0.375;
  const rawWeight = Math.max(0, Math.min(1, (topPinY - by) / (topPinY - bottomY)));
  // Smoothstep cubic ramp so upper chest/shoulders stay calm while mid-torso & hem ripple softly
  const w = rawWeight * rawWeight * (3 - 2 * rawWeight);

  // Extra gentle flutter on dropped sleeves (|x| > 0.25)
  const sleeveFactor = Math.max(0, Math.min(1, (Math.abs(bx) - 0.24) / 0.22));
  const amp = w * 0.022 + sleeveFactor * 0.011;

  const wave1 = Math.sin(t * 1.55 + bx * 5.2 + by * 3.4);
  const wave2 = Math.sin(t * 2.35 - bx * 3.8 + by * 5.8 + 1.2) * 0.45;
  const wave3 = Math.cos(t * 0.95 + bx * 2.1 - by * 2.2) * 0.30;

  const dz = (wave1 + wave2 + wave3) * amp;
  const dx = Math.sin(t * 1.25 + by * 4.0) * amp * 0.36;
  const dy = Math.cos(t * 1.65 + bx * 4.5) * amp * 0.14;

  out[0] = dx;
  out[1] = dy;
  out[2] = dz;
}

/**
 * Clean procedural sculpted heavyweight boxy tee fallback (used immediately while
 * `heavyweight-tee.glb` streams in or if the GLB cannot be fetched).
 * Uses identical Y-up orientation (+Z front, -Z back, +Y up) and glTF UV convention.
 */
function buildProceduralFallbackTee(fabricMat, collarMat, frontMat, backMat) {
  const group = new THREE.Group();
  group.name = "ProceduralHeavyweightTee";

  // Boxy superellipse torso
  const nTheta = 40;
  const nY = 24;
  const bodyGeo = new THREE.BufferGeometry();
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iy = 0; iy <= nY; iy++) {
    const v = iy / nY;
    const y = -0.36 + v * 0.72;
    const halfW = v > 0.86 ? 0.28 * (1 - (v - 0.86) / 0.14) + 0.10 * ((v - 0.86) / 0.14) : 0.275;
    const halfD = 0.084 * (1 - 0.22 * Math.max(0, v - 0.82) / 0.18);
    for (let it = 0; it <= nTheta; it++) {
      const u = it / nTheta;
      const th = u * Math.PI * 2;
      const ct = Math.cos(th);
      const st = Math.sin(th);
      const sx = Math.sign(ct) * Math.pow(Math.abs(ct), 0.82);
      const sz = Math.sign(st) * Math.pow(Math.abs(st), 0.82);
      const px = halfW * sx;
      const pz = halfD * sz;
      const dip = v > 0.88 && sz > 0 ? -0.045 * Math.pow(sz, 1.5) * ((v - 0.88) / 0.12) : 0;
      positions.push(px, y + dip, pz);
      uvs.push(u, v);
    }
  }
  const stride = nTheta + 1;
  for (let iy = 0; iy < nY; iy++) {
    for (let it = 0; it < nTheta; it++) {
      const a = iy * stride + it;
      const b = a + 1;
      const c = a + stride + 1;
      const d = a + stride;
      indices.push(a, b, c, a, c, d);
    }
  }
  bodyGeo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  bodyGeo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  bodyGeo.setIndex(indices);
  bodyGeo.computeVertexNormals();

  const bodyMesh = new THREE.Mesh(bodyGeo, fabricMat);
  bodyMesh.name = "TeeBody";
  group.add(bodyMesh);

  // Relaxed dropped half-sleeves
  for (const side of [-1, 1]) {
    const sleeveGeo = new THREE.CylinderGeometry(0.088, 0.104, 0.23, 20, 6, true);
    const sleeve = new THREE.Mesh(sleeveGeo, fabricMat);
    sleeve.position.set(side * 0.34, 0.16, 0);
    sleeve.rotation.z = side * 0.72;
    group.add(sleeve);
  }

  // Ribbed collar torus
  const collarGeo = new THREE.TorusGeometry(0.095, 0.014, 12, 36);
  const collar = new THREE.Mesh(collarGeo, collarMat);
  collar.name = "TeeCollar";
  collar.rotation.x = Math.PI / 2 + 0.18;
  collar.position.set(0, 0.342, 0.005);
  group.add(collar);

  // Conformal FrontPrintPatch (wearer's left chest = +X, facing +Z, glTF UV: v=0 top)
  const makePatch = (name, w, h, cx, cy, zSign, mat) => {
    const geo = new THREE.PlaneGeometry(w, h, 16, 20);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i);
      const ly = pos.getY(i);
      const wx = cx + (zSign > 0 ? lx : -lx);
      const wy = cy + ly;
      const curve = Math.cos(Math.min(1.2, Math.abs(wx) / 0.29) * Math.PI * 0.48);
      const wz = zSign * (0.084 * Math.pow(Math.max(0.25, curve), 0.72) + 0.003);
      pos.setXYZ(i, wx, wy, wz);
    }
    if (zSign < 0) {
      // Flip winding so normal points along -Z
      const idx = geo.index;
      for (let i = 0; i < idx.count; i += 3) {
        const tmp = idx.getX(i + 1);
        idx.setX(i + 1, idx.getX(i + 2));
        idx.setX(i + 2, tmp);
      }
      idx.needsUpdate = true;
    }
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name;
    return mesh;
  };

  group.add(makePatch("FrontPrintPatch", 0.090, 0.105, 0.096, 0.155, +1, frontMat));
  group.add(makePatch("BackPrintPatch", 0.410, 0.503, 0.0, 0.095, -1, backMat));

  return group;
}

function drawExactArtwork(ctx, art, dx, dy, dw, dh) {
  const sw = art.naturalWidth || art.width || 1;
  const sh = art.naturalHeight || art.height || 1;
  const srcRatio = sw / sh;
  const dstRatio = dw / Math.max(1, dh);
  if (Math.abs(srcRatio - dstRatio) / dstRatio <= 0.03) {
    ctx.drawImage(art, 0, 0, sw, sh, dx, dy, dw, dh);
    return;
  }
  let rw = dw;
  let rh = dh;
  if (srcRatio > dstRatio) rh = dw / srcRatio;
  else rw = dh * srcRatio;
  ctx.drawImage(art, 0, 0, sw, sh, dx + (dw - rw) / 2, dy + (dh - rh) / 2, rw, rh);
}

/**
 * Create the unified 3-product presentation stage inside `containerEl`.
 */
export function createStore3DStage({ containerEl, onInteraction = null } = {}) {
  if (!containerEl) {
    throw new Error("createStore3DStage requires containerEl");
  }

  containerEl.textContent = "";
  containerEl.classList.add("pf-stage-root");

  // Layer 1: Three.js 3D Blowing Cloth Canvas (Tee 3D mode)
  const canvas3d = document.createElement("canvas");
  canvas3d.className = "pf-stage-3d-canvas";
  canvas3d.setAttribute("aria-label", "Interactive 3D blowing heavyweight celestial tee — drag to orbit");
  containerEl.appendChild(canvas3d);

  // Layer 2: 2D Studio Compositor Canvas (Tarot Altar v3, Wall Print, Tee Real Material Proof)
  const canvas2d = document.createElement("canvas");
  canvas2d.className = "pf-stage-2d-canvas";
  canvas2d.hidden = true;
  containerEl.appendChild(canvas2d);

  // Layer 3: Tarot 22k Gold-Foil Turntable Video Wrap
  const videoWrap = document.createElement("div");
  videoWrap.className = "pf-stage-video-wrap";
  videoWrap.hidden = true;
  const videoEl = document.createElement("video");
  videoEl.className = "pf-stage-video";
  videoEl.src = TAROT_FOIL_VIDEO_URL;
  videoEl.poster = TAROT_FOIL_POSTER_URL;
  videoEl.loop = true;
  videoEl.muted = true;
  videoEl.playsInline = true;
  videoEl.controls = true;
  videoWrap.appendChild(videoEl);
  containerEl.appendChild(videoWrap);

  // Subtle drag hint for 3D Tee mode
  const orbitHint = document.createElement("span");
  orbitHint.className = "pf-stage-orbit-hint";
  orbitHint.textContent = "Drag to orbit · Live 3D cloth";
  orbitHint.hidden = true;
  containerEl.appendChild(orbitHint);

  // =========================================================================
  // STAGE STATE
  // =========================================================================
  const st = {
    product: "tarot", // "tarot" | "tee" | "poster"
    teeView: "back", // "back" | "front"
    teePresentation: "cloth3d", // "cloth3d" | "material"
    teeColor: "pepper",
    teeBlank: "CC-1717",
    breezeEnabled: true,
    tarotView: "front", // "front" | "back" | "duo" | "video"
    tarotEdition: "foil-400",
    poster: {
      size: "16x20",
      deliveryFormat: "print",
      paperType: "fine-art",
      frameColor: "black",
    },
    art: {
      trimmedPlateUrl: null,
      merchModel: null,
      tarotFrontUrl: null,
      tarotBackUrl: null,
      posterArtUrl: null,
      teeBackCanvas: null,
      teeFrontCanvas: null,
    },
    // Interactive tarot foil glint pointer normalized [-1..1]
    glintX: 0.28,
    glintY: -0.22,
    destroyed: false,
  };

  // =========================================================================
  // THREE.JS 3D HEAVYWEIGHT TEE ENGINE
  // =========================================================================
  let renderer = null;
  let scene = null;
  let camera = null;
  let teePivot = null;
  let activeTeeRoot = null;
  let clothMeshes = []; // [{ mesh, basePos, posAttr, isPatch }]
  let fabricMat = null;
  let collarMat = null;
  let frontPrintMat = null;
  let backPrintMat = null;
  let frontTex = null;
  let backTex = null;
  let cottonBumpTex = null;
  let shadowPlane = null;
  let webglAvailable = false;
  let isGlbLoaded = false;

  // Orbit physics
  let rotY = Math.PI; // Default Back view (+Z camera sees -Z BackPrintPatch)
  let targetRotY = Math.PI;
  let rotX = 0.04;
  let targetRotX = 0.04;
  let dragging = false;
  let lastPointerX = 0;
  let lastPointerY = 0;
  let breezeTime = 0;
  let lastFrameMs = 0;
  let rafId = 0;
  let normalFrameCounter = 0;
  const tmpOffset = [0, 0, 0];

  function initThreeEngine() {
    try {
      renderer = new THREE.WebGLRenderer({
        canvas: canvas3d,
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.setClearColor(0x000000, 0);

      scene = new THREE.Scene();

      camera = new THREE.PerspectiveCamera(34, 4 / 3, 0.05, 20);
      camera.position.set(0, 0.015, 1.54);
      camera.lookAt(0, 0.0, 0);

      // Neutral-editorial 3-point gallery lighting (clean charcoal Pepper, crisp shoulder rim separation)
      const hemi = new THREE.HemisphereLight(0xfbfaf7, 0x26282e, 0.96);
      scene.add(hemi);

      const keyLight = new THREE.DirectionalLight(0xfbfaf7, 2.02);
      keyLight.position.set(-1.3, 1.7, 1.9);
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0xd8e4f2, 1.18);
      rimLight.position.set(1.6, 0.95, -1.6);
      scene.add(rimLight);

      const fillBounce = new THREE.DirectionalLight(0xc8c2b6, 0.56);
      fillBounce.position.set(0.6, -1.2, 1.2);
      scene.add(fillBounce);

      // Soft subtle contact shadow disc beneath floating tee
      const shadowTex = createGroundShadowTexture();
      const shadowMat = new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      });
      shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.42), shadowMat);
      shadowPlane.rotation.x = -Math.PI / 2;
      shadowPlane.position.set(0, -0.44, 0);
      scene.add(shadowPlane);

      cottonBumpTex = createCottonBumpTexture();

      fabricMat = new THREE.MeshStandardMaterial({
        color: GARMENT_COLOR_HEX.pepper,
        roughness: 0.89,
        metalness: 0.0,
        bumpMap: cottonBumpTex,
        bumpScale: 0.0022,
        side: THREE.DoubleSide,
      });

      collarMat = new THREE.MeshStandardMaterial({
        color: GARMENT_COLOR_HEX.pepper,
        roughness: 0.92,
        metalness: 0.0,
        bumpMap: cottonBumpTex,
        bumpScale: 0.0028,
        side: THREE.DoubleSide,
      });

      frontPrintMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.62,
        metalness: 0.04,
        emissive: new THREE.Color(0xffe6a3),
        emissiveIntensity: 0.30,
        transparent: true,
        alphaTest: 0.02,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });

      backPrintMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.62,
        metalness: 0.04,
        emissive: new THREE.Color(0xffe6a3),
        emissiveIntensity: 0.30,
        transparent: true,
        alphaTest: 0.02,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });

      teePivot = new THREE.Group();
      teePivot.rotation.y = rotY;
      teePivot.rotation.x = rotX;
      scene.add(teePivot);

      // Mount procedural fallback immediately so canvas is NEVER blank
      isGlbLoaded = false;
      mountTeeHierarchy(buildProceduralFallbackTee(fabricMat, collarMat, frontPrintMat, backPrintMat));

      // Stream real Blender 4.2 sculpted Comfort Colors 1717 GLB
      const loader = new GLTFLoader();
      loader.load(
        TEE_GLB_URL,
        (gltf) => {
          if (st.destroyed) return;
          if (gltf?.scene) {
            isGlbLoaded = true;
            mountTeeHierarchy(gltf.scene);
            applyGarmentColor(st.teeColor);
            applyTeeTexturesToMaterials();
          }
        },
        undefined,
        () => {
          // Keep clean procedural fallback silently if GLB is unavailable
        }
      );

      webglAvailable = true;
      resizeThree();
    } catch {
      webglAvailable = false;
      st.teePresentation = "material";
    }
  }

  function mountTeeHierarchy(root) {
    if (!teePivot || !root) return;
    if (activeTeeRoot) {
      teePivot.remove(activeTeeRoot);
    }
    clothMeshes = [];

    // Center & normalize scale nicely inside viewport
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    box.getCenter(center);
    box.getSize(size);
    const maxDim = Math.max(size.x, size.y, size.z, 0.01);
    const targetSpan = 0.84;
    const scale = targetSpan / maxDim;
    root.position.set(-center.x * scale, -center.y * scale, -center.z * scale);
    root.scale.setScalar(scale);

    root.traverse((obj) => {
      if (!obj.isMesh || !obj.geometry) return;
      const nm = String(obj.name || "");
      const isFront = nm === "FrontPrintPatch" || nm.toLowerCase().includes("frontprint");
      const isBack = nm === "BackPrintPatch" || nm.toLowerCase().includes("backprint");
      const isCollar = nm === "TeeCollar" || nm.toLowerCase().includes("collar");

      if (isFront) {
        obj.material = frontPrintMat;
        obj.renderOrder = 2;
      } else if (isBack) {
        obj.material = backPrintMat;
        obj.renderOrder = 2;
      } else if (isCollar) {
        obj.material = collarMat;
      } else {
        obj.material = fabricMat;
      }

      const posAttr = obj.geometry.attributes.position;
      if (posAttr && !isCollar) {
        const basePos = new Float32Array(posAttr.array.length);
        basePos.set(posAttr.array);
        clothMeshes.push({
          mesh: obj,
          geometry: obj.geometry,
          posAttr,
          basePos,
          isPatch: isFront || isBack,
        });
      }
    });

    activeTeeRoot = root;
    teePivot.add(root);
    applyGarmentColor(st.teeColor);
    applyTeeTexturesToMaterials();
  }

  function applyGarmentColor(colorId) {
    const key = String(colorId || "pepper").toLowerCase();
    const hex = GARMENT_COLOR_HEX[key] ?? GARMENT_COLOR_HEX.pepper;
    if (fabricMat) {
      fabricMat.color.setHex(hex);
      // Slightly deeper shade on collar ribbing for natural seam contrast
      const col = new THREE.Color(hex).multiplyScalar(0.92);
      if (collarMat) collarMat.color.copy(col);
    }
  }

  function applyTeeTexturesToMaterials() {
    if (!webglAvailable) return;
    const maxAniso = renderer?.capabilities?.getMaxAnisotropy?.() || 4;
    // glTF 2.0 stores v=0 at top (flipY=false); procedural Three.js PlaneGeometry uses v=1 at top (flipY=true)
    const shouldFlipY = !isGlbLoaded;
    const sw = TEE_COLOR_SWATCHES[st.teeColor] || TEE_COLOR_SWATCHES.pepper;
    const lightGarment = sw.inkPolarity === "light";
    const emissiveHex = lightGarment ? 0x000000 : 0xffe6a3;
    const emissivePower = lightGarment ? 0.0 : 0.30;

    if (st.art.teeFrontCanvas && frontPrintMat) {
      if (frontTex) frontTex.dispose();
      frontTex = new THREE.CanvasTexture(st.art.teeFrontCanvas);
      frontTex.colorSpace = THREE.SRGBColorSpace;
      frontTex.flipY = shouldFlipY;
      frontTex.anisotropy = Math.min(8, maxAniso);
      frontTex.needsUpdate = true;
      frontPrintMat.map = frontTex;
      frontPrintMat.emissive.setHex(emissiveHex);
      frontPrintMat.emissiveMap = lightGarment ? null : frontTex;
      frontPrintMat.emissiveIntensity = emissivePower;
      frontPrintMat.opacity = 1;
      frontPrintMat.needsUpdate = true;
    }

    if (st.art.teeBackCanvas && backPrintMat) {
      if (backTex) backTex.dispose();
      backTex = new THREE.CanvasTexture(st.art.teeBackCanvas);
      backTex.colorSpace = THREE.SRGBColorSpace;
      backTex.flipY = shouldFlipY;
      backTex.anisotropy = Math.min(8, maxAniso);
      backTex.needsUpdate = true;
      backPrintMat.map = backTex;
      backPrintMat.emissive.setHex(emissiveHex);
      backPrintMat.emissiveMap = lightGarment ? null : backTex;
      backPrintMat.emissiveIntensity = emissivePower;
      backPrintMat.opacity = 1;
      backPrintMat.needsUpdate = true;
    }
  }

  function updateClothSimulation(t) {
    if (!clothMeshes.length) return;
    normalFrameCounter = (normalFrameCounter + 1) % 3;
    const recomputeNormals = normalFrameCounter === 0;

    for (const entry of clothMeshes) {
      const { posAttr, basePos, geometry, isPatch } = entry;
      const arr = posAttr.array;
      const len = basePos.length;
      if (!st.breezeEnabled) {
        arr.set(basePos);
        posAttr.needsUpdate = true;
        if (recomputeNormals) geometry.computeVertexNormals();
        continue;
      }
      for (let i = 0; i < len; i += 3) {
        const bx = basePos[i];
        const by = basePos[i + 1];
        const bz = basePos[i + 2];
        evalBreezeOffset(bx, by, bz, t, tmpOffset);
        arr[i] = bx + tmpOffset[0];
        arr[i + 1] = by + tmpOffset[1];
        arr[i + 2] = bz + tmpOffset[2];
      }
      posAttr.needsUpdate = true;
      if (recomputeNormals || isPatch) {
        geometry.computeVertexNormals();
      }
    }
  }

  function resizeThree() {
    if (!renderer || !camera) return;
    const rect = containerEl.getBoundingClientRect();
    const w = Math.max(240, Math.round(rect.width || 560));
    const h = Math.max(240, Math.round(rect.height || 520));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Frame tee generously on both tall mobile & wide desktop viewports
    const aspectBoost = camera.aspect < 0.9 ? 1.0 / Math.max(0.62, camera.aspect) : 1.0;
    camera.position.z = 1.48 * aspectBoost;
    camera.updateProjectionMatrix();
  }

  function startThreeLoop() {
    if (rafId || st.destroyed || !webglAvailable) return;
    lastFrameMs = performance.now();
    const tick = (now) => {
      if (st.destroyed || st.product !== "tee" || st.teePresentation !== "cloth3d") {
        rafId = 0;
        return;
      }
      rafId = requestAnimationFrame(tick);
      if (document.hidden) {
        lastFrameMs = now;
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameMs) / 1000));
      lastFrameMs = now;

      if (st.breezeEnabled) {
        breezeTime += dt;
      }

      // Smooth damped orbit + gentle idle studio sway
      const sway = !dragging && st.breezeEnabled ? Math.sin(breezeTime * 0.62) * 0.045 : 0;
      const damp = 1 - Math.exp(-8.5 * dt);
      rotY += (targetRotY + sway - rotY) * damp;
      rotX += (targetRotX - rotX) * damp;

      if (teePivot) {
        teePivot.rotation.y = rotY;
        teePivot.rotation.x = rotX;
        teePivot.position.y = st.breezeEnabled ? Math.sin(breezeTime * 1.1) * 0.006 : 0;
      }
      if (shadowPlane) {
        const sPulse = st.breezeEnabled ? 1 + Math.sin(breezeTime * 1.1) * 0.03 : 1;
        shadowPlane.scale.set(sPulse, sPulse, 1);
      }

      updateClothSimulation(breezeTime);
      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(tick);
  }

  function stopThreeLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  // Pointer drag orbit for 3D Tee
  const on3DPointerDown = (e) => {
    if (st.product !== "tee" || st.teePresentation !== "cloth3d") return;
    dragging = true;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    canvas3d.setPointerCapture?.(e.pointerId);
    canvas3d.classList.add("is-dragging");
    onInteraction?.("orbit-start");
  };
  const on3DPointerMove = (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastPointerX;
    const dy = e.clientY - lastPointerY;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    targetRotY += dx * 0.0115;
    targetRotX = Math.max(-0.28, Math.min(0.30, targetRotX + dy * 0.0055));
  };
  const on3DPointerUp = (e) => {
    if (!dragging) return;
    dragging = false;
    canvas3d.releasePointerCapture?.(e.pointerId);
    canvas3d.classList.remove("is-dragging");
  };

  canvas3d.addEventListener("pointerdown", on3DPointerDown);
  canvas3d.addEventListener("pointermove", on3DPointerMove);
  canvas3d.addEventListener("pointerup", on3DPointerUp);
  canvas3d.addEventListener("pointercancel", on3DPointerUp);

  // =========================================================================
  // 2D BLENDER ALTAR TAROT + GALLERY WALL PRINT + TEE REAL MATERIAL PROOF
  // =========================================================================
  let render2dSeq = 0;
  let glintRafId = 0;

  async function renderTarotAltarV3() {
    const seq = ++render2dSeq;
    const [calib, altarBg, artFront, artBack] = await Promise.all([
      loadAltarCalibration(),
      loadImage(TAROT_ALTAR_SCENE_V3),
      loadImage(st.art.tarotFrontUrl),
      st.art.tarotBackUrl ? loadImage(st.art.tarotBackUrl) : Promise.resolve(null),
    ]);
    if (seq !== render2dSeq || st.destroyed) return;

    // Seamless fallback to v2 compositor if v3 altar scene is missing
    if (!altarBg || !calib) {
      await renderBedsideTarotMockup(canvas2d, st.art.tarotFrontUrl, {
        edition: st.tarotEdition,
        viewMode: st.tarotView === "video" ? "front" : st.tarotView,
        artBackUrl: st.art.tarotBackUrl,
      });
      return;
    }

    const W = calib.width;
    const H = calib.height;
    if (canvas2d.width !== W || canvas2d.height !== H) {
      canvas2d.width = W;
      canvas2d.height = H;
    }
    const ctx = canvas2d.getContext("2d");
    ctx.clearRect(0, 0, W, H);

    const isFoil = st.tarotEdition !== "matte-350";
    const isFolio3 = st.tarotEdition === "folio-3";
    const primaryArt = st.tarotView === "back" && artBack ? artBack : artFront;

    const drawAltarCard = (artImg, cx, bottomY, w, h, angleRad, alpha = 1) => {
      if (!artImg) return;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(cx, bottomY);
      ctx.rotate(angleRad);

      // Soft altar shadow cast left from right-side taper candle
      ctx.shadowColor = "rgba(8, 6, 4, 0.52)";
      ctx.shadowBlur = 34;
      ctx.shadowOffsetX = -16;
      ctx.shadowOffsetY = 12;

      const r = Math.max(8, Math.round((3.0 / 127.0) * w));
      const x0 = -w / 2;
      const y0 = -h;
      ctx.beginPath();
      ctx.roundRect(x0, y0, w, h, r);
      ctx.fillStyle = isFoil ? "#d6af58" : "#181614";
      ctx.fill();

      ctx.shadowColor = "transparent";
      ctx.shadowBlur = 0;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;

      // 22k gilded beveled edge
      const inset = isFoil ? 3.2 : 1.4;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x0 + inset, y0 + inset, w - inset * 2, h - inset * 2, Math.max(4, r - 2));
      ctx.clip();
      drawExactArtwork(ctx, artImg, x0 + inset, y0 + inset, w - inset * 2, h - inset * 2);

      // Interactive pointer-reactive 22k gold foil glint + warm altar candle falloff
      if (isFoil) {
        const gx = x0 + w * (0.5 + st.glintX * 0.55);
        const gy = y0 + h * (0.5 + st.glintY * 0.45);
        const band = ctx.createLinearGradient(gx - w * 0.62, gy - h * 0.48, gx + w * 0.62, gy + h * 0.48);
        band.addColorStop(0.0, "rgba(255, 232, 165, 0.00)");
        band.addColorStop(0.36, "rgba(255, 224, 146, 0.05)");
        band.addColorStop(0.50, "rgba(255, 244, 198, 0.19)");
        band.addColorStop(0.64, "rgba(255, 220, 138, 0.05)");
        band.addColorStop(1.0, "rgba(0, 0, 0, 0.00)");
        ctx.fillStyle = band;
        ctx.fillRect(x0, y0, w, h);

        // Warm candlelight rim kiss along right edge of card
        const candleKiss = ctx.createLinearGradient(x0 + w * 0.65, y0, x0 + w, y0);
        candleKiss.addColorStop(0.0, "rgba(255, 198, 120, 0.00)");
        candleKiss.addColorStop(1.0, "rgba(255, 210, 142, 0.11)");
        ctx.fillStyle = candleKiss;
        ctx.fillRect(x0, y0, w, h);
      }
      ctx.restore();

      // Gilded bevel highlight
      ctx.strokeStyle = isFoil ? "rgba(248, 220, 138, 0.92)" : "rgba(255, 255, 255, 0.18)";
      ctx.lineWidth = isFoil ? 2.6 : 1.1;
      ctx.beginPath();
      ctx.roundRect(x0 + 0.8, y0 + 0.8, w - 1.6, h - 1.6, r);
      ctx.stroke();

      ctx.restore();
    };

    if (st.tarotView === "duo" && artFront && artBack) {
      // Softly dimmed candlelit altar backdrop behind side-by-side Front & Back duo
      ctx.drawImage(altarBg, 0, 0, W, H);
      ctx.fillStyle = "rgba(14, 11, 8, 0.64)";
      ctx.fillRect(0, 0, W, H);

      const duoH = Math.round(H * 0.78);
      const duoW = Math.round(duoH * (5 / 7));
      const botY = Math.round(H * 0.90);
      drawAltarCard(artFront, W * 0.305, botY, duoW, duoH, -0.022, 1);
      drawAltarCard(artBack, W * 0.695, botY, duoW, duoH, 0.022, 1);
      return;
    }

    // Standard single or 3-Card Folio seated inside the Blender Cycles brass altar stand
    ctx.drawImage(altarBg, 0, 0, W, H);

    const cr = calib.cardRect;
    const cardCx = cr.x + cr.w / 2;
    const cardBotY = cr.y + cr.h;

    if (isFolio3) {
      const sideArt = artBack || artFront;
      drawAltarCard(sideArt, cardCx - 165, cardBotY - 6, cr.w * 0.92, cr.h * 0.92, -0.105, 0.95);
      drawAltarCard(sideArt, cardCx + 165, cardBotY - 6, cr.w * 0.92, cr.h * 0.92, 0.105, 0.95);
    }

    drawAltarCard(primaryArt, cardCx, cardBotY, cr.w, cr.h, 0, 1);

    // Exact brushed-brass front lip occlusion so the 400gsm card sits physically inside the 4.5 mm slot
    ctx.save();
    ctx.beginPath();
    ctx.rect(
      calib.standSlotMinX - 24,
      calib.standLipY,
      calib.standSlotMaxX - calib.standSlotMinX + 48,
      H - calib.standLipY
    );
    ctx.clip();
    ctx.drawImage(altarBg, 0, 0, W, H);
    ctx.restore();
  }

  async function render2DActiveStage() {
    if (st.destroyed) return;
    if (st.product === "tarot") {
      if (st.tarotView === "video") return;
      await renderTarotAltarV3();
      return;
    }
    if (st.product === "poster") {
      if (!st.art.posterArtUrl) return;
      await renderWallPrintMockup(canvas2d, st.art.posterArtUrl, {
        size: st.poster.size,
        deliveryFormat: st.poster.deliveryFormat,
        paperType: st.poster.paperType,
        frameColor: st.poster.frameColor,
      });
      return;
    }
    if (st.product === "tee" && st.teePresentation === "material") {
      await renderHeavyweightTeeMockup(canvas2d, st.art.teeBackCanvas, {
        side: st.teeView,
        blankId: st.teeBlank,
        shirtColor: st.teeColor,
        merchModel: st.art.merchModel,
        transparentBg: true,
      });
    }
  }

  // Interactive pointer-reactive 22k gold foil glint on Tarot Altar stage
  const on2DPointerMove = (e) => {
    if (st.product !== "tarot" || st.tarotView === "video" || st.tarotEdition === "matte-350") return;
    const rect = canvas2d.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    st.glintX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    st.glintY = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    if (!glintRafId) {
      glintRafId = requestAnimationFrame(() => {
        glintRafId = 0;
        renderTarotAltarV3();
      });
    }
  };
  canvas2d.addEventListener("pointermove", on2DPointerMove, { passive: true });

  // =========================================================================
  // LAYER VISIBILITY & STATE SYNCHRONIZATION
  // =========================================================================
  function syncVisibleLayers() {
    const show3D = st.product === "tee" && st.teePresentation === "cloth3d" && webglAvailable;
    const showVideo = st.product === "tarot" && st.tarotView === "video";
    const show2D = !show3D && !showVideo;

    canvas3d.hidden = !show3D;
    canvas2d.hidden = !show2D;
    videoWrap.hidden = !showVideo;
    orbitHint.hidden = !show3D;

    if (showVideo) {
      videoEl.play?.().catch(() => {});
    } else {
      videoEl.pause?.();
    }

    if (show3D) {
      resizeThree();
      startThreeLoop();
    } else {
      stopThreeLoop();
      if (show2D) {
        render2DActiveStage();
      }
    }
  }

  async function rebuildTeeCanvasesIfNeeded() {
    if (!st.art.merchModel) return;
    const sw = TEE_COLOR_SWATCHES[st.teeColor] || TEE_COLOR_SWATCHES.pepper;
    const lightGarment = sw.inkPolarity === "light";

    st.art.teeFrontCanvas = renderEsotericMagicSquareCanvas(st.art.merchModel, {
      lightGround: lightGarment,
      width: 768,
      height: 892,
      includeHeaderFooter: true,
      ornateVernier: true,
    });

    if (st.art.trimmedPlateUrl) {
      st.art.teeBackCanvas = await renderTeeBackArtworkCanvas(st.art.trimmedPlateUrl, st.art.merchModel, {
        lightGarment,
        width: 1536,
        height: 1884,
      });
    }

    applyTeeTexturesToMaterials();
    if (st.product === "tee" && st.teePresentation === "material") {
      render2DActiveStage();
    }
  }

  // Initialize Three.js engine & resize observer
  initThreeEngine();
  const ro = typeof ResizeObserver !== "undefined"
    ? new ResizeObserver(() => {
        if (!st.destroyed && st.product === "tee" && st.teePresentation === "cloth3d") {
          resizeThree();
        }
      })
    : null;
  ro?.observe(containerEl);

  syncVisibleLayers();

  return {
    setProduct(productId) {
      const next = ["tarot", "tee", "poster"].includes(productId) ? productId : "tarot";
      st.product = next;
      syncVisibleLayers();
    },

    setTeeView(side) {
      const next = side === "front" ? "front" : "back";
      st.teeView = next;
      // Smoothly ease 3D shirt rotation to nearest Front (0) or Back (PI)
      const desired = next === "front" ? 0 : Math.PI;
      const twoPi = Math.PI * 2;
      const delta = ((desired - targetRotY + Math.PI) % twoPi + twoPi) % twoPi - Math.PI;
      targetRotY += delta;
      targetRotX = 0.04;
      if (st.product === "tee" && st.teePresentation === "material") {
        render2DActiveStage();
      }
    },

    setTeePresentation(mode) {
      const next = mode === "material" ? "material" : "cloth3d";
      st.teePresentation = webglAvailable ? next : "material";
      syncVisibleLayers();
    },

    async setTeeColor(colorId) {
      const next = String(colorId || "pepper").toLowerCase();
      const prevLight = (TEE_COLOR_SWATCHES[st.teeColor]?.inkPolarity === "light");
      const nextLight = (TEE_COLOR_SWATCHES[next]?.inkPolarity === "light");
      st.teeColor = next;
      applyGarmentColor(next);
      if (prevLight !== nextLight) {
        await rebuildTeeCanvasesIfNeeded();
      } else if (st.product === "tee" && st.teePresentation === "material") {
        render2DActiveStage();
      }
    },

    setTeeBlank(blankId) {
      st.teeBlank = blankId || "CC-1717";
      if (st.product === "tee" && st.teePresentation === "material") {
        render2DActiveStage();
      }
    },

    setBreezeEnabled(enabled) {
      st.breezeEnabled = Boolean(enabled);
      if (!st.breezeEnabled) {
        updateClothSimulation(0);
      }
    },

    setTarotView(viewMode) {
      const next = ["front", "back", "duo", "video"].includes(viewMode) ? viewMode : "front";
      st.tarotView = next;
      syncVisibleLayers();
    },

    setTarotEdition(editionId) {
      st.tarotEdition = editionId || "foil-400";
      if (st.product === "tarot" && st.tarotView !== "video") {
        render2DActiveStage();
      }
    },

    setPosterOptions({ size, deliveryFormat, paperType, frameColor } = {}) {
      if (size) st.poster.size = size;
      if (deliveryFormat) st.poster.deliveryFormat = deliveryFormat;
      if (paperType) st.poster.paperType = paperType;
      if (frameColor) st.poster.frameColor = frameColor;
      if (st.product === "poster") {
        render2DActiveStage();
      }
    },

    async updateArtwork({
      trimmedPlateUrl = null,
      merchModel = null,
      tarotFrontUrl = null,
      tarotBackUrl = null,
      posterArtUrl = null,
      teeBackCanvas = null,
      teeFrontCanvas = null,
    } = {}) {
      if (trimmedPlateUrl) st.art.trimmedPlateUrl = trimmedPlateUrl;
      if (merchModel) st.art.merchModel = merchModel;
      if (tarotFrontUrl) st.art.tarotFrontUrl = tarotFrontUrl;
      if (tarotBackUrl) st.art.tarotBackUrl = tarotBackUrl;
      if (posterArtUrl) st.art.posterArtUrl = posterArtUrl;

      if (teeFrontCanvas) {
        st.art.teeFrontCanvas = teeFrontCanvas;
      } else if (merchModel) {
        const sw = TEE_COLOR_SWATCHES[st.teeColor] || TEE_COLOR_SWATCHES.pepper;
        st.art.teeFrontCanvas = renderEsotericMagicSquareCanvas(merchModel, {
          lightGround: sw.inkPolarity === "light",
          width: 768,
          height: 892,
          includeHeaderFooter: true,
          ornateVernier: true,
        });
      }

      if (teeBackCanvas) {
        st.art.teeBackCanvas = teeBackCanvas;
      } else if (st.art.trimmedPlateUrl && st.art.merchModel) {
        const sw = TEE_COLOR_SWATCHES[st.teeColor] || TEE_COLOR_SWATCHES.pepper;
        st.art.teeBackCanvas = await renderTeeBackArtworkCanvas(st.art.trimmedPlateUrl, st.art.merchModel, {
          lightGarment: sw.inkPolarity === "light",
          width: 1536,
          height: 1884,
        });
      }

      applyTeeTexturesToMaterials();

      if (st.product !== "tee" || st.teePresentation === "material") {
        await render2DActiveStage();
      }
    },

    resize() {
      resizeThree();
    },

    destroy() {
      st.destroyed = true;
      stopThreeLoop();
      if (glintRafId) cancelAnimationFrame(glintRafId);
      ro?.disconnect();
      canvas3d.removeEventListener("pointerdown", on3DPointerDown);
      canvas3d.removeEventListener("pointermove", on3DPointerMove);
      canvas3d.removeEventListener("pointerup", on3DPointerUp);
      canvas3d.removeEventListener("pointercancel", on3DPointerUp);
      canvas2d.removeEventListener("pointermove", on2DPointerMove);
      frontTex?.dispose();
      backTex?.dispose();
      cottonBumpTex?.dispose();
      fabricMat?.dispose();
      collarMat?.dispose();
      frontPrintMat?.dispose();
      backPrintMat?.dispose();
      renderer?.dispose();
    },
  };
}
