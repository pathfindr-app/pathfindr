/**
 * Pathfindr Celestial Storefront — Hi-DPI Photographic Stage, Normal Zoom/Pan Viewer & Theme Turntables
 * ======================================================================================================
 * Unified hero presentation stage for the 3 flagship Pathfindr Celestial products:
 *   1. HEAVYWEIGHT TEE (2× Hi-DPI Real Comfort Colors 1717 Photographic Flatlay Front & Back):
 *      - Crisp 2× Retina garment compositing (`1632×1700` front / `1632×1652` back) so both the
 *        chest-pocket 4×4 Magic Square and upper-back Sky Globe + Ephemeris stay razor-sharp
 *        at overview AND zoomed in up to 3×.
 *   2. 5×7 GOLD-FOIL TAROT CARD (Blender Cycles Altar + 8 Theme-Matched 2001 Turntable Videos):
 *      - High-resolution `1200×1680` Front (with Tarot-boosted planet & star labels + clean
 *        Date · Time · Coordinates footer) and Reverse (4×4 Magic Square with 1850 constellation
 *        vector art), plus Duo, 3-Card Folio, and pointer-reactive 22k gold glint.
 *   3. ARCHIVAL & FRAMED WALL PRINTS:
 *      - Physically calibrated wall scale above an 84" walnut credenza across 8×10..24×36.
 *
 * Normal Zoom-In / Zoom-Out + Drag-to-Pan Viewer:
 *   - Mouse wheel smoothly zooms 1.0×..3.0× centered around cursor.
 *   - Single click toggles 1.0× ↔ 2.1× (at clicked point); drag smoothly pans while zoomed.
 *   - Zero blurry hover magnifying circle!
 */

import {
  renderWallPrintMockup,
  renderHeavyweightTeeMockup,
} from "/prints/celestial-mockup-compositor.js";
import {
  renderEsotericMagicSquareCanvas,
  renderTeeBackArtworkCanvas,
} from "/prints/merch-engine.js";
import { TEE_COLOR_SWATCHES, DEFAULT_PLATE_THEME } from "/prints/catalog-ssot.mjs";

const TAROT_ALTAR_SCENE_URL = "/prints/assets/mockups/tarot-altar-scene-v3.jpg";
const TAROT_ALTAR_CALIB_URL = "/prints/assets/mockups/tarot-altar-calibration.json";
const TAROT_FOIL_FALLBACK_VIDEO_URL = "/prints/assets/mockups/tarot-foil-turntable-v2.mp4";
const TAROT_FOIL_POSTER_URL = "/prints/assets/mockups/tarot-altar-hero-v3.jpg";

const DEFAULT_ALTAR_CALIB = Object.freeze({
  width: 1600,
  height: 1200,
  cardRect: { x: 519, y: 160, w: 562, h: 786 },
  standLipY: 933,
  standSlotMinX: 492,
  standSlotMaxX: 1108,
});

const MIN_ZOOM = 1.0;
const MAX_ZOOM = 3.2;

const imgCache = new Map();
function loadImg(src) {
  if (!src) return Promise.resolve(null);
  if (imgCache.has(src)) return imgCache.get(src);
  const p = new Promise((resolve) => {
    const im = new Image();
    im.crossOrigin = "anonymous";
    im.onload = () => resolve(im);
    im.onerror = () => resolve(null);
    im.src = src;
  });
  imgCache.set(src, p);
  return p;
}

let calibPromise = null;
function loadAltarCalibration() {
  if (calibPromise) return calibPromise;
  calibPromise = fetch(TAROT_ALTAR_CALIB_URL)
    .then((r) => (r.ok ? r.json() : DEFAULT_ALTAR_CALIB))
    .catch(() => DEFAULT_ALTAR_CALIB);
  return calibPromise;
}

