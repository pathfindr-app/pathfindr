/**
 * Pathfindr Celestial Storefront — Real Photographic Merch Stage, Optical Loupe & Theme Turntable
 * ===============================================================================================
 * Unified hero presentation stage for the 3 flagship Pathfindr Celestial products:
 *   1. HEAVYWEIGHT TEE (Comfort Colors 1717 Real Photographic Flatlay Front & Back):
 *      - Tightly cropped real garment-dyed cotton mockups filling the center stage with
 *        zero wasted negative space across all 7 colorways (Pepper, Black, Navy, Ivory,
 *        Moss, Espresso, Blossom).
 *      - Live Front Left-Chest 4×4 Magic Square (with authentic 1850 constellation vector art)
 *        and wide shoulder-to-shoulder Back Sky Globe + Borderless Ephemeris.
 *      - Interactive circular optical Loupe Magnifier sampling the full-resolution print master
 *        plus click-to-open 1:1 Print Detail Inspector.
 *   2. 5×7 GOLD-FOIL TAROT CARD (Blender Cycles Esoteric Altar + Theme-Matched 2001 Foil Videos):
 *      - Live-composited Front (clean Date · Time · Coordinates footer), Back (Magic Square +
 *        constellation vector sanctum), Duo, 3-Card Folio, and pointer-reactive 22k gold glint.
 *      - Theme-matched looping 360° spinning foil turntable videos (`tarot-foil-<theme>-v3.mp4`)
 *        rendered from a 2001 demo sky for all 8 storefront palettes.
 *   3. ARCHIVAL & FRAMED WALL PRINTS:
 *      - Physically calibrated wall scale above an 84" walnut credenza across 8×10..24×36.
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
export function createStore3DStage({ containerEl, onInspectDetail = null } = {}) {
  if (!containerEl) {
    throw new Error("createStore3DStage requires containerEl");
  }

  containerEl.textContent = "";
  containerEl.classList.add("pf-stage-root");

  // Layer 1: High-Resolution Studio Compositor Canvas (Real Material Tee, Tarot Altar v3, Wall Print)
  const canvas2d = document.createElement("canvas");
  canvas2d.className = "pf-stage-2d-canvas";
  canvas2d.setAttribute("aria-label", "Live product preview — hover to magnify or click to inspect full print detail");
  containerEl.appendChild(canvas2d);

  // Layer 2: Circular Optical Loupe Magnifier (samples hi-res print artwork directly!)
  const loupeEl = document.createElement("canvas");
  loupeEl.className = "pf-stage-loupe";
  loupeEl.width = 240;
  loupeEl.height = 240;
  loupeEl.hidden = true;
  loupeEl.setAttribute("aria-hidden", "true");
  containerEl.appendChild(loupeEl);

  // Layer 3: Theme-Matched Tarot 22k Gold-Foil Turntable Video Wrap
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
  containerEl.appendChild(videoWrap);

  // Subtle top-right interaction cue
  const stageHint = document.createElement("span");
  stageHint.className = "pf-stage-orbit-hint";
  stageHint.textContent = "Hover to magnify · Click for 1:1 print detail";
  containerEl.appendChild(stageHint);

  // =========================================================================
  // STAGE STATE
  // =========================================================================
  const st = {
    product: "tee", // "tarot" | "tee" | "poster"
    presetId: DEFAULT_PLATE_THEME,
    teeView: "back", // "back" | "front"
    teeColor: "pepper",
    teeBlank: "CC-1717",
    loupeEnabled: true,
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
    lastTeeRect: null,
    glintX: 0.28,
    glintY: -0.22,
    destroyed: false,
  };

  let glintRafId = 0;

  // =========================================================================
  // TAROT ALTAR V3 RENDERER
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

    const W = calib.width || 1600;
    const H = calib.height || 1200;
    canvas2d.width = W;
    canvas2d.height = H;
    const ctx = canvas2d.getContext("2d");
    ctx.clearRect(0, 0, W, H);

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
      ctx.shadowBlur = 32;
      ctx.shadowOffsetX = 16;
      ctx.shadowOffsetY = 14;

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

      const inset = isFoil ? 2.4 : 1.0;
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
      ctx.lineWidth = isFoil ? 1.8 : 1.0;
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
    if (st.product === "tee") {
      st.lastTeeRect = await renderHeavyweightTeeMockup(canvas2d, st.art.teeBackCanvas, {
        side: st.teeView,
        blankId: st.teeBlank,
        shirtColor: st.teeColor,
        merchModel: st.art.merchModel,
        transparentBg: true,
        cropToGarment: true,
      });
    }
  }

  // =========================================================================
  // INTERACTIVE OPTICAL LOUPE MAGNIFIER + CLICK TO INSPECT DETAIL
  // =========================================================================
  function hideLoupe() {
    loupeEl.hidden = true;
  }

  function updateLoupeAtPointer(e) {
    if (!st.loupeEnabled || st.destroyed) {
      hideLoupe();
      return;
    }
    if (st.product === "tarot" && st.tarotView === "video") {
      hideLoupe();
      return;
    }
    const cRect = canvas2d.getBoundingClientRect();
    const mRect = containerEl.getBoundingClientRect();
    if (!cRect.width || !cRect.height || !canvas2d.width || !canvas2d.height) {
      hideLoupe();
      return;
    }
    const relX = (e.clientX - cRect.left) / cRect.width;
    const relY = (e.clientY - cRect.top) / cRect.height;
    if (relX < 0 || relX > 1 || relY < 0 || relY > 1) {
      hideLoupe();
      return;
    }

    const cw = canvas2d.width;
    const ch = canvas2d.height;
    const px = relX * cw;
    const py = relY * ch;

    const LSIZE = 228;
    loupeEl.width = LSIZE;
    loupeEl.height = LSIZE;
    const lctx = loupeEl.getContext("2d");
    lctx.clearRect(0, 0, LSIZE, LSIZE);

    // Position loupe cleanly inside stage container
    const cxLocal = e.clientX - mRect.left;
    const cyLocal = e.clientY - mRect.top;
    const half = LSIZE / 2;
    const clampedX = Math.max(half + 6, Math.min(mRect.width - half - 6, cxLocal));
    const clampedY = Math.max(half + 6, Math.min(mRect.height - half - 6, cyLocal - 16));
    loupeEl.style.left = `${Math.round(clampedX - half)}px`;
    loupeEl.style.top = `${Math.round(clampedY - half)}px`;
    loupeEl.hidden = false;

    const sw = TEE_COLOR_SWATCHES[st.teeColor] || TEE_COLOR_SWATCHES.pepper;
    const garmentBg = st.product === "tee" ? (sw.bg || "#383533") : "#161412";

    lctx.save();
    lctx.beginPath();
    lctx.arc(half, half, half - 2, 0, Math.PI * 2);
    lctx.clip();
    lctx.fillStyle = garmentBg;
    lctx.fillRect(0, 0, LSIZE, LSIZE);

    // 1. Always draw zoomed fabric/scene base from canvas2d
    const zoom = st.product === "tee" && st.teeView === "front" ? 3.2 : 2.6;
    const srcW = LSIZE / zoom;
    const srcH = LSIZE / zoom;
    lctx.drawImage(canvas2d, px - srcW / 2, py - srcH / 2, srcW, srcH, 0, 0, LSIZE, LSIZE);

    // 2. When hovering near/over the Tee Front Magic Square or Back Sky+Ephemeris,
    // overlay the ultra-sharp FULL-RES hi-dpi source canvas for 1:1 print legibility!
    if (st.product === "tee" && st.lastTeeRect?.printBox) {
      const pb = st.lastTeeRect.printBox;
      const hiArt = st.teeView === "front" ? st.art.teeFrontCanvas : st.art.teeBackCanvas;
      if (hiArt && hiArt.width > 0 && hiArt.height > 0) {
        const margin = st.teeView === "front" ? 42 : 24;
        if (
          px >= pb.x - margin &&
          px <= pb.x + pb.w + margin &&
          py >= pb.y - margin &&
          py <= pb.y + pb.h + margin
        ) {
          // Fill crisp garment tone under the print box area inside the loupe, then stamp hi-res vector ink
          const dx = (pb.x - (px - srcW / 2)) * zoom;
          const dy = (pb.y - (py - srcH / 2)) * zoom;
          const dw = pb.w * zoom;
          const dh = pb.h * zoom;
          lctx.fillStyle = garmentBg;
          lctx.fillRect(dx, dy, dw, dh);
          lctx.drawImage(hiArt, 0, 0, hiArt.width, hiArt.height, dx, dy, dw, dh);
        }
      }
    }

    // Subtle brass crosshair reticle + circular vignette rim
    const rimGrad = lctx.createRadialGradient(half, half, half * 0.72, half, half, half);
    rimGrad.addColorStop(0, "rgba(0,0,0,0)");
    rimGrad.addColorStop(1, "rgba(0,0,0,0.34)");
    lctx.fillStyle = rimGrad;
    lctx.fillRect(0, 0, LSIZE, LSIZE);
    lctx.restore();

    // Engraved brass lens bezel
    lctx.strokeStyle = "rgba(232, 198, 118, 0.86)";
    lctx.lineWidth = 1.6;
    lctx.beginPath();
    lctx.arc(half, half, half - 2, 0, Math.PI * 2);
    lctx.stroke();
  }

  const on2DPointerMove = (e) => {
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
    if (e.pointerType !== "touch") {
      updateLoupeAtPointer(e);
    }
  };

  const on2DPointerLeave = () => {
    hideLoupe();
  };

  const on2DClick = () => {
    if (typeof onInspectDetail === "function") {
      onInspectDetail({
        product: st.product,
        side: st.product === "tee" ? st.teeView : st.tarotView,
      });
    }
  };

  canvas2d.addEventListener("pointermove", on2DPointerMove, { passive: true });
  canvas2d.addEventListener("pointerleave", on2DPointerLeave, { passive: true });
  canvas2d.addEventListener("click", on2DClick);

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

    canvas2d.hidden = !show2D;
    videoWrap.hidden = !showVideo;
    canvas2d.classList.toggle("is-tee-hero", st.product === "tee");
    stageHint.hidden = showVideo;
    stageHint.textContent = st.loupeEnabled
      ? "Hover to magnify · Click for 1:1 print detail"
      : "Click garment for 1:1 print detail";

    if (showVideo) {
      hideLoupe();
      syncTarotVideoSource();
      videoEl.play?.().catch(() => {});
    } else {
      videoEl.pause?.();
      render2DActiveStage();
    }
  }

  async function rebuildTeeCanvasesIfNeeded() {
    if (!st.art.merchModel) return;
    const sw = TEE_COLOR_SWATCHES[st.teeColor] || TEE_COLOR_SWATCHES.pepper;
    const lightGarment = sw.inkPolarity === "light";

    st.art.teeFrontCanvas = renderEsotericMagicSquareCanvas(st.art.merchModel, {
      lightGround: lightGarment,
      width: 1200,
      height: 1395,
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

    if (st.product === "tee") {
      await render2DActiveStage();
    }
  }

  syncVisibleLayers();

  return {
    setProduct(productId) {
      const next = ["tarot", "tee", "poster"].includes(productId) ? productId : "tee";
      st.product = next;
      hideLoupe();
      syncVisibleLayers();
    },

    setThemePreset(presetId) {
      st.presetId = presetId || DEFAULT_PLATE_THEME;
      syncTarotVideoSource();
    },

    setTeeView(side) {
      st.teeView = side === "front" ? "front" : "back";
      hideLoupe();
      if (st.product === "tee") {
        render2DActiveStage();
      }
    },

    setLoupeEnabled(enabled) {
      st.loupeEnabled = Boolean(enabled);
      if (!st.loupeEnabled) hideLoupe();
      stageHint.textContent = st.loupeEnabled
        ? "Hover to magnify · Click for 1:1 print detail"
        : "Click for 1:1 print detail";
    },

    // Backwards-compatible no-op stubs
    setTeePresentation() {},
    setBreezeEnabled() {},

    async setTeeColor(colorId) {
      const next = String(colorId || "pepper").toLowerCase();
      const prevLight = TEE_COLOR_SWATCHES[st.teeColor]?.inkPolarity === "light";
      const nextLight = TEE_COLOR_SWATCHES[next]?.inkPolarity === "light";
      st.teeColor = next;
      if (prevLight !== nextLight) {
        await rebuildTeeCanvasesIfNeeded();
      } else if (st.product === "tee") {
        render2DActiveStage();
      }
    },

    setTeeBlank(blankId) {
      st.teeBlank = blankId || "CC-1717";
      if (st.product === "tee") {
        render2DActiveStage();
      }
    },

    setTarotView(viewMode) {
      st.tarotView = ["front", "back", "duo", "video"].includes(viewMode) ? viewMode : "front";
      hideLoupe();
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
          width: 1536,
          height: 1884,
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

    resize() {},

    destroy() {
      st.destroyed = true;
      if (glintRafId) cancelAnimationFrame(glintRafId);
      canvas2d.removeEventListener("pointermove", on2DPointerMove);
      canvas2d.removeEventListener("pointerleave", on2DPointerLeave);
      canvas2d.removeEventListener("click", on2DClick);
    },
  };
}