function drawExactArtwork(ctx, art, dx, dy, dw, dh) {
  const sw = art.naturalWidth || art.width || 1;
  const sh = art.naturalHeight || art.height || 1;
  const srcRatio = sw / sh;
  const dstRatio = dw / Math.max(1, dh);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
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

function getThemeVideoUrl(presetId) {
  const slug = String(presetId || DEFAULT_PLATE_THEME).trim().toLowerCase();
  return `/prints/assets/mockups/tarot-foil-${slug}-v3.mp4`;
}

/**
 * Create the unified 3-product photographic & altar stage inside `containerEl`.
 */
export function createStore3DStage({ containerEl, onZoomChange = null } = {}) {
  if (!containerEl) {
    throw new Error("createStore3DStage requires containerEl");
  }

  containerEl.textContent = "";
  containerEl.classList.add("pf-stage-root");

  // Zoomable / Pannable Viewport Wrapper
  const panWrap = document.createElement("div");
  panWrap.className = "pf-stage-pan-wrap";
  containerEl.appendChild(panWrap);

  // Layer 1: High-Resolution 2× Hi-DPI Studio Compositor Canvas
  const canvas2d = document.createElement("canvas");
  canvas2d.className = "pf-stage-2d-canvas";
  canvas2d.setAttribute("aria-label", "Live product preview — click or scroll to zoom in and drag to pan");
  panWrap.appendChild(canvas2d);

  // Layer 2: Theme-Matched Tarot 22k Gold-Foil Turntable Video Wrap
  const videoWrap = document.createElement("div");
  videoWrap.className = "pf-stage-video-wrap";
  videoWrap.hidden = true;
  const videoEl = document.createElement("video");
  videoEl.className = "pf-stage-video";
  videoEl.src = getThemeVideoUrl(DEFAULT_PLATE_THEME);
  videoEl.poster = TAROT_FOIL_POSTER_URL;
  videoEl.loop = true;
  videoEl.muted = true;
  videoEl.playsInline = true;
  videoEl.controls = true;
  videoEl.addEventListener("error", () => {
    if (!videoEl.src.endsWith(TAROT_FOIL_FALLBACK_VIDEO_URL)) {
      videoEl.src = TAROT_FOIL_FALLBACK_VIDEO_URL;
      if (!videoWrap.hidden) videoEl.play?.().catch(() => {});
    }
  });
  videoWrap.appendChild(videoEl);
  const videoBadge = document.createElement("span");
  videoBadge.className = "pf-video-sample-badge";
  videoBadge.textContent = "22k Gold-Foil Finish Sample · Matched Theme";
  videoWrap.appendChild(videoBadge);
  containerEl.appendChild(videoWrap);

  const isCoarsePointer = typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches;
  // Subtle top-right interaction cue
  const stageHint = document.createElement("span");
  stageHint.className = "pf-stage-orbit-hint";
  stageHint.textContent = isCoarsePointer ? "Pinch or tap to zoom · Drag to pan" : "Click or scroll to zoom · Drag to pan";
  containerEl.appendChild(stageHint);

  // =========================================================================
  // STAGE STATE + SMOOTH ZOOM / PAN TRANSFORM
  // =========================================================================
  const st = {
    product: "tee", // "tarot" | "tee" | "poster"
    presetId: DEFAULT_PLATE_THEME,
    teeView: "back", // "back" | "front"
    teeColor: "pepper",
    teeInkColor: "gold", // "gold" | "white" | "black"
    teeBlank: "CC-1717",
    tarotView: "front", // "front" | "back" | "duo" | "video"
    tarotEdition: "foil-400",
    poster: {
      size: "16x20",
      deliveryFormat: "print",
      paperType: "fine-art",
      frameColor: "black",
      viewMode: "plate", // "plate" (crystal-clear full closeup) | "wall" (2.5× room scale)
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
    zoom: 1.0,
    panX: 0,
    panY: 0,
    glintX: 0.28,
    glintY: -0.22,
    destroyed: false,
  };

  let glintRafId = 0;
  let dragging = false;
  let dragMoved = false;
  let pointerDownX = 0;
  let pointerDownY = 0;
  let dragStartPanX = 0;
  let dragStartPanY = 0;

  function clampPan() {
    if (st.zoom <= 1.005) {
      st.panX = 0;
      st.panY = 0;
      return;
    }
    const mRect = containerEl.getBoundingClientRect();
    const maxPanX = Math.max(0, (mRect.width * (st.zoom - 1)) * 0.54);
    const maxPanY = Math.max(0, (mRect.height * (st.zoom - 1)) * 0.54);
    st.panX = Math.max(-maxPanX, Math.min(maxPanX, st.panX));
    st.panY = Math.max(-maxPanY, Math.min(maxPanY, st.panY));
  }

  function applyZoomTransform(animate = false) {
    clampPan();
    panWrap.classList.toggle("is-animating", animate && !dragging);
    panWrap.style.transform = `translate3d(${st.panX.toFixed(1)}px, ${st.panY.toFixed(1)}px, 0) scale(${st.zoom.toFixed(3)})`;
    canvas2d.classList.toggle("is-zoomed", st.zoom > 1.02);
    canvas2d.classList.toggle("is-dragging", dragging);
    stageHint.textContent = st.zoom > 1.02
      ? `${Math.round(st.zoom * 100)}% · Drag to pan · ${isCoarsePointer ? "Tap" : "Click"} to reset`
      : (isCoarsePointer ? "Pinch or tap to zoom" : "Click or scroll to zoom");
    if (typeof onZoomChange === "function") onZoomChange(st.zoom);
  }

  function setZoom(nextZoom, { focusClientX = null, focusClientY = null, animate = true } = {}) {
    const clamped = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number(nextZoom) || 1.0));
    const prevZoom = st.zoom;
    if (clamped <= 1.01) {
      st.zoom = 1.0;
      st.panX = 0;
      st.panY = 0;
      applyZoomTransform(animate);
      return;
    }
    if (focusClientX !== null && focusClientY !== null) {
      const mRect = containerEl.getBoundingClientRect();
      const cx = mRect.left + mRect.width / 2;
      const cy = mRect.top + mRect.height / 2;
      const dx = focusClientX - cx;
      const dy = focusClientY - cy;
      const ratio = clamped / Math.max(0.1, prevZoom);
      st.panX = (st.panX - dx) * ratio + dx;
      st.panY = (st.panY - dy) * ratio + dy;
    }
    st.zoom = clamped;
    applyZoomTransform(animate);
  }

  function resetZoom(animate = true) {
    setZoom(1.0, { animate });
  }

  // =========================================================================
  // TAROT ALTAR V3 RENDERER (HI-DPI 2400×1800 FOR RAZOR-SHARP ZOOMING)
  // =========================================================================
  async function renderTarotAltarV3() {
    if (st.destroyed) return;
    const [altarBg, calib, artFront, artBack] = await Promise.all([
      loadImg(TAROT_ALTAR_SCENE_URL),
      loadAltarCalibration(),
      loadImg(st.art.tarotFrontUrl),
      loadImg(st.art.tarotBackUrl),
    ]);
    if (st.destroyed || st.product !== "tarot" || st.tarotView === "video") return;

    const scale = 1.5; // 2400×1800 crisp Hi-DPI Tarot stage!
    const baseW = calib.width || 1600;
    const baseH = calib.height || 1200;
    const W = Math.round(baseW * scale);
    const H = Math.round(baseH * scale);
    canvas2d.width = W;
    canvas2d.height = H;
    const ctx = canvas2d.getContext("2d");
    ctx.clearRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    if (!altarBg) {
      ctx.fillStyle = "#181512";
      ctx.fillRect(0, 0, W, H);
      return;
    }

    const isFoil = st.tarotEdition !== "matte-350";
    const isFolio3 = st.tarotEdition === "folio-3";
    const primaryArt = st.tarotView === "back" && artBack ? artBack : artFront;

    const drawAltarCard = (artImg, cx, bottomY, w, h, angleRad = 0, alpha = 1) => {
      if (!artImg) return;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(cx, bottomY);
      ctx.rotate(angleRad);

      ctx.shadowColor = "rgba(8, 5, 3, 0.56)";
      ctx.shadowBlur = 32 * scale;
      ctx.shadowOffsetX = 16 * scale;
      ctx.shadowOffsetY = 14 * scale;

      const r = Math.max(8, Math.round((3.0 / 127.0) * w));
      const x0 = -w / 2;
      const y0 = -h;
      ctx.beginPath();
      ctx.roundRect(x0, y0, w, h, r);
      ctx.fillStyle = isFoil ? "#d8b25c" : "#181614";
      ctx.fill();

      ctx.shadowColor = "transparent";
      ctx.shadowBlur = 0;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;

      const inset = (isFoil ? 2.4 : 1.0) * scale;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x0 + inset, y0 + inset, w - inset * 2, h - inset * 2, Math.max(4, r - inset));
      ctx.clip();
      drawExactArtwork(ctx, artImg, x0 + inset, y0 + inset, w - inset * 2, h - inset * 2);

      if (isFoil) {
        const gx = 0.5 + st.glintX * 0.36;
        const gy = 0.5 + st.glintY * 0.28;
        const glint = ctx.createLinearGradient(
          x0 + w * (gx - 0.55),
          y0 + h * (gy - 0.45),
          x0 + w * (gx + 0.55),
          y0 + h * (gy + 0.45)
        );
        glint.addColorStop(0.0, "rgba(255, 240, 184, 0.00)");
        glint.addColorStop(0.42, "rgba(255, 236, 162, 0.20)");
        glint.addColorStop(0.50, "rgba(255, 248, 214, 0.30)");
        glint.addColorStop(0.58, "rgba(255, 236, 162, 0.16)");
        glint.addColorStop(1.0, "rgba(255, 224, 130, 0.00)");
        ctx.fillStyle = glint;
        ctx.fillRect(x0, y0, w, h);
      }

      const shade = ctx.createLinearGradient(x0, y0, x0 + w, y0 + h * 0.85);
      shade.addColorStop(0.0, "rgba(255, 238, 198, 0.04)");
      shade.addColorStop(0.62, "rgba(0, 0, 0, 0.00)");
      shade.addColorStop(1.0, "rgba(0, 0, 0, 0.16)");
      ctx.fillStyle = shade;
      ctx.fillRect(x0, y0, w, h);
      ctx.restore();

      ctx.strokeStyle = isFoil ? "rgba(248, 220, 144, 0.62)" : "rgba(255, 255, 255, 0.12)";
      ctx.lineWidth = (isFoil ? 1.8 : 1.0) * scale;
      ctx.beginPath();
      ctx.roundRect(x0 + 0.5, y0 + 0.5, w - 1, h - 1, r);
      ctx.stroke();

      ctx.restore();
    };

    if (st.tarotView === "duo" && artFront && artBack) {
      ctx.drawImage(altarBg, 0, 0, W, H);
      ctx.fillStyle = "rgba(14, 11, 8, 0.64)";
      ctx.fillRect(0, 0, W, H);

      const duoH = Math.round(H * 0.80);
      const duoW = Math.round(duoH * (5 / 7));
      const botY = Math.round(H * 0.91);
      drawAltarCard(artFront, W * 0.305, botY, duoW, duoH, -0.02, 1);
      drawAltarCard(artBack, W * 0.695, botY, duoW, duoH, 0.02, 1);
      return;
    }

    ctx.drawImage(altarBg, 0, 0, W, H);

    const cr = calib.cardRect;
    const cardCx = (cr.x + cr.w / 2) * scale;
    const cardBotY = (cr.y + cr.h) * scale;
    const cw = cr.w * scale;
    const ch = cr.h * scale;

    if (isFolio3) {
      const sideArt = artBack || artFront;
      drawAltarCard(sideArt, cardCx - 165 * scale, cardBotY - 6 * scale, cw * 0.92, ch * 0.92, -0.105, 0.95);
      drawAltarCard(sideArt, cardCx + 165 * scale, cardBotY - 6 * scale, cw * 0.92, ch * 0.92, 0.105, 0.95);
    }

    drawAltarCard(primaryArt, cardCx, cardBotY, cw, ch, 0, 1);

    // Exact brushed-brass front lip occlusion so the 400gsm card sits physically inside the 4.5 mm slot
    ctx.save();
    ctx.beginPath();
    ctx.rect(
      (calib.standSlotMinX - 24) * scale,
      calib.standLipY * scale,
      (calib.standSlotMaxX - calib.standSlotMinX + 48) * scale,
      H - calib.standLipY * scale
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
        paperHex: st.art.merchModel?.theme?.paperHex || "#181715",
        viewMode: st.poster.viewMode || "plate",
      });
      return;
    }
    if (st.product === "tee") {
      await renderHeavyweightTeeMockup(canvas2d, st.art.teeBackCanvas, {
        side: st.teeView,
        blankId: st.teeBlank,
        shirtColor: st.teeColor,
        inkColor: st.teeInkColor,
        merchModel: st.art.merchModel,
        transparentBg: true,
        cropToGarment: true,
        renderScale: 2,
      });
    }
  }

  // =========================================================================
  // POINTER & WHEEL EVENTS: NORMAL ZOOM-IN / ZOOM-OUT + DRAG-TO-PAN
  // =========================================================================
  const onWheel = (e) => {
    if (st.product === "tarot" && st.tarotView === "video") return;
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
    setZoom(st.zoom * factor, {
      focusClientX: e.clientX,
      focusClientY: e.clientY,
      animate: false,
    });
  };

  const onPointerDown = (e) => {
    if (st.product === "tarot" && st.tarotView === "video") return;
    if (e.button !== 0) return;
    dragging = true;
    dragMoved = false;
    pointerDownX = e.clientX;
    pointerDownY = e.clientY;
    dragStartPanX = st.panX;
    dragStartPanY = st.panY;
    canvas2d.setPointerCapture?.(e.pointerId);
    canvas2d.classList.add("is-dragging");
  };

  const onPointerMove = (e) => {
    if (dragging && st.zoom > 1.02) {
      const dx = e.clientX - pointerDownX;
      const dy = e.clientY - pointerDownY;
      if (Math.hypot(dx, dy) > 4) dragMoved = true;
      st.panX = dragStartPanX + dx;
      st.panY = dragStartPanY + dy;
      applyZoomTransform(false);
      return;
    }
    if (st.product === "tarot" && st.tarotView !== "video" && st.tarotEdition !== "matte-350") {
      const rect = canvas2d.getBoundingClientRect();
      if (rect.width && rect.height) {
        st.glintX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        st.glintY = ((e.clientY - rect.top) / rect.height) * 2 - 1;
        if (!glintRafId) {
          glintRafId = requestAnimationFrame(() => {
            glintRafId = 0;
            renderTarotAltarV3();
          });
        }
      }
    }
  };

  const onPointerUp = (e) => {
    if (!dragging) return;
    dragging = false;
    canvas2d.classList.remove("is-dragging");
    canvas2d.releasePointerCapture?.(e.pointerId);
    if (!dragMoved) {
      // Crisp normal click-to-zoom toggle (1.0× ↔ 2.15× centered where clicked!)
      if (st.zoom > 1.05) {
        resetZoom(true);
      } else {
        setZoom(2.15, { focusClientX: e.clientX, focusClientY: e.clientY, animate: true });
      }
    }
  };

  containerEl.addEventListener("wheel", onWheel, { passive: false });
  canvas2d.addEventListener("pointerdown", onPointerDown);
  canvas2d.addEventListener("pointermove", onPointerMove, { passive: true });
  canvas2d.addEventListener("pointerup", onPointerUp);
  canvas2d.addEventListener("pointercancel", onPointerUp);

  // =========================================================================
  // LAYER VISIBILITY & STATE SYNCHRONIZATION
  // =========================================================================
  function syncTarotVideoSource() {
    const desired = getThemeVideoUrl(st.presetId);
    if (!videoEl.src.endsWith(desired)) {
      const wasPlaying = !videoWrap.hidden && !videoEl.paused;
      videoEl.src = desired;
      videoEl.load();
      if (wasPlaying || (!videoWrap.hidden && st.product === "tarot" && st.tarotView === "video")) {
        videoEl.play?.().catch(() => {});
      }
    }
  }

  function syncVisibleLayers() {
    const showVideo = st.product === "tarot" && st.tarotView === "video";
    const show2D = !showVideo;

    panWrap.hidden = !show2D;
    videoWrap.hidden = !showVideo;
    canvas2d.classList.toggle("is-tee-hero", st.product === "tee");
    canvas2d.classList.toggle("is-full-bleed", st.product === "tarot" || (st.product === "poster" && st.poster.viewMode === "wall"));
    canvas2d.classList.toggle("is-plate-hero", st.product === "poster" && st.poster.viewMode !== "wall");
    stageHint.hidden = showVideo;
    resetZoom(false);

    if (showVideo) {
      syncTarotVideoSource();
      videoEl.play?.().catch(() => {});
    } else {
      videoEl.pause?.();
      render2DActiveStage();
    }
  }

  let teeRebuildSeq = 0;
  let pendingTeeRebuild = Promise.resolve();

  function rebuildTeeCanvasesIfNeeded() {
    if (!st.art.merchModel) return Promise.resolve();
    const seq = ++teeRebuildSeq;
    const run = (async () => {
      const sw = TEE_COLOR_SWATCHES[st.teeColor] || TEE_COLOR_SWATCHES.pepper;
      const lightGarment = sw.inkPolarity === "light";
      const nextFront = renderEsotericMagicSquareCanvas(st.art.merchModel, {
        lightGround: lightGarment,
        inkColor: st.teeInkColor,
        width: 1200,
        height: 1395,
        includeHeaderFooter: true,
        ornateVernier: true,
      });

      let nextBack = st.art.teeBackCanvas;
      if (st.art.trimmedPlateUrl) {
        nextBack = await renderTeeBackArtworkCanvas(st.art.trimmedPlateUrl, st.art.merchModel, {
          lightGarment,
          inkColor: st.teeInkColor,
          width: 1536,
          height: 2048,
        });
      }
      if (seq !== teeRebuildSeq || st.destroyed) return;
      st.art.teeFrontCanvas = nextFront;
      st.art.teeBackCanvas = nextBack;

      if (st.product === "tee") {
        await render2DActiveStage();
      }
    })();
    pendingTeeRebuild = run;
    return run;
  }

  syncVisibleLayers();

  return {
    setProduct(productId) {
      const next = ["tarot", "tee", "poster"].includes(productId) ? productId : "tee";
      st.product = next;
      syncVisibleLayers();
    },

    setThemePreset(presetId) {
      st.presetId = presetId || DEFAULT_PLATE_THEME;
      syncTarotVideoSource();
    },

    setTeeView(side) {
      st.teeView = side === "front" ? "front" : "back";
      resetZoom(false);
      if (st.product === "tee") {
        render2DActiveStage();
      }
    },

    zoomIn() {
      setZoom(st.zoom * 1.35, { animate: true });
    },

    zoomOut() {
      setZoom(st.zoom / 1.35, { animate: true });
    },

    resetZoom() {
      resetZoom(true);
    },

    getZoom() {
      return st.zoom;
    },

    // Backwards-compatible stubs
    setLoupeEnabled() {},
    setTeePresentation() {},
    setBreezeEnabled() {},

    async setTeeAppearance({ shirtColor = null, inkColor = null } = {}) {
      if (shirtColor) st.teeColor = String(shirtColor).toLowerCase();
      if (inkColor && ["gold", "white", "black"].includes(String(inkColor).toLowerCase())) {
        st.teeInkColor = String(inkColor).toLowerCase();
      }
      await rebuildTeeCanvasesIfNeeded();
    },

    async setTeeColor(colorId) {
      const next = String(colorId || "pepper").toLowerCase();
      st.teeColor = next;
      await rebuildTeeCanvasesIfNeeded();
    },

    async setTeeInkColor(inkColorId) {
      const next = ["gold", "white", "black"].includes(String(inkColorId || "").toLowerCase())
        ? String(inkColorId).toLowerCase()
        : "gold";
      st.teeInkColor = next;
      await rebuildTeeCanvasesIfNeeded();
    },

    waitForPendingTeeRebuild() {
      return pendingTeeRebuild;
    },

    setTeeBlank(blankId) {
      st.teeBlank = blankId || "CC-1717";
      if (st.product === "tee") {
        render2DActiveStage();
      }
    },

    setTarotView(viewMode) {
      st.tarotView = ["front", "back", "duo", "video"].includes(viewMode) ? viewMode : "front";
      syncVisibleLayers();
    },

    setTarotEdition(editionId) {
      st.tarotEdition = editionId || "foil-400";
      if (st.product === "tarot" && st.tarotView !== "video") {
        render2DActiveStage();
      }
    },

    setPosterOptions({ size, deliveryFormat, paperType, frameColor, viewMode } = {}) {
      if (size) st.poster.size = size;
      if (deliveryFormat) st.poster.deliveryFormat = deliveryFormat;
      if (paperType) st.poster.paperType = paperType;
      if (frameColor) st.poster.frameColor = frameColor;
      if (viewMode) st.poster.viewMode = viewMode === "wall" ? "wall" : "plate";
      if (st.product === "poster") {
        syncVisibleLayers();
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
          inkColor: st.teeInkColor,
          width: 1200,
          height: 1395,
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
          inkColor: st.teeInkColor,
          width: 1536,
          height: 2048,
        });
      }

      if (!(st.product === "tarot" && st.tarotView === "video")) {
        await render2DActiveStage();
      }
    },

    getHiResArt() {
      return {
        teeFrontCanvas: st.art.teeFrontCanvas,
        teeBackCanvas: st.art.teeBackCanvas,
        tarotFrontUrl: st.art.tarotFrontUrl,
        tarotBackUrl: st.art.tarotBackUrl,
        posterArtUrl: st.art.posterArtUrl,
        teeColor: st.teeColor,
      };
    },

    resize() {
      applyZoomTransform(false);
    },

    destroy() {
      st.destroyed = true;
      if (glintRafId) cancelAnimationFrame(glintRafId);
      containerEl.removeEventListener("wheel", onWheel);
      canvas2d.removeEventListener("pointerdown", onPointerDown);
      canvas2d.removeEventListener("pointermove", onPointerMove);
      canvas2d.removeEventListener("pointerup", onPointerUp);
      canvas2d.removeEventListener("pointercancel", onPointerUp);
    },
  };
}
